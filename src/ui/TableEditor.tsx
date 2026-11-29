import {
  useEffect,
  useId,
  useLayoutEffect,
  useRef,
  useState,
  type KeyboardEvent,
} from "react";
import { ChevronLeft, ChevronRight, ClipboardCopy, X } from "lucide-react";
import { csvSelection, type CsvTable } from "../core/csv";
import { TableCsv } from "./TableCsv";
import { createTableColumn, type DataTable } from "../core/model";
import {
  cellAddress,
  cellIssue,
  columnReference,
  copyTableCells,
  MAX_CELL_LENGTH,
  MAX_TABLE_COLUMNS,
  MAX_TABLE_ROWS,
  previewTablePaste,
  rectangle,
  TABLE_WINDOW,
  type Cell,
  type TableData,
} from "../core/table";
import { unitText } from "../core/engine";
import type { UnitRegistry } from "../core/units";

const firstCell = { row: 0, column: 0 };
const excerptRows = 4;
const columnTitle = (title: string, index: number) =>
  title || "Coluna " + (index + 1);

export function TablePreview({
  data,
  previewName,
}: {
  data?: TableData;
  previewName: string;
}) {
  if (!data) return null;
  return (
    <>
      <div className="table-scroll">
        <table className="data-table">
          <thead>
            <tr>
              {data.columns.map((column, j) => (
                <th key={column.id} scope="col">
                  {columnTitle(column.title, j)}{" "}
                  {column.unit && <small>({unitText(column.unit)})</small>}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {data.rows.slice(0, excerptRows).map((row, i) => (
              <tr key={i}>
                {row.map((value, j) => (
                  <td key={j}>{value || "—"}</td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <small className="table-count">
        {previewName} ·{" "}
        {data.rows.length > excerptRows ? excerptRows + " de " : ""}
        {data.rows.length} linhas
      </small>
    </>
  );
}

interface Props {
  table: DataTable;
  unitRegistry: UnitRegistry;
  result?: TableData;
  error?: string;
  update: (patch: Partial<DataTable>, group?: string) => void;
  onClose: () => void;
  onHistory: (redo: boolean) => void;
  canUndo: boolean;
  canRedo: boolean;
}

export function TableEditor({
  table,
  unitRegistry,
  result,
  error,
  update,
  onClose,
  onHistory,
  canUndo,
  canRedo,
}: Props) {
  const editable = table.mode === "input";
  const data = editable ? table : result;
  const columns = data?.columns ?? [];
  const rows = data?.rows ?? [];
  const count = rows.length;
  const width = columns.length;
  const [windowIndex, setWindowIndex] = useState(0);
  const [selection, setSelection] = useState({
    anchor: firstCell,
    end: firstCell,
  });
  const [csvMode, setCsvMode] = useState<"import" | "export">();
  const [paste, setPaste] = useState<ReturnType<typeof previewTablePaste>>();
  const [feedback, setFeedback] = useState("");
  const [copyFallback, setCopyFallback] = useState<string>();
  const dialog = useRef<HTMLDialogElement>(null);
  const grid = useRef<HTMLTableElement>(null);
  const pasteAction = useRef<HTMLButtonElement>(null);
  const pendingFocus = useRef<Cell | undefined>(undefined);
  const titleId = useId();
  const countId = useId();
  const pages = Math.max(1, Math.ceil(count / TABLE_WINDOW));
  const page = Math.min(windowIndex, pages - 1);
  const start = page * TABLE_WINDOW;
  const end = Math.min(start + TABLE_WINDOW, count);
  const within = ({ row, column }: Cell) => ({
    row: Math.min(Math.max(row, 0), Math.max(0, count - 1)),
    column: Math.min(Math.max(column, 0), Math.max(0, width - 1)),
  });
  const active = within(selection.end);
  const area = rectangle(within(selection.anchor), active);

  useEffect(() => {
    const modal = dialog.current!;
    if (!modal.open) modal.showModal();
    return () => {
      if (modal.open) modal.close();
    };
  }, []);

  useLayoutEffect(() => {
    const cell = pendingFocus.current;
    if (!cell) return;
    const input = grid.current?.querySelector<HTMLInputElement>(
      '[data-table-cell="' + cell.row + "," + cell.column + '"]',
    );
    input?.focus();
    input?.select();
    pendingFocus.current = undefined;
  });
  useEffect(() => {
    if (paste) pasteAction.current?.focus();
  }, [paste]);

  function select(cell: Cell, extend = false, focus = false) {
    const next = within(cell);
    if (focus) pendingFocus.current = next;
    setWindowIndex(Math.floor(next.row / TABLE_WINDOW));
    setSelection((s) => ({ anchor: extend ? s.anchor : next, end: next }));
  }

  function cellKeys(e: KeyboardEvent<HTMLInputElement>, cell: Cell) {
    if (e.nativeEvent.isComposing || e.ctrlKey || e.metaKey || e.altKey) return;
    const input = e.currentTarget;
    const horizontal = e.key === "ArrowLeft" || e.key === "ArrowRight";
    const backwards = e.key === "ArrowLeft" || e.key === "ArrowUp";
    const atEdge = backwards
      ? input.selectionStart === 0
      : input.selectionEnd === input.value.length;
    const cursor = input.selectionStart === input.selectionEnd;
    let next: Cell;
    if (e.key === "ArrowUp" || e.key === "ArrowDown") {
      next = { ...cell, row: cell.row + (backwards ? -1 : 1) };
    } else if (horizontal && (e.shiftKey || !editable || (cursor && atEdge))) {
      next = { ...cell, column: cell.column + (backwards ? -1 : 1) };
    } else if (e.key === "Enter") {
      next = { ...cell, row: cell.row + (e.shiftKey ? -1 : 1) };
    } else if (e.key === "Tab") {
      const offset = cell.row * width + cell.column + (e.shiftKey ? -1 : 1);
      if (offset < 0 || offset >= count * width) return;
      next = { row: Math.floor(offset / width), column: offset % width };
    } else return;
    e.preventDefault();
    select(next, e.shiftKey && e.key.startsWith("Arrow"), true);
  }

  function updateGrid(patch: Partial<DataTable>, group?: string) {
    setFeedback(paste ? "A tabela mudou. Cole novamente para conferir a área afetada." : "");
    setPaste(undefined);
    update(patch, group);
  }

  function editCell(cell: Cell, text: string) {
    updateGrid(
      {
        rows: table.rows.map((row, index) =>
          index !== cell.row
            ? row
            : row.map((value, column) =>
                column === cell.column ? text : value,
              ),
        ),
      },
      "cell-" + cell.row + "-" + cell.column,
    );
  }

  function editColumn(index: number, field: "title" | "unit", value: string) {
    updateGrid(
      {
        columns: table.columns.map((column, j) =>
          j === index ? { ...column, [field]: value } : column,
        ),
      },
      "column-" + index + "-" + field,
    );
  }

  function changeRows(insert: boolean) {
    const row = active.row;
    updateGrid({
      rows: insert
        ? [
            ...table.rows.slice(0, row + 1),
            Array<string>(width).fill(""),
            ...table.rows.slice(row + 1),
          ]
        : table.rows.filter((_, index) => index !== row),
    });
    if (insert) {
      const next = { row: row + 1, column: active.column };
      pendingFocus.current = next;
      setWindowIndex(Math.floor(next.row / TABLE_WINDOW));
      setSelection({ anchor: next, end: next });
    } else select({ ...active, row: Math.min(row, count - 2) }, false, true);
  }

  function applyPaste() {
    if (!paste || paste.issue) return;
    const { top, bottom, left, right } = paste.area;
    const columns = [...table.columns];
    while (columns.length <= right)
      columns.push(createTableColumn(columns.length));
    const rows = Array.from({ length: Math.max(count, bottom + 1) }, (_, row) =>
      columns.map(
        (_, column) =>
          paste.rows[row - top]?.[column - left] ??
          table.rows[row]?.[column] ??
          "",
      ),
    );
    update({ columns, rows });
    setSelection({
      anchor: { row: top, column: left },
      end: { row: bottom, column: right },
    });
    pendingFocus.current = { row: top, column: left };
    setWindowIndex(Math.floor(top / TABLE_WINDOW));
    setPaste(undefined);
    setFeedback("Colagem aplicada.");
  }

  function importCsv({ columns, rows }: CsvTable) {
    update({
      rows,
      columns: columns.map((column, i) => ({
        ...(table.columns[i] ?? createTableColumn(i)),
        ...column,
      })),
    });
    setCsvMode(undefined);
    pendingFocus.current = firstCell;
    setWindowIndex(0);
    setSelection({ anchor: firstCell, end: firstCell });
    setFeedback("CSV importado.");
  }

  function history(redo: boolean) {
    setPaste(undefined);
    setFeedback("");
    onHistory(redo);
  }

  function cancelPaste() {
    setPaste(undefined);
    select(active, false, true);
  }

  async function copy(text: string) {
    try {
      await navigator.clipboard.writeText(text);
      setCopyFallback(undefined);
      setFeedback("Copiado para a área de transferência.");
    } catch {
      setCopyFallback(text);
      setFeedback("Selecione e copie o texto abaixo.");
    }
  }

  return (
    <dialog
      ref={dialog}
      className="dialog table-dialog"
      aria-labelledby={titleId}
      onCancel={(e) => {
        e.preventDefault();
        if (csvMode) setCsvMode(undefined);
        else if (paste) cancelPaste();
        else onClose();
      }}
      onKeyDown={(e) => {
        const key = e.key.toLowerCase();
        if (csvMode || (!e.ctrlKey && !e.metaKey)) return;
        if (key !== "z" && key !== "y") return;
        e.preventDefault();
        history(key === "y" || e.shiftKey);
      }}
    >
      <header className="dialog-title">
        <h2 id={titleId}>
          {editable ? "Tabela de entrada" : "Tabela de resultado"} ·{" "}
          {table.label || "Tabela de dados"}
        </h2>
        <button
          type="button"
          className="icon"
          aria-label="Fechar tabela"
          onClick={onClose}
        >
          <X size={18} />
        </button>
      </header>
      {error && !csvMode && (
        <p className="error" aria-live="polite">
          {error}
        </p>
      )}
      {csvMode === "import" && (
        <TableCsv
          mode="import"
          unitRegistry={unitRegistry}
          onBack={() => setCsvMode(undefined)}
          onApply={importCsv}
        />
      )}
      {csvMode === "export" && data && (
        <TableCsv
          mode="export"
          onBack={() => setCsvMode(undefined)}
          data={csvSelection(data, area)}
          area={area}
          title={table.label || "tabela"}
        />
      )}
      {data && !csvMode && (
        <>
          <div className="table-actions">
            {editable && (
              <button
                type="button"
                className="outline"
                onClick={() => {
                  setPaste(undefined);
                  setCsvMode("import");
                }}
              >
                Importar CSV
              </button>
            )}
            <button
              type="button"
              className="outline"
              onClick={() => {
                setPaste(undefined);
                setCsvMode("export");
              }}
            >
              Exportar CSV
            </button>
            {editable && (
              <>
                <button
                  type="button"
                  className="outline"
                  disabled={count >= MAX_TABLE_ROWS}
                  onClick={() => changeRows(true)}
                >
                  Inserir linha após {active.row + 1}
                </button>
                <button
                  type="button"
                  className="outline"
                  disabled={count < 2}
                  onClick={() => changeRows(false)}
                >
                  Remover linha {active.row + 1}
                </button>
                <button
                  type="button"
                  className="outline"
                  disabled={width >= MAX_TABLE_COLUMNS}
                  onClick={() =>
                    updateGrid({
                      columns: [...table.columns, createTableColumn(width)],
                      rows: table.rows.map((row) => [...row, ""]),
                    })
                  }
                >
                  Adicionar coluna
                </button>
                <button
                  type="button"
                  className="outline"
                  disabled={!canUndo}
                  onClick={() => history(false)}
                >
                  Desfazer
                </button>
                <button
                  type="button"
                  className="outline"
                  disabled={!canRedo}
                  onClick={() => history(true)}
                >
                  Refazer
                </button>
              </>
            )}
            <button
              type="button"
              className="outline"
              onClick={() => {
                setSelection({
                  anchor: firstCell,
                  end: { row: count - 1, column: width - 1 },
                });
              }}
            >
              Selecionar toda a tabela
            </button>
            <button
              type="button"
              className="outline"
              onClick={() => void copy(copyTableCells(rows, area))}
            >
              Copiar seleção
            </button>
          </div>
          <p className="table-instructions">
            Use Tab, Enter ou as setas para navegar. Use Shift com as setas ou
            com um clique para selecionar um retângulo.
            {editable &&
              " Cole dados tabulados numa célula para conferir a área antes de aplicar."}
          </p>
          <div className="table-scroll table-grid-wrap">
            <table
              ref={grid}
              className="data-table table-grid"
              aria-label={
                editable
                  ? "Células da tabela de entrada"
                  : "Células da tabela de resultado"
              }
              aria-describedby={countId}
            >
              <thead>
                <tr>
                  <th scope="col">Linha</th>
                  {columns.map((column, j) => (
                    <th key={column.id} scope="col">
                      {editable ? (
                        <div className="table-column">
                          <input
                            aria-label={"Título da coluna " + (j + 1)}
                            maxLength={100}
                            value={column.title}
                            onChange={(e) =>
                              editColumn(j, "title", e.target.value)
                            }
                          />
                          <input
                            aria-label={"Unidade da coluna " + (j + 1)}
                            maxLength={100}
                            value={column.unit}
                            placeholder="Unidade"
                            onChange={(e) =>
                              editColumn(j, "unit", e.target.value)
                            }
                          />
                          <button
                            type="button"
                            className="outline"
                            title={columnReference(column.id)}
                            onClick={() =>
                              void copy(columnReference(column.id))
                            }
                            aria-label={
                              "Copiar referência da coluna " + (j + 1)
                            }
                          >
                            <ClipboardCopy size={13} /> Referência
                          </button>
                        </div>
                      ) : (
                        <>
                          {columnTitle(column.title, j)}{" "}
                          {column.unit && (
                            <small>({unitText(column.unit)})</small>
                          )}
                        </>
                      )}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody
                onCopy={(e) => {
                  e.preventDefault();
                  e.clipboardData.setData(
                    "text/plain",
                    copyTableCells(rows, area),
                  );
                  setFeedback("Seleção copiada.");
                }}
                onPaste={(e) => {
                  if (!editable) return;
                  const text = e.clipboardData.getData("text/plain");
                  if (!text) return;
                  e.preventDefault();
                  setFeedback("");
                  setPaste(
                    previewTablePaste(text, {
                      row: area.top,
                      column: area.left,
                    }),
                  );
                }}
              >
                {rows.slice(start, end).map((row, i) => (
                  <tr key={i + start}>
                    <th scope="row">{i + start + 1}</th>
                    {row.map((value, j) => {
                      const cell = { row: i + start, column: j };
                      const selected =
                        cell.row >= area.top &&
                        cell.row <= area.bottom &&
                        j >= area.left &&
                        j <= area.right;
                      const affected =
                        paste &&
                        cell.row >= paste.area.top &&
                        cell.row <= paste.area.bottom &&
                        j >= paste.area.left &&
                        j <= paste.area.right;
                      const issue = editable ? cellIssue(value) : undefined;
                      const label = cellAddress(cell);
                      return (
                        <td
                          key={columns[j].id}
                          data-selected={selected || undefined}
                          data-affected={affected || undefined}
                        >
                          <input
                            data-table-cell={cell.row + "," + cell.column}
                            aria-label={label}
                            aria-invalid={Boolean(issue)}
                            aria-description={issue}
                            title={issue ? label + ". " + issue : undefined}
                            inputMode={editable ? "decimal" : undefined}
                            maxLength={editable ? MAX_CELL_LENGTH : undefined}
                            value={value}
                            readOnly={!editable}
                            onChange={
                              editable
                                ? (e) => editCell(cell, e.target.value)
                                : undefined
                            }
                            onFocus={() => {
                              if (!pendingFocus.current) select(cell);
                            }}
                            onPointerDown={(e) => {
                              if (e.shiftKey) e.preventDefault();
                              select(cell, e.shiftKey, e.shiftKey);
                            }}
                            onKeyDown={(e) => cellKeys(e, cell)}
                          />
                        </td>
                      );
                    })}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <div className="table-pages">
            <button
              type="button"
              className="outline"
              aria-label="Linhas anteriores"
              disabled={page === 0}
              onClick={() => setWindowIndex(page - 1)}
            >
              <ChevronLeft size={17} />
            </button>
            <span id={countId}>
              Linhas {start + 1}–{end} de {count}
            </span>
            <button
              type="button"
              className="outline"
              aria-label="Próximas linhas"
              disabled={page + 1 >= pages}
              onClick={() => setWindowIndex(page + 1)}
            >
              <ChevronRight size={17} />
            </button>
          </div>
          {paste && (
            <section className="table-paste" aria-label="Prévia da colagem">
              <h3>Prévia da colagem</h3>
              <p>
                {cellAddress({ row: paste.area.top, column: paste.area.left })}{" "}
                até{" "}
                {cellAddress({
                  row: paste.area.bottom,
                  column: paste.area.right,
                }).toLowerCase()}
              </p>
              {paste.issue && (
                <p role="alert" className="error">
                  {paste.issue}
                </p>
              )}
              <pre>
                {copyTableCells(paste.rows, {
                  top: 0,
                  bottom: 2,
                  left: 0,
                  right: 5,
                })}
              </pre>
              <div className="table-actions">
                <button
                  type="button"
                  className="outline"
                  ref={paste.issue ? pasteAction : undefined}
                  onClick={cancelPaste}
                >
                  Cancelar colagem
                </button>
                <button
                  type="button"
                  className="primary"
                  ref={paste.issue ? undefined : pasteAction}
                  disabled={Boolean(paste.issue)}
                  onClick={applyPaste}
                >
                  Aplicar colagem
                </button>
              </div>
            </section>
          )}
          <p className="table-status" role="status">
            {feedback ||
              `Seleção de ${area.bottom - area.top + 1} × ${area.right - area.left + 1} células`}
          </p>
          {copyFallback !== undefined && (
            <textarea
              aria-label="Texto para copiar"
              readOnly
              value={copyFallback}
              onFocus={(e) => e.currentTarget.select()}
            />
          )}
        </>
      )}
    </dialog>
  );
}
