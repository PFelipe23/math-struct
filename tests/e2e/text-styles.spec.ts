import { execFileSync } from "node:child_process";
import { readFile } from "node:fs/promises";
import { expect, test, type Locator, type Page } from "@playwright/test";
import { blank, createBlock, LINE_BREAK, type Equation, type Note, type Worksheet } from "../../src/core/model";

const region = (page: Page, id: string) => page.locator(`.editor-paper [data-region="${id}"]`);
const inspector = (page: Page) => page.locator(".inspector");
const note = (id: string, text: string, y: number, style: Note["style"] = "body"): Note => ({
  ...createBlock("text", 34, y), kind: "text", id, text, style,
});
const math = (id: string, source: string, y: number): Equation => ({
  ...createBlock("equation", 34, y), kind: "equation", id, source, unit: "",
  precision: 4, substitution: false,
});
async function open(page: Page, document: Worksheet | Buffer, title: string) {
  await page.getByLabel("Abrir documento MathStruct").setInputFiles({
    name: "estilos.mathstruct", mimeType: "application/json",
    buffer: Buffer.isBuffer(document) ? document : Buffer.from(JSON.stringify(document)),
  });
  await expect(page).toHaveTitle(`${title} · MathStruct`);
}
async function styles(page: Page) {
  await page.getByRole("button", { name: "Arquivo", exact: true }).click();
  await page.getByRole("button", { name: "Estilos da memória…", exact: true }).click();
  const dialog = page.getByRole("dialog", { name: "Estilos da memória", exact: true });
  await expect(dialog).toBeVisible();
  return dialog;
}
async function state(page: Page) {
  const [file] = await Promise.all([page.waitForEvent("download"), page.getByRole("button", { name: "Salvar", exact: true }).click()]);
  return readFile((await file.path())!);
}
async function range(field: Locator, start: number, end: number) {
  await field.evaluate((node: HTMLTextAreaElement, selection) => {
    node.focus();
    node.setSelectionRange(selection[0], selection[1]);
  }, [start, end]);
}
async function editNote(page: Page, id: string) {
  await region(page, id).press("Enter");
  const field = region(page, id).getByRole("textbox", { name: "Texto na folha", exact: true });
  await expect(field).toBeFocused();
  return field;
}

test("formata a nota legada, compartilha estilos e exporta texto pesquisável", async ({ page }) => {
  const legacy = "Verificação da viga\nHipótese de flexão.\nGeometria da seção.\nArmadura inferior\nFlecha admissível";
  const title = "Relatório de ensaio";
  const doc = { ...blank(), title, blocks: [note("resumo", legacy, 40), note("titulo", "Resultados de resistência", 315, "heading")] };
  await page.goto("/");
  await open(page, doc, title);
  await expect(region(page, "resumo").locator("p")).toHaveCount(5);
  const inside = region(page, "resumo");
  const field = await editNote(page, "resumo");
  await range(field, 0, "Verificação".length);
  await field.press("Control+i");
  await inside.getByRole("combobox", { name: "Estilo do texto na folha", exact: true }).selectOption("heading");
  await range(field, legacy.indexOf("Armadura"), legacy.length);
  await inside.getByRole("combobox", { name: "Lista do parágrafo", exact: true }).selectOption("bullet");
  await field.press("Control+Enter");
  await expect(inside.locator("h2 em")).toHaveText("Verificação");
  await expect(inside.locator("p")).toHaveCount(2);
  await expect(inside.getByRole("listitem")).toHaveText(["Armadura inferior", "Flecha admissível"]);

  const catalog = await styles(page);
  await catalog.getByRole("combobox", { name: "Estilo a editar", exact: true }).selectOption("heading");
  await catalog.getByLabel("Tamanho do texto (px)", { exact: true }).fill("30");
  await catalog.getByRole("combobox", { name: "Alinhamento", exact: true }).selectOption("center");
  await catalog.getByLabel("Fundo da memória", { exact: true }).fill("#f6f4ec");
  await catalog.getByRole("button", { name: "Novo estilo de parágrafo", exact: true }).click();
  await catalog.getByLabel("Nome do estilo", { exact: true }).fill("Hipótese técnica");
  await catalog.getByLabel("Tamanho do texto (px)", { exact: true }).fill("16");
  await catalog.getByRole("button", { name: "Aplicar estilos", exact: true }).click();
  for (const id of ["resumo", "titulo"]) {
    await expect(region(page, id).locator("h2")).toHaveCSS("font-size", "30px");
    await expect(region(page, id).locator("h2")).toHaveCSS("text-align", "center");
  }
  await expect(inside.locator("h2 em")).toHaveText("Verificação");
  await editNote(page, "resumo");
  await range(field, legacy.indexOf("Hipótese"), legacy.indexOf("Armadura") - 1);
  await inside.getByRole("combobox", { name: "Estilo do texto na folha", exact: true }).selectOption({ label: "Hipótese técnica" });
  await field.press("Control+Enter");
  for (const paragraph of await inside.locator("p").all()) await expect(paragraph).toHaveCSS("font-size", "16px");
  await page.keyboard.press("Alt+i");
  await inspector(page).getByText("Borda e fundo da região", { exact: true }).click();
  await inspector(page).getByRole("checkbox", { name: "Borda na região", exact: true }).check();
  await inspector(page).getByRole("checkbox", { name: "Fundo na região", exact: true }).check();
  await expect(inside).toHaveCSS("background-color", "rgb(255, 246, 221)");

  const data = await state(page);
  const saved = JSON.parse(data.toString()) as Worksheet;
  expect((saved.blocks[0] as Note).text).toBe(legacy);
  expect((saved.blocks[0] as Note).formatting?.version).toBe(1);
  await open(page, data, title);
  await expect(inside.locator("h2 em")).toHaveText("Verificação");
  await page.getByRole("button", { name: "Exportar PDF", exact: true }).click();
  const preview = page.getByRole("dialog", { name: "Prévia de impressão", exact: true });
  await expect(preview.locator(".sheet").first()).toHaveCSS("background-color", "rgb(246, 244, 236)");
  const printed = preview.locator('[data-region="resumo"]');
  await expect(printed).toHaveCSS("background-color", "rgb(255, 246, 221)");
  await expect(printed).toHaveCSS("box-shadow", "rgb(130, 117, 181) 0px 0px 0px 1px inset");
  await expect(printed.locator("h2")).toHaveCSS("font-size", "30px");
  await expect(printed.getByRole("listitem")).toHaveText(["Armadura inferior", "Flecha admissível"]);
  const text = execFileSync("pdftotext", ["-layout", "-", "-"], {
    input: await page.pdf({ printBackground: true, preferCSSPageSize: true }), encoding: "utf8",
  }).normalize("NFKC");
  for (const phrase of ["Verificação da viga", "Hipótese de flexão.", "Geometria da seção.", "Armadura inferior", "Flecha admissível", "Resultados de resistência"])
    expect(text).toContain(phrase);
  expect(text.indexOf("Hipótese de flexão.")).toBeLessThan(text.indexOf("Armadura inferior"));
});

test("cola Unicode e preserva recuo, tabulação e quebra manual ao redimensionar e desfazer", async ({ page, context }) => {
  const title = "Procedimento de ensaio";
  await context.grantPermissions(["clipboard-read", "clipboard-write"]);
  await page.goto("/");
  await open(page, { ...blank(), title, blocks: [note("texto", "Anotação inicial", 40)] }, title);
  const inside = region(page, "texto"), field = await editNote(page, "texto");
  await field.press("Control+End");
  await field.press("Enter");
  const phrase = "Ação variável na seção";
  await page.evaluate((text) => navigator.clipboard.writeText(text), phrase);
  await field.press("Control+v");
  await expect(field).toHaveValue("Anotação inicial\n" + phrase);
  await field.press("Home");
  await field.press("Alt+t");
  await field.press("End");
  await field.press("Shift+Enter");
  await page.keyboard.insertText("Linha manual preservada");
  await inside.getByLabel("Recuo (px)", { exact: true }).fill("24");
  await inside.getByLabel("Tabulação (espaços)", { exact: true }).fill("6");
  await inside.getByRole("combobox", { name: "Alinhamento do parágrafo", exact: true }).selectOption("right");
  await inside.getByRole("combobox", { name: "Lista do parágrafo", exact: true }).selectOption("number");
  await range(field, 0, 7);
  await field.press("Control+b");
  await expect(inside.locator(".note-format-preview strong")).toHaveText("Anotaçã");
  await field.press("Control+z");
  await expect(inside.locator(".note-format-preview strong")).toHaveCount(0);
  await field.press("Control+Enter");
  const paragraph = inside.locator("ol").getByRole("listitem");
  await expect(paragraph).toHaveCSS("padding-inline-start", "24px");
  await expect(paragraph).toHaveCSS("tab-size", "6");
  await expect(paragraph).toHaveCSS("text-align", "right");
  expect(await paragraph.textContent()).toBe("\t" + phrase + "\nLinha manual preservada");
  await page.keyboard.press("Alt+i");
  await inspector(page).getByText("Posição e tamanho", { exact: true }).click();
  await inspector(page).getByLabel("Largura (px)", { exact: true }).fill("230");
  await expect(inside).toHaveCSS("width", "230px");
  expect(await paragraph.textContent()).toBe("\t" + phrase + "\nLinha manual preservada");
  await page.getByRole("button", { name: "Desfazer", exact: true }).click();
  await expect(inside).toHaveCSS("width", "470px");
  await expect(inside.getByRole("listitem")).toHaveCount(1);
  const saved = JSON.parse((await state(page)).toString()) as Worksheet;
  expect((saved.blocks[0] as Note).text).toBe("Anotação inicial\n\t" + phrase + LINE_BREAK + "Linha manual preservada");
});

test("estilo matemático compartilhado e precedência local não mudam M ou m", async ({ page }) => {
  const title = "Aparência da notação";
  const document = { ...blank(), title, blocks: [
    math("M", "M := 54 kN*m", 40), math("m", "m := 2", 165), math("moment", "M =", 290), math("scalar", "m =", 420),
  ] };
  await page.goto("/");
  await open(page, document, title);
  const catalog = await styles(page);
  await catalog.getByRole("button", { name: "Matemática", exact: true }).click();
  await catalog.getByRole("button", { name: "Novo estilo matemático", exact: true }).click();
  await catalog.getByLabel("Nome do estilo", { exact: true }).fill("Destaque de cálculo");
  await catalog.getByLabel("Tamanho do estilo matemático (px)", { exact: true }).fill("27");
  await catalog.getByRole("combobox", { name: "Fonte do estilo matemático", exact: true }).selectOption("sans-serif");
  await catalog.getByRole("combobox", { name: "Padrão para equações", exact: true }).selectOption({ label: "Destaque de cálculo" });
  await catalog.getByRole("button", { name: "Aplicar estilos", exact: true }).click();
  const moment = region(page, "moment");
  await expect(moment.getByRole("math")).toHaveCSS("font-size", "27px");
  await expect(region(page, "scalar").getByRole("math")).toHaveCSS("font-size", "27px");
  for (let i = 0; i < 3; i++) await page.keyboard.press("Alt+PageDown");
  await expect(moment).toBeFocused();
  await page.keyboard.press("Alt+i");
  await inspector(page).getByText("Apresentação matemática", { exact: true }).click();
  await inspector(page).getByRole("combobox", { name: "Estilo de matemática", exact: true }).selectOption({ label: "Destaque de cálculo" });
  await inspector(page).getByLabel("Tamanho da fórmula (px)", { exact: true }).fill("32");
  await expect(moment.getByRole("math")).toHaveCSS("font-size", "32px");
  await expect(region(page, "scalar").getByRole("math")).toHaveCSS("font-size", "27px");
  await moment.press("Enter");
  await expect(moment.locator("math-field")).toBeFocused();
  await page.keyboard.press("Alt+m");
  const source = moment.getByRole("textbox", { name: "Entrada linear", exact: true });
  await expect(source).toHaveValue("M =");
  await source.press("Control+Enter");
  await expect(moment.getByRole("math")).toHaveAttribute("aria-label", /54 kN·m$/);
  await expect(region(page, "scalar").getByRole("math")).toHaveAttribute("aria-label", / = 2$/);
  const saved = JSON.parse((await state(page)).toString()) as Worksheet;
  expect(saved.blocks[2]).toMatchObject({ source: "M =", appearance: { size: 32 } });
  expect(saved.styles?.mathDefault).toBe((saved.blocks[2] as Equation).mathStyle);
});

test("a prévia identifica contraste baixo com o fundo efetivo da região", async ({ page }) => {
  const title = "Contraste de impressão";
  const document = { ...blank(), title, blocks: [{
    ...note("fundo", "Nota de cálculo", 40),
    decoration: { background: "#50596a" },
  }, note("sem-fundo", "Outra região", 150)] };
  await page.goto("/");
  await open(page, document, title);
  await page.getByRole("button", { name: "Exportar PDF", exact: true }).click();
  const preview = page.getByRole("dialog", { name: "Prévia de impressão", exact: true });
  await expect(preview.getByText(/Contraste abaixo de 4,5:1 em 1 região/)).toBeVisible();
});
