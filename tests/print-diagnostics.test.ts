import { expect, it } from "vitest";
import { blank } from "../src/core/model";
import { paperGeometry } from "../src/core/paper";
import { planPrint } from "../src/core/printPlan";
import {
  printDiagnostics,
  separatedPosition,
} from "../src/core/printDiagnostics";

const settings = blank().print;
const g = paperGeometry(settings);
const box = (id: string, x: number, y: number, width = 50, height = 40) => ({
  id,
  x,
  y,
  width,
  height,
});

it("separa contato, sobreposição e exclusões da área e do intervalo de folhas", () => {
  const a = box("a", 10, 20),
    edge = box("edge", 60, 20),
    overlap = box("over", 59, 30);
  const split = box("split", g.bodyWidth - 10, 20),
    right = box("right", g.bodyWidth + 60, 100);
  const outside = box("out", 3000, 0),
    scratch = box("draft", 10, 20);
  const area = { x: 0, y: 25, width: 2 * g.bodyWidth, height: 400 };
  const boxes = [a, edge, overlap, split, right, outside, scratch];
  const { tiles } = planPrint(
    boxes.slice(0, -1),
    settings.breaks,
    g,
    area,
    false,
  );
  const byId = new Map(
    printDiagnostics(boxes, new Set(["draft"]), area, tiles, [1]).map((f) => [
      f.id,
      f,
    ]),
  );
  expect(byId.get("a")?.overlaps).toEqual(["over"]);
  expect(byId.get("a")?.reasons).toContain(
    "Corte parcial pela área selecionada",
  );
  expect(byId.get("split")?.reasons).toContain(
    "Corte entre folhas · páginas 1, 2",
  );
  expect(byId.get("right")?.reasons).toEqual([
    "Exclusão prevista · página fora da seleção",
  ]);
  expect(byId.get("draft")?.reasons).toEqual(["Exclusão prevista · rascunho"]);
  expect(byId.get("out")?.reasons).toEqual([
    "Exclusão prevista · fora da área selecionada",
  ]);
});
it("desloca somente a região escolhida e evita obstáculos no destino", () => {
  const a = box("a", 5, 10);
  const others = [
    box("title", 0, 5),
    box("next", 20, 60),
    box("another column", 55, 105),
  ];
  expect(separatedPosition(a, [a, ...others])).toEqual({
    id: "a",
    x: 5,
    y: 108,
  });
});
