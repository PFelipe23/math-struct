import { useState } from "react";
import {
  addModelRevision,
  MODEL_LIMITS,
  modelViews,
  revisionDate,
  type ModelInfo,
  type ModelRevision,
  type ModelView,
} from "../core/modelInfo";
import { modelCatalog, type TemplateId } from "../data/templates";

function ModelDetails({ info }: { info: ModelInfo }) {
  const last = info.history.at(-1)!;
  return (
    <div className="model-details">
      <dl>
        <dt>Modelo de origem</dt>
        <dd>{info.origin.title} · {info.origin.author} · revisão {info.origin.revision}</dd>
        <dt>Autoria da memória</dt>
        <dd>{last.author}</dd>
        <dt>Revisão atual</dt>
        <dd>{last.code} · {revisionDate(last.date)}</dd>
        <dt>Vista de abertura</dt>
        <dd>{modelViews[info.view.mode]} · Grade {info.view.grid ? "ligada" : "desligada"} · Contornos {info.view.outlines ? "ligados" : "desligados"}</dd>
        <dt>Hipóteses</dt>
        <dd>{info.assumptions || "Não registradas."}</dd>
        <dt>Referências</dt>
        <dd>{info.references || "Não registradas."}</dd>
        {info.instructions && <><dt>Roteiro de uso</dt><dd>{info.instructions}</dd></>}
      </dl>
      <h3>Histórico de revisão</h3>
      <ol aria-label="Histórico de revisão">
        {info.history.map(({ code, author, date, summary }) => (
          <li key={code}>
            <strong>{code}</strong> · {revisionDate(date)} · {author}
            <div>{summary}</div>
          </li>
        ))}
      </ol>
    </div>
  );
}

export function ModelGallery({ onUse }: { onUse: (id: TemplateId) => void }) {
  return (
    <>
      <p className="hint">Disponível offline. Usar um modelo cria uma memória independente, com os vínculos internos preservados.</p>
      <div className="model-gallery">
        {modelCatalog.map(({ id, title, info }) => (
          <article key={id} aria-label={title}>
            <small>{info.origin.kind === "style" ? "Em branco · papel e estilos" : "Preenchido · cálculo"}</small>
            <h3>{title}</h3>
            <p>{info.description}</p>
            <p className="model-keywords">{info.keywords.join(" · ")}</p>
            <details>
              <summary>Consultar ficha e roteiro</summary>
              <ModelDetails info={info} />
            </details>
            <button type="button" className="outline" aria-label={"Usar modelo " + title} onClick={() => onUse(id)}>
              Usar modelo
            </button>
          </article>
        ))}
      </div>
    </>
  );
}

function currentDate() {
  const now = new Date();
  return [now.getFullYear(), now.getMonth() + 1, now.getDate()]
    .map((part) => String(part).padStart(2, "0")).join("-");
}

export function ModelSheet({
  info, currentView, onChange,
}: {
  info: ModelInfo;
  currentView: ModelView;
  onChange: (next: ModelInfo, group?: string) => void;
}) {
  const [entry, setEntry] = useState<ModelRevision>(() => ({
    code: "", author: "", date: currentDate(), summary: "",
  }));
  const [error, setError] = useState("");
  return (
    <>
      <p>{info.description}</p>
      {info.keywords.length > 0 && <p className="model-keywords">{info.keywords.join(" · ")}</p>}
      <ModelDetails info={info} />
      <details className="model-edit">
        <summary>Editar dados desta memória</summary>
        {(["description", "assumptions", "references"] as const).map((key) => (
          <label key={key} className="field">
            {{ description: "Descrição da memória", assumptions: "Hipóteses da memória", references: "Referências da memória" }[key]}
            <textarea
              value={info[key]}
              maxLength={key === "description" ? MODEL_LIMITS.description : MODEL_LIMITS.text}
              rows={3}
              onChange={(e) => onChange({ ...info, [key]: e.target.value }, "model-" + key)}
            />
          </label>
        ))}
        <button type="button" className="outline" onClick={() => onChange({ ...info, view: currentView })}>
          Usar a vista atual ao abrir
        </button>
      </details>
      <form
        className="model-revision-form"
        onSubmit={(e) => {
          e.preventDefault();
          try {
            onChange(addModelRevision(info, entry));
            setEntry({ ...entry, code: "", summary: "" });
            setError("");
          } catch (cause) {
            setError(cause instanceof Error ? cause.message : String(cause));
          }
        }}
      >
        <h3>Registrar revisão</h3>
        <div className="model-revision-fields">
          <label className="field">
            Código da revisão
            <input required value={entry.code} maxLength={MODEL_LIMITS.code}
              onChange={(e) => setEntry({ ...entry, code: e.target.value })} />
          </label>
          <label className="field">
            Data da revisão
            <input required type="date" value={entry.date}
              onChange={(e) => setEntry({ ...entry, date: e.target.value })} />
          </label>
          <label className="field">
            Autor da revisão
            <input required value={entry.author} maxLength={MODEL_LIMITS.author}
              onChange={(e) => setEntry({ ...entry, author: e.target.value })} />
          </label>
        </div>
        <label className="field">
          Resumo da revisão
          <textarea required value={entry.summary} maxLength={MODEL_LIMITS.summary}
            onChange={(e) => setEntry({ ...entry, summary: e.target.value })} />
        </label>
        {error && <p className="error" role="alert">{error}</p>}
        <button className="outline" type="submit">Adicionar revisão</button>
      </form>
    </>
  );
}
