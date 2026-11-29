import { expect, test } from "@playwright/test";
import { execFileSync } from "node:child_process";
import { blank, createBlock } from "../../src/core/model";

test("diagnostica o recorte e permite conferir, aplicar e desfazer uma separação", async ({
  page,
}) => {
  const doc = blank();
  doc.blocks = [
    {
      ...createBlock("text", 10, 10),
      id: "title",
      kind: "text",
      style: "heading",
      text: "Título\nmultilinha",
      w: 230,
    },
    {
      ...createBlock("equation", 15, 15),
      id: "a",
      kind: "equation",
      label: "Carga original",
      source: "q := 12",
      unit: "",
      precision: 4,
      substitution: false,
    },
    {
      ...createBlock("equation", 800, 25),
      id: "b",
      kind: "equation",
      label: "Força publicada",
      source: "F := 2*q",
      unit: "",
      precision: 4,
      substitution: true,
    },
  ];
  await page.goto("/");
  await page
    .getByLabel("Abrir documento MathStruct")
    .setInputFiles({
      name: "diagnostico.mathstruct",
      mimeType: "application/json",
      buffer: Buffer.from(JSON.stringify(doc)),
    });
  const btn = (name: string) => page.getByRole("button", { name, exact: true });
  const open = () => btn("Exportar PDF").click();
  const area = page.getByRole("dialog", { name: "Prévia de impressão" });
  const region = area.getByLabel("Região para verificar");
  await open();
  await area.getByLabel("Conteúdo").selectOption("area");
  await area.getByLabel("Largura (px)").fill("900");
  await region.selectOption("b");
  await expect(
    area.getByText("Corte parcial pela área selecionada", { exact: true }),
  ).toBeVisible();
  await btn("Localizar região").click();
  await expect(page.locator('.editor-paper [data-region="b"]')).toHaveClass(
    /selected/,
  );
  await open();
  await area.getByLabel("Conteúdo").selectOption("all");
  await region.selectOption("a");
  await btn("Prévia da separação").click();
  await expect(area.getByText(/Nova ordem:/)).toContainText(
    "Força publicada → Carga original",
  );
  await expect(
    area.getByText(/Resultados ou definições de origem alterados/),
  ).toContainText("Força publicada");
  const position = () =>
    page.evaluate(() =>
      JSON.parse(
        localStorage.getItem("openstruct.mathstruct.v2.draft")!,
      ).blocks.map((b: { x: number; y: number }) => [b.x, b.y]),
    );
  await btn("Aplicar separação").click();
  await expect.poll(async () => (await position())[1][1]).toBeGreaterThan(25);
  expect((await position())[2]).toEqual([800, 25]);
  await btn("Desfazer").click();
  await expect.poll(position).toEqual([
    [10, 10],
    [15, 15],
    [800, 25],
  ]);
  // Move the heading instead: the two formulae retain their evaluation order.
  await open();
  await region.selectOption("title");
  await btn("Prévia da separação").click();
  await expect(area.getByText("Ordem de cálculo preservada.")).toBeVisible();
  await btn("Aplicar separação").click();
  await btn("Aumentar zoom").click();
  await open();
  await expect(region).toHaveCount(0);
  const pdf = await page.pdf({ preferCSSPageSize: true });
  const sheets = execFileSync("pdftotext", ["-layout", "-", "-"], {
    input: pdf,
    encoding: "utf8",
  }).split("\f");
  expect(sheets[0]).toContain("Carga original");
  expect(sheets[1]).toContain("Força publicada");
  expect(sheets[1]).toContain("24");
});
