import type { PageBreak } from "./model";
import type { PaperGeometry } from "./paper";

export interface PrintRect {
  x: number;
  y: number;
  width: number;
  height: number;
}
export interface PrintBox extends PrintRect {
  id: string;
}
export interface PrintTile extends PrintRect {
  row: number;
  column: number;
  name: string;
  ids: string[];
}
export function overlaps(a: PrintRect, b: PrintRect) {
  return (
    a.x < b.x + b.width &&
    b.x < a.x + a.width &&
    a.y < b.y + b.height &&
    b.y < a.y + a.height
  );
}

export function planPrint(
  boxes: readonly PrintBox[],
  breaks: readonly PageBreak[],
  paper: PaperGeometry,
  area: PrintRect | null,
  fitWidth: boolean,
  equations: ReadonlySet<string> = new Set(),
) {
  const tiles: PrintTile[] = [];
  const rect = area ?? {
    x: 0,
    y: 0,
    width: Math.max(1, ...boxes.map((b) => b.x + b.width)),
    height: Math.max(
      1,
      ...boxes.map((b) => b.y + b.height),
      ...breaks.map((b) => b.startY + 1),
    ),
  };
  const scale = fitWidth ? Math.min(1, paper.bodyWidth / rect.width) : 1;
  const visible = boxes.filter((b) => overlaps(b, rect));
  const excluded = boxes.length - visible.length;
  const divided = new Set<string>();
  function result(error = "", empty = false) {
    return { tiles, scale, excluded, divided: divided.size, error, empty };
  }
  if (
    ![
      rect.x,
      rect.y,
      rect.width,
      rect.height,
      rect.x + rect.width,
      rect.y + rect.height,
    ].every(Number.isFinite) ||
    rect.x < 0 ||
    rect.y < 0 ||
    rect.x + rect.width <= rect.x ||
    rect.y + rect.height <= rect.y ||
    rect.x + rect.width > Number.MAX_SAFE_INTEGER ||
    rect.y + rect.height > Number.MAX_SAFE_INTEGER
  )
    return result("Informe uma área válida em pixels da folha.");
  if (!visible.length)
    return result("Área vazia: nenhuma região para imprimir.", true);
  const w = paper.bodyWidth / scale,
    h = paper.bodyHeight / scale;
  const cols = fitWidth ? 1 : Math.ceil(rect.width / w);
  const groups = visible.filter(
    (b) =>
      equations.has(b.id) &&
      b.height <= h &&
      b.y >= rect.y &&
      b.y + b.height <= rect.y + rect.height,
  );
  // End the row before a crossing formula. All columns share the same cut, so
  // relative positions, calculation order and the user's document stay intact.
  function safeEnd(start: number, limit: number) {
    let end = limit;
    while (end > start) {
      const crossing = groups.filter((b) => b.y < end && b.y + b.height > end);
      if (!crossing.length) return end;
      const previous = Math.min(...crossing.map((b) => b.y));
      if (previous <= start) return limit;
      end = previous;
    }
    return limit;
  }
  const bands = breaks.map((b) => ({ ...b }));
  for (let i = 1; i < bands.length; i++) {
    const band = bands[i];
    if (band.startY > rect.y && band.startY < rect.y + rect.height)
      band.startY = safeEnd(Math.max(rect.y, bands[i - 1].startY), band.startY);
  }
  let row = 0;
  for (const [i, band] of bands.entries()) {
    const top = Math.max(rect.y, band.startY);
    const bottom = Math.min(
      rect.y + rect.height,
      bands[i + 1]?.startY ?? Infinity,
    );
    if (bottom <= top) continue;
    const bandBoxes = visible.filter(
      (b) => b.y < bottom && b.y + b.height > top,
    );
    const end = area
      ? bottom
      : Math.min(
          bottom,
          Math.max(top + 1, ...bandBoxes.map((b) => b.y + b.height)),
        );
    for (let y = top; y < end; row++) {
      if (tiles.length + cols > 256) {
        tiles.length = 0;
        return result(
          "O plano ultrapassa 256 páginas. Delimite a área ou ajuste à largura.",
        );
      }
      const limit = Math.min(y + h, end);
      const next = limit < end ? safeEnd(y, limit) : limit;
      for (let k = 0; k < cols; k++) {
        const x = rect.x + k * w;
        const tile = {
          x,
          y,
          width: Math.min(w, rect.x + rect.width - x),
          height: next - y,
          row: row + 1,
          column: k + 1,
          name: band.name,
          ids: [] as string[],
        };
        for (const box of bandBoxes)
          if (overlaps(box, tile)) {
            tile.ids.push(box.id);
            if (
              box.x < x ||
              box.y < y ||
              box.x + box.width > x + tile.width ||
              box.y + box.height > y + tile.height
            )
              divided.add(box.id);
          }
        tiles.push(tile);
      }
      y = next;
    }
  }
  return result();
}
export function printNumbers(input: string, count: number): number[] {
  const pages = new Set<number>();
  if (!input.trim()) return Array.from({ length: count }, (_, i) => i + 1);
  for (const token of input.split(",")) {
    const match = /^\s*(\d+)\s*(?:-\s*(\d+))?\s*$/.exec(token);
    if (!match) return [];
    const a = Number(match[1]),
      b = Number(match[2] ?? a);
    if (a < 1 || b > count || b < a) return [];
    for (let i = a; i <= b; i++) pages.add(i);
  }
  return [...pages].sort((a, b) => a - b);
}
