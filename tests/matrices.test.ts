import { describe, expect, it } from "vitest";
import { calculate, expressionLatex, visibleGlobals } from "../src/core/engine";
import { deserialize, serialize } from "../src/core/file";
import { fromLatex } from "../src/core/latex";
import { blank, createBlock, type Equation } from "../src/core/model";
import { formulaSyntax } from "../src/core/syntax";

function memory(...sources: string[]) {
  return {
    ...blank(),
    blocks: sources.map((source, i): Equation => ({
      ...createBlock("equation", 20, i * 180),
      kind: "equation", id: String(i), source, unit: "", precision: 9, substitution: false,
    })),
  };
}

describe("matrizes na memória de cálculo", () => {
  it("transpõe e multiplica a matriz 3 × 3 conforme os critérios da MS-12", () => {
    const r = calculate(memory(
      "A := [[1; 2; 0]; [0; 1; 0]; [0; 0; 3]]",
      "T := transposta(A)", "P := A*A", "T[2; 1]", "P[1; 2]", "P[3; 3]",
    ));
    expect(r.get("1")).toMatchObject({ display: "[[1; 0; 0]; [2; 1; 0]; [0; 0; 3]]", matrixSize: { height: 3, width: 3 } });
    expect(r.get("2")?.display).toBe("[[1; 4; 0]; [0; 1; 0]; [0; 0; 9]]");
    expect(["3", "4", "5"].map((id) => r.get(id)?.number)).toEqual([2, 4, 9]);
    expect(r.get("4")?.definitionIds).toEqual(new Set(["2"]));
  });

  it("distingue dimensão de produto, célula vazia e linha não retangular", () => {
    const r = calculate(memory(
      "A := [[1; 2; 3]; [4; 5; 6]]", "B := [[1; 0]; [0; 1]]", "A*B",
      "C := [[1; ]; [3; 4]]",
      "D := [[1; 2]; [3]]", "E := [[1; 2]; 3]",
    ));
    expect(r.get("2")?.error).toMatch(/2 × 3 por 2 × 2/);
    expect(r.get("3")?.error).toMatch(/célula vazia/);
    expect(r.get("3")?.value).toBeUndefined();
    expect(r.get("4")?.error).toMatch(/mesmo número de colunas/);
    expect(r.get("5")?.error).toMatch(/cada linha da matriz/);
    expect(formulaSyntax("[[1; ]; [3; ]]")).toBeUndefined();
    expect(formulaSyntax("transposta([[1; ]; [3; ]])")).toBeUndefined();
  });

  it("valida unidades por célula e conserva as unidades compostas no produto", () => {
    const doc = memory(
      "A := [[1 kN; 2000 N]; [3 kN; 4000 N]]",
      "B := [[2 m]; [3 m]]", "P := A*B", "P[1; 1]", "P[2; 1]",
      "C := [[1 m; 2 s]]", "H := [[0 °C; 32 °F]]", "H * transposta(H)",
    );
    for (const id of [2, 3, 4]) doc.blocks[id].unit = "kN*m";
    const r = calculate(doc);
    expect(r.get("2")?.matrixSize).toEqual({ height: 2, width: 1 });
    expect(r.get("3")).toMatchObject({ number: 8, unit: "kN*m" });
    expect(r.get("4")).toMatchObject({ number: 18, unit: "kN*m" });
    expect(r.get("5")?.error).toMatch(/célula \[1; 2\].*unidade compatível/);
    expect(r.get("7")?.error).toMatch(/variações de temperatura/);
  });

  it("extrai uma linha e uma coluna orientadas e usa a base da memória nos dois eixos", () => {
    const doc = memory(
      "A := [[1; 2; 3]; [4; 5; 6]]", "C := coluna(A; 1)", "R := linha(A; 0)",
      "C[1; 0]", "R[0; 2]", "A[2; 0]", "A[1; 3]", "A[1; 1 m]", "A[1]",
    );
    doc.indexBase = 0;
    const r = calculate(doc);
    expect(r.get("1")).toMatchObject({ display: "[[2]; [5]]", matrixSize: { height: 2, width: 1 } });
    expect(r.get("2")).toMatchObject({ display: "[[1; 2; 3]]", matrixSize: { height: 1, width: 3 } });
    expect(r.get("3")?.number).toBe(5);
    expect(r.get("4")?.number).toBe(3);
    expect(r.get("5")?.error).toMatch(/linha 2.*0 a 1/);
    expect(r.get("6")?.error).toMatch(/coluna 3.*0 a 2/);
    expect(r.get("7")?.error).toMatch(/índice da coluna.*inteiro adimensional/);
    expect(r.get("8")?.error).toMatch(/linha e da coluna/);
  });

  it("publica todos os nomes de uma vez e preserva valores e origens se a forma falhar", () => {
    const r = calculate(memory(
      "A := [[1; 2; 3]; [4; 5; 6]]", "[u; v] := coluna(A; 2)", "u", "v",
      "[u; v] := linha(A; 1)", "[u; v] := A", "[u; u] := [10; 20]", "u + v",
      "[u; v] := [u + v; u]", "u", "v",
    ));
    expect(r.get("2")?.number).toBe(2);
    expect(r.get("3")?.number).toBe(5);
    expect(r.get("4")?.error).toMatch(/2 valores.*anteriores foram mantidas/);
    expect(r.get("5")?.error).toMatch(/vetor, uma linha ou uma coluna/);
    expect(r.get("6")?.error).toMatch(/nomes distintos/);
    expect(r.get("7")).toMatchObject({ number: 7, definitionIds: new Set(["1"]) });
    expect(r.get("9")?.number).toBe(7);
    expect(r.get("10")?.number).toBe(2);
  });

  it("não deixa nomes pendentes após falha nem sombreia globais que não foram substituídas", () => {
    const doc = memory("g ::= 4", "[g; q] := [1]", "[z; m] := [2]", "g*m", "q");
    const r = calculate(doc);
    expect(r.get("3")).toMatchObject({ number: 4, unit: "m" });
    expect(r.get("4")?.unresolved?.definitionId).toBeUndefined();
    expect(visibleGlobals(doc, "3", "").map(({ name }) => name)).toEqual(["g"]);
    const next = calculate(memory("[m; q] := [2]", "m", "m := 4"));
    expect(next.get("1")?.unresolved?.definitionId).toBe("2");
  });

  it("conserva vírgula decimal, células com fórmulas e dados editáveis ao reabrir", () => {
    const source = "A := [[1,25; max(2; 3)]; [casos{0; 2; 3}; 4]]";
    const doc = memory(source, "C := coluna(A; 1)", "[x; y] := C", "x + y");
    for (const { source } of doc.blocks)
      expect(formulaSyntax(fromLatex(expressionLatex(source), true))).toEqual(formulaSyntax(source));
    const saved = serialize(doc);
    expect(JSON.parse(saved).blocks[0].syntax.expression.matrix[0][0]).toEqual({ n: 1.25 });
    expect(JSON.parse(saved).blocks[2].syntax.targets).toEqual(["x", "y"]);
    const r = calculate(deserialize(saved));
    expect(r.get("0")?.display).toBe("[[1,25; 3]; [3; 4]]");
    expect(r.get("3")?.number).toBe(4.25);
  });

  it("rastreia a dependência de matrizes globais sem perder a base da memória", () => {
    const doc = memory("A[0; 1]", "a ::= 2", "A ::= [[1; a]]");
    doc.indexBase = 0;
    expect(calculate(doc).get("0")?.number).toBe(2);
    const cycle = calculate(memory("A ::= [[1; a]]", "a ::= A[1; 2]"));
    expect(cycle.get("0")?.error).toMatch(/A → a → A/);
  });
});
