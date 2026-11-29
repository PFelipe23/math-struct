import { expect, it } from "vitest";
import { calculate } from "../src/core/engine";
import { blank, createBlock, type Equation } from "../src/core/model";
import { paperGeometry } from "../src/core/paper";
import { planPrint } from "../src/core/printPlan";

it("preserva sinal, subscrito, fração, quantidade e resultado nas duas linhas", () => {
  const equation = (source: string, id: string, y: number): Equation => ({
    ...createBlock("equation", 0, y),
    kind: "equation",
    source,
    id,
    unit: "",
    precision: 4,
    substitution: true,
  });
  const r = calculate({
    blocks: [
      equation("α_sd := 12 kN", "a", 0),
      equation("M := -α_sd / 2 * 3 m + α_sd * 4 m", "m", 100),
    ],
  }).get("m")!;
  expect(r.number).toBe(30);
  expect(r.printTerms).toHaveLength(2);
  expect(r.printTerms![0]).toMatch(/coloneq.*frac.*alpha/);
  expect(r.printTerms![1]).toMatch(/^\+/);
  expect(r.printSubstitution).toHaveLength(2);
  expect(r.printSubstitution!.join("")).toBe(r.substitution);
});

it("antecipa a quebra automática ou manual sem alterar a área selecionada", () => {
  const { print } = blank(),
    g = paperGeometry(print);
  const b = { id: "eq", x: 10, y: g.bodyHeight - 20, width: 250, height: 90 };
  for (const breaks of [
    print.breaks,
    [...print.breaks, { id: "next", name: "Seguinte", startY: g.bodyHeight }],
  ]) {
    const plan = planPrint([b], breaks, g, null, false, new Set(["eq"]));
    expect(plan.tiles.map((t) => [t.y, t.ids])).toEqual([
      [0, []],
      [b.y, ["eq"]],
    ]);
    expect(plan.divided).toBe(0);
  }
  const crop = planPrint(
    [b],
    print.breaks,
    g,
    { x: 0, y: 0, width: 400, height: g.bodyHeight },
    false,
    new Set(["eq"]),
  );
  expect(crop.divided).toBe(1);
});
