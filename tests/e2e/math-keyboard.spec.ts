import { expect, test, type Page } from "@playwright/test";
import type { MathfieldElement } from "mathlive";
import { blank, createBlock, type Worksheet } from "../../src/core/model";
import { draft as saved } from "./draft";

async function open(page: Page, source?: string) {
  const doc = blank();
  if (source)
    doc.blocks.push({
      ...createBlock("equation", 40, 40),
      kind: "equation",
      id: "formula",
      source,
      unit: "",
      precision: 6,
      substitution: false,
    });
  await show(page, doc);
}
async function show(page: Page, doc: Worksheet) {
  await page.goto("/");
  await page.getByLabel("Abrir documento MathStruct").setInputFiles({
    name: "teclado.mathstruct",
    mimeType: "application/json",
    buffer: Buffer.from(JSON.stringify(doc)),
  });
  await expect.poll(async () => (await saved(page)).documentId).toBe(doc.documentId);
}
const math = (page: Page) => page.locator(".editor-paper math-field");
const selected = (page: Page) =>
  math(page).evaluate((el) => {
    const f = el as MathfieldElement;
    return f.getValue(f.selection);
  });
async function at(page: Page, latex: string) {
  const f = math(page);
  const steps = await f.evaluate((el) => (el as MathfieldElement).lastOffset);
  await expect(f).toBeFocused();
  for (const key of ["ArrowLeft", "ArrowRight"]) {
    for (let i = 0; i <= steps; i++) {
      if (
        (await f.evaluate((el) => {
          const m = el as MathfieldElement;
          return m.getElementInfo(m.position)?.latex;
        })) === latex
      )
        return;
      await page.keyboard.press(key);
    }
  }
  throw Error("Cursor não alcançou " + latex);
}

for (const view of ["Área livre", "Páginas"])
  test("sequência por teclado em " + view, async ({ page }) => {
    await open(page);
    if (view === "Páginas")
      await page.getByRole("button", { name: view, exact: true }).click();
    await page.keyboard.press("Alt+Enter");
    await expect(math(page)).toBeFocused();
    const linear = view === "Páginas";
    if (linear) await page.keyboard.press("Alt+m");
    const input = linear
      ? page.getByRole("textbox", { name: "Entrada linear" })
      : math(page);
    for (const [index, source] of [
      "b := 200 mm",
      "h := 300 mm",
      "A := b*h",
      "A =",
      "A =",
    ].entries()) {
      await expect(input).toBeFocused();
      await page.keyboard.type(source);
      await page.keyboard.press(index < 4 ? "Shift+Enter" : "Enter");
    }
    const blocks = (await saved(page)).blocks;
    expect(blocks).toHaveLength(5);
    expect(blocks.every((b, i) => i === 0 || b.y > blocks[i - 1].y)).toBe(true);
    await page.keyboard.press("Alt+u");
    const unit = page.getByLabel("Unidade de saída");
    await expect(unit).toBeFocused();
    await page.keyboard.type("cm^2");
    const result = (i: number) =>
      page.locator(
        '.editor-paper [data-region="' + blocks[i].id + '"] [role="math"]',
      );
    await expect(result(4)).toHaveAttribute("aria-label", /600 cm²$/);
    await page.keyboard.press("Shift+Tab");
    const prev = page.locator(
      '.editor-paper [data-region="' + blocks[3].id + '"]',
    );
    // Reach the previous region through the ordinary document tab order.
    for (
      let i = 0;
      i < 120 && !(await prev.evaluate((e) => e === document.activeElement));
      i++
    )
      await page.keyboard.press("Shift+Tab");
    await expect(prev).toBeFocused();
    await page.keyboard.press("Alt+u");
    await page.keyboard.type("mm^2");
    await expect(result(3)).toHaveAttribute("aria-label", /60000 mm²$/);
  });

test("amplia operando, denominador e fração, envolve e substitui com undo local", async ({
  page,
  context,
}) => {
  await context.grantPermissions(["clipboard-read", "clipboard-write"]);
  await open(page, "(a+b)/(c+d)");
  const block = page.locator('.editor-paper [data-region="formula"]');
  await block.press("Enter");
  await at(page, "d");
  for (const expected of ["d", "c+d", "\\frac{a+b}{c+d}"]) {
    await page.keyboard.press("Alt+ArrowUp");
    expect(await selected(page)).toBe(expected);
  }
  await page.keyboard.press("Alt+ArrowDown");
  expect(await selected(page)).toBe("c+d");
  await page.keyboard.press("Control+c");
  expect(
    (await page.evaluate(() => navigator.clipboard.readText())).replaceAll(
      " ",
      "",
    ),
  ).toBe("c+d");
  await page.keyboard.press("Alt+ArrowDown");
  expect(await selected(page)).toBe("d");
  await page.keyboard.press("Alt+ArrowUp");
  await page.keyboard.press("Alt+p");
  const value = () =>
    math(page).evaluate((el) => (el as MathfieldElement).getValue());
  expect(await value()).toMatch(/left\(c\+d\\right\)/);
  await page.keyboard.press("Control+z");
  await at(page, "d");
  await page.keyboard.press("Alt+ArrowUp");
  await page.keyboard.press("Alt+ArrowUp");
  await page.keyboard.type("k");
  expect(await value()).toBe("\\frac{a+b}{k}");
  await page.keyboard.press("Control+z");
  expect(await value()).toBe("\\frac{a+b}{c+d}");
  await page.keyboard.press("Escape");
  await expect(block).toBeFocused();
});

test("desfazer e pressionar Escape não é interceptado por sugestões antigas", async ({ page }) => {
  await open(page, "(a+b)/(c+d)");
  const block = page.locator('.editor-paper [data-region="formula"]');
  await block.press("Enter");
  await at(page, "d");
  await page.keyboard.press("Alt+ArrowUp");
  await page.keyboard.press("Alt+ArrowUp");
  await page.keyboard.type("k");
  await expect(page.getByRole("listbox", { name: "Sugestões de matemática" }))
    .toContainText("@kN");
  const restored = await math(page).evaluate((el) => {
    const field = el as MathfieldElement;
    field.executeCommand("undo");
    const value = field.getValue();
    // MathLive can deliver the previous insertText before its delayed historyUndo.
    field.dispatchEvent(new InputEvent("input", { inputType: "insertText", data: "k", bubbles: true }));
    field.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", code: "Escape", bubbles: true }));
    return value;
  });
  expect(restored).toBe("\\frac{a+b}{c+d}");
  await expect(block).toBeFocused();
  await expect(math(page)).toHaveCount(0);
});

test("setas e Backspace permanecem na fórmula com fração, expoente e índice", async ({
  page,
}) => {
  await open(page, "M_i^2/(a+b)");
  const block = page.locator('.editor-paper [data-region="formula"]');
  await block.press("Enter");
  for (const atom of ["\\mathrm{i}", "2", "a", "b"]) await at(page, atom);
  await page.keyboard.press("Backspace");
  expect(
    await math(page).evaluate((el) => (el as MathfieldElement).getValue()),
  ).not.toContain("a+b");
  await page.keyboard.press("Escape");
  await expect(block).toBeFocused();
  await block.press("Enter");
  expect(
    await math(page).evaluate((el) => (el as MathfieldElement).getValue()),
  ).toContain("a+b");
});

test("confirma e continua no modo visual e mantém uma fórmula incompleta em edição", async ({
  page,
}) => {
  await open(page);
  await page.keyboard.press("Alt+Enter");
  await expect(math(page)).toBeFocused();
  await page.keyboard.type("b:=2");
  await page.keyboard.press("Shift+Enter");
  await expect(page.locator(".editor-paper [data-region]")).toHaveCount(2);
  await expect(math(page)).toBeFocused();
  await page.keyboard.type("b=");
  await page.keyboard.press("Enter");
  await expect(
    page.locator('.editor-paper [role="math"]').last(),
  ).toHaveAttribute("aria-label", /2$/);
  await page.keyboard.press("Alt+Enter");
  await expect(math(page)).toBeFocused();
  await page.keyboard.press("Alt+m");
  await page.keyboard.type("1+");
  await page.keyboard.press("Shift+Enter");
  await expect(page.getByRole("alert")).toBeVisible();
  await expect(
    page.getByLabel("Entrada linear", { exact: true }),
  ).toBeFocused();
  await expect(page.locator(".editor-paper [data-region]")).toHaveCount(3);
});

test("continua na página seguinte já existente e conserva a coluna", async ({
  page,
}) => {
  const doc = blank();
  const first = createBlock("equation", 72, 864);
  const second = createBlock("text", 72, 1123);
  doc.blocks.push(first, second);
  doc.print.breaks.push({ id: "pagina-2", name: "Página 2", startY: 1123 });
  await show(page, doc);
  await page.getByRole("button", { name: "Páginas", exact: true }).click();
  await page
    .locator('.editor-paper [data-region="' + first.id + '"]')
    .press("Enter");
  await expect(math(page)).toBeFocused();
  await page.keyboard.type("1");
  await page.keyboard.press("Shift+Enter");
  await expect(math(page)).toBeFocused();
  await expect.poll(async () => (await saved(page)).blocks.length).toBe(3);
  const next = await saved(page);
  expect(next.print.breaks).toHaveLength(2);
  expect(next.blocks[2].x).toBe(first.x);
  expect(next.blocks[2].y).toBeGreaterThan(second.y);
  await expect(
    page.locator(
      '.editor-paper [data-region="' + next.blocks[2].id + '"] math-field',
    ),
  ).toBeFocused();
});
