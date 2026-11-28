import {
  createContext,
  createElement,
  useContext,
  useEffect,
  useRef,
  useState,
} from "react";
import type { MathfieldElement } from "mathlive";
import { EditorFrame, type ActiveEditor } from "./InlineEditor";
import { handleMathSelection } from "./mathSelection";
import { expressionLatex, type Result } from "../core/engine";
import { MathFunctionHelp, MathSuggestions } from "./MathAssistance";
import { useMathAssistance } from "./useMathAssistance";
import { SymbolTools } from "./SymbolTools";
import type { Worksheet, MathAppearance } from "../core/model";
import { statement, tree } from "../core/syntax";
import { fromLatex } from "../core/latex";

export const PrintMath = createContext(false);
declare global {
  interface Window {
    MathLive?: { convertLatexToMathMl: (latex: string) => string };
  }
}
export function styledMath(latex: string, appearance?: MathAppearance) {
  if (appearance?.bold) latex = "\\boldsymbol{" + latex + "}";
  if (appearance?.font === "sans-serif") latex = "\\mathsf{" + latex + "}";
  if (appearance?.color)
    latex = "\\textcolor{" + appearance.color + "}{" + latex + "}";
  return latex;
}
export function MathView({
  latex,
  appearance,
}: {
  latex: string;
  appearance?: MathAppearance;
}) {
  // Static MathML is materialized even on pages outside the editor viewport.
  // The supplied TeX comes only from the worksheet's validated syntax tree.
  if (useContext(PrintMath)) {
    const convert = window.MathLive?.convertLatexToMathMl;
    const mathml =
      convert &&
      latex
        .split(/\\coloneq\s*/)
        .map((part) => convert(styledMath(part, appearance)))
        .join("<mo>:=</mo>");
    if (!mathml) return <code>{latex}</code>;
    return (
      <span
        className="print-math"
        dangerouslySetInnerHTML={{
          __html:
            '<math xmlns="http://www.w3.org/1998/Math/MathML" displaystyle="true">' +
            mathml +
            "</math>",
        }}
      />
    );
  }
  latex = styledMath(latex, appearance);
  return createElement(
    "math-span",
    { key: latex, "aria-hidden": "true" },
    latex,
  );
}
export function VisualEditor({
  source,
  sourceFormat,
  onDraft,
  onNext,
  target,
  symbolDocument,
  results,
  appearance,
  ...actions
}: ActiveEditor & {
  source: string;
  sourceFormat?: "latex";
  appearance?: MathAppearance;
  symbolDocument?: Worksheet;
  results: ReadonlyMap<string, Result>;
}) {
  const host = useRef<HTMLDivElement>(null),
    field = useRef<MathfieldElement | null>(null);
  const input = useRef<HTMLInputElement>(null);
  const [error, setError] = useState(""),
    [ready, setReady] = useState(false);
  const [linear, setLinear] = useState(source),
    [mode, setMode] = useState<"visual" | "linear">(
      target.linear ? "linear" : "visual",
    );
  const [liveSource, setLiveSource] = useState(
    sourceFormat === "latex" ? "" : source,
  );
  const rawLatex = useRef(sourceFormat === "latex");
  const draft = useRef(source),
    initialLatex = useRef("");
  function changeLinear(source: string) {
    setError("");
    setLinear(source);
    setLiveSource(source);
    onDraft({ source, sourceFormat: undefined });
  }
  const assistance = useMathAssistance({
    mode,
    field,
    input,
    doc: symbolDocument,
    regionId: target.id,
    results,
    onLinear: changeLinear,
  });
  useEffect(() => {
    if (mode !== "visual") return;
    let active = true;
    void customElements.whenDefined("math-field").then(() => {
      if (!active || !host.current) return;
      const input = document.createElement("math-field") as MathfieldElement;
      input.setAttribute("aria-label", "Equação visual");
      input.mathVirtualKeyboardPolicy = "manual";
      input.smartMode = false;
      input.onExport = (_, latex) => {
        try {
          return fromLatex(latex, true);
        } catch {
          return latex;
        }
      };
      try {
        input.value =
          rawLatex.current || !draft.current
            ? draft.current
            : styledMath(
                expressionLatex(draft.current, undefined, true),
                appearance,
              );
      } catch (e) {
        setError((e as Error).message);
        setMode("linear");
        return;
      }
      handleMathSelection(input);
      host.current.replaceChildren(input);
      // Preserve the worksheet's unit prefix instead of MathLive's circle operator.
      const shortcuts = { ...input.inlineShortcuts };
      delete shortcuts["@"];
      input.inlineShortcuts = shortcuts;
      field.current = input;
      initialLatex.current = input.getValue();
      setReady(true);
      input.focus();
    });
    return () => {
      active = false;
      field.current = null;
    };
  }, [mode]);
  function value() {
    if (mode === "linear") return linear;
    const latex = field.current?.getValue() ?? "";
    return !rawLatex.current && latex === initialLatex.current
      ? draft.current
      : fromLatex(latex, true);
  }
  function read() {
    const s = value();
    if (s.length > 1200) throw new Error("A equação excede 1200 caracteres.");
    if (s.trim()) tree(statement(s).body);
    return { source: s, sourceFormat: undefined };
  }
  function keepDraft() {
    const raw = mode === "visual";
    let content = linear;
    if (raw) {
      const latex = field.current?.getValue() ?? "";
      content =
        rawLatex.current && latex === initialLatex.current
          ? draft.current
          : latex;
    }
    if (content.length > 1200) {
      setError("O rascunho excede 1200 caracteres.");
      return;
    }
    actions.onApply(
      { source: content, sourceFormat: raw ? "latex" : undefined },
      true,
    );
  }
  function toggle(next: "linear" | "visual") {
    if (mode === next) return;
    assistance.dismiss();
    try {
      const nextSource = value();
      if (next === "visual" && nextSource.trim())
        expressionLatex(nextSource, undefined, true);
      rawLatex.current = false;
      draft.current = nextSource;
      setLinear(nextSource);
      setLiveSource(nextSource);
      setReady(false);
      setMode(next);
      setError("");
    } catch (e) {
      setError((e as Error).message);
    }
  }
  function changeRole(next: string) {
    assistance.dismiss();
    // Prepare before touching editor state: an incomplete visual formula must
    // remain intact when it cannot yet be reconstructed with a new role.
    const latex =
      mode === "visual"
        ? styledMath(expressionLatex(next, undefined, true), appearance)
        : undefined;
    setLinear(next);
    setLiveSource(next);
    if (mode === "visual" && field.current) {
      field.current.insert(latex!, {
        insertionMode: "replaceAll",
        selectionMode: "after",
      });
      field.current.focus();
    } else {
      rawLatex.current = false;
      draft.current = next;
    }
    onDraft({ source: next, sourceFormat: undefined });
  }
  return (
    <EditorFrame
      {...actions}
      name="Editor de equação"
      read={read}
      toggleNotation={() => toggle(mode === "visual" ? "linear" : "visual")}
      continueEditing={() => onNext?.(mode === "linear")}
      onEditorKeyDown={assistance.keys}
      notice={error}
      recovery={
        <button type="button" className="text-button" onClick={keepDraft}>
          Guardar rascunho
        </button>
      }
      ready={mode === "linear" || ready}
      tools={
        <>
          <button
            type="button"
            title="Sugestões (Ctrl/⌘+Espaço)"
            onMouseDown={(e) => e.preventDefault()}
            onClick={assistance.open}
          >
            Sugestões
          </button>
          {(["visual", "linear"] as const).map((m) => (
            <button
              key={m}
              type="button"
              aria-pressed={mode === m}
              title={m === "visual" ? "Notação matemática" : "Entrada linear"}
              onMouseDown={(e) => e.preventDefault()}
              onClick={() => toggle(m)}
            >
              {m === "visual" ? "Notação matemática" : "Entrada linear"}
            </button>
          ))}
        </>
      }
    >
      {mode === "visual" ? (
        <>
          <div
            className="math-host"
            ref={host}
            onPointerDown={assistance.dismiss}
            onInput={(event) => {
              assistance.refresh(event.nativeEvent as InputEvent);
              setError("");
              const latex = field.current?.getValue() ?? "";
              try {
                const source = value();
                setLiveSource(source);
                onDraft({ source, sourceFormat: undefined });
              } catch {
                setLiveSource("");
                onDraft({ source: latex, sourceFormat: "latex" });
              }
            }}
          />
          <details className="math-symbols">
            <summary>Símbolos</summary>
            <div className="palette">
              {[
                [":=", "\\coloneq"],
                ["=", "="],
                ["a/b", "\\frac{#?}{#?}"],
                ["x²", "^{2}"],
                ["√", "\\sqrt{#?}"],
                ["π", "\\pi"],
                ["α", "\\alpha"],
                ["θ", "\\theta"],
                ["xᵢ", "_{#?}"],
              ].map(([label, latex]) => (
                <button
                  key={label}
                  type="button"
                  onMouseDown={(e) => e.preventDefault()}
                  onClick={() => {
                    field.current?.insert(latex);
                    field.current?.focus();
                  }}
                >
                  {label}
                </button>
              ))}
            </div>
          </details>
        </>
      ) : (
        <input
          autoFocus
          ref={input}
          onPointerDown={assistance.dismiss}
          className="source-input"
          aria-label="Entrada linear"
          value={linear}
          maxLength={1200}
          onChange={(e) => {
            changeLinear(e.target.value);
            assistance.refresh(e.nativeEvent as InputEvent);
          }}
        />
      )}
      {assistance.request &&
        (assistance.request.help ? (
          <MathFunctionHelp
            id={assistance.listId + "-help"}
            item={assistance.request.items[assistance.request.active]}
            allowExample={!assistance.request.target.existingCall}
            onClose={assistance.closeHelp}
            onInsert={(example) =>
              assistance.choose(
                assistance.request!.items[assistance.request!.active],
                example,
              )
            }
          />
        ) : (
          <MathSuggestions
            id={assistance.listId}
            items={assistance.request.items}
            active={assistance.request.active}
            onChoose={(item) => assistance.choose(item)}
            onHelp={() => assistance.showHelp()}
          />
        ))}
      <SymbolTools
        source={liveSource}
        doc={symbolDocument}
        regionId={target.id}
        onChange={changeRole}
      />
    </EditorFrame>
  );
}
