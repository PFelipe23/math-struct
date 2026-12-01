import {
  useImperativeHandle,
  useLayoutEffect,
  useRef,
  useState,
  type KeyboardEvent,
  type ReactNode,
  type Ref,
} from "react";
import { Check, Link, X } from "lucide-react";
import { LINE_BREAK, noteText, type Block, type Note } from "../core/model";
import { validInlineText } from "../core/navigation";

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
  ...actions
}: ActiveEditor & { block: Block }) {
  const note =
    block.kind === "text" && target.field === "text" ? block : undefined;
  const value = note
    ? (values.text ?? note.text)
    : (values.label ?? block.label);
  const style = values.style ?? note?.style ?? "body";
  function setValue(text: string) {
    onDraft(note ? { text, style } : { label: text });
  }
  const field = useRef<HTMLInputElement | HTMLTextAreaElement | null>(null);
  function linkSelection() {
    const input = field.current;
    const text = input?.value.slice(input.selectionStart ?? 0, input.selectionEnd ?? 0).trim();
    if (text && validInlineText(text)) onLinkText?.(block.id, text);
    else onLinkText?.(block.id);
  }
  useLayoutEffect(() => {
    const input = field.current;
    if (!input) return;
    input.focus({ preventScroll: true });
    const range = target.range ?? [input.value.length, input.value.length];
    input.setSelectionRange(range[0], range[1]);
  }, [target]);

  return (
    <EditorFrame
      {...actions}
      name={note ? "Editor de texto" : "Editor de rótulo"}
      multiline={!!note}
      read={() => (note ? { text: value, style } : { label: value })}
      onEditorKeyDown={(e) => {
        if (!note || !onLinkText || !(e.ctrlKey || e.metaKey) || e.altKey || e.key.toLowerCase() !== "k") return false;
        linkSelection();
        return true;
      }}
      tools={
        note && (
          <><select
            aria-label="Estilo do texto na folha"
            value={style}
            onChange={(e) => {
              onDraft({ text: value, style: e.target.value as Note["style"] });
              field.current?.focus({ preventScroll: true });
            }}
          >
            <option value="body">Texto</option>
            <option value="heading">Título de seção</option>
          </select>
          {onLinkText && <button type="button" onClick={linkSelection} title="Vincular trecho (Ctrl/⌘+K)">
            <Link size={14} aria-hidden="true" /> Vincular trecho
          </button>}</>
        )
      }
    >
      {note ? (
        <textarea
          ref={(el) => {
            field.current = el;
          }}
          aria-label="Texto na folha"
          className={
            style === "heading" ? "note-input heading-input" : "note-input"
          }
          rows={Math.min(
            10,
            Math.max(2, noteText(value).split(/[\n\u2028]/).length),
          )}
          maxLength={4000}
          value={value}
          onChange={(e) => setValue(e.target.value)}
          onKeyDown={(e) => manualLineBreak(e, setValue)}
        />
      ) : (
        <input
          ref={(el) => {
            field.current = el;
          }}
          aria-label="Rótulo na folha"
          className="label-input"
          maxLength={180}
          value={value}
          onChange={(e) => setValue(e.target.value)}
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
