import { readFile } from "node:fs/promises";
import { expect, test, type Page } from "@playwright/test";
import type { MathfieldElement } from "mathlive";
import { blank, createBlock, type Equation } from "../../src/core/model";

function fixture(...equations: [string, string][]) {
  return JSON.stringify({
    ...blank(), blocks: equations.map(([id, source], i): Equation => ({
      ...createBlock("equation", 40, 30 + i * 145),
      kind: "equation", id, source, label: id, w: 575, unit: "", precision: 9, substitution: false,
    })),
  });
}
const region = (page: Page, id: string) => page.locator('.editor-paper [data-region="' + id + '"]');
const result = (page: Page, id: string) => region(page, id).getByRole("math");
async function load(page: Page, contents: string) {
  await page.getByLabel("Abrir documento MathStruct").setInputFiles({
    name: "sistema.mathstruct", mimeType: "application/json", buffer: Buffer.from(contents),
  });
  await expect(region(page, "coefficients")).toBeVisible();
}
async function inspect(page: Page, id: string) {
  await result(page, id).click();
  if (!(await page.getByRole("heading", { name: "Inspetor" }).isVisible()))
    await page.getByRole("button", { name: "Alternar inspetor" }).click();
}

test("insere o sistema visualmente, confere unidades, salva e leva o resíduo à impressão", async ({ page }) => {
  await page.goto("/");
  await load(page, fixture(
    ["coefficients", "k := [[2 kN/m; -1 kN/m; 0 kN/m]; [-1 kN/m; 2 kN/m; -1 kN/m]; [0 kN/m; -1 kN/m; 2 kN/m]]"],
    ["rhs", "f := [0 kN; 0 kN; 4 kN]"],
    ["solution", "u := 0"], ["component", "u[3; 1]"],
  ));
  const solving = region(page, "solution");
  await solving.press("Enter");
  const math = solving.locator("math-field");
  await expect(math).toBeFocused();
  await math.evaluate((el) => {
    const field = el as MathfieldElement;
    field.value = "u\\coloneq ";
    field.position = field.lastOffset;
  });
  await solving.getByText("Sistemas lineares", { exact: true }).click();
  await solving.getByRole("button", { name: "Inserir sistema linear" }).click();
  await expect(math).toBeFocused();
  await math.press("k");
  await math.press("Tab");
  await math.press("f");
  await solving.getByRole("button", { name: "Entrada linear", exact: true }).click();
  await expect(solving.getByRole("textbox", { name: "Entrada linear" })).toHaveValue("u := resolverLinear(k; f)");
  await solving.getByRole("button", { name: "Aplicar", exact: true }).click();
  await expect(result(page, "solution")).toHaveAttribute("aria-label", / = \[\[1 m\]; \[2 m\]; \[3 m\]\]$/);
  await expect(result(page, "component")).toHaveAttribute("aria-label", / = 3 m$/);
  await inspect(page, "solution");
  const report = page.getByRole("region", { name: "Sistema linear 3 × 3" });
  await expect(report).toContainText("Fatoração LU com pivoteamento parcial");
  await expect(report).toContainText("rcond∞");
  await expect(report).toContainText("kN");
  await expect(report).toContainText("Resíduo relativo escalonado");

  const download = page.waitForEvent("download");
  await page.getByRole("button", { name: "Salvar", exact: true }).click();
  const saved = await readFile((await (await download).path())!, "utf8");
  expect(JSON.parse(saved).blocks[2].syntax.expression.call).toBe("resolverLinear");
  await load(page, saved);
  await expect(result(page, "component")).toHaveAttribute("aria-label", / = 3 m$/);
  await page.getByRole("button", { name: "Exportar PDF", exact: true }).click();
  const printed = page.getByRole("dialog", { name: "Prévia de impressão" }).locator(".linear-summary");
  await expect(printed).toContainText("Fatoração LU com pivoteamento parcial");
  await expect(printed).toContainText("Norma do resíduo");
  await expect(printed).toContainText("kN");
});

test("mantém a solução sensível com alerta, mas retira valores dependentes se K ficar singular", async ({ page }) => {
  await page.goto("/");
  await load(page, fixture(
    ["coefficients", "K := [[1; 0]; [0; 1]]"], ["rhs", "F := [2; 2.000000000001]"],
    ["solution", "u := resolverLinear(K; F)"], ["component", "u[1; 1]"],
  ));
  const solving = region(page, "solution");
  await inspect(page, "solution");
  const report = page.getByRole("region", { name: "Sistema linear 2 × 2" });
  await expect(report).toContainText("Sem alerta de condicionamento");
  await expect(report).toContainText("Resíduo relativo escalonado");
  await expect(result(page, "component")).toHaveAttribute("aria-label", / = 2$/);
  await inspect(page, "coefficients");
  const source = page.getByRole("textbox", { name: "Expressão", exact: true });
  await source.fill("K := [[1; 1]; [1; 1.000000000001]]");
  await expect(solving.locator(".linear-summary")).toContainText("Sensível a perturbações");
  await inspect(page, "solution");
  await expect(report).toContainText(/rcond∞.*E-13/);
  await expect(result(page, "component")).toHaveAttribute("aria-label", / = 1$/);
  await inspect(page, "coefficients");
  await source.fill("K := [[1; 1]; [1; 1]]");
  await expect(solving).toContainText("Matriz singular");
  await expect(solving.locator(".linear-summary")).toHaveCount(0);
  await expect(region(page, "component")).toContainText("A definição de u contém erro");
  await expect(result(page, "component")).toHaveAttribute("aria-label", "u[1; 1]");
});
