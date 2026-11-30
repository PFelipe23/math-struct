import { describe, expect, it } from "vitest";
import { calculate, expressionLatex } from "../src/core/engine";
import { deserialize, serialize } from "../src/core/file";
import { fromLatex } from "../src/core/latex";
import {
  blank,
  createBlock,
  type DataTable,
  type Equation,
  type Worksheet,
} from "../src/core/model";
import { formulaSyntax } from "../src/core/syntax";

const axis = "[0 mm; 2 mm; 4 mm]";
const values = "[0 kN; 10 kN; 30 kN]";

function equations(...sources: string[]): Worksheet {
  const doc = blank();
  doc.blocks = sources.map(
    (source, i): Equation => ({
      ...createBlock("equation", 20, i * 85),
      kind: "equation",
      id: "eq-" + i,
      source,
      unit: "",
      precision: 10,
      substitution: false,
    }),
  );
  return doc;
}

describe("interpolação linear na folha", () => {
  it("usa vetores de grandezas, inclui os extremos e converte a unidade da consulta", () => {
    const doc = equations(
      "X := " + axis,
      "Y := " + values,
      "interpolar(X; Y; 3 mm)",
      "interpolar(X; Y; 4 mm)",
      "interpolar(X; Y; 0 mm)",
      "interpolar(X; Y; 0,3 cm)",
      "interpolar(X; Y; 2 mm)",
      "interpolar([6 mm; 7 mm]; [5 kN; 8 kN]; 0,7 cm)",
    );
    const display = [...calculate(doc).values()].slice(2).map((r) => r.display);
    expect(display).toEqual([
      "20 kN",
      "30 kN",
      "0 kN",
      "20 kN",
      "10 kN",
      "8 kN",
    ]);
  });

  it("aceita matrizes de uma coluna e usa a unidade da primeira ordenada", () => {
    const doc = equations(
      "X := [[0 mm]; [2 mm]; [4 mm]]",
      "Y := [[0 kN]; [10000 N]; [0,03 MN]]",
      "interpolar(X; Y; 3 mm)",
      "interpolar(X; Y; 4 mm)",
    );
    const results = calculate(doc);
    expect(results.get("eq-2")?.display).toBe("20 kN");
    expect(results.get("eq-3")?.display).toBe("30 kN");
  });

  it("calcula consultas internas mesmo quando estão a um passo representável dos extremos", () => {
    const x = "[10000000000000000; 10000000000000016]";
    const results = calculate(equations(
      `interpolar(${x}; [0; 16]; 10000000000000002)`,
      `interpolar(${x}; [0; 16]; 10000000000000014)`,
    ));
    expect(results.get("eq-0")?.number).toBe(2);
    expect(results.get("eq-1")?.number).toBe(14);
  });

  it("mede a distância ao extremo mais próximo sem perder a contribuição do outro ponto", () => {
    const results = calculate(equations(
      "interpolar([-1e308; 1]; [1e308; 0]; 0)",
      "interpolar([-1; 1e308]; [0; 1e308]; 0)",
    ));
    for (const { number } of results.values()) expect(number).toBeCloseTo(1, 14);
  });

  it("identifica a causa e destaca a consulta ou coleção que falhou", () => {
    const doc = equations(
      `interpolar(${axis}; ${values}; 5 mm)`,
      `interpolar(${axis}; ${values}; -1 mm)`,
      `interpolar(${axis}; ${values}; 3 s)`,
      `interpolar([0 mm; 2 mm; 0,2 cm]; ${values}; 1 mm)`,
      `interpolar([0 mm; 4 mm; 2 mm]; ${values}; 1 mm)`,
      `interpolar(${axis}; [0 kN; 10 kN]; 1 mm)`,
      `interpolar(${axis}; [[0 kN; 10 kN; 30 kN]]; 1 mm)`,
      "interpolar([0 mm]; [0 kN]; 0 mm)",
      "interpolar([0 mm; 2 s]; [0 kN; 10 kN]; 1 mm)",
      "interpolar([0 mm; 2 mm]; [0 kN; 10 mm]; 1 mm)",
      `interpolar(${axis}; ${values}; [3 mm; 4 mm])`,
    );
    const results = [...calculate(doc).values()];
    expect(results[0].error).toMatch(/fora do domínio de 0 mm a 4 mm/);
    expect(results[0].diagnostic?.formula).toContain("\\boxed{5");
    expect(results[1].error).toMatch(/fora do domínio/);
    expect(results[2].error).toMatch(/consulta.*dimensão compatível/);
    expect(results[2].diagnostic?.formula).toContain("\\boxed{3");
    expect(results[3].error).toMatch(/repetidas nos índices 2 e 3/);
    expect(results[4].error).toMatch(/estritamente crescentes.*índices 2 e 3/);
    expect(results[5].error).toMatch(/mesmo comprimento.*3 e 2/);
    expect(results[6].error).toMatch(/ordenadas.*matriz de uma coluna/);
    expect(results[7].error).toMatch(/pelo menos dois pares/);
    expect(results[8].error).toMatch(/unidade compatível/);
    expect(results[9].error).toMatch(/unidade compatível/);
    expect(results[10].error).toMatch(/consulta.*escalar/);
    doc.indexBase = 0;
    expect(calculate(doc).get("eq-3")?.error).toMatch(/índices 1 e 2/);
  });

  it("recalcula as referências da tabela após editar e reabrir a memória", () => {
    const doc = equations(
      "interpolar(dados(colX); dados(colF); 3 mm)",
      "interpolar(dados(colX); dados(colF); 4 mm)",
    );
    const table: DataTable = {
      ...createBlock("table", 20, 225),
      kind: "table",
      id: "medicoes",
      mode: "input",
      target: "",
      columns: [
        { id: "colX", title: "Deslocamento", unit: "mm" },
        { id: "colF", title: "Força", unit: "kN" },
      ],
      rows: [
        ["0", "0"],
        ["2", "10"],
        ["4", "30"],
      ],
    };
    doc.blocks.push(table);
    let results = calculate(doc);
    expect(results.get("eq-0")?.display).toBe("20 kN");
    expect(results.get("eq-1")?.display).toBe("30 kN");
    expect(results.get("eq-0")?.definitionIds).toEqual(new Set([table.id]));
    table.rows[2][1] = "34";
    table.columns[1].title = "Força revisada";
    results = calculate(deserialize(serialize(doc)));
    expect(results.get("eq-0")?.display).toBe("22 kN");
    expect(results.get("eq-1")?.display).toBe("34 kN");
    const source = "interpolar(dados(colX); dados(colF); 3 mm)";
    expect(
      formulaSyntax(fromLatex(expressionLatex(source, undefined, true), true)),
    ).toEqual(formulaSyntax(source));
  });

  it("trabalha com temperaturas absolutas e mantém grandezas de escalas extremas finitas", () => {
    const doc = equations(
      "interpolar([0 °C; 100 °C]; [32 °F; 100 °C]; 323,15 K)",
      "interpolar([-1e308; 1e308]; [-1e308; 1e308]; 0)",
      "interpolar([0; 1]; [1e308; 1e308]; 0,9)",
    );
    const results = [...calculate(doc).values()];
    expect(results[0]).toMatchObject({
      number: 122,
      unit: "°F",
      temperatureKind: "absolute",
    });
    expect(results[1].number).toBe(0);
    expect(results[2].number).toBe(1e308);
  });
});
