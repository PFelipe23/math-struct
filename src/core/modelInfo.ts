import type { MathAppearance } from "./model";
import { reportLines, type PaperGeometry } from "./paper";

export const MODEL_LIMITS = {
  title: 140,
  author: 100,
  code: 24,
  summary: 240,
  description: 360,
  text: 1200,
  keyword: 32,
  keywordCount: 8,
  revisionCount: 12,
} as const;

export interface ModelView {
  mode: "free" | "limits" | "pages";
  grid: boolean;
  outlines: boolean;
}

export interface ModelRevision {
  code: string;
  date: string;
  author: string;
  summary: string;
}

export interface ModelInfo {
  origin: {
    id: string;
    title: string;
    kind: "calculation" | "style";
    author: string;
    revision: string;
  };
  description: string;
  keywords: string[];
  assumptions: string;
  references: string;
  instructions: string;
  history: ModelRevision[];
  view: ModelView;
  equationAppearance?: MathAppearance;
}

export const modelViews = { free: "Área livre", limits: "Limites", pages: "Páginas" } as const;

export function validateRevision(entry: ModelRevision): ModelRevision {
  const result = {
    code: entry.code.trim(),
    date: entry.date,
    author: entry.author.trim(),
    summary: entry.summary.trim(),
  };
  for (const key of ["code", "author", "summary"] as const)
    if (!result[key] || result[key].length > MODEL_LIMITS[key])
      throw new Error("Preencha a revisão, a autoria e o resumo da alteração.");
  const date = new Date(result.date + "T00:00:00Z");
  if (!/^\d{4}-\d{2}-\d{2}$/.test(result.date) || !Number.isFinite(date.getTime()) ||
      date.toISOString().slice(0, 10) !== result.date)
    throw new Error("Informe uma data de revisão válida.");
  return result;
}

export function addModelRevision(info: ModelInfo, entry: ModelRevision): ModelInfo {
  const next = validateRevision(entry);
  if (info.history.some((previous) => previous.code === next.code))
    throw new Error("Já existe uma revisão com esse código nesta memória.");
  if (info.history.length >= MODEL_LIMITS.revisionCount)
    throw new Error("O histórico curto aceita até 12 revisões.");
  return { ...info, history: [...info.history, next] };
}

export const revisionDate = (value: string) => value.split("-").reverse().join("/");

function modelLines(text: string, width: number) {
  return text.replace(/\r\n?/g, "\n").split("\n").flatMap((paragraph) => {
    const lines: string[] = [];
    let line = "";
    for (const word of paragraph.trim().split(/\s+/)) {
      let wrapped = reportLines(line ? line + " " + word : word, width);
      if (line && wrapped.length > 1) {
        lines.push(line);
        wrapped = reportLines(word, width);
      }
      // An identifier longer than a line still needs a hard break.
      lines.push(...wrapped.slice(0, -1));
      line = wrapped.at(-1) ?? "";
    }
    return [...lines, line];
  });
}

export function modelPrintPages(info: ModelInfo, paper: PaperGeometry) {
  const latest = info.history.at(-1)!;
  const { origin } = info;
  const pageHeight = Math.floor(paper.bodyHeight / 15);
  const sections = [
    `Origem: ${origin.title} · ${origin.author} · revisão ${origin.revision}`,
    `Autoria da memória: ${latest.author}`,
    `Revisão atual: ${latest.code} · ${revisionDate(latest.date)}`,
    "",
    info.description,
    info.keywords.length ? "Palavras-chave: " + info.keywords.join(", ") : "",
    "",
    "Hipóteses",
    info.assumptions || "Não registradas.",
    "",
    "Referências",
    info.references || "Não registradas.",
    ...(info.instructions ? ["", "Roteiro de uso", info.instructions] : []),
    "",
    "Histórico de revisão",
    ...info.history.map(({ code, author, date, summary }) =>
      `${code} · ${revisionDate(date)} · ${author} · ${summary}`,
    ),
  ];
  const lines = sections.flatMap((section) => modelLines(section, paper.bodyWidth));
  const pages: string[][] = [];
  for (let i = 0; i < lines.length; i += pageHeight) pages.push(lines.slice(i, i + pageHeight));
  return pages;
}
