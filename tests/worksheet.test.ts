import { describe, expect, it } from "vitest";
import { calculate, expressionLatex } from "../src/core/engine";
import { serialize, deserialize } from "../src/core/file";
import { fromLatex } from "../src/core/latex";
import {
  blank,
  createBlock,
  placeBlock,
  type Equation,
  type Worksheet,
} from "../src/core/model";
import { beam, oscillator } from "../src/data/examples";
import { formulaSyntax } from "../src/core/syntax";

function patch(d: Worksheet, id: string, data: Partial<Equation>) {
  const b = d.blocks.find((b) => b.id === id);
  if (b) Object.assign(b, data);
}
function worksheet(lines: string[]) {
  const d = blank();
  d.blocks = lines.map((source, i) => ({
    ...createBlock("equation", 0, i * 70),
    kind: "equation",
    id: String(i),
    source,
    precision: 5,
    unit: "",
    substitution: false,
  }));
  return d;
}
function result(source: string, unit = "") {
  const d = worksheet([source]);
  patch(d, "0", { unit });
  return calculate(d).get("0")!;
}
describe("cálculo verificável", () => {
  it.each([
    ["6 m", 54, 36],
    ["600 cm", 54, 36],
    ["8 m", 96, 48],
  ])("recalcula o vão %s", (L, M, R) => {
    const d = beam();
    patch(d, "span", { source: "L := " + L });
    const r = calculate(d);
    expect(r.get("moment")?.number).toBeCloseTo(Number(M));
    expect(r.get("reaction")?.number).toBeCloseTo(Number(R));
    const { points, domain } = r.get("beam-plot")!.plot!;
    expect(points[0]?.[1]).toBe(0);
    expect(points.find((point) => point?.[0] === domain[1] / 2)?.[1]).toBeCloseTo(Number(M));
    expect(points.at(-1)?.[1]).toBe(0);
  });
  it("confere unidade, frequência, posição inicial e resposta analítica do oscilador", () => {
    const r = calculate(oscillator());
    expect([...r.values()].filter((v) => v.error)).toEqual([]);
    expect(r.get("frequency")!.number).toBe(10);
    const curve = r.get("osc-plot")!.plot!;
    expect(curve.points[0]![1]).toBeCloseTo(20);
    const t = 1.5,
      w = 10 * Math.sqrt(1 - 0.08 ** 2);
    expect(curve.points.find((p) => p?.[0] === t)?.[1]).toBeCloseTo(
      20 * Math.exp(-0.8 * t) * (Math.cos(w * t) + (0.8 / w) * Math.sin(w * t)),
      8,
    );
  });
  it.each([
    ["2,5 cm", "mm", 25],
    ["1 tf", "kN", 9.80665],
    ["1 MPa", "N/mm^2", 1],
    ["sin(90 deg)", "", 1],
    ["-2^2", "", -4],
    ["2^3^2", "", 512],
    ["min(2,5;3)", "", 2.5],
    ["0 kN", "N", 0],
    ["1 kN*m", "N*mm", 1e6],
    ["sqrt(16 cm^4)", "cm^2", 4],
    ["1 kN / (1 N)", "", 1000],
  ])("%s em %s", (s, u, n) =>
    expect(result(String(s), String(u)).number).toBeCloseTo(Number(n)),
  );
  it.each([
    "3 m + 2 kN",
    "sqrt(-1)",
    "1/0",
    "sin(3 m)",
    "1 m +",
    "foo(2)",
    "dados[2]",
    "x.a",
    "1 < 2 < 3",
  ])("marca erro em %s", (s) => expect(result(s).error).toBeTruthy());
  it("rejeita saída incompatível", () =>
    expect(result("2 m", "kN").error).toBeTruthy());
  it("não reutiliza resultados após erro", () => {
    const d = beam();
    patch(d, "span", { source: "L := 6 m + 1 kN" });
    const r = calculate(d);
    for (const k of ["span", "moment", "beam-plot"])
      expect(r.get(k)?.error).toBeTruthy();
  });
  it("segue páginas, linhas e colunas e conserva o escopo da função", () => {
    const d = worksheet(["a := 2", "f(x) := a*x", "a := 3", "f(4) + a"]);
    expect(calculate(d).get("3")?.number).toBe(11);
    patch(d, "1", { y: 0, x: 120 });
    expect(calculate(d).get("3")?.number).toBe(11);
    patch(d, "1", { x: 0 });
    patch(d, "0", { x: 150 });
    expect(calculate(d).get("1")?.error).toContain("não foi definido");
    const b = beam();
    patch(b, "span", { y: 820 });
    expect(calculate(b).get("moment")?.error).toContain("não foi definido");
  });
  it("desempata posições idênticas pelo ID mesmo com grafias Unicode equivalentes", () => {
    const doc = worksheet(["b := a + 1", "a := 2"]);
    Object.assign(doc.blocks[0], { id: "é", x: 2400.5, y: 3000.25 });
    Object.assign(doc.blocks[1], { id: "e\u0301", x: 2400.5, y: 3000.25 });
    const expected = calculate(doc);
    expect([...expected.keys()]).toEqual(["e\u0301", "é"]);
    expect(expected.get("é")?.number).toBe(3);
    const reopened = deserialize(
      serialize({ ...doc, blocks: [...doc.blocks].reverse() }),
    );
    expect(calculate(reopened)).toEqual(expected);
  });
  it("identifica as duas origens quando um nome capturado também é usado na chamada", () => {
    const doc = worksheet([
      "a := 2",
      "f(x) := a*x",
      "a := 10",
      "f(3)",
      "a + f(3)",
      "f(a) := a+1",
      "f(8)",
      "g(m) := m+1",
      "g(8)",
    ]);
    const results = calculate(doc);
    expect(results.get("3")?.number).toBe(6);
    expect(results.get("4")?.number).toBe(16);
    expect(results.get("4")?.definitionIds).toEqual(new Set(["2", "1", "0"]));
    expect(results.get("5")?.dependencies.size).toBe(0);
    expect(results.get("6")?.number).toBe(9);
    expect([...results.get("6")!.dependencies]).toEqual([["f", "5"]]);
    expect(results.get("7")?.latex).not.toContain("\\mathrm{m}");
    expect(results.get("8")?.number).toBe(9);
  });
  it("localiza o uso antecipado e a primeira definição na ordem de leitura", () => {
    const doc = worksheet([
      "L + 1",
      "f(3)",
      "a := 4",
      "L := 2",
      "L := 10",
      "f(x) := a*x",
      "L+1",
    ]);
    doc.blocks.reverse();
    const results = calculate(doc);
    expect(results.get("0")?.unresolved).toEqual({
      symbol: "L",
      regionId: "0",
      definitionId: "3",
    });
    expect(results.get("1")?.unresolved).toEqual({
      symbol: "f",
      regionId: "1",
      definitionId: "5",
    });
    expect([...results.keys()].filter((id) => results.get(id)?.error)).toEqual([
      "0",
      "1",
    ]);
    expect(results.get("6")?.number).toBe(11);
    patch(doc, "0", { x: 200 });
    patch(doc, "3", { x: 0, y: 0 });
    expect(calculate(doc).get("0")).toMatchObject({ number: 3 });
    expect(calculate(doc).get("0")?.unresolved).toBeUndefined();
  });
  it("usa somente coordenadas do documento ao mudar a projeção de impressão", () => {
    const doc = worksheet([
      "v",
      "a := 2",
      "f(x) := a*x",
      "a := 10",
      "f(3)",
      "v := 5",
    ]);
    const expected = calculate(doc);
    const landscape = {
      ...doc,
      print: {
        paper: "A3",
        orientation: "landscape",
        breaks: [
          ...doc.print.breaks,
          { id: "p2", name: "Resultados", startY: 210 },
        ],
        scale: 0.7,
        area: { x: 0, y: 210, w: 500, h: 100 },
      },
    };
    expect(expected.get("4")?.number).toBe(6);
    expect(expected.get("0")?.error).toContain("v");
    expect(calculate(landscape)).toEqual(expected);
  });
  it("mantém o nome no diagnóstico mesmo quando lembra uma mensagem de unidades", () => {
    const r = result("unitRate + 1");
    expect(r.error).toContain("unitRate ainda não foi definido");
    expect(r.unresolved).toMatchObject({ symbol: "unitRate", regionId: "0" });
    expect(r.unresolved?.definitionId).toBeUndefined();
  });
  it("permite que um nome e uma unidade homônimos existam", () => {
    const d = worksheet(["m := 3 kg", "a := 2 m", "F := m*a"]);
    patch(d, "2", { unit: "kg*m" });
    expect(calculate(d).get("2")?.number).toBe(6);
  });
  it("produz substituição e vínculos com as definições", () => {
    const d = beam();
    patch(d, "moment", { substitution: true });
    const v = calculate(d).get("moment")!;
    expect(v.substitution).toContain("12");
    expect([...v.dependencies]).toEqual([
      ["q", "load"],
      ["L", "span"],
    ]);
  });
});
describe("arquivo e notação", () => {
  it("preserva ordem, posições, unidades, alvos e fórmulas ao reabrir", () => {
    for (const d of [beam(), oscillator()]) {
      const s = serialize(d);
      expect(deserialize(s)).toEqual(d);
      expect(
        JSON.parse(s).blocks.find((b: Equation) => b.kind === "equation").syntax
          .expression,
      ).toBeTruthy();
    }
  });
  it("usa a expressão editável como origem e regenera a árvore publicada", () => {
    const obj = JSON.parse(serialize(beam()));
    const b = obj.blocks.find((v: Equation) => v.id === "span");
    b.source = "L := 8 m";
    expect(
      calculate(deserialize(JSON.stringify(obj))).get("moment")?.number,
    ).toBe(96);
  });
  it("rejeita versão, IDs repetidos e imagens externas", () => {
    const d = beam();
    expect(() =>
      deserialize(serialize(d).replace('"version": 2', '"version": 99')),
    ).toThrow();
    d.blocks[1].id = d.blocks[0].id;
    expect(() => deserialize(serialize(d))).toThrow();
    expect(() =>
      deserialize(
        serialize(beam()).replace("sketch:beam", "https://externo/imagem"),
      ),
    ).toThrow();
  });
  it("aceita LaTeX com fração, subscrito, potência e vírgula decimal", () => {
    const s = fromLatex(
      "f_{ck}\\coloneq\\frac{2{,}5\\,\\mathrm{kN}}{(5\\,\\mathrm{cm})^{2}}",
    );
    expect(s.startsWith("f_ck :=")).toBe(true);
    expect(result(s, "MPa").number).toBeCloseTo(1);
  });
  it.each([
    "L := 600 cm",
    "M_max := q * L^2 / 8",
    "f_ck := 30 MPa",
    "omega := sqrt(k / m_s)",
  ])("preserva a matemática do editor em %s", (s) => {
    const d = beam(),
      source = fromLatex(expressionLatex(s));
    expect(formulaSyntax(source)?.name).toBe(formulaSyntax(s)?.name);
    if (s.startsWith("L ")) {
      patch(d, "span", { source });
      expect(calculate(d).get("moment")?.number).toBe(54);
    }
  });
  it("aplica a precisão somente à apresentação", () => {
    const d = worksheet(["a:=1/3", "b:=3*a"]);
    patch(d, "0", { precision: 2 });
    const r = calculate(d);
    expect(r.get("0")?.display).toBe("0,33");
    expect(r.get("1")?.number).toBe(1);
  });
});

describe("inserção automática por posição", () => {
  it("encontra espaço na coluna visível sem depender das quebras de impressão", () => {
    const start = createBlock("text", 1500, 2300.5);
    const obstacle = createBlock("plot", 1490, start.y - 12);
    const beside = createBlock("plot", start.x + start.w, start.y + 212);
    const next = placeBlock([beside, obstacle], start)!;
    expect(next.x).toBe(start.x);
    expect(next.y).toBe(start.y + 216);
    expect(start.y).toBe(2300.5);
    expect(placeBlock([obstacle], start, start.y + 150)).toBeUndefined();
  });
});

describe("rastreio de falhas da memória", () => {
  function ids(r: ReturnType<typeof calculate>, id: string) {
    const trace: string[] = [];
    for (let s = r.get(id)?.diagnostic; s; s = s.cause) trace.push(s.regionId);
    return trace;
  }

  it("propaga a soma incompatível pela definição capturada, até depois de redefinir b", () => {
    const d = worksheet([
      "a := 2 m",
      "b := a + 1 s",
      "f(x) := b*x",
      "b := 11",
      "f(2)",
      "b*2",
    ]);
    d.blocks.unshift({
      ...createBlock("summary", 0, 0),
      kind: "summary",
      target: "4",
      id: "link",
    });
    const r = calculate(d);
    expect(ids(r, "link")).toEqual(["link", "4", "2", "1"]);
    expect(r.get("1")?.diagnostic?.formula).toContain("\\boxed{+}");
    expect(r.get("5")?.number).toBe(22);
    expect(ids(r, "5")).toEqual([]);
    patch(d, "1", { source: "b := a + 1 m" });
    const fixed = calculate(d);
    expect(fixed.get("4")?.display).toBe("6 m");
    expect([...fixed.values()].some((v) => v.diagnostic)).toBe(false);
  });

  it("mantém a pilha da chamada que falhou e destaca o argumento exato", () => {
    const d = worksheet([
      "f(t) := sqrt(t+1) + sqrt(t-1)",
      "g(v) := 2*f(v)",
      "g(0)",
      "g(3)",
    ]);
    const r = calculate(d);
    expect(ids(r, "2")).toEqual(["2", "1", "0"]);
    const origin = r.get("2")?.diagnostic?.cause?.cause;
    expect(origin?.formula).toContain("\\sqrt{\\boxed{t-1}}");
    expect(origin?.detail).toBe("Argumento de sqrt");
    expect(r.get("0")?.error).toBeUndefined();
    expect(r.get("3")?.number).toBeGreaterThan(0);
    patch(d, "0", { source: "f(t) := abs(t-1)" });
    expect(calculate(d).get("2")).toMatchObject({ number: 2 });
  });

  it("recalcula a causa após mover ou excluir a definição", () => {
    const d = worksheet(["a := 1/0", "b := a+1", "a := 3", "b"]);
    expect(ids(calculate(d), "3")).toEqual(["3", "1", "0"]);
    patch(d, "2", { y: 35 });
    expect(calculate(d).get("3")?.number).toBe(4);
    d.blocks = d.blocks.filter((b) => b.id !== "0" && b.id !== "2");
    const r = calculate(d);
    expect(ids(r, "3")).toEqual(["3", "1"]);
    expect(r.get("1")?.unresolved?.symbol).toBe("a");
  });

  it("preserva a primeira falha do gráfico totalmente inválido e aceita amostras válidas", () => {
    const d = worksheet(["f(t) := sqrt(t)"]);
    const plot = {
      ...createBlock("plot", 0, 100),
      kind: "plot" as const,
      id: "plot",
      expression: "f(x)",
      variable: "x",
      start: "-2",
      end: "-1",
      xUnit: "",
      yUnit: "",
    };
    d.blocks.push(plot);
    expect(ids(calculate(d), plot.id)).toEqual(["plot", "0"]);
    plot.end = "1";
    const r = calculate(d);
    expect(r.get(plot.id)?.plot?.points[0]).toBeNull();
    expect(ids(r, plot.id)).toEqual([]);
  });
});

describe("temperaturas absolutas e variações", () => {
  it.each([
    ["-40 °C", "°F", -40, "°F"],
    ["-459,67 °F", "K", 0, "K"],
    ["32°F == 0 °C", "", 1, ""],
    ["18 Δ°F + 20 °C", "°F", 86, "°F"],
    ["30 °C - 18 Δ°F", "°C", 20, "°C"],
    ["10 ΔK - 18 Δ°F", "Δ°C", 0, "Δ°C"],
    ["-18 Δ°F * 2", "ΔK", -20, "ΔK"],
    ["max(32 °F; 10 °C)", "°C", 10, "°C"],
    ["10 W/(2 Δ°C)", "W/K", 5, "W/K"],
    ["(5 W/K) * (2 Δ°C)", "W", 10, "W"],
  ] as const)("calcula %s em %s", (expression, unit, value, expectedUnit) => {
    const r = result(expression, unit);
    expect(r.error).toBeUndefined();
    expect(r.number).toBeCloseTo(value, 10);
    expect(r.unit).toBe(expectedUnit);
  });
  it.each([
    ["10 °C + 20 °C", "", /duas temperaturas absolutas/],
    ["20 °C + 1 m", "", /outra dimensão/],
    ["1 ΔK - 2 K", "", /absoluta de uma variação/],
    ["20 °C", "Δ°F", /escala absoluta/],
    ["20 °C", "m", /escala de temperatura/],
    ["20 m", "K", /dimensão de temperatura/],
    ["-1 K", "", /zero kelvin/],
    ["0 K - 1 ΔK", "", /zero kelvin/],
  ] as const)("explica %s em %s", (source, unit, error) => {
    expect(result(source, unit).error).toMatch(error);
  });
  it("aplica a escala afim aos valores de x de um gráfico", () => {
    const d = worksheet([]);
    d.blocks.push({
      ...createBlock("plot", 0, 0),
      kind: "plot",
      id: "plot",
      expression: "x - 32 °F",
      variable: "x",
      start: "32 °F",
      end: "212 °F",
      xUnit: "°C",
      yUnit: "K",
    });
    const r = calculate(d).get("plot")!;
    expect(r.error).toBeUndefined();
    expect(r.plot?.yUnit).toBe("ΔK");
    expect(r.plot?.points).toContainEqual([50, 50]);
  });
  it("conserva o significado de K como variável fora de um literal de unidade", () => {
    const d = worksheet([
      "K := 4",
      "2*K",
      "2 K",
      "f(x) := x + 18 Δ°F",
      "f(20 °C)",
    ]);
    const r = calculate(deserialize(serialize(d)));
    expect(r.get("1")?.number).toBe(8);
    expect(r.get("2")?.display).toBe("2 K");
    expect(r.get("4")?.display).toBe("30 °C");
  });
});
