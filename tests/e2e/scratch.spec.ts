import { test, expect } from "@playwright/test";
import { execFileSync } from "node:child_process";
import { readFile } from "node:fs/promises";
import { blank, createBlock, type Equation } from "../../src/core/model";

test("rascunhos alimentam a folha, sobrevivem à reabertura e ficam fora do PDF", async ({
  page,
}) => {
  const doc = blank();
  function equation(
    id: string,
    label: string,
    source: string,
    x: number,
    y: number,
  ): Equation {
    return {
      ...createBlock("equation", x, y),
      kind: "equation",
      id,
      label,
      source,
      unit: "",
      precision: 4,
      substitution: false,
    };
  }
  doc.blocks = [
    equation("q", "Carga auxiliar", "q := 12 kN/m", 10, 10),
    {
      ...equation("span", "Comprimento auxiliar", "span := 6 m", 2400, 100),
      scratch: true,
    },
    {
      ...equation("F", "Força publicada", "F := q * span", 800, 200),
      unit: "kN",
    },
  ];
  await page.goto("/");
  const open = (buffer: Buffer) =>
    page.getByLabel("Abrir documento MathStruct").setInputFiles({
      name: "rascunhos.mathstruct",
      mimeType: "application/json",
      buffer,
    });
  await open(Buffer.from(JSON.stringify(doc)));
  const choose = (name: string) =>
    page
      .locator(".outline-list")
      .getByRole("button", { name, exact: true })
      .click();
  const flag = page.getByRole("checkbox", {
    name: "Rascunho (omitir do relatório)",
  });
  await choose("Carga auxiliar");
  await flag.check();
  await expect(
    page.locator('.editor-paper [data-region="q"]'),
  ).toHaveAccessibleDescription(/Rascunho omitido do relatório/);
  await page.getByRole("button", { name: "Desfazer", exact: true }).click();
  await expect(flag).not.toBeChecked();
  await page.getByRole("button", { name: "Refazer", exact: true }).click();
  await expect(flag).toBeChecked();
  await choose("Força publicada");
  await expect(page.locator(".result-card strong")).toHaveText("72 kN");
  for (const label of ["Carga auxiliar", "Comprimento auxiliar"]) {
    await page
      .locator(".refs")
      .getByRole("button", { name: new RegExp(label + " · Rascunho") })
      .click();
    await expect(flag).toBeChecked();
    await choose("Força publicada");
  }
  const exportPDF = () =>
    page.getByRole("button", { name: "Exportar PDF", exact: true }).click();
  const dialog = page.getByRole("dialog", { name: "Prévia de impressão" });
  const pdfText = async () =>
    execFileSync("pdftotext", ["-layout", "-", "-"], {
      input: await page.pdf({ preferCSSPageSize: true }),
      encoding: "utf8",
    });
  await exportPDF();
  await expect(dialog).toContainText("Regiões omitidas como rascunho: 2");
  await expect(dialog.locator(".export-pages button")).toHaveCount(2);
  await dialog.getByRole("button", { name: /2 · L1 C2/ }).click();
  await dialog.getByText("Origens de rascunho · Força publicada").click();
  const pdf = await pdfText();
  expect(pdf).toContain("Força publicada");
  expect(pdf).toMatch(/72\s*kN/);
  expect(pdf).not.toMatch(/Carga auxiliar|Comprimento auxiliar/);
  await dialog.getByRole("button", { name: "Comprimento auxiliar" }).click();
  await expect(flag).toBeChecked();
  const download = page.waitForEvent("download");
  await page.getByRole("button", { name: "Salvar", exact: true }).click();
  const saved = await readFile((await (await download).path())!);
  expect(
    JSON.parse(saved.toString())
      .blocks.filter((b: Equation) => b.scratch)
      .map((b: Equation) => b.id),
  ).toEqual(["q", "span"]);
  await open(saved);
  await choose("Força publicada");
  await expect(page.locator(".result-card strong")).toHaveText("72 kN");
  await choose("Carga auxiliar · Rascunho");
  await flag.uncheck();
  await exportPDF();
  const restored = await pdfText();
  expect(restored).toContain("Carga auxiliar");
  expect(restored).toContain("Força publicada");
  expect(restored).not.toContain("Comprimento auxiliar");
});
