import { expect, it } from "vitest";
import { calculate, expressionLatex } from "../src/core/engine";
import { serialize, deserialize } from "../src/core/file";
import { fromLatex } from "../src/core/latex";
import { blank, createBlock, type UnitDefinition } from "../src/core/model";
import { resolveUnits } from "../src/core/units";

const unit = (
  symbol: string,
  factor: number,
  reference: string,
): UnitDefinition => ({ symbol, factor, reference });
function memory(
  rows: [source: string, output?: string][],
  customUnits: UnitDefinition[],
) {
  const doc = blank();
  doc.customUnits = customUnits;
  doc.blocks = rows.map(([source, unit = ""], index) => ({
    ...createBlock("equation", 30, 30 + index * 80),
    id: `eq-${index}`,
    kind: "equation",
    source,
    unit,
    precision: 10,
    substitution: false,
  }));
  return doc;
}

it("persiste a escala e preserva a unidade explícita durante o ciclo visual", () => {
  const doc = memory(
    [["3 uFrc"], ["10 kN", "uFrc"], ["3*@uFrc"], ["uFrc := 7"], ["3*uFrc"]],
    [unit("uFrc", 2, "kN")],
  );
  const file = serialize(doc);
  expect(JSON.parse(file).blocks[0].syntax.expression.args[1]).toEqual({
    unit: "uFrc",
  });
  const reopened = deserialize(file);
  expect(reopened.customUnits).toEqual(doc.customUnits);
  const names = resolveUnits(reopened.customUnits).names;
  const tex = expressionLatex("3 uFrc", undefined, true, names);
  expect(tex).toContain("ms-role=unit");
  expect(fromLatex(tex, true)).toContain("@uFrc");
  const r = calculate(reopened);
  expect([...r.values()].map((x) => x.display)).toEqual([
    "6 kN",
    "5 uFrc",
    "6 kN",
    "7",
    "21",
  ]);
  // The same expression is parsed and evaluated in two independent registries.
  expect(
    calculate({ ...doc, customUnits: undefined }).get("eq-0")?.error,
  ).toBeTruthy();
  expect(
    calculate({ ...doc, customUnits: [unit("uFrc", 4, "kN")] }).get("eq-0")
      ?.display,
  ).toBe("12 kN");
  expect(calculate(doc).get("eq-0")?.display).toBe("6 kN");
});

it("resolve unidades compostas e referências adiantadas independentemente da ordem do cadastro", () => {
  const definitions = [
    unit("uStress", 3, "uFrc/uArea"),
    unit("uArea", 2, "mm²"),
    unit("uFrc", 2, "N"),
  ];
  for (const list of [definitions, [...definitions].reverse()]) {
    const doc = memory(
      [
        ["4 uStress", "MPa"],
        ["12 MPa", "uFrc/uArea"],
        ["f(x) := x uFrc"],
        ["f(2)", "N"],
      ],
      list,
    );
    // A factor with a variable uses explicit unit syntax.
    if (doc.blocks[2].kind === "equation")
      doc.blocks[2].source = "f(x) := x * @uFrc";
    expect(resolveUnits(list).errors.size).toBe(0);
    expect([...calculate(doc).values()].map((r) => r.display)).toEqual([
      "12 MPa",
      "12 uFrc/uArea",
      undefined,
      "4 N",
    ]);
  }
});

it("diagnostica reservados, referências ausentes, duplicatas, escala inválida e ciclos sem perder unidades válidas", () => {
  const units = [
    unit("kN", 7, "N"),
    unit("Apoio", 2, "Outra"),
    unit("Outra", 3, "Apoio"),
    unit("Ausente", 1, "semReferencia"),
    unit("Repetida", 1, "N"),
    unit("Repetida", 4, "N"),
    unit("SemDimensao", 1, "m/m"),
    unit("Negativa", -1, "m"),
    unit("uFrc", 2, "kN"),
  ];
  const registry = resolveUnits(units);
  expect([...registry.units.keys()]).toEqual(["uFrc"]);
  for (const [index, message] of [
    [0, /reservado/],
    [1, /Apoio → Outra → Apoio/],
    [2, /Apoio → Outra → Apoio/],
    [3, /semReferencia/],
    [4, /duplicado/],
    [5, /duplicado/],
    [6, /dimensão física/],
    [7, /positivo/],
  ] as const)
    expect(registry.errors.get(index)).toMatch(message);
  const doc = deserialize(
    serialize(memory([["2 kN"], ["3 uFrc"], ["1 @Apoio"]], units)),
  );
  const r = calculate(doc);
  expect(r.get("eq-0")?.display).toBe("2 kN");
  expect(r.get("eq-1")?.display).toBe("6 kN");
  expect(r.get("eq-2")?.error).toMatch(/Ciclo/);
});

it("mostra as duas dimensões na saída incompatível e mantém a definição para outras fórmulas", () => {
  const doc = memory(
    [
      ["tensao := 4 MPa", "m"],
      ["tensao", "N/mm²"],
      ["tensao", "MPa"],
      ["f(x) := x + tensao"],
      ["f(2 MPa)", "N/mm^2"],
    ],
    [],
  );
  const r = calculate(doc);
  expect(r.get("eq-0")?.error).toMatch(/pressão.*comprimento/i);
  expect(r.get("eq-0")?.value).toBeDefined();
  expect(r.get("eq-1")?.number).toBeCloseTo(4);
  expect(r.get("eq-2")?.number).toBeCloseTo(4);
  expect(r.get("eq-4")?.number).toBeCloseTo(6);
});

it("resolve um sistema de rigidez com unidades do documento após salvar e reabrir", () => {
  const doc = memory(
    [
      ["K := [[2 uFrc/m; -1 uFrc/m; 0 uFrc/m]; [-1 uFrc/m; 2 uFrc/m; -1 uFrc/m]; [0 uFrc/m; -1 uFrc/m; 2 uFrc/m]]"],
      ["F := [0 uFrc; 0 uFrc; 4 uFrc]"],
      ["u := resolverLinear(K; F)", "uLen"],
      ["u[3;1]", "m"],
      ["Ku := K*u"],
      ["Ku[3;1]", "uFrc"],
      ["v := resolverLinear(K; F)", "s"],
      ["v[2;1]", "uLen"],
    ],
    [unit("uFrc", 2, "kN"), unit("uLen", 0.01, "m")],
  );
  const r = calculate(deserialize(serialize(doc)));
  const solution = r.get("eq-2")!;
  expect(solution.error).toBeUndefined();
  expect(solution.display).toBe("[[100 uLen]; [200 uLen]; [300 uLen]]");
  expect(r.get("eq-3")?.number).toBeCloseTo(3);
  expect(r.get("eq-5")).toMatchObject({ unit: "uFrc" });
  expect(r.get("eq-5")?.number).toBeCloseTo(4);
  expect(r.get("eq-6")?.error).toMatch(/comprimento.*tempo/i);
  expect(r.get("eq-7")?.number).toBeCloseTo(200);
  expect(solution.systems?.[0].residualUnit).toBe("kN");
  expect(solution.systems?.[0].residualNorm).toBeLessThan(1e-10);
  expect(solution.systems?.[0].scaledResidual).toBeLessThan(1e-15);
});

it("carrega o cadastro ao avaliar a função de uma busca escalar", () => {
  const doc = memory(
    [["desvio(x) := x - 125 uLen"], ["raiz(desvio; 0 uLen; 200 uLen; 0.000001 uLen; 100)", "uLen"]],
    [unit("uLen", 0.01, "m")],
  );
  const root = calculate(doc).get("eq-1")!;
  expect(root.error).toBeUndefined();
  expect(root.unit).toBe("uLen");
  expect(root.number).toBeCloseTo(125, 6);
  expect(root.roots?.[0].domainUnit).toBe("m");
});

it("trata unidades proporcionais de temperatura como variações em fórmulas e gráficos", () => {
  const doc = memory(
    [["@uStep + 2 Δ°C", "uStep"], ["20 °C + 2 uStep", "°C"]],
    [unit("uStep", 2, "Δ°C")],
  );
  doc.blocks.push({
    ...createBlock("plot", 30, 200),
    kind: "plot",
    id: "plot",
    expression: "x + 2 Δ°C",
    variable: "x",
    start: "0 uStep",
    end: "2 uStep",
    xUnit: "uStep",
    yUnit: "uStep",
  });
  const r = calculate(doc);
  expect(r.get("eq-0")).toMatchObject({ number: 2, unit: "uStep", temperatureKind: "difference" });
  expect(r.get("eq-1")).toMatchObject({ number: 24, unit: "°C", temperatureKind: "absolute" });
  expect(r.get("plot")?.error).toBeUndefined();
  expect(r.get("plot")?.plot?.points.at(-1)).toEqual([2, 3]);
});
