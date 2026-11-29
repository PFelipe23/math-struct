import { useMemo, useState } from "react";
import {
  DEFAULT_CSV_DIALECT,
  previewCsv,
  writeCsv,
  type CsvDialect,
  type CsvIssue,
  type CsvTable,
} from "../core/csv";
import { tableColumnValues } from "../core/engine";
import { isTauri, openNativeCsv, readCsvFile, saveCsv } from "../core/files";
import { cellAddress, type CellRectangle } from "../core/table";
import type { UnitRegistry } from "../core/units";

type Props = { onBack: () => void } & (
  | {
      mode: "import";
      unitRegistry: UnitRegistry;
      onApply: (data: CsvTable) => void;
    }
  | { mode: "export"; data: CsvTable; area: CellRectangle; title: string }
);

function errorMessage(cause: unknown) {
  return cause instanceof Error ? cause.message : String(cause);
}

function unitIssue(
  data: CsvTable,
  registry: UnitRegistry,
): CsvIssue | undefined {
  for (const [column, { unit }] of data.columns.entries()) {
    const { issue } = tableColumnValues(
      unit,
      data.rows.map((row) => row[column]),
      registry,
    );
    if (issue) {
      const { row, message } = issue;
      const address =
        row === undefined
          ? `Coluna ${column + 1}`
          : cellAddress({ row, column });
      return { row, column, message: address + ". " + message };
    }
  }
}

function CsvSample({ data, issue }: { data: CsvTable; issue?: CsvIssue }) {
  const visible = data.rows.slice(0, 4).map((_, i) => i);
  if (issue?.row !== undefined && issue.row >= visible.length)
    visible.push(issue.row);
  return (
    <div className="table-scroll">
      <table
        className="data-table csv-sample"
        aria-label="Prévia das células CSV"
      >
        <thead>
          <tr>
            <th scope="col">Linha</th>
            {data.columns.map(({ title, unit }, index) => (
              <th key={index} scope="col">
                {title || "Coluna " + (index + 1)}
                {unit && <small>{" (" + unit + ")"}</small>}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {visible.map((row) => (
            <tr key={row}>
              <th scope="row">{row + 1}</th>
              {data.columns.map((_, column) => {
                const invalid = row === issue?.row && column === issue.column;
                return (
                  <td
                    key={column}
                    data-invalid={invalid || undefined}
                    title={invalid ? issue.message : undefined}
                  >
                    {data.rows[row]?.[column] || "—"}
                  </td>
                );
              })}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

export function TableCsv(props: Props) {
  const [dialect, setDialect] = useState<CsvDialect>(DEFAULT_CSV_DIALECT);
  const [header, setHeader] = useState(true);
  const [source, setSource] = useState<{ name: string; text: string }>();
  const [units, setUnits] = useState<Record<number, string>>({});
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [saved, setSaved] = useState(false);
  const preview = useMemo(
    () => (source ? previewCsv(source.text, dialect, header) : undefined),
    [source, dialect, header],
  );
  const imported = useMemo(
    () =>
      preview && {
        rows: preview.rows,
        columns: preview.columns.map((column, index) => ({
          ...column,
          unit: units[index] ?? column.unit,
        })),
      },
    [preview, units],
  );
  const registry = props.mode === "import" ? props.unitRegistry : undefined;
  const issue = useMemo(
    () =>
      preview?.issue ?? (imported && registry && unitIssue(imported, registry)),
    [preview, imported, registry],
  );
  const exporting = props.mode === "export";
  const data = exporting ? props.data : imported;

  async function load(
    read: () => Promise<{ name: string; text: string } | null>,
  ) {
    setBusy(true);
    setError("");
    try {
      const file = await read();
      if (file) {
        setSource(file);
        setUnits({});
      }
    } catch (cause) {
      setSource(undefined);
      setError(errorMessage(cause));
    } finally {
      setBusy(false);
    }
  }

  async function download() {
    if (props.mode !== "export") return;
    setBusy(true);
    setError("");
    setSaved(false);
    try {
      setSaved(await saveCsv(writeCsv(props.data, dialect), props.title));
    } catch (cause) {
      setError(errorMessage(cause));
    } finally {
      setBusy(false);
    }
  }

  return (
    <section
      className="table-csv"
      aria-label={exporting ? "Exportar seleção CSV" : "Importar dados CSV"}
    >
      <h3>{exporting ? "Exportar seleção CSV" : "Importar dados CSV"}</h3>
      {!exporting &&
        (isTauri() ? (
          <button
            type="button"
            className="outline"
            disabled={busy}
            onClick={() => void load(openNativeCsv)}
          >
            Escolher arquivo CSV
          </button>
        ) : (
          <label className="field">
            Arquivo CSV
            <input
              type="file"
              accept=".csv,text/csv"
              disabled={busy}
              onChange={(event) => {
                const file = event.target.files?.[0];
                event.target.value = "";
                if (file) void load(() => readCsvFile(file));
              }}
            />
          </label>
        ))}
      {source && <p>Arquivo selecionado · {source.name}</p>}
      <div className="table-csv-options">
        <label className="field">
          Delimitador
          <select
            value={dialect.delimiter}
            onChange={(event) => {
              setDialect({
                ...dialect,
                delimiter: event.target.value as CsvDialect["delimiter"],
              });
              setUnits({});
              setSaved(false);
            }}
          >
            <option value=";">Ponto e vírgula (;)</option>
            <option value=",">Vírgula (,)</option>
            <option value={"\t"}>Tabulação</option>
          </select>
        </label>
        <label className="field">
          Separador decimal
          <select
            value={dialect.decimal}
            onChange={(event) => {
              setDialect({
                ...dialect,
                decimal: event.target.value as CsvDialect["decimal"],
              });
              setSaved(false);
            }}
          >
            <option value=",">Vírgula (,)</option>
            <option value=".">Ponto (.)</option>
          </select>
        </label>
        {!exporting && (
          <label className="switch">
            <input
              type="checkbox"
              checked={header}
              onChange={(event) => {
                setHeader(event.target.checked);
                setUnits({});
              }}
            />
            Primeira linha como cabeçalho
          </label>
        )}
      </div>
      {props.mode === "export" && (
        <p aria-live="polite">
          Linhas {props.area.top + 1} a {props.area.bottom + 1} · colunas{" "}
          {props.area.left + 1} a {props.area.right + 1}
        </p>
      )}
      {data && data.columns.length > 0 && (
        <>
          <p>
            {data.rows.length} linhas de dados · {data.columns.length} colunas
          </p>
          {!exporting && (
            <div className="table-csv-options">
              {data.columns.map((column, index) => (
                <label key={index} className="field">
                  Unidade da coluna {index + 1}
                  <input
                    value={column.unit}
                    maxLength={100}
                    aria-invalid={
                      issue?.row === undefined && issue?.column === index
                    }
                    onChange={(event) =>
                      setUnits({ ...units, [index]: event.target.value })
                    }
                  />
                </label>
              ))}
            </div>
          )}
          <CsvSample data={data} issue={issue} />
          {!exporting && (
            <p>
              A importação substitui os dados e os cabeçalhos da tabela de
              entrada.
            </p>
          )}
        </>
      )}
      {(error || issue) && (
        <p className="error" role="alert">
          {error || issue?.message}
        </p>
      )}
      {saved && <p role="status">CSV gravado.</p>}
      <div className="table-actions">
        <button type="button" className="outline" onClick={props.onBack}>
          Voltar à tabela
        </button>
        {props.mode === "export" ? (
          <button
            type="button"
            className="primary"
            disabled={busy}
            onClick={() => void download()}
          >
            Gravar CSV
          </button>
        ) : (
          <button
            type="button"
            className="primary"
            disabled={!imported || Boolean(issue) || busy}
            onClick={() => {
              if (imported && !issue) props.onApply(imported);
            }}
          >
            Aplicar importação
          </button>
        )}
      </div>
    </section>
  );
}
