import { readFile } from "node:fs/promises";
import { expect, test, type Page } from "@playwright/test";
import type { MathfieldElement } from "mathlive";
import { deserialize, serialize } from "../../src/core/file";
import { calculate } from "../../src/core/engine";
import { formulaSyntax } from "../../src/core/syntax";
import { cases, grammarWorksheet } from "../grammar-cases";

test.describe.configure({ mode: "parallel" });

const region = (page: Page, id: string) =>
  page.locator('.editor-paper [data-region="' + id + '"]');
async function load(page: Page, contents: string) {
  await page.getByLabel("Abrir documento MathStruct").setInputFiles({
    name: "gramatica.mathstruct",
    mimeType: "application/json",
    buffer: Buffer.from(contents),
  });
  await expect(page.locator(".outline-list button").first()).toHaveText(
    "precedencia",
  );
}
async function select(page: Page, id: string) {
  await page
    .locator(".outline-list")
    .getByRole("button", { name: id, exact: true })
    .click();
  return region(page, id);
}
async function save(page: Page) {
  const download = page.waitForEvent("download");
  await page.getByRole("button", { name: "Salvar", exact: true }).click();
  return readFile((await (await download).path())!, "utf8");
}
test.beforeEach(async ({ page }) => {
  await page.goto("/");
  await load(page, serialize(grammarWorksheet()));
});

for (let start = 0; start < cases.length; start += 20) {
  const group = cases.slice(start, start + 20);
  test(
    "escrita linear, edição MathLive e arquivo · casos " +
      (start + 1) +
      " a " +
      (start + group.length),
    async ({ page }) => {
      test.setTimeout(120_000);
      for (const row of group) {
        await test.step(row.source, async () => {
          const block = await select(page, row.id);
          await block.press("Enter");
          const math = block.locator("math-field");
          const linear = block.getByRole("textbox", { name: "Entrada linear" });
          const toggle = block.getByRole("button", {
            name: "Entrada linear",
            exact: true,
          });
          await toggle.click();
          await linear.fill(row.source);
          await block
            .getByRole("button", { name: "Notação matemática" })
            .click();
          const latex = await math.evaluate((el) =>
            (el as MathfieldElement).getValue(),
          );
          expect(latex).toBeTruthy();
          // Insert into a different formula so this exercises MathLive's export,
          // including its normalization, instead of reusing the untouched source.
          await toggle.click();
          await linear.fill("987654321");
          await block
            .getByRole("button", { name: "Notação matemática" })
            .click();
          await math.evaluate((el, latex) => {
            const field = el as MathfieldElement;
            field.executeCommand("selectAll");
            field.insert(latex, { format: "latex" });
          }, latex);
          await toggle.click();
          const written = await linear.inputValue();
          expect(formulaSyntax(written)).toEqual(formulaSyntax(row.source));
          await linear.press("Control+Enter");
          await expect(block).toBeFocused();
        });
      }
      const file = await save(page);
      await load(page, file);
      const results = calculate(deserialize(file));
      for (const row of group) {
        const block = await select(page, row.id);
        const r = results.get(row.id)!;
        expect(r.error).toBeUndefined();
        if (row.value !== undefined) {
          expect(r.number).toBe(row.value);
          expect(r.unit).toBe(row.unit ?? "");
          await expect(
            page.locator(".inspector .result-card strong"),
          ).toHaveText(r.display!);
        } else {
          await expect(block.getByRole("math")).toHaveAttribute(
            "aria-label",
            /soma/,
          );
        }
      }
    },
  );
}

test("a forma do produto muda na folha e na impressão e conserva o cálculo e a árvore", async ({
  page,
}) => {
  const length = await select(page, "comprimento");
  await expect(length.getByRole("math")).toHaveAttribute(
    "aria-label",
    /1,25 m$/,
  );
  const block = await select(page, "comprimento-dobro");
  const formula = block.locator(".formula-line > math-span").first();
  await expect(formula).toContainText("\\cdot");
  await page.getByLabel("Multiplicação na folha").selectOption("juxtaposed");
  await expect(formula).not.toContainText("\\cdot");
  await expect(block.getByRole("math")).toHaveAttribute("aria-label", /2,5 m$/);
  const file = await save(page);
  const saved = JSON.parse(file).blocks.find(
    (b: { id: string }) => b.id === "comprimento-dobro",
  );
  expect(saved).toMatchObject({
    product: "juxtaposed",
    source: "2*L =",
    syntax: {
      evaluate: true,
      expression: { op: "*", args: [{ n: 2 }, { symbol: "L" }] },
    },
  });
  await load(page, file);
  await select(page, "comprimento-dobro");
  await expect(page.getByLabel("Multiplicação na folha")).toHaveValue(
    "juxtaposed",
  );
  await page.emulateMedia({ media: "print" });
  const printed = page
    .locator('.print-pages [data-region="comprimento-dobro"] math')
    .first();
  await expect(printed).toBeAttached();
  const productSign = printed.locator("mo").filter({ hasText: /[·⋅]/ });
  await expect(productSign).toHaveCount(0);
  await page.emulateMedia({ media: "screen" });
  await page.getByLabel("Multiplicação na folha").selectOption("dot");
  await expect(formula).toContainText("\\cdot");
  await page.emulateMedia({ media: "print" });
  await expect(productSign).toHaveCount(1);
});

test("rascunhos linear e visual sobrevivem à reabertura e podem ser concluídos", async ({
  page,
}) => {
  const block = await select(page, "precedencia");
  await block.press("Enter");
  await block
    .getByRole("button", { name: "Entrada linear", exact: true })
    .click();
  const linear = block.getByRole("textbox", { name: "Entrada linear" });
  await linear.fill("P := (2 +");
  await linear.press("Enter");
  await block.getByRole("button", { name: "Guardar rascunho" }).click();
  const visual = await select(page, "parenteses");
  await visual.press("Enter");
  const math = visual.locator("math-field");
  const raw = await math.evaluate((el) => {
    const field = el as MathfieldElement;
    field.value = "\\frac{1}{\\placeholder{}}";
    return field.getValue();
  });
  await math.press("Enter");
  await expect(visual.getByRole("alert")).toContainText(
    /espaço vazio|incompleta/,
  );
  await visual.getByRole("button", { name: "Guardar rascunho" }).click();
  const file = await save(page);
  const data = JSON.parse(file).blocks;
  expect(data[0]).toMatchObject({ source: "P := (2 +" });
  expect(data[1]).toMatchObject({ source: raw, sourceFormat: "latex" });
  expect(data[0].syntax).toBeUndefined();
  expect(data[1].syntax).toBeUndefined();
  await load(page, file);
  await expect(
    (await select(page, "comprimento-dobro")).getByRole("math"),
  ).toHaveAttribute("aria-label", /2,5 m$/);
  await select(page, "precedencia");
  await block.press("Enter");
  await expect(linear).toHaveValue("P := (2 +");
  await linear.fill("P := (2 + 3)");
  await linear.press("Enter");
  await expect(block.getByRole("math")).toHaveAttribute("aria-label", / = 5$/);
  await select(page, "parenteses");
  await visual.press("Enter");
  expect(await math.evaluate((el) => (el as MathfieldElement).getValue())).toBe(
    raw,
  );
  await math.evaluate((el) => {
    (el as MathfieldElement).value = "\\frac{1}{4}";
  });
  await math.press("Enter");
  await expect(visual.getByRole("math")).toHaveAttribute("aria-label", /0,25$/);
  const corrected = JSON.parse(await save(page)).blocks[1];
  expect(corrected.sourceFormat).toBeUndefined();
  expect(corrected.syntax.expression.op).toBe("/");
});

test("mantém o rótulo térmico ao mudar a escala de saída e reabrir a memória", async ({
  page,
}) => {
  await select(page, "temperatura-fahrenheit");
  const card = page.locator(".inspector .result-card");
  await expect(card).toContainText("Temperatura absoluta");
  await page.getByLabel("Unidade de saída").fill("K");
  await expect(card.locator("strong")).toHaveText("273,15 K");
  await select(page, "variacao-fahrenheit");
  await expect(card).toContainText("Variação de temperatura");
  await page.getByLabel("Unidade de saída").fill("K");
  await expect(card.locator("strong")).toHaveText("10 ΔK");
  await load(page, await save(page));
  await select(page, "temperatura-fahrenheit");
  await expect(card).toContainText("Temperatura absoluta");
  await expect(card.locator("strong")).toHaveText("273,15 K");
  await select(page, "variacao-fahrenheit");
  await expect(card).toContainText("Variação de temperatura");
  await expect(card.locator("strong")).toHaveText("10 ΔK");
});
