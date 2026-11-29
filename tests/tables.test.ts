import { describe, expect, it } from "vitest";
import { calculate, expressionLatex } from "../src/core/engine";
import { deserialize, serialize } from "../src/core/file";
import { fromLatex } from "../src/core/latex";
import {
  blank,
  createBlock,
  type DataTable,
  type Equation,
  type Plot,
} from "../src/core/model";
import { formulaSyntax } from "../src/core/syntax";
import {
  cellIssue,
  copyTableCells,
  previewTablePaste,
} from "../src/core/table";
import { copyRegions } from "../src/ui/regionClipboard";

function fixture() {
  const doc = blank();
  const table: DataTable = {
    ...createBlock("table", 20, 450),
    kind: "table",
    id: "measurements",
    mode: "input",
    target: "",
    columns: [
      { id: "colDisp", title: "Deslocamento", unit: "mm" },
      { id: "colForce", title: "Força", unit: "kN" },
    ],
    rows: [
      ["0", "0"],
      ["2", "10"],
      ["4", "20"],
    ],
  };
  const force: Equation = {
    ...createBlock("equation", 20, 20),
    id: "force",
    kind: "equation",
    source: "F ::= dados(colForce)",
    unit: "",
    precision: 9,
    substitution: false,
  };
  const second: Equation = {
    ...force,
    id: "second",
    y: 130,
    source: "F[2]",
  };
  const chart: Plot = {
    ...createBlock("plot", 460, 20),
    kind: "plot",
    id: "plot",
    expression: "dados(colForce)[2]*x",
    variable: "x",
    start: "0",
    end: "1",
    xUnit: "",
    yUnit: "kN",
  };
  doc.blocks = [table, force, second, chart];
  return { doc, table, force, second, chart };
}

describe("tabelas da memória", () => {
  it("fornece vetores com unidade no cálculo global e no gráfico e mantém a referência após reabrir", () => {
    const { doc, table } = fixture();
    expect(calculate(doc).get("second")?.display).toBe("10 kN");
    table.rows[1][1] = "12";
    table.columns[1].title = "Força revisada";
    const saved = deserialize(serialize(doc));
    expect(saved.blocks[0]).toEqual(table);
    const results = calculate(saved);
    expect(results.get("second")?.display).toBe("12 kN");
    expect(results.get("force")?.definitionIds).toEqual(new Set([table.id]));
    expect(results.get("plot")?.plot?.points.at(-1)).toEqual([1, 12]);
    const visual = expressionLatex("dados(colForce)[2]");
    expect(formulaSyntax(fromLatex(visual))).toEqual(
      formulaSyntax("dados(colForce)[2]"),
    );
  });

  it("usa as unidades personalizadas das colunas em somatórios e no gráfico", () => {
    const { doc, table, second } = fixture();
    doc.customUnits = [{ symbol: "uForca", factor: 2, reference: "kN" }];
    doc.indexBase = 0;
    table.columns[1].unit = "uForca";
    second.source = "somatorio{i; 0; 1; 2; dados(colForce)[i]}";
    second.unit = "uForca";
    const r = calculate(deserialize(serialize(doc)));
    expect(r.get("second")).toMatchObject({ display: "30 uForca", number: 30 });
    expect(r.get("plot")?.plot?.points.at(-1)).toEqual([1, 40]);
  });

  it("mostra a célula que invalida sua coluna, mantendo as demais utilizáveis", () => {
    const { doc, table, second } = fixture();
    second.source = "dados(colDisp)[2]";
    table.rows[1][1] = "doze";
    let results = calculate(doc);
    expect(results.get(table.id)?.error).toMatch(
      /Linha 2, coluna 2.*número finito/,
    );
    expect(results.get("force")?.diagnostic?.cause?.regionId).toBe(table.id);
    expect(results.get("second")?.display).toBe("2 mm");
    table.rows[1][1] = "";
    results = calculate(doc);
    expect(results.get(table.id)?.error).toMatch(
      /Linha 2, coluna 2.*Célula vazia/,
    );
    expect(results.get("force")?.value).toBeUndefined();
    table.columns[1].unit = "desconhecida";
    expect(calculate(doc).get(table.id)?.error).toMatch(
      /Coluna 2.*Unidade desconhecida/,
    );
  });

  it("invalida a coluna se uma medição não nula estiver abaixo da faixa numérica", () => {
    const { doc, table } = fixture();
    table.rows[1][1] = "1e-400";
    let r = calculate(doc);
    expect(r.get(table.id)?.error).toMatch(/Linha 2, coluna 2.*faixa numérica/);
    expect(r.get("second")?.value).toBeUndefined();
    expect(previewTablePaste("1\t1e-400", { row: 1, column: 0 }).issue)
      .toMatch(/Linha 2, coluna 2.*faixa numérica/);

    // 1e-323 exists as Number, but in mm it underflows when expressed in m.
    table.columns[1].unit = "mm";
    table.rows[1][1] = "1e-323";
    r = calculate(doc);
    expect(r.get(table.id)?.error).toMatch(/Linha 2, coluna 2.*faixa numérica/);
    expect(r.get("second")?.value).toBeUndefined();
    table.rows[1][1] = "0e-400";
    expect(calculate(doc).get("second")?.display).toBe("0 mm");
  });

  it("mantém o vínculo até a causa quando a equação usa uma unidade de saída inválida", () => {
    const { doc, second } = fixture();
    const linked = { ...createBlock("table", 20, 240), kind: "table", mode: "result", target: second.id } as DataTable;
    doc.blocks.push(linked);
    second.unit = "mm";
    const invalid = calculate(doc);
    expect(invalid.get(second.id)?.value).toBeDefined();
    expect(invalid.get(linked.id)?.definitionIds).toEqual(new Set([second.id]));
    expect(invalid.get(linked.id)?.diagnostic?.cause).toMatchObject({
      regionId: second.id,
      message: expect.stringMatching(/força.*comprimento/),
    });
    expect(invalid.get(linked.id)?.table).toBeUndefined();
    second.unit = "kN";
    const repaired = calculate(doc).get(linked.id);
    expect(repaired?.error).toBeUndefined();
    expect(repaired?.table?.rows).toEqual([["10"]]);
  });

  it("vincula resultados por ID, preserva todas as linhas e remapeia cópias com suas origens", () => {
    const { doc, table, force } = fixture();
    table.rows = Array.from({ length: 30 }, (_, i) => [
      String(i),
      i === 29 ? "0,123456789123456" : String(i),
    ]);
    const output: DataTable = {
      ...table,
      mode: "result",
      id: "result",
      target: force.id,
      y: 0,
      columns: [{ id: "colOutput", title: "Coluna 1", unit: "" }],
      rows: [[""]],
    };
    doc.blocks.push(output);
    const results = calculate(doc);
    expect(results.get(output.id)?.table?.rows).toHaveLength(30);
    expect(results.get(output.id)?.table?.rows.at(-1)).toEqual([
      "0,123456789123456",
    ]);
    expect(results.get(output.id)?.table?.columns[0].unit).toBe("kN");
    const copy = blank();
    copy.blocks = copyRegions(copy, doc);
    const input = copy.blocks.find(
      (b) => b.kind === "table" && b.mode === "input",
    ) as DataTable;
    const result = copy.blocks.find(
      (b) => b.kind === "table" && b.mode === "result",
    ) as DataTable;
    expect(input.columns[1].id).not.toBe(table.columns[1].id);
    expect(
      calculate(deserialize(serialize(copy))).get(result.id)?.table?.rows,
    ).toHaveLength(30);
  });

  it("rejeita colunas duplicadas e linhas irregulares ao ler o arquivo", () => {
    const { doc, table } = fixture();
    table.rows.push(["1"]);
    expect(() => deserialize(serialize(doc))).toThrow(/uma célula por coluna/);
    table.rows.pop();
    table.columns[0].id = table.columns[1].id;
    expect(() => deserialize(serialize(doc))).toThrow(
      /Identificador ausente ou repetido/,
    );
  });

  it("valida TSV com coordenadas da folha de dados e copia o retângulo em ordem", () => {
    const source = "\uFEFF1\t2,5\t3\r\n4\t5\t6\r\n";
    const preview = previewTablePaste(source, { row: 1, column: 2 });
    expect(preview.area).toEqual({ top: 1, bottom: 2, left: 2, right: 4 });
    expect(preview.issue).toBeUndefined();
    expect(
      copyTableCells(preview.rows, { top: 0, bottom: 1, left: 1, right: 2 }),
    ).toBe("2,5\t3\n5\t6");
    expect(
      previewTablePaste("1\t2\n3\tX", { row: 1, column: 2 }).issue,
    ).toMatch(/Linha 3, coluna 4/);
    expect(previewTablePaste("1\t2\n3\t", { row: 0, column: 0 }).issue).toMatch(
      /Linha 2, coluna 2.*vazia/,
    );
    expect(previewTablePaste("1\t2\n3", { row: 0, column: 0 }).issue).toMatch(
      /Linha 2, coluna 2.*largura/,
    );
    expect(previewTablePaste("1\n2", { row: 999, column: 0 }).issue).toMatch(
      /1000 linhas/,
    );
    expect(cellIssue("5e308")).toMatch(/número finito/);
  });
});
