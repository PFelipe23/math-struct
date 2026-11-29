import { useLayoutEffect, useRef, useState, type KeyboardEvent } from "react";
import { matrixLine, matrixLiteralRows, MAX_MATRIX_SIDE } from "../core/matrix";
import { statement, statementPrefix, tree } from "../core/syntax";
import type { IndexBase } from "../core/model";

export interface MatrixDraft {
  header: string;
  evaluate: boolean;
  rows: string[][];
}

export function matrixDraftFrom(source: string, create: boolean): MatrixDraft | null {
  const s = statement(source);
  const rows = matrixLiteralRows(s.body) ?? (create ? [["", ""], ["", ""]] : null);
  if (!rows) return null;
  const width = Math.max(...rows.map((row) => row.length));
  if (rows.length > MAX_MATRIX_SIDE || width > MAX_MATRIX_SIDE)
    throw new Error("A matriz admite até " + MAX_MATRIX_SIDE + " linhas e colunas.");
  return {
    header: statementPrefix(s).trim(),
    evaluate: s.evaluate,
    rows: rows.map((row) => Array.from({ length: width }, (_, j) => row[j] ?? "")),
  };
}

export function matrixDraftSource({ header, rows, evaluate }: MatrixDraft) {
  const name = header.trim();
  const prefix = !name ? "" : /(?:[:=]|[≔≡])$/.test(name) ? name + " " : name + " := ";
  const cells = rows.map((row) => row.map((cell) => cell.trim()));
  const suffix = evaluate ? " =" : "";
  const spaced = prefix + matrixLine(cells) + suffix;
  return spaced.length <= 1200 ? spaced : prefix + matrixLine(cells, ";") + suffix;
}

type Cell = readonly [row: number, column: number];
export function emptyMatrixCell({ rows }: MatrixDraft): Cell | undefined {
  for (let i = 0; i < rows.length; i++) {
    const j = rows[i].findIndex((cell) => !cell.trim());
    if (j >= 0) return [i, j];
  }
}
export function matrixCellLabel([row, col]: Cell, base: IndexBase) {
  return "Linha " + (row + base) + ", coluna " + (col + base);
}
export function validateMatrixDraft(draft: MatrixDraft, base: IndexBase) {
  const empty = emptyMatrixCell(draft);
  if (empty)
    throw new Error("Preencha a célula vazia. " + matrixCellLabel(empty, base) + ".");
  draft.rows.forEach((row, i) => row.forEach((cell, j) => {
    try {
      tree(cell);
    } catch (error) {
      throw new Error(matrixCellLabel([i, j], base) + ". " + (error as Error).message);
    }
  }));
}

export function MatrixEditor({ draft, base, onChange }: {
  draft: MatrixDraft;
  base: IndexBase;
  onChange: (draft: MatrixDraft) => void;
}) {
  const { rows } = draft;
  const width = rows[0].length;
  const [active, setActive] = useState<Cell>([0, 0]);
  const grid = useRef<HTMLTableElement>(null);
  const focusRequest = useRef<Cell | null>([0, 0]);
  const history = useRef<{ past: MatrixDraft[]; next: MatrixDraft[] }>({ past: [], next: [] });
  const missing = emptyMatrixCell(draft);

  function focus([row, col]: Cell) {
    const input = grid.current?.querySelector<HTMLInputElement>(
      '[data-cell="' + row + "-" + col + '"]',
    );
    input?.focus({ preventScroll: true });
    input?.scrollIntoView({ block: "nearest", inline: "nearest" });
  }
  useLayoutEffect(() => {
    if (focusRequest.current) focus(focusRequest.current);
    focusRequest.current = null;
  }, [draft]);

  function change(next: MatrixDraft, position?: Cell) {
    history.current.past.push(draft);
    if (history.current.past.length > 80) history.current.past.shift();
    history.current.next = [];
    if (position) {
      setActive(position);
      focusRequest.current = position;
    }
    onChange(next);
  }
  function undo(redo = false) {
    const stack = history.current;
    const next = (redo ? stack.next : stack.past).pop();
    if (!next) return;
    (redo ? stack.past : stack.next).push(draft);
    const position = clampCell(active, next.rows);
    focusRequest.current = position;
    setActive(position);
    onChange(next);
  }
  function reshape(axis: "row" | "column", action: "before" | "after" | "remove") {
    const [i, j] = active;
    const next = rows.map((r) => [...r]);
    const at = (axis === "row" ? i : j) + (action === "after" ? 1 : 0);
    if (axis === "row") {
      if (action === "remove") next.splice(at, 1);
      else next.splice(at, 0, Array.from({ length: width }, () => ""));
    } else {
      for (const row of next) {
        if (action === "remove") row.splice(at, 1);
        else row.splice(at, 0, "");
      }
    }
    change({ ...draft, rows: next }, clampCell(axis === "row" ? [at, j] : [i, at], next));
  }
  function keys(e: KeyboardEvent<HTMLInputElement>, i: number, j: number) {
    if (e.nativeEvent.isComposing || e.ctrlKey || e.metaKey || e.altKey) return;
    const { selectionStart, selectionEnd, value } = e.currentTarget;
    const atStart = selectionStart === 0 && selectionEnd === 0;
    const atEnd = selectionStart === value.length && selectionEnd === value.length;
    let next: Cell | undefined;
    if (e.key === "ArrowUp" || (e.key === "Enter" && e.shiftKey)) next = [i - 1, j];
    if (e.key === "ArrowDown" || (e.key === "Enter" && !e.shiftKey)) next = [i + 1, j];
    if (e.key === "ArrowLeft" && atStart && !e.shiftKey) next = [i, j - 1];
    if (e.key === "ArrowRight" && atEnd && !e.shiftKey) next = [i, j + 1];
    if (!next) return;
    e.preventDefault();
    e.stopPropagation();
    focus(clampCell(next, rows));
  }
  return (
    <div
      className="matrix-editor"
      role="group"
      aria-label="Editor de células da matriz"
      onKeyDown={(e) => {
        if (!(e.ctrlKey || e.metaKey) || e.altKey) return;
        const key = e.key.toLowerCase();
        if (key !== "z" && key !== "y") return;
        e.preventDefault();
        e.stopPropagation();
        undo(key === "y" || e.shiftKey);
      }}
    >
      <label>
        Definição da matriz (opcional)
        <input
          placeholder="A :="
          maxLength={120}
          value={draft.header}
          onChange={(e) => change({ ...draft, header: e.target.value })}
        />
      </label>
      <p className="matrix-hint">
        Matriz {rows.length} × {width} · base {base} · {matrixCellLabel(active, base)}
      </p>
      <div className="matrix-scroll">
        <table ref={grid} aria-label="Células da matriz">
          <thead>
            <tr>
              <th scope="col">L / C</th>
              {rows[0].map((_, j) => <th scope="col" key={j}>{j + base}</th>)}
            </tr>
          </thead>
          <tbody>
            {rows.map((row, i) => (
              <tr key={i}>
                <th scope="row">{i + base}</th>
                {row.map((value, j) => (
                  <td key={j}>
                    <input
                      aria-label={matrixCellLabel([i, j], base)}
                      aria-invalid={!value.trim() || undefined}
                      data-cell={i + "-" + j}
                      value={value}
                      maxLength={1200}
                      onFocus={() => setActive([i, j])}
                      onKeyDown={(e) => keys(e, i, j)}
                      onChange={(e) => change({
                        ...draft,
                        rows: rows.map((r, ri) => ri === i
                          ? r.map((cell, cj) => cj === j ? e.target.value : cell)
                          : r),
                      })}
                    />
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {missing && <p className="matrix-hint">Célula vazia · {matrixCellLabel(missing, base)}</p>}
      <div className="matrix-tools">
        <button type="button" disabled={rows.length >= MAX_MATRIX_SIDE} onClick={() => reshape("row", "before")}>Inserir linha antes</button>
        <button type="button" disabled={rows.length >= MAX_MATRIX_SIDE} onClick={() => reshape("row", "after")}>Inserir linha depois</button>
        <button type="button" disabled={rows.length === 1} onClick={() => reshape("row", "remove")}>Excluir linha</button>
        <button type="button" disabled={width >= MAX_MATRIX_SIDE} onClick={() => reshape("column", "before")}>Inserir coluna antes</button>
        <button type="button" disabled={width >= MAX_MATRIX_SIDE} onClick={() => reshape("column", "after")}>Inserir coluna depois</button>
        <button type="button" disabled={width === 1} onClick={() => reshape("column", "remove")}>Excluir coluna</button>
        <button type="button" disabled={!history.current.past.length} onClick={() => undo()}>Desfazer na matriz</button>
        <button type="button" disabled={!history.current.next.length} onClick={() => undo(true)}>Refazer na matriz</button>
      </div>
    </div>
  );
}

function clampCell([i, j]: Cell, rows: string[][]): Cell {
  return [Math.max(0, Math.min(rows.length - 1, i)), Math.max(0, Math.min(rows[0].length - 1, j))];
}
