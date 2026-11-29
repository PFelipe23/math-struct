import { describe, expect, it } from "vitest";
import { calculate, expressionLatex } from "../src/core/engine";
import { deserialize, serialize } from "../src/core/file";
import { fromLatex } from "../src/core/latex";
import { CONDITION_WARNING, linearResidual, solveLinearSystem } from "../src/core/linearSystem";
import { blank, createBlock, type Equation } from "../src/core/model";
import { formulaSyntax } from "../src/core/syntax";

function sheet(...sources: string[]) {
  return {
    ...blank(),
    blocks: sources.map((source, i): Equation => ({
      ...createBlock("equation", 20, i * 120),
      kind: "equation", id: String(i), source, unit: "", precision: 9, substitution: false,
    })),
  };
}
const stiffness = "K := [[2 kN/m; -1 kN/m; 0 kN/m]; [-1 kN/m; 2 kN/m; -1 kN/m]; [0 kN/m; -1 kN/m; 2 kN/m]]";

describe("fatoração e diagnóstico do sistema linear", () => {
  it("permuta as linhas e o lado direito sem modificar as entradas", () => {
    const a = [[0, 1], [1, 1]], b = [1, 3];
    const r = solveLinearSystem(a, b);
    expect(r.solution).toEqual([2, 1]);
    expect(r.reciprocalCondition).toBe(0.25);
    expect(a).toEqual([[0, 1], [1, 1]]);
    expect(b).toEqual([1, 3]);
  });

  it("calcula o resíduo dimensional e o escalonado a partir da solução fornecida", () => {
    const audit = linearResidual([[10, 0], [3, 4]], [30, 7], [2, 1]);
    expect(audit.residual).toEqual([-10, 3]);
    expect(audit.residualNorm).toBe(10);
    expect(audit.scaledResidual).toBeCloseTo(0.2, 14);
    expect(linearResidual([[2]], [0], [0])).toEqual({ residual: [0], residualNorm: 0, scaledResidual: 0 });
    expect(linearResidual([[2]], [0], [0.5])).toEqual({ residual: [1], residualNorm: 1, scaledResidual: 1 });
  });

  it("separa identidade, sistema sensível e matriz singular na precisão disponível", () => {
    const identity = solveLinearSystem([[1, 0], [0, 1]], [2, 3]);
    expect(identity.reciprocalCondition).toBe(1);
    const near = [[1, 1], [1, 1 + 1e-12]];
    const rhs = [2, 2 + 1e-12];
    const result = solveLinearSystem(near, rhs);
    expect(result.reciprocalCondition).toBeGreaterThan(0);
    expect(result.reciprocalCondition).toBeLessThan(CONDITION_WARNING);
    expect(result.reciprocalCondition).toBeCloseTo(2.5e-13, 15);
    expect(linearResidual(near, rhs, result.solution).scaledResidual).toBeLessThan(1e-15);
    expect(() => solveLinearSystem([[1, 1], [1, 1]], [2, 2])).toThrow(/singular.*etapa 2/i);
    expect(() => solveLinearSystem([[1, 0], [0, 1e-20]], [1, 1])).toThrow(/singular na precisão/i);
  });

  it("conserva o indicador sob mudança uniforme de escala e evita overflow intermediário", () => {
    for (const scale of [1e-250, 1e250]) {
      const a = [[0, scale], [scale, scale]], b = [scale, 3 * scale];
      const r = solveLinearSystem(a, b);
      expect(r.reciprocalCondition).toBeCloseTo(0.25, 14);
      expect(r.solution[0]).toBeCloseTo(2, 14);
      expect(r.solution[1]).toBeCloseTo(1, 14);
      expect(linearResidual(a, b, r.solution).scaledResidual).toBeLessThan(1e-15);
    }
    const a = [[0.75, 0.75], [0.75, -0.75]], b = [1.5e308, 0];
    const { solution } = solveLinearSystem(a, b);
    expect(solution.map((x) => x / 1e308)).toEqual([1, 1]);
    expect(linearResidual(a, b, solution).scaledResidual).toBeLessThan(1e-15);
    expect(() => solveLinearSystem([[1e-309]], [1])).toThrow(/faixa numérica/);
  });
});

describe("sistemas lineares na folha", () => {
  it("resolve K em kN/m e F em kN, devolve uma coluna em m e mede o resíduo em kN", () => {
    const doc = sheet(stiffness, "F := [0 kN; 0 kN; 4 kN]", "u := resolverLinear(K; F)",
      "u[1; 1]", "u[2; 1]", "u[3; 1]", "Ku := K*u", "Ku[3; 1]");
    doc.blocks[7].unit = "kN";
    const results = calculate(doc);
    const u = results.get("2")!;
    expect(u.error).toBeUndefined();
    expect(u.display).toBe("[[1 m]; [2 m]; [3 m]]");
    expect(u.matrixSize).toEqual({ height: 3, width: 1 });
    expect(u.definitionIds).toEqual(new Set(["0", "1"]));
    for (const i of [1, 2, 3]) {
      expect(results.get(String(i + 2))?.number).toBeCloseTo(i, 13);
      expect(results.get(String(i + 2))?.unit).toBe("m");
    }
    expect(results.get("7")?.number).toBeCloseTo(4, 13);
    const report = u.systems![0];
    expect(report.residualUnit).toBe("kN");
    expect(report.residualNorm).toBeLessThan(1e-10);
    expect(report.scaledResidual).toBeLessThan(1e-15);
  });

  it("aceita coluna, prefixos mistos e atribuição conjunta com base zero e reabertura", () => {
    const doc = sheet("K := [[2 N/mm; 0 kN/m]; [0 N/mm; 1 kN/m]]",
      "F := [[4000 N]; [3 kN]]", "u := resolverLinear(K; F)", "u[1; 0]",
      "[a; b] := u", "a + b");
    doc.indexBase = 0;
    doc.blocks[3].unit = "mm";
    const reopened = deserialize(serialize(doc));
    const r = calculate(reopened);
    expect(r.get("2")?.display).toBe("[[2 m]; [3 m]]");
    expect(r.get("3")).toMatchObject({ number: 3000, unit: "mm" });
    expect(r.get("5")).toMatchObject({ number: 5, unit: "m" });
    expect(r.get("2")?.systems?.[0].residualUnit).toBe("N");
    const formula = (reopened.blocks[2] as Equation).source;
    expect(formulaSyntax(fromLatex(expressionLatex(formula), true))).toEqual(formulaSyntax(formula));
  });

  it("invalida a solução anterior e diferencia tamanho, forma e unidades", () => {
    const doc = sheet("K := [[1; 0]; [0; 1]]", "F := [2; 3]", "u := resolverLinear(K; F)", "u[1;1]");
    expect(calculate(doc).get("3")?.number).toBe(2);
    doc.blocks[0].source = "K := [[1; 1]; [1; 1]]";
    const invalid = calculate(doc);
    expect(invalid.get("2")?.error).toMatch(/singular/);
    expect(invalid.get("2")?.display).toBeUndefined();
    expect(invalid.get("2")?.systems).toBeUndefined();
    expect(invalid.get("3")?.diagnostic?.cause?.message).toMatch(/singular/);
    const r = calculate(sheet(
      "K := [[1; 0]; [0; 1]]", "resolverLinear(K; [1; 2; 3])",
      "resolverLinear([[1; 0; 0]; [0; 1; 0]]; [1; 2])",
      "resolverLinear(K; [[1; 2]])", "resolverLinear(K; [1 N; 2 s])",
      "resolverLinear([[1 N; 0 m]; [0 N; 1 N]]; [1; 2])",
      "resolverLinear(K; [10 °C; 20 °C])",
    ));
    for (const [id, message] of [
      ["1", /3 termos.*ordem 2/], ["2", /quadrada.*2 × 3/], ["3", /matriz de uma coluna/],
      ["4", /unidade compatível/], ["5", /unidade compatível/], ["6", /variações de temperatura/],
    ] as const) {
      expect(r.get(id)?.error, id).toMatch(message);
      expect(r.get(id)?.value).toBeUndefined();
    }
  });

  it("mantém cancelamento dimensional e variações de temperatura", () => {
    const r = calculate(sheet(
      "u := resolverLinear([[2 N]]; [4 kN])", "u[1; 1]",
      "T := resolverLinear([[2]]; [18 Δ°F])", "T[1; 1]",
    ));
    expect(r.get("1")).toMatchObject({ number: 2000, unit: "" });
    expect(r.get("3")).toMatchObject({ number: 5, unit: "ΔK", temperatureKind: "difference" });
    expect(r.get("2")?.systems?.[0].residualUnit).toBe("Δ°F");
  });
});
