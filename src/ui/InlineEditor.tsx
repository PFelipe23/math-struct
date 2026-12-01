import {
  useImperativeHandle,
  useLayoutEffect,
  useRef,
  useState,
  type KeyboardEvent,
  type ReactNode,
  type Ref,
} from "react";
import { Bold, Check, Italic, Link, Underline, X } from "lucide-react";
import { LINE_BREAK, noteText, type Block, type Note } from "../core/model";
import { validInlineText } from "../core/navigation";
import {
  MAX_NOTE_LENGTH, paragraphStyles, paragraphsAt, reflowNoteFormat, resolveParagraph,
  toggleMark, withParagraphFormat, type ListKind, type Mark, type NoteFormat,
  type ParagraphFormat, type TextAlign, type WorksheetStyles,
} from "../core/textFormat";
import { NoteContent } from "./NavigationLinks";

export type EditField = "source" | "text" | "label";
export interface EditTarget {
  id: string;
  field: EditField;
  linear?: boolean;
  range?: [number, number];
}
export interface EditorDraft {
  source?: string;
  sourceFormat?: "latex";
  label?: string;
  text?: string;
  style?: Note["style"];
  formatting?: NoteFormat;
}
export interface EditorHandle {
  apply: (restoreFocus?: boolean) => boolean;
}
export interface EditorActions {
  editorRef: Ref<EditorHandle>;
  onApply: (patch: EditorDraft, restoreFocus: boolean) => void;
  onCancel: () => void;
  onNext?: (linear: boolean) => void;
}

export function EditorFrame({
  name,
  children,
  tools,
  read,
  notice,
  recovery,
  multiline = false,
  ready = true,
  toggleNotation,
  continueEditing,
  onEditorKeyDown,
  editorRef,
  onApply,
  onCancel,
}: EditorActions & {
  name: string;
  children: ReactNode;
  tools?: ReactNode;
  read: () => EditorDraft;
  notice?: string;
  recovery?: ReactNode;
  multiline?: boolean;
  ready?: boolean;
  toggleNotation?: () => void;
  continueEditing?: () => void;
  onEditorKeyDown?: (event: KeyboardEvent<HTMLDivElement>) => boolean;
}) {
  const [error, setError] = useState("");
  const frame = useRef<HTMLDivElement>(null);
  function apply(restoreFocus = true) {
    if (!ready) return false;
    try {
      onApply(read(), restoreFocus);
      return true;
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : String(cause));
      frame.current
        ?.querySelector<HTMLElement>("math-field, input, textarea")
        ?.focus({ preventScroll: true });
      return false;
    }
  }
  useImperativeHandle(editorRef, () => ({ apply }));
  return (
    <div
      ref={frame}
      role="group"
      aria-label={name}
      className="inline-editor"
      onInputCapture={() => {
        if (error) setError("");
      }}
      onPointerDown={(e) => e.stopPropagation()}
      onClick={(e) => e.stopPropagation()}
      onDoubleClick={(e) => e.stopPropagation()}
      onKeyDownCapture={(e) => {
        if (e.nativeEvent.isComposing || e.nativeEvent.keyCode === 229) return;
        if (onEditorKeyDown?.(e)) {
          e.preventDefault();
          e.stopPropagation();
          return;
        }
        if (
          toggleNotation &&
          e.altKey &&
          !e.ctrlKey &&
          !e.metaKey &&
          !e.shiftKey &&
          e.code === "KeyM"
        ) {
          e.preventDefault();
          e.stopPropagation();
          if (!e.repeat) toggleNotation();
        } else if (e.key === "Escape") {
          e.preventDefault();
          e.stopPropagation();
          onCancel();
        } else if (
          e.key === "Enter" &&
          (e.target as HTMLElement).closest("math-field, input, textarea") &&
          (!multiline || e.ctrlKey || e.metaKey)
        ) {
          e.preventDefault();
          e.stopPropagation();
          if (
            continueEditing &&
            e.shiftKey &&
            !e.ctrlKey &&
            !e.metaKey &&
            !e.altKey
          ) {
            if (!e.repeat && apply(false)) continueEditing();
          } else apply();
        }
      }}
    >
      {children}
      {(error || notice) && (
        <div className="error" role="alert">
          {notice || error}
          {recovery}
        </div>
      )}
      <div className="inline-tools">
        {tools}
        <button
          type="button"
          className="apply-edit"
          aria-label="Aplicar"
          title="Aplicar (Ctrl/⌘+Enter)"
          disabled={!ready}
          onClick={() => apply()}
        >
          <Check size={15} />
        </button>
        <button
          type="button"
          aria-label="Cancelar"
          title="Cancelar (Esc)"
          onClick={onCancel}
        >
          <X size={15} />
        </button>
      </div>
    </div>
  );
}

// Textareas use LF for a paragraph. Keep a manual line break as one UTF-16 code
// unit too, so the native selection offsets remain valid throughout editing.
export function manualLineBreak(
  e: KeyboardEvent<HTMLTextAreaElement>,
  change: (value: string) => void,
) {
  if (
    e.key !== "Enter" ||
    !e.shiftKey ||
    e.ctrlKey ||
    e.metaKey ||
    e.altKey ||
    e.nativeEvent.isComposing ||
    e.nativeEvent.keyCode === 229
  )
    return;
  e.preventDefault();
  const field = e.currentTarget;
  if (
    field.value.length - (field.selectionEnd - field.selectionStart) >=
    field.maxLength
  )
    return;
  // Native insertion participates in the textarea's own undo stack.
  if (document.execCommand?.("insertText", false, LINE_BREAK)) return;
  field.setRangeText(
    LINE_BREAK,
    field.selectionStart,
    field.selectionEnd,
    "end",
  );
  change(field.value);
}

export interface ActiveEditor extends EditorActions {
  target: EditTarget;
  values: EditorDraft;
  onDraft: (values: EditorDraft) => void;
  onLinkText?: (regionId: string, text?: string) => void;
}
export function TextEditor({
  target,
  block,
  values,
  onDraft,
  onLinkText,
  styles,
  ...actions
}: ActiveEditor & { block: Block; styles?: WorksheetStyles }) {
  const note =
    block.kind === "text" && target.field === "text" ? block : undefined;
  const value = note
    ? noteText(values.text ?? note.text)
    : (values.label ?? block.label);
  const style = values.style ?? note?.style ?? "body";
  const formatting = Object.hasOwn(values, "formatting") ? values.formatting : note?.formatting;
  const field = useRef<HTMLInputElement | HTMLTextAreaElement | null>(null);
  const [selection, setSelection] = useState<[number, number]>([value.length, value.length]);
  const lastSelection = useRef(selection);
  const beforeInput = useRef<[number, number] | undefined>(undefined);
  const pending = useRef<[number, number] | null>(null);
  type Entry = { text: string; formatting?: NoteFormat; range: [number, number] };
  const history = useRef<{ past: Entry[]; future: Entry[] }>({ past: [], future: [] });
  const definitions = paragraphStyles(styles);
  const indexes = paragraphsAt(value, selection[0], selection[1]);
  const current = formatting?.paragraphs?.find((p) => p.index === indexes[0]);
  const look = resolveParagraph(style, current, styles);
  const range = (): [number, number] => [
    field.current?.selectionStart ?? lastSelection.current[0],
    field.current?.selectionEnd ?? lastSelection.current[1],
  ];
  function remember(next = range()) {
    lastSelection.current = next;
    setSelection((prev) => prev[0] === next[0] && prev[1] === next[1] ? prev : next);
  }
  function restore(next: [number, number]) {
    const input = field.current;
    input?.focus({ preventScroll: true });
    input?.setSelectionRange(next[0], next[1]);
    remember(next);
  }
  function change(text: string, format: NoteFormat | undefined, desired?: [number, number],
    previous = lastSelection.current) {
    if (text === value && format === formatting) {
      if (desired) restore(desired);
      return;
    }
    const h = history.current;
    h.past = [...h.past.slice(-79), { text: value, formatting, range: previous }];
    h.future = [];
    pending.current = desired ?? null;
    onDraft({ text, style, formatting: format });
  }
  function historyStep(redo: boolean) {
    const h = history.current;
    const entry = (redo ? h.future : h.past).pop();
    if (!entry) return;
    (redo ? h.past : h.future).push({ text: value, formatting, range: range() });
    pending.current = entry.range;
    onDraft({ text: entry.text, style, formatting: entry.formatting });
  }
  function readText(text: string) {
    const previous = beforeInput.current ?? lastSelection.current;
    beforeInput.current = undefined;
    const next = noteText(text);
    change(next, reflowNoteFormat(value, next, formatting, previous), undefined, previous);
    remember();
  }
  function insert(text: string) {
    const [start, end] = range();
    const next = value.slice(0, start) + text + value.slice(end);
    if (next.length > MAX_NOTE_LENGTH) return;
    const caret: [number, number] = [start + text.length, start + text.length];
    change(next, reflowNoteFormat(value, next, formatting, [start, end]), caret, [start, end]);
  }
  function paragraph(patch: Partial<Omit<ParagraphFormat, "index">>) {
    const selected = range();
    change(value, withParagraphFormat(formatting, paragraphsAt(value, ...selected), patch), selected, selected);
  }
  function mark(key: Mark) {
    const [start, end] = range();
    if (start === end) return;
    const base = new Map(formatting?.paragraphs?.map((p) => [p.index, p]));
    const positions: boolean[] = [];
    let offset = 0;
    for (const [index, part] of value.split("\n").entries()) {
      const active = resolveParagraph(style, base.get(index), styles)[key];
      for (let n = 0; n <= part.length; n++) positions[offset++] = active;
    }
    change(value, toggleMark(value, formatting, start, end, key, (at) => positions[at] ?? false),
      [start, end], [start, end]);
  }
  function linkSelection() {
    const input = field.current;
    const text = input?.value.slice(input.selectionStart ?? 0, input.selectionEnd ?? 0).trim();
    if (text && validInlineText(text)) onLinkText?.(block.id, text);
    else onLinkText?.(block.id);
  }
  useLayoutEffect(() => {
    const length = field.current?.value.length ?? 0;
    restore(target.range ?? [length, length]);
  }, [target]);
  useLayoutEffect(() => {
    if (!pending.current) return;
    const saved = pending.current;
    pending.current = null;
    restore(saved);
  }, [values]);

  return (
    <EditorFrame
      {...actions}
      name={note ? "Editor de texto" : "Editor de rótulo"}
      multiline={!!note}
      read={() => (note ? { text: value, style, formatting } : { label: value })}
      onEditorKeyDown={(e) => {
        if (!note || e.target !== field.current) return false;
        const control = e.ctrlKey || e.metaKey, key = e.key.toLowerCase();
        beforeInput.current = range();
        if (control && !e.altKey) {
          if (key === "k" && onLinkText) { linkSelection(); return true; }
          if (key === "z" || key === "y") { historyStep(key === "y" || e.shiftKey); return true; }
          if (key === "b" || key === "i" || key === "u") {
            mark(key === "b" ? "bold" : key === "i" ? "italic" : "underline"); return true;
          }
        }
        if ((key === "enter" && e.shiftKey && !e.altKey && !control) ||
          (e.altKey && !control && !e.shiftKey && e.code === "KeyT")) {
          insert(key === "enter" ? LINE_BREAK : "\t");
          return true;
        }
        return false;
      }}
      tools={
        note && onLinkText && <button type="button" onClick={linkSelection} title="Vincular trecho (Ctrl/⌘+K)">
          <Link size={14} aria-hidden="true" /> Vincular trecho
        </button>
      }
    >
      {note ? (
        <>
        <div className="note-toolbar" role="group" aria-label="Formatação do texto">
          <select aria-label="Estilo do texto na folha" value={current?.styleId ?? (style === "heading" ? "heading" : "")}
            onChange={(e) => paragraph({ styleId: e.target.value || undefined })}>
            <option value="">Padrão da região</option>
            {definitions.map((definition) => <option key={definition.id} value={definition.id}>{definition.name}</option>)}
          </select>
          {([["bold", "Negrito", Bold], ["italic", "Itálico", Italic], ["underline", "Sublinhado", Underline]] as const)
            .map(([key, label, Icon]) => {
              const [start, end] = selection;
              const explicit = formatting?.marks?.find((span) => span.start <= start && start < span.end);
              const active = explicit?.[key] ?? look[key];
              return <button key={key} type="button" aria-label={label} title={label}
                disabled={start === end} aria-pressed={active} onClick={() => mark(key)}><Icon size={14} /></button>;
            })}
          <select aria-label="Lista do parágrafo" value={current?.list ?? ""}
            onChange={(e) => paragraph({ list: (e.target.value || undefined) as ListKind | undefined })}>
            <option value="">Sem lista</option><option value="bullet">Lista com marcadores</option><option value="number">Lista numerada</option>
          </select>
          <select aria-label="Alinhamento do parágrafo" value={look.align}
            onChange={(e) => paragraph({ local: { align: e.target.value as TextAlign } })}>
            <option value="left">À esquerda</option><option value="center">Centralizado</option>
            <option value="right">À direita</option><option value="justify">Justificado</option>
          </select>
          <label>Recuo (px)<input type="number" min={0} max={120} value={look.indent} onChange={(e) => {
              const indent = e.target.valueAsNumber;
              if (indent >= 0 && indent <= 120 && indent !== look.indent) {
                const selected = range();
                change(value, withParagraphFormat(formatting, paragraphsAt(value, ...selected), { local: { indent } }));
              }
          }} /></label>
          <label>Tabulação (espaços)<input type="number" min={1} max={12} value={look.tabSize} onChange={(e) => {
            const tabSize = e.target.valueAsNumber, selected = range();
            if (Number.isInteger(tabSize) && tabSize >= 1 && tabSize <= 12)
              change(value, withParagraphFormat(formatting, paragraphsAt(value, ...selected), { local: { tabSize } }));
          }} /></label>
          <button type="button" onClick={() => insert("\t")} title="Inserir tabulação (Alt+T)">Inserir tabulação</button>
          {current?.local && <button type="button" onClick={() => paragraph({ local: undefined })}>Herdar estilo</button>}
        </div>
        <textarea
          ref={(el) => {
            field.current = el;
          }}
          aria-label="Texto na folha"
          className="note-input"
          rows={Math.min(
            10,
            Math.max(2, noteText(value).split(/[\n\u2028]/).length),
          )}
          maxLength={MAX_NOTE_LENGTH}
          style={{ tabSize: look.tabSize }}
          value={value}
          onSelect={() => remember()}
          onBeforeInput={() => { beforeInput.current = range(); }}
          onPaste={() => { beforeInput.current = range(); }}
          onCut={() => { beforeInput.current = range(); }}
          onChange={(e) => readText(e.target.value)}
        />
        {(formatting || styles?.paragraphs?.length || styles?.paragraphDefault) &&
          <div className="note note-format-preview" aria-hidden="true">
            <NoteContent block={{ ...note, text: value, style, formatting }} styles={styles} />
          </div>}
        </>
      ) : (
        <input
          ref={(el) => {
            field.current = el;
          }}
          aria-label="Rótulo na folha"
          className="label-input"
          maxLength={180}
          value={value}
          onChange={(e) => onDraft({ label: e.target.value })}
        />
      )}
    </EditorFrame>
  );
}

// Capture the browser's word selection before replacing the displayed note or label.
// DOM ranges omit the paragraph boundary between siblings. The stored text includes it.
export function textRange(field: HTMLElement): [number, number] | undefined {
  const selection = field.ownerDocument.getSelection();
  if (!selection?.rangeCount) return;
  const range = selection.getRangeAt(0);
  if (
    !field.contains(range.startContainer) ||
    !field.contains(range.endContainer)
  )
    return;
  function offset(node: Node, index: number) {
    const part = (node instanceof Element ? node : node.parentElement)?.closest(
      "[data-paragraph]",
    );
    const prefix = field.ownerDocument.createRange();
    prefix.selectNodeContents(part ?? field);
    prefix.setEnd(node, index);
    let length = prefix.toString().length;
    const paragraphStart = part?.getAttribute("data-text-start");
    if (paragraphStart !== undefined && paragraphStart !== null) return length + Number(paragraphStart);
    for (
      let prev = part?.previousElementSibling;
      prev;
      prev = prev.previousElementSibling
    )
      length += (prev.textContent?.length ?? 0) + 1;
    return length;
  }
  return [
    offset(range.startContainer, range.startOffset),
    offset(range.endContainer, range.endOffset),
  ];
}
