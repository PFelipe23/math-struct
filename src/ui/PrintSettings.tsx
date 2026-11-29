import { ReportSettings } from "./ReportSettings";
import { useState, type ReactNode } from "react";
import type { PageBreak } from "../core/model";
import {
  DEFAULT_MARGINS,
  PX_PER_MM,
  paperGeometry,
  type Margins,
  type Orientation,
  type PaperName,
  type PrintSettings as Settings,
} from "../core/paper";
function Margin({
  side,
  value,
  onChange,
}: {
  side: keyof Margins;
  value: number;
  onChange: (value: number) => void;
}) {
  const [draft, setDraft] = useState<string | null>(null);
  const labels = {
    top: "superior",
    right: "direita",
    bottom: "inferior",
    left: "esquerda",
  };
  return (
    <label>
      Margem {labels[side]} (mm)
      <input
        type="number"
        min="0"
        step="0.5"
        value={draft ?? Number((value / PX_PER_MM).toFixed(3))}
        onChange={(e) => {
          setDraft(e.target.value);
          if (Number.isFinite(e.target.valueAsNumber))
            onChange(e.target.valueAsNumber * PX_PER_MM);
        }}
        onBlur={() => setDraft(null)}
      />
    </label>
  );
}
export function PrintSettings({
  reportFileName,
  settings,
  breaks,
  line,
  onLogo,
  onNotice,
  onLine,
  onSettings,
  onBreak,
  onClose,
}: {
  settings: Settings;
  reportFileName: string;
  onLogo: (file: File | null) => void;
  onNotice: (message: string) => void;
  breaks: readonly PageBreak[];
  line: number;
  onLine: (value: number) => void;
  onSettings: (patch: Partial<Settings>, group?: string) => void;
  onBreak: (
    action: "insert" | "move" | "remove",
    id: string,
    y: number,
  ) => string | undefined;
  onClose: () => void;
}) {
  const [selected, setSelected] = useState("");
  const geometry = paperGeometry(settings, reportFileName);
  const active = breaks.find((p) => p.id === selected);
  const label = (text: string, content: ReactNode) => (
    <label>
      {text}
      {content}
    </label>
  );
  return (
    <section className="print-settings" aria-label="Configuração de impressão">
      <div className="layout-heading">
        <strong>Papel e quebras de impressão</strong>
        <button aria-label="Fechar configuração de impressão" onClick={onClose}>
          ×
        </button>
      </div>
      <div className="print-settings-grid">
        <fieldset>
          <legend>Papel</legend>
          {label(
            "Formato do papel",
            <select
              value={settings.paper}
              onChange={(e) =>
                onSettings({ paper: e.target.value as PaperName })
              }
            >
              <option value="A4">A4</option>
              <option value="A3">A3</option>
              <option value="Letter">Carta</option>
            </select>,
          )}
          {label(
            "Orientação",
            <select
              value={settings.orientation}
              onChange={(e) =>
                onSettings({ orientation: e.target.value as Orientation })
              }
            >
              <option value="portrait">Retrato</option>
              <option value="landscape">Paisagem</option>
            </select>,
          )}
          <small>
            Área útil: {geometry.bodyWidth.toFixed(2)} ×{" "}
            {geometry.bodyHeight.toFixed(2)} px lógicos. Cabeçalho e rodapé
            reservados.
          </small>
        </fieldset>
        <fieldset>
          <legend>Margens</legend>
          <div className="print-margins">
            {(["top", "right", "bottom", "left"] as const).map((side) => (
              <Margin
                key={side}
                side={side}
                value={(settings.margins ?? DEFAULT_MARGINS)[side]}
                onChange={(value) =>
                  onSettings(
                    {
                      margins: {
                        ...(settings.margins ?? DEFAULT_MARGINS),
                        [side]: value,
                      },
                    },
                    "margin-" + side,
                  )
                }
              />
            ))}
          </div>
        </fieldset>
        <fieldset>
          <legend>Quebras manuais · não deslocam regiões</legend>
          {label(
            "Quebra selecionada",
            <select
              value={active?.id ?? ""}
              onChange={(e) => {
                setSelected(e.target.value);
                const b = breaks.find((p) => p.id === e.target.value);
                if (b) onLine(b.startY);
              }}
            >
              <option value="">Nova quebra</option>
              {breaks.slice(1).map((p) => (
                <option key={p.id} value={p.id}>
                  {p.name} · Y={p.startY}
                </option>
              ))}
            </select>,
          )}
          {label(
            "Quebra em Y (px lógicos)",
            <input
              type="number"
              min="0"
              step="any"
              value={line}
              onChange={(e) => {
                if (Number.isFinite(e.target.valueAsNumber))
                  onLine(e.target.valueAsNumber);
              }}
            />,
          )}
          <div className="layout-buttons">
            <button
              onClick={() => {
                const id = onBreak("insert", "", line);
                if (id) setSelected(id);
              }}
            >
              Inserir quebra
            </button>
            <button
              disabled={!active}
              onClick={() => active && onBreak("move", active.id, line)}
            >
              Mover quebra
            </button>
            <button
              disabled={!active}
              onClick={() => {
                if (active) onBreak("remove", active.id, line);
                setSelected("");
              }}
            >
              Remover quebra
            </button>
          </div>
          <small>
            A primeira quebra fica em Y=0. Nos Limites, arraste uma linha de
            quebra para reposicioná-la.
          </small>
        </fieldset>
      </div>
      <ReportSettings
        settings={settings}
        onSettings={onSettings}
        onLogo={onLogo}
        onNotice={onNotice}
      />
    </section>
  );
}
