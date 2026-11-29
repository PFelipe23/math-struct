import { resolveUnits } from "../core/units";
import {
  useId,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type KeyboardEvent,
  type RefObject,
} from "react";
import type { MathfieldElement } from "mathlive";
import {
  definitionsAt,
  suggestSymbols,
  type Suggestion,
} from "../core/assistance";
import {
  definitionHeader,
  expressionLatex,
  mathName,
  type Result,
} from "../core/engine";
import type { Worksheet } from "../core/model";
import { isUnitName } from "../core/syntax";
import {
  linearTarget,
  visualTarget,
  type CompletionTarget,
} from "./completionTarget";

interface Request {
  target: CompletionTarget;
  items: Suggestion[];
  caret: readonly [number, number];
  manual: boolean;
  active: number;
  help: boolean;
}

export function useMathAssistance({
  mode,
  field,
  input,
  doc,
  regionId,
  results,
  onLinear,
}: {
  mode: "visual" | "linear" | "matrix";
  field: RefObject<MathfieldElement | null>;
  input: RefObject<HTMLInputElement | null>;
  doc?: Worksheet;
  regionId: string;
  results: ReadonlyMap<string, Result>;
  onLinear: (source: string) => void;
}) {
  const listId = useId();
  const registry = resolveUnits(doc?.customUnits);
  const [request, setRequest] = useState<Request | null>(null);
  const linearCaret = useRef<readonly [number, number] | null>(null);
  const pendingVisualHistory = useRef(0);
  const definitions = useMemo(
    () =>
      doc
        ? definitionsAt(doc, regionId, results)
        : new Map<string, Suggestion>(),
    [doc, regionId, results],
  );

  function readContext(manual: boolean): Request | null {
    if (mode === "matrix") return null;
    const editor = mode === "linear" ? input.current : field.current;
    if (!editor) return null;
    const visual = !(editor instanceof HTMLInputElement);
    const caret = visual
      ? editor.selection.ranges[0]
      : ([editor.selectionStart ?? 0, editor.selectionEnd ?? 0] as const);
    if (!manual && caret[0] !== caret[1]) return null;
    const source = visual ? editor.getValue() : editor.value;
    const target = visual
      ? visualTarget(editor)
      : linearTarget(source, ...caret);
    if (!target || (!manual && !target.query)) return null;
    let local: string[] = [];
    try {
      local =
        definitionHeader({
          source,
          sourceFormat: visual ? "latex" : undefined,
        })?.params ?? [];
    } catch {
      /* An unfinished declaration has no local scope yet. */
    }
    const { exact, items } = suggestSymbols(
      definitions,
      local,
      target.query,
      registry,
    );
    if (!manual && (exact || !items.length)) return null;
    return { target, items, caret, manual, active: 0, help: false };
  }

  function visualHistory(event: Event) {
    const action = (event as CustomEvent<{ type?: string }>).detail?.type;
    if (action !== "undo" && action !== "redo") return;
    // MathLive restores the formula now, but dispatches historyUndo/Redo
    // later. Do not handle a queued input from the old formula in between.
    pendingVisualHistory.current++;
    dismiss();
  }

  function refresh(event: InputEvent) {
    if (event.isComposing) return;
    const action = event.inputType || (mode === "visual" ? event.data : null);
    if (action === "historyUndo" || action === "historyRedo") {
      pendingVisualHistory.current = Math.max(0, pendingVisualHistory.current - 1);
      dismiss();
      return;
    }
    if (mode === "visual" && pendingVisualHistory.current) return;
    setRequest(readContext(request?.manual ?? false));
  }

  function dismiss() {
    setRequest(null);
  }

  function focus(caret: readonly [number, number]) {
    if (mode === "linear") {
      input.current?.focus({ preventScroll: true });
      input.current?.setSelectionRange(...caret);
    } else if (field.current) {
      field.current.focus();
      field.current.selection = { ranges: [[...caret]] };
    }
  }

  function closeHelp() {
    if (request) focus(request.caret);
    dismiss();
  }

  useLayoutEffect(() => {
    pendingVisualHistory.current = 0;
  }, [mode]);

  useLayoutEffect(() => {
    if (!linearCaret.current || mode !== "linear") return;
    focus(linearCaret.current);
    linearCaret.current = null;
  });

  const showingList = request && !request.help;
  const activeId =
    showingList && request.items.length
      ? `${listId}-${request.active}`
      : undefined;
  useLayoutEffect(() => {
    const editor = mode === "linear" ? input.current : field.current;
    if (!editor) return;
    if (showingList) editor.setAttribute("aria-controls", listId);
    if (activeId) editor.setAttribute("aria-activedescendant", activeId);
    return () => {
      editor.removeAttribute("aria-controls");
      editor.removeAttribute("aria-activedescendant");
    };
  }, [activeId, showingList, mode, field, input, listId]);

  function choose(item: Suggestion, example?: string) {
    if (!request) return;
    const { start, end, query, existingCall } = request.target;
    const variable = item.kind === "variable" || item.kind === "parameter";
    const name =
      item.kind === "unit"
        ? `@${item.name}`
        : variable &&
            (query.startsWith("$") ||
              isUnitName(item.name) ||
              registry.names.has(item.name))
          ? `$${item.name}`
          : item.name;
    const params = !existingCall && !example ? item.parameters : undefined;
    const replacement =
      example ?? (params ? `${name}(${params.join("; ")})` : name);
    if (mode === "linear" && input.current) {
      const source = input.current.value;
      // A name touching a preceding number needs an explicit token boundary.
      const separator =
        /\d$/.test(source.slice(0, start)) && !/^[@$]/.test(replacement)
          ? " "
          : "";
      const updated =
        source.slice(0, start) + separator + replacement + source.slice(end);
      if (updated.length > input.current.maxLength) return;
      const next =
        start +
        separator.length +
        (params ? name.length + 1 : replacement.length);
      linearCaret.current = [next, next + (params?.[0]?.length ?? 0)];
      onLinear(updated);
    } else if (field.current) {
      let latex =
        example || /^[@$]/.test(name)
          ? expressionLatex(example ?? name, undefined, true, registry.names)
          : mathName(name);
      if (item.kind === "builtin" && !example)
        latex = `\\operatorname{${name}}`;
      if (params) {
        const placeholders = params.map(() => "#?").join(";");
        latex =
          name === "sqrt"
            ? `\\sqrt{${placeholders}}`
            : `${latex}\\left(${placeholders}\\right)`;
      }
      focus([start, end]);
      field.current.insert(latex, {
        selectionMode: params ? "placeholder" : "after",
      });
    }
    dismiss();
  }

  function showHelp(context = request) {
    if (!context) return false;
    const kind = context.items[context.active]?.kind;
    if (kind !== "builtin" && kind !== "unit") return false;
    setRequest({ ...context, help: true });
    return true;
  }

  function keys(event: KeyboardEvent<HTMLDivElement>) {
    const { altKey, ctrlKey, metaKey, shiftKey, key, code } = event;
    if (key === "Escape" && mode === "visual" && pendingVisualHistory.current)
      return false;
    if (!altKey && (ctrlKey || metaKey) && !shiftKey && code === "Space") {
      const context = readContext(true);
      if (context) setRequest(context);
      return !!context;
    }
    if (key === "Escape" && request) {
      if (request.help) closeHelp();
      else {
        focus(request.caret);
        dismiss();
      }
      return true;
    }
    if (key === "F1" && !altKey && !ctrlKey && !metaKey && !shiftKey) {
      if (request?.help) return true;
      return showHelp(request ?? readContext(true));
    }
    if (!request || request.help || altKey || ctrlKey || metaKey || shiftKey)
      return false;
    if (key === "ArrowDown" || key === "ArrowUp") {
      const size = request.items.length;
      if (size)
        setRequest({
          ...request,
          active:
            (request.active + (key === "ArrowDown" ? 1 : -1) + size) % size,
        });
      return true;
    }
    if (key === "Enter") {
      if (request.items.length) choose(request.items[request.active]);
      else dismiss();
      return true;
    }
    if (
      ["ArrowLeft", "ArrowRight", "Home", "End", "Tab", "Enter"].includes(key)
    )
      dismiss();
    return false;
  }

  return {
    request,
    listId,
    refresh,
    visualHistory,
    dismiss,
    choose,
    showHelp,
    closeHelp,
    keys,
    open: () => setRequest(readContext(true)),
  };
}
