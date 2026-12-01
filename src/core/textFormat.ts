import type { MathAppearance } from "./model";

export const MAX_NOTE_LENGTH = 4000;
export const MAX_NAMED_STYLES = 64;
export const MAX_STYLE_NAME = 80;
export const LINE_BREAK = "\u2028";
export const COLOR = /^#[0-9a-f]{6}$/i;
export const TEXT_ROLES = ["body", "heading", "subheading"] as const;
export const TEXT_FONTS = ["sans", "serif", "mono"] as const;
export const TEXT_ALIGNMENTS = ["left", "center", "right", "justify"] as const;
export const EMPHASIS = ["bold", "italic", "underline"] as const;
export type TextRole = typeof TEXT_ROLES[number];
export type TextFont = typeof TEXT_FONTS[number];
export type TextAlign = typeof TEXT_ALIGNMENTS[number];
export type Mark = typeof EMPHASIS[number];
export type ListKind = "bullet" | "number";
export type Emphasis = Partial<Record<Mark, boolean>>;
export type TextSpan = { start: number; end: number } & Emphasis;
export type ParagraphAppearance = Emphasis & {
  role?: TextRole;
  font?: TextFont;
  size?: number;
  color?: string;
  align?: TextAlign;
  indent?: number;
  tabSize?: number;
};
export type ParagraphFormat = {
  index: number;
  styleId?: string;
  local?: ParagraphAppearance;
  list?: ListKind;
};
export type NoteFormat = {
  version: 1;
  paragraphs?: ParagraphFormat[];
  marks?: TextSpan[];
};
export type NamedStyle<T> = { id: string; name: string; appearance: T };
export interface WorksheetStyles {
  paragraphs?: NamedStyle<ParagraphAppearance>[];
  mathematics?: NamedStyle<MathAppearance>[];
  paragraphDefault?: string;
  mathDefault?: string;
  background?: string;
}
export type RegionDecoration = { border?: string; background?: string };

const body: Required<ParagraphAppearance> = {
  role: "body", font: "sans", size: 13, color: "#566175", align: "left",
  indent: 0, tabSize: 4, bold: false, italic: false, underline: false,
};
export const paragraphPresets: Record<TextRole, Required<ParagraphAppearance>> = {
  body,
  heading: { ...body, role: "heading", font: "serif", size: 23, bold: true, color: "#2b384c" },
  subheading: { ...body, role: "subheading", font: "serif", size: 17, bold: true, color: "#2b384c" },
};
export const baseMath: Required<MathAppearance> = { font: "serif", size: 19, color: "#1e2b40", bold: false };
const paragraphBuiltins: NamedStyle<ParagraphAppearance>[] = [
  { id: "body", name: "Parágrafo", appearance: { role: "body" } },
  { id: "heading", name: "Título de seção", appearance: { role: "heading" } },
  { id: "subheading", name: "Subtítulo", appearance: { role: "subheading" } },
];
const mathBuiltins: NamedStyle<MathAppearance>[] = [{ id: "math", name: "Matemática", appearance: {} }];
function withBuiltins<T>(builtins: NamedStyle<T>[], custom: NamedStyle<T>[] = []) {
  return [...builtins.map((b) => custom.find((s) => s.id === b.id) ?? b),
    ...custom.filter((s) => !builtins.some((b) => b.id === s.id))];
}
export const paragraphStyles = (styles?: WorksheetStyles) => withBuiltins(paragraphBuiltins, styles?.paragraphs);
export const mathStyles = (styles?: WorksheetStyles) => withBuiltins(mathBuiltins, styles?.mathematics);
export const normalizeText = (text: string) => text.replace(/\r\n?/g, "\n");

export function resolveParagraph(
  legacy: "body" | "heading",
  paragraph?: ParagraphFormat,
  styles?: WorksheetStyles,
) {
  const fallback = legacy === "heading" ? "heading" : styles?.paragraphDefault ?? "body";
  const lookup = (id: string) => styles?.paragraphs?.find((s) => s.id === id) ?? paragraphBuiltins.find((s) => s.id === id);
  const selected = (paragraph?.styleId ? lookup(paragraph.styleId) : undefined) ?? lookup(fallback) ?? lookup("body")!;
  const properties = { ...selected.appearance, ...paragraph?.local };
  return { ...paragraphPresets[properties.role ?? "body"], ...properties };
}

export function resolveMathAppearance(
  block: { mathStyle?: string; appearance?: MathAppearance },
  styles?: WorksheetStyles,
): MathAppearance | undefined {
  if (!styles?.mathematics?.length && !styles?.mathDefault && !block.mathStyle) return block.appearance;
  const catalog = mathStyles(styles);
  const selected = catalog.find((s) => s.id === block.mathStyle) ??
    catalog.find((s) => s.id === styles?.mathDefault) ?? catalog[0];
  return { ...selected.appearance, ...block.appearance };
}

export function paragraphsOf(text: string) {
  let start = 0;
  return normalizeText(text).split("\n").map((text, index) => {
    const part = { index, start, end: start + text.length, text };
    start = part.end + 1;
    return part;
  });
}

export function paragraphsAt(text: string, start: number, end: number) {
  const last = end > start ? end - 1 : end;
  return paragraphsOf(text).filter((p) => p.start <= last && p.end >= start).map((p) => p.index);
}

export function firstSectionTitle(note: { text: string; style: "body" | "heading"; formatting?: NoteFormat }, styles?: WorksheetStyles) {
  const formatting = new Map(note.formatting?.paragraphs?.map((p) => [p.index, p]));
  return paragraphsOf(note.text).find((part) => {
    const p = formatting.get(part.index);
    return !p?.list && part.text.trim() && resolveParagraph(note.style, p, styles).role !== "body";
  })?.text;
}

export function normalizeNoteFormat(paragraphs?: ParagraphFormat[], marks?: TextSpan[]): NoteFormat | undefined {
  const content = paragraphs?.filter((p) => p.styleId || p.list || (p.local && Object.keys(p.local).length));
  if (!content?.length && !marks?.length) return undefined;
  return { version: 1, ...(content?.length ? { paragraphs: content } : {}), ...(marks?.length ? { marks } : {}) };
}

export function withParagraphFormat(format: NoteFormat | undefined, indexes: readonly number[], patch: Partial<Omit<ParagraphFormat, "index">>) {
  const byIndex = new Map(format?.paragraphs?.map((p) => [p.index, p]));
  for (const index of indexes) {
    const previous = byIndex.get(index);
    byIndex.set(index, {
      ...previous, index, ...patch,
      ...(patch.local === undefined ? {} : { local: { ...previous?.local, ...patch.local } }),
    });
  }
  return normalizeNoteFormat([...byIndex.values()].sort((a, b) => a.index - b.index), format?.marks);
}

function spanMarks(span?: TextSpan): Emphasis | undefined {
  if (!span) return undefined;
  return Object.fromEntries(EMPHASIS.flatMap((key) => span[key] === undefined ? [] : [[key, span[key]]]));
}
function marksByOffset(format: NoteFormat | undefined, length: number) {
  const at = Array<Emphasis | undefined>(length).fill(undefined);
  for (const span of format?.marks ?? []) at.fill(spanMarks(span), span.start, span.end);
  return at;
}
function encodeMarks(at: (Emphasis | undefined)[]) {
  const result: TextSpan[] = [];
  const same = (a?: Emphasis, b?: Emphasis) => EMPHASIS.every((key) => a?.[key] === b?.[key]);
  for (let start = 0; start < at.length;) {
    let end = start + 1;
    while (end < at.length && same(at[start], at[end])) end++;
    if (at[start] && Object.keys(at[start]!).length) result.push({ start, end, ...at[start] });
    start = end;
  }
  return result;
}

export function insideSurrogate(text: string, offset: number) {
  const before = text.charCodeAt(offset - 1), after = text.charCodeAt(offset);
  return before >= 0xd800 && before <= 0xdbff && after >= 0xdc00 && after <= 0xdfff;
}

export function toggleMark(text: string, format: NoteFormat | undefined, start: number, end: number,
  key: Mark, inherited: (offset: number) => boolean) {
  if (start === end) return format;
  if (insideSurrogate(text, start)) start--;
  if (insideSurrogate(text, end)) end++;
  const offsets = marksByOffset(format, text.length);
  const set = !offsets.slice(start, end).every((mark, i) => mark?.[key] ?? inherited(start + i));
  for (let i = start; i < end; i++) offsets[i] = { ...offsets[i], [key]: set };
  return normalizeNoteFormat(format?.paragraphs, encodeMarks(offsets));
}

export function reflowNoteFormat(
  before: string, after: string, format: NoteFormat | undefined, hint?: [number, number],
) {
  if (!format || before === after) return format;
  before = normalizeText(before);
  after = normalizeText(after);
  let start = 0, oldEnd = before.length, newEnd = after.length;
  if (hint && hint[0] <= hint[1] && hint[1] <= before.length && hint[0] >= 0 &&
      after.length >= hint[0] + before.length - hint[1] &&
      after.startsWith(before.slice(0, hint[0])) && after.endsWith(before.slice(hint[1]))) {
    [start, oldEnd] = hint;
    newEnd = after.length - (before.length - oldEnd);
  } else {
    while (start < oldEnd && start < newEnd && before[start] === after[start]) start++;
    while (oldEnd > start && newEnd > start && before[oldEnd - 1] === after[newEnd - 1]) { oldEnd--; newEnd--; }
  }
  if (insideSurrogate(before, start) || insideSurrogate(after, start)) start--;
  if (insideSurrogate(before, oldEnd) || insideSurrogate(after, newEnd)) { oldEnd++; newEnd++; }
  const oldParts = paragraphsOf(before);
  const settings = new Map(format.paragraphs?.map((p) => [p.index, p]));
  const mapToOld = (offset: number) => offset < start ? offset : offset < newEnd ? start : offset + oldEnd - newEnd;
  let i = 0;
  const paragraphs = paragraphsOf(after).flatMap(({ index, start: offset }) => {
    const old = mapToOld(offset);
    while (i + 1 < oldParts.length && oldParts[i + 1].start <= old) i++;
    const p = settings.get(i);
    return p ? [{ ...p, index }] : [];
  });
  const offsets = marksByOffset(format, before.length);
  const local = before[start - 1] === "\n" ? undefined :
    (oldEnd > start ? offsets[start] : offsets[start - 1]);
  const affected = Array<Emphasis | undefined>(newEnd - start).fill(local);
  return normalizeNoteFormat(paragraphs, encodeMarks([...offsets.slice(0, start), ...affected, ...offsets.slice(oldEnd)]));
}

export function contrastRatio(foreground: string, background: string) {
  const luminance = (color: string) => [1, 3, 5].map((i) => parseInt(color.slice(i, i + 2), 16) / 255)
    .map((c) => c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4)
    .reduce((sum, c, i) => sum + c * [0.2126, 0.7152, 0.0722][i], 0);
  const a = luminance(foreground), b = luminance(background);
  return (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05);
}
