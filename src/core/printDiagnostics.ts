import {
  overlaps,
  type PrintBox,
  type PrintRect,
  type PrintTile,
} from "./printPlan";

export interface PrintFinding {
  id: string;
  reasons: string[];
  overlaps: string[];
}

// A pair is visible together only if its intersection lies on an emitted sheet.
export function printDiagnostics(
  boxes: readonly PrintBox[],
  scratch: ReadonlySet<string>,
  area: PrintRect | null,
  tiles: readonly PrintTile[],
  pages: readonly number[],
) {
  const sheets = new Map<string, number[]>();
  tiles.forEach((tile, i) => {
    for (const id of tile.ids) {
      const list = sheets.get(id) ?? [];
      list.push(i + 1);
      sheets.set(id, list);
    }
  });
  const chosen = new Set(pages);
  const visible: {
    box: PrintBox;
    pages: Set<number>;
    finding: PrintFinding;
  }[] = [];
  const findings: PrintFinding[] = [];
  for (const box of boxes) {
    const finding: PrintFinding = { id: box.id, reasons: [], overlaps: [] };
    findings.push(finding);
    const all = sheets.get(box.id) ?? [];
    const printed = all.filter((n) => chosen.has(n));
    if (scratch.has(box.id))
      finding.reasons.push("Exclusão prevista · rascunho");
    else if (area && !overlaps(box, area))
      finding.reasons.push("Exclusão prevista · fora da área selecionada");
    else if (!printed.length && all.length)
      finding.reasons.push("Exclusão prevista · página fora da seleção");
    else if (printed.length) {
      if (
        area &&
        (box.x < area.x ||
          box.y < area.y ||
          box.x + box.width > area.x + area.width ||
          box.y + box.height > area.y + area.height)
      )
        finding.reasons.push("Corte parcial pela área selecionada");
      if (all.length > 1)
        finding.reasons.push("Corte entre folhas · páginas " + all.join(", "));
      if (printed.length < all.length)
        finding.reasons.push("Parte da região em página fora da seleção");
      const pageSet = new Set(printed);
      for (const other of visible) {
        if (
          overlaps(box, other.box) &&
          printed.some((n) => other.pages.has(n))
        ) {
          finding.overlaps.push(other.box.id);
          other.finding.overlaps.push(box.id);
        }
      }
      visible.push({ box, pages: pageSet, finding });
    }
  }
  return findings.filter((f) => f.reasons.length || f.overlaps.length);
}

// Keep every other region fixed. Skip occupied intervals in the same column.
export function separatedPosition(
  moving: PrintBox,
  boxes: readonly PrintBox[],
) {
  let y = moving.y;
  const obstacles = boxes
    .filter(
      (b) =>
        b.id !== moving.id &&
        moving.x < b.x + b.width &&
        b.x < moving.x + moving.width,
    )
    .sort((a, b) => a.y - b.y);
  for (const b of obstacles) {
    if (y < b.y + b.height && b.y < y + moving.height)
      y = Math.ceil(b.y + b.height + 8);
  }
  return y + moving.height <= Number.MAX_SAFE_INTEGER
    ? { id: moving.id, x: moving.x, y }
    : null;
}
