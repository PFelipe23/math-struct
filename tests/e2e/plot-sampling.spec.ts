import { expect, test, type Locator, type Page } from "@playwright/test";
import { blank, createBlock, type Plot } from "../../src/core/model";

function graph(
  id: string,
  expression: string,
  start: string,
  end: string,
  y: number,
): Plot {
  return {
    ...createBlock("plot", 40, y),
    kind: "plot",
    id,
    label: id,
    expression,
    start,
    end,
    variable: "x",
    xUnit: "",
    yUnit: "",
  };
}

async function open(page: Page, blocks: Plot[]) {
  await page.goto("/");
  await page.getByLabel("Abrir documento MathStruct").setInputFiles({
    name: "curvas.mathstruct",
    mimeType: "application/json",
    buffer: Buffer.from(JSON.stringify({ ...blank(), blocks })),
  });
}

function paths(region: Locator) {
  return region.locator("path[data-plot-segment]");
}

async function assertSeparated(region: Locator) {
  const segments = paths(region);
  await expect(segments.first()).toBeVisible();
  const ranges = await segments.evaluateAll((elements) =>
    elements.map((path) => {
      const x = [
        ...(path.getAttribute("d") ?? "").matchAll(/[ML]([^ ]+)/g),
      ].map((pair) => Number(pair[1]));
      return { start: x[0], end: x.at(-1)! };
    }),
  );
  const left = ranges[0].start;
  const right = ranges.at(-1)!.end;
  const pole = left + 0.37 * (right - left);
  expect(ranges.length).toBeGreaterThan(1);
  expect(ranges.every((range) => range.start < range.end)).toBe(true);
  expect(ranges.some(({ start, end }) => start < pole && end > pole)).toBe(
    false,
  );
  expect(ranges.some(({ end }) => end < pole)).toBe(true);
  expect(ranges.some(({ start }) => start > pole)).toBe(true);
}

test("mantém os segmentos do polo e o domínio da raiz na folha e na impressão", async ({
  page,
}) => {
  await open(page, [
    graph("polo", "1/(x - 0,37)", "0", "1", 25),
    graph("raiz", "sqrt(x)", "-1", "1", 251),
    graph("reta", "1000*x", "-1", "1", 477),
  ]);
  const sheet = page.locator(".editor-paper");
  await assertSeparated(sheet.locator('[data-region="polo"]'));
  const root = sheet.locator('[data-region="raiz"]');
  await expect(root.getByRole("img", { name: /x de -1 a 1/ })).toBeVisible();
  await expect(paths(root)).toHaveCount(1);
  await expect(paths(sheet.locator('[data-region="reta"]'))).toHaveCount(1);

  await page.getByRole("button", { name: "Exportar PDF", exact: true }).click();
  const preview = page.getByRole("dialog", { name: "Prévia de impressão" });
  await assertSeparated(preview.locator('[data-region="polo"]'));
  await expect(paths(preview.locator('[data-region="raiz"]'))).toHaveCount(1);
  await expect(paths(preview.locator('[data-region="reta"]'))).toHaveCount(1);
});

test("mostra a contagem e o limite da série no inspetor", async ({ page }) => {
  await open(page, [
    graph("reta", "1000*x", "0", "1", 25),
    graph("rápida", "sin(100000*x)", "0", "1", 251),
  ]);
  const sheet = page.locator(".editor-paper");
  const inspector = page.locator(".inspector");
  await sheet.locator('[data-region="reta"]').click();
  await expect(inspector).toContainText("81 avaliações de até 1025 por série");
  await sheet.locator('[data-region="rápida"]').click();
  await expect(inspector).toContainText(
    "1025 avaliações de até 1025 por série",
  );
  await expect(inspector).toContainText("Limite de amostragem atingido");
});
