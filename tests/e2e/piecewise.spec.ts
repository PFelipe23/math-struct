import { readFile } from "node:fs/promises";
import { expect, test, type Page } from "@playwright/test";
import type { MathfieldElement } from "mathlive";
import { blank, createBlock, type Equation, type Plot } from "../../src/core/model";
import { formulaSyntax } from "../../src/core/syntax";

const region = (page: Page, id: string) =>
  page.locator(`.editor-paper [data-region="${id}"]`);
const result = (page: Page, id: string) => region(page, id).getByRole("math");
async function open(page: Page, content: string) {
  await page.getByLabel("Abrir documento MathStruct").setInputFiles({
    name: "trechos.mathstruct", mimeType: "application/json", buffer: Buffer.from(content),
  });
  await expect(region(page, "law")).toBeVisible();
}
function fixture() {
  const doc = blank();
  doc.blocks = [
    ["law", "f(x) := casos{x <= 3; 2*x; 6}"],
    ["two", "f(2)"],
    ["three", "f(3)"],
    ["four", "f(4)"],
    ["guard", "g(x) := casos{x != 0 && 1/x > 0; 7; 9}"],
    ["zero", "g(0)"],
    ["positive", "g(1)"],
    ["dim", "casos{1 m < 2 s; 1; 0}"],
    ["template", "0"],
    ["lazy", "casos{1 == 1; 5; 1/0}"],
  ].map(([id, source], i): Equation => ({
    ...createBlock("equation", i < 4 ? 40 : 430, 35 + (i < 4 ? i : i - 4) * 85),
    kind: "equation", id, label: id, source, unit: "", precision: 6, substitution: false,
  }));
  const plot: Plot = {
    ...createBlock("plot", 40, 610), kind: "plot", id: "xy", label: "Lei bilinear",
    expression: "f(x)", variable: "x", start: "2", end: "4", xUnit: "", yUnit: "",
  };
  doc.blocks.push(plot);
  return JSON.stringify(doc);
}

test("mostra o ramo de cada avaliação e permite consultar os ramos no gráfico XY", async ({ page }) => {
  await page.goto("/");
  await open(page, fixture());
  for (const [id, value, branch] of [
    ["two", "4", "Trecho 1"],
    ["three", "6", "Trecho 1"],
    ["four", "6", "Senão"],
    ["zero", "9", "Senão"],
    ["positive", "7", "Trecho 1"],
    ["lazy", "5", "Trecho 1"],
  ]) {
    await expect(result(page, id)).toHaveAttribute("aria-label", new RegExp(" = " + value + "$"));
    await expect(region(page, id).locator(".case-selection")).toHaveText("Ramo usado · " + branch);
  }
  await expect(region(page, "dim")).toContainText(/Grandezas incompatíveis/);
  const chart = region(page, "xy").getByRole("img", { name: /Gráfico XY/ });
  await chart.press("Home");
  await expect(chart).toHaveAttribute("aria-description", /x = 2.*4.*Trecho 1/);
  await chart.press("End");
  await expect(chart).toHaveAttribute("aria-description", /x = 4.*6.*Senão/);
  await chart.hover({ position: { x: 220, y: 55 } });
  await expect(chart).toHaveAttribute("aria-description", /Trecho 1/);
});

test("preenche a chave no editor visual, alterna a notação e reabre memória e prévia", async ({ page }) => {
  await page.goto("/");
  await open(page, fixture());
  const block = region(page, "template");
  await block.press("Enter");
  const math = block.locator("math-field");
  await expect(math).toBeFocused();
  await math.press("Control+a");
  await math.press("3");
  const help = block.locator("details").filter({ hasText: "Condições e trechos" });
  await help.locator("summary").click();
  await help.getByRole("button", { name: "Inserir função por trechos", exact: true }).click();
  await expect(math).toBeFocused();
  await math.press("2");
  await math.press("Tab");
  await math.press("1");
  await help.getByRole("button", { name: "≤", exact: true }).click();
  await math.press("1");
  await math.press("Tab");
  await math.press("5");
  const latex = await math.evaluate((el) => (el as MathfieldElement).getValue());
  expect(latex).toContain("\\begin{cases}");
  await math.press("Alt+m");
  const linear = block.getByRole("textbox", { name: "Entrada linear" });
  await expect(linear).toHaveValue("3 * casos{1 <= 1; 2; 5}");
  await linear.press("Control+Enter");
  await expect(result(page, "template")).toHaveAttribute("aria-label", / = 6$/);

  const pending = page.waitForEvent("download");
  await page.getByRole("button", { name: "Salvar", exact: true }).click();
  const written = await readFile((await (await pending).path())!, "utf8");
  const file = JSON.parse(written);
  expect(file.blocks.find((b: Equation) => b.id === "template")?.syntax)
    .toEqual(formulaSyntax("3 * casos{1 <= 1; 2; 5}"));
  await open(page, written);
  await expect(result(page, "template")).toHaveAttribute("aria-label", / = 6$/);
  await page.getByRole("button", { name: "Exportar PDF", exact: true }).click();
  const dialog = page.getByRole("dialog", { name: "Prévia de impressão" });
  await expect(dialog.locator('[data-region="law"] .print-math mtable')).toHaveCount(1);
  await expect(dialog.locator('[data-region="law"]')).toContainText("senão");
});
