import { readFile } from "node:fs/promises";
import { expect, test, type Page } from "@playwright/test";
import { blank, createBlock } from "../../src/core/model";
import { deserialize } from "../../src/core/file";
const region = (page: Page, i: number) =>
  page.locator(`.editor-paper [data-region="eq-${i}"]`);
const button = (page: Page, name: string) =>
  page.getByRole("button", { name, exact: true });
const math = (page: Page, i: number) =>
  region(page, i).locator('[role="math"]').first();
const input = (page: Page) => page.getByLabel("Abrir documento MathStruct");
async function load(page: Page, content: string) {
  await input(page).setInputFiles({
    name: "unidades.mathstruct",
    mimeType: "application/json",
    buffer: Buffer.from(content),
  });
  await expect(region(page, 0)).toBeAttached();
}
function memory(sources: [string, string][]) {
  const doc = blank();
  doc.blocks = sources.map(([source, unit], i) => ({
    ...createBlock("equation", 55, 30 + i * 80),
    kind: "equation",
    id: `eq-${i}`,
    label: `Equação ${i}`,
    source,
    unit,
    precision: 8,
    substitution: false,
  }));
  return JSON.stringify(doc);
}
async function registry(page: Page) {
  await button(page, "Arquivo").click();
  await button(page, "Unidades do documento…").click();
  return page.getByRole("dialog", {
    name: "Unidades do documento",
    exact: true,
  });
}
async function add(
  page: Page,
  index: number,
  symbol: string,
  factor: string,
  unit: string,
) {
  await button(page, "Adicionar unidade").click();
  const group = page.getByRole("group", {
    name: `Unidade ${index}`,
    exact: true,
  });
  await group.getByLabel("Símbolo", { exact: true }).fill(symbol);
  await group.getByLabel("Fator", { exact: true }).fill(factor);
  await group.getByLabel("Referência", { exact: true }).fill(unit);
  return group;
}

test("cadastra, sugere e reabre a unidade em perfil limpo", async ({
  page,
  browser,
  baseURL,
}) => {
  await page.goto("/");
  await load(
    page,
    memory([
      ["3 uFrc", ""],
      ["10 kN", "uFrc"],
      ["0", ""],
    ]),
  );
  await registry(page);
  await expect(await add(page, 1, "uFrc", "2", "kN")).toContainText("força");
  await button(page, "Aplicar cadastro").click();
  await expect(math(page, 0)).toHaveAttribute("aria-label", /6 kN$/);
  await expect(math(page, 1)).toHaveAttribute("aria-label", /5 uFrc$/);
  await region(page, 2).press("Enter");
  await button(page, "Entrada linear").click();
  const source = page.getByRole("textbox", {
    name: "Entrada linear",
    exact: true,
  });
  await source.fill("3*@uFr");
  await expect(page.getByRole("option", { name: /@uFrc.*2 kN/ })).toBeVisible();
  await source.press("F1");
  const help = page.getByRole("region", { name: "Unidade uFrc", exact: true });
  await expect(help).toContainText("2 kN");
  await help
    .getByRole("button", { name: "Inserir unidade", exact: true })
    .click();
  await expect(source).toHaveValue("3*@uFrc");
  await source.press("Control+Enter");
  await expect(math(page, 2)).toHaveAttribute("aria-label", /6 kN$/);
  const transfer = page.waitForEvent("download");
  await button(page, "Salvar").click();
  const bytes = await readFile((await (await transfer).path())!, "utf8");
  expect(deserialize(bytes).customUnits).toEqual([
    { symbol: "uFrc", factor: 2, reference: "kN" },
  ]);
  const clean = await browser.newContext({ baseURL });
  try {
    const reopened = await clean.newPage();
    await reopened.goto("/");
    await load(reopened, bytes);
    await expect(math(reopened, 1)).toHaveAttribute("aria-label", /5 uFrc$/);
    await load(reopened, memory([["3 uFrc", ""]]));
    await expect(region(reopened, 0)).toContainText(/uFrc.*não foi definido/);
  } finally {
    await clean.close();
  }
});

test("o cadastro identifica conflitos e ciclos e o inspetor explica a conversão", async ({
  page,
}) => {
  await page.goto("/");
  await load(
    page,
    memory([
      ["tensao := 4 MPa", "MPa"],
      ["tensao", "N/mm²"],
      ["3 uFrc", ""],
    ]),
  );
  const dialog = await registry(page);
  await expect(await add(page, 1, "kN", "3", "N")).toContainText(/reservado/);
  await add(page, 2, "UnA", "2", "UnB");
  const other = await add(page, 3, "UnB", "1", "UnA");
  await expect(other).toContainText("UnA → UnB → UnA");
  await add(page, 4, "uFrc", "2", "kN");
  await dialog
    .getByRole("button", { name: "Aplicar cadastro", exact: true })
    .click();
  await expect(math(page, 2)).toHaveAttribute("aria-label", /6 kN$/);
  await expect(math(page, 1)).toHaveAttribute("aria-label", /4 N\/mm²$/);
  await page
    .locator(".outline-list")
    .getByRole("button", { name: "Equação 0", exact: true })
    .click();
  await page.getByLabel("Unidade de saída", { exact: true }).fill("m");
  await expect(page.locator(".inspector .error").first()).toContainText(
    /pressão.*comprimento/i,
  );
  await expect(math(page, 1)).toHaveAttribute("aria-label", /4 N\/mm²$/);
});
