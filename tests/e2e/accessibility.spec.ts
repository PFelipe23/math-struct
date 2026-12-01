import { expect, test, type Locator, type Page } from "@playwright/test";
import { blank, createBlock, type Equation, type Summary, type Worksheet } from "../../src/core/model";

const key = (page: Page, k: string) => page.keyboard.press(k);
const editor = (page: Page) => page.getByRole("textbox", { name: "Entrada linear", exact: true });
const row = (page: Page, id: string) => page.locator(`.editor-paper [data-region="${id}"]`);
const inspector = (page: Page) => page.locator(".inspector");

async function open(page: Page, doc: Worksheet) {
  await page.goto("/");
  await page.getByLabel("Abrir documento MathStruct").setInputFiles({
    name: "acessibilidade.mathstruct",
    mimeType: "application/json",
    buffer: Buffer.from(JSON.stringify({ ...doc, title: "Ensaio de teclado" })),
  });
  await expect(page).toHaveTitle("Ensaio de teclado · MathStruct");
}

async function tabTo(page: Page, target: Locator) {
  for (let i = 0; i < 55; i++) {
    if (await target.evaluate((el) => el === document.activeElement)) return;
    await key(page, "Tab");
  }
  await expect(target).toBeFocused();
}

function equation(id: string, source: string, label: string, x: number, y: number): Equation {
  return { ...createBlock("equation", x, y), kind: "equation", id, source, label, precision: 5, unit: "", substitution: false };
}

test("teclado insere, avalia, corrige, segue vínculo, exclui e desfaz", async ({ page }) => {
  await open(page, blank());
  await key(page, "Alt+Enter");
  await expect(page.locator(".editor-paper math-field")).toBeFocused();
  await key(page, "Alt+m");
  for (const source of ["L := 3 m", "alpha := L^2/(2*L)"]) {
    await expect(editor(page)).toBeFocused();
    await page.keyboard.type(source);
    await key(page, "Shift+Enter");
  }
  await expect(editor(page)).toBeFocused();
  await page.keyboard.type("alpha =");
  await key(page, "Control+Enter");
  const rows = page.locator(".editor-paper .b-equation");
  await expect(rows).toHaveCount(3);
  const id = (await rows.last().getAttribute("data-region"))!;
  const result = row(page, id);
  await expect(result).toBeFocused();
  await key(page, "Alt+u");
  const unit = page.getByLabel("Unidade de saída", { exact: true });
  await expect(unit).toBeFocused();
  await page.keyboard.type("m");
  await key(page, "Escape");
  await expect(result).toBeFocused();
  await expect(rows.nth(1)).toHaveAccessibleDescription(/Define alfa como fração.*L elevado a 2.*Denominador/);
  await expect(result.getByRole("math")).toHaveAccessibleDescription(/^Avaliação\. alfa\. Resultado 1,5\. Unidade metro\./);

  async function replaceFormula(source: string) {
    await key(page, "Enter");
    await expect(page.locator(".editor-paper math-field")).toBeFocused();
    await key(page, "Alt+m");
    await expect(editor(page)).toBeFocused();
    await key(page, "Control+a");
    await page.keyboard.type(source);
    await key(page, "Control+Enter");
    await expect(result).toBeFocused();
  }
  await replaceFormula("alpha + 2 kN =");
  await expect(result).toHaveAccessibleDescription(/Erro.*incompatíveis/);
  await expect(page.locator("[data-calculation-announcement]")).toContainText("Grandezas incompatíveis");
  await key(page, "Alt+i");
  await expect(inspector(page).getByRole("heading", { name: "Inspetor", exact: true })).toBeFocused();
  await expect(inspector(page).getByRole("region", { name: "Rastreamento do cálculo" })).toBeVisible();
  await key(page, "Escape");
  await expect(result).toBeFocused();
  await replaceFormula("alpha =");
  await expect(result).toHaveAccessibleDescription(/Resultado 1,5\. Unidade metro/);
  await key(page, "Alt+i");
  const create = inspector(page).getByRole("button", { name: "Vincular na folha", exact: true });
  await tabTo(page, create);
  await key(page, "Enter");
  const link = page.locator(".editor-paper .b-summary");
  await expect(link).toBeFocused();
  await expect(link).toContainText("1,5 m");
  await key(page, "Tab");
  await expect(link.getByRole("button", { name: "Ir à equação de origem" })).toBeFocused();
  await key(page, "Enter");
  await expect(result).toBeFocused();
  await key(page, "Delete");
  await expect(result).toHaveCount(0);
  await expect(link).toBeFocused();
  await expect(link).toContainText("Origem ausente");
  await key(page, "Control+z");
  await expect(result).toBeFocused();
  await expect(link).toContainText("1,5 m");
});

test("sai da prévia no mesmo ponto de uma folha larga com zoom", async ({ page }) => {
  const near = equation("inicio", "a := 3 m", "Início", 30, 35);
  const far = equation("distante", "a^2/(3 m) =", "Equação distante", 2520, 1610);
  const link: Summary = { ...createBlock("summary", 35, 130), kind: "summary", id: "vinculo", label: "Vínculo distante", target: far.id };
  await open(page, { ...blank(), blocks: [far, link, near] });
  await key(page, "Alt+PageDown");
  await expect(row(page, near.id)).toBeFocused();
  await key(page, "Control+=");
  await key(page, "Control+=");
  await key(page, "Tab");
  await expect(row(page, link.id)).toBeFocused();
  await key(page, "Tab");
  await expect(row(page, link.id).getByRole("button", { name: "Ir à equação de origem" })).toBeFocused();
  await key(page, "Enter");
  await expect(row(page, far.id)).toBeFocused();
  await expect(row(page, far.id)).toBeInViewport();
  const zoom = page.getByRole("meter", { name: "Zoom atual" });
  await expect(zoom).toHaveAttribute("aria-valuenow", "120");
  await key(page, "Control+p");
  const preview = page.getByRole("dialog", { name: "Prévia de impressão" });
  await expect(preview.getByRole("button", { name: "Fechar prévia" })).toBeFocused();
  await key(page, "Tab");
  await expect(preview.getByRole("combobox", { name: "Conteúdo" })).toBeFocused();
  await key(page, "Escape");
  await expect(preview).toHaveCount(0);
  await expect(row(page, far.id)).toBeFocused();
  await expect(row(page, far.id)).toBeInViewport();
  await expect(zoom).toHaveAttribute("aria-valuenow", "120");
  await key(page, "Enter");
  await expect(row(page, far.id).locator("math-field")).toBeFocused();
  await key(page, "Escape");
  await expect(row(page, far.id)).toBeFocused();
  await key(page, "Alt+PageUp");
  await expect(row(page, link.id)).toBeFocused();
  await expect(row(page, link.id)).toBeInViewport();
});

test("a ajuda do símbolo grego devolve o foco e o cursor à mesma posição", async ({ page }) => {
  await open(page, { ...blank(), blocks: [
    equation("base", "alpha := 3 m", "Alfa", 35, 35),
    equation("use", "alpha^2/(3 m) =", "Avaliar alfa", 35, 140),
  ] });
  await key(page, "Alt+PageDown");
  await key(page, "Alt+PageDown");
  const result = row(page, "use");
  await expect(result).toBeFocused();
  await key(page, "Enter");
  await expect(result.locator("math-field")).toBeFocused();
  await key(page, "Alt+m");
  await expect(editor(page)).toBeFocused();
  await key(page, "Home");
  await key(page, "ArrowRight");
  await key(page, "ArrowRight");
  const caret = () => editor(page).evaluate((el: HTMLInputElement) => [el.selectionStart, el.selectionEnd]);
  const before = await caret();
  expect(before).toEqual([2, 2]);
  await key(page, "Control+Space");
  const list = page.getByRole("listbox", { name: "Sugestões de matemática" });
  await expect(list.getByRole("option", { name: /α.*Variável/ })).toBeVisible();
  await expect(editor(page)).toHaveAttribute("aria-activedescendant", /-0$/);
  await key(page, "F1");
  const heading = page.getByRole("heading", { name: "Variável α", exact: true });
  await expect(heading).toBeFocused();
  await key(page, "Escape");
  await expect(editor(page)).toBeFocused();
  expect(await caret()).toEqual(before);
  await expect(editor(page)).toHaveValue("alpha^2/(3 m) =");
  await key(page, "Control+Enter");
  await expect(result).toBeFocused();
});
