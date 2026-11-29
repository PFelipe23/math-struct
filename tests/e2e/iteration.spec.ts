import { expect, test, type Page } from "@playwright/test";
import type { MathfieldElement } from "mathlive";
import { blank, createBlock, type Equation } from "../../src/core/model";

const region = (page: Page, id: string) =>
  page.locator(`.editor-paper [data-region="${id}"]`);
const result = (page: Page, id: string) => region(page, id).getByRole("math");

async function open(page: Page) {
  const doc = blank();
  doc.blocks = [
    ["index", "i := 42"],
    ["areas", "A := [10 mm²; 20 mm²; 30 mm²; 40 mm²; 50 mm²]"],
    ["sum", "somatorio{i; 1; 1; 5; A[i]}"],
    ["template", "0"],
    ["range", "intervalo{5; 3; -2}"],
    ["matrix", "M := matriz{i; j; 2; 3; i+j}"],
    ["cell", "M[2;3]"],
    ["outer", "i"],
    ["zero", "somatorio{i; 1; 0; 5; i}"],
  ].map(
    ([id, source], i): Equation => ({
      ...createBlock(
        "equation",
        i < 4 ? 40 : 430,
        35 + (i < 4 ? i : i - 4) * 85,
      ),
      kind: "equation",
      id,
      label: id,
      source,
      unit: "",
      precision: 6,
      substitution: false,
    }),
  );
  await page.goto("/");
  await page.getByLabel("Abrir documento MathStruct").setInputFiles({
    name: "intervalos.mathstruct",
    mimeType: "application/json",
    buffer: Buffer.from(JSON.stringify(doc)),
  });
}

test("calcula intervalos, mantém o índice externo e exibe Σ na prévia", async ({
  page,
}) => {
  await open(page);
  await expect(result(page, "sum")).toHaveAttribute(
    "aria-label",
    / = 150 mm²$/,
  );
  await expect(result(page, "range")).toHaveAttribute(
    "aria-label",
    / = \[5; 3; 1; -1\]$/,
  );
  await expect(result(page, "cell")).toHaveAttribute("aria-label", / = 5$/);
  await expect(result(page, "outer")).toHaveAttribute("aria-label", / = 42$/);
  await expect(region(page, "zero")).toContainText(/passo.*zero/i);

  await page.getByRole("button", { name: "Exportar PDF", exact: true }).click();
  const dialog = page.getByRole("dialog", { name: "Prévia de impressão" });
  await expect(
    dialog
      .locator('[data-region="sum"] .print-math mo')
      .filter({ hasText: "∑" }),
  ).toHaveCount(1);
});

test("escreve um somatório no editor visual e aplica a forma linear", async ({
  page,
}) => {
  await open(page);
  const block = region(page, "template");
  await block.press("Enter");
  const math = block.locator("math-field");
  await expect(math).toBeFocused();
  await math.press("Control+a");
  const tools = block
    .locator("details")
    .filter({ hasText: "Intervalos e somatórios" });
  await tools.locator("summary").click();
  await tools
    .getByRole("button", { name: "Inserir somatório Σ", exact: true })
    .click();
  await expect(math).toBeFocused();
  const template = await math.evaluate((el) =>
    (el as MathfieldElement).getValue(),
  );
  expect(template).toContain("\\sum");
  expect(template.match(/\\placeholder/g)).toHaveLength(4);
  await math.press("5");
  await math.press("Tab");
  await math.press("Minus");
  await math.press("1");
  await math.press("Tab");
  await math.press("1");
  await math.press("Tab");
  await math.press("A");
  await math.press("BracketLeft");
  await math.press("i");
  await math.press("Alt+m");
  const linear = block.getByRole("textbox", { name: "Entrada linear" });
  await expect(linear).toHaveValue("somatorio{i; 5; -1; 1; A[i]}");
  await linear.press("Control+Enter");
  await expect(result(page, "template")).toHaveAttribute(
    "aria-label",
    / = 150 mm²$/,
  );
});

for (const [button, keys, source, value] of [
  [
    "Inserir intervalo",
    ["5", "Tab", "3", "Tab", "Minus", "2"],
    "intervalo{5; 3; -2}",
    "[5; 3; 1; -1]",
  ],
  [
    "Preencher matriz",
    ["2", "Tab", "3", "Tab", "i", "+", "j"],
    "matriz{i; j; 2; 3; i + j}",
    "[[2; 3; 4]; [3; 4; 5]]",
  ],
] as const) {
  test(`preenche o modelo visual de ${button.toLowerCase()}`, async ({
    page,
  }) => {
    await open(page);
    const block = region(page, "template");
    await block.press("Enter");
    const math = block.locator("math-field");
    await math.press("Control+a");
    const tools = block
      .locator("details")
      .filter({ hasText: "Intervalos e somatórios" });
    await tools.locator("summary").click();
    await tools.getByRole("button", { name: button, exact: true }).click();
    for (const key of keys) await math.press(key);
    await math.press("Alt+m");
    const linear = block.getByRole("textbox", { name: "Entrada linear" });
    await expect(linear).toHaveValue(source);
    await linear.press("Control+Enter");
    const label = await result(page, "template").getAttribute("aria-label");
    expect(label?.endsWith(" = " + value)).toBe(true);
  });
}
