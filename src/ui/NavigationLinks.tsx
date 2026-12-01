import { useEffect, useId, useLayoutEffect, useRef, useState, type ReactNode } from "react";
import { ArrowUpRight, Link, MapPin, TriangleAlert, X } from "lucide-react";
import { LINE_BREAK, noteText, uid, type Block, type Note } from "../core/model";
import {
  MAX_ANCHOR_NAME, MAX_LINK_DESTINATION, MAX_LINK_LABEL, MAX_LINKS_PER_REGION,
  inlineLinks, replacementFileName, validInlineText, webDestination, worksheetLinkPath,
  type NavigationDestination, type NavigationLink,
} from "../core/navigation";

export type LinkStatus = { target: string; broken?: string };
export type LinkStatusFor = (region: Block, link: NavigationLink) => LinkStatus;
export type LinkAction = (regionId: string, linkId: string) => void;

export function LinkButton({ block, link, status, onFollow, inline }: {
  block: Block;
  link: NavigationLink;
  status: LinkStatus;
  onFollow: LinkAction;
  inline?: boolean;
}) {
  const text = inline ? link.inlineText! : link.label;
  return <button type="button"
    className={inline ? "note-link" : "region-link"}
    data-navigation-link={link.id}
    title={status.broken || status.target}
    aria-label={status.broken ? `${text}. Vínculo rompido. Reparar vínculo` : undefined}
    onClick={(e) => { e.stopPropagation(); onFollow(block.id, link.id); }}
  >
    {!inline && <ArrowUpRight size={14} aria-hidden="true" />}
    <span>{text}</span>
    {status.broken && inline && <TriangleAlert className="note-link-warning" size={12} aria-hidden="true" />}
    {status.broken && !inline && <small>Vínculo rompido</small>}
  </button>;
}

export function NoteContent({ block, placed, lookup, onFollow }: {
  block: Note;
  placed: ReturnType<typeof inlineLinks>;
  lookup?: LinkStatusFor;
  onFollow?: LinkAction;
}) {
  let offset = 0;
  return noteText(block.text).split("\n").map((part, i) => {
    const Tag = block.style === "heading" ? "h2" : "p";
    const here = placed.filter((range) => range.start >= offset && range.end <= offset + part.length);
    const nodes: ReactNode[] = [];
    let cursor = 0;
    if (lookup && onFollow)
      for (const range of here) {
        nodes.push(part.slice(cursor, range.start - offset).replaceAll(LINE_BREAK, "\n"));
        nodes.push(<LinkButton key={range.link.id} block={block} link={range.link} inline
          status={lookup(block, range.link)} onFollow={onFollow} />);
        cursor = range.end - offset;
      }
    nodes.push(part.slice(cursor).replaceAll(LINE_BREAK, "\n"));
    offset += part.length + 1;
    return <Tag key={i} data-paragraph>
      {nodes}
      {(!part || part.endsWith(LINE_BREAK)) && <br />}
    </Tag>;
  });
}

export function NavigationInspector({ block, blocks, status, onAnchor, onEdit, onRemove }: {
  block: Block;
  blocks: readonly Block[];
  status: LinkStatusFor;
  onAnchor: (name: string) => void;
  onEdit: (id?: string) => void;
  onRemove: (id: string) => void;
}) {
  const [name, setName] = useState(block.anchor ?? "");
  const [error, setError] = useState("");
  useEffect(() => { setName(block.anchor ?? ""); setError(""); }, [block.id, block.anchor]);
  const links = block.links ?? [];
  const placed = block.kind === "text" ? new Set(inlineLinks(noteText(block.text), links).map((entry) => entry.link.id)) : new Set<string>();
  return <details className="navigation-settings">
    <summary>Âncora e navegação</summary>
    <form onSubmit={(e) => {
      e.preventDefault();
      try { onAnchor(name); setError(""); } catch (cause) { setError(message(cause)); }
    }}>
      <label>Nome da âncora<input value={name} maxLength={MAX_ANCHOR_NAME}
        placeholder="Ex.: Derivação do momento" onChange={(e) => setName(e.target.value)} /></label>
      <div className="navigation-actions">
        <button type="submit">Salvar âncora</button>
        {block.anchor && <button type="button" onClick={() => { onAnchor(""); setName(""); }}>Remover âncora</button>}
      </div>
      {error && <p className="error" role="alert">{error}</p>}
    </form>
    <p className="hint">Vínculos de navegação levam a outra posição ou endereço. Não são resultados vinculados.</p>
    {links.map((link) => {
      const state = status(block, link);
      return <div className="navigation-list-item" key={link.id}>
        <strong>{link.label}</strong>
        <small>{state.target}</small>
        {state.broken && <span className="error">Vínculo rompido. {state.broken}</span>}
        {link.inlineText && !placed.has(link.id) && <small>Trecho não localizado sem ambiguidade. O vínculo aparece abaixo da região.</small>}
        <div className="navigation-actions">
          <button type="button" aria-label={`Editar vínculo de navegação ${link.label}`} onClick={() => onEdit(link.id)}>
            {state.broken ? "Reparar vínculo" : "Editar vínculo"}
          </button>
          <button type="button" aria-label={`Remover vínculo de navegação ${link.label}`} onClick={() => onRemove(link.id)}>Remover</button>
        </div>
      </div>;
    })}
    <button type="button" disabled={links.length >= MAX_LINKS_PER_REGION} onClick={() => onEdit()}>
      <Link size={14} aria-hidden="true" /> Adicionar vínculo de navegação
    </button>
    {!blocks.some((b) => b.anchor) && <p className="hint">Nomeie uma âncora para vincular outra região da folha.</p>}
  </details>;
}

function message(cause: unknown) {
  return cause instanceof Error ? cause.message : String(cause);
}

export function NavigationDialog({ title, onClose, children }: {
  title: string; onClose: () => void; children: ReactNode;
}) {
  const id = useId();
  const dialog = useRef<HTMLDialogElement>(null);
  useLayoutEffect(() => {
    const node = dialog.current!;
    node.showModal();
    return () => { if (node.open) node.close(); };
  }, []);
  return <dialog ref={dialog} className="dialog navigation-dialog" aria-labelledby={id}
    onCancel={(e) => { e.preventDefault(); onClose(); }}>
    <div className="dialog-title">
      <h2 id={id}>{title}</h2>
      <button type="button" aria-label="Fechar" onClick={onClose}><X size={18} /></button>
    </div>
    {children}
  </dialog>;
}

export function LinkEditor({ block, link, anchors, initialText, onPick, onClose, onSave }: {
  block: Block;
  link?: NavigationLink;
  anchors: readonly Block[];
  initialText?: string;
  onPick?: () => Promise<string | null>;
  onClose: () => void;
  onSave: (link: NavigationLink) => void;
}) {
  const current = link?.destination;
  const [kind, setKind] = useState<NavigationDestination["kind"]>(current?.kind ?? "anchor");
  const [label, setLabel] = useState(link?.label ?? initialText ?? "");
  const [inlineText, setInlineText] = useState(link?.inlineText ?? initialText ?? "");
  const [anchor, setAnchor] = useState(current?.kind === "anchor" ? current.regionId : "");
  const [path, setPath] = useState(current?.kind === "file" ? current.path : "");
  const [url, setUrl] = useState(current?.kind === "web" ? current.url : "");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const input = useRef<HTMLInputElement>(null);
  async function pick() {
    if (!onPick) { input.current?.click(); return; }
    setBusy(true);
    try {
      const selected = await onPick();
      if (selected) { setPath(selected); setError(""); }
    } catch (cause) { setError(message(cause)); }
    finally { setBusy(false); }
  }
  return <NavigationDialog title={link ? "Editar vínculo de navegação" : "Novo vínculo de navegação"} onClose={onClose}>
    <form className="navigation-form" onSubmit={(e) => {
      e.preventDefault();
      if (busy) return;
      try {
        if (!label.trim()) throw new Error("Informe o rótulo do vínculo.");
        const selected = anchors.find((b) => b.id === anchor);
        let destination: NavigationDestination;
        if (kind === "anchor") {
          if (!selected?.anchor) throw new Error("Escolha uma âncora da folha.");
          destination = { kind, regionId: selected.id, hint: selected.anchor };
        } else if (kind === "file") destination = { kind, path: worksheetLinkPath(path) };
        else destination = { kind, url: webDestination(url) };
        const next: NavigationLink = {
          id: link?.id ?? uid(), label: label.trim(), destination,
          ...(inlineText.trim() ? { inlineText } : {}),
        };
        if (next.inlineText && (block.kind !== "text" || !validInlineText(inlineText) ||
            !inlineLinks(noteText(block.text), [...(block.links ?? []).filter((other) => other.id !== next.id), next])
              .some((placed) => placed.link.id === next.id)))
          throw new Error("O trecho deve ocorrer uma única vez no texto e não sobrepor outro vínculo.");
        onSave(next);
      } catch (cause) { setError(message(cause)); }
    }}>
      <label>Rótulo do vínculo<input autoFocus value={label} maxLength={MAX_LINK_LABEL}
        onChange={(e) => setLabel(e.target.value)} /></label>
      {block.kind === "text" && <label>Trecho no texto (opcional)<input value={inlineText}
        maxLength={MAX_LINK_LABEL} onChange={(e) => setInlineText(e.target.value)}
        placeholder="Deixe vazio para exibir abaixo da região" /></label>}
      <label>Tipo de destino<select value={kind} onChange={(e) => {
        setKind(e.target.value as NavigationDestination["kind"]); setError("");
      }}>
        <option value="anchor">Âncora nesta memória</option>
        <option value="file">Outra memória (.mathstruct)</option>
        <option value="web">Endereço web</option>
      </select></label>
      {kind === "anchor" && <label>Âncora de destino<select value={anchor} onChange={(e) => setAnchor(e.target.value)}>
        <option value="">Selecione uma âncora</option>
        {anchor && !anchors.some((b) => b.id === anchor) && <option value={anchor} disabled>Âncora não encontrada</option>}
        {anchors.map((b) => <option key={b.id} value={b.id}>{b.anchor}</option>)}
      </select></label>}
      {kind === "file" && <>
        <label>Caminho relativo<input value={path} maxLength={MAX_LINK_DESTINATION}
          placeholder="Ex.: anexos/derivação.mathstruct" onChange={(e) => setPath(e.target.value)} /></label>
        <button type="button" disabled={busy} onClick={() => void pick()}>Escolher arquivo de destino</button>
        {!onPick && <input ref={input} type="file" accept=".mathstruct" className="hidden"
          aria-label="Arquivo para reparar vínculo"
          onChange={(e) => {
            const selected = e.target.files?.[0];
            if (selected) try { setPath(replacementFileName(path, selected.name)); setError(""); }
            catch (cause) { setError(message(cause)); }
            e.target.value = "";
          }} />}
        <p className="hint">O caminho parte da pasta da memória que contém este vínculo.</p>
      </>}
      {kind === "web" && <label>Endereço HTTP ou HTTPS<input value={url} maxLength={MAX_LINK_DESTINATION}
        onChange={(e) => setUrl(e.target.value)} placeholder="https://…" /></label>}
      {error && <p className="error" role="alert">{error}</p>}
      <div className="dialog-actions">
        <button type="button" onClick={onClose}>Cancelar</button>
        <button className="primary" type="submit" disabled={busy}>Salvar vínculo</button>
      </div>
    </form>
  </NavigationDialog>;
}

export function AnchorBadge({ name }: { name: string }) {
  return <span className="anchor-badge"><MapPin size={13} aria-hidden="true" /> Âncora · {name}</span>;
}
