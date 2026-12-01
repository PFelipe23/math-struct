import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useReducer,
  useState,
  useMemo,
  useRef,
} from "react";
import { deserialize, serialize } from "../core/file";
import { type Worksheet } from "../core/model";
import { beam } from "../data/examples";
import {
  ACTIVE_DOCUMENT_KEY,
  LEGACY_DRAFT_KEYS,
  DraftRepository,
  draftError,
  type DraftCatalog,
} from "../core/drafts";
function legacyDraft() {
  for (const key of LEGACY_DRAFT_KEYS) {
    try {
      const data = localStorage.getItem(key);
      if (data) return deserialize(data);
    } catch {
      /* Try the next legacy key. */
    }
  }
  return null;
}
export type History = {
  doc: Worksheet;
  past: Worksheet[];
  future: Worksheet[];
  group?: string;
};
type Action =
  | { type: "edit"; change: (d: Worksheet) => Worksheet; group?: string }
  | { type: "reset"; doc: Worksheet; restore?: History }
  | { type: "saveAs"; source: Worksheet; copy: Worksheet }
  | { type: "undo" | "redo" | "end" };
function reduce(s: History, a: Action): History {
  if (a.type === "reset") return a.restore
    ? { ...a.restore, doc: a.doc, group: undefined }
    : { doc: a.doc, past: [], future: [] };
  if (a.type === "saveAs") {
    // Earlier edits and edits made while the save dialog was open belong to the new file.
    const reidentify = (d: Worksheet) =>
      d === a.source ? a.copy : { ...d, documentId: a.copy.documentId };
    return {
      ...s,
      doc: reidentify(s.doc),
      past: s.past.map(reidentify),
      future: s.future.map(reidentify),
    };
  }
  if (a.type === "end") return s.group ? { ...s, group: undefined } : s;
  if (a.type === "undo")
    return s.past.length
      ? {
          doc: s.past.at(-1)!,
          past: s.past.slice(0, -1),
          future: [s.doc, ...s.future],
        }
      : s;
  if (a.type === "redo")
    return s.future.length
      ? {
          doc: s.future[0],
          past: [...s.past, s.doc],
          future: s.future.slice(1),
        }
      : s;
  if (a.type === "edit") {
    const doc = a.change(s.doc);
    if (doc === s.doc) return s;
    return {
      doc,
      past:
        a.group && a.group === s.group ? s.past : [...s.past.slice(-79), s.doc],
      future: [],
      group: a.group,
    };
  }
  return s;
}
function initial(): History {
  return { doc: legacyDraft() ?? beam(), past: [], future: [] };
}
export function useDocument() {
  const [history, rawDispatch] = useReducer(reduce, undefined, initial);
  const [draftStatus, setDraftStatus] = useState("Abrindo rascunhos locais…");
  const [ready, setReady] = useState(false);
  const [catalog, setCatalog] = useState<DraftCatalog>({
    documents: [],
    revisions: [],
  });
  const [recoveryOpen, setRecoveryOpen] = useState(false);
  const [warning, setWarning] = useState("");
  const repository = useMemo(() => new DraftRepository(), []);
  const writer = useRef(crypto.randomUUID());
  const heads = useRef(new Map<string, number | null>());
  const paused = useRef(new Set<string>());
  const written = useRef(new Map<string, string>());
  const latest = useRef(history.doc);
  const activity = useRef(0);
  const queue = useRef(Promise.resolve());
  const flushPending = useRef<(() => void) | null>(null);
  const channel = useRef<BroadcastChannel | null>(null);
  latest.current = history.doc;
  const refresh = useCallback(async () => {
    const next = await repository.list();
    setCatalog(next);
    return next;
  }, [repository]);
  useEffect(() => {
    let active = true;
    void (async () => {
      let migrationError = false;
      for (const key of [...LEGACY_DRAFT_KEYS].reverse()) {
        let data: string | null = null;
        try {
          data = localStorage.getItem(key);
        } catch {
          /* IndexedDB can still work. */
        }
        if (data) {
          try {
            await repository.migrate(key, data);
          } catch {
            migrationError = true;
          }
        }
      }
      try {
        const found = await repository.list();
        if (!active) return;
        setCatalog(found);
        for (const d of found.documents)
          heads.current.set(d.documentId, d.headId);
        let lastDocument: string | null = null;
        try {
          lastDocument =
            sessionStorage.getItem(ACTIVE_DOCUMENT_KEY) ??
            localStorage.getItem(ACTIVE_DOCUMENT_KEY);
        } catch {
          /* Prefer the newest revision. */
        }
        const preferred = found.revisions
          .filter((r) => !r.conflict)
          .sort(
            (a, b) =>
              Number(b.documentId === lastDocument) -
                Number(a.documentId === lastDocument) || b.id - a.id,
          );
        for (const revision of preferred) {
          try {
            const recovered = await repository.read(revision.id);
            if (!active) return;
            if (!activity.current) {
              heads.current.set(
                recovered.doc.documentId,
                recovered.revision.id,
              );
              written.current.clear();
              written.current.set(
                recovered.doc.documentId,
                serialize(recovered.doc),
              );
              rawDispatch({ type: "reset", doc: recovered.doc });
            }
            setRecoveryOpen(true);
            break;
          } catch {
            /* Skip a damaged snapshot, keeping older revisions available. */
          }
        }
        if (migrationError)
          setWarning(
            "Um rascunho antigo não pôde ser importado. A cópia original foi mantida no dispositivo.",
          );
      } catch (e) {
        if (active) {
          setWarning(draftError(e));
          setDraftStatus("Rascunho indisponível. Salve o arquivo.");
        }
      } finally {
        if (active) setReady(true);
      }
    })();
    return () => {
      active = false;
    };
  }, [repository]);
  useEffect(() => {
    if (typeof BroadcastChannel !== "undefined") {
      const bc = new BroadcastChannel("openstruct.mathstruct.drafts");
      channel.current = bc;
      bc.onmessage = (e) => {
        if (e.data?.writer === writer.current) return;
        if (e.data?.documentId === latest.current.documentId)
          setWarning(
            "Outra janela gravou uma revisão deste documento. Escolha uma revisão para recuperar ou salve uma cópia da sua edição.",
          );
        void refresh().catch(() => {});
      };
    }
    const focus = () => {
      void refresh().catch(() => {});
    };
    const flush = () => flushPending.current?.();
    const hidden = () => {
      if (document.visibilityState === "hidden") flush();
    };
    window.addEventListener("focus", focus);
    window.addEventListener("pagehide", flush);
    document.addEventListener("visibilitychange", hidden);
    return () => {
      channel.current?.close();
      channel.current = null;
      window.removeEventListener("focus", focus);
      window.removeEventListener("pagehide", flush);
      document.removeEventListener("visibilitychange", hidden);
    };
  }, [refresh]);
  const persist = useCallback(
    (doc: Worksheet) => {
      queue.current = queue.current.then(async () => {
        if (paused.current.has(doc.documentId)) return;
        try {
          const data = serialize(doc);
          if (written.current.get(doc.documentId) === data) {
            if (latest.current === doc)
              setDraftStatus("Rascunho salvo neste dispositivo");
            return;
          }
          const result = await repository.save(
            doc,
            writer.current,
            heads.current.get(doc.documentId) ?? null,
          );
          if (result.conflict) {
            paused.current.add(doc.documentId);
            setWarning(
              "Outra janela alterou este documento. Sua revisão concorrente foi preservada e a gravação automática foi pausada. Salve uma cópia para manter as próximas alterações.",
            );
            if (latest.current.documentId === doc.documentId)
              setDraftStatus("Rascunho em conflito. Salve uma cópia.");
          } else {
            heads.current.set(doc.documentId, result.headId);
            written.current.clear();
            written.current.set(doc.documentId, data);
            setWarning((w) =>
              w.startsWith("Não foi possível") ||
              w.startsWith("Armazenamento local")
                ? ""
                : w,
            );
            if (latest.current === doc)
              setDraftStatus("Rascunho salvo neste dispositivo");
          }
          await refresh();
          channel.current?.postMessage({
            writer: writer.current,
            documentId: doc.documentId,
          });
        } catch (e) {
          setWarning(draftError(e));
          if (latest.current.documentId === doc.documentId)
            setDraftStatus("Rascunho indisponível. Salve o arquivo.");
        }
      });
    },
    [repository, refresh],
  );
  useLayoutEffect(() => {
    if (ready)
      setDraftStatus(
        paused.current.has(history.doc.documentId)
          ? "Rascunho em conflito. Salve uma cópia."
          : "Salvando rascunho…",
      );
  }, [ready, history.doc]);
  useEffect(() => {
    if (!ready) return;
    const doc = history.doc;
    try {
      sessionStorage.setItem(ACTIVE_DOCUMENT_KEY, doc.documentId);
      localStorage.setItem(ACTIVE_DOCUMENT_KEY, doc.documentId);
    } catch {
      /* No large data is written to localStorage. */
    }
    if (paused.current.has(doc.documentId)) {
      setDraftStatus("Rascunho em conflito. Salve uma cópia.");
      return;
    }
    setDraftStatus("Salvando rascunho…");
    let pending = true;
    const flush = () => {
      if (!pending) return;
      pending = false;
      clearTimeout(timer);
      persist(doc);
    };
    const timer = setTimeout(flush, 250);
    flushPending.current = flush;
    return () => {
      clearTimeout(timer);
      if (flushPending.current === flush) flushPending.current = null;
    };
  }, [ready, history.doc, persist]);
  const dispatch = useCallback((action: Action) => {
    if (action.type !== "end") {
      activity.current++;
      if (action.type === "saveAs") setWarning("");
      if (action.type === "reset" || action.type === "saveAs")
        flushPending.current?.();
    }
    rawDispatch(action);
  }, []);
  const edit = useCallback(
    (change: (d: Worksheet) => Worksheet, group?: string) =>
      dispatch({ type: "edit", change, group }),
    [dispatch],
  );
  return {
    history,
    dispatch,
    edit,
    draftStatus,
    drafts: {
      catalog,
      noteInteraction() {
        activity.current++;
      },
      recoveryOpen,
      setRecoveryOpen,
      warning,
      async show() {
        try {
          await refresh();
          setRecoveryOpen(true);
        } catch (e) {
          setWarning(draftError(e));
        }
      },
      read: (id: number) => repository.read(id),
      resume(documentId: string, headId: number | null) {
        heads.current.set(documentId, headId);
        paused.current.delete(documentId);
        written.current.delete(documentId);
        setWarning("");
      },
      async markSaved(doc: Worksheet) {
        flushPending.current?.();
        try {
          await repository.markSaved(doc);
          await refresh();
        } catch (e) {
          setWarning(draftError(e));
        }
      },
      retry() {
        if (paused.current.has(history.doc.documentId)) {
          setWarning(
            "A gravação automática está pausada por conflito. Recupere uma revisão ou salve uma cópia para manter as próximas alterações.",
          );
          return;
        }
        setWarning("");
        persist(history.doc);
      },
    },
  };
}
