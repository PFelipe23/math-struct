import { draft } from "./draft";
import { readFile } from "node:fs/promises";
import { expect, test, type Locator, type Page } from "@playwright/test";
import type { MathfieldElement } from "mathlive";
import {
  blank,
  LINE_BREAK,
  type Note,
  type Worksheet,
} from "../../src/core/model";

const block = (page: Page, id: string) =>
  page.locator(`.editor-paper [data-region="${id}"]`);
const note: Note = {
  id: "nota",
  x: 100,
  y: 100,
  w: 310,
  label: "",
  kind: "text",
  text: "Memória de cálculo",
  style: "body",
};

async function open(page: Page, doc: Worksheet) {
  await page.goto("/");
  await page.getByLabel("Abrir documento MathStruct").setInputFiles({
    name: "edicao.mathstruct",
    mimeType: "application/json",
    buffer: Buffer.from(JSON.stringify(doc)),
  });
  await expect
    .poll(async () => (await draft(page)).documentId)
    .toBe(doc.documentId);
}
async function download(page: Page, action: () => Promise<void>) {
  const saved = page.waitForEvent("download");
  await action();
  return readFile((await (await saved).path())!);
}
async function drag(page: Page, handle: Locator, pixels: number) {
  const r = (await handle.boundingBox())!;
  const x = r.x + r.width / 2,
    y = r.y + r.height / 2;
  await page.mouse.move(x, y);
  await page.mouse.down();
  await page.mouse.move(x + pixels, y, { steps: 6 });
  await page.mouse.up();
}

test("cria título, parágrafos, fração e rótulo na folha e reabre o arquivo", async ({
  page,
}) => {
  await open(page, blank());
  const text = page.getByRole("textbox", { name: "Texto na folha" });
  await page.getByRole("button", { name: "Inserir texto" }).click();
  await expect(text).toBeFocused();
  await page.keyboard.insertText("Verificação à flexão");
  await page
    .getByRole("combobox", { name: "Estilo do texto na folha" })
    .selectOption("heading");
  await text.press("Control+Enter");
  await expect(page.locator(".editor-paper h2")).toHaveText(
    "Verificação à flexão",
  );

  await page.getByRole("button", { name: "Inserir texto" }).click();
  await page.keyboard.insertText("Equação de referência.");
  await text.press("Shift+Enter");
  await page.keyboard.insertText("Na mesma hipótese.");
  await text.press("Enter");
  await page.keyboard.insertText("Conclusão da análise.");
  await text.press("Control+Enter");
  const body = page.locator(".editor-paper .note");
  await expect(body.locator("p")).toHaveCount(2);
  expect(await body.locator("p").first().textContent()).toBe(
    "Equação de referência.\nNa mesma hipótese.",
  );

  await page.getByRole("button", { name: "Inserir equação" }).click();
  const math = page.locator(".editor-paper [data-region] math-field");
  await expect(math).toBeVisible();
  await page
    .getByRole("button", { name: "Entrada linear", exact: true })
    .click();
  await page
    .getByRole("textbox", { name: "Entrada linear" })
    .fill("r := 3 / 4");
  await page.getByRole("button", { name: "Notação matemática" }).click();
  await expect
    .poll(() => math.evaluate((el) => (el as MathfieldElement).getValue()))
    .toContain("\\frac");
  await math.press("Control+Enter");
  await expect(page.locator(".editor-paper .formula-line")).toHaveAttribute(
    "aria-label",
    /0[,.]75/,
  );

  await page.getByRole("button", { name: "Inserir gráfico" }).click();
  const graph = page.locator(".editor-paper .b-plot");
  await graph.locator(".plot-title strong").dblclick();
  const label = graph.getByRole("textbox", { name: "Rótulo na folha" });
  await label.fill("Resposta à flexão");
  await label.press("Enter");
  await expect(graph).toBeFocused();
  await expect(page.getByLabel("Descrição", { exact: true })).toHaveValue(
    "Resposta à flexão",
  );
  const bytes = await download(page, () =>
    page.getByRole("button", { name: "Salvar", exact: true }).click(),
  );
  const saved: Worksheet = JSON.parse(bytes.toString());
  expect(saved.blocks[1]).toMatchObject({
    text:
      "Equação de referência." +
      LINE_BREAK +
      "Na mesma hipótese.\nConclusão da análise.",
  });
  expect(saved.blocks[2]).toMatchObject({ source: "r := 3 / 4" });
  await page.getByLabel("Abrir documento MathStruct").setInputFiles({
    name: "ensaio.mathstruct",
    mimeType: "application/json",
    buffer: bytes,
  });
  await expect(body.locator("p")).toHaveCount(2);
  await expect(graph.locator(".plot-title strong")).toHaveText(
    "Resposta à flexão",
  );
  await page.emulateMedia({ media: "print" });
  await expect(page.locator(".print-pages .note p")).toHaveCount(2);
  await expect(page.locator(".print-pages .inline-editor")).toHaveCount(0);
});

for (const view of ["Área livre", "Páginas"]) {
  test(`em ${view}, mantém seleção e desfaz as larguras e o conteúdo separadamente`, async ({
    page,
  }) => {
    const doc = blank();
    const before =
      "Primeiro parágrafo longo para testar o ajuste à largura disponível.\nSegundo parágrafo" +
      LINE_BREAK +
      "Linha manual.";
    doc.blocks = [{ ...note, text: before }];
    await open(page, doc);
    await page.getByRole("button", { name: view, exact: true }).click();
    await page.getByRole("button", { name: "Aumentar zoom" }).click();
    const region = block(page, "nota");
    await region.focus();
    await region.press("Enter");
    const input = region.getByRole("textbox", { name: "Texto na folha" });
    const start = before.indexOf("parágrafo");
    await input.evaluate(
      (el: HTMLTextAreaElement, start) =>
        el.setSelectionRange(start, start + 9),
      start,
    );
    const scale = await region.evaluate(
      (el) =>
        el.getBoundingClientRect().width / (el as HTMLElement).offsetWidth,
    );
    const handle = region.getByRole("button", { name: /Redimensionar/ });
    await drag(page, handle, -Math.round(120 * scale));
    const narrow = (await draft(page)).blocks[0].w;
    expect(narrow).toBeCloseTo(190, 0);
    await expect(input).toBeFocused();
    expect(
      await input.evaluate((el: HTMLTextAreaElement) => [
        el.selectionStart,
        el.selectionEnd,
      ]),
    ).toEqual([start, start + 9]);
    await drag(page, handle, Math.round(80 * scale));
    const wide = (await draft(page)).blocks[0].w;
    expect(wide).toBeCloseTo(270, 0);
    await page.keyboard.insertText("trecho");
    const changed = before.replace("parágrafo", "trecho");
    await expect(input).toHaveValue(changed);
    expect((await draft(page)).blocks[0]).toMatchObject({
      text: before,
      x: note.x,
      y: note.y,
    });
    await input.press("Control+Enter");
    await expect(region).toBeFocused();
    await page.keyboard.press("Control+z");
    expect((await draft(page)).blocks[0]).toMatchObject({
      text: before,
      w: wide,
    });
    await page.keyboard.press("Control+z");
    expect((await draft(page)).blocks[0].w).toBe(narrow);
    await page.keyboard.press("Control+Shift+z");
    await page.keyboard.press("Control+Shift+z");
    expect((await draft(page)).blocks[0]).toMatchObject({
      text: changed,
      w: wide,
    });
    const bytes = await download(page, () =>
      page.getByRole("button", { name: "Salvar", exact: true }).click(),
    );
    await page.getByLabel("Abrir documento MathStruct").setInputFiles({
      name: "texto.mathstruct",
      mimeType: "application/json",
      buffer: bytes,
    });
    await expect(block(page, "nota").locator("p")).toHaveCount(2);
    const reopened = (await draft(page)).blocks[0];
    expect(reopened).toMatchObject({ text: changed, w: wide });
  });
}

test("preserva a palavra selecionada, cancela com Esc e confirma antes de editar no inspetor", async ({
  page,
}) => {
  const doc = blank();
  doc.blocks = [{ ...note, text: "Primeiro parágrafo.\nCálculo da seção." }];
  await open(page, doc);
  const region = block(page, "nota"),
    word = region.locator("p").nth(1);
  await region.click();
  await expect(
    page.getByRole("textbox", { name: "Conteúdo", exact: true }),
  ).toBeVisible();
  const at = await word.evaluate((el) => {
    const range = document.createRange();
    range.setStart(el.firstChild!, 0);
    range.setEnd(el.firstChild!, 7);
    const r = range.getBoundingClientRect();
    return { x: r.left + r.width / 2, y: r.top + r.height / 2 };
  });
  await page.mouse.dblclick(at.x, at.y);
  const input = region.getByRole("textbox", { name: "Texto na folha" });
  expect(
    await input.evaluate((el: HTMLTextAreaElement) =>
      el.value.slice(el.selectionStart, el.selectionEnd).trim(),
    ),
  ).toBe("Cálculo");
  await page.keyboard.insertText("Análise");
  await input.press("Escape");
  await expect(region).toBeFocused();
  await expect(
    page.getByRole("button", { name: "Desfazer", exact: true }),
  ).toBeDisabled();
  expect((await draft(page)).blocks).toEqual(doc.blocks);
  await region.press("Enter");
  await input.fill("Ação confirmada");
  const inspector = page.getByRole("textbox", {
    name: "Conteúdo",
    exact: true,
  });
  await expect(inspector).toHaveValue("Ação confirmada");
  await inspector.focus();
  await expect(inspector).toHaveValue("Ação confirmada");
  await inspector.fill("Revisão pelo inspetor");
  await region.focus();
  await region.press("Enter");
  await expect(input).toHaveValue("Revisão pelo inspetor");
});

test.describe("folha em tela estreita", () => {
  test.use({
    hasTouch: true,
    isMobile: true,
    viewport: { width: 390, height: 844 },
  });
  test("o toque duplo edita no lugar e o toque simples abre o inspetor", async ({
    page,
  }) => {
    const doc = blank();
    doc.blocks = [{ ...note, x: 60, w: 240 }];
    await open(page, doc);
    const region = block(page, note.id);
    const input = region.getByRole("textbox", { name: "Texto na folha" });
    for (const view of ["Área livre", "Páginas"]) {
      await page.getByRole("button", { name: view, exact: true }).tap();
      const p = region.locator("p");
      await p.tap();
      await p.tap();
      await expect(input).toBeFocused();
      await expect(
        region.getByRole("button", { name: "Aplicar" }),
      ).toBeInViewport();
      await region.getByRole("button", { name: "Cancelar" }).tap();
    }
    await region.locator("p").tap();
    await expect(
      page.getByRole("textbox", { name: "Conteúdo", exact: true }),
    ).toBeVisible();
  });
});

test("equação inválida conserva o rascunho e Ctrl+S grava a expressão corrigida", async ({
  page,
}) => {
  const doc = blank();
  doc.blocks = [
    {
      id: "eq",
      x: 60,
      y: 70,
      w: 300,
      label: "Área",
      kind: "equation",
      source: "A := 4",
      unit: "",
      precision: 4,
      substitution: false,
    },
  ];
  await open(page, doc);
  const region = block(page, "eq");
  await region.focus();
  await region.press("Enter");
  await region.getByRole("button", { name: "Entrada linear" }).click();
  const input = region.getByRole("textbox", { name: "Entrada linear" });
  await input.fill("A := (");
  await input.press("Enter");
  await expect(region.getByRole("alert")).toBeVisible();
  await page.getByRole("button", { name: "Inserir texto" }).click();
  await expect(input).toBeFocused();
  expect((await draft(page)).blocks).toHaveLength(1);
  await input.fill("A := 9");
  const bytes = await download(page, () => input.press("Control+s"));
  expect(JSON.parse(bytes.toString()).blocks[0].source).toBe("A := 9");
  await region.focus();
  await region.press("Shift+Enter");
  const label = region.getByRole("textbox", { name: "Rótulo na folha" });
  await label.fill("Área líquida");
  await label.press("Escape");
  await expect(region.locator(".field-label")).toHaveText("Área");
});

test("abre uma equação distante pelo enquadramento e mantém o cursor da fração sob zoom", async ({
  page,
}) => {
  const doc = blank();
  const far = {
    id: "far",
    kind: "equation" as const,
    label: "Fração distante",
    x: 2_000_000,
    y: 500_000,
    w: 260,
    source: "12 / 5",
    unit: "",
    precision: 5,
    substitution: false,
  };
  doc.blocks = [note, far];
  await open(page, doc);
  await page.getByRole("button", { name: "Enquadrar conteúdo" }).click();
  const region = block(page, far.id);
  await expect(region).toHaveClass(/overview-region/);
  await region.dblclick();
  const math = region.locator("math-field");
  await expect(math).toBeInViewport();
  const selection = await math.evaluate((el) => {
    const field = el as MathfieldElement;
    field.position = 2;
    return field.selection;
  });
  await page.getByRole("button", { name: "Aumentar zoom" }).click();
  await drag(page, region.getByRole("button", { name: /Redimensionar/ }), 44);
  expect(
    await math.evaluate((el) => (el as MathfieldElement).selection),
  ).toEqual(selection);
  await math.press("Escape");
  await expect(region).toBeFocused();
  expect((await draft(page)).blocks[1]).toMatchObject({
    x: far.x,
    y: far.y,
    source: far.source,
  });
});

test("edita legendas de imagem e vínculo, preserva o destino e permite desfazer uma quebra no rascunho", async ({
  page,
}) => {
  const doc = blank();
  doc.blocks = [
    note,
    {
      id: "q",
      kind: "equation",
      label: "Carga",
      x: 60,
      y: 190,
      w: 170,
      source: "F := 2",
      unit: "",
      precision: 4,
      substitution: false,
    },
    {
      id: "sum",
      kind: "summary",
      label: "Resultado",
      x: 60,
      y: 295,
      w: 210,
      target: "q",
    },
    {
      id: "fig",
      kind: "image",
      label: "Figura",
      x: 60,
      y: 420,
      w: 240,
      height: 90,
      src: "sketch:beam",
    },
  ];
  await open(page, doc);
  for (const [id, name] of [
    ["sum", "Carga de serviço"],
    ["fig", "Viga em elevação"],
  ]) {
    const region = block(page, id);
    await region.locator("small").dblclick();
    const input = region.getByRole("textbox", { name: "Rótulo na folha" });
    await input.fill(name);
    await input.press("Enter");
    await expect(region.locator("small")).toHaveText(name);
  }
  await block(page, "sum")
    .getByRole("button", { name: "Ir à equação de origem" })
    .click();
  await expect(
    page.getByRole("textbox", { name: "Expressão", exact: true }),
  ).toHaveValue("F := 2");
  const region = block(page, note.id);
  await region.focus();
  await region.press("Enter");
  const input = region.getByRole("textbox", { name: "Texto na folha" });
  await input.press("End");
  await input.press("Shift+Enter");
  await expect(input).toHaveValue(note.text + LINE_BREAK);
  await input.press("Control+z");
  await expect(input).toHaveValue(note.text);
  await input.press("Escape");
  expect((await draft(page)).blocks[2]).toMatchObject({
    label: "Carga de serviço",
    target: "q",
  });
});
