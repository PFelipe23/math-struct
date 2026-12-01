import { useState } from "react";
import { uid, type MathAppearance, type Note } from "../core/model";
import {
  baseMath, contrastRatio, mathStyles, MAX_NAMED_STYLES, MAX_STYLE_NAME,
  paragraphStyles, resolveParagraph, type NamedStyle, type ParagraphAppearance,
  type TextAlign, type TextFont, type TextRole, type WorksheetStyles,
} from "../core/textFormat";
import { NavigationDialog, NoteContent } from "./NavigationLinks";
import { MathView } from "./MathView";

function replaceStyle<T>(all: NamedStyle<T>[] | undefined, item: NamedStyle<T>) {
  const values = all ?? [];
  return values.some((s) => s.id === item.id)
    ? values.map((s) => s.id === item.id ? item : s)
    : [...values, item];
}

const probe: Note = {
  id: "preview", kind: "text", x: 0, y: 0, w: 400, label: "",
  style: "body", text: "Verificação à flexão",
};

export function DocumentStyles({ styles, onApply, onClose }: {
  styles?: WorksheetStyles;
  onApply: (next: WorksheetStyles) => void;
  onClose: () => void;
}) {
  const [draft, setDraft] = useState<WorksheetStyles>(() => styles ?? {});
  const [mode, setMode] = useState<"paragraph" | "math">("paragraph");
  const [paragraphId, setParagraphId] = useState(draft.paragraphDefault ?? "body");
  const [mathId, setMathId] = useState(draft.mathDefault ?? "math");
  const [error, setError] = useState("");
  const paragraphs = paragraphStyles(draft), maths = mathStyles(draft);
  const paragraph = paragraphs.find((s) => s.id === paragraphId) ?? paragraphs[0];
  const math = maths.find((s) => s.id === mathId) ?? maths[0];
  const textLook = resolveParagraph("body", { index: 0, styleId: paragraph.id }, draft);
  const mathLook = { ...baseMath, ...math.appearance };
  const background = draft.background ?? "#ffffff";
  const contrast = contrastRatio(mode === "paragraph" ? textLook.color : mathLook.color, background);
  const setParagraph = (appearance: ParagraphAppearance) => {
    setDraft({ ...draft, paragraphs: replaceStyle(draft.paragraphs, {
      ...paragraph, appearance: { ...paragraph.appearance, ...appearance },
    }) });
  };
  const setMath = (appearance: MathAppearance) => {
    setDraft({ ...draft, mathematics: replaceStyle(draft.mathematics, {
      ...math, appearance: { ...math.appearance, ...appearance },
    }) });
  };
  function add() {
    const id = uid();
    const existing = mode === "paragraph" ? paragraphs : maths;
    const prefix = mode === "paragraph" ? "Parágrafo" : "Matemática";
    let n = 1;
    while (existing.some((style) => style.name === prefix + " " + n)) n++;
    const name = prefix + " " + n;
    if (mode === "paragraph") {
      setDraft({ ...draft, paragraphs: [...(draft.paragraphs ?? []), { id, name, appearance: { role: "body" } }] });
      setParagraphId(id);
    } else {
      setDraft({ ...draft, mathematics: [...(draft.mathematics ?? []), { id, name, appearance: {} }] });
      setMathId(id);
    }
    setError("");
  }
  function apply() {
    setError("");
    function names<T>(values: NamedStyle<T>[]) {
      const seen = new Set<string>();
      for (const { name } of values) {
        const cleaned = name.trim().normalize("NFC");
        const key = cleaned.toLocaleLowerCase("pt-BR");
        if (!cleaned || cleaned.length > MAX_STYLE_NAME || /[\x00-\x1f\x7f]/.test(cleaned) || seen.has(key))
          throw new Error("Cada estilo precisa de um nome válido e diferente dos demais da mesma categoria.");
        seen.add(key);
      }
    }
    try {
      names(paragraphs);
      names(maths);
      onApply({
        ...draft,
        ...(draft.paragraphs ? { paragraphs: draft.paragraphs.map((p) => ({ ...p, name: p.name.trim().normalize("NFC") })) } : {}),
        ...(draft.mathematics ? { mathematics: draft.mathematics.map((m) => ({ ...m, name: m.name.trim().normalize("NFC") })) } : {}),
      });
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : String(cause));
    }
  }
  const renderedStyles = mode === "paragraph" ? paragraphs : maths;
  return <NavigationDialog title="Estilos da memória" onClose={onClose}>
    <form className="style-editor" onSubmit={(e) => { e.preventDefault(); apply(); }}>
      <div className="navigation-actions style-tabs" role="group" aria-label="Categoria de estilos">
        <button type="button" aria-pressed={mode === "paragraph"} onClick={() => setMode("paragraph")}>Parágrafos</button>
        <button type="button" aria-pressed={mode === "math"} onClick={() => setMode("math")}>Matemática</button>
      </div>
      <div className="style-fields">
        <label>Estilo a editar<select value={mode === "paragraph" ? paragraph.id : math.id}
          onChange={(e) => (mode === "paragraph" ? setParagraphId : setMathId)(e.target.value)}>
          {renderedStyles.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
        </select></label>
        <button className="outline" type="button" disabled={renderedStyles.length >= MAX_NAMED_STYLES}
          onClick={add}>{mode === "paragraph" ? "Novo estilo de parágrafo" : "Novo estilo matemático"}</button>
      </div>
      <label>Nome do estilo<input value={mode === "paragraph" ? paragraph.name : math.name} maxLength={MAX_STYLE_NAME}
        onChange={(e) => {
          const name = e.target.value;
          if (mode === "paragraph") setDraft({ ...draft, paragraphs: replaceStyle(draft.paragraphs, { ...paragraph, name }) });
          else setDraft({ ...draft, mathematics: replaceStyle(draft.mathematics, { ...math, name }) });
        }} /></label>
      {mode === "paragraph" ? <>
        <div className="style-fields">
          <label>Tipo de parágrafo<select value={textLook.role} onChange={(e) => setParagraph({ role: e.target.value as TextRole })}>
            <option value="body">Parágrafo</option><option value="heading">Título</option><option value="subheading">Subtítulo</option>
          </select></label>
          <label>Fonte do texto<select value={textLook.font} onChange={(e) => setParagraph({ font: e.target.value as TextFont })}>
            <option value="sans">Sem serifa</option><option value="serif">Serifada</option><option value="mono">Monoespaçada</option>
          </select></label>
          <label>Tamanho do texto (px)<input type="number" min={10} max={48} value={textLook.size}
            onChange={(e) => { const size = e.target.valueAsNumber; if (size >= 10 && size <= 48) setParagraph({ size }); }} /></label>
          <label>Cor do texto<input type="color" value={textLook.color} onChange={(e) => setParagraph({ color: e.target.value })} /></label>
          <label>Alinhamento<select value={textLook.align} onChange={(e) => setParagraph({ align: e.target.value as TextAlign })}>
            <option value="left">À esquerda</option><option value="center">Centralizado</option><option value="right">À direita</option><option value="justify">Justificado</option>
          </select></label>
          <label>Recuo do estilo (px)<input type="number" min={0} max={120} value={textLook.indent}
            onChange={(e) => { const indent = e.target.valueAsNumber; if (indent >= 0 && indent <= 120) setParagraph({ indent }); }} /></label>
          <label>Tabulação do estilo (espaços)<input type="number" min={1} max={12} value={textLook.tabSize}
            onChange={(e) => { const tabSize = e.target.valueAsNumber; if (Number.isInteger(tabSize) && tabSize >= 1 && tabSize <= 12) setParagraph({ tabSize }); }} /></label>
        </div>
        <div className="navigation-actions">
          {([["bold", "Negrito"], ["italic", "Itálico"], ["underline", "Sublinhado"]] as const).map(([key, title]) =>
            <label className="switch" key={key}><input type="checkbox" checked={textLook[key]}
              onChange={(e) => setParagraph({ [key]: e.target.checked })} />{title}</label>)}
        </div>
        <label>Padrão para parágrafos<select value={draft.paragraphDefault ?? "body"} onChange={(e) => setDraft({ ...draft, paragraphDefault: e.target.value })}>
          {paragraphs.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
        </select></label>
      </> : <>
        <div className="style-fields">
          <label>Fonte do estilo matemático<select value={mathLook.font} onChange={(e) => setMath({ font: e.target.value as MathAppearance["font"] })}>
            <option value="serif">Serifada</option><option value="sans-serif">Sem serifa</option>
          </select></label>
          <label>Tamanho do estilo matemático (px)<input type="number" min={10} max={48} value={mathLook.size}
            onChange={(e) => { const size = e.target.valueAsNumber; if (size >= 10 && size <= 48) setMath({ size }); }} /></label>
          <label>Cor do estilo matemático<input type="color" value={mathLook.color} onChange={(e) => setMath({ color: e.target.value })} /></label>
          <label className="switch"><input type="checkbox" checked={mathLook.bold} onChange={(e) => setMath({ bold: e.target.checked })} />Negrito no estilo matemático</label>
        </div>
        <label>Padrão para equações<select value={draft.mathDefault ?? "math"} onChange={(e) => setDraft({ ...draft, mathDefault: e.target.value })}>
          {maths.map((m) => <option key={m.id} value={m.id}>{m.name}</option>)}
        </select></label>
      </>}
      <div className="style-fields">
        <label>Fundo da memória<input type="color" value={background} onChange={(e) => setDraft({ ...draft, background: e.target.value })} /></label>
        {draft.background && <button type="button" onClick={() => setDraft({ ...draft, background: undefined })}>Restaurar fundo</button>}
      </div>
      <div className="style-sample" style={{ backgroundColor: background }}>
        {mode === "paragraph" ? <div className="note"><NoteContent styles={draft}
          block={{ ...probe, formatting: { version: 1, paragraphs: [{ index: 0, styleId: paragraph.id }] } }} /></div> :
          <div style={{ fontSize: mathLook.size }}><MathView latex="M=\frac{qL^2}{8}" appearance={mathLook} /></div>}
      </div>
      <p className="hint">Contraste da amostra {contrast.toLocaleString("pt-BR", { maximumFractionDigits: 2 })}:1. Ajustes locais têm precedência.</p>
      {error && <p role="alert" className="error">{error}</p>}
      <div className="dialog-actions">
        <button type="button" onClick={onClose}>Cancelar</button>
        <button className="primary" type="submit">Aplicar estilos</button>
      </div>
    </form>
  </NavigationDialog>;
}
