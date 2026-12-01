import { expect, test } from "@playwright/test";
import { readFile } from "node:fs/promises";
import type { Summary } from "../../src/core/model";

test("vão, gráfico, unidades, desfazer e reabrir o arquivo baixado", async ({
  page,
}) => {
  await page.goto("/");
  const region = (id: string) =>
    page.locator('.editor-paper [data-region="' + id + '"]');
  await expect(region("beam-summary")).toContainText("54 kN·m");
  await region("span").click();
  const source = page.getByLabel("Expressão", { exact: true });
  await source.fill("L := 8 m");
  await expect(region("beam-summary")).toContainText("96 kN·m");
  await expect(region("beam-plot").getByRole("img")).toHaveAttribute(
    "aria-label",
    /a 8 m.*96 kN·m/,
  );
  await source.fill("L := 1 m + 2 kN");
  await expect(region("beam-summary")).toContainText("Resultado inválido");
  await expect(region("beam-plot").locator("svg.chart")).toHaveCount(0);
  await expect(region("beam-plot")).toContainText("erro");
  await source.fill("L := 600 cm");
  await source.press("Tab");
  await expect(region("beam-summary")).toContainText("54 kN·m");
  await source.fill("L := 8 m");
  await source.press("Tab");
  await page.getByRole("button", { name: "Desfazer", exact: true }).click();
  await expect(region("beam-summary")).toContainText("54 kN·m");
  await page.getByRole("button", { name: "Refazer", exact: true }).click();
  await expect(region("beam-summary")).toContainText("96 kN·m");
  const wait = page.waitForEvent("download");
  await page.getByRole("button", { name: "Salvar", exact: true }).click();
  const file = await wait;
  expect(file.suggestedFilename()).toMatch(/\.mathstruct$/);
  const bytes = await readFile((await file.path())!);
  const contents = JSON.parse(bytes.toString());
  expect(
    contents.blocks.find((b: { id: string }) => b.id === "span").syntax
      .expression,
  ).toBeTruthy();
  await page.getByRole("button", { name: "Arquivo", exact: true }).click();
  await page.getByRole("button", { name: "Novo documento" }).click();
  await expect(page.locator(".editor-paper [data-region]")).toHaveCount(0);
  await page.getByLabel("Abrir documento MathStruct").setInputFiles({
    name: "viga.mathstruct",
    mimeType: "application/json",
    buffer: bytes,
  });
  await expect(region("beam-summary")).toContainText("96 kN·m");
  await page.reload();
  await expect(region("beam-summary")).toContainText("96 kN·m");
});

test("editor visual aplica LaTeX e a função mantém o valor após reabrir a região", async ({
  page,
}) => {
  await page.goto("/");
  const span = page.locator('.editor-paper [data-region="span"]');
  await span.dblclick();
  const mf = page.locator("math-field");
  await expect(mf).toBeVisible();
  await mf.evaluate((el) => {
    (el as HTMLElement & { value: string }).value =
      "L\\coloneq 8\\,\\mathrm{m}";
  });
  await page.getByRole("button", { name: "Aplicar", exact: true }).click();
  await expect(
    page.locator('.editor-paper [data-region="beam-summary"]'),
  ).toContainText("96 kN·m");
  await page
    .locator('.editor-paper [data-region="moment-function"]')
    .dblclick();
  await expect(mf).toBeVisible();
  await page.getByRole("button", { name: "Aplicar", exact: true }).click();
  await expect(
    page.locator('.editor-paper [data-region="beam-plot"] svg.chart'),
  ).toHaveAttribute("aria-label", /96 kN·m/);
});

test("vínculo entre páginas, impressão em A4 e importação inválida", async ({
  page,
}) => {
  const d = JSON.parse(
    await readFile("examples/viga-biapoiada.mathstruct", "utf8"),
  );
  const summary: Summary = {
    id: "cover-link",
    kind: "summary",
    x: 0,
    y: 20,
    w: 330,
    label: "Resultado na capa",
    target: "moment",
  };
  d.pages.unshift({ id: "cover", name: "Capa técnica", blocks: [summary] });
  await page.goto("/");
  const input = page.getByLabel("Abrir documento MathStruct");
  await input.setInputFiles({
    name: "capa.mathstruct",
    mimeType: "application/json",
    buffer: Buffer.from(JSON.stringify(d)),
  });
  await page.getByRole("button", { name: "Páginas", exact: true }).click();
  await expect(page.locator(".editor-paper h1")).toHaveText("Capa técnica");
  await expect(page.locator(".editor-paper .linked")).toContainText("54 kN·m");
  await page
    .locator(".editor-paper")
    .getByRole("button", { name: "Ir à equação de origem" })
    .click();
  await expect(
    page.locator('.editor-paper [data-region="moment"]'),
  ).toHaveClass(/selected/);
  await input.setInputFiles({
    name: "ruim.mathstruct",
    mimeType: "application/json",
    buffer: Buffer.from('{"version":99}'),
  });
  await expect(page.getByRole("status")).toContainText("incompatível");
  await expect(page.locator(".editor-paper h1")).toHaveText("Viga biapoiada");
  await page.evaluate(() => {
    window.print = () => document.body.setAttribute("data-printed", "yes");
  });
  await page.getByRole("button", { name: "Exportar PDF" }).click();
  await page.getByRole("button", { name: "Imprimir ou salvar PDF" }).click();
  await expect(page.locator("body")).toHaveAttribute("data-printed", "yes");
  await page.emulateMedia({ media: "print" });
  await expect(page.locator(".app-header")).toBeHidden();
  await expect(
    page.locator(".print-pages .b-equation math mfrac").first(),
  ).toBeVisible();
  await expect(
    page.locator('.print-pages [data-region="moment"] math').last(),
  ).toContainText("54");
  await expect(
    page
      .locator('.print-pages [data-region="span"] math mo')
      .filter({ hasText: ":=" }),
  ).toBeVisible();
  const pdf = await page.pdf({
    preferCSSPageSize: true,
    printBackground: true,
  });
  const content = pdf.toString("latin1");
  expect(content.match(/\/Type\s*\/Page\b/g)).toHaveLength(2);
  expect(content).toMatch(
    /\/MediaBox\s*\[\s*0\s+0\s+59[45](?:\.\d+)?\s+84[12]/,
  );
});

test("adiciona texto, imagem e equação, move na grade e recupera pelo histórico", async ({
  page,
}) => {
  await page.goto("/");
  await page.getByRole("button", { name: "Arquivo", exact: true }).click();
  await page.getByRole("button", { name: "Novo documento" }).click();
  await page
    .getByRole("button", { name: "Inserir texto", exact: true })
    .click();
  await page
    .getByRole("textbox", { name: "Conteúdo", exact: true })
    .fill("Hipótese de projeto");
  const first = page.locator(".editor-paper .b-text");
  await expect(first).toHaveText("Hipótese de projeto");
  const handle = first.getByRole("button", { name: /Mover/ });
  const pos = (await handle.boundingBox())!;
  const before = await first.getAttribute("style");
  await page.mouse.move(pos.x + 5, pos.y + 8);
  await page.mouse.down();
  await page.mouse.move(pos.x + 58, pos.y + 58, { steps: 5 });
  await page.mouse.up();
  expect(await first.getAttribute("style")).not.toBe(before);
  await page.getByRole("button", { name: "Excluir região" }).click();
  await expect(first).toHaveCount(0);
  await page.getByRole("button", { name: "Desfazer", exact: true }).click();
  await expect(first).toHaveText("Hipótese de projeto");
  await page.getByLabel("Carregar imagem").setInputFiles({
    name: "pixel.png",
    mimeType: "image/png",
    buffer: Buffer.from(
      "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAusB9Wl6tGQAAAAASUVORK5CYII=",
      "base64",
    ),
  });
  await expect(page.locator(".editor-paper .b-image img")).toBeVisible();
  await page
    .getByRole("button", { name: "Inserir equação", exact: true })
    .click();
  await page
    .getByRole("button", { name: "Entrada linear", exact: true })
    .click();
  await page.getByLabel("Entrada linear", { exact: true }).fill("a := 5^2");
  await page.getByRole("button", { name: "Aplicar", exact: true }).click();
  await expect(page.locator(".inspector .result-card")).toContainText("25");
});

test("abre v1, edita fora do A4 e conserva a memória ao rejeitar uma versão futura", async ({
  page,
}) => {
  const path = "tests/fixtures/v1-duas-paginas.mathstruct";
  const original = await readFile(path, "utf8");
  await page.goto("/");
  const input = page.getByLabel("Abrir documento MathStruct");
  const editor = page.locator(".editor-paper");
  const second = page.getByRole("button", { name: /Conferência 02/ });
  let downloads = 0;
  page.on("download", () => {
    downloads++;
  });
  await input.setInputFiles(path);
  await page.getByRole("button", { name: "Páginas", exact: true }).click();
  await expect(editor.locator("h1")).toHaveText("Dados de entrada");
  await second.click();
  await expect(editor.locator(".linked")).toContainText("12 kN");
  await expect(editor.locator('[data-region="dobro"]')).toHaveCSS("top", "0px");
  await editor.getByRole("button", { name: "Ir à equação de origem" }).click();
  await expect(editor.locator('[data-region="forca"]')).toHaveClass(/selected/);
  await second.click();
  await editor.locator('[data-region="dobro"]').click();
  await page.getByText("Posição e tamanho", { exact: true }).click();
  await page.getByLabel("X (px)", { exact: true }).fill("2450.25");
  await page.getByLabel("Y (px)", { exact: true }).fill("3270.75");
  await page.getByLabel("Descrição", { exact: true }).fill("Dobro revisado");
  await input.setInputFiles({
    name: "futuro.mathstruct",
    mimeType: "application/json",
    buffer: Buffer.from(
      JSON.stringify({ format: "openstruct.mathstruct", version: 3 }),
    ),
  });
  await expect(page.getByRole("status")).toContainText("Versão 3");
  await expect(page.getByRole("status")).toContainText("Atualize o MathStruct");
  await expect(page.getByLabel("Descrição", { exact: true })).toHaveValue(
    "Dobro revisado",
  );
  await expect(page.getByRole("dialog")).toHaveCount(0);
  expect(downloads).toBe(0);

  let previousSave: string | undefined;
  for (let i = 0; i < 2; i++) {
    const download = page.waitForEvent("download");
    await page.getByRole("button", { name: "Salvar", exact: true }).click();
    const bytes = await readFile((await (await download).path())!);
    const file = JSON.parse(bytes.toString());
    expect(file.version).toBe(2);
    expect(file.print.breaks).toEqual([
      { id: "dados", name: "Dados de entrada", startY: 0 },
      { id: "conferencia", name: "Conferência", startY: 1123 },
    ]);
    expect(file.blocks.find((b: { id: string }) => b.id === "forca")).toMatchObject({ x: 32.5, y: 800.25 });
    expect(file.blocks.find((b: { id: string }) => b.id === "vinculo")).toMatchObject({
      x: 40.5, y: 1123 + 120, target: "forca",
    });
    expect(
      file.blocks.find((b: { id: string }) => b.id === "dobro"),
    ).toMatchObject({
      x: 2450.25,
      y: 3270.75,
      label: "Dobro revisado",
    });
    if (previousSave !== undefined) expect(bytes.toString()).toBe(previousSave);
    previousSave = bytes.toString();
    await page.getByRole("button", { name: "Arquivo", exact: true }).click();
    await page.getByRole("button", { name: "Novo documento" }).click();
    await expect(editor.locator("[data-region]")).toHaveCount(0);
    await input.setInputFiles({
      name: "salvo.mathstruct",
      mimeType: "application/json",
      buffer: bytes,
    });
    await page.getByRole("button", { name: "Páginas", exact: true }).click();
    await expect(editor.locator("h1")).toHaveText("Dados de entrada");
    await second.click();
    await expect(editor.locator(".linked")).toContainText("12 kN");
    await expect(
      editor.locator('[data-region="dobro"] [role="math"]').first(),
    ).toHaveAttribute("aria-label", /24 kN/);
  }
  expect(await readFile(path, "utf8")).toBe(original);
});

test("recupera o rascunho da v0.1 e passa a recuperar a revisão v2", async ({
  page,
}) => {
  const original = await readFile(
    "tests/fixtures/v1-duas-paginas.mathstruct",
    "utf8",
  );
  const oldKey = "openstruct.mathstruct.v1.draft";
  await page.addInitScript(
    ({ key, data }) => {
      if (localStorage.getItem(key) === null) localStorage.setItem(key, data);
    },
    { key: oldKey, data: original },
  );
  await page.goto("/");
  await page.getByRole("button", { name: "Páginas", exact: true }).click();
  await expect(page.locator(".editor-paper h1")).toHaveText("Dados de entrada");
  await page.getByRole("button", { name: /Dados de entrada 01/ }).click();
  await page.getByLabel("Título da página").fill("Entradas revisadas");
  await expect(page.locator(".editor-paper h1")).toHaveText(
    "Entradas revisadas",
  );
  await expect(page.locator(".draft-status")).toHaveText(
    "Rascunho salvo neste dispositivo",
  );
  await page.reload();
  await page.getByRole("button", { name: "Páginas", exact: true }).click();
  await expect(page.locator(".editor-paper h1")).toHaveText(
    "Entradas revisadas",
  );
  expect(await page.evaluate((key) => localStorage.getItem(key), oldKey)).toBe(
    original,
  );
});

test("inserir, reordenar e excluir páginas conserva posições locais e o histórico", async ({
  page,
}) => {
  await page.goto("/");
  const input = page.getByLabel("Abrir documento MathStruct");
  await input.setInputFiles("tests/fixtures/v1-duas-paginas.mathstruct");
  const editor = page.locator(".editor-paper");
  await page.getByRole("button", { name: "Páginas", exact: true }).click();
  await expect(editor.locator("h1")).toHaveText("Dados de entrada");
  await page.getByRole("button", { name: "Nova página" }).click();
  await page.getByLabel("Título da página").fill("Fechamento");
  await page.getByRole("button", { name: "Inserir texto" }).click();
  await page
    .getByRole("textbox", { name: "Conteúdo", exact: true })
    .fill("Fim do ensaio");
  await page.getByText("Posição e tamanho", { exact: true }).click();
  await expect(page.getByLabel("Y (px)", { exact: true })).toHaveValue("2246");
  await expect(editor.locator(".b-text")).toHaveCSS("top", "0px");
  await page.getByRole("button", { name: /Fechamento 03/ }).click();
  await page.getByRole("button", { name: "Subir página" }).click();
  await expect(
    page.getByRole("button", { name: /Fechamento 02/ }),
  ).toBeVisible();
  await expect(editor.locator(".b-text")).toHaveCSS("top", "0px");
  await page.getByRole("button", { name: /Conferência 03/ }).click();
  await expect(editor.locator(".linked")).toContainText("12 kN");
  await page.getByRole("button", { name: /Fechamento 02/ }).click();
  await page.getByRole("button", { name: "Excluir página" }).click();
  await expect(
    page.getByRole("button", { name: /Conferência 02/ }),
  ).toBeVisible();
  await page.getByRole("button", { name: "Desfazer", exact: true }).click();
  await page.getByRole("button", { name: /Fechamento 02/ }).click();
  await expect(editor.locator(".b-text")).toHaveText("Fim do ensaio");
});

test("recusa uma quebra além da precisão disponível sem alterar a memória", async ({
  page,
}) => {
  await page.goto("/");
  await page.getByLabel("Abrir documento MathStruct").setInputFiles({
    name: "distante.mathstruct",
    mimeType: "application/json",
    buffer: Buffer.from(
      JSON.stringify({
        format: "openstruct.mathstruct",
        version: 2,
        title: "Distante",
        blocks: [
          {
            kind: "text",
            id: "n",
            label: "",
            text: "Nota",
            style: "body",
            w: 150,
            x: 0,
            y: Number.MAX_SAFE_INTEGER,
          },
        ],
        print: {
          paper: "A4",
          orientation: "portrait",
          breaks: [{ id: "p", name: "Ensaio distante", startY: 0 }],
        },
      }),
    ),
  });
  await page.getByRole("button", { name: "Páginas", exact: true }).click();
  await expect(page.locator(".editor-paper h1")).toHaveText("Ensaio distante");
  await page.getByRole("button", { name: "Nova página" }).click();
  await expect(page.getByRole("status")).toContainText(
    "precisão das coordenadas",
  );
  await expect(page.locator(".page-list button")).toHaveCount(1);
  await expect(page.locator('.editor-paper [data-region="n"]')).toHaveText(
    "Nota",
  );
});

test("oscilador funciona offline com largura de celular", async ({
  page,
  context,
}) => {
  const outside: string[] = [];
  page.on("request", (req) => {
    if (
      /^https?:/.test(req.url()) &&
      !req.url().startsWith("http://127.0.0.1:1420")
    )
      outside.push(req.url());
  });
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/");
  await page.getByRole("button", { name: "Alternar navegador" }).click();
  await page
    .getByRole("button", { name: "Oscilador amortecido", exact: true })
    .click();
  await expect(page).toHaveTitle("Oscilador amortecido · MathStruct");
  await expect(page.locator(".status")).toContainText("Cálculos atualizados");
  await context.setOffline(true);
  await expect(page.locator(".editor-paper .chart")).toHaveAttribute(
    "aria-label",
    /mm/,
  );
  expect(
    await page.evaluate(() => document.documentElement.scrollWidth),
  ).toBeLessThanOrEqual(390);
  expect(outside).toEqual([]);
});
