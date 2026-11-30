import { describe, expect, it } from "vitest";
import { calculate, expressionLatex } from "../src/core/engine";
import { deserialize, serialize } from "../src/core/file";
import { fromLatex } from "../src/core/latex";
import { blank, createBlock, type Equation, type Plot } from "../src/core/model";
import { formulaSyntax } from "../src/core/syntax";

function memory(...formulas: string[]) {
  const doc = blank();
  doc.blocks = formulas.map((source, i): Equation => ({
    ...createBlock("equation", 24, i * 100), kind: "equation", id: String(i),
    source, unit: "", precision: 6, substitution: false,
  }));
  return doc;
}

describe("condições e funções por trechos", () => {
  it("resolve os dois lados e o limite da lei bilinear e guarda os ramos do gráfico", () => {
    const doc = memory("f(x) := casos{x <= 3; 2*x; 6}", "f(2)", "f(3)", "f(4)");
    const plot: Plot = {
      ...createBlock("plot", 24, 500), kind: "plot", id: "xy",
      expression: "f(x)", variable: "x", start: "2", end: "4", xUnit: "", yUnit: "",
    };
    doc.blocks.push(plot);
    const results = calculate(doc);
    for (const [id, number, branch] of [["1", 4, 1], ["2", 6, 1], ["3", 6, null]] as const)
      expect(results.get(id)).toMatchObject({ number, branches: [{ regionId: "0", branch }] });
    const curve = results.get("xy")?.plot;
    expect(curve?.points[40]).toEqual([3, 6]);
    expect(curve?.points[80]).toEqual([4, 6]);
    expect(curve?.branches?.[40]).toEqual([{ regionId: "0", branch: 1 }]);
    expect(curve?.branches?.[80]).toEqual([{ regionId: "0", branch: null }]);
  });

  it("ignora expressões e predicados inativos e compara grandezas compatíveis", () => {
    const result = calculate(memory(
      "f(x) := casos{x == 0; 4; x >= 1; 5; 1/0}",
      "f(0)", "f(2)", "f(-1)",
      "casos{1 m < 2 s; 2; 3}", "casos{100 cm <= 1 m; 8; 0}",
      "casos{0 °C >= 32 °F; 6; 0}", "casos{1 mm; 2; 3}",
      "g(x) := casos{x == 0; 9; nomeAusente}", "g(0)", "g(1)",
    ));
    expect(result.get("1")?.number).toBe(4);
    expect(result.get("2")?.number).toBe(5);
    expect(result.get("3")?.error).toMatch(/finito/);
    expect(result.get("4")?.error).toMatch(/incompatíveis/);
    expect(result.get("5")?.number).toBe(8);
    expect(result.get("6")?.number).toBe(6);
    expect(result.get("7")?.error).toMatch(/condição.*adimensional/i);
    expect(result.get("9")?.number).toBe(9);
    expect(result.get("10")?.diagnostic?.cause?.detail).toBe("nomeAusente");
  });

  it("aplica curto-circuito e precedência a predicados compostos", () => {
    const r = calculate(memory(
      "g(x) := casos{x != 0 && 1/x > 0; 7; 9}", "g(-1)", "g(0)", "g(1)",
      "1 || 0 && 1/0", "not (1 == 1) || (2 > 1 && 0)", "1 && 1 m", "1 == 1",
    ));
    expect(["1", "2", "3"].map((id) => r.get(id)?.number)).toEqual([9, 9, 7]);
    expect(r.get("4")?.number).toBe(1);
    expect(r.get("5")?.number).toBe(0);
    expect(r.get("6")?.error).toMatch(/adimensional/);
    expect(r.get("7")?.number).toBe(1);
  });

  it("diagnostica referências inválidas somente se o cálculo chegar até elas", () => {
    const doc = memory(
      "f(x) := 2*x",
      "g(x) := casos{x <= 0; 8; f}",
      "g(0)", "g(1)",
      "h(x) := casos{x <= 0; 8; @desconhecida}",
      "h(0)", "h(1)",
    );
    const plot: Plot = {
      ...createBlock("plot", 24, 800), kind: "plot", id: "xy",
      expression: "casos{x <= 0; 8; @desconhecida}", variable: "x",
      start: "-1", end: "1", xUnit: "", yUnit: "",
    };
    doc.blocks.push(plot);
    const r = calculate(doc);
    expect(r.get("2")?.number).toBe(8);
    expect(r.get("3")?.diagnostic?.cause?.message).toMatch(/argumentos de f/);
    expect(r.get("5")?.number).toBe(8);
    expect(r.get("6")?.diagnostic?.cause?.message).toMatch(/Unidade desconhecida/);
    const points = r.get("xy")?.plot?.points;
    expect(points).toContainEqual([0, 8]);
    expect(points?.at(-1)).toBeNull();
    expect(points?.every((point) => point === null || point[0] <= 0)).toBe(true);
  });

  it("mantém casos aninhados e decimais no LaTeX e no arquivo e preserva o nome casos", () => {
    const sources = [
      "casos(x) := x+1",
      "f(x) := casos{x < 0; -1,25; x == 0; casos{1 == 1; 3; 4}; casos(x)}",
      "f(0)",
      "f(2)",
      "x >= 2 || not (x != 1)",
    ];
    for (const source of sources) {
      expect(formulaSyntax(source)).toBeDefined();
      const latex = expressionLatex(source);
      if (source.includes("casos{")) expect(latex).toContain("\\begin{cases}");
      expect(formulaSyntax(fromLatex(latex, true))).toEqual(formulaSyntax(source));
    }
    const encoded = serialize(memory(...sources));
    const stored = JSON.parse(encoded).blocks[1].syntax;
    expect(stored.expression.cases).toHaveLength(2);
    expect(calculate(deserialize(encoded)).get("2")?.number).toBe(3);
    expect(calculate(deserialize(encoded)).get("3")?.number).toBe(3);
    expect(() => expressionLatex("casos{x > 0; 1}")).toThrow(/alternativa/);
    expect(fromLatex("\\begin{cases}2 & 1\\le1\\\\ 5 & \\text{senão}\\end{cases}", true))
      .toBe("casos{1 <= 1; 2; 5}");
    expect(fromLatex("3\\begin{cases}2 & 1\\le1\\\\ 5 & \\text{senão}\\end{cases}", true))
      .toBe("3 * casos{1 <= 1; 2; 5}");
  });
});
