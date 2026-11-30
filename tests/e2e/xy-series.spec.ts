import { execFileSync } from "node:child_process";
import { readFile } from "node:fs/promises";
import { expect, test, type Page } from "@playwright/test";
import {
  blank,
  createBlock,
  type DataTable,
  type Plot,
  type Worksheet,
} from "../../src/core/model";

const region = (page: Page, id: string) =>
  page.locator(`.editor-paper [data-region="${id}"]`);
const inspector = (page: Page) => page.locator(".inspector");
const series = (page: Page, name: string) =>
  inspector(page).getByRole("group", { name, exact: true });
const legend = (page: Page) =>
  region(page, "xy").getByRole("list", { name: "Legenda das séries" });

function inputTable(): DataTable {
  return {
    ...createBlock("table", 40, 520),
    kind: "table",
    id: "medicoes",
    label: "Medições",
    mode: "input",
    target: "",
    columns: [
      { id: "colX", title: "Deslocamento", unit: "cm" },
      { id: "colY", title: "Força", unit: "kN" },
    ],
    rows: [
      ["0", "0"],
      ["0,2", "10"],
      ["0,4", "20"],
    ],
  };
}

function plot(overrides: Partial<Plot> = {}): Plot {
  return {
    ...createBlock("plot", 40, 35),
    kind: "plot",
    id: "xy",
    label: "Comparação XY",
    expression: "5 kN/mm*x",
    variable: "x",
    start: "0 mm",
    end: "4 mm",
    xUnit: "mm",
    yUnit: "kN",
    ...overrides,
  };
}

async function load(page: Page, doc: Worksheet) {
  await page.getByLabel("Abrir documento MathStruct").setInputFiles({
    name: "series-xy.mathstruct",
    mimeType: "application/json",
    buffer: Buffer.from(JSON.stringify(doc)),
  });
  await region(page, "xy").click();
}

async function addFunction(
  page: Page,
  index: number,
  name: string,
  expression: string,
  start: string,
  end: string,
) {
  await inspector(page)
    .getByRole("button", { name: "Adicionar série" })
    .click();
  await series(page, "Série " + index)
    .getByLabel("Nome da série")
    .fill(name);
  const entry = series(page, name);
  await entry.getByLabel("Função do gráfico").fill(expression);
  await entry.getByLabel("Início", { exact: true }).fill(start);
  await entry.getByLabel("Fim", { exact: true }).fill(end);
}

async function assertPrint(page: Page) {
  await page.emulateMedia({ media: "print" });
  const chart = page.locator('.print-pages [data-region="xy"]').first();
  await expect(chart).toBeVisible();
  for (const name of ["Previsão em mm", "Previsão em cm", "Ensaio"])
    await expect(chart.getByText(name, { exact: true })).toBeVisible();
  const stroke = chart.locator("[data-plot-segment]");
  await expect(stroke).toHaveCount(2);
  await expect(stroke.nth(1)).toHaveAttribute("stroke-dasharray", "9 5");
  const colors = await stroke.evaluateAll((paths) =>
    paths.map((path) => getComputedStyle(path).stroke),
  );
  expect(colors).toEqual(["rgb(34, 34, 34)", "rgb(34, 34, 34)"]);
  await expect(chart.locator("[data-plot-marker] circle")).toHaveCount(3);
  const pdf = await page.pdf({ preferCSSPageSize: true });
  const text = execFileSync("pdftotext", ["-", "-"], { input: pdf }).toString();
  for (const label of ["Previsão em mm", "Previsão em cm", "Ensaio"])
    expect(text).toContain(label);
  await page.emulateMedia({ media: "screen" });
}

test("sobrepõe funções e medições, isola uma série inválida e imprime após reabrir", async ({
  page,
}) => {
  await page.goto("/");
  await load(page, { ...blank(), blocks: [plot(), inputTable()] });
  await series(page, "Série 1")
    .getByLabel("Nome da série")
    .fill("Previsão em mm");
  await addFunction(page, 2, "Previsão em cm", "60 kN/cm*x", "0 cm", "0,4 cm");
  await inspector(page)
    .getByRole("button", { name: "Adicionar série" })
    .click();
  await series(page, "Série 3").getByLabel("Nome da série").fill("Ensaio");
  const measured = series(page, "Ensaio");
  await measured.getByLabel("Origem da série").selectOption("columns");
  await measured.getByLabel("Coluna X").selectOption("colX");
  await measured.getByLabel("Coluna Y").selectOption("colY");
  await measured.getByLabel("Marcador").selectOption("circle");
  await expect(legend(page)).toContainText("Ensaio");
  await expect(legend(page)).toContainText("3 pares");
  await expect(region(page, "xy").getByRole("img")).toHaveAttribute(
    "aria-label",
    /X de 0 a 4 mm.*kN/,
  );

  const xy = region(page, "xy");
  const markers = xy.locator("[data-plot-marker] circle");
  await expect(markers).toHaveCount(3);
  const middleX = Number(await markers.nth(1).getAttribute("cx"));
  for (const path of await xy.locator("[data-plot-segment]").all()) {
    const data = (await path.getAttribute("d"))!;
    const positions = [...data.matchAll(/[ML]([^ ]+)/g)].map((match) =>
      Number(match[1]),
    );
    expect(positions.some((x) => Math.abs(x - middleX) < 1e-8)).toBe(true);
  }
  const before = await markers.nth(1).getAttribute("cy");
  await region(page, "medicoes")
    .getByRole("button", { name: "Editar tabela" })
    .click();
  const table = page.getByRole("dialog", { name: /Tabela de entrada/ });
  await table
    .getByRole("textbox", { name: "Linha 2, coluna 2", exact: true })
    .fill("11");
  await table.getByRole("button", { name: "Fechar tabela" }).click();
  await expect(markers.nth(1)).not.toHaveAttribute("cy", before!);

  await xy.click();
  await addFunction(page, 4, "Tempo", "1 kN", "0 s", "4 s");
  const time = series(page, "Tempo");
  await expect(time.getByRole("status")).toContainText(/Eixo X.*incompatível/);
  await expect(xy.locator("[data-plot-series]")).toHaveCount(3);
  await time.getByRole("checkbox", { name: "Série visível" }).uncheck();
  await expect(legend(page)).toContainText("Oculta");

  const pending = page.waitForEvent("download");
  await page.getByRole("button", { name: "Salvar", exact: true }).click();
  const saved = JSON.parse(
    await readFile((await (await pending).path())!, "utf8"),
  ) as Worksheet;
  await assertPrint(page);
  await load(page, saved);
  await expect(legend(page)).toContainText("Oculta");
  await expect(series(page, "Ensaio").getByLabel("Coluna X")).toHaveValue(
    "colX",
  );
  await expect(series(page, "Ensaio").getByLabel("Coluna Y")).toHaveValue(
    "colY",
  );
  await assertPrint(page);
});

test("traça o vetor por índice e exibe o erro de comprimento ao informar abscissas", async ({
  page,
}) => {
  await page.goto("/");
  await load(page, {
    ...blank(),
    blocks: [
      plot({ expression: "x", start: "0", end: "1", xUnit: "", yUnit: "" }),
    ],
  });
  const entry = series(page, "Série 1");
  await entry.getByLabel("Origem da série").selectOption("vectors");
  await entry.getByLabel("Ordenadas").fill("[5; 8; 13]");
  await expect(entry).toContainText(/Domínio X de 1 a 3.*3 pares/);
  const chart = region(page, "xy").getByRole("img");
  await chart.press("Home");
  await expect(chart).toHaveAttribute("aria-description", /X = 1.*5$/);
  await chart.press("ArrowRight");
  await expect(chart).toHaveAttribute("aria-description", /X = 2.*8$/);
  await chart.press("End");
  await expect(chart).toHaveAttribute("aria-description", /X = 3.*13$/);
  await entry.getByLabel("Abscissas (opcional)").fill("[1; 2]");
  await expect(entry.getByRole("status")).toContainText(
    /mesmo comprimento.*X com 2.*Y com 3/,
  );
  await expect(region(page, "xy").locator("[data-plot-marker]")).toHaveCount(0);
});
