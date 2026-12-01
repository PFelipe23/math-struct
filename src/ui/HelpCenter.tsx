import { Fragment, useLayoutEffect, useRef, useState, type ReactNode } from "react";
import { BookOpen, ExternalLink, Star } from "lucide-react";
import { isTauri, openNativeWebLink } from "../core/files";
import {
  bookPage, chapterPage, community, HELP_STORAGE, HELP_VERSION, helpTopics, HOME_PAGE, isHelpPage,
  isReadingPage, MAX_PERSONAL_NOTE, readHelpState, releaseNotes, searchHelp, type HelpSearchRow, type HelpState,
} from "../data/help";
import { lessonFor, workbooks } from "../data/workbooks";
import { NavigationDialog } from "./NavigationLinks";
import { helpShortcuts } from "./helpShortcuts";

function loadHelp() {
  try { return readHelpState(localStorage.getItem(HELP_STORAGE)); }
  catch { return readHelpState(null); }
}

const titleFor = new Map([
  ...helpTopics.map((topic) => [topic.id, topic.title] as const),
  ...workbooks.flatMap((book) => [[bookPage(book.id), book.title] as const,
    ...book.chapters.map((lesson) => [chapterPage(lesson.id), lesson.title] as const)]),
]);
const pages = [[HOME_PAGE, "Índice"], ["referencia", "Referências"], ["favoritos", "Favoritos"], ["atalhos", "Atalhos"], ["versoes", "Notas da versão"]] as const;

function LinkOut({ href, children, onError }: { href: string; children: ReactNode; onError: (message: string) => void }) {
  return <a href={href} target="_blank" rel="noopener noreferrer" onClick={(event) => {
    if (!isTauri()) return;
    event.preventDefault();
    void openNativeWebLink(href).catch((error: unknown) => onError(error instanceof Error ? error.message : String(error)));
  }}>{children}</a>;
}

function releaseInline(line: string, onError: (message: string) => void) {
  // The bundled notes use a small Markdown subset. Never insert HTML.
  const parts = line.split(/(`[^`]+`|\*\*[^*]+\*\*|\[[^\]]+\]\(https:\/\/[^\s)]+\))/g);
  return parts.map((part, i) => {
    if (part.startsWith("`") && part.endsWith("`")) return <code key={i}>{part.slice(1, -1)}</code>;
    if (part.startsWith("**") && part.endsWith("**")) return <strong key={i}>{part.slice(2, -2)}</strong>;
    const link = /^\[([^\]]+)\]\((https:\/\/[^\s)]+)\)$/.exec(part);
    return link ? <LinkOut key={i} href={link[2]} onError={onError}>{link[1]}</LinkOut> : part;
  });
}

function ReleaseNotes({ onError }: { onError: (message: string) => void }) {
  const [version, setVersion] = useState(releaseNotes[0]?.version ?? "");
  const notes = releaseNotes.find((release) => release.version === version)?.notes;
  return <>
    <p>Notas publicadas e incluídas neste aplicativo. Não é preciso acessar o GitHub para lê-las.</p>
    <label className="help-field">Versão do aplicativo
      <select value={version} onChange={(e) => setVersion(e.target.value)}>
        {releaseNotes.map((release) => <option key={release.version}>{release.version}</option>)}
      </select>
    </label>
    {notes?.trim().split(/\r?\n\s*\r?\n/).map((block, i) => {
      const lines = block.split(/\r?\n/);
      if (/^#{2,3} /.test(block)) {
        const Tag = block.startsWith("### ") ? "h5" : "h4";
        return <Tag key={i}>{block.replace(/^#+ /, "")}</Tag>;
      }
      if (lines.every((line) => line.startsWith("- ")))
        return <ul key={i}>{lines.map((line, j) => <li key={j}>{releaseInline(line.slice(2), onError)}</li>)}</ul>;
      return <p key={i}>{releaseInline(lines.join(" "), onError)}</p>;
    }) ?? <p>Nenhuma nota de versão incluída.</p>}
  </>;
}

function References({ rows, go }: { rows: readonly HelpSearchRow[]; go: (id: string) => void }) {
  return <div className="help-table-scroll">
    <table className="help-table">
      <thead><tr><th scope="col">Tópico</th><th scope="col">Categoria</th><th scope="col">Referência rápida</th></tr></thead>
      <tbody>{rows.map((row) => <tr key={row.id}>
        <th scope="row"><button type="button" className="text-button" onClick={() => go(row.id)}>{row.title}</button></th>
        <td>{row.kind}</td><td>{row.reference}</td>
      </tr>)}</tbody>
    </table>
  </div>;
}

export interface HelpRequest {
  page?: string;
  diagnostic?: string;
}

export function HelpCenter({ request, onClose, onOpen, onInsert }: {
  request: HelpRequest;
  onClose: () => void;
  onOpen: (book: string, chapter?: string) => void;
  onInsert: (chapter: string) => void;
}) {
  const [saved, setSaved] = useState(loadHelp);
  const [page, setPage] = useState(() => request.page ?? saved.lastPage);
  const [query, setQuery] = useState("");
  const [kind, setKind] = useState("Todos");
  const [trail, setTrail] = useState<string[]>([]);
  const [error, setError] = useState("");
  const [localWarning, setLocalWarning] = useState("");
  const heading = useRef<HTMLHeadingElement>(null);
  const focusTopic = useRef(Boolean(request.page));
  const article = helpTopics.find((topic) => topic.id === page);
  const book = workbooks.find((book) => bookPage(book.id) === page);
  const lesson = page.startsWith("capitulo-") ? lessonFor(page.slice("capitulo-".length)) : undefined;
  const searching = Boolean(query.trim());
  const selectedTitle = searching ? "Resultados da busca" : titleFor.get(page) ?? pages.find(([id]) => id === page)?.[1] ?? "Índice";
  const results = searching ? searchHelp(query).filter((row) => kind === "Todos" || row.kind === kind) : [];
  const favorite = saved.favorites.includes(page);
  const personalNote = saved.notes[page] ?? "";
  const sibling = lesson ? lesson.book.chapters.findIndex((item) => item.id === lesson.lesson.id) : -1;
  const previous = lesson?.book.chapters[sibling - 1], next = lesson?.book.chapters[sibling + 1];
  function persist(value: HelpState) {
    setSaved(value);
    try {
      localStorage.setItem(HELP_STORAGE, JSON.stringify(value));
      setLocalWarning("");
    } catch {
      setLocalWarning("Não foi possível guardar suas alterações neste dispositivo.");
    }
  }
  useLayoutEffect(() => {
    if (focusTopic.current) {
      heading.current?.focus();
      focusTopic.current = false;
    }
  }, [page, searching]);
  useLayoutEffect(() => {
    if (request.page && request.page !== saved.lastPage) persist({ ...saved, lastPage: request.page });
  }, []);
  function go(id: string, remember = true) {
    if (!isHelpPage(id)) return;
    if (remember && page !== id) setTrail((items) => [...items, page]);
    focusTopic.current = true;
    setPage(id);
    setQuery("");
    setError("");
    persist({ ...saved, lastPage: id });
    if (page === id && !searching) {
      heading.current?.focus();
      focusTopic.current = false;
    }
  }
  function back() {
    if (!trail.length) return;
    setTrail(trail.slice(0, -1));
    go(trail.at(-1)!, false);
  }
  function attempt(action: () => void) {
    setError("");
    try { action(); }
    catch (cause) { setError(cause instanceof Error ? cause.message : String(cause)); }
  }
  function exampleActions(chapter: string) {
    const entry = lessonFor(chapter);
    if (!entry) return null;
    return <div className="help-actions">
      <button className="primary" type="button" onClick={() => attempt(() => onInsert(chapter))}>Inserir exemplo na folha</button>
      <button className="outline" type="button" onClick={() => attempt(() => onOpen(entry.book.id, chapter))}>Abrir exemplo como cópia</button>
    </div>;
  }
  return <NavigationDialog className="help-dialog" title="Central de ajuda" onClose={onClose}>
    <p className="help-caption">Disponível offline · Conteúdo v{HELP_VERSION}</p>
    <div className="help-search">
      <label className="help-field">Buscar na ajuda
        <input type="search" autoFocus={!request.page} maxLength={240} placeholder="Ex.: ≥, interpolar ou unidades incompatíveis"
          value={query} onChange={(e) => setQuery(e.target.value)} />
      </label>
      <label className="help-field">Filtrar categoria
        <select value={kind} onChange={(e) => setKind(e.target.value)}>
          {["Todos", "Operador", "Função", "Diagnóstico", "Unidade", "Capítulo"].map((label) => <option key={label}>{label}</option>)}
        </select>
      </label>
    </div>
    <nav className="help-actions help-tabs" aria-label="Seções da ajuda">
      {pages.map(([id, label]) => <button key={id} type="button" aria-current={!searching && page === id ? "page" : undefined}
        onClick={() => { setKind("Todos"); go(id); }}>{label}</button>)}
      {trail.length > 0 && !searching && <button type="button" onClick={back}>Voltar na ajuda</button>}
    </nav>
    <section className="help-content" aria-label={selectedTitle}>
      <h3 ref={heading} tabIndex={-1}>{selectedTitle}</h3>
      {searching ? <>
        <p className="hint" role="status">{results.length} {results.length === 1 ? "tópico encontrado" : "tópicos encontrados"}.</p>
        {results.length > 0 && <References rows={results} go={go} />}
      </> : article ? <>
        {request.diagnostic && request.page === page && <p className="help-diagnostic"><strong>Mensagem na folha</strong> {request.diagnostic}</p>}
        <p>{article.description}</p>
        {article.syntax && <p><code>{article.syntax}</code></p>}
        {article.example && <p>Exemplo de escrita <code>{article.example}</code></p>}
        {article.lesson && <>
          <p>Pratique com <button type="button" className="text-button" onClick={() => go(chapterPage(article.lesson!))}>{lessonFor(article.lesson)?.lesson.title}</button>.</p>
          {exampleActions(article.lesson)}
        </>}
      </> : lesson ? <>
        <p className="hint">Capítulo {sibling + 1} de {lesson.book.chapters.length} · {lesson.book.title}</p>
        <dl className="help-example">
          <dt>Entradas</dt><dd>{lesson.lesson.inputs}</dd>
          <dt>Resultado esperado</dt><dd>{lesson.lesson.expected}</dd>
          <dt>Como conferir</dt><dd>{lesson.lesson.explanation}</dd>
          <dt>Exercício</dt><dd>{lesson.lesson.exercise}</dd>
        </dl>
        {exampleActions(lesson.lesson.id)}
        <nav className="help-actions help-chapters" aria-label="Navegação do caderno">
          {previous && <button type="button" className="outline" onClick={() => go(chapterPage(previous.id))}>Capítulo anterior</button>}
          <button type="button" className="outline" onClick={() => go(bookPage(lesson.book.id))}>Índice do caderno</button>
          {next && <button type="button" className="outline" onClick={() => go(chapterPage(next.id))}>Próximo capítulo</button>}
        </nav>
      </> : book ? <>
        <p>{book.description}</p>
        <h4>Índice do caderno</h4>
        <ol className="help-index">{book.chapters.map((entry) => <li key={entry.id}>
          <button type="button" className="text-button" onClick={() => go(chapterPage(entry.id))}>{entry.title}</button>
        </li>)}</ol>
        <button type="button" className="primary" onClick={() => attempt(() => onOpen(book.id))}>Abrir caderno como cópia</button>
      </> : page === "referencia" ? <>
        <p>Use a busca para filtrar operadores, funções, unidades, diagnósticos e capítulos.</p>
        <References rows={helpTopics.filter((topic) => kind === "Todos" || kind === topic.kind).map((topic) => ({
          id: topic.id, kind: topic.kind, title: topic.title, reference: topic.syntax ?? topic.description, keywords: topic.keywords,
        }))} go={go} />
      </> : page === "favoritos" ? <>
        {saved.favorites.length ? <ul className="help-index">{saved.favorites.map((id) =>
          <li key={id}><button type="button" className="text-button" onClick={() => go(id)}>{titleFor.get(id)}</button></li>,
        )}</ul> : <p>Nenhum favorito. Abra um tópico ou capítulo e marque-o para voltar depois.</p>}
      </> : page === "versoes" ? <ReleaseNotes onError={setError} /> : page === "atalhos" ? <>
        <p>O cálculo segue de cima para baixo e, na mesma linha, da esquerda para a direita.</p>
        <dl className="shortcuts">{helpShortcuts.map(([key, label]) => <div key={key}><dt>{label}</dt><dd><kbd>{key}</kbd></dd></div>)}</dl>
      </> : <>
        <p>Consulte operadores e mensagens de erro ou pratique com exemplos que você pode copiar e editar.</p>
        <h4>Cadernos temáticos</h4>
        <div className="help-books">{workbooks.map((book) => <button type="button" className="outline" key={book.id} onClick={() => go(bookPage(book.id))}>
          <BookOpen size={18} aria-hidden="true" /><span><strong>{book.title}</strong><small>{book.description}</small></span>
        </button>)}</div>
      </>}
      {!searching && isReadingPage(page) && <div className="help-personal">
        <button className="outline" type="button" aria-pressed={favorite}
          onClick={() => persist({ ...saved, favorites: favorite ? saved.favorites.filter((id) => id !== page) : [...saved.favorites, page] })}>
          <Star size={14} aria-hidden="true" />{favorite ? "Remover dos favoritos" : "Adicionar aos favoritos"}
        </button>
        <label className="help-field">Anotação pessoal
          <textarea value={personalNote} maxLength={MAX_PERSONAL_NOTE} rows={3}
            onChange={(e) => {
              const notes = { ...saved.notes }, text = e.target.value;
              if (text) notes[page] = text;
              else delete notes[page];
              persist({ ...saved, notes });
            }} />
        </label>
        <p className="hint">Favoritos e anotações ficam neste dispositivo e não são gravados na memória de cálculo.</p>
      </div>}
    </section>
    {localWarning && <p role="status" className="hint">{localWarning}</p>}
    {error && <p role="alert" className="error">{error}</p>}
    <footer className="help-community" aria-label="Suporte e contribuição">
      <span>Suporte e contribuição · requer conexão</span>
      {community.map((item) => <Fragment key={item.url}>
        <LinkOut href={item.url} onError={setError}>{item.title} <ExternalLink size={12} aria-hidden="true" /></LinkOut>
      </Fragment>)}
    </footer>
  </NavigationDialog>;
}
