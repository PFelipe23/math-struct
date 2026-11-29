import { readFile } from "node:fs/promises";
import { expect, test, type Page } from "@playwright/test";
import {
  blank,
  createBlock,
  type DataTable,
  type Equation,
  type Worksheet,
} from "../../src/core/model";

const region = (page: Page, id: string) =>
  page.locator(`.editor-paper [data-region="${id}"]`);
const dialog = (page: Page) =>
  page.getByRole("dialog", { name: /Tabela de (entrada|resultado)/ });
const cell = (page: Page, row: number, column: number) =>
  dialog(page).getByRole("textbox", {
    name: `Linha ${row}, coluna ${column}`,
    exact: true,
  });
const result = (page: Page) => region(page, "force").getByRole("math");

function force(source: string): Equation {
  return {
    ...createBlock("equation", 38, 36),
    kind: "equation",
    id: "force",
    label: "Força calculada",
    source,
    unit: "",
    precision: 10,
    substitution: false,
  };
}
async function open(page: Page, doc: Worksheet) {
  await page.getByLabel("Abrir documento MathStruct").setInputFiles({
    name: "ensaio.mathstruct",
    mimeType: "application/json",
    buffer: Buffer.from(JSON.stringify(doc)),
  });
  await expect(region(page, "force")).toBeVisible();
}
async function clipboard(page: Page, text?: string) {
  if (text !== undefined)
    await page.evaluate((value) => navigator.clipboard.writeText(value), text);
  return page.evaluate(() => navigator.clipboard.readText());
}
async function closeTable(page: Page) {
  await dialog(page).getByRole("button", { name: "Fechar tabela" }).click();
  await expect(dialog(page)).toHaveCount(0);
}

test("edita uma medição, recalcula, renomeia, desfaz e reabre com os mesmos identificadores", async ({
  page,
  context,
}) => {
  await context.grantPermissions(["clipboard-read", "clipboard-write"]);
  await page.goto("/");
  await open(page, { ...blank(), blocks: [force("0")] });
  await page
    .getByRole("button", { name: "Inserir tabela", exact: true })
    .click();
  const table = page.locator(".editor-paper .b-table");
  await table.getByRole("button", { name: "Editar tabela" }).click();
  await dialog(page)
    .getByRole("textbox", { name: "Título da coluna 1" })
    .fill("Deslocamento");
  await dialog(page)
    .getByRole("textbox", { name: "Unidade da coluna 1" })
    .fill("mm");
  await dialog(page)
    .getByRole("textbox", { name: "Título da coluna 2" })
    .fill("Força");
  await dialog(page)
    .getByRole("textbox", { name: "Unidade da coluna 2" })
    .fill("kN");
  for (const [row, values] of [
    ["0", "0"],
    ["2", "10"],
    ["4", "20"],
  ].entries())
    for (const [column, value] of values.entries())
      await cell(page, row + 1, column + 1).fill(value);
  await dialog(page)
    .getByRole("button", { name: "Copiar referência da coluna 2" })
    .click();
  await expect(dialog(page).getByRole("status")).toContainText("Copiado");
  const reference = await clipboard(page);
  expect(reference).toMatch(/^dados\(col[a-f0-9]+\)$/);
  await closeTable(page);

  await region(page, "force").press("Enter");
  await region(page, "force").locator("math-field").press("Alt+m");
  const linear = region(page, "force").getByRole("textbox", {
    name: "Entrada linear",
  });
  await linear.fill(reference + "[2]");
  await linear.press("Control+Enter");
  await expect(result(page)).toHaveAttribute("aria-label", / = 10 kN$/);

  await table.getByRole("button", { name: "Editar tabela" }).click();
  await cell(page, 2, 2).fill("12");
  await cell(page, 2, 2).press("Tab");
  await expect(cell(page, 3, 1)).toBeFocused();
  await dialog(page)
    .getByRole("textbox", { name: "Título da coluna 2" })
    .fill("Força revisada");
  await cell(page, 2, 2).focus();
  await dialog(page).getByRole("button", { name: "Remover linha 2" }).click();
  await expect(cell(page, 2, 2)).toHaveValue("20");
  await cell(page, 2, 2).press("Control+z");
  await expect(cell(page, 2, 2)).toHaveValue("12");
  await closeTable(page);
  await expect(result(page)).toHaveAttribute("aria-label", / = 12 kN$/);

  const pending = page.waitForEvent("download");
  await page.getByRole("button", { name: "Salvar", exact: true }).click();
  const saved: Worksheet = JSON.parse(
    await readFile((await (await pending).path())!, "utf8"),
  );
  const stored = saved.blocks.find((block) => block.kind === "table")!;
  expect(stored.columns[1]).toEqual({
    id: reference.slice(6, -1),
    title: "Força revisada",
    unit: "kN",
  });
  await open(page, saved);
  await expect(result(page)).toHaveAttribute("aria-label", / = 12 kN$/);
  await table.getByRole("button", { name: "Editar tabela" }).click();
  await cell(page, 2, 2).fill("inválido");
  await expect(cell(page, 2, 2)).toHaveAttribute("aria-invalid", "true");
  await expect(dialog(page)).toContainText(/Linha 2, coluna 2.*número finito/);
  await closeTable(page);
  await expect(region(page, "force")).toContainText(/Linha 2, coluna 2/);
});

test("prévia de colagem 2 × 3 e cópia das duas últimas colunas em um editor externo", async ({
  page,
  context,
}) => {
  await context.grantPermissions(["clipboard-read", "clipboard-write"]);
  await page.goto("/");
  await open(page, { ...blank(), blocks: [force("0")] });
  await page
    .getByRole("button", { name: "Inserir tabela", exact: true })
    .click();
  await page
    .locator(".editor-paper .b-table")
    .getByRole("button", { name: "Editar tabela" })
    .click();
  await clipboard(page, "1\t2,5\t3\r\n4\t5\t6\r\n");
  await cell(page, 1, 1).press("Control+v");
  const preview = dialog(page).getByRole("region", {
    name: "Prévia da colagem",
  });
  await expect(preview).toContainText(
    "Linha 1, coluna 1 até linha 2, coluna 3",
  );
  await expect(cell(page, 1, 1)).toHaveValue("");
  const apply = preview.getByRole("button", { name: "Aplicar colagem" });
  await expect(apply).toBeFocused();
  await apply.press("Enter");
  await expect(cell(page, 2, 3)).toHaveValue("6");
  await cell(page, 1, 2).click();
  await cell(page, 1, 2).press("Shift+ArrowRight");
  await cell(page, 1, 3).press("Shift+ArrowDown");
  await cell(page, 2, 3).press("Control+c");
  const external = await context.newPage();
  await external.goto("/");
  await external.setContent(
    '<textarea aria-label="Editor externo"></textarea>',
  );
  const text = external.getByLabel("Editor externo");
  await text.press("Control+v");
  await expect(text).toHaveValue("2,5\t3\n5\t6");
  await external.close();
  await page.bringToFront();

  await clipboard(page, "90\t91\n92\tinválido");
  await cell(page, 1, 2).click();
  await cell(page, 1, 2).press("Control+v");
  await expect(preview.getByRole("alert")).toContainText("Linha 2, coluna 3");
  await expect(
    preview.getByRole("button", { name: "Aplicar colagem" }),
  ).toBeDisabled();
  await preview.getByRole("button", { name: "Cancelar colagem" }).click();
  await expect(cell(page, 1, 2)).toHaveValue("2,5");
  await expect(cell(page, 1, 3)).toHaveValue("3");
  await expect(cell(page, 2, 2)).toHaveValue("5");
  await expect(cell(page, 2, 3)).toHaveValue("6");

  await clipboard(page, "90\t91");
  await cell(page, 1, 2).press("Control+v");
  await expect(preview.getByRole("button", { name: "Aplicar colagem" })).toBeEnabled();
  await dialog(page).getByRole("button", { name: "Remover linha 1" }).click();
  await expect(preview).toHaveCount(0);
  await expect(cell(page, 1, 2)).toHaveValue("5");
  await expect(cell(page, 1, 3)).toHaveValue("6");
});

test("vincula uma tabela de resultado no inspetor e copia linhas fora da janela visível", async ({
  page,
  context,
}) => {
  await context.grantPermissions(["clipboard-read", "clipboard-write"]);
  await page.goto("/");
  const table = createBlock("table", 40, 180) as DataTable;
  const rows = Array.from({ length: 19 }, (_, i) => String(i + 1));
  await open(page, {
    ...blank(),
    blocks: [force("[" + rows.join("; ") + "]"), table],
  });
  await region(page, table.id).click();
  const inspector = page.locator(".inspector");
  await inspector.getByLabel("Origem dos dados").selectOption("result");
  await inspector.getByLabel("Equação de origem").selectOption("force");
  await region(page, table.id)
    .getByRole("button", { name: "Ver resultados" })
    .click();
  await expect(dialog(page)).toContainText("Linhas 1–8 de 19");
  await expect(cell(page, 1, 1)).toHaveAttribute("readonly", "");
  await dialog(page).getByRole("button", { name: "Próximas linhas" }).click();
  await expect(cell(page, 9, 1)).toHaveValue("9");
  await dialog(page)
    .getByRole("button", { name: "Selecionar toda a tabela" })
    .click();
  await dialog(page).getByRole("button", { name: "Copiar seleção" }).click();
  await expect(dialog(page).getByRole("status")).toContainText("Copiado");
  expect(await clipboard(page)).toBe(rows.join("\n"));
});
