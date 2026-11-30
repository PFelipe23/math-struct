import { expect, test, type Page } from "@playwright/test";
import {
  blank,
  createBlock,
  type DataTable,
  type Equation,
} from "../../src/core/model";

const region = (page: Page, id: string) =>
  page.locator(`.editor-paper [data-region="${id}"]`);
const formula = (page: Page, id: string) => region(page, id).getByRole("math");

async function open(page: Page, ...sources: string[]) {
  const doc = blank();
  doc.blocks = sources.map(
    (source, i): Equation => ({
      ...createBlock("equation", 40, 32 + 90 * i),
      kind: "equation",
      id: "eq-" + i,
      label: i === 0 ? "Força calculada" : "Força no extremo",
      source,
      unit: "",
      precision: 9,
      substitution: false,
    }),
  );
  const table: DataTable = {
    ...createBlock("table", 40, 235),
    kind: "table",
    id: "dados",
    label: "Medições do ensaio",
    mode: "input",
    target: "",
    columns: [
      { id: "colX", title: "Deslocamento", unit: "mm" },
      { id: "colF", title: "Força", unit: "kN" },
    ],
    rows: [
      ["0", "0"],
      ["2", "10"],
      ["4", "30"],
    ],
  };
  doc.blocks.push(table);
  await page.goto("/");
  await page.getByLabel("Abrir documento MathStruct").setInputFiles({
    name: "ensaio.mathstruct",
    mimeType: "application/json",
    buffer: Buffer.from(JSON.stringify(doc)),
  });
}

test("consulta a origem e recalcula após editar a força e reimportar as medições por CSV", async ({
  page,
}) => {
  await open(
    page,
    "interpolar(dados(colX); dados(colF); 3 mm)",
    "interpolar(dados(colX); dados(colF); 4 mm)",
  );
  await expect(formula(page, "eq-0")).toHaveAttribute(
    "aria-label",
    / = 20 kN$/,
  );
  await expect(formula(page, "eq-1")).toHaveAttribute(
    "aria-label",
    / = 30 kN$/,
  );
  await region(page, "eq-0").click();
  const origin = page
    .locator(".inspector")
    .getByRole("button", { name: "Medições do ensaio" });
  await expect(origin).toBeVisible();
  await origin.click();
  await region(page, "dados")
    .getByRole("button", { name: "Editar tabela" })
    .click();
  const editor = page.getByRole("dialog", { name: /Tabela de entrada/ });
  await editor
    .getByRole("textbox", { name: "Linha 3, coluna 2", exact: true })
    .fill("34");
  await editor.getByRole("button", { name: "Fechar tabela" }).click();
  await expect(formula(page, "eq-0")).toHaveAttribute(
    "aria-label",
    / = 22 kN$/,
  );
  await expect(formula(page, "eq-1")).toHaveAttribute(
    "aria-label",
    / = 34 kN$/,
  );

  await region(page, "dados").getByRole("button", { name: "Editar tabela" }).click();
  await editor.getByRole("button", { name: "Importar CSV", exact: true }).click();
  const csv = editor.getByRole("region", { name: "Importar dados CSV" });
  await csv.getByLabel("Arquivo CSV").setInputFiles({
    name: "medicoes-revisadas.csv",
    mimeType: "text/csv",
    buffer: Buffer.from("Deslocamento revisto;Força revista\n#unidades:mm;kN\n0;0\n2;10\n4;38\n"),
  });
  await csv.getByRole("button", { name: "Aplicar importação" }).click();
  await editor.getByRole("button", { name: "Fechar tabela" }).click();
  await expect(formula(page, "eq-0")).toHaveAttribute("aria-label", / = 24 kN$/);
  await expect(formula(page, "eq-1")).toHaveAttribute("aria-label", / = 38 kN$/);
});

test("encontra a ajuda da função e aplica o exemplo na notação visual", async ({
  page,
}) => {
  await open(page, "0");
  const block = region(page, "eq-0");
  await block.press("Enter");
  await block.locator("math-field").press("Alt+m");
  const linear = block.getByRole("textbox", { name: "Entrada linear" });
  await linear.fill("interp");
  await linear.press("Control+Space");
  const suggestion = block.getByRole("option", {
    name: /interpolar.*Função nativa/,
  });
  await expect(suggestion).toBeVisible();
  await linear.press("F1");
  const help = block.getByRole("region", { name: /Interpolar uma curva/ });
  await expect(help).toContainText(
    "interpolar(abscissas; ordenadas; consulta)",
  );
  await help.getByRole("button", { name: "Inserir exemplo" }).click();
  await expect(linear).toHaveValue(/interpolar\(\[0 mm; 2 mm; 4 mm\]/);
  await linear.press("Alt+m");
  const math = block.locator("math-field");
  await expect(math).toBeFocused();
  await math.press("Control+Enter");
  await expect(formula(page, "eq-0")).toHaveAttribute(
    "aria-label",
    / = 20 kN$/,
  );
});
