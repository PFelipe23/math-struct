import type { PrintSettings, ReportIdentity } from "../core/paper";
import { readPrintSettings } from "../core/file";

const presetKey = "openstruct.mathstruct.office-print.v1";
export function officePrintSettings(): PrintSettings | null {
  const raw = localStorage.getItem(presetKey);
  return raw ? readPrintSettings(JSON.parse(raw)) : null;
}

export function ReportSettings({
  settings,
  onSettings,
  onLogo,
  onNotice,
}: {
  settings: PrintSettings;
  onSettings: (patch: Partial<PrintSettings>, group?: string) => void;
  onLogo: (file: File | null) => void;
  onNotice: (message: string) => void;
}) {
  const report = settings.report ?? {};
  function change(patch: Partial<ReportIdentity>, group?: string) {
    onSettings({ report: { ...report, ...patch } }, group);
  }
  function preset(action: "save" | "apply" | "remove") {
    try {
      if (action === "save") {
        localStorage.setItem(
          presetKey,
          JSON.stringify(readPrintSettings(settings)),
        );
        onNotice("Padrão salvo para novos documentos neste dispositivo.");
      } else if (action === "remove") {
        localStorage.removeItem(presetKey);
        onNotice("Padrão local removido.");
      } else {
        const stored = officePrintSettings();
        if (!stored) {
          onNotice("Nenhum padrão local salvo.");
          return;
        }
        onSettings({ margins: undefined, report: undefined, ...stored });
        onNotice("Padrão aplicado a esta memória.");
      }
    } catch {
      onNotice("Não foi possível acessar o padrão local de impressão.");
    }
  }
  const field = (
    key: "project" | "author" | "revision" | "footer" | "firstHeading",
    label: string,
  ) => (
    <label>
      {label}
      <input
        value={report[key] ?? ""}
        maxLength={180}
        onChange={(e) => change({ [key]: e.target.value }, "report-" + key)}
      />
    </label>
  );
  return (
    <details className="report-settings">
      <summary>Identificação do relatório e padrão do escritório</summary>
      <div className="report-fields">
        {field("project", "Obra")}
        {field("author", "Autor")}
        {field("revision", "Revisão")}
        {field("footer", "Texto do rodapé")}
        <label>
          <input
            type="checkbox"
            checked={report.numbering ?? true}
            onChange={(e) => change({ numbering: e.target.checked })}
          />{" "}
          Numerar páginas (atual/total)
        </label>
        <label>
          <input
            type="checkbox"
            checked={report.fileName ?? false}
            onChange={(e) => change({ fileName: e.target.checked })}
          />{" "}
          Incluir nome do arquivo
        </label>
        <label>
          <input
            type="checkbox"
            checked={report.firstDifferent ?? false}
            onChange={(e) => change({ firstDifferent: e.target.checked })}
          />{" "}
          Primeira página diferente
        </label>
        {report.firstDifferent &&
          field("firstHeading", "Texto adicional da primeira página")}
        <label>
          Identificação gráfica{" "}
          {report.firstDifferent
            ? "(somente na primeira página)"
            : "(todas as páginas)"}
          <input
            type="file"
            accept="image/png,image/jpeg,image/webp"
            onChange={(e) => {
              const f = e.target.files?.[0];
              e.target.value = "";
              if (f) onLogo(f);
            }}
          />
        </label>
        {report.logo && (
          <button onClick={() => onLogo(null)}>
            Remover identificação gráfica
          </button>
        )}
      </div>
      <div className="layout-buttons">
        <button onClick={() => preset("save")}>
          Salvar padrão do escritório
        </button>
        <button onClick={() => preset("apply")}>
          Aplicar padrão nesta memória
        </button>
        <button onClick={() => preset("remove")}>Remover padrão local</button>
      </div>
    </details>
  );
}
