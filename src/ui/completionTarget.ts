import type { MathfieldElement } from "mathlive";
import { fromLatex } from "../core/latex";

export interface CompletionTarget {
  start: number;
  end: number;
  query: string;
  existingCall: boolean;
}

export function linearTarget(
  source: string,
  start: number,
  end: number,
): CompletionTarget | null {
  const assignment = source.indexOf(":");
  if (assignment >= 0 && start <= assignment) return null;
  const token =
    /[@$](?:\p{L}[\p{L}\p{N}\p{M}_]*)?|(?<![\p{L}\p{N}\p{M}_])\p{L}[\p{L}\p{N}\p{M}_]*/gu;
  for (const match of source.matchAll(token)) {
    const left = match.index;
    const right = left + match[0].length;
    if (left <= start && end <= right)
      return {
        start: left,
        end: right,
        query: source.slice(left, start === end ? start : end),
        existingCall: /^\s*\(/.test(source.slice(right)),
      };
  }
  return {
    start,
    end,
    query: "",
    existingCall: /^\s*\(/.test(source.slice(end)),
  };
}

function nameAtom(latex: string) {
  if (!latex) return "";
  try {
    const name = fromLatex(latex, true);
    return /^[@$]?[\p{L}\p{M}\p{N}_]*$/u.test(name) ? name : "";
  } catch {
    return "";
  }
}

export function visualTarget(field: MathfieldElement): CompletionTarget | null {
  if (field.selection.ranges.length !== 1) return null;
  const [start, end] = field.selection.ranges[0];
  const leftOfCaret = field.getValue(0, start);
  const assignment = /\\(?:coloneqq?|equiv)\b|::?=|[≔≡]/;
  if (assignment.test(field.getValue()) && !assignment.test(leftOfCaret))
    return null;
  if (start !== end)
    return {
      start,
      end,
      query: nameAtom(field.getValue(start, end)),
      existingCall: visualCallFollows(field, end),
    };
  const depth = field.getElementInfo(start)?.depth;
  const parts: { offset: number; name: string }[] = [];
  let left = start;
  while (left > 0) {
    const atom = field.getElementInfo(left);
    const name = atom?.depth === depth ? nameAtom(atom?.latex ?? "") : "";
    if (!name) break;
    // Compound name atoms follow their children in MathLive's offset order.
    let before = left - 1;
    while (
      before > 0 &&
      (field.getElementInfo(before)?.depth ?? 0) > (depth ?? 0)
    )
      before--;
    parts.unshift({ offset: before, name });
    left = before;
  }
  const tokenStart = parts.findIndex((p) => /^[@$\p{L}]/u.test(p.name));
  const after = field.getElementInfo(end + 1);
  if (
    tokenStart >= 0 ||
    (!parts.length &&
      after?.depth === depth &&
      /^[@$\p{L}]/u.test(nameAtom(after?.latex ?? "")))
  ) {
    left = parts[tokenStart]?.offset ?? start;
    const query = parts
      .slice(tokenStart)
      .map((p) => p.name)
      .join("");
    let right = end;
    while (right < field.lastOffset) {
      const atom = field.getElementInfo(right + 1);
      const name = nameAtom(atom?.latex ?? "");
      if (atom?.depth !== depth || !name) break;
      if (/^[@$]/.test(name) && right !== left) break;
      right++;
    }
    return {
      start: left,
      end: right,
      query,
      existingCall: visualCallFollows(field, right),
    };
  }
  return { start, end, query: "", existingCall: visualCallFollows(field, end) };
}

function visualCallFollows(field: MathfieldElement, end: number) {
  const next = field.getElementInfo(end + 1)?.latex ?? "";
  if (/^(?:\(|\\lparen\b)/.test(next)) return true;
  if (next) return false;
  // A MathLive left/right group has an empty first child before its contents.
  const depth = field.getElementInfo(end)?.depth ?? 0;
  let after = end + 1;
  while (
    after <= field.lastOffset &&
    (field.getElementInfo(after)?.depth ?? 0) > depth
  )
    after++;
  return /^(?:\\left|\\mleft)\(/.test(field.getElementInfo(after)?.latex ?? "");
}
