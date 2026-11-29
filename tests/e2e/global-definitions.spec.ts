import { readFile } from "node:fs/promises";
import { expect, test, type Page } from "@playwright/test";
import type { MathfieldElement } from "mathlive";
import { serialize } from "../../src/core/file";
import { blank, type Equation } from "../../src/core/model";

function equation(id: string, y: number, source: string): Equation {
  return {
    kind: "equation", id, label: id, x: 0, y, w: 270, source,
    precision: 4, unit: "", substitution: false,
  };
}

function region(page: Page, id: string) {
  return page.locator(`.editor-paper [data-region="${id}"]`);
}

async function load(page: Page, contents: string) {
  await page.getByLabel("Abrir documento MathStruct").setInputFiles({
    name: "globais.mathstruct",
    mimeType: "application/json",
    buffer: Buffer.from(contents),
  });
}

async function select(page: Page, id: string) {
  await page.locator(".outline-list")
    .getByRole("button", { name: id, exact: true }).click();
  return region(page, id);
}

test("cria uma global na notação visual e identifica os escopos e as sugestões", async ({ page }) => {
  await page.goto("/");
  await load(page, serialize({ ...blank(), blocks: [
    equation("Topo", 20, "g"), equation("Editar", 100, "d"),
    equation("Local", 250, "g := 10"), equation("Abaixo", 340, "g"),
    equation("Global", 500, "g"),
  ] }));
  const global = await select(page, "Global");
  await global.press("Enter");
  const visual = global.locator("math-field");
  await expect(visual).toBeFocused();
  await visual.evaluate((el) => (el as MathfieldElement).executeCommand("moveToMathfieldEnd"));
  await global.getByText("Escopo global", { exact: true }).click();
  await global.getByRole("button", { name: "Definir global (≡)", exact: true }).click();
  await visual.press("4");
  await global.getByRole("button", { name: "Entrada linear", exact: true }).click();
  const linear = global.getByRole("textbox", { name: "Entrada linear" });
  await expect(linear).toHaveValue("g ::= 4");
  await linear.press("Enter");
  await expect(page.locator(".inspector").getByText("Definição global", { exact: true })).toBeVisible();
  await expect(global.getByRole("math").locator(".numeric-result")).toHaveCount(0);
  await expect(region(page, "Topo").getByRole("math")).toHaveAttribute("aria-label", / = 4$/);
  await expect(region(page, "Abaixo").getByRole("math")).toHaveAttribute("aria-label", / = 10$/);

  await select(page, "Topo");
  await expect(page.locator(".inspector").getByText(/g — Variável global/)).toBeVisible();
  await page.getByRole("button", { name: "Ver origem de g", exact: true }).click();
  await expect(global).toHaveClass(/selected/);

  const editor = await select(page, "Editar");
  await editor.press("Enter");
  await editor.getByRole("button", { name: "Entrada linear", exact: true }).click();
  const input = editor.getByRole("textbox", { name: "Entrada linear" });
  await editor.getByText("Escopo global", { exact: true }).click();
  const suggestions = editor.getByRole("group", { name: "Globais disponíveis" });
  const suggestion = suggestions.getByRole("button", { name: "g", exact: true });
  await input.fill("d + ");
  await suggestion.click();
  await expect(input).toHaveValue("d + g");
  await input.fill("d");
  await input.press("End");
  await editor.getByRole("button", { name: "Definir global (::=)", exact: true }).click();
  await expect(input).toHaveValue("d ::= ");
  await expect(editor.getByText("Nenhuma global disponível nesta posição.")).toBeVisible();
  await input.press("Escape");

  await page.emulateMedia({ media: "print" });
  await expect(page.locator('.print-pages [data-region="Global"] math')
    .first().getByText("≡", { exact: true })).toBeAttached();
});

test("rastreia a referência antecipada e a circular, desfaz e reabre o arquivo", async ({ page }) => {
  await page.goto("/");
  await load(page, serialize({ ...blank(), blocks: [
    equation("Chamada", 20, "f(3)"),
    equation("Origem", 130, "a ::= 2"),
    equation("Função", 240, "f(x) ::= a * x"),
  ] }));
  const call = region(page, "Chamada").getByRole("math");
  await expect(call).toHaveAttribute("aria-label", / = 6$/);
  const origin = await select(page, "Origem");
  await page.getByText("Posição e tamanho", { exact: true }).click();
  await page.getByLabel("Y (px)", { exact: true }).fill("370");
  const fn = await select(page, "Função");
  const inspector = page.locator(".inspector");
  await expect(fn).toContainText("Referência antecipada à definição global de a");
  await inspector.getByRole("button", { name: "Ver definição posterior de a" }).click();
  await expect(origin).toHaveClass(/selected/);

  await origin.press("Enter");
  await origin.getByRole("button", { name: "Entrada linear", exact: true }).click();
  const input = origin.getByRole("textbox", { name: "Entrada linear" });
  await input.fill("a ::= f(2)");
  await input.press("Enter");
  const trace = inspector.getByRole("region", { name: "Rastreamento do cálculo" });
  await expect(trace).toContainText("Dependência circular entre globais");
  await trace.getByRole("button", { name: /Causa inicial.*Função/ }).click();
  await expect(fn).toHaveClass(/selected/);
  await trace.getByRole("button", { name: "Voltar ao resultado investigado" }).click();
  await expect(origin).toHaveClass(/selected/);

  const undo = page.getByRole("button", { name: "Desfazer", exact: true });
  await undo.click();
  await expect(fn).toContainText("Referência antecipada");
  await undo.click();
  await expect(call).toHaveAttribute("aria-label", / = 6$/);

  const download = page.waitForEvent("download");
  await page.getByRole("button", { name: "Salvar", exact: true }).click();
  const file = await readFile((await (await download).path())!, "utf8");
  const data = JSON.parse(file);
  expect(data.blocks.find(({ id }: Equation) => id === "Função").syntax.scope).toBe("global");
  await load(page, file);
  await expect(call).toHaveAttribute("aria-label", / = 6$/);
});
