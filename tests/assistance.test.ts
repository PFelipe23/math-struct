import { expect, it } from "vitest";
import { calculate } from "../src/core/engine";
import { definitionsAt, suggestSymbols } from "../src/core/assistance";
import { nativeFunctions } from "../src/core/nativeFunctions";
import { blank, createBlock } from "../src/core/model";

it("usa a ordem espacial e oculta a definição anterior quando sua redefinição é inválida", () => {
  const doc = blank();
  doc.blocks = [
    ["target", 2, "a + 1"],
    ["old", 0, "a := 2"],
    ["invalid", 1, "a := 1 +"],
    ["future", 3, "a := 8"],
  ].map(([id, y, source]) => ({
    ...createBlock("equation", 0, Number(y)),
    kind: "equation",
    id: String(id),
    source: String(source),
    unit: "",
    precision: 4,
    substitution: false,
  }));
  const definitions = definitionsAt(doc, "target", calculate(doc));
  expect(definitions.has("a")).toBe(false);
  expect(suggestSymbols(definitions, ["a"], "$a").items).toEqual([
    { name: "a", kind: "parameter", detail: "Argumento da função em edição" },
  ]);
});

it("os exemplos offline das funções nativas são aceitos pelo motor", () => {
  const doc = blank();
  doc.blocks = Array.from(nativeFunctions, ([name, help], index) => ({
    ...createBlock("equation", 0, index * 80),
    kind: "equation",
    id: name,
    source: help.example,
    unit: "",
    precision: 10,
    substitution: false,
  }));
  doc.blocks.push({
    ...doc.blocks[0],
    id: "reference",
    y: -1,
    source: "f(x) := x^2 - 2",
  } as (typeof doc.blocks)[number]);
  const results = calculate(doc);
  results.delete("reference");
  expect(Array.from(results, ([name, result]) => [name, result.error])).toEqual(
    Array.from(nativeFunctions.keys(), (name) => [name, undefined]),
  );
});
