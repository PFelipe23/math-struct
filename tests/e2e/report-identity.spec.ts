import { expect, test, type Page } from "@playwright/test";
import { execFileSync } from "node:child_process";
import { readFile } from "node:fs/promises";
import { blank, createBlock } from "../../src/core/model";

test("identificação portátil, três páginas offline e padrão local independente", async ({
  page,
  browser,
}) => {
  const doc = blank();
  doc.title = "Memória Norte";
  for (let i = 0; i < 3; i++) {
    if (i)
      doc.print.breaks.push({
        id: "p" + i,
        name: "Folha " + (i + 1),
        startY: i * 800,
      });
    doc.blocks.push({
      ...createBlock("equation", 20, i * 800 + 200),
      kind: "equation",
      label: "Verificação " + (i + 1),
      source: "2+2",
      unit: "",
      substitution: false,
      precision: 4,
    });
  }
  const btn = (p: Page, name: string) =>
    p.getByRole("button", { name, exact: true });
  const open = async (p: Page, name: string, buffer: Buffer) => {
    await p
      .getByLabel("Abrir documento MathStruct")
      .setInputFiles({ name, mimeType: "application/json", buffer });
    await expect(p).toHaveTitle("Memória Norte · MathStruct");
  };
  const settings = async (p: Page) => {
    await btn(p, "Configurar impressão").click();
    await p
      .getByText("Identificação do relatório e padrão do escritório", {
        exact: true,
      })
      .click();
  };
  await page.goto("/");
  await open(page, "original.mathstruct", Buffer.from(JSON.stringify(doc)));
  await settings(page);
  await page.getByLabel("Obra", { exact: true }).fill("Edifício Norte");
  await page.getByLabel("Autor", { exact: true }).fill("Ana Silva");
  await page.getByLabel("Revisão", { exact: true }).fill("R03");
  await page.getByLabel("Texto do rodapé").fill("Emitido para conferência");
  await page.getByLabel("Incluir nome do arquivo").check();
  await page.getByLabel("Primeira página diferente", { exact: true }).check();
  await page
    .getByLabel("Texto adicional da primeira página")
    .fill("Entrega técnica");
  await page
    .getByLabel("Identificação gráfica", { exact: false })
    .setInputFiles("src-tauri/icons/32x32.png");
  await expect(btn(page, "Remover identificação gráfica")).toBeVisible();
  await btn(page, "Salvar padrão do escritório").click();
  await btn(page, "Fechar configuração de impressão").click();
  const download = page.waitForEvent("download");
  await btn(page, "Salvar").click();
  const file = await download;
  const data = await readFile((await file.path())!);
  expect(JSON.parse(data.toString()).print.report.logo).toMatch(
    /^data:image\/png;base64,/,
  );

  async function verify(p: Page, filename: string) {
    await btn(p, "Exportar PDF").click();
    const dialog = p.getByRole("dialog", { name: "Prévia de impressão" });
    await expect(dialog.locator(".export-pages button")).toHaveCount(3);
    for (let i = 0; i < 3; i++) {
      await dialog.locator(".export-pages button").nth(i).click();
      await expect(dialog.locator(".report-head img")).toHaveCount(
        i === 0 ? 1 : 0,
      );
      await expect(dialog.locator(".report-folio b")).toHaveText(i + 1 + "/3");
      expect(
        await dialog.locator(".sheet").evaluate((el) => {
          const block = el
            .querySelector(".b-equation")!
            .getBoundingClientRect();
          return (
            el.querySelector("header")!.getBoundingClientRect().bottom <
              block.top &&
            el.querySelector("footer")!.getBoundingClientRect().top >
              block.bottom
          );
        }),
      ).toBe(true);
    }
    const pdf = await p.pdf({ preferCSSPageSize: true });
    const pages = execFileSync("pdftotext", ["-layout", "-", "-"], {
      input: pdf,
      encoding: "utf8",
    })
      .trimEnd()
      .split("\f");
    expect(pages).toHaveLength(3);
    pages.forEach((text, i) => {
      for (const value of [
        "Edifício Norte",
        "Ana Silva",
        "R03",
        "Emitido para conferência",
        filename,
        i + 1 + "/3",
        "Verificação " + (i + 1),
      ])
        expect(text).toContain(value);
      expect(text.includes("Entrega técnica")).toBe(i === 0);
    });
    const imagePages = execFileSync("pdfimages", ["-list", "-"], {
      input: pdf,
      encoding: "utf8",
    })
      .split("\n")
      .flatMap((l) => /^\s*(\d+)\s+\d+\s+image\s/.exec(l)?.[1] ?? []);
    expect(imagePages).toEqual(["1"]);
    await btn(p, "Fechar prévia").click();
  }
  await page.context().setOffline(true);
  await verify(page, file.suggestedFilename());
  await btn(page, "Arquivo").click();
  await btn(page, "Novo documento").click();
  await settings(page);
  await expect(page.getByLabel("Autor", { exact: true })).toHaveValue(
    "Ana Silva",
  );
  await page.getByLabel("Autor", { exact: true }).fill("Bruno Lima");
  await expect(page.getByLabel("Autor", { exact: true })).toHaveValue(
    "Bruno Lima",
  );
  const other = await browser.newContext();
  try {
    const reopened = await other.newPage();
    await reopened.goto("http://127.0.0.1:1420/");
    await expect(btn(reopened, "Exportar PDF")).toBeVisible();
    await other.setOffline(true);
    await open(reopened, "arquivo-renomeado.mathstruct", data);
    await verify(reopened, "arquivo-renomeado.mathstruct");
  } finally {
    await other.close();
  }
});
