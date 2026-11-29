import { expect, test, type Page } from "@playwright/test";
import { deserialize } from "../../src/core/file";
import { blank, createBlock, type Worksheet } from "../../src/core/model";
const region = (page: Page, id: string) =>
  page.locator(`.editor-paper [data-region="${id}"]`);
const draft = async (page: Page): Promise<Worksheet> =>
  deserialize(
    await page.evaluate(
      () => localStorage.getItem("openstruct.mathstruct.v2.draft")!,
    ),
  );
function memory(): Worksheet {
  const doc = blank();
  doc.blocks = [
    {
      ...createBlock("equation", 40, 60),
      kind: "equation",
      id: "formula",
      label: "Força",
      source: "F := 12 kN",
      unit: "",
      precision: 4,
      substitution: false,
    },
    {
      ...createBlock("plot", 800, 200),
      id: "plot",
      kind: "plot",
      label: "Curva",
      expression: "x",
      variable: "x",
      start: "0",
      end: "2",
      xUnit: "",
      yUnit: "",
      w: 400,
    },
    {
      ...createBlock("summary", 40, 600),
      id: "link",
      kind: "summary",
      label: "Conferência",
      target: "formula",
    },
  ];
  return doc;
}
async function open(page: Page, doc = memory()) {
  await page.goto("/");
  await page.getByLabel("Abrir documento MathStruct").setInputFiles({
    name: "impressao.mathstruct",
    mimeType: "application/json",
    buffer: Buffer.from(JSON.stringify(doc)),
  });
  await expect
    .poll(async () => (await draft(page)).documentId)
    .toBe(doc.documentId);
  return doc;
}
const button = (page: Page, name: string) =>
  page.getByRole("button", { name, exact: true });
async function settings(page: Page) {
  await button(page, "Configurar impressão").click();
}
async function line(page: Page, y: number) {
  await page
    .getByLabel("Quebra em Y (px lógicos)", { exact: true })
    .fill(String(y));
}
async function undo(page: Page) {
  await button(page, "Desfazer").click();
}

test("as três vistas preservam seleção, coordenadas, vínculos, valor e retorno à edição", async ({
  page,
}) => {
  const doc = await open(page);
  await region(page, "formula").click();
  for (const view of ["Limites", "Páginas", "Área livre"]) {
    await button(page, view).click();
    await expect(button(page, view)).toHaveAttribute("aria-pressed", "true");
    await expect(region(page, "formula")).toHaveClass(/selected/);
    await expect(region(page, "link")).toContainText("12 kN");
    expect((await draft(page)).blocks).toEqual(doc.blocks);
  }
  await expect(region(page, "formula")).toBeFocused();
  await page.keyboard.press("Enter");
  await expect(region(page, "formula").locator("math-field")).toBeFocused();
  await page.keyboard.press("Escape");
  await settings(page);
  await page
    .getByRole("combobox", { name: "Formato do papel", exact: true })
    .selectOption("A3");
  await page
    .getByRole("combobox", { name: "Orientação", exact: true })
    .selectOption("landscape");
  await page.getByLabel("Margem esquerda (mm)", { exact: true }).fill("20");
  await button(page, "Fechar configuração de impressão").click();
  await button(page, "Limites").click();
  await expect(page.locator(".print-content-limit")).toHaveCSS(
    "width",
    /1455\.\d+px/,
  );
  await button(page, "Páginas").click();
  await expect(page.locator(".editor-paper .sheet")).toHaveCSS(
    "width",
    "1587px",
  );
  await expect(page.locator(".editor-paper .sheet")).toHaveCSS(
    "height",
    "1123px",
  );
  await expect(region(page, "plot")).toBeVisible();
  expect((await draft(page)).blocks).toEqual(doc.blocks);
  await button(page, "Área livre").click();
  await expect(region(page, "formula")).toBeFocused();
  await page.keyboard.press("Enter");
  await button(page, "Entrada linear").click();
  await page.getByLabel("Entrada linear", { exact: true }).fill("F := 15 kN");
  await page
    .getByLabel("Entrada linear", { exact: true })
    .press("Control+Enter");
  await expect(region(page, "link")).toContainText("15 kN");
  await undo(page);
  await expect(region(page, "link")).toContainText("12 kN");
});

test("insere, move e remove quebras com prévia consistente e desfazer/refazer", async ({
  page,
}) => {
  const doc = await open(page);
  await settings(page);
  await line(page, 500);
  await button(page, "Inserir quebra").click();
  await expect
    .poll(async () => (await draft(page)).print.breaks.map((p) => p.startY))
    .toEqual([0, 500]);
  const id = (await draft(page)).print.breaks[1].id;
  await line(page, 300);
  await button(page, "Mover quebra").click();
  await button(page, "Fechar configuração de impressão").click();
  await button(page, "Limites").click();
  await expect(page.locator(".print-break")).toHaveText(/Y=300/);
  await button(page, "Páginas").click();
  await expect(page.locator(".page-number")).toHaveText("1 / 2");
  await page.locator(".page-list button").nth(1).click();
  await expect(region(page, "link")).toContainText("12 kN");
  await expect(region(page, "link")).toHaveCSS("top", "300px");
  await settings(page);
  await page
    .getByRole("combobox", { name: "Quebra selecionada", exact: true })
    .selectOption(id);
  await button(page, "Remover quebra").click();
  await expect
    .poll(async () => (await draft(page)).print.breaks.length)
    .toBe(1);
  await undo(page);
  await expect
    .poll(async () => (await draft(page)).print.breaks.map((p) => p.startY))
    .toEqual([0, 300]);
  await button(page, "Refazer").click();
  await expect
    .poll(async () => (await draft(page)).print.breaks.length)
    .toBe(1);
  expect((await draft(page)).blocks).toEqual(doc.blocks);
});

test("arrasta quebra em um passo do histórico e cancela com Escape", async ({
  page,
}) => {
  const doc = await open(page);
  await settings(page);
  await line(page, 350);
  await button(page, "Inserir quebra").click();
  await button(page, "Fechar configuração de impressão").click();
  await button(page, "Limites").click();
  const handle = page.locator(".print-break"),
    box = (await handle.boundingBox())!;
  await page.mouse.move(box.x + box.width - 70, box.y + 12);
  await page.mouse.down();
  await page.mouse.move(box.x + box.width - 70, box.y + 112, { steps: 6 });
  await page.mouse.up();
  await expect(handle).toHaveText(/Y=450/);
  await undo(page);
  await expect(handle).toHaveText(/Y=350/);
  const r = (await handle.boundingBox())!;
  await page.mouse.move(r.x + r.width - 70, r.y + 12);
  await page.mouse.down();
  await page.mouse.move(r.x + r.width - 70, r.y + 52, { steps: 4 });
  await page.keyboard.press("Escape");
  await page.mouse.up();
  await expect(handle).toHaveText(/Y=350/);
  await button(page, "Refazer").click();
  await expect(handle).toHaveText(/Y=450/);
  expect((await draft(page)).blocks).toEqual(doc.blocks);
});

test("margens inválidas e quebras duplicadas não entram no documento nem no histórico", async ({
  page,
}) => {
  const doc = await open(page);
  await settings(page);
  await page.getByLabel("Margem direita (mm)", { exact: true }).fill("999");
  await expect(page.getByText(/Margens inválidas:/)).toBeVisible();
  expect((await draft(page)).print).toEqual(doc.print);
  await line(page, 400);
  await button(page, "Inserir quebra").click();
  await button(page, "Inserir quebra").click();
  await expect
    .poll(async () => (await draft(page)).print.breaks.length)
    .toBe(2);
  await undo(page);
  await expect
    .poll(async () => (await draft(page)).print.breaks.length)
    .toBe(1);
});

test("PDF usa o formato e a orientação da mesma projeção", async ({ page }) => {
  await open(page);
  await settings(page);
  for (const [paper, orientation, w, h] of [
    ["A4", "portrait", 595.5, 842.25],
    ["A3", "landscape", 1190.25, 842.25],
    ["Letter", "portrait", 612, 792],
  ] as const) {
    await page
      .getByRole("combobox", { name: "Formato do papel", exact: true })
      .selectOption(paper);
    await page
      .getByRole("combobox", { name: "Orientação", exact: true })
      .selectOption(orientation);
    const pdf = await page.pdf({ preferCSSPageSize: true });
    const box = /\/MediaBox\s*\[\s*0\s+0\s+([\d.]+)\s+([\d.]+)\s*\]/.exec(
      pdf.toString("latin1"),
    );
    expect(box).not.toBeNull();
    // Chromium quantizes CSS paper dimensions when converting to PDF points.
    expect(Math.abs(Number(box![1]) - w)).toBeLessThan(1);
    expect(Math.abs(Number(box![2]) - h)).toBeLessThan(1);
    expect(pdf.toString("latin1").match(/\/Type \/Page\b/g)).toHaveLength(
      paper === "A3" ? 1 : 2,
    );
  }
});

test("conserva as quebras v1 e a região ativa entre vistas", async ({
  page,
}) => {
  await page.goto("/");
  await page
    .getByLabel("Abrir documento MathStruct")
    .setInputFiles("tests/fixtures/v1-duas-paginas.mathstruct");
  await expect.poll(async () => (await draft(page)).title).toBe("Ensaio de força");
  const before = await draft(page);
  await button(page, "Páginas").click();
  await page.locator(".page-list button").nth(1).click();
  await region(page, "vinculo").click();
  for (const view of ["Limites", "Área livre", "Páginas"]) {
    await button(page, view).click();
    await expect(region(page, "vinculo")).toHaveClass(/selected/);
    await expect(region(page, "vinculo")).toContainText("12 kN");
    expect(await draft(page)).toEqual(before);
  }
  await expect(page.locator(".page-number")).toHaveText("2 / 2");
  await expect(region(page, "vinculo")).toHaveCSS("top", "120px");
});

test("trocar de vista recupera câmera e foco mesmo com coordenadas distantes", async ({
  page,
}) => {
  const doc = blank();
  doc.blocks = [
    {
      ...createBlock("text", 1e9, 1e12),
      id: "far",
      kind: "text",
      text: "Região distante",
      style: "body",
    },
  ];
  doc.print.breaks.push({ id: "far-page", name: "Distante", startY: 1e12 });
  await open(page, doc);
  await page.locator(".outline-list button").click();
  const before = await region(page, "far").boundingBox();
  for (const view of ["Limites", "Páginas", "Área livre"]) {
    await button(page, view).click();
    await expect(region(page, "far")).toHaveClass(/selected/);
    if (view === "Páginas")
      await expect(page.locator(".print-overflow")).toBeVisible();
  }
  await expect(region(page, "far")).toBeFocused();
  await expect
    .poll(async () =>
      Math.abs((await region(page, "far").boundingBox())!.x - before!.x),
    )
    .toBeLessThan(2);
  expect((await draft(page)).blocks).toEqual(doc.blocks);
  expect(
    await page.locator(".free-frame").evaluate((e) => e.scrollWidth),
  ).toBeLessThanOrEqual(1048576);
});
