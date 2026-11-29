import { readFile } from "node:fs/promises";
import { expect, test, type Page } from "@playwright/test";
import type { MathfieldElement } from "mathlive";
import { deserialize } from "../../src/core/file";
import { blank, createBlock, type Equation } from "../../src/core/model";
import { formulaSyntax } from "../../src/core/syntax";

const region = (page: Page, id: string) =>
  page.locator(`.editor-paper [data-region="${id}"]`);
const result = (page: Page, id: string) => region(page, id).getByRole("math");

function fixture() {
  const doc = blank();
  doc.blocks = [
    ["v", "v := [2 mm; 4 mm; 6 mm]"],
    ["w", "w := [1; 2; 3]"],
    ["sub", "v_1 := 70"],
    ["literal", "v_1"],
    ["first", "v[1]"],
    ["dot", "v * w"],
    ["zero", "v[0]"],
    ["two", "v[2]"],
    ["draft", "0"],
    ["short", "v * [1; 2]"],
    ["four", "v[4]"],
  ].map(([id, source], i): Equation => ({
    ...createBlock("equation", 45 + Math.floor(i / 6) * 380, 28 + i % 6 * 85),
    kind: "equation", id, label: id, source, unit: "", precision: 6, substitution: false,
  }));
  const { indexBase: _, ...legacy } = doc;
  return JSON.stringify(legacy);
}

async function load(page: Page, contents: string, filename: string) {
  await page.getByLabel("Abrir documento MathStruct").setInputFiles({
    name: filename, mimeType: "application/json", buffer: Buffer.from(contents),
  });
  await expect(region(page, "dot")).toBeVisible();
}

async function save(page: Page, copy = false) {
  const pending = page.waitForEvent("download");
  if (copy) {
    await page.getByRole("button", { name: "Arquivo", exact: true }).click();
    await page.getByRole("button", { name: "Salvar como…", exact: true }).click();
  } else await page.getByRole("button", { name: "Salvar", exact: true }).click();
  return readFile((await (await pending).path())!, "utf8");
}

async function editVisual(page: Page, id: string) {
  const block = region(page, id);
  await block.press("Enter");
  const math = block.locator("math-field");
  await expect(math).toBeFocused();
  return { block, math };
}

test("edita vetor e índice visualmente e preserva o subscrito literal na ida e volta", async ({ page }) => {
  await page.goto("/");
  await load(page, fixture(), "vetores.mathstruct");
  await expect(result(page, "first")).toHaveAttribute("aria-label", /2 mm$/);
  await expect(result(page, "literal")).toHaveAttribute("aria-label", /70$/);
  await expect(result(page, "dot")).toHaveAttribute("aria-label", /28 mm$/);
  await expect(region(page, "short")).toContainText(/comprimentos iguais/i);
  await expect(region(page, "four")).toContainText(/4.*1 a 3/);

  const { block, math } = await editVisual(page, "draft");
  await page.keyboard.press("Control+a");
  const help = block.locator("details").filter({ hasText: "Vetores e índices" });
  await help.locator("summary").click();
  await expect(help).toContainText("O primeiro elemento nesta memória é v[1]");
  await help.getByRole("button", { name: "Inserir vetor" }).click();
  await expect(math).toBeFocused();
  await page.keyboard.type("2");
  await page.keyboard.press("Tab");
  await page.keyboard.type("4;6");
  await page.keyboard.press("Alt+m");
  const linear = block.getByRole("textbox", { name: "Entrada linear" });
  await expect(linear).toHaveValue("[2; 4; 6]");
  await linear.press("Control+Enter");
  await expect(result(page, "draft")).toHaveAttribute("aria-label", /\[2; 4; 6\]$/);

  const indexed = await editVisual(page, "first");
  await indexed.math.evaluate((el) => {
    const field = el as MathfieldElement;
    field.value = "v";
    field.position = field.lastOffset;
  });
  const access = indexed.block.locator("details").filter({ hasText: "Vetores e índices" });
  await access.locator("summary").click();
  await access.getByRole("button", { name: "Inserir índice" }).click();
  await expect(indexed.math).toBeFocused();
  await indexed.math.press("1");
  await expect.poll(() => indexed.math.evaluate((el) => (el as MathfieldElement).getValue()))
    .toMatch(/v.*\[1/);
  await indexed.math.press("Alt+m");
  const entry = indexed.block.getByRole("textbox", { name: "Entrada linear" });
  await expect(entry).toHaveValue("v[1]");
  await entry.press("Control+Enter");

  const named = await editVisual(page, "literal");
  const latex = await named.math.evaluate((el) => (el as MathfieldElement).getValue());
  expect(latex).toMatch(/_\{/);
  await page.keyboard.press("Alt+m");
  const literal = named.block.getByRole("textbox", { name: "Entrada linear" });
  await expect(literal).toHaveValue("v_1");
  await literal.press("Control+Enter");

  const written = await save(page);
  const raw = JSON.parse(written);
  expect(raw.blocks.find((b: Equation) => b.id === "first")?.syntax).toEqual(formulaSyntax("v[1]"));
  expect(raw.blocks.find((b: Equation) => b.id === "literal")?.syntax).toEqual(formulaSyntax("v_1"));
  await load(page, written, "vetores-reabertos.mathstruct");
  await expect(result(page, "v")).toHaveAttribute("aria-label", /\[2 mm; 4 mm; 6 mm\]$/);
  await expect(result(page, "first")).toHaveAttribute("aria-label", /2 mm$/);
  await expect(result(page, "literal")).toHaveAttribute("aria-label", /70$/);
});

test("altera a base no inspetor e reabre as duas cópias com bases independentes", async ({ page }) => {
  await page.goto("/");
  await load(page, fixture(), "vetores-antigo.mathstruct");
  const inspector = page.getByRole("button", { name: "Alternar inspetor" });
  const base = page.getByRole("combobox", { name: "Base dos índices" });
  if (!(await base.isVisible())) await inspector.click();
  await expect(base).toHaveValue("1");
  await expect(region(page, "zero")).toContainText(/0.*1 a 3/);
  await expect(result(page, "two")).toHaveAttribute("aria-label", /4 mm$/);
  const one = await save(page);

  await base.selectOption("0");
  await expect(result(page, "zero")).toHaveAttribute("aria-label", /2 mm$/);
  await expect(result(page, "two")).toHaveAttribute("aria-label", /6 mm$/);
  const { block } = await editVisual(page, "zero");
  const help = block.locator("details").filter({ hasText: "Vetores e índices" });
  await help.locator("summary").click();
  await expect(help).toContainText("O primeiro elemento nesta memória é v[0]");
  await block.locator("math-field").press("Escape");
  const zero = await save(page, true);
  expect(deserialize(one).indexBase).toBe(1);
  expect(deserialize(zero).indexBase).toBe(0);
  expect(deserialize(one).documentId).not.toBe(deserialize(zero).documentId);

  await load(page, one, "base-1.mathstruct");
  await expect(region(page, "zero")).toContainText(/0.*1 a 3/);
  await expect(result(page, "two")).toHaveAttribute("aria-label", /4 mm$/);
  await load(page, zero, "base-0.mathstruct");
  await expect(result(page, "zero")).toHaveAttribute("aria-label", /2 mm$/);
  await expect(result(page, "two")).toHaveAttribute("aria-label", /6 mm$/);
});
