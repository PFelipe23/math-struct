export const PAPER_FORMATS = {
  A4: [794, 1123],
  A3: [1123, 1587],
  Letter: [816, 1056],
} as const;
export type PaperName = keyof typeof PAPER_FORMATS;
export type Orientation = "portrait" | "landscape";
export interface Margins {
  top: number;
  right: number;
  bottom: number;
  left: number;
}
export interface ReportIdentity {
  project?: string;
  author?: string;
  revision?: string;
  footer?: string;
  firstHeading?: string;
  firstDifferent?: boolean;
  fileName?: boolean;
  numbering?: boolean;
  logo?: string;
}
export interface PrintSettings {
  report?: ReportIdentity;
  paper: PaperName;
  orientation: Orientation;
  margins?: Margins;
}
export const DEFAULT_MARGINS: Margins = {
  top: 56,
  right: 56,
  bottom: 56,
  left: 56,
};
export const PX_PER_MM = 96 / 25.4;
// Explicit lines keep the same metrics in the editor, browser and desktop PDF.
export function reportLines(text: string, width: number): string[] {
  const limit = Math.max(1, Math.floor(width / 7));
  const lines: string[] = [];
  let line = "",
    advance = 0;
  for (const glyph of text.trim()) {
    const cells = glyph.codePointAt(0)! > 255 ? 2 : 1;
    if (glyph === "\n" || advance + cells > limit) {
      lines.push(line);
      line = "";
      advance = 0;
    }
    if (glyph !== "\n") {
      line += glyph;
      advance += cells;
    }
  }
  if (line) lines.push(line);
  return lines;
}
export function identityHeader(
  report: ReportIdentity,
  width: number,
  first: boolean,
) {
  return [
    first && report.firstDifferent ? report.firstHeading : "",
    report.project,
    report.author && "Autor: " + report.author,
    report.revision && "Revisão: " + report.revision,
  ].flatMap((text) => reportLines(text || "", width));
}

// Reserve the original header/footer so v1 and older v2 files print identically.
export function paperGeometry(
  settings: PrintSettings,
  reportFileName?: string,
) {
  const format = PAPER_FORMATS[settings.paper];
  if (!format || !["portrait", "landscape"].includes(settings.orientation))
    throw new Error("Formato ou orientação de papel inválidos.");
  const [width, height] =
    settings.orientation === "landscape" ? [format[1], format[0]] : format;
  const margins = settings.margins ?? DEFAULT_MARGINS;
  const bodyWidth = width - margins.left - margins.right;
  const report = settings.report;
  const extraHead = report
    ? 15 * identityHeader(report, bodyWidth, true).length +
      (report.logo ? 40 : 0)
    : 0;
  // Validate imported settings for any basename; rendering reserves only the lines in use.
  const fileRows = report?.fileName
    ? reportFileName === undefined
      ? Math.ceil(510 / Math.max(1, Math.floor(bodyWidth / 7) - 1))
      : reportLines(reportFileName, bodyWidth).length
    : 0;
  const extraFoot = report
    ? 15 * (reportLines(report.footer || "", bodyWidth).length + fileRows)
    : 0;
  const bodyTop = margins.top + 79 + extraHead;
  const bodyHeight = height - bodyTop - margins.bottom - 30 - extraFoot;
  if (
    [margins.top, margins.right, margins.bottom, margins.left].some(
      (v) => !Number.isFinite(v) || v < 0,
    ) ||
    bodyWidth < 90 ||
    bodyHeight < 90
  )
    throw new Error(
      "Margens inválidas: deixe pelo menos 90 px de largura e altura para o conteúdo.",
    );
  return { width, height, margins, bodyTop, bodyWidth, bodyHeight };
}
export type PaperGeometry = ReturnType<typeof paperGeometry>;
