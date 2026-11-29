import { readFile } from "node:fs/promises";
import { expect, test, type Page } from "@playwright/test";
import { blank, createBlock, type Equation, type IndexBase } from "../../src/core/model";

function fixture(indexBase: IndexBase, ...formulas: [string, string][]) {
  return JSON.stringify({
    ...blank(), indexBase,
    blocks: formulas.map(([id, source], i): Equation => ({
      ...createBlock("equation", 40, 32 + i * 118),
      kind: "equation", id, source, label: id, w: 490, unit: "", precision: 9, substitution: false,
    })),
  });
}
const region = (page: Page, id: string) => page.locator('.editor-paper [data-region="' + id + '"]');
const result = (page: Page, id: string) => region(page, id).getByRole("math");
async function load(page: Page, contents: string) {
  await page.getByLabel("Abrir documento MathStruct").setInputFiles({
    name: "matrizes.mathstruct", mimeType: "application/json", buffer: Buffer.from(contents),
  });
  await expect(region(page, "matrix")).toBeVisible();
}
const cell = (page: Page, row: number, column: number) =>
  page.getByRole("textbox", { name: "Linha " + row + ", coluna " + column, exact: true });

test("cria uma matriz por células, assinala um vazio e reabre o cálculo com transposta e produto", async ({ page }) => {
  await page.goto("/");
  await load(page, fixture(1,
    ["matrix", "A := 0"], ["transpose", "T := transposta(A)"],
    ["product", "P := A*A"], ["checkT", "T[2; 1]"], ["entry", "P[1; 2]"], ["entry2", "P[3; 3]"],
  ));
  const a = region(page, "matrix");
  await a.press("Enter");
  await a.getByText("Matrizes", { exact: true }).click();
  await a.getByRole("button", { name: "Abrir editor de células" }).click();
  const table = a.getByRole("table", { name: "Células da matriz" });
  await expect(cell(page, 1, 1)).toBeFocused();
  await a.getByRole("button", { name: "Inserir linha depois" }).click();
  await a.getByRole("button", { name: "Inserir coluna depois" }).click();
  await expect(table.getByRole("rowheader")).toHaveCount(3);
  await expect(table.getByRole("columnheader")).toHaveCount(4);
  const entries = [[1, 2, 0], [0, 1, 0], [0, 0, null]];
  for (const [i, values] of entries.entries())
    for (const [j, value] of values.entries())
      if (value !== null) await cell(page, i + 1, j + 1).fill(String(value));
  await expect(cell(page, 3, 3)).toHaveAttribute("aria-invalid", "true");
  await a.getByRole("button", { name: "Aplicar", exact: true }).click();
  await expect(a.getByRole("alert")).toContainText("Linha 3, coluna 3");
  await cell(page, 3, 3).fill("3");
  await a.getByRole("button", { name: "Notação matemática", exact: true }).click();
  await expect(a.locator("math-field")).toBeFocused();
  await a.getByRole("button", { name: "Entrada linear", exact: true }).click();
  await expect(a.getByRole("textbox", { name: "Entrada linear" }))
    .toHaveValue("A := [[1; 2; 0]; [0; 1; 0]; [0; 0; 3]]");
  await a.getByRole("button", { name: "Aplicar", exact: true }).click();
  await expect(result(page, "checkT")).toHaveAttribute("aria-label", / = 2$/);
  await expect(result(page, "entry")).toHaveAttribute("aria-label", / = 4$/);
  await expect(result(page, "entry2")).toHaveAttribute("aria-label", / = 9$/);

  const download = page.waitForEvent("download");
  await page.getByRole("button", { name: "Salvar", exact: true }).click();
  const saved = await readFile((await (await download).path())!, "utf8");
  expect(JSON.parse(saved).blocks[0].syntax.expression.matrix[0][1]).toEqual({ n: 2 });
  await load(page, saved);
  await expect(result(page, "entry2")).toHaveAttribute("aria-label", / = 9$/);
  await a.press("Enter");
  await expect(cell(page, 3, 3)).toHaveValue("3");
});

test("mantém índices em base zero, orientação e atribuição conjunta ao editar e desfazer", async ({ page }) => {
  await page.goto("/");
  await load(page, fixture(0,
    ["matrix", "A := [[1; 2; 3]; [4; 5; 6]]"], ["column", "C := coluna(A; 1)"],
    ["names", "[u; v] := C"], ["invalid", "[u; v] := linha(A; 0)"],
    ["readU", "u"], ["readV", "v"],
  ));
  await expect(result(page, "column")).toHaveAttribute("aria-label", / = \[\[2\]; \[5\]\]$/);
  await expect(region(page, "invalid")).toContainText("As definições anteriores foram mantidas");
  await expect(result(page, "readU")).toHaveAttribute("aria-label", / = 2$/);
  await expect(result(page, "readV")).toHaveAttribute("aria-label", / = 5$/);
  const a = region(page, "matrix");
  await a.press("Enter");
  const table = a.getByRole("table", { name: "Células da matriz" });
  await expect(table.getByRole("columnheader")).toHaveText(["L / C", "0", "1", "2"]);
  await cell(page, 0, 0).press("End");
  await cell(page, 0, 0).press("ArrowRight");
  await expect(cell(page, 0, 1)).toBeFocused();
  await a.getByRole("button", { name: "Inserir coluna antes" }).click();
  await expect(table.getByRole("columnheader")).toHaveText(["L / C", "0", "1", "2", "3"]);
  await expect(cell(page, 0, 1)).toHaveAttribute("aria-invalid", "true");
  await expect(cell(page, 1, 2)).toHaveValue("5");
  await cell(page, 0, 1).press("Control+z");
  await expect(cell(page, 1, 1)).toHaveValue("5");
  await expect(table.getByRole("columnheader")).toHaveCount(4);
  await a.getByRole("button", { name: "Excluir linha", exact: true }).click();
  await expect(table.getByRole("rowheader")).toHaveCount(1);
  await a.getByRole("button", { name: "Desfazer na matriz", exact: true }).click();
  await expect(table.getByRole("rowheader")).toHaveCount(2);
  await a.getByRole("button", { name: "Aplicar", exact: true }).click();
  await expect(result(page, "column")).toHaveAttribute("aria-label", / = \[\[2\]; \[5\]\]$/);
});
