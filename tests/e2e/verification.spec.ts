import { execFileSync } from "node:child_process";
import { readFile } from "node:fs/promises";
import { expect, test, type Locator, type Page } from "@playwright/test";
import { deserialize } from "../../src/core/file";
import { blank, createBlock, type Equation, type Verification, type Worksheet } from "../../src/core/model";
import { expressionOperand } from "../../src/core/verification";

const button = (page: Page, name: string) => page.getByRole("button", { name, exact: true });
const region = (page: Page, id: string) => page.locator(`.editor-paper [data-region="${id}"]`);

function equation(id: string, source: string, label: string, y: number): Equation {
  return { ...createBlock("equation", 35, y), kind: "equation", id, source, label, substitution: false, precision: 4, unit: "" };
}

function check(id: string, left: string, right: string, y: number): Verification {
  return {
    ...createBlock("verification", 35, y), kind: "verification", id, label: id,
    left: expressionOperand(left), operator: "<=", right: expressionOperand(right),
  };
}

async function open(page: Page, doc: Worksheet | Buffer) {
  await page.getByLabel("Abrir documento MathStruct").setInputFiles({
    name: "verificacoes.mathstruct",
    mimeType: "application/json",
    buffer: Buffer.isBuffer(doc) ? doc : Buffer.from(JSON.stringify(doc)),
  });
}

async function conclusion(card: Locator, expected: string, ratio?: string) {
  await expect(card.locator(".verification-conclusion strong")).toHaveText(expected);
  if (ratio !== undefined) await expect(card).toContainText("Relação S/R " + ratio);
  else await expect(card.getByText(/^Relação S\/R \d/)).toHaveCount(0);
}

test("insere e recalcula uma verificação com suas origens e reabre o arquivo", async ({ page }) => {
  const source = equation("solicitacao", "Sd := 80 kN", "Esforço solicitante", 25);
  const resistance = equation("resistencia", "100 kN", "Resistência disponível", 110);
  await page.goto("/");
  await open(page, { ...blank(), blocks: [source, resistance] });
  await expect(region(page, resistance.id)).toBeVisible();
  await button(page, "Inserir verificação").click();
  const card = page.locator(".editor-paper .b-verification");
  const inspector = page.locator(".inspector");
  // Ensure the explicit reference is earlier in the spatial order.
  await inspector.getByText("Posição e tamanho", { exact: true }).click();
  const y = inspector.getByLabel("Y (px)", { exact: true });
  await y.fill("230");
  await y.press("Tab");
  await inspector.getByLabel("Descrição", { exact: true }).fill("Verificação de força");
  await inspector.getByLabel("Expressão de S", { exact: true }).fill("Sd");
  await inspector.getByRole("combobox", { name: "Fonte de R", exact: true }).selectOption("result");
  await inspector.getByRole("combobox", { name: "Equação de origem de R", exact: true }).selectOption(resistance.id);
  await conclusion(card, "Atende", "0,80");
  await expect(card).toContainText("Critério S ≤ R");
  await expect(card).toContainText("80 kN");
  await expect(card).toContainText("100 kN");
  await card.getByRole("button", { name: "Ir à origem de S: Esforço solicitante" }).click();
  await expect(region(page, source.id)).toHaveClass(/selected/);
  await inspector.getByLabel("Expressão", { exact: true }).fill("Sd := 110000 N");
  await conclusion(card, "Não atende", "1,10");
  await expect(card).toContainText("110 kN");
  await inspector.getByLabel("Expressão", { exact: true }).fill("Sd := 100 kN");
  await conclusion(card, "Atende", "1,00");
  await card.locator(".verification-title").click();
  await inspector.getByRole("combobox", { name: "Critério", exact: true }).selectOption("<");
  await conclusion(card, "Não atende", "1,00");
  await inspector.getByRole("combobox", { name: "Critério", exact: true }).selectOption("<=");
  await card.getByRole("button", { name: "Ir à origem de R: Resistência disponível" }).click();
  await expect(region(page, resistance.id)).toHaveClass(/selected/);
  await inspector.getByLabel("Expressão", { exact: true }).fill("100 MPa");
  await conclusion(card, "Não foi possível avaliar");
  await expect(card).toContainText("Unidades incompatíveis");
  await inspector.getByLabel("Expressão", { exact: true }).fill("0 kN");
  await conclusion(card, "Não foi possível avaliar");
  await expect(card).toContainText("Relação S/R indefinida. O valor de R é zero.");
  await expect(card).not.toContainText("Unidades incompatíveis");
  await inspector.getByLabel("Expressão", { exact: true }).fill("125 kN");
  await conclusion(card, "Atende", "0,80");

  const download = page.waitForEvent("download");
  await button(page, "Salvar").click();
  const bytes = await readFile((await (await download).path())!);
  expect(deserialize(bytes.toString("utf8")).blocks.find((b) => b.kind === "verification"))
    .toMatchObject({
      kind: "verification", label: "Verificação de força", operator: "<=",
      left: { mode: "expression", expression: "Sd" }, right: { mode: "result", target: resistance.id },
    });
  await open(page, bytes);
  await conclusion(card, "Atende", "0,80");
  await card.getByRole("button", { name: "Ir à origem de R: Resistência disponível" }).click();
  await expect(region(page, resistance.id)).toHaveClass(/selected/);
});

test("imprime os três estados e as origens em texto legível sem cor", async ({ page }) => {
  const source = {
    ...equation("origem", "Sd := 80 kN", "Força de ensaio", 25),
    scratch: true,
  };
  const pass = check("Verificação A", "Sd", "100 kN", 100);
  const fail = check("Verificação B", "110 kN", "100 kN", 265);
  const impossible = check("Verificação C", "Sd", "0 kN", 435);
  await page.goto("/");
  await open(page, { ...blank(), blocks: [source, pass, fail, impossible] });
  await conclusion(region(page, pass.id), "Atende", "0,80");
  await button(page, "Exportar PDF").click();
  const preview = page.getByRole("dialog", { name: "Prévia de impressão" });
  const previewCard = (id: string) => preview.locator(`[data-region="${id}"]`);
  await conclusion(previewCard(pass.id), "Atende", "0,80");
  await conclusion(previewCard(fail.id), "Não atende", "1,10");
  await conclusion(previewCard(impossible.id), "Não foi possível avaliar");
  await expect(previewCard(pass.id)).toContainText("Origem de S · Força de ensaio (Sd := 80 kN) · Rascunho");
  await expect(previewCard(pass.id).getByRole("button")).toHaveCount(0);
  await page.emulateMedia({ media: "print" });
  await expect(page.locator(".print-pages .verification-card").first()).toHaveCSS("color", "rgb(0, 0, 0)");
  const pdf = await page.pdf({ preferCSSPageSize: true, printBackground: false });
  const text = execFileSync("pdftotext", ["-layout", "-", "-"], { input: pdf, encoding: "utf8" })
    .replace(/\s+/g, " ");
  expect(text).toContain("Critério S ≤ R");
  expect(text).toContain("Origem de S · Força de ensaio (Sd := 80 kN) · Rascunho");
  expect(text).toContain("Relação S/R 0,80 Conclusão Atende");
  expect(text).toContain("Relação S/R 1,10 Conclusão Não atende");
  expect(text).toContain("Relação S/R indefinida. O valor de R é zero. Conclusão Não foi possível avaliar");
});
