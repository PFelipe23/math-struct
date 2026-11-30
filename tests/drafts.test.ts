import { afterEach, describe, expect, it, vi } from "vitest";
import { IDBFactory, IDBObjectStore } from "fake-indexeddb";
import { blank, createBlock } from "../src/core/model";
import { deserialize, serialize } from "../src/core/file";
import { DraftRepository, RETAINED_REVISIONS } from "../src/core/drafts";
import { readFile } from "node:fs/promises";

const memory = () => ({ ...blank(), blocks: [createBlock("text", 50, 50)] });
afterEach(() => vi.restoreAllMocks());
describe("rascunhos transacionais IndexedDB", () => {
  it("retém revisões com data/tamanho, sem alterar o arquivo explícito", async () => {
    const repo = new DraftRepository(new IDBFactory());
    const doc = memory(),
      explicit = serialize(doc);
    let head: number | null = null;
    for (let i = 0; i < 8; i++)
      head = (
        await repo.save({ ...doc, title: `Revisão ${i}` }, "window-a", head)
      ).headId;
    const catalog = await repo.list();
    expect(catalog.revisions).toHaveLength(RETAINED_REVISIONS);
    expect(catalog.revisions.every((r) => r.bytes > 0 && r.createdAt > 0)).toBe(
      true,
    );
    expect((await repo.read(catalog.revisions[0].id)).doc.title).toBe(
      "Revisão 7",
    );
    expect((await repo.read(catalog.revisions[1].id)).doc.title).toBe(
      "Revisão 6",
    );
    expect(deserialize(explicit).title).toBe(doc.title);
    await repo.markSaved(doc);
    expect((await repo.list()).documents[0].savedAt).toBeGreaterThan(0);
  });
  it("abortar no meio da escrita mantém as revisões anteriores e desfaz a limpeza", async () => {
    const repo = new DraftRepository(new IDBFactory()),
      doc = memory();
    let head: number | null = null;
    for (let i = 0; i < 5; i++)
      head = (await repo.save({ ...doc, title: `Válida ${i}` }, "a", head))
        .headId;
    const before = await repo.list();
    const original = IDBObjectStore.prototype.delete;
    vi.spyOn(IDBObjectStore.prototype, "delete").mockImplementation(function (
      this: IDBObjectStore,
      ...args: Parameters<IDBObjectStore["delete"]>
    ) {
      const result = original.apply(this, args);
      if (this.name === "revisions")
        result.addEventListener("success", () => this.transaction.abort(), {
          once: true,
        });
      return result;
    });
    await expect(
      repo.save({ ...doc, title: "Interrompida" }, "a", head),
    ).rejects.toBeTruthy();
    expect((await repo.list()).revisions).toEqual(before.revisions);
    expect((await repo.read(head!)).doc.title).toBe("Válida 4");
  });
  it("falha de quota e documento inválido não substituem a última cópia válida", async () => {
    const repo = new DraftRepository(new IDBFactory()),
      doc = memory();
    const head = (await repo.save(doc, "a", null)).id;
    const original = IDBObjectStore.prototype.put;
    vi.spyOn(IDBObjectStore.prototype, "put").mockImplementation(function (
      this: IDBObjectStore,
      ...args: Parameters<IDBObjectStore["put"]>
    ) {
      if (this.name === "snapshots")
        throw new DOMException("Quota", "QuotaExceededError");
      return original.apply(this, args);
    });
    await expect(
      repo.save({ ...doc, title: "Sem espaço" }, "a", head),
    ).rejects.toHaveProperty("name", "QuotaExceededError");
    await expect(
      repo.save({ ...doc, title: "x".repeat(1000) }, "a", head),
    ).rejects.toBeTruthy();
    expect((await repo.read(head)).doc).toEqual(doc);
    expect((await repo.list()).revisions).toHaveLength(1);
  });
  it("duas janelas preservam a versão concorrente e não sobrescrevem a cabeça", async () => {
    const factory = new IDBFactory(),
      a = new DraftRepository(factory),
      b = new DraftRepository(factory),
      doc = memory();
    const initial = (await a.save(doc, "a", null)).id;
    const main = await a.save({ ...doc, title: "Janela A" }, "a", initial);
    const branch = await b.save({ ...doc, title: "Janela B" }, "b", initial);
    expect(branch.conflict).toBe(true);
    expect(branch.headId).toBe(main.id);
    expect((await a.read(branch.id)).doc.title).toBe("Janela B");
    let head = main.id;
    for (let i = 0; i < 8; i++)
      head = (await a.save({ ...doc, title: `A ${i}` }, "a", head)).id;
    expect((await a.read(branch.id)).doc.title).toBe("Janela B");
    expect((await a.list()).documents[0].headId).toBe(head);
    const restored = await b.save({ ...doc, title: "Janela B" }, "b", head);
    expect(restored.conflict).toBe(false);
  });
  it("migra uma v1 válida uma só vez e conserva páginas e vínculos", async () => {
    const repo = new DraftRepository(new IDBFactory());
    const legacy = await readFile(
      "tests/fixtures/v1-duas-paginas.mathstruct",
      "utf8",
    );
    const first = await repo.migrate("legacy-v1", legacy);
    const migrated = await repo.read(first.id);
    expect(migrated.doc.print.breaks.map((p) => p.startY)).toEqual([0, 1123]);
    expect(
      migrated.doc.blocks.some((b) => b.kind === "summary" && b.target),
    ).toBe(true);
    const next = await repo.save(
      { ...migrated.doc, title: "Editada" },
      "a",
      first.id,
    );
    await repo.migrate("legacy-v1", legacy);
    expect((await repo.list()).revisions).toHaveLength(2);
    expect((await repo.list()).documents[0].headId).toBe(next.id);
  });
  it("não cria cópias idênticas e falha com IndexedDB indisponível", async () => {
    const repo = new DraftRepository(new IDBFactory()),
      doc = memory();
    const saved = await repo.save(doc, "a", null);
    expect(await repo.save(doc, "a", saved.id)).toEqual(saved);
    expect((await repo.list()).revisions).toHaveLength(1);
    await expect(new DraftRepository(undefined).list()).rejects.toBeTruthy();
  });
});
