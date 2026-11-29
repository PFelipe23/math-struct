import { useMemo, useState } from "react";
import { calculate, type Result } from "../core/engine";
import { ordered, type Block, type Worksheet } from "../core/model";
import { printDiagnostics, separatedPosition } from "../core/printDiagnostics";
import type { PrintBox, PrintRect, PrintTile } from "../core/printPlan";
import { applyPositions, type Position } from "./layout";

interface Props {
  doc: Worksheet;
  boxes: PrintBox[];
  area: PrintRect | null;
  tiles: PrintTile[];
  pages: number[];
  results: Map<string, Result>;
  onInspect: (id: string) => void;
  onApply: (position: Position) => void;
}

function label(b: Block) {
  return (
    b.label ||
    (b.kind === "text"
      ? b.text.slice(0, 60)
      : b.kind === "equation"
        ? b.source
        : "") ||
    b.id
  );
}

function calculationImpact(
  doc: Worksheet,
  position: Position,
  results: Map<string, Result>,
) {
  const next = applyPositions(doc, [position]);
  const order = (blocks: Block[]) =>
    ordered(blocks.filter((b) => b.kind === "equation" || b.kind === "plot"));
  const before = order(doc.blocks);
  const after = order(next.blocks);
  const reordered = after.filter((b, i) => before[i].id !== b.id);
  const reorderedIds = new Set(reordered.map((b) => b.id));
  const previous = before.filter((b) => reorderedIds.has(b.id));
  if (!reordered.length) return { previous, reordered, affected: [] };
  const recalculated = calculate(next);
  const signature = (r?: Result) =>
    JSON.stringify([
      r?.number,
      r?.unit,
      r?.error,
      r?.unresolved,
      r?.symbols,
      r?.plot,
      r?.roots,
      r?.systems,
      r?.collectionLatex,
      [...(r?.definitionIds ?? [])],
    ]);
  const affected = after.filter(
    (b) => signature(results.get(b.id)) !== signature(recalculated.get(b.id)),
  );
  return { previous, reordered, affected };
}

export function PrintDiagnostics({
  doc,
  boxes,
  area,
  tiles,
  pages,
  results,
  onInspect,
  onApply,
}: Props) {
  const findings = useMemo(
    () =>
      printDiagnostics(
        boxes,
        new Set(doc.blocks.filter((b) => b.scratch).map((b) => b.id)),
        area,
        tiles,
        pages,
      ),
    [doc, boxes, area, tiles, pages],
  );
  const [selected, setSelected] = useState("");
  const [preview, setPreview] = useState(false);
  const current = findings.find((f) => f.id === selected) ?? findings[0];
  const byId = useMemo(
    () => new Map(doc.blocks.map((b) => [b.id, b])),
    [doc.blocks],
  );
  const name = (id: string) => label(byId.get(id)!);
  const moving = boxes.find((b) => b.id === current?.id);
  const position =
    preview && moving && current?.overlaps.length
      ? separatedPosition(moving, boxes)
      : null;
  const impact = useMemo(
    () => (position ? calculationImpact(doc, position, results) : null),
    [doc, results, position?.id, position?.y],
  );
  if (!current) return null;
  return (
    <section
      className="print-diagnostics"
      aria-label="Diagnóstico de impressão"
    >
      <h3>Diagnóstico de impressão</h3>
      <label>
        Região para verificar
        <select
          value={current.id}
          onChange={(e) => {
            setSelected(e.target.value);
            setPreview(false);
          }}
        >
          {findings.map((f) => (
            <option key={f.id} value={f.id}>
              {name(f.id)} · {f.overlaps.length ? "Sobreposição" : f.reasons[0]}
            </option>
          ))}
        </select>
      </label>
      <button onClick={() => onInspect(current.id)}>Localizar região</button>
      {current.reasons.map((reason) => (
        <p key={reason}>{reason}</p>
      ))}
      {!!current.overlaps.length && (
        <>
          <p>
            Sobreposição com{" "}
            {current.overlaps.map((id) => (
              <button key={id} onClick={() => onInspect(id)}>
                {name(id)}
              </button>
            ))}
          </p>
          {!preview && (
            <button onClick={() => setPreview(true)}>
              Prévia da separação
            </button>
          )}
          {preview &&
            (position && moving && impact ? (
              <>
                <p>
                  {name(moving.id)} · Y {moving.y} → {position.y} px. As demais
                  regiões mantêm a posição.
                </p>
                <p>
                  {impact.reordered.length
                    ? "Ordem anterior: " +
                      impact.previous.map(label).join(" → ") +
                      ". Nova ordem: " +
                      impact.reordered.map(label).join(" → ")
                    : "Ordem de cálculo preservada."}
                </p>
                {impact.reordered.length > 0 && (
                  <p>
                    {impact.affected.length
                      ? "Resultados ou definições de origem alterados: " +
                        impact.affected.map(label).join(", ")
                      : "Valores e origens preservados."}
                  </p>
                )}
                <button onClick={() => onApply(position)}>
                  Aplicar separação
                </button>
              </>
            ) : (
              <p>O deslocamento excede os limites de coordenadas da folha.</p>
            ))}
          {preview && (
            <button onClick={() => setPreview(false)}>
              Cancelar separação
            </button>
          )}
        </>
      )}
    </section>
  );
}
