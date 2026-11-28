import { draft } from "./draft";
import { expect, test, type Page } from "@playwright/test";
import { blank, createBlock, type Worksheet } from "../../src/core/model";

const region = (page: Page, id: string) =>
  page.locator(`.editor-paper [data-region="${id}"]`);
const positions = async (page: Page) =>
  (await draft(page)).blocks.map((b) => [b.id, b.x, b.y]);
function memory(offset = 0) {
  const doc = blank();
  doc.blocks = [
    {
      ...createBlock("equation", 100 + offset, 100 + offset),
      id: "eq",
      w: 150,
      kind: "equation" as const,
      label: "Entrada",
      source: "a := 2",
      unit: "",
      precision: 4,
      substitution: false,
    },
    {
      ...createBlock("text", 100 + offset, 210 + offset),
      id: "note",
      w: 150,
      kind: "text" as const,
      text: "Texto selecionável",
      style: "body" as const,
    },
    { ...createBlock("plot", 100 + offset, 300 + offset), id: "plot", w: 260 },
    {
      ...createBlock("text", 600 + offset, 200 + offset),
      id: "other",
      w: 120,
      kind: "text" as const,
      text: "Fora do grupo",
      style: "body" as const,
    },
  ];
  return doc;
}
async function open(page: Page, offset = 0) {
  await page.goto("/");
  await page.getByLabel("Abrir documento MathStruct").setInputFiles({
    name: "selecao.mathstruct",
    mimeType: "application/json",
    buffer: Buffer.from(JSON.stringify(memory(offset))),
  });
  await expect(page.locator(".outline-list button")).toHaveCount(4);
}
async function point(page: Page, x: number, y: number) {
  const b = (await draft(page)).blocks.find((b) => b.id === "eq")!;
  const rect = (await region(page, "eq").boundingBox())!;
  const scale =
    Number(
      await page
        .getByRole("meter", { name: "Zoom atual" })
        .getAttribute("aria-valuenow"),
    ) / 100;
  return { x: rect.x + (x - b.x) * scale, y: rect.y + (y - b.y) * scale };
}
async function rectangle(page: Page, offset = 0, reverse = false) {
  const a = await point(page, 70 + offset, 80 + offset),
    b = await point(page, 390 + offset, 540 + offset);
  await page.mouse.move(reverse ? b.x : a.x, reverse ? b.y : a.y);
  await page.mouse.down();
  await page.mouse.move(reverse ? a.x : b.x, reverse ? a.y : b.y, { steps: 8 });
  await page.mouse.up();
  await expect(page.locator(".editor-paper .block.selected")).toHaveCount(3);
}
async function drag(page: Page, dx: number, dy: number) {
  const box = (await region(page, "eq").locator(".drag").boundingBox())!;
  await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
  await page.mouse.down();
  await page.mouse.move(
    box.x + box.width / 2 + dx,
    box.y + box.height / 2 + dy,
    { steps: 8 },
  );
  await page.mouse.up();
}

test("retângulo, retirar região e arrastar grupo com uma única edição", async ({
  page,
}) => {
  await open(page);
  const before = await positions(page);
  await rectangle(page);
  await region(page, "note").click({ modifiers: ["Shift"] });
  await expect(region(page, "note")).not.toHaveClass(/selected/);
  await drag(page, 41, 27);
  const after = await positions(page);
  for (const index of [0, 2])
    expect(after[index]).toEqual([
      before[index][0],
      Number(before[index][1]) + 41,
      Number(before[index][2]) + 27,
    ]);
  expect(after[1]).toEqual(before[1]);
  expect(after[3]).toEqual(before[3]);
  await page.keyboard.press("Control+z");
  expect(await positions(page)).toEqual(before);
  await expect(
    page.getByRole("button", { name: "Desfazer", exact: true }),
  ).toBeDisabled();
  await page.keyboard.press("Control+Shift+z");
  expect(await positions(page)).toEqual(after);
  await page.keyboard.press("Escape");
  await expect(page.locator(".editor-paper .selected")).toHaveCount(0);
});

test("zoom, rolagem e retângulo invertido usam coordenadas lógicas", async ({
  page,
}) => {
  await open(page, 2400);
  await page
    .locator(".outline-list")
    .getByRole("button", { name: "Entrada", exact: true })
    .click();
  await page.getByRole("button", { name: "Fechar inspetor" }).click();
  await page.keyboard.press("Escape");
  await page.getByRole("button", { name: "Diminuir zoom" }).click();
  await page.getByRole("button", { name: "Diminuir zoom" }).click();
  await expect(page.getByRole("meter", { name: "Zoom atual" })).toHaveText(
    "80%",
  );
  const before = await positions(page);
  await rectangle(page, 2400, true);
  await region(page, "note").click({ modifiers: ["Control"] });
  await drag(page, 32, 24);
  const after = await positions(page);
  for (const index of [0, 2]) {
    expect(Number(after[index][1]) - Number(before[index][1])).toBeCloseTo(
      40,
      3,
    );
    expect(Number(after[index][2]) - Number(before[index][2])).toBeCloseTo(
      30,
      3,
    );
  }
  expect(after[1]).toEqual(before[1]);
  await page.keyboard.press("Control+z");
  expect(await positions(page)).toEqual(before);
  await page.keyboard.press("Control+Shift+z");
  expect(await positions(page)).toEqual(after);
});

test("selecionar tudo, excluir/restaurar grupo e priorizar o editor de texto", async ({
  page,
}) => {
  await open(page);
  const before = await positions(page);
  await page.locator(".free-stage").focus();
  await page.keyboard.press("Control+a");
  await expect(page.locator(".block.selected")).toHaveCount(4);
  await page.keyboard.press("Delete");
  expect((await draft(page)).blocks).toHaveLength(0);
  await page.keyboard.press("Control+z");
  expect(await positions(page)).toEqual(before);
  await page.keyboard.press("Control+Shift+z");
  expect((await draft(page)).blocks).toHaveLength(0);
  await page.keyboard.press("Control+z");
  await region(page, "note").click();
  const text = page.getByRole("textbox", { name: "Conteúdo", exact: true });
  await text.focus();
  await page.keyboard.press("Control+a");
  expect(
    await text.evaluate((el: HTMLTextAreaElement) =>
      el.value.slice(el.selectionStart, el.selectionEnd),
    ),
  ).toBe("Texto selecionável");
  await page.keyboard.press("Delete");
  expect((await draft(page)).blocks).toHaveLength(4);
  await expect(region(page, "eq")).not.toHaveClass(/selected/);
});

test("setas repetidas agrupam um gesto e a grade mantém o deslocamento comum", async ({
  page,
}) => {
  await open(page);
  await rectangle(page);
  await page.getByRole("button", { name: "Alternar grade" }).click();
  await page.locator(".free-stage").focus();
  const before = await positions(page);
  await page.keyboard.down("ArrowRight");
  await page.keyboard.down("ArrowRight");
  await page.keyboard.down("ArrowRight");
  await page.keyboard.up("ArrowRight");
  for (const b of (await draft(page)).blocks.slice(0, 3)) expect(b.x).toBe(103);
  await page.keyboard.press("Control+z");
  expect(await positions(page)).toEqual(before);
  await page.keyboard.press("Control+Shift+z");
  await drag(page, 12, 12);
  const moved = (await draft(page)).blocks;
  expect(moved[0].x - 103).toBe(moved[1].x - 103);
  expect(moved[1].x - 103).toBe(moved[2].x - 103);
  expect(moved[3].x).toBe(600);
});

test("recorte/colagem usa o grupo e preserva vínculos internos com novos IDs", async ({
  page,
}) => {
  await open(page);
  const linkedDoc = memory();
  linkedDoc.blocks.push({
    ...createBlock("summary", 600, 300),
    id: "link",
    kind: "summary",
    target: "eq",
  });
  await page.getByLabel("Abrir documento MathStruct").setInputFiles({
    name: "vinculo.mathstruct",
    mimeType: "application/json",
    buffer: Buffer.from(JSON.stringify(linkedDoc)),
  });
  await rectangle(page);
  await region(page, "link").click({ modifiers: ["Shift"] });
  // Real clipboard event path, without depending on OS clipboard permissions.
  const data = await page.evaluate(() => {
    const clipboardData = new DataTransfer();
    window.dispatchEvent(
      new ClipboardEvent("cut", { clipboardData, cancelable: true }),
    );
    return clipboardData.getData("application/x-mathstruct-regions+json");
  });
  expect(JSON.parse(data).blocks).toHaveLength(4);
  expect((await draft(page)).blocks.map((b) => b.id)).toEqual(["other"]);
  await page.keyboard.press("Control+z");
  await page.evaluate((data) => {
    const clipboardData = new DataTransfer();
    clipboardData.setData("application/x-mathstruct-regions+json", data);
    window.dispatchEvent(
      new ClipboardEvent("paste", { clipboardData, cancelable: true }),
    );
  }, data);
  const doc = await draft(page);
  expect(doc.blocks).toHaveLength(9);
  expect(new Set(doc.blocks.map((b) => b.id)).size).toBe(9);
  expect(doc.blocks.slice(5).map((b) => [b.x, b.y])).toEqual([
    [116, 116],
    [116, 226],
    [116, 316],
    [616, 316],
  ]);
  expect(doc.blocks[8]).toMatchObject({
    kind: "summary",
    target: doc.blocks[5].id,
  });
  await page.keyboard.press("Control+z");
  expect((await draft(page)).blocks).toHaveLength(5);
});

test("Esc cancela prévia de arraste sem editar e o texto da folha continua selecionável", async ({
  page,
}) => {
  await open(page);
  await rectangle(page);
  const before = await positions(page);
  const box = (await region(page, "eq").locator(".drag").boundingBox())!;
  await page.mouse.move(box.x + 8, box.y + 8);
  await page.mouse.down();
  await page.mouse.move(box.x + 80, box.y + 40, { steps: 4 });
  await page.keyboard.press("Escape");
  await page.mouse.up();
  expect(await positions(page)).toEqual(before);
  await expect(page.locator(".block.selected")).toHaveCount(0);
  const note = (await region(page, "note").locator(".note").boundingBox())!;
  await page.mouse.move(note.x + 1, note.y + 10);
  await page.mouse.down();
  await page.mouse.move(note.x + 80, note.y + 10, { steps: 8 });
  await page.mouse.up();
  expect(
    await page.evaluate(() => window.getSelection()?.toString()),
  ).toContain("Texto");
  expect(await positions(page)).toEqual(before);
});

test("a seleção interna da matemática tem prioridade sobre atalhos de regiões", async ({
  page,
}) => {
  await open(page);
  const before = await positions(page);
  await region(page, "eq").dblclick();
  const field = page.locator("math-field");
  await expect(field).toBeVisible();
  await field.focus();
  await page.keyboard.press("Control+a");
  await page.keyboard.press("Backspace");
  expect(
    await field.evaluate((el) => (el as HTMLElement & { value: string }).value),
  ).toBe("");
  expect(await positions(page)).toEqual(before);
  await expect(page.locator(".block.selected")).toHaveCount(1);
  await page.getByRole("button", { name: "Cancelar", exact: true }).click();
  expect(await positions(page)).toEqual(before);
});

test("na vista Páginas, selecionar tudo também inclui regiões em outras páginas", async ({
  page,
}) => {
  await open(page);
  const doc = memory();
  doc.print.breaks.push({ id: "second-page", name: "Segunda", startY: 1123 });
  doc.blocks.push({ ...createBlock("text", 50, 1300), id: "second-note" });
  await page.getByLabel("Abrir documento MathStruct").setInputFiles({
    name: "paginas.mathstruct",
    mimeType: "application/json",
    buffer: Buffer.from(JSON.stringify(doc)),
  });
  await page.getByRole("button", { name: "Páginas", exact: true }).click();
  const before = await draft(page);
  await region(page, "eq").focus();
  await page.keyboard.press("Control+a");
  await expect(page.getByLabel("Seleção de regiões")).toContainText("5 região");
  await page.keyboard.press("Delete");
  expect((await draft(page)).blocks).toHaveLength(0);
  await page.keyboard.press("Control+z");
  expect((await draft(page)).blocks).toEqual(before.blocks);
});

test("retângulo parcial e aditivo não alteram o documento nem o histórico", async ({
  page,
}) => {
  await open(page);
  const before = await positions(page);
  const start = await point(page, 265, 190),
    end = await point(page, 248, 220);
  await page.mouse.move(start.x, start.y);
  await page.mouse.down();
  await page.mouse.move(end.x, end.y, { steps: 4 });
  await page.mouse.up();
  await expect(region(page, "note")).toHaveClass(/selected/);
  await expect(page.locator(".block.selected")).toHaveCount(1);
  const a = await point(page, 70, 80),
    b = await point(page, 260, 180);
  await page.keyboard.down("Shift");
  await page.mouse.move(a.x, a.y);
  await page.mouse.down();
  await page.mouse.move(b.x, b.y, { steps: 4 });
  await page.mouse.up();
  await page.keyboard.up("Shift");
  await expect(page.locator(".block.selected")).toHaveCount(2);
  await expect(
    page.getByRole("button", { name: "Desfazer", exact: true }),
  ).toBeDisabled();
  expect(await positions(page)).toEqual(before);
});

test("arraste de grupo acompanha a rolagem automática sem perder a captura", async ({
  page,
}) => {
  await open(page);
  await rectangle(page);
  const before = await draft(page);
  const box = (await region(page, "eq").locator(".drag").boundingBox())!;
  const stage = page.locator(".free-stage");
  const edge = (await stage.boundingBox())!;
  await page.mouse.move(box.x + 7, box.y + 7);
  await page.mouse.down();
  await page.mouse.move(box.x + 47, edge.y + edge.height - 8, { steps: 5 });
  await expect
    .poll(() => stage.evaluate((el) => el.scrollTop))
    .toBeGreaterThan(100);
  await page.mouse.up();
  const after = await draft(page);
  const delta = {
    x: after.blocks[0].x - before.blocks[0].x,
    y: after.blocks[0].y - before.blocks[0].y,
  };
  for (const index of [1, 2]) {
    expect(after.blocks[index].x - before.blocks[index].x).toBeCloseTo(
      delta.x,
      5,
    );
    expect(after.blocks[index].y - before.blocks[index].y).toBeCloseTo(
      delta.y,
      5,
    );
  }
  expect(after.blocks[3]).toEqual(before.blocks[3]);
  await page.keyboard.press("Control+z");
  expect((await draft(page)).blocks).toEqual(before.blocks);
});
