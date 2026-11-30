import {
  deserializeRegions,
  MAX_FILE_BYTES,
  REGION_FORMAT,
  serialize,
  type RegionTransfer,
} from "../core/file";
import {
  LINE_BREAK,
  createTableColumn,
  MAX_BLOCKS,
  ordered,
  plotSeries,
  uid,
  type Block,
  type Point,
  type Worksheet,
} from "../core/model";
import { copyTableCells, remapColumnReferences } from "../core/table";
import { verificationOperators, type VerificationOperand } from "../core/verification";
import { fromLatex } from "../core/latex";
import { copyAnchorName } from "../core/navigation";
import { paragraphsOf, resolveMathAppearance, resolveParagraph } from "../core/textFormat";
import { groupDelta } from "./selection";

const mime = "application/x-mathstruct-regions+json";

export function writeRegions(
  data: DataTransfer,
  doc: Worksheet,
  blocks: Block[],
) {
  const structured = JSON.stringify({
    format: REGION_FORMAT,
    version: 1,
    documentId: doc.documentId,
    blocks,
    ...(doc.styles === undefined ? {} : { styles: doc.styles }),
  });
  if (new Blob([structured]).size > MAX_FILE_BYTES)
    throw new Error("A seleção excede 16 MiB.");
  const equations = new Map(
    doc.blocks.filter((b) => b.kind === "equation").map((b) => [b.id, b]),
  );
  const plain = ordered(blocks)
    .map((b) => {
      switch (b.kind) {
        case "equation":
          return [b.label, b.source].filter(Boolean).join("\n");
        case "text":
          return [b.label, b.text.replaceAll(LINE_BREAK, "\n")]
            .filter(Boolean)
            .join("\n");
        case "plot":
          return [
            b.label || "Gráfico XY",
            ...plotSeries(b).map((series) => {
              if (series.source === "function")
                return `${series.variable} ∈ [${series.start}, ${series.end}] → ${series.expression}`;
              if (series.source === "vectors") return series.name + " · " + series.y;
              return series.name + " · " + series.xColumn + " → " + series.yColumn;
            }),
          ].join("\n");
        case "table":
          return b.mode === "result" ? b.label : [
            b.columns.map((column) => column.title).join("\t"),
            copyTableCells(b.rows, { top: 0, bottom: b.rows.length - 1, left: 0, right: b.columns.length - 1 }),
          ].join("\n");
        case "image":
          return b.label || "Imagem";
        case "summary": {
          const eq = equations.get(b.target);
          return [
            b.label || "Resultado vinculado",
            eq?.label || eq?.source || b.missingTarget || b.target,
          ]
            .filter(Boolean)
            .join(" → ");
        }
        case "verification": {
          const describe = (operand: VerificationOperand) => {
            if (operand.mode === "expression") return operand.expression || "?";
            const origin = equations.get(operand.target);
            return origin?.label || origin?.source || operand.missingTarget || operand.target || "?";
          };
          return [
            b.label || "Verificação",
            `${describe(b.left)} ${verificationOperators[b.operator]} ${describe(b.right)}`,
          ].join("\n");
        }
      }
    })
    .join("\n\n");
  // Standard HTML also carries the regions through clipboards that drop custom MIME types.
  const escaped = plain
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;");
  const encoded = encodeURIComponent(structured).replaceAll("'", "%27");
  data.setData("text/plain", plain);
  data.setData(
    "text/html",
    `<pre data-mathstruct-regions="${encoded}">${escaped}</pre>`,
  );
  data.setData(mime, structured);
}

export function readRegions(data: DataTransfer): RegionTransfer | null {
  const structured = data.getData(mime);
  if (structured) return deserializeRegions(structured);
  const html = data.getData("text/html");
  if (html.length <= 4 * MAX_FILE_BYTES) {
    const encoded = /\sdata-mathstruct-regions=(["'])([^"']+)\1/i.exec(
      html,
    )?.[2];
    if (encoded) return deserializeRegions(decodeURIComponent(encoded));
  }
  const plain = data.getData("text/plain");
  return plain.trimStart().startsWith("{") &&
    plain.includes('"openstruct.mathstruct"')
    ? deserializeRegions(plain)
    : null;
}

export function topLeft(blocks: readonly Block[]): Point {
  return {
    x: Math.min(...blocks.map((b) => b.x)),
    y: Math.min(...blocks.map((b) => b.y)),
  };
}

export function copyRegions(
  doc: Worksheet,
  source: RegionTransfer,
  at?: Point,
): Block[] {
  const blocks = source.blocks;
  if (!blocks.length) return [];
  if (doc.blocks.length + blocks.length > MAX_BLOCKS)
    throw new Error(`A colagem excede o limite de ${MAX_BLOCKS} regiões.`);
  const origin = topLeft(blocks);
  const delta = groupDelta(
    blocks,
    at ? { x: at.x - origin.x, y: at.y - origin.y } : { x: 16, y: 16 },
  );
  // Coincident definitions are evaluated by ID. Preserve their relative order in the copy.
  const sourceIds = blocks.map((b) => b.id).sort();
  const reserved = new Set([
    ...sourceIds,
    ...doc.blocks.map((b) => b.id),
    ...doc.print.breaks.map((p) => p.id),
  ]);
  const freshIds = sourceIds
    .map(() => {
      let id = uid();
      while (reserved.has(id)) id = uid();
      reserved.add(id);
      return id;
    })
    .sort();
  const ids = new Map(sourceIds.map((id, i) => [id, freshIds[i]]));
  const columnIds = new Map<string, string>();
  for (const block of blocks)
    if (block.kind === "table")
      for (const column of block.columns)
        columnIds.set(column.id, createTableColumn(0).id);
  const anchorNames = new Set(doc.blocks.flatMap((b) => b.anchor ? [b.anchor] : []));
  const copiedAnchors = new Map(ordered(blocks).flatMap((b) =>
    b.anchor ? [[b.id, copyAnchorName(b.anchor, anchorNames)] as const] : [],
  ));
  const copies = blocks.map((b): Block => {
    const detached = source.documentId !== doc.documentId && source.styles;
    const format = b.kind === "text" ? b.formatting : undefined;
    const paragraphs = detached && b.kind === "text" ? new Map(format?.paragraphs?.map((p) => [p.index, p])) : null;
    const base = {
      id: ids.get(b.id)!, x: b.x + delta.x, y: b.y + delta.y,
      ...(b.anchor ? { anchor: copiedAnchors.get(b.id)! } : {}),
      ...(detached && b.kind === "equation" ? { appearance: resolveMathAppearance(b, detached), mathStyle: undefined } : {}),
      ...(detached && b.kind === "text" ? {
        formatting: {
          version: 1 as const,
          ...(format?.marks ? { marks: format.marks } : {}),
          paragraphs: paragraphsOf(b.text).map(({ index }) => {
            const p = paragraphs?.get(index);
            return { index, ...(p?.list ? { list: p.list } : {}), local: resolveParagraph(b.style, p, detached) };
          }),
        },
      } : {}),
      ...(b.links ? {
        links: b.links.map((link) => {
          const destination = link.destination;
          if (destination.kind !== "anchor") return { ...link, id: uid() };
          const hint = copiedAnchors.get(destination.regionId);
          const regionId = hint ? ids.get(destination.regionId)! :
            source.documentId === doc.documentId ? destination.regionId : "";
          return { ...link, id: uid(), destination: { ...destination, regionId, ...(hint ? { hint } : {}) } };
        }),
      } : {}),
    };
    if (b.kind === "summary" && b.target) {
      const internal = ids.get(b.target);
      if (internal) return { ...b, ...base, target: internal };
      if (source.documentId !== doc.documentId)
        return { ...b, ...base, target: "", missingTarget: b.target };
    }
    if (b.kind === "table") {
      const columns = b.columns.map((column) => ({ ...column, id: columnIds.get(column.id)! }));
      const target = ids.get(b.target) ?? (source.documentId === doc.documentId ? b.target : "");
      return { ...b, ...base, columns, target };
    }
    if (b.kind === "verification") {
      const copyOperand = (operand: VerificationOperand): VerificationOperand => {
        if (operand.mode === "expression")
          return { ...operand, expression: remapColumnReferences(operand.expression, columnIds) };
        if (!operand.target) return operand;
        const target = ids.get(operand.target);
        if (target) return { mode: "result", target };
        if (source.documentId === doc.documentId) return operand;
        return { mode: "result", target: "", missingTarget: operand.target };
      };
      return { ...b, ...base, left: copyOperand(b.left), right: copyOperand(b.right) };
    }
    if (columnIds.size && b.kind === "equation") {
      if (!b.sourceFormat) return { ...b, ...base, source: remapColumnReferences(b.source, columnIds) };
      // A parseable visual draft can be remapped without reparsing its styling.
      // Leave incomplete drafts intact so the user can finish the expression.
      try {
        const linear = fromLatex(b.source, true);
        const remapped = remapColumnReferences(linear, columnIds);
        if (remapped !== linear) return { ...b, ...base, source: remapped, sourceFormat: undefined };
      } catch {
        // The original draft remains editable.
      }
    }
    if (columnIds.size && b.kind === "plot")
      return {
        ...b, ...base,
        expression: remapColumnReferences(b.expression, columnIds),
        start: remapColumnReferences(b.start, columnIds),
        end: remapColumnReferences(b.end, columnIds),
        ...(b.series && {
          series: b.series.map((series) => {
            if (series.source === "columns") return {
              ...series,
              xColumn: columnIds.get(series.xColumn) ?? series.xColumn,
              yColumn: columnIds.get(series.yColumn) ?? series.yColumn,
            };
            if (series.source === "vectors") return {
              ...series,
              x: remapColumnReferences(series.x, columnIds),
              y: remapColumnReferences(series.y, columnIds),
            };
            return {
              ...series,
              expression: remapColumnReferences(series.expression, columnIds),
              start: remapColumnReferences(series.start, columnIds),
              end: remapColumnReferences(series.end, columnIds),
            };
          }),
        }),
      };
    return { ...b, ...base };
  });
  if (
    new Blob([serialize({ ...doc, blocks: [...doc.blocks, ...copies] })]).size >
    MAX_FILE_BYTES
  )
    throw new Error("A colagem excede o limite de 16 MiB da memória.");
  return copies;
}
