import { expect, test, type Page } from "@playwright/test";
import { mkdir, readFile, rename, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { serialize } from "../../src/core/file";
import { blank, createBlock, type Block, type Equation, type Note, type Worksheet } from "../../src/core/model";

const region = (page: Page, id: string) => page.locator(`.editor-paper [data-region="${id}"]`);
const inspector = (page: Page) => page.locator(".inspector");
const settings = (page: Page) => inspector(page).locator("details.navigation-settings");
const note = (id: string, text: string, links?: Block["links"]): Note => ({
  ...createBlock("text", 30, 40), kind: "text", style: "body", id, text, ...(links ? { links } : {}),
});
const derivation = (id: string): Equation => ({
  ...createBlock("equation", 150, 210), kind: "equation", id, label: "Derivação inicial",
  source: "M := (12 kN/m)*(6 m)^2/8", unit: "kN*m", precision: 4, substitution: false,
});
const worksheet = (title: string, blocks: Block[]): Worksheet => ({ ...blank(), title, blocks });

async function open(page: Page, doc: Worksheet | string, title: string) {
  await page.getByLabel("Abrir documento MathStruct").setInputFiles(typeof doc === "string" ? doc : {
    name: "ensaio.mathstruct", mimeType: "application/json", buffer: Buffer.from(serialize(doc)),
  });
  await expect(page).toHaveTitle(`${title} · MathStruct`);
}
async function showSettings(page: Page) {
  await expect(settings(page)).toBeVisible();
  if (await settings(page).getAttribute("open") === null)
    await settings(page).getByText("Âncora e navegação", { exact: true }).click();
}
async function nameAnchor(page: Page, title: string) {
  await showSettings(page);
  await settings(page).getByRole("textbox", { name: "Nome da âncora" }).fill(title);
  await settings(page).getByRole("button", { name: "Salvar âncora", exact: true }).click();
}

test("cria sumário no texto, move e renomeia a âncora, volta pelo teclado e duplica o destino", async ({ page }) => {
  await page.goto("/");
  await open(page, worksheet("Sumário de cálculo", [note("sumario", "Sumário\nVer a derivação"), derivation("alvo")]), "Sumário de cálculo");
  await page.keyboard.press("Alt+PageDown");
  await page.keyboard.press("Alt+PageDown");
  await expect(region(page, "alvo")).toBeFocused();
  await nameAnchor(page, "Momento");
  await expect(region(page, "alvo").getByText("Âncora · Momento")).toBeVisible();

  await page.keyboard.press("Alt+PageUp");
  const sumario = region(page, "sumario");
  await expect(sumario).toBeFocused();
  await page.keyboard.press("Enter");
  const text = sumario.getByRole("textbox", { name: "Texto na folha", exact: true });
  await text.press("Control+End");
  await text.press("Shift+Home");
  await text.press("Control+k");
  const newLink = page.getByRole("dialog", { name: "Novo vínculo de navegação" });
  await expect(newLink.getByLabel("Trecho no texto (opcional)", { exact: true })).toHaveValue("Ver a derivação");
  await newLink.getByRole("combobox", { name: "Âncora de destino", exact: true }).selectOption("alvo");
  await newLink.getByRole("button", { name: "Salvar vínculo", exact: true }).click();
  const originLink = sumario.getByRole("button", { name: "Ver a derivação", exact: true });
  await expect(originLink).toBeFocused();
  await expect(originLink).toHaveClass("note-link");
  await page.keyboard.press("Enter");
  await expect(region(page, "alvo")).toBeFocused();

  await inspector(page).getByLabel("Descrição", { exact: true }).fill("Derivação revisada");
  await nameAnchor(page, "Momento revisado");
  await inspector(page).getByText("Posição e tamanho", { exact: true }).click();
  await inspector(page).getByLabel("X (px)", { exact: true }).fill("2520");
  await inspector(page).getByLabel("Y (px)", { exact: true }).fill("1610");
  await page.keyboard.press("Escape");
  await page.keyboard.press("Alt+ArrowLeft");
  await expect(originLink).toBeFocused();
  await expect(originLink).toHaveAttribute("title", "Âncora · Momento revisado");
  await page.keyboard.press("Enter");
  await expect(region(page, "alvo")).toBeFocused();
  await expect(region(page, "alvo")).toBeInViewport();

  await page.keyboard.press("Alt+ArrowLeft");
  await expect(originLink).toBeFocused();
  await page.keyboard.press("Control+a");
  await page.keyboard.press("Control+d");
  const copyNote = page.locator('.editor-paper .b-text:not([data-region="sumario"])');
  const copyLink = copyNote.getByRole("button", { name: "Ver a derivação", exact: true });
  await expect(copyLink).toHaveAttribute("title", "Âncora · Momento revisado (cópia)");
  await copyLink.press("Enter");
  const copyTarget = page.locator('.editor-paper .b-equation:not([data-region="alvo"])');
  await expect(copyTarget).toBeFocused();
  await expect(copyTarget.getByText("Âncora · Momento revisado (cópia)")).toBeVisible();
  await showSettings(page);
  await settings(page).getByRole("button", { name: "Remover âncora", exact: true }).click();
  await page.keyboard.press("Alt+ArrowLeft");
  const broken = copyNote.getByRole("button", { name: /Ver a derivação.*Vínculo rompido/ });
  await expect(broken).toBeFocused();
  await page.keyboard.press("Enter");
  const repair = page.getByRole("dialog", { name: "Editar vínculo de navegação" });
  await repair.getByRole("combobox", { name: "Âncora de destino", exact: true }).selectOption("alvo");
  await repair.getByRole("button", { name: "Salvar vínculo", exact: true }).click();
  await expect(copyLink).toBeFocused();
  await page.keyboard.press("Enter");
  await expect(region(page, "alvo")).toBeFocused();
});

test("abre uma pasta movida, preserva a origem e repara o arquivo renomeado após salvar", async ({ page }, testInfo) => {
  const old = testInfo.outputPath("Pasta original");
  const moved = testInfo.outputPath("Pasta movida");
  const originPath = join(moved, "Origem.mathstruct");
  const renamed = join(moved, "anexos", "revisada.mathstruct");
  const source = worksheet("Origem", [note("origem", "Notas da origem", [{
    id: "arquivo", label: "Abrir derivação", destination: { kind: "file", path: "anexos/alvo.mathstruct" },
  }])]);
  const destination = worksheet("Anexo de cálculo", [derivation("expressao")]);
  await mkdir(join(old, "anexos"), { recursive: true });
  await writeFile(join(old, "Origem.mathstruct"), serialize(source));
  await writeFile(join(old, "anexos", "alvo.mathstruct"), serialize(destination));
  await rename(old, moved);
  await page.goto("/");
  await open(page, originPath, "Origem");
  const origin = region(page, "origem");
  await origin.press("Enter");
  await origin.getByRole("textbox", { name: "Texto na folha", exact: true }).fill("Notas da origem ainda não salvas");
  await page.keyboard.press("Control+Enter");
  const link = origin.getByRole("button", { name: /Abrir derivação/ });
  await link.press("Enter");
  const dialog = page.getByRole("dialog", { name: "Abrir outra memória?" });
  await expect(dialog.getByText("anexos/alvo.mathstruct", { exact: true })).toBeVisible();
  await expect(page).toHaveTitle("Origem · MathStruct");
  await dialog.getByLabel("Pasta das memórias").setInputFiles(moved);
  await expect(dialog.getByText("Pasta selecionada · Pasta movida")).toBeVisible();
  await expect(page).toHaveTitle("Origem · MathStruct");
  await dialog.getByRole("button", { name: "Abrir memória", exact: true }).click();
  await expect(page).toHaveTitle("Anexo de cálculo · MathStruct");
  await page.keyboard.press("Alt+ArrowLeft");
  await expect(page).toHaveTitle("Origem · MathStruct");
  await expect(origin.getByText("Notas da origem ainda não salvas")).toBeVisible();
  await expect(link).toBeFocused();

  await rename(join(moved, "anexos", "alvo.mathstruct"), renamed);
  await page.keyboard.press("Enter");
  await dialog.getByLabel("Pasta das memórias").setInputFiles(moved);
  await expect(dialog.getByRole("alert")).toContainText("Vínculo rompido. Arquivo não encontrado");
  await dialog.getByRole("button", { name: "Reparar vínculo", exact: true }).click();
  const repair = page.getByRole("dialog", { name: "Editar vínculo de navegação" });
  await repair.getByLabel("Arquivo para reparar vínculo").setInputFiles(renamed);
  await expect(repair.getByLabel("Caminho relativo", { exact: true })).toHaveValue("anexos/revisada.mathstruct");
  await repair.getByRole("button", { name: "Salvar vínculo", exact: true }).click();
  await expect(link).toBeFocused();

  const [download] = await Promise.all([
    page.waitForEvent("download"),
    page.getByRole("button", { name: "Salvar", exact: true }).click(),
  ]);
  const savedPath = testInfo.outputPath("Origem-salva.mathstruct");
  await download.saveAs(savedPath);
  const data = await readFile(savedPath, "utf8");
  expect(JSON.parse(data).blocks[0].links[0].destination.path).toBe("anexos/revisada.mathstruct");
  await writeFile(originPath, data);
  await open(page, originPath, "Origem");
  await expect(link).toHaveAttribute("title", "anexos/revisada.mathstruct");
  await link.press("Enter");
  await dialog.getByLabel("Pasta das memórias").setInputFiles(moved);
  await dialog.getByRole("button", { name: "Abrir memória", exact: true }).click();
  await expect(page).toHaveTitle("Anexo de cálculo · MathStruct");
});

test("sair para um endereço web requer confirmação e abre sem referência à memória", async ({ page }) => {
  await page.context().route("https://docs.example.test/**", (route) =>
    route.fulfill({ contentType: "text/html", body: "<title>Destino do ensaio</title>" }));
  await page.goto("/");
  await open(page, worksheet("Referências", [note("referencia", "Referência bibliográfica", [{
    id: "web", label: "Norma de referência", destination: { kind: "web", url: "https://docs.example.test/ensaio" },
  }])]), "Referências");
  const link = region(page, "referencia").getByRole("button", { name: "Norma de referência", exact: true });
  await link.press("Enter");
  const dialog = page.getByRole("dialog", { name: "Abrir endereço externo?" });
  const confirm = dialog.getByRole("link", { name: "Abrir endereço", exact: true });
  await expect(confirm).toHaveAttribute("href", "https://docs.example.test/ensaio");
  expect(page.context().pages()).toHaveLength(1);
  await dialog.getByRole("button", { name: "Cancelar", exact: true }).press("Enter");
  await expect(link).toBeFocused();
  await page.keyboard.press("Enter");
  const [other] = await Promise.all([page.waitForEvent("popup"), confirm.press("Enter")]);
  await expect(other).toHaveTitle("Destino do ensaio");
  expect(await other.evaluate(() => window.opener === null)).toBe(true);
  await expect(page).toHaveTitle("Referências · MathStruct");
});

test("o retorno de foco pendente não fecha a próxima equação aberta", async ({ page }) => {
  await page.goto("/");
  await open(page, worksheet("Troca de editor", [
    derivation("primeira"), { ...derivation("segunda"), y: 360 },
  ]), "Troca de editor");
  await region(page, "primeira").press("Enter");
  await expect(region(page, "primeira").locator("math-field")).toBeFocused();
  await page.keyboard.press("Alt+m");
  const input = region(page, "primeira").getByRole("textbox", { name: "Entrada linear", exact: true });
  const deferred = await input.evaluate((field) => {
    // Hold just the frame requested by finishing the first equation.
    const request = window.requestAnimationFrame;
    const held: FrameRequestCallback[] = [];
    window.requestAnimationFrame = (callback) => held.push(callback);
    try {
      field.dispatchEvent(new KeyboardEvent("keydown", {
        key: "Enter", code: "Enter", ctrlKey: true, bubbles: true, cancelable: true,
      }));
    } finally {
      window.requestAnimationFrame = request;
    }
    (window as Window & { resumeOldFocus?: () => void }).resumeOldFocus = () => {
      for (const callback of held) window.requestAnimationFrame(callback);
    };
    return held.length;
  });
  expect(deferred).toBeGreaterThan(0);
  await expect(input).toHaveCount(0);
  await region(page, "segunda").press("Enter");
  const next = region(page, "segunda").locator("math-field");
  await expect(next).toBeFocused();
  await page.evaluate(async () => {
    (window as Window & { resumeOldFocus?: () => void }).resumeOldFocus?.();
    for (let i = 0; i < 4; i++)
      await new Promise<void>((resolve) => requestAnimationFrame(() => resolve()));
  });
  await expect(next).toBeFocused();
});
