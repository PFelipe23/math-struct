import { expect, it } from "vitest";
import { deserialize, serialize } from "../src/core/file";
import { blank } from "../src/core/model";
import { paperGeometry } from "../src/core/paper";

it("valida a identificação ao abrir e mantém o formato dos arquivos anteriores", () => {
  const doc = blank();
  expect(deserialize(serialize(doc)).print).toEqual(doc.print);
  doc.print.report = {
    project: "Obra",
    firstDifferent: true,
    firstHeading: "Entrega",
    footer: "Revisão R1",
    numbering: false,
  };
  expect(deserialize(serialize(doc)).print).toEqual(doc.print);
  const actual = paperGeometry(doc.print);
  const original = paperGeometry(blank().print);
  expect(actual.bodyTop).toBe(original.bodyTop + 30);
  expect(actual.bodyHeight).toBe(original.bodyHeight - 45);
  for (const patch of [
    { logo: "https://example.com/logo.png" },
    { numbering: "false" },
    { project: "x".repeat(181) },
  ]) {
    expect(() =>
      deserialize(
        JSON.stringify({ ...doc, print: { ...doc.print, report: patch } }),
      ),
    ).toThrow();
  }
});
