export const MAX_TABLE_ROWS = 1000;
export const MAX_TABLE_COLUMNS = 20;
export const MAX_CELL_LENGTH = 64;
export const TABLE_WINDOW = 8;
export const TABLE_FUNCTION = "dados";
export const tableColumnIdentifier = /^col[A-Za-z0-9]{1,40}$/;

export interface TableColumn {
  id: string;
  title: string;
  unit: string;
}

export interface TableData {
  columns: readonly TableColumn[];
  rows: readonly (readonly string[])[];
}

export interface Cell {
  row: number;
  column: number;
}

export function columnReference(id: string) {
  return `${TABLE_FUNCTION}(${id})`;
}

export function remapColumnReferences(
  source: string,
  ids: ReadonlyMap<string, string>,
) {
  return source.replace(
    /(?<![\p{L}\p{N}\p{M}_@$])dados\s*\(\s*(col[A-Za-z0-9]{1,40})\s*\)/gu,
    (reference, id: string) =>
      ids.has(id) ? columnReference(ids.get(id)!) : reference,
  );
}

export function tableNumber(text: string) {
  const value = text.trim().replace(/^−/, "-");
  const match = /^[+-]?(\d+(?:[.,]\d*)?|[.,]\d+)(?:e[+-]?\d+)?$/i.exec(value);
  if (!match) return undefined;
  const number = Number(value.replace(",", "."));
  if (!Number.isFinite(number) || (number === 0 && /[1-9]/.test(match[1])))
    return undefined;
  return number;
}

export function cellIssue(text: string) {
  if (!text.trim()) return "Célula vazia.";
  if (text.length > MAX_CELL_LENGTH || tableNumber(text) === undefined)
    return "Informe um número finito dentro da faixa numérica.";
}

export function cellAddress({ row, column }: Cell) {
  return `Linha ${row + 1}, coluna ${column + 1}`;
}

export function rectangle(anchor: Cell, end: Cell) {
  return {
    top: Math.min(anchor.row, end.row),
    bottom: Math.max(anchor.row, end.row),
    left: Math.min(anchor.column, end.column),
    right: Math.max(anchor.column, end.column),
  };
}

export type CellRectangle = ReturnType<typeof rectangle>;

export function copyTableCells(
  rows: TableData["rows"],
  { top, bottom, left, right }: CellRectangle,
) {
  return rows
    .slice(top, bottom + 1)
    .map((row) => row.slice(left, right + 1).join("\t"))
    .join("\n");
}

export function previewTablePaste(text: string, origin: Cell) {
  // One final line break is a common clipboard terminator. Interior blank rows
  // remain visible and invalid, as do trailing tab-delimited empty cells.
  const limit = `A colagem excede o limite de ${MAX_TABLE_ROWS} linhas ou ${MAX_TABLE_COLUMNS} colunas.`;
  if (text.length > MAX_TABLE_ROWS * MAX_TABLE_COLUMNS * (MAX_CELL_LENGTH + 2))
    return { rows: [], area: rectangle(origin, origin), issue: limit };
  const rows = text
    .replace(/^\uFEFF/, "")
    .replace(/\r\n?/g, "\n")
    .replace(/\n$/, "")
    .split("\n", MAX_TABLE_ROWS + 1)
    .map((row) => row.split("\t", MAX_TABLE_COLUMNS + 1));
  const width = rows[0].length;
  const area = rectangle(origin, {
    row: origin.row + rows.length - 1,
    column: origin.column + Math.max(...rows.map((row) => row.length)) - 1,
  });
  let issue: string | undefined;
  if (area.bottom >= MAX_TABLE_ROWS || area.right >= MAX_TABLE_COLUMNS) {
    issue = limit;
  } else {
    for (let row = 0; row < rows.length && !issue; row++) {
      if (rows[row].length !== width) {
        issue =
          cellAddress({
            row: origin.row + row,
            column: origin.column + Math.min(width, rows[row].length),
          }) + ". Todas as linhas da colagem devem ter a mesma largura.";
        break;
      }
      for (let column = 0; column < width; column++) {
        const problem = cellIssue(rows[row][column]);
        if (problem) {
          issue =
            cellAddress({
              row: origin.row + row,
              column: origin.column + column,
            }) +
            ". " +
            problem;
          break;
        }
      }
    }
  }
  return { rows, area, issue };
}
