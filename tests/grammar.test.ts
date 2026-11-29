import { describe, expect, it } from "vitest";
import { calculate, expressionLatex } from "../src/core/engine";
import { fromLatex } from "../src/core/latex";
import { formulaSyntax } from "../src/core/syntax";
import { deserialize, serialize } from "../src/core/file";
import { cases, grammarWorksheet } from "./grammar-cases";

describe("gramática publicada", () => {
  const doc = grammarWorksheet();
  const original = calculate(doc);
  const converted = deserialize(serialize(doc));
  for (const b of converted.blocks) {
    if (b.kind === "equation") b.source = fromLatex(expressionLatex(b.source));
  }
  const file = serialize(converted);
  const reopened = calculate(deserialize(file));
  const published = new Map<string, unknown>(
    JSON.parse(file).blocks.map((b: { id: string; syntax: unknown }) => [
      b.id,
      b.syntax,
    ]),
  );
  it.each(cases)("$id · $source", (row) => {
    const syntax = formulaSyntax(row.source);
    expect(syntax).toBeDefined();
    expect(published.get(row.id)).toEqual(syntax);
    if (row.expression) expect(syntax?.expression).toEqual(row.expression);
    for (const results of [original, reopened]) {
      const r = results.get(row.id)!;
      expect(r.error).toBeUndefined();
      if (row.value !== undefined) {
        expect(r.number).toBe(row.value);
        expect(r.unit).toBe(row.unit ?? "");
      }
    }
  });
});

describe("fronteiras da notação editável", () => {
  it.each([
    ["\\frac{1}{}", /espaço vazio/],
    ["\\sqrt{}", /espaço vazio/],
    ["M_{1+2}", /subscrito literal/],
    ["\\sqrt[3]{8}", /índice/],
    ["\\int x", /não suportado/],
  ] as const)("explica a construção %s", (raw, message) => {
    expect(() => fromLatex(raw)).toThrow(message);
  });

  it.each(["3 ==", "A :=", "sqrt()", "x[1; 2; 3]", "v.componente(2)", "1 < 2 < 3"])(
    "mantém %s sem árvore executável",
    (source) => {
      expect(formulaSyntax(source)).toBeUndefined();
      expect(() => expressionLatex(source)).toThrow();
    },
  );

  it.each(["M_", "M_x_", "N_sd_max"])(
    "conserva o nome literal %s em arquivos existentes",
    (name) => {
      const source = name + " := 2";
      expect(formulaSyntax(fromLatex(expressionLatex(source)))).toEqual(
        formulaSyntax(source),
      );
    },
  );

  it("distingue o fator com nome terminado em dígito de um sufixo de unidade", () => {
    expect(formulaSyntax("M_2 m")?.expression).toEqual({
      op: "*",
      args: [{ symbol: "M_2" }, { symbol: "m" }],
    });
    expect(formulaSyntax("1.2e-2 m")?.expression).toEqual({
      op: "*",
      args: [{ n: 0.012 }, { unit: "m" }],
    });
  });

  it("uma comparação exige grandezas compatíveis e não redefine o operando", () => {
    const doc = grammarWorksheet();
    const base = doc.blocks[0];
    if (base.kind !== "equation") throw Error("Equação esperada");
    doc.blocks = [
      "L := 2 m",
      "L == 200 cm",
      "L == 2 s",
      "2*L",
      "0.1 + 0.2 == 0.3",
    ].map((source, i) => ({ ...base, id: String(i), y: 80 * i, source }));
    const r = calculate(doc);
    expect(r.get("1")?.number).toBe(1);
    expect(r.get("2")?.error).toMatch(/incompatíveis/);
    expect(r.get("3")).toMatchObject({ number: 4, unit: "m" });
    expect(r.get("4")?.number).toBe(1);
  });

  it("um rascunho visual de redefinição invalida só seus consumidores", () => {
    const doc = grammarWorksheet();
    const base = doc.blocks[0];
    if (base.kind !== "equation") throw Error("Equação esperada");
    doc.blocks = ["a := 2", "a\\coloneq\\frac{1}{}", "a+1", "3+4"].map(
      (source, i) => ({
        ...base,
        id: String(i),
        y: 80 * i,
        source,
        ...(i === 1 ? { sourceFormat: "latex" as const } : {}),
      }),
    );
    const r = calculate(deserialize(serialize(doc)));
    expect(r.get("1")?.error).toMatch(/espaço vazio/);
    expect(r.get("2")?.error).toMatch(/definição de a contém erro/);
    expect(r.get("3")?.number).toBe(7);
  });

  it("expõe uma entrada linear estável depois de editar frações e potências", () => {
    const source = "M_max := (2 + 3)^2 / (4 / 5)";
    const linear = fromLatex(expressionLatex(source));
    expect(linear).toBe(source);
    expect(fromLatex(expressionLatex(linear))).toBe(linear);
  });
});
