import { execFileSync } from "node:child_process";
import { readFile } from "node:fs/promises";
import { expect, test, type Page } from "@playwright/test";

const fixture = "examples/formato/referencia-v2.mathstruct";
const consumer = "scripts/mathstruct-json.mjs";
const region = (page: Page, id: string) => page.locator('.editor-paper [data-region="' + id + '"]');
const input = (page: Page) => page.getByLabel("Abrir documento MathStruct");
const locate = (page: Page, name: string) => page.getByRole("button", { name, exact: true }).click();

async function save(page: Page) {
  const download = page.waitForEvent("download");
  await page.getByRole("button", { name: "Salvar", exact: true }).click();
  return (await (await download).path())!;
}

test("salva no MathStruct, altera pelo consumidor JSON e reabre os resultados e rascunhos", async ({ page }, info) => {
  await page.goto("/");
  await input(page).setInputFiles(fixture);
  await locate(page, "Previsão e medição");
  await expect(region(page, "xy").getByRole("list", { name: "Legenda das séries" })).toContainText("3 pares");
  await locate(page, "Resultado vinculado");
  await expect(region(page, "valor-vinculado")).toContainText("32 kN");

  const saved = await save(page);
  const original = JSON.parse(await readFile(saved, "utf8"));
  const edited = info.outputPath("carga-revisada.mathstruct");
  const summary = JSON.parse(execFileSync(process.execPath, [
    consumer, saved, "--set-source", "carga", "--source", "carga := 8 uFrc", "--output", edited,
  ], { encoding: "utf8" }));
  expect(summary).toMatchObject({ version: 2, indexBase: 0, breaks: original.print.breaks });
  expect(summary.regions).toEqual(expect.arrayContaining([
    expect.objectContaining({ id: "valor-vinculado", target: "soma" }),
    expect.objectContaining({ id: "distante", x: 2450.25, y: 3270.75 }),
  ]));
  const changed = JSON.parse(await readFile(edited, "utf8"));
  const expected = structuredClone(original);
  const equation = expected.blocks.find((b: { id: string }) => b.id === "carga");
  equation.source = "carga := 8 uFrc";
  delete equation.syntax;
  expect(changed).toEqual(expected);

  await input(page).setInputFiles(edited);
  await expect(region(page, "carga").getByRole("math").first()).toHaveAttribute("aria-label", /16 kN/);
  await locate(page, "Resultado vinculado");
  await expect(region(page, "valor-vinculado")).toContainText("36 kN");
  await locate(page, "Rascunho linear · Rascunho");
  await expect(region(page, "rascunho-linear").locator(".formula-error")).toBeAttached();
  await locate(page, "Rascunho visual · Rascunho");
  await expect(region(page, "rascunho-visual").locator(".formula-error")).toBeAttached();
  const resaved = JSON.parse(await readFile(await save(page), "utf8"));
  const recomputed = resaved.blocks.find((b: { id: string }) => b.id === "carga");
  expect(recomputed.syntax.expression.args[0]).toEqual({ n: 8 });
  delete recomputed.syntax;
  expect(resaved).toEqual(changed);
});

test("diagnostica arquivos inválidos e preserva as edições da memória aberta", async ({ page }) => {
  const reference = await readFile(fixture, "utf8");
  const duplicate = JSON.parse(reference);
  duplicate.print.breaks[1].id = "carga";
  const invalidFiles = [
    ["versão-futura", JSON.stringify({ ...JSON.parse(reference), version: 99 }), /Versão 99.*Atualize o MathStruct/],
    ["id-duplicado", JSON.stringify(duplicate), /Identificador ausente ou repetido/],
    ["coordenada-infinita", reference.replace("2450.25", "1e999"), /Coordenada ou propriedade numérica inválida/],
    ["truncado", reference.trimEnd().slice(0, -1), /não contém JSON válido/],
  ] as const;
  await page.goto("/");
  await input(page).setInputFiles(fixture);
  await locate(page, "Resultado vinculado");
  await expect(region(page, "valor-vinculado")).toContainText("32 kN");
  await locate(page, "Carga de referência");
  await region(page, "carga").click();
  const label = page.locator(".inspector").getByLabel("Descrição", { exact: true });
  await label.fill("Carga preservada");
  await label.press("Tab");

  for (const [name, bytes, diagnostic] of invalidFiles) {
    await input(page).setInputFiles({
      name: name + ".mathstruct", mimeType: "application/json", buffer: Buffer.from(bytes),
    });
    await expect(page.locator(".toast")).toHaveText(diagnostic);
    await expect(region(page, "carga").getByRole("math").first()).toHaveAttribute("aria-label", /12 kN/);
    await expect(label).toHaveValue("Carga preservada");
    await expect(page.getByRole("dialog")).toHaveCount(0);
  }

  const resaved = JSON.parse(await readFile(await save(page), "utf8"));
  expect(resaved.documentId).toBe("ms28-referencia-v2");
  expect(resaved.blocks.find((b: { id: string }) => b.id === "carga").label).toBe("Carga preservada");
  expect(resaved.blocks.find((b: { id: string }) => b.id === "rascunho-linear").source).toBe("P := (2 +");
});
