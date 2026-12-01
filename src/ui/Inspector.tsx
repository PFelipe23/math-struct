import { CalculationDiagnostics } from "./CalculationDiagnostics";
import { SymbolMeanings } from "./SymbolTools";
import { useId, useState } from "react";
import { resolveUnits } from "../core/units";
import { unitSpelling, unitsByName } from "../core/syntax";
import { manualLineBreak } from "./InlineEditor";
import {
  ArrowUpRight,
  ExternalLink,
  Eye,
  FileText,
  ImagePlus,
  Link2,
  Plus,
  SlidersHorizontal,
  Trash2,
  X,
} from "lucide-react";
import { ordered, type Block, type IndexBase, type Sheet, type Worksheet } from "../core/model";
import type { Result } from "../core/engine";
import { PLOT_EVALUATION_LIMIT } from "../core/plotSampling";
import { RootReportView } from "./RootReport";
import { LinearSystemReportView } from "./LinearSystemReport";
import { NavigationInspector, type LinkStatusFor } from "./NavigationLinks";
import { baseMath, mathStyles, resolveMathAppearance, type RegionDecoration } from "../core/textFormat";
import {
  expressionOperand,
  isVerificationOperator,
  verificationOperators,
  verificationSides,
  verificationSymbols,
} from "../core/verification";

export const kindName = {
  equation: "Equação",
  text: "Texto",
  plot: "Gráfico XY",
  image: "Imagem",
  summary: "Resultado vinculado",
  table: "Tabela de dados",
  verification: "Verificação",
};
function Field({
  id,
  label,
  value,
  onChange,
  mono = false,
  max = 1200,
  list,
}: {
  id?: string;
  label: string;
  value: string;
  onChange: (v: string) => void;
  mono?: boolean;
  max?: number;
  list?: string;
}) {
  return (
    <label className="field">
      {label}
      <input
        id={id}
        list={list}
        className={mono ? "mono" : ""}
        value={value}
        maxLength={max}
        onChange={(e) => onChange(e.target.value)}
      />
    </label>
  );
}
function RegionWidth({
  width,
  onChange,
}: {
  width: number;
  onChange: (w: number) => void;
}) {
  const [draft, setDraft] = useState<string | null>(null);
  return (
    <label className="field" data-keep-editor>
      Largura (px)
      <input
        type="number"
        min={90}
        max={Number.MAX_SAFE_INTEGER}
        step="any"
        value={draft ?? width}
        onChange={(e) => {
          setDraft(e.target.value);
          const w = e.target.valueAsNumber;
          if (w >= 90 && w <= Number.MAX_SAFE_INTEGER) onChange(w);
        }}
        onBlur={() => setDraft(null)}
        onKeyDown={(e) => {
          if (e.key === "Enter") e.currentTarget.blur();
        }}
      />
    </label>
  );
}
interface Props {
  doc: Worksheet;
  page: Sheet;
  paged: boolean;
  block?: Block;
  pendingEquation?: boolean;
  results: Map<string, Result>;
  update: (patch: Partial<Block>, key?: string) => void;
  onOrder: (dir: number) => void;
  onRemovePage: () => void;
  onDoc: (title: string) => void;
  onUnits: () => void;
  onIndexBase: (base: IndexBase) => void;
  onPage: (name: string) => void;
  onEdit: () => void;
  onImage: () => void;
  onDelete: () => void;
  onJump: (id: string) => void;
  onDiagnosticJump: (id: string) => void;
  onDiagnosticHelp: (id: string, message: string) => void;
  onClose: () => void;
  onSummary: (id: string) => void;
  navigationStatus: LinkStatusFor;
  onAnchor: (regionId: string, name: string) => void;
  onLinkEdit: (regionId: string, id?: string) => void;
  onLinkRemove: (regionId: string, id: string) => void;
}
export function Inspector({
  doc,
  page,
  paged,
  block: b,
  pendingEquation,
  results,
  update,
  onOrder,
  onRemovePage,
  onDoc,
  onIndexBase,
  onUnits,
  onPage,
  onEdit,
  onImage,
  onDelete,
  onJump,
  onDiagnosticJump,
  onDiagnosticHelp,
  onClose,
  onSummary,
  navigationStatus,
  onAnchor,
  onLinkEdit,
  onLinkRemove,
}: Props) {
  const outputUnits = useId();
  const mathLook = b?.kind === "equation" ? { ...baseMath, ...resolveMathAppearance(b, doc.styles) } : baseMath;
  const registry = resolveUnits(doc.customUnits);
  const [investigation, setInvestigation] = useState("");
  const r = b && !pendingEquation ? results.get(b.id) : undefined;
  const input = (prop: string, value: string) =>
    update({ [prop]: value }, prop);
  const allEquations = ordered(doc.blocks.filter((x) => x.kind === "equation"));
  const orderedWithVerification = b?.kind === "verification"
    ? ordered([...allEquations, b])
    : [];
  const verificationOrigins = orderedWithVerification
    .slice(0, orderedWithVerification.findIndex((region) => region.id === b?.id))
    .filter((region) => region.kind === "equation");
  const nextDefinition = r?.unresolved?.definitionId;
  return (
    <aside className="inspector">
      <div className="panel-head">
        <h2 id="worksheet-inspector-title" tabIndex={-1}>
          <SlidersHorizontal size={15} /> Inspetor
        </h2>
        <button className="icon" aria-label="Fechar inspetor" onClick={onClose}>
          <X size={15} />
        </button>
      </div>
      {!b ? (
        <div className="inspector-content">
          <div className="panel-kicker">
            <FileText size={15} /> Documento
          </div>
          <button type="button" className="outline wide" onClick={onUnits}>Unidades do documento</button>
          <Field
            label="Nome do arquivo"
            value={doc.title}
            onChange={onDoc}
            max={140}
          />
          <label className="field">
            Base dos índices
            <select
              value={doc.indexBase}
              onChange={(e) => onIndexBase(e.target.value === "0" ? 0 : 1)}
            >
              <option value={1}>1 · Primeiro elemento em v[1]</option>
              <option value={0}>0 · Primeiro elemento em v[0]</option>
            </select>
          </label>
          {paged && (
            <>
              <Field
                label="Título da página"
                value={page.name}
                onChange={onPage}
                max={140}
              />
              <div className="page-actions">
                <button
                  className="outline"
                  disabled={doc.print.breaks[0].id === page.id}
                  onClick={() => onOrder(-1)}
                >
                  Subir página
                </button>
                <button
                  className="outline"
                  disabled={doc.print.breaks.at(-1)?.id === page.id}
                  onClick={() => onOrder(1)}
                >
                  Descer página
                </button>
              </div>
              <button
                className="delete"
                disabled={doc.print.breaks.length < 2}
                onClick={onRemovePage}
              >
                <Trash2 size={14} />
                Excluir página
              </button>
            </>
          )}
          <p className="hint">
            Selecione uma região da folha para editar suas propriedades.
          </p>
        </div>
      ) : (
        <div className="inspector-content" key={b.id}>
          <div className="panel-kicker">{kindName[b.kind]}</div>
          {!pendingEquation && (
            <CalculationDiagnostics
              blocks={doc.blocks}
              results={results}
              selected={b.id}
              investigation={investigation}
              onInvestigate={setInvestigation}
              onJump={onDiagnosticJump}
              onHelp={onDiagnosticHelp}
            />
          )}
          <label className="switch">
            <input
              type="checkbox"
              checked={b.scratch ?? false}
              onChange={(e) =>
                update({ scratch: e.target.checked || undefined })
              }
            />
            Rascunho (omitir do relatório)
          </label>
          {b.kind !== "text" && (
            <Field
              label="Descrição"
              value={b.label}
              onChange={(v) => input("label", v)}
              max={180}
            />
          )}
          {b.kind === "equation" && (
            <>
              <Field
                label={
                  b.sourceFormat === "latex" ? "Rascunho LaTeX" : "Expressão"
                }
                value={b.source}
                mono
                onChange={(v) => input("source", v)}
              />
              <button className="outline wide" onClick={onEdit}>
                <span className="fx">ƒx</span> Editor matemático{" "}
                <ExternalLink size={13} />
              </button>
              <div className="two-fields">
                <Field
                  id="equation-output-unit"
                  label="Unidade de saída"
                  list={outputUnits}
                  value={b.unit}
                  mono
                  onChange={(v) => input("unit", v)}
                  max={100}
                />
                <datalist id={outputUnits}>
                  {[...registry.units.values()].map(({ definition, symbol }) => <option key={symbol} value={symbol}>{definition.factor} {definition.reference}</option>)}
                  {[...unitsByName.keys()].map(name => <option key={name} value={unitSpelling(name)} />)}
                </datalist>
                <label className="field">
                  Algarismos
                  <select
                    value={b.precision}
                    onChange={(e) =>
                      update({ precision: Number(e.target.value) })
                    }
                  >
                    {Array.from({ length: 12 }, (_, i) => (
                      <option key={i} value={i + 1}>
                        {i + 1}
                      </option>
                    ))}
                  </select>
                </label>
              </div>
              <details className="geometry">
                <summary>Temperaturas e variações</summary>
                <p>
                  Escreva temperaturas em °C, °F ou K. Para variações, use Δ°C,
                  Δ°F ou ΔK.
                </p>
                <p>
                  Subtraia duas temperaturas para obter uma variação. Some ou
                  subtraia uma variação para ajustar uma temperatura. Por
                  exemplo, 20 °C + 18 Δ°F resulta em 30 °C.
                </p>
              </details>
              <label className="field">
                Multiplicação na folha
                <select
                  value={b.product ?? "dot"}
                  onChange={(e) =>
                    update({ product: e.target.value as "dot" | "juxtaposed" })
                  }
                >
                  <option value="dot">Com ponto ·</option>
                  <option value="juxtaposed">Sem sinal</option>
                </select>
              </label>
              <details className="math-appearance">
                <summary>Apresentação matemática</summary>
                <label className="field">
                  Estilo de matemática
                  <select value={b.mathStyle ?? ""} onChange={(e) => update({ mathStyle: e.target.value || undefined })}>
                    <option value="">Padrão da memória</option>
                    {mathStyles(doc.styles).map((style) => <option key={style.id} value={style.id}>{style.name}</option>)}
                  </select>
                </label>
                <p className="hint">Os ajustes abaixo sobrescrevem o estilo nesta fórmula.</p>
                <label className="field">
                  Fonte matemática
                  <select
                    aria-label="Fonte matemática"
                    value={mathLook.font}
                    onChange={(e) =>
                      update({
                        appearance: {
                          ...b.appearance,
                          font: e.target.value as "serif" | "sans-serif",
                        },
                      })
                    }
                  >
                    <option value="serif">Serifada</option>
                    <option value="sans-serif">Sem serifa</option>
                  </select>
                </label>
                <label className="field">
                  Tamanho da fórmula (px)
                  <input
                    type="number"
                    min="10"
                    max="48"
                    value={mathLook.size}
                    onChange={(e) => {
                      const size = e.target.valueAsNumber;
                      if (Number.isFinite(size) && size >= 10 && size <= 48)
                        update(
                          { appearance: { ...b.appearance, size } },
                          "math-size",
                        );
                    }}
                  />
                </label>
                <label className="field">
                  Cor da fórmula
                  <input
                    type="color"
                    value={mathLook.color}
                    onChange={(e) =>
                      update(
                        {
                          appearance: {
                            ...b.appearance,
                            color: e.target.value,
                          },
                        },
                        "math-color",
                      )
                    }
                  />
                </label>
                <label className="switch">
                  <input
                    type="checkbox"
                    checked={mathLook.bold}
                    onChange={(e) =>
                      update({
                        appearance: { ...b.appearance, bold: e.target.checked },
                      })
                    }
                  />
                  <span>Negrito na fórmula</span>
                </label>
                {b.appearance && <button type="button" className="outline" onClick={() => update({ appearance: undefined })}>Herdar aparência do estilo</button>}
              </details>
              <label className="switch">
                <input
                  type="checkbox"
                  checked={b.substitution}
                  onChange={(e) => update({ substitution: e.target.checked })}
                />
                <span>Mostrar substituição</span>
              </label>
              {pendingEquation && (
                <p className="hint">
                  Confirme a edição para recalcular o resultado.
                </p>
              )}
              {r?.scope === "global" && <p className="hint">Definição global</p>}
              {r?.roots?.map((report, i) => <RootReportView key={i} report={report} />)}
              {r?.systems?.map((report, i) => <LinearSystemReportView key={i} report={report} />)}
              {r?.error ? (
                <p className="error">{r.error}</p>
              ) : (
                r?.display && (
                  <div className="result-card">
                    <span>
                      <Eye size={13} /> Resultado
                    </span>
                    <strong>{r.display}</strong>
                    {r.matrixSize && <small>Matriz {r.matrixSize.height} × {r.matrixSize.width}</small>}
                    {r.temperatureKind && (
                      <small>
                        {r.temperatureKind === "absolute"
                          ? "Temperatura absoluta"
                          : "Variação de temperatura"}
                      </small>
                    )}
                    <button
                      className="text-button"
                      onClick={() => onSummary(b.id)}
                    >
                      <Link2 size={13} /> Vincular na folha
                    </button>
                  </div>
                )
              )}
            </>
          )}
          {b.kind === "text" && (
            <>
              <label className="field">
                Estilo
                <select
                  value={b.style}
                  onChange={(e) =>
                    update({ style: e.target.value as "body" | "heading" })
                  }
                >
                  <option value="body">Parágrafo</option>
                  <option value="heading">Título de seção</option>
                </select>
              </label>
              <label className="field">
                Conteúdo
                <textarea
                  rows={5}
                  value={b.text}
                  maxLength={4000}
                  onKeyDown={(e) => manualLineBreak(e, (v) => input("text", v))}
                  onChange={(e) => input("text", e.target.value)}
                />
              </label>
            </>
          )}
          {b.kind === "plot" && (
            <>
              <Field
                label="Função do gráfico"
                value={b.expression}
                onChange={(v) => input("expression", v)}
                mono
              />
              <Field
                label="Variável horizontal"
                value={b.variable}
                onChange={(v) => input("variable", v)}
                mono
                max={64}
              />
              <div className="two-fields">
                <Field
                  label="Início"
                  value={b.start}
                  onChange={(v) => input("start", v)}
                  mono
                />
                <Field
                  label="Fim"
                  value={b.end}
                  onChange={(v) => input("end", v)}
                  mono
                />
              </div>
              <div className="two-fields">
                <Field
                  label="Unidade X"
                  value={b.xUnit}
                  onChange={(v) => input("xUnit", v)}
                  max={100}
                />
                <Field
                  label="Unidade Y"
                  value={b.yUnit}
                  onChange={(v) => input("yUnit", v)}
                  max={100}
                />
              </div>
              {r?.plot && (
                <>
                  <p className="hint">{r.plot.evaluations} avaliações de até {PLOT_EVALUATION_LIMIT} por série.</p>
                  {r.plot.limited && <p className="hint">Limite de amostragem atingido. O gráfico mostra os trechos verificados.</p>}
                </>
              )}
              {r?.error && <p className="error">{r.error}</p>}
            </>
          )}
          {b.kind === "image" && (
            <>
              <button className="outline wide" onClick={onImage}>
                <ImagePlus size={15} /> Escolher imagem
              </button>
              <label className="field">
                Altura
                <input
                  type="range"
                  min={35}
                  max={500}
                  value={b.height}
                  onChange={(e) =>
                    update({ height: Number(e.target.value) }, "height")
                  }
                />
              </label>
            </>
          )}
          {b.kind === "table" && (
            <>
              <label className="field">
                Origem dos dados
                <select value={b.mode} onChange={(e) => update({ mode: e.target.value === "input" ? "input" : "result" })}>
                  <option value="input">Entrada manual</option>
                  <option value="result">Resultado de equação</option>
                </select>
              </label>
              {b.mode === "result" && (
                <label className="field">
                  Equação de origem
                  <select value={b.target} onChange={(e) => update({ target: e.target.value })}>
                    <option value="">Selecionar equação</option>
                    {allEquations.map((equation) => (
                      <option key={equation.id} value={equation.id}>
                        {equation.label || equation.source}
                      </option>
                    ))}
                  </select>
                </label>
              )}
              <button type="button" className="outline wide" onClick={onEdit}>
                {b.mode === "input" ? "Editar tabela" : "Ver resultados"}
              </button>
            </>
          )}
          {b.kind === "verification" && (
            <>
              <label className="field">
                Critério
                <select value={b.operator} onChange={(e) => {
                  const operator = e.target.value;
                  if (isVerificationOperator(operator)) update({ operator });
                }}>
                  {Object.entries(verificationOperators).map(([value, symbol]) => (
                    <option key={value} value={value}>S {symbol} R</option>
                  ))}
                </select>
              </label>
              {verificationSides.map((side) => {
                const operand = b[side];
                const name = verificationSymbols[side];
                return (
                  <fieldset className="verification-field" key={side}>
                    <legend>{side === "left" ? "S · Valor à esquerda" : "R · Valor à direita"}</legend>
                    <label className="field">
                      Fonte de {name}
                      <select value={operand.mode} onChange={(e) => update({
                        [side]: e.target.value === "result"
                          ? { mode: "result", target: "" }
                          : expressionOperand(),
                      })}>
                        <option value="expression">Expressão</option>
                        <option value="result">Resultado de uma equação anterior</option>
                      </select>
                    </label>
                    {operand.mode === "expression" ? (
                      <Field label={`Expressão de ${name}`} value={operand.expression} mono
                        onChange={(expression) => update({ [side]: expressionOperand(expression) }, "verification-" + side)}
                      />
                    ) : (
                      <label className="field">
                        Equação de origem de {name}
                        <select value={operand.target} onChange={(e) => update({
                          [side]: { mode: "result", target: e.target.value },
                        })}>
                          <option value="">Selecionar equação</option>
                          {operand.target && !verificationOrigins.some((origin) => origin.id === operand.target) && (
                            <option value={operand.target} disabled>Origem indisponível nesta posição</option>
                          )}
                          {verificationOrigins.map((origin) => (
                            <option key={origin.id} value={origin.id}>
                              {[origin.label, origin.source].filter(Boolean).join(" · ") || "Equação sem expressão"}
                              {origin.scratch && " · Rascunho"}
                            </option>
                          ))}
                        </select>
                      </label>
                    )}
                  </fieldset>
                );
              })}
              <p className="hint">A folha mostra a conclusão e a relação S/R quando ela pode ser calculada.</p>
            </>
          )}
          {b.kind === "summary" && (
            <>
              <label className="field">
                Equação de origem
                <select
                  value={b.target}
                  aria-describedby={
                    b.missingTarget ? "missing-target" : undefined
                  }
                  onChange={(e) =>
                    update({ target: e.target.value, missingTarget: undefined })
                  }
                >
                  <option value="">Selecionar equação</option>
                  {allEquations.map((e) => (
                    <option key={e.id} value={e.id}>
                      {e.label || e.source}
                      {e.scratch && " · Rascunho"}
                    </option>
                  ))}
                </select>
              </label>
              {b.missingTarget && (
                <p className="hint" id="missing-target">
                  A origem “{b.missingTarget}” pertence a outra memória. Escolha
                  a equação correspondente neste documento.
                </p>
              )}
            </>
          )}
          {r && r.symbols.length > 0 && (
            <section
              className="symbol-inspection"
              aria-label="Símbolos da expressão"
            >
              <h3>Símbolos da expressão</h3>
              <SymbolMeanings uses={r.symbols} onJump={onJump} />
            </section>
          )}
          {nextDefinition && (
            <button
              className="outline wide"
              onClick={() => onJump(nextDefinition)}
            >
              Ver definição posterior de {r.unresolved?.symbol}
              <ArrowUpRight size={14} />
            </button>
          )}
          {r && r.definitionIds.size > 0 && (
            <div className="refs">
              <h3>Definições usadas</h3>
              {ordered(doc.blocks.filter((block) => block.kind === "equation" || block.kind === "table"))
                .filter((block) => r.definitionIds.has(block.id))
                .map((e) => (
                  <button
                    key={e.id}
                    onClick={() => onJump(e.id)}
                    title={e.kind === "table" ? e.label : e.source}
                  >
                    <span>
                      {e.kind === "table"
                        ? e.label || "Tabela de dados"
                        : [results.get(e.id)?.name, e.label || e.source].filter(Boolean).join(" · ")}
                      {e.scratch && " · Rascunho"}
                    </span>
                    <ArrowUpRight size={14} />
                  </button>
                ))}
            </div>
          )}
          <NavigationInspector block={b} blocks={doc.blocks} status={navigationStatus}
            onAnchor={(name) => onAnchor(b.id, name)}
            onEdit={(id) => onLinkEdit(b.id, id)}
            onRemove={(id) => onLinkRemove(b.id, id)} />
          <details className="region-decoration">
            <summary>Borda e fundo da região</summary>
            {([["border", "Borda", "#8275b5"], ["background", "Fundo", "#fff6dd"]] as const)
              .map(([key, title, initial]) => {
                const current = b.decoration?.[key];
                const set = (value?: string) => {
                  const decoration: RegionDecoration = { ...b.decoration, [key]: value };
                  update({ decoration: decoration.border || decoration.background ? decoration : undefined });
                };
                return <div key={key}>
                  <label className="switch"><input type="checkbox" checked={!!current}
                    onChange={(e) => set(e.target.checked ? initial : undefined)} />{title} na região</label>
                  {current && <label className="field">Cor {key === "border" ? "da borda" : "do fundo da região"}
                    <input type="color" value={current} onChange={(e) => set(e.target.value)} /></label>}
                </div>;
              })}
          </details>
          <details className="geometry">
            <summary>Posição e tamanho</summary>
            <div className="two-fields">
              {(["x", "y"] as const).map((k) => (
                <label key={k} className="field">
                  {k.toUpperCase()} (px)
                  <input
                    type="number"
                    min="0"
                    step="any"
                    value={b[k]}
                    onChange={(e) => {
                      const value = e.target.valueAsNumber;
                      if (value >= 0 && value <= Number.MAX_SAFE_INTEGER)
                        update({ [k]: value }, k);
                    }}
                  />
                </label>
              ))}
            </div>
            <RegionWidth width={b.w} onChange={(w) => update({ w }, "width")} />
          </details>
          <button className="delete" onClick={onDelete}>
            <Trash2 size={14} />
            Excluir região
          </button>
        </div>
      )}
    </aside>
  );
}
export function WelcomeHints({ onNewPage }: { onNewPage: () => void }) {
  return (
    <button className="page-add" onClick={onNewPage}>
      <Plus size={14} /> Nova página
    </button>
  );
}
