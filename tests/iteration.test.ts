import { describe, expect, it } from "vitest";
import { calculate, expressionLatex } from "../src/core/engine";
import { serialize, deserialize } from "../src/core/file";
import { fromLatex } from "../src/core/latex";
import { blank, createBlock, type Worksheet } from "../src/core/model";
import { formulaSyntax } from "../src/core/syntax";

function memory(sources: string[]): Worksheet {
  const doc = blank();
  doc.blocks = sources.map((source, index) => ({
    ...createBlock("equation", 30, index * 80),
    kind: "equation",
    id: `r${index}`,
    source,
    unit: "",
    precision: 10,
    substitution: false,
  }));
  return doc;
}

function results(...sources: string[]) {
  return [...calculate(memory(sources)).values()];
}

describe("intervalos, somatórios e preenchimento de matrizes", () => {
  it("soma cinco áreas em ambas as ordens e preserva a variável i da folha", () => {
    const r = results(
      "i := 40",
      "A := [10 mm²; 20 mm²; 30 mm²; 40 mm²; 50 mm²]",
      "somatorio{i; 1; 1; 5; A[i]}",
      "somatorio{i; 5; -1; 1; A[i]}",
      "A[1]+A[2]+A[3]+A[4]+A[5]",
      "somatorio{A}",
      "somatorio{i; intervalo{5; 4; 1}; A[i]}",
      "i",
    );
    expect(r.slice(2, 7).map((item) => item.display)).toEqual(
      Array(5).fill("150 mm²"),
    );
    expect(r[2].definitionIds).toEqual(new Set(["r1"]));
    expect(r[3].latex).toContain("\\sum");
    expect(r[7].number).toBe(40);
  });

  it("inclui um limite alcançado e para antes de um limite entre termos", () => {
    const r = results(
      "intervalo{5; 3; -2}",
      "intervalo{0; 0,1; 0,3}",
      "intervalo{0; 0,1; 0,3001}",
      "intervalo{1000; 1000,1; 1000,3}",
      "intervalo{1000; 1000,1; 1000,29999}",
      "intervalo{1 m; 125 cm; 1,6 m}",
      "intervalo{2; 1; 2}",
    );
    expect(r.map((item) => item.display)).toEqual([
      "[5; 3; 1; -1]",
      "[0; 0,1; 0,2; 0,3]",
      "[0; 0,1; 0,2; 0,3]",
      "[1000; 1000,1; 1000,2; 1000,3]",
      "[1000; 1000,1; 1000,2]",
      "[1 m; 1,25 m; 1,5 m]",
      "[2]",
    ]);
  });

  it("localiza passo zero, contagem excessiva, direção, dimensões da parcela e tamanho da matriz", () => {
    const r = results(
      "somatorio{i; 1; 0; 5; i}",
      "intervalo{1; 2; 1001}",
      "intervalo{5; 6; -2}",
      "somatorio{i; 1; 1; 2; casos{i==1; 10 mm²; 10 mm}}",
      "matriz{i; j; 2; 21; i+j}",
      "somatorio{i; 1 m; 1; 2 m; i}",
    );
    expect(r[0].error).toMatch(/passo.*zero/i);
    expect(r[0].diagnostic?.formula).toContain("\\boxed{0}");
    expect(r[1].error).toMatch(/1000 termos/);
    expect(r[2].error).toMatch(/apontar para o limite/);
    expect(r[3].error).toMatch(/parcela 2.*incompatível/);
    expect(r[3].diagnostic?.formula).toMatch(/\\boxed\{\\begin\{cases\}/);
    expect(r[4].error).toMatch(/colunas.*1 a 20/);
    expect(r[5].error).toMatch(/passo precisa ter a dimensão/);
  });

  it("limita a avaliação de iterações aninhadas antes de calcular toda a grade", () => {
    const [r] = results(
      "somatorio{i; 1; 1; 1000; somatorio{j; 1; 1; 1000; i+j}}",
    );
    expect(r.error).toMatch(/limite de complexidade/);
  });

  it("usa a base escolhida na matriz e respeita escopos aninhados e o espaço da global", () => {
    const doc = memory([
      "i ::= somatorio{i; 1; 1; 2; i}",
      "j := 20",
      "M := matriz{i; j; 2; 3; i+j}",
      "M[2;3]",
      "f(n) := somatorio{i; 1; 1; n; i+somatorio{i; 1; 1; i; i}}",
      "f(3)",
      "i+j",
    ]);
    const r = calculate(doc);
    expect(r.get("r0")?.number).toBe(3);
    expect(r.get("r2")?.matrixSize).toEqual({ height: 2, width: 3 });
    expect(r.get("r2")?.definitionIds.size).toBe(0);
    expect(r.get("r3")?.number).toBe(5);
    expect(r.get("r5")?.number).toBe(16);
    expect(r.get("r6")?.number).toBe(23);
    const zero = calculate({ ...doc, indexBase: 0 });
    expect(zero.get("r2")?.display).toBe("[[0; 1; 2]; [1; 2; 3]]");
  });

  it.each([
    "s := somatorio{i; 5; -1; 1; (A[i]+1 mm²)/2}",
    "somatorio{i; intervalo{5; 3; -2}; somatorio{j; 1; 1; 3; i+j}}",
    "somatorio{[10 mm²; 20 mm²]}",
    "M := matriz{i; j; 2; 3; i+j}",
    "v := intervalo{5; 3; -2}",
    "somatorio{i; 1; 1; 3; f(i)} / 2",
  ])("preserva a árvore em LaTeX e no arquivo para %s", (source) => {
    const visual = expressionLatex(source);
    expect(formulaSyntax(fromLatex(visual, true))).toEqual(
      formulaSyntax(source),
    );
    const file = serialize(memory([source]));
    expect(JSON.parse(file).blocks[0].syntax).toEqual(formulaSyntax(source));
    expect(serialize(deserialize(file))).toBe(file);
  });

  it("aceita Σ sem passo explícito e preserva funções de usuário com os mesmos nomes", () => {
    expect(fromLatex("\\sum_{i=1}^{5}\\left(i\\right)")).toBe(
      "somatorio{i; 1; 1; 5; i}",
    );
    const r = results(
      "soma(a;b) := a+b",
      "intervalo(x) := 2*x",
      "somatorio := 6",
      "soma(intervalo(2); somatorio)",
      "somatorio{i; 1; 1; 3; i}",
    );
    expect(r[3].number).toBe(10);
    expect(r[4].number).toBe(6);
  });
});
