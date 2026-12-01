import { readFile } from "node:fs/promises";
import { expect, test, type Page } from "@playwright/test";
import { blank, createBlock, type Equation, type Worksheet } from "../../src/core/model";

const region = (page: Page, id: string) => page.locator(`.editor-paper [data-region="${id}"]`);
const help = (page: Page) => page.getByRole("dialog", { name: "Central de ajuda", exact: true });
const button = (page: Page, name: string) => page.getByRole("button", { name, exact: true });

async function load(page: Page, doc: Worksheet) {
  await page.goto("/");
  await page.getByLabel("Abrir documento MathStruct").setInputFiles({
    name: "ensaio.mathstruct", mimeType: "application/json", buffer: Buffer.from(JSON.stringify(doc)),
  });
  await expect(page).toHaveTitle(doc.title + " · MathStruct");
}

async function showHelp(page: Page) {
  await button(page, "Arquivo").click();
  await button(page, "Central de ajuda…").click();
  await expect(help(page)).toBeVisible();
}

async function snapshot(page: Page) {
  const [download] = await Promise.all([page.waitForEvent("download"), button(page, "Salvar").click()]);
  return JSON.parse(await readFile((await download.path())!, "utf-8")) as Worksheet;
}

const eq = (id: string, source: string, y: number): Equation => ({
  ...createBlock("equation", 50, y), kind: "equation", id, source, precision: 6, unit: "", substitution: false,
});

test("sem rede, abre o diagnóstico de unidade e insere só o exercício com destinos locais", async ({ page, context }) => {
  const original = { ...blank(), title: "Diagnóstico sem rede", blocks: [
    eq("incorreta", "1*@m + 2*@kN =", 30), eq("original", "ex_base := 20*@m", 125),
    eq("avaliacao", "ex_base =", 225),
  ] };
  await load(page, original);
  const invalid = region(page, "incorreta");
  await expect(invalid).toContainText("Grandezas incompatíveis");
  await context.setOffline(true);

  const shortcut = invalid.getByRole("button", { name: "Ajuda sobre este erro", exact: true });
  await shortcut.press("Enter");
  const dialog = help(page);
  await expect(dialog.getByRole("heading", { name: "Grandezas incompatíveis", exact: true })).toBeFocused();
  await expect(dialog.getByText(/Uma soma, subtração ou comparação/)).toBeVisible();
  await expect(dialog.getByText(/Conteúdo v/)).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(dialog).toHaveCount(0);
  await expect(shortcut).toBeFocused();

  await page.keyboard.press("F1");
  await expect(dialog.getByRole("heading", { name: "Grandezas incompatíveis", exact: true })).toBeVisible();
  await dialog.getByRole("button", { name: "Inserir exemplo na folha", exact: true }).click();
  await expect(dialog).toHaveCount(0);
  const summary = page.locator(".editor-paper .b-summary");
  const originLink = page.locator(".editor-paper").getByRole("button", { name: "Ir ao resultado", exact: true });
  await expect(summary).toContainText("1,55 m");
  await expect(region(page, "avaliacao").getByRole("math")).toHaveAttribute("aria-label", /20 m$/);
  const saved = await snapshot(page);
  expect(saved.documentId).toBe(original.documentId);
  expect(saved.blocks).toHaveLength(original.blocks.length + 7);
  expect(saved.blocks.some((block) => block.label === "Força por unidade de área")).toBe(false);
  const target = saved.blocks.find((block) => block.label === "Soma em metros")!;
  const resultLink = saved.blocks.find((block) => block.kind === "summary");
  expect(target.id).not.toBe("comp-soma");
  expect(resultLink?.target).toBe(target.id);
  await originLink.press("Enter");
  await expect(region(page, target.id)).toBeFocused();
  await expect(region(page, target.id).getByRole("math")).toHaveAttribute("aria-label", /1,55 m$/);
  await page.keyboard.press("Alt+ArrowLeft");
  await expect(originLink).toBeFocused();
  await expect(page).toHaveTitle("Diagnóstico sem rede · MathStruct");
});

test("retoma a última seção e mantém favoritos e anotações sem alterar o caderno distribuído", async ({ page, context }) => {
  await load(page, { ...blank(), title: "Sessão de estudo" });
  await context.setOffline(true);
  await showHelp(page);
  const dialog = help(page);
  await dialog.getByRole("button", { name: /Grandezas e unidades/ }).click();
  await dialog.getByRole("button", { name: "Somar comprimentos", exact: true }).click();
  await expect(dialog.getByText("1,55 m.", { exact: true })).toBeVisible();
  await dialog.getByRole("button", { name: "Próximo capítulo", exact: true }).click();
  await expect(dialog.getByRole("heading", { name: "Converter uma tensão", exact: true })).toBeFocused();
  await dialog.getByRole("button", { name: "Capítulo anterior", exact: true }).click();
  await dialog.getByRole("button", { name: "Adicionar aos favoritos", exact: true }).click();
  const note = dialog.getByRole("textbox", { name: "Anotação pessoal", exact: true });
  await note.fill("Hipótese: o trecho adicional é medido na mesma direção.");
  await page.keyboard.press("Escape");
  await expect(dialog).toHaveCount(0);
  await showHelp(page);
  await expect(dialog.getByRole("heading", { name: "Somar comprimentos", exact: true })).toBeVisible();
  await expect(note).toHaveValue("Hipótese: o trecho adicional é medido na mesma direção.");
  await dialog.getByRole("button", { name: "Favoritos", exact: true }).click();
  await dialog.getByRole("button", { name: "Somar comprimentos", exact: true }).click();
  await expect(dialog.getByRole("button", { name: "Remover dos favoritos", exact: true })).toHaveAttribute("aria-pressed", "true");
  await page.keyboard.press("Escape");

  // Reload the web shell from the local server, then check persistence offline again.
  await context.setOffline(false);
  await page.reload();
  await expect(page.locator(".draft-status")).toHaveText("Rascunho salvo neste dispositivo");
  const recovery = page.getByRole("button", { name: "Fechar recuperação de rascunhos", exact: true });
  if (await recovery.isVisible()) await recovery.click();
  await context.setOffline(true);
  await showHelp(page);
  await expect(note).toHaveValue("Hipótese: o trecho adicional é medido na mesma direção.");
  await expect(dialog.getByRole("button", { name: "Remover dos favoritos", exact: true })).toBeVisible();
  await dialog.getByRole("button", { name: "Índice do caderno", exact: true }).click();
  await dialog.getByRole("button", { name: "Abrir caderno como cópia", exact: true }).click();
  const confirmation = page.getByRole("dialog", { name: "Trocar documento", exact: true });
  if (await confirmation.isVisible()) await confirmation.getByRole("button", { name: "Trocar documento", exact: true }).click();
  await expect(page).toHaveTitle("Caderno · Grandezas e unidades · MathStruct");
  const chapters = region(page, "grandezas-capitulos");
  await chapters.getByRole("button", { name: "Somar comprimentos", exact: true }).press("Enter");
  await expect(region(page, "comp-titulo")).toBeFocused();
  await region(page, "comp-l2").press("Enter");
  await expect(region(page, "comp-l2").locator("math-field")).toBeFocused();
  await page.keyboard.press("Alt+m");
  const input = page.getByRole("textbox", { name: "Entrada linear", exact: true });
  await input.fill("ex_incremento := 80*@cm");
  await input.press("Control+Enter");
  await expect(region(page, "comp-soma").getByRole("math")).toHaveAttribute("aria-label", /2 m$/);
  const copy = await snapshot(page);
  expect(copy.documentId).not.toBe("caderno-grandezas");
  expect(JSON.stringify(copy)).not.toContain("mesma direção");
  await showHelp(page);
  await dialog.getByRole("button", { name: "Abrir caderno como cópia", exact: true }).click();
  await expect(page).toHaveTitle("Caderno · Grandezas e unidades · MathStruct");
  const another = await snapshot(page);
  expect(another.documentId).not.toBe(copy.documentId);
  expect(another.blocks.find((block) => block.id === "comp-l2")).toMatchObject({ source: "ex_incremento := 35*@cm" });
});

test("busca operadores, funções e diagnósticos e lê as notas empacotadas", async ({ page, context }) => {
  await load(page, { ...blank(), title: "Referências offline" });
  await context.setOffline(true);
  await showHelp(page);
  const dialog = help(page);
  const search = dialog.getByRole("searchbox", { name: "Buscar na ajuda", exact: true });
  await search.fill("≥");
  await expect(dialog.getByRole("table").getByRole("button", { name: "Comparações e lógica", exact: true })).toBeVisible();
  await search.fill("interpolar");
  await dialog.getByRole("combobox", { name: "Filtrar categoria", exact: true }).selectOption("Função");
  await expect(dialog.getByRole("table").getByRole("row")).toHaveCount(2);
  await dialog.getByRole("button", { name: /interpolar ·/ }).click();
  await expect(dialog.getByText(/Use dois vetores ou colunas/)).toBeVisible();
  await expect(dialog.getByRole("button", { name: "Abrir exemplo como cópia", exact: true })).toBeVisible();
  await dialog.getByRole("button", { name: "Referências", exact: true }).click();
  await search.fill("unidade de saida incompativel");
  await expect(dialog.getByRole("table").getByRole("button", { name: "Unidade de saída incompatível", exact: true })).toBeVisible();
  await dialog.getByRole("button", { name: "Notas da versão", exact: true }).click();
  await expect(dialog.getByRole("heading", { name: "MathStruct 0.2.0", exact: true })).toBeVisible();
  await expect(dialog.getByRole("link", { name: "Dúvidas e relatos no GitHub", exact: true })).toHaveAttribute("href", /\/math-struct\/issues$/);
});
