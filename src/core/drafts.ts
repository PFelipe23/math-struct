import { deserialize, MAX_FILE_BYTES, serialize } from "./file";
import { type Worksheet } from "./model";

export const DRAFT_DATABASE = "openstruct.mathstruct.drafts";
export const ACTIVE_DOCUMENT_KEY = "openstruct.mathstruct.activeDocument";
export const LEGACY_DRAFT_KEYS = [
  "openstruct.mathstruct.v2.draft",
  "openstruct.mathstruct.v1.draft",
];
export const RETAINED_REVISIONS = 5;
export interface DraftDocument {
  documentId: string;
  title: string;
  headId: number | null;
  updatedAt: number;
  savedAt?: number;
}
export interface DraftRevision {
  id: number;
  documentId: string;
  title: string;
  createdAt: number;
  bytes: number;
  writer: string;
  parentId: number | null;
  conflict: boolean;
  source: "automatic" | "legacy";
}
export interface DraftCatalog {
  documents: DraftDocument[];
  revisions: DraftRevision[];
}
export interface DraftWrite {
  id: number;
  headId: number;
  conflict: boolean;
}
interface Migration {
  key: string;
  fingerprint: string;
}

function request<T>(r: IDBRequest<T>) {
  return new Promise<T>((resolve, reject) => {
    r.onsuccess = () => resolve(r.result);
    r.onerror = () => reject(r.error);
  });
}
export class DraftRepository {
  constructor(private factory: IDBFactory | undefined = globalThis.indexedDB) {}
  private open(): Promise<IDBDatabase> {
    if (!this.factory)
      return Promise.reject(
        new Error("IndexedDB não está disponível neste dispositivo."),
      );
    return new Promise((resolve, reject) => {
      const r = this.factory!.open(DRAFT_DATABASE, 1);
      let blocked = false;
      r.onupgradeneeded = () => {
        const db = r.result;
        db.createObjectStore("documents", { keyPath: "documentId" });
        db.createObjectStore("revisions", {
          keyPath: "id",
          autoIncrement: true,
        }).createIndex("documentId", "documentId");
        db.createObjectStore("snapshots", { keyPath: "id" });
        db.createObjectStore("migrations", { keyPath: "key" });
      };
      r.onsuccess = () => {
        if (blocked) {
          r.result.close();
          return;
        }
        r.result.onversionchange = () => r.result.close();
        resolve(r.result);
      };
      r.onerror = () => reject(r.error);
      r.onblocked = () => {
        blocked = true;
        reject(
          new Error(
            "Feche a outra janela para atualizar o armazenamento de rascunhos.",
          ),
        );
      };
    });
  }
  async list(): Promise<DraftCatalog> {
    const db = await this.open();
    try {
      const tx = db.transaction(["documents", "revisions"], "readonly");
      const [documents, revisions] = await Promise.all([
        request(tx.objectStore("documents").getAll()) as Promise<
          DraftDocument[]
        >,
        request(tx.objectStore("revisions").getAll()) as Promise<
          DraftRevision[]
        >,
      ]);
      return { documents, revisions: revisions.sort((a, b) => b.id - a.id) };
    } finally {
      db.close();
    }
  }
  async read(id: number) {
    const db = await this.open();
    try {
      const tx = db.transaction(
        ["snapshots", "revisions", "documents"],
        "readonly",
      );
      const [snapshot, revision] = await Promise.all([
        request(tx.objectStore("snapshots").get(id)) as Promise<
          { data: string } | undefined
        >,
        request(tx.objectStore("revisions").get(id)) as Promise<
          DraftRevision | undefined
        >,
      ]);
      if (!snapshot || !revision)
        throw new Error("A revisão não está mais disponível.");
      const document = (await request(
        tx.objectStore("documents").get(revision.documentId),
      )) as DraftDocument;
      const doc = deserialize(snapshot.data);
      if (doc.documentId !== revision.documentId)
        throw new Error(
          "Identidade inválida na revisão. Escolha outra revisão.",
        );
      return { doc, headId: document.headId, revision };
    } finally {
      db.close();
    }
  }
  async save(
    doc: Worksheet,
    writer: string,
    expectedHead: number | null,
    migration?: Migration,
  ): Promise<DraftWrite> {
    const data = serialize(doc);
    const bytes = new Blob([data]).size;
    if (bytes > MAX_FILE_BYTES)
      throw new Error(
        "O rascunho excede 16 MiB. Salve uma cópia e reduza as imagens.",
      );
    // The same reader used for files validates the snapshot before any transaction.
    deserialize(data);
    const db = await this.open();
    try {
      return await new Promise<DraftWrite>((resolve, reject) => {
        const tx = db.transaction(
          ["documents", "revisions", "snapshots", "migrations"],
          "readwrite",
        );
        const documents = tx.objectStore("documents"),
          revisions = tx.objectStore("revisions"),
          snapshots = tx.objectStore("snapshots");
        let result: DraftWrite;
        let failure: unknown;
        const safe = (fn: () => void) => {
          try {
            fn();
          } catch (e) {
            failure = e;
            tx.abort();
          }
        };
        tx.oncomplete = () => resolve(result);
        tx.onabort = () =>
          reject(
            failure ??
              tx.error ??
              new DOMException(
                "Gravação de rascunho interrompida.",
                "AbortError",
              ),
          );
        tx.onerror = () => {
          failure ??= tx.error;
        };
        const imported = migration
          ? tx.objectStore("migrations").get(migration.key)
          : null;
        const metadata = documents.get(doc.documentId);
        metadata.onsuccess = () =>
          safe(() => {
            const previous = metadata.result as DraftDocument | undefined;
            const headId = previous?.headId ?? null;
            const finishMigration = () => {
              if (migration) tx.objectStore("migrations").put(migration);
            };
            if (
              migration &&
              imported?.result?.fingerprint === migration.fingerprint &&
              headId !== null
            ) {
              result = { id: headId, headId, conflict: false };
              return;
            }
            const sameHead = headId !== null ? snapshots.get(headId) : null;
            const append = () =>
              safe(() => {
                if (sameHead?.result?.data === data && headId !== null) {
                  result = { id: headId, headId, conflict: false };
                  finishMigration();
                  return;
                }
                const conflict = headId !== expectedHead;
                const now = Date.now();
                const revision: Omit<DraftRevision, "id"> = {
                  documentId: doc.documentId,
                  title: doc.title,
                  createdAt: now,
                  bytes,
                  writer,
                  parentId: expectedHead,
                  conflict,
                  source: migration ? "legacy" : "automatic",
                };
                const add = revisions.add(revision);
                add.onsuccess = () =>
                  safe(() => {
                    const id = add.result as number;
                    snapshots.put({ id, data });
                    documents.put({
                      ...previous,
                      documentId: doc.documentId,
                      title: conflict
                        ? (previous?.title ?? doc.title)
                        : doc.title,
                      headId: conflict ? headId : id,
                      updatedAt: now,
                    });
                    result = { id, headId: conflict ? headId! : id, conflict };
                    finishMigration();
                    const all = revisions
                      .index("documentId")
                      .getAll(doc.documentId);
                    all.onsuccess = () =>
                      safe(() => {
                        const rows = (all.result as DraftRevision[]).sort(
                          (a, b) => b.id - a.id,
                        );
                        const normal = rows.filter((r) => !r.conflict);
                        const keep = new Set(
                          normal.slice(0, RETAINED_REVISIONS).map((r) => r.id),
                        );
                        // A conflicting window keeps its most recent branch even after
                        // another window continues autosaving the main history.
                        const writers = new Set<string>();
                        for (const row of rows.filter((r) => r.conflict))
                          if (!writers.has(row.writer)) {
                            keep.add(row.id);
                            writers.add(row.writer);
                          }
                        for (const row of rows)
                          if (!keep.has(row.id)) {
                            revisions.delete(row.id);
                            snapshots.delete(row.id);
                          }
                      });
                  });
              });
            if (sameHead) sameHead.onsuccess = append;
            else append();
          });
      });
    } finally {
      db.close();
    }
  }
  async migrate(key: string, data: string) {
    const doc = deserialize(data);
    const hash = Array.from(
      new Uint8Array(
        await crypto.subtle.digest("SHA-256", new TextEncoder().encode(data)),
      ),
    )
      .map((b) => b.toString(16).padStart(2, "0"))
      .join("");
    // Older files had no identity; repeated imports must not create new documents.
    if (!JSON.parse(data).documentId) doc.documentId = "legacy-" + hash;
    return this.save(doc, "legacy-import", null, { key, fingerprint: hash });
  }
  async markSaved(doc: Worksheet) {
    const db = await this.open();
    try {
      await new Promise<void>((resolve, reject) => {
        const tx = db.transaction("documents", "readwrite");
        const store = tx.objectStore("documents"),
          r = store.get(doc.documentId);
        tx.oncomplete = () => resolve();
        tx.onabort = () => reject(tx.error);
        r.onsuccess = () =>
          store.put({
            ...r.result,
            documentId: doc.documentId,
            title: doc.title,
            headId: r.result?.headId ?? null,
            updatedAt: r.result?.updatedAt ?? Date.now(),
            savedAt: Date.now(),
          });
      });
    } finally {
      db.close();
    }
  }
}
export function draftError(error: unknown) {
  return error instanceof DOMException && error.name === "QuotaExceededError"
    ? "Armazenamento local sem espaço. O último rascunho válido foi mantido. Salve uma cópia do arquivo."
    : "Não foi possível gravar o rascunho. A última revisão válida foi mantida. Salve uma cópia do arquivo.";
}
