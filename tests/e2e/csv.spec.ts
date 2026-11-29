import { readFile } from "node:fs/promises";
import { expect, test, type Page } from "@playwright/test";
import { DEFAULT_CSV_DIALECT, previewCsv } from "../../src/core/csv";
import {
  blank,
  createBlock,
  type DataTable,
  type Equation,
  type UnitDefinition,
} from "../../src/core/model";

const header = '"Deslocamento; medição";"Força ""aplicada"""';
const corrected = header + "\r\n0;0\r\n2,125000000000003;12,5\r\n4;20\r\n";
const invalid = corrected.replace("4;20", '4;"valor; inválido"');
const region = (page: Page, id: string) =>
  page.locator(`.editor-paper [data-region="${id}"]`);
const dialog = (page: Page) =>
  page.getByRole("dialog", { name: /Tabela de (entrada|resultado)/ });
const panel = (page: Page, mode: "import" | "export") =>
  dialog(page).getByRole("region", {
    name: mode === "import" ? "Importar dados CSV" : "Exportar seleção CSV",
  });
const cell = (page: Page, row: number, column: number) =>
  dialog(page).getByRole("textbox", {
    name: `Linha ${row}, coluna ${column}`,
    exact: true,
  });

async function openTable(
  page: Page,
  mode: "input" | "result" = "input",
  customUnits?: UnitDefinition[],
) {
  const table: DataTable = {
    ...createBlock("table", 40, 200),
    kind: "table",
    id: "dados",
    label: "Ensaio de força",
    mode,
    target: mode === "result" ? "force" : "",
    columns: [
      { id: "colDisp", title: "Deslocamento antigo", unit: "mm" },
      { id: "colForce", title: "Força anterior", unit: "kN" },
    ],
    rows: [
      ["0", "0"],
      ["2", "99"],
      ["4", "20"],
    ],
  };
  const force: Equation = {
    ...createBlock("equation", 36, 36),
    kind: "equation",
    id: "force",
    label: "Resultado",
    precision: 10,
    unit: customUnits ? "kN" : "",
    substitution: false,
    source:
      mode === "input"
        ? "dados(colForce)[2]"
        : "[[1 mm; 0 mm]; [2 mm; 12.12345678901234 mm]; [3 mm; 20 mm]; [4 mm; 30 mm]; [5 mm; 40 mm]]",
  };
  await page.goto("/");
  await page.getByLabel("Abrir documento MathStruct").setInputFiles({
    name: "ensaio.mathstruct",
    mimeType: "application/json",
    buffer: Buffer.from(
      JSON.stringify({ ...blank(), customUnits, blocks: [force, table] }),
    ),
  });
  await region(page, table.id)
    .getByRole("button", {
      name: mode === "input" ? "Editar tabela" : "Ver resultados",
    })
    .click();
}

async function upload(page: Page, text: string | Buffer) {
  await panel(page, "import")
    .getByLabel("Arquivo CSV")
    .setInputFiles({
      name: "medições.csv",
      mimeType: "text/csv",
      buffer: typeof text === "string" ? Buffer.from(text, "utf8") : text,
    });
}

async function applyUnits(page: Page) {
  const importer = panel(page, "import");
  await importer.getByLabel("Unidade da coluna 1").fill("mm");
  await importer.getByLabel("Unidade da coluna 2").fill("kN");
  await importer.getByRole("button", { name: "Aplicar importação" }).click();
  await expect(cell(page, 2, 2)).toHaveValue("12,5");
}

async function download(page: Page) {
  const pending = page.waitForEvent("download");
  await panel(page, "export")
    .getByRole("button", { name: "Gravar CSV" })
    .click();
  const saved = await pending;
  expect(saved.suggestedFilename()).toBe("Ensaio de força.csv");
  return readFile((await saved.path())!);
}

test("mostra erro antes de substituir e preserva acentos, unidades e valores ao reimportar", async ({
  page,
}) => {
  await openTable(page);
  await dialog(page)
    .getByRole("button", { name: "Importar CSV", exact: true })
    .click();
  const importer = panel(page, "import");
  await upload(page, invalid);
  await expect(importer.getByRole("alert")).toContainText("Linha 3, coluna 2");
  await expect(importer.locator("td[data-invalid]")).toHaveText(
    "valor; inválido",
  );
  await expect(
    importer.getByRole("button", { name: "Aplicar importação" }),
  ).toBeDisabled();
  await importer.getByRole("button", { name: "Voltar à tabela" }).click();
  await expect(cell(page, 2, 2)).toHaveValue("99");

  await dialog(page)
    .getByRole("button", { name: "Importar CSV", exact: true })
    .click();
  await upload(page, "\uFEFF" + corrected);
  await importer.getByLabel("Separador decimal").selectOption(".");
  await expect(importer.getByRole("alert")).toContainText("separador decimal");
  await importer.getByLabel("Separador decimal").selectOption(",");
  await applyUnits(page);
  await dialog(page).getByRole("button", { name: "Desfazer", exact: true }).click();
  await expect(cell(page, 2, 2)).toHaveValue("99");
  await dialog(page).getByRole("button", { name: "Refazer", exact: true }).click();
  await expect(cell(page, 2, 2)).toHaveValue("12,5");
  await dialog(page)
    .getByRole("button", { name: "Selecionar toda a tabela" })
    .click();
  await dialog(page)
    .getByRole("button", { name: "Exportar CSV", exact: true })
    .click();
  await expect(panel(page, "export")).toContainText(
    "Linhas 1 a 3 · colunas 1 a 2",
  );
  const csv = await download(page);
  expect(csv.toString("utf8")).toContain("#unidades:mm;kN");
  await panel(page, "export")
    .getByRole("button", { name: "Voltar à tabela" })
    .click();
  await cell(page, 2, 2).fill("77");
  await dialog(page)
    .getByRole("button", { name: "Importar CSV", exact: true })
    .click();
  await upload(page, csv);
  await expect(importer.getByLabel("Unidade da coluna 2")).toHaveValue("kN");
  await expect(importer).toContainText("3 linhas de dados · 2 colunas");
  await importer.getByRole("button", { name: "Aplicar importação" }).click();
  await expect(cell(page, 2, 1)).toHaveValue("2,125000000000003");
  await expect(cell(page, 2, 2)).toHaveValue("12,5");
  await expect(dialog(page).getByLabel("Título da coluna 1")).toHaveValue(
    "Deslocamento; medição",
  );
  await expect(dialog(page).getByLabel("Título da coluna 2")).toHaveValue(
    'Força "aplicada"',
  );
  await dialog(page).getByRole("button", { name: "Fechar tabela" }).click();
  await expect(region(page, "force").getByRole("math")).toHaveAttribute(
    "aria-label",
    / = 12,5 kN$/,
  );
});

test("exporta somente as linhas 2 a 4 de uma tabela de resultados e reimporta o retângulo", async ({
  page,
}) => {
  await openTable(page, "result");
  await cell(page, 2, 1).click();
  await cell(page, 2, 1).press("Shift+ArrowRight");
  await cell(page, 2, 2).press("Shift+ArrowDown");
  await cell(page, 3, 2).press("Shift+ArrowDown");
  await dialog(page)
    .getByRole("button", { name: "Exportar CSV", exact: true })
    .click();
  await expect(panel(page, "export")).toContainText(
    "Linhas 2 a 4 · colunas 1 a 2",
  );
  const csv = await download(page);
  const decoded = previewCsv(csv.toString("utf8"), DEFAULT_CSV_DIALECT, true);
  expect(decoded).toEqual({
    columns: [
      { title: "Coluna 1", unit: "mm" },
      { title: "Coluna 2", unit: "mm" },
    ],
    rows: [
      ["2", "12,12345678901234"],
      ["3", "20"],
      ["4", "30"],
    ],
  });
  await dialog(page).getByRole("button", { name: "Fechar tabela" }).click();
  await page
    .getByRole("button", { name: "Inserir tabela", exact: true })
    .click();
  await page
    .locator(".editor-paper .b-table")
    .getByRole("button", { name: "Editar tabela", exact: true })
    .click();
  await dialog(page)
    .getByRole("button", { name: "Importar CSV", exact: true })
    .click();
  await upload(page, csv);
  await expect(panel(page, "import")).toContainText(
    "3 linhas de dados · 2 colunas",
  );
  await panel(page, "import")
    .getByRole("button", { name: "Aplicar importação" })
    .click();
  await expect(cell(page, 1, 2)).toHaveValue("12,12345678901234");
  await expect(cell(page, 3, 2)).toHaveValue("30");
});

test("usa os diálogos e comandos do adaptador Tauri com a mesma validação", async ({
  page,
}) => {
  await page.addInitScript(
    ({ invalid, corrected }) => {
      let opened = 0;
      let saved = "";
      const desktop = {
        isTauri: true,
        __TAURI_INTERNALS__: {
          async invoke(
            command: string,
            args: {
              path?: string;
              data?: string;
              options?: { filters?: { extensions: string[] }[] };
            },
          ) {
            if (
              command.startsWith("plugin:dialog|") &&
              args.options?.filters?.[0]?.extensions?.[0] !== "csv"
            )
              throw new Error("O diálogo deve filtrar arquivos CSV.");
            if (command === "plugin:dialog|open")
              return "/ensaios/" + ++opened + ".csv";
            if (command === "plugin:dialog|save")
              return "/ensaios/exportação.csv";
            const text = opened === 2 ? invalid : corrected;
            const bytes = Array.from(new TextEncoder().encode(text));
            // An invalid byte in a title must be rejected before parsing.
            if (opened === 1) bytes[1] = 0xff;
            if (command === "plugin:fs|stat")
              return {
                size: bytes.length,
                mtime: null,
                atime: null,
                birthtime: null,
              };
            if (["plugin:fs|read_text_file", "plugin:fs|read_file"].includes(command)) return bytes;
            if (
              command === "save_csv" &&
              args.path === "/ensaios/exportação.csv"
            ) {
              saved = args.data ?? "";
              return null;
            }
            throw new Error("Comando inesperado: " + command);
          },
        },
        csvSavedByDesktop: () => saved,
      };
      Object.assign(window, desktop);
    },
    { invalid, corrected },
  );
  await openTable(page);
  await dialog(page)
    .getByRole("button", { name: "Importar CSV", exact: true })
    .click();
  const select = panel(page, "import").getByRole("button", {
    name: "Escolher arquivo CSV",
  });
  await select.click();
  await expect(panel(page, "import").getByRole("alert")).toContainText("UTF-8");
  await select.click();
  await expect(panel(page, "import").getByRole("alert")).toContainText(
    "Linha 3, coluna 2",
  );
  await select.click();
  await applyUnits(page);
  await dialog(page)
    .getByRole("button", { name: "Selecionar toda a tabela" })
    .click();
  await dialog(page)
    .getByRole("button", { name: "Exportar CSV", exact: true })
    .click();
  await panel(page, "export")
    .getByRole("button", { name: "Gravar CSV" })
    .click();
  await expect(panel(page, "export").getByRole("status")).toHaveText(
    "CSV gravado.",
  );
  const csv = await page.evaluate(() =>
    (window as unknown as { csvSavedByDesktop(): string }).csvSavedByDesktop(),
  );
  expect(previewCsv(csv, DEFAULT_CSV_DIALECT, true).rows[1]).toEqual([
    "2,125000000000003",
    "12,5",
  ]);
});

test("valida a unidade da coluna com o registro da memória", async ({
  page,
}) => {
  await openTable(page, "input", [
    { symbol: "ensaioN", factor: 2, reference: "kN" },
  ]);
  await dialog(page)
    .getByRole("button", { name: "Importar CSV", exact: true })
    .click();
  const importer = panel(page, "import");
  const unit = importer.getByLabel("Unidade da coluna 2");
  const apply = importer.getByRole("button", { name: "Aplicar importação" });
  await upload(page, corrected.replace("4;20", "4;1e-323"));
  await unit.fill("mm");
  await expect(importer.getByRole("alert")).toContainText(/Linha 3, coluna 2.*faixa numérica/);
  await expect(apply).toBeDisabled();

  await upload(page, corrected);
  await unit.fill("indefinida");
  await expect(importer.getByRole("alert")).toContainText("Coluna 2");
  await expect(apply).toBeDisabled();
  await unit.fill("ensaioN");
  await apply.click();
  await expect(cell(page, 2, 2)).toHaveValue("12,5");
  await dialog(page).getByRole("button", { name: "Fechar tabela" }).click();
  await expect(region(page, "force").getByRole("math")).toHaveAttribute(
    "aria-label",
    / = 25 kN$/,
  );
});
