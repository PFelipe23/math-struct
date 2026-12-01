import { resolveUnits } from "../core/units";
import {
  createContext,
  createElement,
  useContext,
  useEffect,
  useId,
  useMemo,
  useRef,
  useState,
} from "react";
import type { MathfieldElement } from "mathlive";
import { EditorFrame, type ActiveEditor } from "./InlineEditor";
import { handleMathSelection } from "./mathSelection";
import { expressionLatex, mathName, visibleGlobals, type Result } from "../core/engine";
import { MathSymbolHelp, MathSuggestions } from "./MathAssistance";
import { useMathAssistance } from "./useMathAssistance";
import { SymbolTools } from "./SymbolTools";
import { DEFAULT_INDEX_BASE, type Worksheet, type MathAppearance } from "../core/model";
import { LINEAR_FUNCTION, prettyName, statement, tree } from "../core/syntax";
import { fromLatex } from "../core/latex";
import {
  matrixDraftFrom,
  matrixDraftSource,
  MatrixEditor,
  validateMatrixDraft,
  type MatrixDraft,
} from "./MatrixEditor";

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
    field = useRef<MathfieldElement | null>(null),
    linearField = useRef<HTMLInputElement>(null);
  const [error, setError] = useState(""),
    [ready, setReady] = useState(false);
  const [linear, setLinear] = useState(source),
    [cellDraft, setCellDraft] = useState<MatrixDraft | null>(() => {
      try {
        return matrixDraftFrom(sourceFormat === "latex" ? fromLatex(source, true) : source, false);
      } catch {
        return null;
      }
    }),
    [mode, setMode] = useState<"visual" | "linear" | "matrix">(
      target.linear ? "linear" : cellDraft ? "matrix" : "visual",
    );
  const [liveDraft, setLiveDraft] = useState({ source, sourceFormat });
  const [globalsOpen, setGlobalsOpen] = useState(false);
  const globalsLabel = useId();
  const globals = useMemo(
    () =>
      globalsOpen && symbolDocument
        ? visibleGlobals(
            symbolDocument,
            target.id,
            liveDraft.source,
            liveDraft.sourceFormat,
          )
        : [],
    [globalsOpen, symbolDocument, target.id, liveDraft],
  );
  const rawLatex = useRef(sourceFormat === "latex");
  const { names: unitNames } = resolveUnits(symbolDocument?.customUnits);
  const firstIndex = symbolDocument?.indexBase ?? DEFAULT_INDEX_BASE;
  const draft = useRef(source),
    initialLatex = useRef("");
  const assistance = useMathAssistance({
    mode,
    field,
    input: linearField,
    doc: symbolDocument,
    regionId: target.id,
    results,
    onLinear: updateLinear,
  });
  useEffect(() => {
    if (mode !== "visual") return;
    let active = true;
    void customElements.whenDefined("math-field").then(() => {
      if (!active || !host.current) return;
      const input = document.createElement("math-field") as MathfieldElement;
      input.setAttribute("aria-label", "Equação visual");
      input.setAttribute("aria-keyshortcuts", "Control+Space F1 Alt+M");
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
                expressionLatex(draft.current, undefined, true, unitNames),
                appearance,
              );
      } catch (e) {
        setError((e as Error).message);
        setMode("linear");
        return;
      }
      handleMathSelection(input);
      input.addEventListener("undo-state-change", assistance.visualHistory);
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
    if (mode === "matrix") return matrixDraftSource(cellDraft!);
    const latex = field.current?.getValue() ?? "";
    return !rawLatex.current && latex === initialLatex.current
      ? draft.current
      : fromLatex(latex, true);
  }
  function read() {
    if (mode === "matrix") validateMatrixDraft(cellDraft!, firstIndex);
    const s = value();
    if (s.length > 1200) throw new Error("A equação excede 1200 caracteres.");
    if (s.trim()) tree(statement(s).body, unitNames);
    return { source: s, sourceFormat: undefined };
  }
  function keepDraft() {
    const raw = mode === "visual";
    let content = mode === "matrix" ? matrixDraftSource(cellDraft!) : linear;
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
      if (mode === "matrix" && next === "visual") validateMatrixDraft(cellDraft!, firstIndex);
      if (next === "visual" && nextSource.trim())
        expressionLatex(nextSource, undefined, true, unitNames);
      rawLatex.current = false;
      draft.current = nextSource;
      setLinear(nextSource);
      setLiveDraft({ source: nextSource, sourceFormat: undefined });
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
        ? styledMath(expressionLatex(next, undefined, true, unitNames), appearance)
        : undefined;
    setLinear(next);
    setLiveDraft({ source: next, sourceFormat: undefined });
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
  function updateLinear(source: string) {
    setError("");
    setLinear(source);
    const draft = { source, sourceFormat: undefined };
    setLiveDraft(draft);
    onDraft(draft);
  }
  function updateMatrix(next: MatrixDraft) {
    setCellDraft(next);
    setError("");
    const patch = { source: matrixDraftSource(next), sourceFormat: undefined };
    setLiveDraft(patch);
    onDraft(patch);
  }
  function openMatrix() {
    try {
      assistance.dismiss();
      updateMatrix(matrixDraftFrom(value(), true)!);
      setMode("matrix");
      setReady(false);
    } catch (e) {
      setError((e as Error).message);
    }
  }
  function insertToken(linearToken: string, latex: string, insideCall = false) {
    if (mode === "visual") {
      field.current?.insert(latex);
      field.current?.focus();
      return;
    }
    const input = linearField.current;
    if (!input) return;
    const start = input.selectionStart ?? input.value.length;
    const end = input.selectionEnd ?? start;
    if (
      input.value.length - (end - start) + linearToken.length > input.maxLength
    )
      return;
    input.setRangeText(linearToken, start, end, "end");
    if (insideCall) {
      const caret = start + linearToken.length - 1;
      input.setSelectionRange(caret, caret);
    }
    updateLinear(input.value);
    input.focus();
  }
  return (
    <EditorFrame
      {...actions}
      name="Editor de equação"
      read={read}
      multiline={mode === "matrix"}
      toggleNotation={() => toggle(mode === "linear" ? "visual" : "linear")}
      continueEditing={() => onNext?.(mode === "linear")}
      onEditorKeyDown={assistance.keys}
      notice={error}
      recovery={
        <button type="button" className="text-button" onClick={keepDraft}>
          Guardar rascunho
        </button>
      }
      ready={mode !== "visual" || ready}
      tools={
        <>
          <button
            type="button"
            title="Sugestões (Ctrl/⌘+Espaço)"
            onMouseDown={(e) => e.preventDefault()}
            onClick={assistance.open}
            disabled={mode === "matrix"}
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
      {mode === "matrix" ? (
        <MatrixEditor draft={cellDraft!} base={firstIndex} onChange={updateMatrix} />
      ) : (
        <>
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
                const draft = { source, sourceFormat: undefined };
                setLiveDraft(draft);
                onDraft(draft);
              } catch {
                const draft = { source: latex, sourceFormat: "latex" as const };
                setLiveDraft(draft);
                onDraft(draft);
              }
            }}
          />
        </>
      ) : (
        <input
          ref={linearField}
          autoFocus
          onPointerDown={assistance.dismiss}
          className="source-input"
          aria-label="Entrada linear"
          aria-autocomplete="list"
          aria-keyshortcuts="Control+Space F1 Alt+M"
          value={linear}
          maxLength={1200}
          onChange={(e) => {
            updateLinear(e.target.value);
            assistance.refresh(e.nativeEvent as InputEvent);
          }}
        />
      )}
      {assistance.request &&
        (assistance.request.help ? (
          <MathSymbolHelp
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
      <details className="math-symbols">
        <summary>Intervalos e somatórios</summary>
        <p>Informe os dois primeiros termos e o limite no intervalo. Em Σ, Δ indica o passo.</p>
        <div className="palette">
          {[
            [
              "Inserir intervalo",
              "intervalo{5; 3; -2}",
              "\\operatorname{intervalo}\\left\\{#?;#?;#?\\right\\}",
            ],
            [
              "Inserir somatório Σ",
              "somatorio{i; 1; 1; 5; i}",
              "\\sum_{i=#?;\\Delta=#?}^{#?}\\left(#?\\right)",
            ],
            ["Somar vetor", "somatorio{v}", "\\sum\\left(#?\\right)"],
            [
              "Preencher matriz",
              "matriz{i; j; 2; 3; i+j}",
              "\\operatorname{matriz}\\left\\{i;j;#?;#?;#?\\right\\}",
            ],
          ].map(([label, linearTemplate, latexTemplate]) => (
            <button
              key={label}
              type="button"
              onMouseDown={(e) => e.preventDefault()}
              onClick={() => {
                if (mode === "visual") {
                  field.current?.insert(latexTemplate, { selectionMode: "placeholder" });
                  field.current?.focus();
                } else insertToken(linearTemplate, latexTemplate);
              }}
            >
              {label}
            </button>
          ))}
        </div>
      </details>
      <details className="math-symbols">
        <summary>Condições e trechos</summary>
        <p>
          Na entrada linear, use <code>casos{"{x <= 3; 2*x; 6}"}</code>.
          O primeiro par contém a condição e o valor. O último valor é o senão.
        </p>
        {mode === "visual" && (
          <div className="palette">
            {[
              ["Inserir função por trechos", "\\begin{cases}#?&#?\\\\#?&\\text{senão}\\end{cases}"],
              ["Inserir dois trechos e senão", "\\begin{cases}#?&#?\\\\#?&#?\\\\#?&\\text{senão}\\end{cases}"],
              ["≤", "\\le"],
              ["≥", "\\ge"],
              ["≠", "\\ne"],
              ["E (∧)", "\\land"],
              ["OU (∨)", "\\lor"],
              ["NÃO (¬)", "\\neg"],
            ].map(([label, latex]) => (
              <button key={label} type="button"
                onMouseDown={(e) => e.preventDefault()}
                onClick={() => {
                  const input = field.current;
                  input?.insert(latex, { selectionMode: "placeholder" });
                  input?.focus();
                }}
              >
                {label}
              </button>
            ))}
          </div>
        )}
      </details>
      <details className="math-symbols">
        <summary>Vetores e índices</summary>
        <p>
          Use <code>[2 mm; 4 mm]</code> para criar um vetor e <code>v*w</code> para
          calcular o produto escalar. O primeiro elemento nesta memória é <code>v[{firstIndex}]</code>.
          {" "}<code>v_1</code> é um nome com subscrito literal.
        </p>
        {mode === "visual" && (
          <div className="palette">
            {[
              ["Inserir vetor", "\\left[#?\\,;\\,#?\\right]"],
              ["Inserir índice", "\\left[#?\\right]"],
            ].map(([label, latex]) => (
              <button
                key={label}
                type="button"
                onMouseDown={(e) => e.preventDefault()}
                onClick={() => {
                  field.current?.insert(latex, { selectionMode: "placeholder" });
                  field.current?.focus();
                }}
              >
                {label}
              </button>
            ))}
          </div>
        )}
      </details>
      <details className="math-symbols">
        <summary>Raiz em intervalo</summary>
        <p>
          Use <code>raiz(f; 1; 2; 1e-10; 100)</code> com uma função contínua da folha.
          Informe o nome, os dois extremos, a tolerância em x e o limite de iterações.
        </p>
        {mode === "visual" && (
          <div className="palette">
            <button
              type="button"
              onMouseDown={(e) => e.preventDefault()}
              onClick={() => {
                field.current?.insert("\\operatorname{raiz}\\left(#?\\,;\\,#?\\,;\\,#?\\,;\\,#?\\,;\\,#?\\right)", {
                  selectionMode: "placeholder",
                });
                field.current?.focus();
              }}
            >
              Inserir busca de raiz
            </button>
          </div>
        )}
      </details>
      <details
        className="math-symbols global-suggestions"
        onToggle={(e) => setGlobalsOpen(e.currentTarget.open)}
      >
        <summary>Escopo global</summary>
        <div className="palette">
          <button
            type="button"
            onMouseDown={(e) => e.preventDefault()}
            onClick={() => insertToken(" ::= ", "\\equiv")}
          >
            Definir global {mode === "visual" ? "(≡)" : "(::=)"}
          </button>
        </div>
        {symbolDocument && (
          <>
            <div id={globalsLabel}>Globais disponíveis</div>
            {globals.length ? (
              <div
                className="palette"
                role="group"
                aria-labelledby={globalsLabel}
              >
                {globals.map(({ name, id, params }) => {
                  const args = params
                    ? "(" + params.map(prettyName).join("; ") + ")"
                    : "";
                  return (
                    <button
                      key={id}
                      type="button"
                      onMouseDown={(e) => e.preventDefault()}
                      onClick={() =>
                        insertToken(
                          name + (params ? "()" : ""),
                          mathName(name) +
                            (params ? "\\left(" + params.map(() => "#?").join("\\,;\\,") + "\\right)" : ""),
                          Boolean(params),
                        )
                      }
                    >
                      {prettyName(name)}
                      {args}
                    </button>
                  );
                })}
              </div>
            ) : <div>Nenhuma global disponível nesta posição.</div>}
          </>
        )}
      </details>
      <details className="math-symbols">
        <summary>Sistemas lineares</summary>
        <p>Use <code>{LINEAR_FUNCTION}(K; F)</code> com uma matriz quadrada e um vetor ou coluna.</p>
        <div className="palette">
          <button
            type="button"
            onMouseDown={(e) => e.preventDefault()}
            onClick={() => {
              if (mode === "visual") {
                field.current?.insert("\\operatorname{" + LINEAR_FUNCTION + "}\\left(#?\\,;\\,#?\\right)", {
                  selectionMode: "placeholder",
                });
                field.current?.focus();
              } else insertToken(LINEAR_FUNCTION + "()", "", true);
            }}
          >
            Inserir sistema linear
          </button>
        </div>
      </details>
      <SymbolTools
        source={liveDraft.sourceFormat ? "" : liveDraft.source}
        doc={symbolDocument}
        regionId={target.id}
        onChange={changeRole}
      />
      <details className="math-symbols">
        <summary>Matrizes</summary>
        <p>Use [[1; 2]; [3; 4]] ou abra a grade para inserir e editar as células desta região.</p>
        <div className="palette">
          <button type="button" onMouseDown={(e) => e.preventDefault()} onClick={openMatrix}>
            Abrir editor de células
          </button>
        </div>
      </details>
        </>
      )}
    </EditorFrame>
  );
}
