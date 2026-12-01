import { describe, expect, it } from "vitest";
import { calculate, measure } from "../src/core/engine";
import { blank, createBlock, type Equation, type Worksheet } from "../src/core/model";
import { beam, oscillator } from "../src/data/examples";

type Results = ReturnType<typeof calculate>;
type Bound = { absolute: number } | { relative: number };

function reference(actual: number, expected: number, unit: string, bound: Bound) {
  const absolute = "absolute" in bound;
  const limit = absolute ? bound.absolute : bound.relative;
  const difference = Math.abs(actual - expected);
  const error = absolute ? difference : difference / Math.abs(expected);
  expect(Number.isFinite(actual)).toBe(true);
  expect(error, `${actual} ${unit} comparado a ${expected} ${unit} (${absolute ? "absoluto" : "relativo"})`)
    .toBeLessThanOrEqual(limit);
}

function scalarIn(results: Results, id: string, unit: string) {
  const result = results.get(id);
  expect(result?.error, id).toBeUndefined();
  const value = result?.value;
  if (value === undefined || (typeof value === "object" && "kind" in value &&
    (value.kind === "vector" || value.kind === "matrix")))
    throw new Error(`${id}. Esperado um escalar interno.`);
  const converted = measure(value, unit);
  expect(converted.u).toBe(unit);
  return converted.n;
}

function worksheet(sources: [id: string, source: string, unit?: string][]) {
  const doc = blank();
  doc.blocks = sources.map(([id, source, unit = ""], index): Equation => ({
    ...createBlock("equation", 0, index * 72),
    kind: "equation", id, source, unit, precision: 10, substitution: false,
  }));
  return doc;
}

function changeEquation(doc: Worksheet, id: string, change: Partial<Equation>): Worksheet {
  return {
    ...doc,
    blocks: doc.blocks.map((block) => block.kind === "equation" && block.id === id
      ? { ...block, ...change }
      : block),
  };
}

describe("referências numéricas do motor", () => {
  it("confere o momento analítico da viga com carga em kN/m e comprimento em cm", () => {
    const doc = changeEquation(beam(), "span", { source: "L := 600 cm" });
    const results = calculate(doc);
    expect(scalarIn(results, "load", "kN/m")).toBe(12);
    expect(scalarIn(results, "span", "m")).toBe(6);
    // M_max = qL²/8 e R = qL/2 para a carga uniforme.
    reference(scalarIn(results, "moment", "kN*m"), 54, "kN·m", { absolute: 1e-12 });
    reference(scalarIn(results, "reaction", "kN"), 36, "kN", { absolute: 1e-12 });
  });

  it("recupera a condição inicial do oscilador no primeiro ponto calculado", () => {
    const results = calculate(oscillator());
    expect(results.get("osc-plot")?.error).toBeUndefined();
    reference(scalarIn(results, "amplitude", "mm"), 20, "mm", { absolute: 1e-12 });
    const plot = results.get("osc-plot")?.plot;
    expect(plot).toMatchObject({ xUnit: "s", yUnit: "mm" });
    const point = plot?.points[0];
    if (!point) throw new Error("A curva do oscilador precisa incluir t = 0 s.");
    expect(point[0]).toBe(0);
    // exp(0) = cos(0) = 1 e sin(0) = 0, logo u(0) = A_0.
    reference(point[1], 20, "mm", { absolute: 1e-12 });
  });

  it.each([1e-250, 1e250])("preserva magnitude e escala em uma cadeia com parâmetro %s", (scale) => {
    const doc = worksheet([
      ["base", `base := ${scale} N`],
      ["soma", "somarBase(x) := x + base"],
      ["duplica", "duplicar(x) := 2*somarBase(x)"],
      ["valor", "duplicar(0,5*base)", "kN"],
    ]);
    // (0,5 + 1) × 2 × 10⁻³ kN por N.
    reference(scalarIn(calculate(doc), "valor", "kN"), scale * 0.003, "kN", { relative: 1e-14 });
  });

  it("exibe duas casas para 1/3 e triplica o valor interno ao chamar outra função", () => {
    const doc = worksheet([
      ["terco", "terco := 1/3"],
      ["triplo", "triplicar(x) := 3*x"],
      ["resultado", "triplicar(terco)"],
    ]);
    const initial = calculate(doc);
    const reduced = calculate(changeEquation(doc, "terco", { precision: 2 }));
    expect(initial.get("terco")?.display).toBe("0,3333333333");
    expect(reduced.get("terco")?.display).toBe("0,33");
    expect(reduced.get("terco")?.value).toBe(initial.get("terco")?.value);
    reference(scalarIn(reduced, "terco", ""), 1 / 3, "adimensional", { absolute: Number.EPSILON });
    expect(reduced.get("resultado")?.value).toBe(initial.get("resultado")?.value);
    reference(scalarIn(reduced, "resultado", ""), 1, "adimensional", { absolute: Number.EPSILON });
  });

  it("confere solução e resíduo de um sistema de rigidez e mantém a auditoria ao arredondar a exibição", () => {
    const doc = worksheet([
      ["rigidez", "K := [[3 kN/m; 1 kN/m]; [2 kN/m; 7 kN/m]]"],
      ["forcas", "F := [1000 N; 2 kN]"],
      ["solucao", "u := resolverLinear(K; F)", "m"],
      ["u1", "u[1; 1]", "m"],
      ["u2", "u[2; 1]", "m"],
    ]);
    const initial = calculate(doc);
    const reduced = calculate(changeEquation(doc, "solucao", { precision: 2 }));
    expect(reduced.get("solucao")?.display).toBe("[[0,26 m]; [0,21 m]]");
    expect(reduced.get("solucao")?.display).not.toBe(initial.get("solucao")?.display);
    const x = scalarIn(reduced, "u1", "m"), y = scalarIn(reduced, "u2", "m");
    expect(x).toBe(scalarIn(initial, "u1", "m"));
    expect(y).toBe(scalarIn(initial, "u2", "m"));
    // Eliminação analítica em kN dá u₁ = 5/19 m e u₂ = 4/19 m.
    reference(x, 5 / 19, "m", { absolute: 3e-15 });
    reference(y, 4 / 19, "m", { absolute: 3e-15 });

    const report = reduced.get("solucao")?.systems?.[0];
    expect(report).toEqual(initial.get("solucao")?.systems?.[0]);
    if (!report) throw new Error("A solução precisa incluir a auditoria de resíduo.");
    expect(report.residualUnit).toBe("N");
    const residuals = [3000*x + 1000*y - 1000, 2000*x + 7000*y - 2000];
    expect(report.residual).toHaveLength(2);
    report.residual.forEach((reported, i) => {
      reference(reported, residuals[i], "N", { absolute: 2e-12 });
      reference(reported, 0, "N", { absolute: 2e-12 });
    });
    reference(report.residualNorm, 0, "N", { absolute: 2e-12 });
    reference(report.scaledResidual, 0, "adimensional", { absolute: 1e-15 });
  });

  it("confere a raiz e o resíduo dimensional com tolerâncias distintas da exibição", () => {
    const doc = worksheet([
      ["funcao", "f(x) := (x / (1 m))^2 * (1 kN) - 2 kN"],
      ["raiz", "r := raiz(f; 1 m; 200 cm; 0,000001 mm; 100)", "m"],
    ]);
    const initial = calculate(doc);
    const reduced = calculate(changeEquation(doc, "raiz", { precision: 2 }));
    expect(reduced.get("raiz")?.display).toBe("1,4 m");
    expect(reduced.get("raiz")?.display).not.toBe(initial.get("raiz")?.display);
    const x = scalarIn(reduced, "raiz", "m");
    expect(x).toBe(scalarIn(initial, "raiz", "m"));
    reference(x, Math.SQRT2, "m", { absolute: 1e-9 });

    const report = reduced.get("raiz")?.roots?.[0];
    expect(report).toEqual(initial.get("raiz")?.roots?.[0]);
    expect(report).toMatchObject({
      domainUnit: "m", residueUnit: "kN", tolerance: 1e-9, toleranceUnit: "m",
    });
    if (report?.search.status !== "tolerance") throw new Error("Esperada convergência por tolerância em x.");
    expect(report.search.error).toBeLessThanOrEqual(report.tolerance);
    expect(report.search.estimate.x).toBe(x);
    reference(report.search.estimate.y, x * x - 2, "kN", { absolute: 2e-15 });
    reference(report.search.estimate.y, 0, "kN", { absolute: 3e-9 });
  });
});
