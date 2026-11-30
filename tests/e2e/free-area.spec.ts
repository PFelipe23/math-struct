import { draft } from "./draft";
import { expect, test, type Locator, type Page } from "@playwright/test";
import { readFile } from "node:fs/promises";
import { deserialize } from "../../src/core/file";
import { blank, createBlock } from "../../src/core/model";

const stage = (page: Page) => page.locator(".free-stage");
const navigator = (page: Page) => page.locator(".outline-list");

async function newFile(page: Page) {
  await page.getByRole("button", { name: "Arquivo", exact: true }).click();
  await page.getByRole("button", { name: "Novo documento" }).click();
  await expect(
    page.getByRole("button", { name: "Área livre" }),
  ).toHaveAttribute("aria-pressed", "true");
  await expect(stage(page).locator(".block")).toHaveCount(0);
}

async function importFile(page: Page, data: Buffer) {
  await page.getByLabel("Abrir documento MathStruct").setInputFiles({
    name: "ensaio.mathstruct",
    mimeType: "application/json",
    buffer: data,
  });
}

// Scrolling into empty space extends the native scrollbar in successive frames.
async function scrollTo(page: Page, x: number, y: number) {
  await expect
    .poll(
      () =>
        stage(page).evaluate(
          (el, p) => {
            el.scrollTo(p.x, p.y);
            return [el.scrollLeft, el.scrollTop];
          },
          { x, y },
        ),
      { intervals: [30, 50, 100] },
    )
    .toEqual([x, y]);
}

async function markAt(page: Page, x: number, y: number, zoom = 1) {
  const p = await stage(page).evaluate(
    (el, { x, y, zoom }) => {
      const rect = el.getBoundingClientRect();
      return {
        x: rect.left + (x + 32) * zoom - el.scrollLeft,
        y: rect.top + (y + 32) * zoom - el.scrollTop,
      };
    },
    { x, y, zoom },
  );
  await page.mouse.click(p.x, p.y);
  await expect(stage(page).locator(".insertion")).toBeInViewport();
}

async function drag(page: Page, handle: Locator, dx: number, dy: number) {
  const rect = (await handle.boundingBox())!;
  const x = rect.x + rect.width / 2,
    y = rect.y + rect.height / 2;
  await page.mouse.move(x, y);
  await page.mouse.down();
  await page.mouse.move(x + dx, y + dy, { steps: 5 });
  await page.mouse.up();
}

test("marca, move e alarga além do A4 com zoom, salva e reabre nas coordenadas originais", async ({
  page,
}) => {
  await page.goto("/");
  const sidebar = (await page.locator(".sidebar").boundingBox())!;
  expect(sidebar.width).toBeLessThan(page.viewportSize()!.width / 3);
  await newFile(page);
  for (let i = 0; i < 2; i++)
    await page.getByRole("button", { name: "Aumentar zoom" }).click();
  await markAt(page, 128, 88, 1.2);
  await page.keyboard.type("7");
  await page.getByRole("button", { name: "Entrada linear" }).click();
  const input = page.getByLabel("Entrada linear", { exact: true });
  await expect(input).toHaveValue("7");
  await input.fill("a := 4");
  await page.getByRole("button", { name: "Aplicar", exact: true }).click();
  const eq = stage(page).locator(".b-equation");
  await expect(eq).toHaveAttribute("class", /selected/);
  await drag(page, eq.getByRole("button", { name: /Mover/ }), 72, 48);

  await scrollTo(page, 1300, 0);
  await markAt(page, 1168, 228, 1.2);
  await page.getByRole("button", { name: "Inserir gráfico" }).click();
  await page.getByLabel("Descrição", { exact: true }).fill("Curva de a");
  await page.getByLabel("Função do gráfico").fill("a * x");
  const plot = stage(page).locator(".b-plot");
  const axis = await plot.getByRole("img").getAttribute("aria-label");
  expect(axis).toMatch(/4/);
  await scrollTo(page, 1760, 0);
  await drag(page, plot.getByRole("button", { name: /Redimensionar/ }), 336, 0);

  await scrollTo(page, 0, 2500);
  await markAt(page, 138, 2448, 1.2);
  await page.getByRole("button", { name: "Inserir texto" }).click();
  await page
    .getByRole("textbox", { name: "Conteúdo", exact: true })
    .fill("Nota abaixo da segunda folha");
  const wait = page.waitForEvent("download");
  await page.getByRole("button", { name: "Salvar", exact: true }).click();
  const bytes = await readFile((await (await wait).path())!);
  const saved = deserialize(bytes.toString("utf8"));
  expect(saved.print.breaks).toHaveLength(1);
  const [formula, chart, note] = saved.blocks;
  for (const [b, x, y] of [
    [formula, 188, 128],
    [chart, 1168, 228],
    [note, 138, 2448],
  ] as const) {
    expect(b.x).toBeCloseTo(x, 2);
    expect(b.y).toBeCloseTo(y, 2);
  }
  expect(chart.w).toBeCloseTo(850, 2);

  await newFile(page);
  await importFile(page, bytes);
  await expect(navigator(page).locator("button")).toHaveCount(3);
  for (const b of [note, chart, formula]) {
    const name =
      b.label ||
      (b.kind === "equation" ? b.source : b.kind === "text" ? b.text : "");
    await navigator(page).getByRole("button", { name, exact: true }).click();
    await expect(
      stage(page).locator('[data-region="' + b.id + '"]'),
    ).toBeInViewport();
  }
  await expect(eq.locator(".formula-line")).toHaveAttribute(
    "aria-label",
    / = 4$/,
  );
  await navigator(page).getByRole("button", { name: "Curva de a" }).click();
  await expect(plot.getByRole("img")).toHaveAttribute("aria-label", axis!);
  expect((await draft(page)).blocks).toEqual(saved.blocks);
});

test("contornos revelam regiões vazias e o foco determina onde a digitação começa", async ({
  page,
}) => {
  const doc = blank();
  doc.blocks = [
    {
      ...createBlock("text", 64, 2400),
      kind: "text",
      w: 150,
      style: "body",
      text: "Primeira nota",
    },
    {
      ...createBlock("text", 384, 2400),
      kind: "text",
      w: 150,
      style: "body",
      text: "Segunda nota",
    },
    {
      ...createBlock("text", 64, 2480),
      kind: "text",
      w: 150,
      style: "body",
      text: "",
    },
  ];
  await page.goto("/");
  await importFile(page, Buffer.from(JSON.stringify(doc)));
  await navigator(page).getByRole("button", { name: "Primeira nota" }).click();
  const outlines = page.getByRole("button", {
    name: "Alternar contornos das regiões",
  });
  await outlines.click();
  const empty = stage(page).locator('[data-region="' + doc.blocks[2].id + '"]');
  await expect(empty).toBeInViewport();
  await expect(empty).toHaveCSS("outline-style", "dashed");

  await markAt(page, 260, 2410);
  const name = page.getByLabel("Nome do arquivo");
  await name.fill("Relatório");
  await name.press("End");
  await name.pressSequentially(" final");
  await expect(name).toHaveValue("Relatório final");
  await expect(page.getByRole("dialog")).toHaveCount(0);
  await expect(stage(page).locator(".b-equation")).toHaveCount(0);
  await markAt(page, 260, 2410);
  await outlines.click();
  await expect(stage(page).locator(".free-body")).toBeFocused();
  await page.keyboard.type("6");
  await page.getByRole("button", { name: "Aplicar", exact: true }).click();
  const saved = await draft(page);
  expect(saved.blocks.at(-1)).toMatchObject({
    kind: "equation",
    source: "6",
    x: 260,
    y: 2410,
  });
  await page.emulateMedia({ media: "print" });
  const pages = page.locator(".print-pages");
  await expect(pages.locator(".block")).toHaveCount(4);
  const before = await pages.innerHTML();
  await page.emulateMedia({ media: "screen" });
  await outlines.click();
  expect(await draft(page)).toEqual(saved);
  await page.emulateMedia({ media: "print" });
  await expect(pages.locator(".block")).toHaveCount(4);
  expect(await pages.innerHTML()).toBe(before);
  await expect(
    pages.locator(".resize, .drag, .insertion, .regions-outlined"),
  ).toHaveCount(0);
});

test("localiza regiões além do limite físico do navegador e conserva vínculos, imagens e foco", async ({
  page,
}) => {
  const doc = blank();
  const x = 86400000.25,
    y = 47200000.75;
  const eq = {
    ...createBlock("equation", 0, 0),
    kind: "equation" as const,
    source: "h := 3",
    unit: "",
    precision: 4,
    substitution: false,
    label: "Origem",
  };
  const link = {
    ...createBlock("summary", x, y),
    kind: "summary" as const,
    target: eq.id,
    label: "Altura vinculada",
  };
  const image = {
    ...createBlock("image", x, y + 150),
    kind: "image" as const,
    src: "sketch:beam",
    height: 90,
    label: "Croqui distante",
  };
  doc.blocks = [eq, link, image];
  await page.goto("/");
  await importFile(page, Buffer.from(JSON.stringify(doc)));
  await expect(stage(page).locator(".block")).toHaveCount(1);
  await navigator(page)
    .getByRole("button", { name: "Altura vinculada" })
    .click();
  const linked = stage(page).locator(".b-summary");
  await expect(linked).toBeInViewport();
  await expect(linked.locator("strong")).toHaveText("3");
  await expect(stage(page).locator(".b-equation")).toHaveCount(0);
  await linked.getByRole("button", { name: "Ir à equação de origem" }).click();
  await expect(stage(page).locator(".b-equation")).toBeInViewport();

  await navigator(page)
    .getByRole("button", { name: "Croqui distante" })
    .click();
  await expect(stage(page).locator(".sketch")).toBeInViewport();
  await page.getByText("Posição e tamanho", { exact: true }).click();
  const width = page.getByLabel("Largura (px)", { exact: true });
  await width.fill("");
  await width.pressSequentially("920.5");
  await width.press("Tab");
  await expect(width).toHaveValue("920.5");
  await page.getByRole("button", { name: "Inserir texto" }).click();
  const added = (await draft(page)).blocks.at(-1)!;
  expect(added.x).toBeCloseTo(x, 0);
  expect(added.y).toBeGreaterThan(y + 150);
  await expect(stage(page).locator(".b-text")).toBeInViewport();
  expect((await draft(page)).print.breaks).toEqual(doc.print.breaks);
});

test("arrastar até a borda rola a área, respeita a grade e permite cancelar", async ({
  page,
}) => {
  await page.goto("/");
  await newFile(page);
  await page.getByRole("button", { name: "Alternar grade" }).click();
  await markAt(page, 107, 83);
  await page.getByRole("button", { name: "Inserir texto" }).click();
  const first = (await draft(page)).blocks[0];
  expect(first).toMatchObject({ x: 104, y: 80 });
  const region = stage(page).locator(".b-text");
  const grip = region.getByRole("button", { name: /Mover/ });
  async function holdAtEdge() {
    const rect = (await grip.boundingBox())!;
    const edge = await stage(page).evaluate(
      (el) => el.getBoundingClientRect().left + el.clientWidth - 3,
    );
    await page.mouse.move(rect.x + 8, rect.y + 8);
    await page.mouse.down();
    await page.mouse.move(edge, rect.y + 43, { steps: 8 });
    await expect
      .poll(() => stage(page).evaluate((el) => el.scrollLeft))
      .toBeGreaterThan(100);
  }
  await holdAtEdge();
  await grip.dispatchEvent("pointercancel", { pointerId: 1 });
  await page.mouse.up();
  expect((await draft(page)).blocks).toEqual([first]);
  await scrollTo(page, 0, 0);
  await holdAtEdge();
  await page.mouse.up();
  const moved = (await draft(page)).blocks[0];
  expect(moved.x).toBeGreaterThan(794);
  expect(moved.x % 8).toBe(0);
  expect(moved.y % 8).toBe(0);
  await page.getByRole("button", { name: "Desfazer", exact: true }).click();
  expect((await draft(page)).blocks).toEqual([first]);
});
