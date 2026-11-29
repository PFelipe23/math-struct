import { describe, expect, it } from "vitest";
import { calculate, expressionLatex } from "../src/core/engine";
import { deserialize, serialize } from "../src/core/file";
import { fromLatex } from "../src/core/latex";
import { blank, createBlock, type Equation } from "../src/core/model";
import { bisect } from "../src/core/root";
import { formulaSyntax, symbolTokens } from "../src/core/syntax";

function memory(...sources: string[]) {
  const doc = blank();
  doc.blocks = sources.map((source, i): Equation => ({
    ...createBlock("equation", 24, 90 * i),
    kind: "equation", id: String(i), source, precision: 10, unit: "", substitution: false,
  }));
  return doc;
}
const solve = (...sources: string[]) => calculate(memory(...sources));

describe("raiz escalar na folha", () => {
  it("aproxima sqrt(2) e distingue erro em x, resíduo e tolerância", () => {
    const results = solve("f(x) := x^2 - 2", "r := raiz(f; 1; 2; 1e-10; 100)", "2*r");
    const result = results.get("1")!;
    const x = result.number!;
    expect(Math.abs(x - Math.SQRT2)).toBeLessThan(1e-8);
    expect(Math.abs(x * x - 2)).toBeLessThan(1e-8);
    expect(x.toFixed(8)).toBe("1.41421356");
    const report = result.roots![0];
    expect(report).toMatchObject({ functionName: "f", tolerance: 1e-10, residueUnit: "", domainUnit: "" });
    expect(report.search).toMatchObject({
      status: "tolerance", estimate: { x, y: x * x - 2 },
    });
    if (report.search.status === "same-sign") throw new Error("Esperava convergência");
    expect(Math.abs(x - Math.SQRT2)).toBeLessThanOrEqual(report.search.error);
    expect(report.search.error).toBeLessThanOrEqual(report.tolerance);
    expect(results.get("2")?.number).toBe(2 * x);
  });

  it("preserva unidades de x e do resíduo, inclusive escalas diferentes", () => {
    const results = solve(
      "f(x) := x - 2 m",
      "r := raiz(f; 1 m; 300 cm; 0,1 mm; 100)",
      "r + 1 m",
      "g(x) := (x / (1 m) - 2) * @kN",
      "raiz(g; 100 cm; 3 m; 1 mm; 100)",
    );
    expect(results.get("1")).toMatchObject({
      number: 2, unit: "m",
      roots: [{ tolerance: 0.0001, toleranceUnit: "m", residueUnit: "m",
        search: { status: "exact", estimate: { x: 2, y: 0 } } }],
    });
    expect(results.get("2")).toMatchObject({ number: 3, unit: "m" });
    expect(results.get("4")).toMatchObject({
      number: 200, unit: "cm",
      roots: [{ tolerance: 0.1, toleranceUnit: "cm", residueUnit: "kN",
        search: { status: "exact", estimate: { x: 200, y: 0 } } }],
    });
  });

  it("reconhece os dois extremos sem iterações e preserva o valor dimensional", () => {
    const results = solve(
      "f(x) := x - 2 m",
      "raiz(f; 2 m; 3 m; 1 mm; 10)",
      "r := raiz(f; 1 m; 200 cm; 1 mm; 10)",
      "r - 2 m",
    );
    for (const id of ["1", "2"]) {
      expect(results.get(id)?.roots?.[0]).toMatchObject({
        domainUnit: "m", search: { status: "exact", iterations: 0, error: 0, estimate: { x: 2, y: 0 } },
      });
    }
    expect(results.get("3")?.number).toBe(0);
  });

  it("diagnostica raiz tangente sem sinal oposto e não reaproveita uma definição anterior", () => {
    const results = solve(
      "f(x) := (x - 2)^2", "r := 42",
      "r := raiz(f; 1; 3; 1e-10; 100)", "2*r",
    );
    const r = results.get("2");
    expect(r?.error).toMatch(/Sem mudança de sinal.*f\(1\) = 1.*f\(3\) = 1.*raiz tangente/);
    expect(r?.roots?.[0].search).toEqual({
      status: "same-sign", iterations: 0, endpoints: [{ x: 1, y: 1 }, { x: 3, y: 1 }],
    });
    expect(r?.value).toBeUndefined();
    expect(results.get("3")?.error).toMatch(/definição de r contém erro/);
  });

  it("diferencia intervalo invertido de esgotamento das iterações", () => {
    const results = solve(
      "f(x) := x^2 - 2", "raiz(f; 2; 1; 1e-12; 100)",
      "r := raiz(f; 1; 2; 1e-12; 1)", "r + 1",
    );
    expect(results.get("1")?.error).toMatch(/extremo inferior deve ser menor/);
    const r = results.get("2");
    expect(r?.error).toMatch(/não convergiu.*limite de iterações/i);
    expect(r?.number).toBeUndefined();
    expect(r?.display).toBeUndefined();
    expect(r?.roots?.[0].search).toEqual({
      status: "iteration-limit", iterations: 1, estimate: { x: 1.5, y: 0.25 }, error: 0.5,
    });
    expect(results.get("3")?.diagnostic?.cause?.regionId).toBe("2");
  });

  it("valida aridade, extremos, tolerância e limite de iterações", () => {
    const results = solve(
      "f(x) := x - 2 m", "g(x;y) := x-y", "raiz(g; 1; 3; 0,01; 100)",
      "raiz(f; 1 m; 3 s; 1 mm; 100)", "raiz(f; 1 m; 3 m; 0,01; 100)",
      "raiz(f; 1 m; 3 m; -1 mm; 100)", "raiz(f; 1 m; 3 m; 1 mm; 2,5)",
      "raiz(f; 1 m; 3 m; 1 mm; 1 m)", "raiz(f; 1 m; 3 m; 1 mm; 1025)",
      "raiz(f(2 m); 1 m; 3 m; 1 mm; 100)", "raiz(f; 1 m; 3 m; 1 mm)",
    );
    for (const [id, diagnostic] of [
      ["2", /único parâmetro/], ["3", /extremos.*unidades compatíveis/],
      ["4", /tolerância.*unidade compatível/], ["5", /tolerância.*positiva/],
      ["6", /iterações.*inteiro/], ["7", /iterações.*adimensional/], ["8", /1 a 1024/],
      ["9", /primeiro argumento.*nome/], ["10", /Use raiz\(função/],
    ] as const) {
      expect(results.get(id)?.error, id).toMatch(diagnostic);
    }
  });

  it("conserva o escopo da função, não registra cada ramo amostrado e pode ser chamada dentro de outra função", () => {
    const results = solve(
      "alvo := 2",
      "f(x) := casos{x <= 2; x - alvo; 2*(x - alvo)}",
      "alvo := 8", "resolver(a) := raiz(f; a; 3; 1e-6; 60)", "resolver(1)",
    );
    expect(results.get("3")?.error).toBeUndefined();
    const result = results.get("4")!;
    expect(result.number).toBe(2);
    expect(result.definitionIds).toEqual(new Set(["3", "1", "0"]));
    expect(result.symbols).toContainEqual({ name: "f", role: "function", definitionId: "1" });
    expect(result.branches).toBeUndefined();
    expect(result.roots?.[0].search.status).toBe("exact");
  });

  it("mostra a posição da falha de domínio e a origem na expressão da função", () => {
    const results = solve(
      "f(x) := 1/x", "raiz(f; -1; 1; 0,001; 60)",
      "g(x) := casos{x == 1,5; 3 s; (x - 1,8) * @m}",
      "raiz(g; 1; 2; 1e-8; 60)",
    );
    expect(results.get("1")?.error).toMatch(/Falha ao avaliar f\(0\).*finito/);
    expect(results.get("1")?.diagnostic?.cause?.regionId).toBe("0");
    expect(results.get("3")?.error).toMatch(/Falha ao avaliar g\(1,5\).*unidades compatíveis/);
    expect(results.get("3")?.value).toBeUndefined();
  });

  it("só diagnostica uma busca inválida quando seu trecho é avaliado", () => {
    const results = solve(
      "h(x;y) := x-y",
      "f(x) := casos{x <= 0; 8; raiz(h; 1; 3; 1e-6; 100)}",
      "f(0)", "f(1)",
    );
    expect(results.get("2")?.number).toBe(8);
    expect(results.get("3")?.diagnostic?.cause?.message).toMatch(/único parâmetro/);
  });

  it("usa diferenças de temperatura na tolerância e no resíduo", () => {
    const results = solve(
      "f(T) := T - 20 °C",
      "raiz(f; 50 °F; 30 °C; 0,01 Δ°C; 100)",
      "raiz(f; 50 °F; 30 °C; 0,01 °C; 100)",
      "g(T) := T", "raiz(g; 10 °C; 30 °C; 0,01 Δ°C; 100)",
    );
    expect(results.get("1")).toMatchObject({
      number: 68, unit: "°F", temperatureKind: "absolute",
      roots: [{ toleranceUnit: "Δ°F", residueUnit: "Δ°F", search: { status: "exact" } }],
    });
    expect(results.get("2")?.error).toMatch(/tolerância.*variação de temperatura/);
    expect(results.get("4")?.error).toMatch(/variação de temperatura.*como resíduo/);
  });

  it("mantém a notação visual e o cálculo após salvar e reabrir", () => {
    const source = "r := raiz(f_m; 1 m; 3 m; 0,001 mm; 100)";
    const latex = expressionLatex(source);
    expect(latex).toContain("\\operatorname{raiz}");
    expect(formulaSyntax(fromLatex(latex, true))).toEqual(formulaSyntax(source));
    expect(symbolTokens(source).find((token) => token.name === "f_m")?.call).toBe(true);
    const doc = deserialize(serialize(memory("f_m(x) := x - 2 m", fromLatex(latex, true))));
    expect(calculate(doc).get("1")?.display).toBe("2 m");
  });
});

describe("robustez aritmética da bisseção", () => {
  it("não perde sinais pequenos por underflow nem estoura a média em intervalos grandes", () => {
    expect(bisect((x) => (x - 0.25) * 1e-200, 0, 1, 1e-6, 100)).toMatchObject({
      status: "exact", estimate: { x: 0.25, y: 0 },
    });
    expect(bisect((x) => x / 2, -Number.MAX_VALUE, Number.MAX_VALUE, 1e-6, 100)).toMatchObject({
      status: "exact", estimate: { x: 0, y: 0 },
    });
  });

  it("não confirma o resultado se a precisão numérica esgotar antes da tolerância", () => {
    const epsilon = Number.EPSILON;
    expect(bisect((x) => (x - 1) - epsilon / 2, 1, 1 + epsilon, 1e-20, 100)).toMatchObject({
      status: "precision-limit", error: epsilon,
    });
  });
});
