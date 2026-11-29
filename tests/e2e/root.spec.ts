import { readFile } from "node:fs/promises";
import { expect, test, type Page } from "@playwright/test";
import { deserialize } from "../../src/core/file";
import { blank, createBlock, type Equation } from "../../src/core/model";
import { formulaSyntax } from "../../src/core/syntax";

function fixture(...formulas: [string, string][]) {
  const doc = blank();
  doc.blocks = formulas.map(([id, source], i): Equation => ({
    ...createBlock("equation", 40, 40 + i * 120),
    kind: "equation", id, source, label: id, w: 550,
    precision: 10, unit: "", substitution: false,
  }));
  return JSON.stringify(doc);
}

const region = (page: Page, id: string) => page.locator('.editor-paper [data-region="' + id + '"]');
const result = (page: Page, id: string) => region(page, id).getByRole("math");

async function load(page: Page, contents: string) {
  await page.getByLabel("Abrir documento MathStruct").setInputFiles({
    name: "bissecao.mathstruct", mimeType: "application/json", buffer: Buffer.from(contents),
  });
  await expect(region(page, "law")).toBeVisible();
}

async function inspect(page: Page, id: string) {
  await region(page, id).getByRole("math").click();
  if (!(await page.getByRole("heading", { name: "Inspetor" }).isVisible()))
    await page.getByRole("button", { name: "Alternar inspetor" }).click();
}

test("insere uma raiz pelo editor visual, confere a auditoria e reabre a memória", async ({ page }) => {
  await page.goto("/");
  await load(page, fixture(["law", "f(x) := x^2 - 2"], ["root", "0"]));
  const draft = region(page, "root");
  await draft.press("Enter");
  const math = draft.locator("math-field");
  await expect(math).toBeFocused();
  await page.keyboard.press("Control+a");
  await draft.getByText("Raiz em intervalo", { exact: true }).click();
  await draft.getByRole("button", { name: "Inserir busca de raiz" }).click();
  await expect(math).toBeFocused();
  for (const [i, value] of ["f", "1", "2", "0.0000000001", "100"].entries()) {
    if (i > 0) await page.keyboard.press("Tab");
    await page.keyboard.type(value);
  }
  await page.keyboard.press("Alt+m");
  const linear = draft.getByRole("textbox", { name: "Entrada linear" });
  const source = "raiz(f; 1; 2; 1e-10; 100)";
  expect(formulaSyntax(await linear.inputValue())).toEqual(formulaSyntax(source));
  await linear.press("Control+Enter");
  await expect(result(page, "root")).toHaveAttribute("aria-label", /1,41421356\d*$/);
  await expect(draft.locator(".root-summary")).toContainText("Convergiu pela tolerância em x");

  await inspect(page, "root");
  const report = page.getByRole("region", { name: "Bisseção de f" });
  await expect(report).toContainText("Estimativa");
  await expect(report).toContainText("Erro estimado em x");
  await expect(report).toContainText("Resíduo f(x)");
  await expect(report).toContainText("Tolerância em x");
  await expect(report).toContainText("1E-10");

  const download = page.waitForEvent("download");
  await page.getByRole("button", { name: "Salvar", exact: true }).click();
  const written = await readFile((await (await download).path())!, "utf8");
  expect(formulaSyntax((deserialize(written).blocks[1] as Equation).source)).toEqual(formulaSyntax(source));
  await load(page, written);
  await expect(result(page, "root")).toHaveAttribute("aria-label", /1,41421356\d*$/);

  await page.getByRole("button", { name: "Exportar PDF", exact: true }).click();
  const printReport = page.getByRole("dialog", { name: "Prévia de impressão" }).locator(".root-summary");
  await expect(printReport).toContainText("Erro estimado em x");
  await expect(printReport).toContainText("Resíduo f(x)");
});

test("explica a falta de sinal e impede que uma estimativa não confirmada alimente a folha", async ({ page }) => {
  await page.goto("/");
  await load(page, fixture(
    ["law", "f(x) := (x - 2)^2"],
    ["tangent", "raiz(f; 1; 3; 1e-10; 100)"],
    ["quadratic", "g(x) := x^2 - 2"],
    ["estimate", "r := raiz(g; 1; 2; 1e-10; 1)"],
    ["used", "r + 1"],
  ));
  const tangent = region(page, "tangent");
  await expect(tangent).toContainText(/Sem mudança de sinal.*f\(1\) = 1.*f\(3\) = 1/);
  await expect(tangent).toContainText("raiz tangente");
  await expect(region(page, "estimate")).toContainText("A estimativa não foi usada como resultado");
  await expect(region(page, "used")).toContainText("A definição de r contém erro");

  await inspect(page, "estimate");
  const report = page.getByRole("region", { name: "Bisseção de g" });
  await expect(report).toContainText("Limite de iterações atingido");
  await expect(report).toContainText("Estimativa não confirmada");
  await expect(report).toContainText("0,25");
  await page.getByRole("textbox", { name: "Expressão", exact: true }).fill("r := raiz(g; 1; 2; 1e-10; 100)");
  await expect(report).toContainText("Convergiu pela tolerância em x");
  await expect(result(page, "used")).toHaveAttribute("aria-label", /2,41421356\d*$/);
});
