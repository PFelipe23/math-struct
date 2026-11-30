import { draft } from "./draft";
import { readFile } from "node:fs/promises";
import { expect, test, type Page } from "@playwright/test";
import type { MathfieldElement } from "mathlive";
import { blank, type Worksheet } from "../../src/core/model";

const region = (page: Page, id: string) =>
  page.locator(`.editor-paper [data-region="${id}"]`);
const outline = (page: Page, name: string) =>
  page.locator(".outline-list").getByRole("button", { name, exact: true });
function memory() {
  const doc = blank();
  const base = { x: 50, y: 50, w: 240 };
  doc.blocks = [
    {
      ...base,
      kind: "equation",
      id: "q",
      label: "Fração",
      source: "12 / 5",
      unit: "",
      precision: 5,
      substitution: false,
    },
    {
      ...base,
      kind: "summary",
      id: "link",
      label: "Leitura",
      y: 145,
      target: "q",
    },
    {
      ...base,
      kind: "summary",
      id: "external",
      label: "Outra leitura",
      y: 230,
      target: "other",
    },
    {
      ...base,
      kind: "equation",
      id: "other",
      label: "Outra equação",
      y: 320,
      source: "7",
      unit: "",
      precision: 5,
      substitution: false,
    },
    {
      ...base,
      kind: "text",
      id: "note",
      label: "Nota",
      y: 410,
      text: "texto",
      style: "body",
    },
  ];
  doc.print.breaks.push({ id: "p2", name: "Segunda folha", startY: 1123 });
  return doc;
}
async function open(page: Page, doc = memory()) {
  await page.goto("/");
  await page.getByLabel("Abrir documento MathStruct").setInputFiles({
    name: "memoria.mathstruct",
    mimeType: "application/json",
    buffer: Buffer.from(JSON.stringify(doc)),
  });
  await expect
    .poll(async () => {
      const confirm = page.getByRole("button", {
        name: "Trocar documento",
        exact: true,
      });
      if (await confirm.count()) await confirm.click();
      return (await draft(page)).documentId;
    })
    .toBe(doc.documentId);
}
async function save(page: Page, asCopy = false) {
  const download = page.waitForEvent("download");
  if (asCopy) {
    await page.getByRole("button", { name: "Arquivo", exact: true }).click();
    await page.getByRole("button", { name: "Salvar como…" }).click();
  } else
    await page.getByRole("button", { name: "Salvar", exact: true }).click();
  return readFile((await (await download).path())!);
}

test("duplicar remapeia só o vínculo copiado e permite desfazer todo o grupo", async ({
  page,
}) => {
  await open(page);
  const dup = page.getByRole("button", { name: "Duplicar seleção" });
  await expect(dup).toBeDisabled();
  await region(page, "q").click();
  await region(page, "link").click({ modifiers: ["Shift"] });
  await page.keyboard.press("Control+d");
  const copies = (await draft(page)).blocks.slice(5);
  expect(copies).toHaveLength(2);
  expect(copies[1]).toMatchObject({ target: copies[0].id });
  await page.keyboard.press("Control+z");
  expect((await draft(page)).blocks).toHaveLength(5);
  await page.keyboard.press("Control+Shift+z");
  expect((await draft(page)).blocks.slice(5)).toEqual(copies);
  await outline(page, "Fração").last().click();
  await page.getByRole("textbox", { name: "Expressão", exact: true }).fill("9");
  await expect(region(page, copies[1].id).locator("strong")).toHaveText("9");
  await expect(region(page, "link").locator("strong")).toHaveText(/2[,.]4/);
  await dup.click();
  expect((await draft(page)).blocks.at(-1)).toMatchObject({ source: "9" });
});

test("cola em outra faixa da mesma memória por HTML e cria uma identidade ao salvar como", async ({
  page,
}) => {
  const original = memory();
  await open(page, original);
  await region(page, "link").click();
  const data = await page.evaluate(() => {
    const clip = new DataTransfer();
    window.dispatchEvent(
      new ClipboardEvent("copy", { clipboardData: clip, cancelable: true }),
    );
    return {
      html: clip.getData("text/html"),
      text: clip.getData("text/plain"),
    };
  });
  expect(data.text).toBe("Leitura → Fração");
  expect(data.text).not.toContain("openstruct");
  await page.getByRole("button", { name: "Páginas", exact: true }).click();
  await page.getByRole("button", { name: /Segunda folha/ }).click();
  const body = page.locator(".editor-paper .page-body");
  await body.click({ position: { x: 65, y: 120 } });
  const paste = () =>
    page.evaluate(({ html, text }) => {
      const clip = new DataTransfer();
      clip.setData("text/html", html);
      clip.setData("text/plain", text);
      window.dispatchEvent(
        new ClipboardEvent("paste", { clipboardData: clip, cancelable: true }),
      );
    }, data);
  await paste();
  const first = (await draft(page)).blocks.at(-1)!;
  expect(first).toMatchObject({ target: "q" });
  expect(first.y).toBeGreaterThan(1123);
  await paste();
  const second = (await draft(page)).blocks.at(-1)!;
  expect(second).toMatchObject({
    x: first.x + 16,
    y: first.y + 16,
    target: "q",
  });
  expect(first.id).not.toBe(second.id);
  const fork = JSON.parse((await save(page, true)).toString());
  expect(fork.documentId).not.toBe(original.documentId);
  await page.keyboard.press("Control+z");
  expect((await draft(page)).documentId).toBe(fork.documentId);
  await paste();
  expect((await draft(page)).blocks.at(-1)).toMatchObject({
    target: "",
    missingTarget: "q",
  });
});

test("transfere entre abas, distingue IDs iguais e permite religar a origem ao reabrir", async ({
  page,
  context,
}) => {
  const source = memory(),
    destination = memory();
  destination.blocks = destination.blocks.filter((b) => b.kind === "equation");
  await open(page, source);
  const otherTab = await context.newPage();
  await open(otherTab, destination);
  await page.bringToFront();
  await region(page, "q").click();
  await region(page, "link").click({ modifiers: ["Shift"] });
  await region(page, "external").click({ modifiers: ["Shift"] });
  await page.keyboard.press("Control+c");
  await otherTab.bringToFront();
  await otherTab.locator(".free-stage").focus();
  await otherTab.keyboard.press("Control+v");
  await expect(otherTab.locator(".outline-list button")).toHaveCount(5);
  const copied = (await draft(otherTab)).blocks.slice(2);
  expect(copied[1]).toMatchObject({ target: copied[0].id });
  expect(copied[2]).toMatchObject({ target: "", missingTarget: "other" });
  await expect(region(otherTab, copied[2].id)).toContainText("Origem ausente");
  const buffer = await save(otherTab);
  await otherTab.getByLabel("Abrir documento MathStruct").setInputFiles({
    name: "copia.mathstruct",
    mimeType: "application/json",
    buffer,
  });
  await outline(otherTab, "Outra leitura").click();
  await expect(otherTab.getByText(/A origem “other”/)).toBeVisible();
  await otherTab
    .getByRole("combobox", { name: "Equação de origem", exact: true })
    .selectOption("other");
  await expect(region(otherTab, copied[2].id).locator("strong")).toHaveText(
    "7",
  );
  const saved = JSON.parse((await save(otherTab)).toString()) as Worksheet;
  expect(saved.blocks.at(-1)).toMatchObject({ target: "other" });
  expect(saved.blocks.at(-1)).not.toHaveProperty("missingTarget");
});

test("copia só o numerador para outra fórmula e para um campo de texto", async ({
  page,
  context,
}) => {
  await context.grantPermissions(["clipboard-read", "clipboard-write"]);
  await open(page);
  await region(page, "q").dblclick();
  const field = page.locator("math-field");
  await expect(field).toBeVisible();
  // Select the actual MathLive numerator range, keeping the surrounding fraction intact.
  await field.evaluate((node) => {
    const mf = node as MathfieldElement;
    for (let i = 0; i < mf.lastOffset; i++) {
      for (let j = i + 1; j <= mf.lastOffset; j++) {
        if (mf.getValue(i, j, "latex") === "12") {
          mf.selection = { ranges: [[i, j]] };
          return;
        }
      }
    }
    throw new Error("Numerador ausente");
  });
  await field.press("Control+c");
  expect(await page.evaluate(() => navigator.clipboard.readText())).toBe("12");
  await page.getByRole("button", { name: "Cancelar", exact: true }).click();
  await region(page, "other").dblclick();
  await field.press("Control+a");
  await field.press("Control+v");
  await page.getByRole("button", { name: "Aplicar", exact: true }).click();
  expect(
    (await draft(page)).blocks.find((b) => b.id === "other"),
  ).toMatchObject({ source: "12" });
  await outline(page, "Nota").click();
  const input = page.getByRole("textbox", { name: "Conteúdo" });
  await input.focus();
  await input.press("Control+a");
  await input.press("Control+v");
  await expect(input).toHaveValue("12");
  await outline(page, "Fração").click();
  await region(page, "link").click({ modifiers: ["Shift"] });
  await page.keyboard.press("Control+c");
  const plain = await page.evaluate(() => navigator.clipboard.readText());
  expect(plain).toContain("12 / 5");
  expect(plain).toContain("Leitura");
  await page.keyboard.press("Control+v");
  const pasted = (await draft(page)).blocks.slice(5);
  expect(pasted[0]).toMatchObject({ source: "12 / 5" });
  expect(pasted[1]).toMatchObject({ target: pasted[0].id });
});

test("duas colagens rápidas respeitam o limite e desfazem somente a inserção aceita", async ({
  page,
}) => {
  const doc = memory();
  const note = doc.blocks.find((b) => b.kind === "text")!;
  doc.blocks = Array.from({ length: 649 }, (_, i) => ({
    ...note,
    id: String(i),
    y: 40 + i * 100,
  }));
  await open(page, doc);
  await region(page, "0").click();
  await page.evaluate(() => {
    const clipboardData = new DataTransfer();
    const event = (type: string) =>
      new ClipboardEvent(type, { clipboardData, cancelable: true });
    window.dispatchEvent(event("copy"));
    window.dispatchEvent(event("paste"));
    window.dispatchEvent(event("paste"));
  });
  expect((await draft(page)).blocks).toHaveLength(650);
  await expect(page.getByRole("status")).toContainText("650 regiões");
  await page.keyboard.press("Control+z");
  expect((await draft(page)).blocks.map((b) => b.id)).toEqual(
    doc.blocks.map((b) => b.id),
  );
});
