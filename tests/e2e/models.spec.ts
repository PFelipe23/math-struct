import { execFileSync } from "node:child_process";
import { readFile } from "node:fs/promises";
import { expect, test, type Page } from "@playwright/test";
import { deserialize } from "../../src/core/file";
import { draft } from "./draft";

const button = (page: Page, name: string) => page.getByRole("button", { name, exact: true });
const region = (page: Page, id: string) => page.locator(`.editor-paper [data-region="${id}"]`);
const galleryName = "Novo a partir de modelo";
const sheetName = "Ficha do modelo";

async function gallery(page: Page) {
  await button(page, "Arquivo").click();
  await button(page, galleryName + "…").click();
  return page.getByRole("dialog", { name: galleryName, exact: true });
}

async function ficha(page: Page) {
  await button(page, "Arquivo").click();
  await button(page, sheetName + "…").click();
  return page.getByRole("dialog", { name: sheetName, exact: true });
}

async function save(page: Page) {
  const download = page.waitForEvent("download");
  await button(page, "Salvar").click();
  return readFile((await (await download).path())!);
}

test("copia o modelo offline, revisa o vão e guarda a ficha com a memória e o PDF", async ({ page, context }) => {
  const requests: string[] = [];
  page.on("request", (request) => {
    if (/^https?:/.test(request.url()) && !request.url().startsWith("http://127.0.0.1:1420")) requests.push(request.url());
  });
  await page.goto("/");
  await expect(region(page, "beam-summary")).toContainText("54 kN·m");
  await context.setOffline(true);

  const first = await gallery(page);
  const card = first.getByRole("article", { name: "Viga biapoiada", exact: true });
  await card.getByText("Consultar ficha e roteiro", { exact: true }).click();
  await expect(card).toContainText("L := 8 m");
  await expect(card).toContainText("momento fletor");
  await card.getByRole("button", { name: "Usar modelo Viga biapoiada", exact: true }).click();
  await expect(region(page, "model-verification")).toContainText("Atende");
  const a = await draft(page);
  await region(page, "span").click();
  await page.getByLabel("Expressão", { exact: true }).fill("L := 8 m");
  await expect(region(page, "beam-summary")).toContainText("96 kN·m");
  await expect(region(page, "beam-plot").getByRole("img")).toHaveAttribute("aria-label", /a 8 m.*96 kN·m/);

  const sheet = await ficha(page);
  await expect(sheet).toContainText("Apoios simples no plano");
  await sheet.getByLabel("Código da revisão").fill("2.0");
  await sheet.getByLabel("Data da revisão").fill("2026-11-30");
  await sheet.getByLabel("Autor da revisão").fill("Equipe de revisão");
  await sheet.getByLabel("Resumo da revisão").fill("Vão ampliado para 8 m.");
  await sheet.getByRole("button", { name: "Adicionar revisão", exact: true }).click();
  await expect(sheet.getByRole("list", { name: "Histórico de revisão" })).toContainText("Vão ampliado para 8 m.");
  await sheet.getByRole("button", { name: "Fechar", exact: true }).click();
  const bytes = await save(page);
  const saved = deserialize(bytes.toString("utf8"));
  expect(saved.documentId).toBe(a.documentId);
  expect(saved.modelInfo).toMatchObject({
    origin: { id: "viga-biapoiada", revision: "1.0", author: "OpenStruct" },
    history: [{ code: "1.0" }, { code: "2.0", author: "Equipe de revisão" }],
  });

  const second = await gallery(page);
  await second.getByRole("button", { name: "Usar modelo Viga biapoiada", exact: true }).click();
  await expect(region(page, "beam-summary")).toContainText("54 kN·m");
  const b = await draft(page);
  const original = deserialize(await readFile("examples/modelos/viga-biapoiada.mathstruct", "utf8"));
  expect(new Set([a.documentId, b.documentId, original.documentId]).size).toBe(3);
  expect(b.modelInfo).toEqual(original.modelInfo);

  await page.getByLabel("Abrir documento MathStruct").setInputFiles({
    name: "viga-revisada.mathstruct", mimeType: "application/json", buffer: bytes,
  });
  await expect(region(page, "beam-summary")).toContainText("96 kN·m");
  await region(page, "beam-summary").getByRole("button", { name: "Ir à equação de origem", exact: true }).click();
  await expect(region(page, "moment")).toHaveClass(/selected/);
  const reopened = await ficha(page);
  await expect(reopened).toContainText("Equipe de revisão");
  await expect(reopened).toContainText("Guia de modelos do MathStruct");
  await reopened.getByRole("button", { name: "Fechar", exact: true }).click();

  await button(page, "Exportar PDF").click();
  const preview = page.getByRole("dialog", { name: "Prévia de impressão" });
  const appendixButton = preview.getByRole("button", { name: /\d+ · Ficha do modelo/ });
  await appendixButton.click();
  await expect(preview.locator(".model-appendix")).toContainText("Vão ampliado para 8 m.");
  await page.emulateMedia({ media: "print" });
  await expect(page.locator(".print-pages .model-appendix")).toBeVisible();
  const pdf = await page.pdf({ preferCSSPageSize: true, printBackground: false });
  const content = execFileSync("pdftotext", ["-layout", "-", "-"], { input: pdf, encoding: "utf8" }).replace(/\s+/g, " ");
  for (const text of ["Ficha do modelo", "Autoria da memória: Equipe de revisão", "Revisão atual: 2.0",
    "Apoios simples no plano", "Guia de modelos do MathStruct", "Histórico de revisão", "Vão ampliado para 8 m."])
    expect(content).toContain(text);
  expect(requests).toEqual([]);
});

test("usa o modelo em branco com vista, margens, impressão da ficha e estilo matemático", async ({ page }) => {
  await page.goto("/");
  const models = await gallery(page);
  await models.getByRole("button", { name: "Usar modelo Memória técnica A4", exact: true }).click();
  await expect(button(page, "Páginas")).toHaveAttribute("aria-pressed", "true");
  await expect(page.locator(".editor-paper [data-region]")).toHaveCount(0);
  const doc = await draft(page);
  expect(doc.print.margins?.top).toBe(68);
  expect(doc.modelInfo?.view.grid).toBe(true);
  await button(page, "Exportar PDF").click();
  const preview = page.getByRole("dialog", { name: "Prévia de impressão" });
  await expect(preview.locator(".model-appendix")).toContainText("Memória técnica A4");
  await expect(preview.getByRole("button", { name: "Imprimir ou salvar PDF", exact: true })).toBeEnabled();
  const contents = preview.getByRole("combobox", { name: "Conteúdo", exact: true });
  await contents.selectOption("area");
  await expect(preview.locator(".model-appendix")).toHaveCount(0);
  await expect(preview.getByRole("button", { name: "Imprimir ou salvar PDF", exact: true })).toBeDisabled();
  await preview.getByRole("button", { name: "Fechar prévia", exact: true }).click();

  await button(page, "Inserir equação").click();
  await button(page, "Entrada linear").click();
  await page.getByRole("textbox", { name: "Entrada linear" }).fill("2 + 3");
  await button(page, "Aplicar").click();
  const next = await draft(page);
  expect(next.blocks).toMatchObject([{ kind: "equation", appearance: { font: "serif", size: 20, color: "#24344c" } }]);
});
