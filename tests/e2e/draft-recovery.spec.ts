import { expect, test, type Page } from "@playwright/test";
import { readFile } from "node:fs/promises";
import { blank, createBlock, type Worksheet } from "../../src/core/model";
import type { DraftCatalog } from "../../src/core/drafts";
import { draft } from "./draft";

function memory(images = false): Worksheet {
  const doc = blank();
  doc.title = "Memória de recuperação";
  doc.blocks = [
    {
      ...createBlock("text", 50, 50),
      id: "note",
      kind: "text",
      text: "Original",
      style: "body",
    },
  ];
  if (images) {
    const png = Buffer.from(
      "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+jhwoAAAAASUVORK5CYII=",
      "base64",
    );
    const src =
      "data:image/png;base64," +
      Buffer.concat([png, Buffer.alloc(2 * 1024 * 1024)]).toString("base64");
    doc.blocks.push(
      ...[1, 2].map((i) => ({
        ...createBlock("image", 50, 200 * i),
        id: `image-${i}`,
        kind: "image" as const,
        src,
        height: 100,
      })),
    );
  }
  return doc;
}
async function open(page: Page, doc: Worksheet) {
  await page.goto("/");
  await page.getByLabel("Abrir documento MathStruct").setInputFiles({
    name: "recuperacao.mathstruct",
    mimeType: "application/json",
    buffer: Buffer.from(JSON.stringify(doc)),
  });
  await expect(page.locator('.editor-paper [data-region="note"]')).toHaveText(
    "Original",
  );
  await expect(page.locator(".draft-status")).toHaveText(
    "Rascunho salvo neste dispositivo",
  );
}
async function catalog(page: Page): Promise<DraftCatalog> {
  return page.evaluate(async () => {
    const db = await new Promise<IDBDatabase>((resolve, reject) => {
      const r = indexedDB.open("openstruct.mathstruct.drafts", 1);
      r.onsuccess = () => resolve(r.result);
      r.onerror = () => reject(r.error);
    });
    try {
      const tx = db.transaction(["documents", "revisions"], "readonly");
      const get = (name: string) =>
        new Promise<any[]>((resolve, reject) => {
          const r = tx.objectStore(name).getAll();
          r.onsuccess = () => resolve(r.result);
          r.onerror = () => reject(r.error);
        });
      const [documents, revisions] = await Promise.all([
        get("documents"),
        get("revisions"),
      ]);
      return { documents, revisions: revisions.sort((a, b) => b.id - a.id) };
    } finally {
      db.close();
    }
  });
}
async function editNote(page: Page, text: string) {
  const close = page.getByRole("button", {
    name: "Fechar recuperação de rascunhos",
    exact: true,
  });
  if (await close.count()) await close.click();
  await page.locator('.editor-paper [data-region="note"]').click();
  await page.getByRole("textbox", { name: "Conteúdo", exact: true }).fill(text);
}
async function save(page: Page, copy = false) {
  const waiting = page.waitForEvent("download");
  if (copy)
    await page
      .getByRole("button", { name: "Salvar uma cópia", exact: true })
      .click();
  else await page.getByRole("button", { name: "Salvar", exact: true }).click();
  return readFile((await (await waiting).path())!, "utf8");
}
function holdDraftDatabase() {
  let holding = true;
  const callbacks: (() => void)[] = [];
  const original = indexedDB.open.bind(indexedDB);
  indexedDB.open = (...args: Parameters<IDBFactory["open"]>) => {
    const r = original(...args);
    let handler: ((event: Event) => void) | null = null;
    Object.defineProperty(r, "onsuccess", {
      get: () => handler,
      set: (value) => {
        handler = value;
      },
    });
    r.addEventListener("success", (event) => {
      const run = () => handler?.call(r, event);
      if (holding) callbacks.push(run);
      else run();
    });
    return r;
  };
  (
    window as typeof window & { releaseDraftDatabase: () => void }
  ).releaseDraftDatabase = () => {
    holding = false;
    for (const run of callbacks.splice(0)) run();
  };
}
async function releaseDraftDatabase(page: Page) {
  await page.evaluate(() =>
    (
      window as typeof window & { releaseDraftDatabase: () => void }
    ).releaseDraftDatabase(),
  );
}
async function recover(page: Page, id: number) {
  if (
    !(await page
      .getByRole("region", { name: "Recuperação de rascunhos", exact: true })
      .count())
  ) {
    await page.getByRole("button", { name: "Arquivo", exact: true }).click();
    await page
      .getByRole("button", { name: "Rascunhos e revisões…", exact: true })
      .click();
  }
  await page.locator(`input[name="draft-revision"][value="${id}"]`).check();
  await page
    .getByRole("button", { name: "Recuperar revisão selecionada", exact: true })
    .click();
  const confirm = page.getByRole("button", {
    name: "Trocar documento",
    exact: true,
  });
  await expect
    .poll(
      async () =>
        (await confirm.count()) > 0 ||
        (await page
          .getByRole("region", {
            name: "Recuperação de rascunhos",
            exact: true,
          })
          .count()) === 0,
    )
    .toBe(true);
  if (await confirm.count()) await confirm.click();
}

test("memória maior que localStorage conserva duas revisões após fechamento abrupto", async ({
  page,
  context,
}) => {
  const doc = memory(true);
  await open(page, doc);
  const explicit = await save(page);
  await editNote(page, "Revisão um");
  await expect(page.locator(".draft-status")).toHaveText(
    "Rascunho salvo neste dispositivo",
  );
  const first = (await catalog(page)).revisions.find(
    (r) => r.documentId === doc.documentId,
  )!;
  await editNote(page, "Revisão dois");
  await expect(page.locator(".draft-status")).toHaveText(
    "Rascunho salvo neste dispositivo",
  );
  const second = (await catalog(page)).revisions.find(
    (r) => r.documentId === doc.documentId,
  )!;
  expect(first.bytes).toBeGreaterThan(5 * 1024 * 1024);
  expect(second.id).not.toBe(first.id);
  expect(
    await page.evaluate(() =>
      localStorage.getItem("openstruct.mathstruct.v2.draft"),
    ),
  ).toBeNull();
  await page.close({ runBeforeUnload: false });
  const reopened = await context.newPage();
  await reopened.goto("/");
  await expect(
    reopened.locator('.editor-paper [data-region="note"]'),
  ).toHaveText("Revisão dois");
  await expect(
    reopened.getByRole("region", {
      name: "Recuperação de rascunhos",
      exact: true,
    }),
  ).toBeVisible();
  await recover(reopened, first.id);
  await expect(
    reopened.locator('.editor-paper [data-region="note"]'),
  ).toHaveText("Revisão um");
  await expect(reopened.locator(".draft-status")).toHaveText(
    "Rascunho salvo neste dispositivo",
  );
  await recover(reopened, second.id);
  await expect(
    reopened.locator('.editor-paper [data-region="note"]'),
  ).toHaveText("Revisão dois");
  expect(
    JSON.parse(explicit).blocks.find((b: { id: string }) => b.id === "note")
      .text,
  ).toBe("Original");
});

for (const failure of ["quota", "abort"] as const)
  test(`falha ${failure} preserva revisão válida e permite salvar cópia`, async ({
    page,
  }) => {
    const doc = memory();
    await open(page, doc);
    const explicit = await save(page);
    const before = (await catalog(page)).revisions.filter(
      (r) => r.documentId === doc.documentId,
    );
    await page.evaluate((failure) => {
      const original = IDBObjectStore.prototype.put;
      IDBObjectStore.prototype.put = function (
        ...args: Parameters<IDBObjectStore["put"]>
      ) {
        if (this.name === "snapshots") {
          if (failure === "quota")
            throw new DOMException("Quota", "QuotaExceededError");
          const result = original.apply(this, args);
          queueMicrotask(() => this.transaction.abort());
          return result;
        }
        return original.apply(this, args);
      };
    }, failure);
    await editNote(page, "Edição ainda não gravada");
    await expect(
      page.getByRole("region", { name: "Aviso de rascunho", exact: true }),
    ).toContainText(
      failure === "quota" ? "sem espaço" : "última revisão válida",
    );
    expect(
      (await catalog(page)).revisions.filter(
        (r) => r.documentId === doc.documentId,
      ),
    ).toEqual(before);
    const copy = await save(page, true);
    expect(JSON.parse(copy).blocks[0].text).toBe("Edição ainda não gravada");
    expect(JSON.parse(explicit).blocks[0].text).toBe("Original");
    await page.reload();
    await expect(page.locator('.editor-paper [data-region="note"]')).toHaveText(
      "Original",
    );
  });

test("duas janelas preservam o ramo concorrente e oferecem salvar uma cópia", async ({
  page,
  context,
}) => {
  const doc = memory();
  await open(page, doc);
  const second = await context.newPage();
  await second.goto("/");
  await expect(second.locator('.editor-paper [data-region="note"]')).toHaveText(
    "Original",
  );
  await editNote(page, "Janela A");
  await expect(page.locator(".draft-status")).toHaveText(
    "Rascunho salvo neste dispositivo",
  );
  await expect(
    second.getByRole("region", { name: "Aviso de rascunho", exact: true }),
  ).toContainText("Outra janela");
  await editNote(second, "Janela B");
  await expect(second.locator(".draft-status")).toContainText("conflito");
  const rows = (await catalog(second)).revisions.filter(
    (r) => r.documentId === doc.documentId,
  );
  expect(rows.filter((r) => r.conflict)).toHaveLength(1);
  await expect(page.locator('.editor-paper [data-region="note"]')).toHaveText(
    "Janela A",
  );
  await editNote(second, "Janela B — novas alterações");
  const copy = JSON.parse(await save(second, true));
  expect(copy.documentId).not.toBe(doc.documentId);
  expect(copy.blocks[0].text).toBe("Janela B — novas alterações");
  await expect(second.locator(".draft-status")).toHaveText(
    "Rascunho salvo neste dispositivo",
  );
  await page.reload();
  await expect(page.locator('.editor-paper [data-region="note"]')).toHaveText(
    "Janela A",
  );
  // Recovery lists both document identities, including the conflict retained in the original.
  await expect(
    page.getByRole("region", { name: "Recuperação de rascunhos", exact: true }),
  ).toContainText("Revisão concorrente");
});

test("migra v1 válida mesmo com v2 inválida e mantém a origem antiga intacta", async ({
  page,
}) => {
  const data = await readFile(
    "tests/fixtures/v1-duas-paginas.mathstruct",
    "utf8",
  );
  await page.addInitScript((data) => {
    localStorage.setItem("openstruct.mathstruct.v1.draft", data);
    localStorage.setItem("openstruct.mathstruct.v2.draft", "inválido");
  }, data);
  await page.goto("/");
  await expect(
    page.getByRole("region", { name: "Recuperação de rascunhos", exact: true }),
  ).toContainText("Rascunho antigo importado");
  const doc = await draft(page);
  expect(doc.print.breaks.map((p) => p.startY)).toEqual([0, 1123]);
  expect(
    await page.evaluate(() =>
      localStorage.getItem("openstruct.mathstruct.v1.draft"),
    ),
  ).toBe(data);
});

test("IndexedDB indisponível mantém a edição e o salvamento normal disponíveis", async ({
  page,
}) => {
  await page.addInitScript(() =>
    Object.defineProperty(window, "indexedDB", {
      value: undefined,
      configurable: true,
    }),
  );
  await page.goto("/");
  await expect(
    page.getByRole("region", { name: "Aviso de rascunho", exact: true }),
  ).toBeVisible();
  const data = await save(page, true);
  expect(JSON.parse(data).format).toBe("openstruct.mathstruct");
  expect(JSON.parse(data).blocks.length).toBeGreaterThan(0);
});

test("migra v1 e v2 mantendo a v2 como ponto de partida quando não há revisão mais recente", async ({
  page,
}) => {
  const legacy = await readFile(
    "tests/fixtures/v1-duas-paginas.mathstruct",
    "utf8",
  );
  const current = { ...memory(), title: "Rascunho atual v2" };
  await page.addInitScript(
    ({ legacy, current }) => {
      localStorage.setItem("openstruct.mathstruct.v1.draft", legacy);
      localStorage.setItem(
        "openstruct.mathstruct.v2.draft",
        JSON.stringify(current),
      );
    },
    { legacy, current },
  );
  await page.goto("/");
  await expect(
    page.getByRole("region", { name: "Recuperação de rascunhos", exact: true }),
  ).toBeVisible();
  await expect(page).toHaveTitle("Rascunho atual v2 · MathStruct");
  await expect(page.locator(".draft-status")).toHaveText(
    "Rascunho salvo neste dispositivo",
  );
  expect(
    (await catalog(page)).revisions.filter((r) => r.source === "legacy"),
  ).toHaveLength(2);
});

test("movimento bloqueado na origem e desfazer vazio não deixam o rascunho pendente", async ({
  page,
}) => {
  const doc = memory();
  doc.blocks[0].x = 0;
  doc.blocks[0].y = 0;
  await open(page, doc);
  const before = (await catalog(page)).revisions.filter(
    (r) => r.documentId === doc.documentId,
  );
  await page.locator('.editor-paper [data-region="note"]').focus();
  await page.keyboard.press("ArrowLeft");
  await page.keyboard.press("Control+z");
  await expect(page.locator(".draft-status")).toHaveText(
    "Rascunho salvo neste dispositivo",
  );
  expect(
    (await catalog(page)).revisions.filter(
      (r) => r.documentId === doc.documentId,
    ),
  ).toEqual(before);
});

test("recuperação lenta não substitui uma edição iniciada na folha", async ({
  page,
  context,
}) => {
  const doc = memory();
  await open(page, doc);
  const seedHead = (await catalog(page)).documents.find(
    (d) => d.documentId === doc.documentId,
  )!.headId;
  const next = await context.newPage();
  await next.addInitScript(holdDraftDatabase);
  await next.goto("/");
  await next.locator(".editor-paper .b-text").first().dblclick();
  const input = next.getByRole("textbox", {
    name: "Texto na folha",
    exact: true,
  });
  await input.fill("Edição iniciada durante a recuperação");
  await releaseDraftDatabase(next);
  await expect(next.locator(".draft-status")).toHaveText(
    "Rascunho salvo neste dispositivo",
  );
  await expect(input).toHaveValue("Edição iniciada durante a recuperação");
  await input.press("Control+Enter");
  const current = await draft(next);
  expect(
    current.blocks.some(
      (b) =>
        b.kind === "text" && b.text === "Edição iniciada durante a recuperação",
    ),
  ).toBe(true);
  expect(
    (await catalog(next)).documents.find(
      (d) => d.documentId === doc.documentId,
    )!.headId,
  ).toBe(seedHead);
});

test("salvar o arquivo não espera o histórico local", async ({ page }) => {
  const doc = memory();
  await open(page, doc);
  await page.evaluate(holdDraftDatabase);
  try {
    expect(JSON.parse(await save(page)).blocks[0].text).toBe("Original");
    await expect(page.getByText("Arquivo .mathstruct salvo.", { exact: true }))
      .toBeVisible({ timeout: 2500 });
    await editNote(page, "Segunda gravação com o histórico ainda ocupado");
    expect(JSON.parse(await save(page)).blocks[0].text)
      .toBe("Segunda gravação com o histórico ainda ocupado");
  } finally {
    await releaseDraftDatabase(page);
  }
  await expect.poll(async () => (await catalog(page)).documents.find(
    (d) => d.documentId === doc.documentId,
  )?.savedAt).toBeGreaterThan(0);
});
