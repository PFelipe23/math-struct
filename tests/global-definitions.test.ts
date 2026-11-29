import { describe, expect, it } from "vitest";
import { calculate, expressionLatex, visibleGlobals } from "../src/core/engine";
import { deserialize, serialize } from "../src/core/file";
import { fromLatex } from "../src/core/latex";
import { blank, type Equation } from "../src/core/model";
import { canonicalLinear, formulaSyntax, symbolTokens } from "../src/core/syntax";

function eq(id: string, y: number, source: string): Equation {
  return { kind: "equation", id, x: 0, y, w: 150, label: id, source,
    unit: "", precision: 2, substitution: false };
}

describe("definições globais", () => {
  it("calcula globais antes da folha e respeita a definição local a partir da sua posição", () => {
    const results = calculate({ blocks: [
      eq("late", 200, "g ≔ 4"), eq("below", 150, "g"),
      eq("shadow", 100, "g := 10"), eq("above", 0, "g"),
      eq("global-reader", 300, "r ::= g + 1"),
      eq("local-only", 50, "q := 8"), eq("invalid", 400, "j ::= q"),
    ] });
    expect(results.get("above")).toMatchObject({
      number: 4, symbols: [{ name: "g", definitionId: "late", scope: "global" }],
    });
    expect(results.get("below")).toMatchObject({
      number: 10, symbols: [{ name: "g", definitionId: "shadow" }],
    });
    expect(results.get("below")?.symbols[0]).not.toHaveProperty("scope");
    expect(results.get("global-reader")?.number).toBe(5);
    expect(results.get("invalid")?.unresolved?.symbol).toBe("q");
  });

  it("captura globais anteriores na função e liga a referência antecipada à origem", () => {
    const a = eq("a-def", 40, "a ::= 2");
    const f = eq("f-def", 80, "f(x) ::= a * x");
    const call = eq("call", 20, "f(3)");
    const shadow = eq("local-a", 10, "a := 90");
    expect(calculate({ blocks: [f, call, shadow, a] }).get("call")?.number).toBe(6);
    const moved = calculate({ blocks: [call, f, { ...a, y: 100 }] });
    expect(moved.get("f-def")?.error).toMatch(/antecipada.*a/);
    expect(moved.get("f-def")?.unresolved?.definitionId).toBe("a-def");
    expect(moved.get("call")?.diagnostic?.cause?.regionId).toBe("f-def");
    expect(moved.get("f-def")?.diagnostic?.cause?.regionId).toBe("a-def");
  });

  it("explica ciclos entre variáveis e funções e aponta todas as origens", () => {
    const blocks = [eq("a-def", 40, "a ::= f(2)"),
      eq("f-def", 80, "f(x) ::= b * x"), eq("b-def", 120, "b ::= a"),
      eq("call", 0, "f(3)"), eq("self", 160, "h ::= h + 1"),
      eq("parameter", 200, "p(p) ::= p * 2"), eq("param-call", 220, "p(3)")];
    const result = calculate({ blocks });
    const diagnostic = result.get("a-def")?.diagnostic;
    expect(diagnostic?.message).toMatch(/circular.*a → f → b → a/);
    expect(diagnostic?.regionId).toBe("a-def");
    expect(diagnostic?.cause?.regionId).toBe("f-def");
    expect(diagnostic?.cause?.cause?.regionId).toBe("b-def");
    expect(diagnostic?.cause?.cause?.cause).toBeUndefined();
    expect(result.get("call")?.diagnostic?.cause?.message).toMatch(/circular/);
    expect(result.get("self")?.error).toMatch(/h → h/);
    expect(result.get("param-call")?.number).toBe(6);
  });

  it("mantém a primeira declaração global e aponta sua região na duplicata", () => {
    const result = calculate({ blocks: [
      { ...eq("right", 40, "g ::= 40"), x: 200 },
      eq("use", 0, "g"), eq("left", 40, "g ::= 4"),
    ] });
    expect(result.get("use")?.number).toBe(4);
    expect(result.get("right")?.error).toMatch(/duplicada/);
    expect(result.get("right")?.diagnostic?.cause?.regionId).toBe("left");
  });

  it("conserva a notação e reabre o documento sem mudar as definições antigas", () => {
    const source = "f(x) ≔ x + 1";
    expect(expressionLatex(source)).toContain("\\equiv");
    expect(fromLatex(expressionLatex(source), true)).toBe("f(x) ::= x + 1");
    expect(canonicalLinear("f(x) ≡ x+1")).toBe("f(x) ::= x + 1");
    expect(symbolTokens(source).map(({ name }) => name)).toEqual(["x"]);
    const blocks = [eq("use", 0, "f(4)"), eq("fn", 40, source)];
    const saved = serialize({ ...blank(), blocks });
    expect(JSON.parse(saved).blocks[1].syntax.scope).toBe("global");
    expect(formulaSyntax("g := 10")).not.toHaveProperty("scope");
    expect(canonicalLinear("g: 10")).toBe("g := 10");
    expect(calculate(deserialize(saved)).get("use")?.number).toBe(5);
  });

  it("preserva a origem de um rascunho visual global incompleto", () => {
    const result = calculate({ blocks: [
      eq("use", 0, "g"), { ...eq("draft", 40, "g\\equiv"), sourceFormat: "latex" },
    ] });
    expect(result.get("draft")).toMatchObject({ scope: "global", name: "g", error: expect.any(String) });
    expect(result.get("use")?.diagnostic?.cause?.regionId).toBe("draft");
  });

  it("sugere globais válidas conforme a posição, o tipo da fórmula e os parâmetros", () => {
    const blocks = [
      eq("early", 10, "g ::= 4"), eq("shadow", 20, "g := 10"),
      eq("editor", 30, ""), eq("later", 40, "f(x) ::= g * x"),
      eq("invalid", 50, "j ::= q"),
    ];
    expect(visibleGlobals({ blocks }, "editor", "")).toEqual([
      { name: "f", id: "later", params: ["x"] },
    ]);
    expect(visibleGlobals({ blocks }, "editor", "d ::= ")).toEqual([
      { name: "g", id: "early", params: undefined },
    ]);
    expect(visibleGlobals({ blocks }, "editor", "d(g) ::= ")).toEqual([]);
    expect(visibleGlobals({ blocks }, "editor", "d\\equiv", "latex")).toEqual([
      { name: "g", id: "early", params: undefined },
    ]);
  });

  it("combina vetores em base zero, funções por trechos e uma raiz global ao reabrir", () => {
    const blocks = [
      eq("top", 0, "r"),
      eq("shadow", 25, "v := [9 m; 10 m]"),
      eq("local-index", 50, "v[0]"),
      eq("call", 75, "f(3 m)"),
      eq("global-vector", 100, "v ::= [2 m; 4 m]"),
      eq("global-function", 150, "f(x) ::= casos{x <= v[0]; x - v[0]; 2*(x - v[0])}"),
      eq("global-root", 200, "r ::= raiz(f; 1 m; 3 m; 0,1 mm; 100)"),
    ];
    const doc = deserialize(serialize({ ...blank(), indexBase: 0, blocks }));
    const results = calculate(doc);
    expect(doc.indexBase).toBe(0);
    expect(results.get("top")).toMatchObject({
      display: "2 m", symbols: [{ name: "r", scope: "global", definitionId: "global-root" }],
    });
    expect(results.get("local-index")?.display).toBe("9 m");
    expect(results.get("call")).toMatchObject({
      display: "2 m", branches: [{ regionId: "global-function", branch: null }],
    });
    const root = results.get("global-root");
    expect(root?.symbols).toContainEqual({
      name: "f", role: "function", scope: "global", definitionId: "global-function",
    });
    expect(root?.roots?.[0]).toMatchObject({
      domainUnit: "m", residueUnit: "m", search: { status: "exact", estimate: { x: 2, y: 0 } },
    });
    expect(visibleGlobals(doc, "top", "").map(({ name }) => name)).toEqual(["v", "f", "r"]);
  });

  it.each([
    ["a ::= [2; 4][b]", "b ::= a", /a → b → a/],
    ["a ::= [b; 2]", "b ::= a[1]", /a → b → a/],
    ["a ::= raiz(f; 1; 3; 1e-9; 100)", "f(x) ::= x - a", /a → f → a/],
  ] as const)("rastreia ciclos com %s", (first, second, cycle) => {
    const results = calculate({ blocks: [eq("first", 0, first), eq("second", 80, second)] });
    expect(results.get("first")?.error).toMatch(cycle);
    expect(results.get("first")?.diagnostic?.cause?.regionId).toBe("second");
    expect(results.get("second")?.diagnostic?.cause?.regionId).toBe("first");
  });

  it("mantém ramos e operandos inativos fora dos ciclos", () => {
    const results = calculate({ blocks: [
      eq("guard", 0, "habilitado ::= 1"),
      eq("case", 40, "a ::= casos{habilitado; 4; b}"),
      eq("next", 80, "b ::= a + 1"),
      eq("short", 120, "c ::= 0 && d"),
      eq("after", 160, "d ::= c + 1"),
      eq("vector", 200, "v ::= casos{1; [3; 4]; deFora}"),
    ] });
    expect(["case", "next", "short", "after", "vector"].map(id => results.get(id)?.display))
      .toEqual(["4", "5", "0", "1", "[3; 4]"]);
  });

  it("rastreia um ciclo que só aparece durante uma chamada sem invalidar as demais", () => {
    const results = calculate({ blocks: [
      eq("use", 0, "f(1)"),
      eq("global-function", 40, "f(x) ::= casos{x < 0; g; 3}"),
      eq("recursive", 80, "g ::= f(-1)"),
    ] });
    expect(results.get("global-function")?.error).toBeUndefined();
    expect(results.get("use")?.number).toBe(3);
    expect(results.get("recursive")?.error).toMatch(/circular.*global g/);
    expect(results.get("recursive")?.diagnostic?.cause?.regionId).toBe("global-function");
  });

  it("distingue uma função incompatível com a busca de raiz de uma referência circular", () => {
    const results = calculate({ blocks: [
      eq("fn", 0, "f(x;y) ::= x + y"),
      eq("root", 40, "a ::= raiz(f; a; 3; 1e-9; 100)"),
    ] });
    expect(results.get("root")?.error).toMatch(/único parâmetro/);
  });
});
