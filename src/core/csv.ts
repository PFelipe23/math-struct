import {
  cellAddress,
  cellIssue,
  MAX_TABLE_COLUMNS,
  MAX_TABLE_ROWS,
  type CellRectangle,
  type TableColumn,
  type TableData,
} from "./table";

export type CsvDelimiter = ";" | "," | "\t";
export type CsvDecimal = "," | ".";
export interface CsvDialect {
  delimiter: CsvDelimiter;
  decimal: CsvDecimal;
}
export const DEFAULT_CSV_DIALECT = { delimiter: ";", decimal: "," } as const;
const unitsPrefix = "#unidades:";

type CsvColumn = Pick<TableColumn, "title" | "unit">;
export interface CsvTable {
  columns: CsvColumn[];
  rows: string[][];
}
export interface CsvIssue {
  message: string;
  row?: number;
  column?: number;
}
export interface CsvPreview extends CsvTable {
  issue?: CsvIssue;
}

function parseRecords(text: string, delimiter: CsvDelimiter) {
  const source = text.replace(/^\uFEFF/, "");
  const records: string[][] = [];
  let record: string[] = [];
  let field = "";
  let state: "plain" | "quoted" | "closed" = "plain";
  function fail(detail: string): never {
    throw new Error(
      `Registro ${records.length + 1}, coluna ${record.length + 1}. ${detail}`,
    );
  }
  function pushField() {
    if (record.length === MAX_TABLE_COLUMNS)
      fail(`A tabela admite até ${MAX_TABLE_COLUMNS} colunas.`);
    record.push(field);
    field = "";
    state = "plain";
  }
  function pushRecord() {
    pushField();
    if (records.length === MAX_TABLE_ROWS + 2)
      fail(`A tabela admite até ${MAX_TABLE_ROWS} linhas de dados.`);
    records.push(record);
    record = [];
  }
  for (let i = 0; i < source.length; i++) {
    const char = source[i];
    if (state === "quoted") {
      if (char !== '"') field += char;
      else if (source[i + 1] === '"') {
        field += '"';
        i++;
      } else state = "closed";
    } else if (char === delimiter) {
      pushField();
    } else if (char === "\n" || char === "\r") {
      pushRecord();
      if (char === "\r" && source[i + 1] === "\n") i++;
    } else if (state === "closed") {
      fail("Use um delimitador ou uma quebra de linha após fechar as aspas.");
    } else if (char === '"') {
      if (field)
        fail("Use aspas no início do campo ou duplique as aspas internas.");
      state = "quoted";
    } else field += char;
  }
  if (state === "quoted") fail("Campo entre aspas sem fechamento.");
  if (state === "closed" || field || record.length) pushRecord();
  return records;
}

export function previewCsv(
  text: string,
  dialect: CsvDialect,
  header: boolean,
): CsvPreview {
  let records: string[][];
  try {
    records = parseRecords(text, dialect.delimiter);
  } catch (error) {
    return {
      columns: [],
      rows: [],
      issue: { message: (error as Error).message },
    };
  }
  const titles = header ? records.shift() : undefined;
  const units = records[0]?.[0].startsWith(unitsPrefix)
    ? records.shift()
    : undefined;
  if (units) units[0] = units[0].slice(unitsPrefix.length);
  const width = titles?.length ?? units?.length ?? records[0]?.length ?? 0;
  const columns = Array.from({ length: width }, (_, column) => ({
    title: titles?.[column] ?? "Coluna " + (column + 1),
    unit: units?.[column] ?? "",
  }));
  const rows = records.map((row) => row.map((field) => field.trim()));
  const preview = { columns, rows };
  if (!rows.length)
    return {
      ...preview,
      issue: { message: "Informe pelo menos uma linha de dados." },
    };
  if (rows.length > MAX_TABLE_ROWS)
    return {
      ...preview,
      issue: {
        message: `A tabela admite até ${MAX_TABLE_ROWS} linhas de dados.`,
      },
    };
  if (units && units.length !== width)
    return {
      ...preview,
      issue: {
        message: "O registro de unidades deve ter uma unidade por coluna.",
      },
    };
  for (let column = 0; column < width; column++) {
    if (columns[column].title.length > 100 || columns[column].unit.length > 100)
      return {
        ...preview,
        issue: {
          column,
          message: `Coluna ${column + 1}. Título e unidade aceitam até 100 caracteres.`,
        },
      };
  }
  const otherDecimal = dialect.decimal === "," ? "." : ",";
  for (const [row, cells] of rows.entries()) {
    if (cells.length !== width) {
      const column = Math.min(width, cells.length);
      return {
        ...preview,
        issue: {
          row,
          column,
          message:
            cellAddress({ row, column }) +
            `. Esperadas ${width} células de dados nesta linha.`,
        },
      };
    }
    for (const [column, cell] of cells.entries()) {
      const problem =
        cellIssue(cell) ??
        (cell.includes(otherDecimal)
          ? `Use “${dialect.decimal}” como separador decimal.`
          : undefined);
      if (problem)
        return {
          ...preview,
          issue: {
            row,
            column,
            message: cellAddress({ row, column }) + ". " + problem,
          },
        };
    }
  }
  return preview;
}

export function csvSelection(data: TableData, area: CellRectangle): CsvTable {
  return {
    columns: data.columns.slice(area.left, area.right + 1),
    rows: data.rows
      .slice(area.top, area.bottom + 1)
      .map((row) => row.slice(area.left, area.right + 1)),
  };
}

export function writeCsv({ columns, rows }: CsvTable, dialect: CsvDialect) {
  function quote(value: string) {
    return value.includes(dialect.delimiter) || /["\r\n\uFEFF]/.test(value)
      ? '"' + value.replaceAll('"', '""') + '"'
      : value;
  }
  const records = [columns.map((column) => column.title)];
  if (columns.some((column) => column.unit)) {
    records.push(
      columns.map(
        (column, index) => (index === 0 ? unitsPrefix : "") + column.unit,
      ),
    );
  }
  for (const row of rows) {
    records.push(
      row.map((cell) => {
        const value = cell.trim();
        return cellIssue(value)
          ? value
          : value.replace(/^−/, "-").replace(/[.,]/, dialect.decimal);
      }),
    );
  }
  return (
    records.map((row) => row.map(quote).join(dialect.delimiter)).join("\r\n") +
    "\r\n"
  );
}
