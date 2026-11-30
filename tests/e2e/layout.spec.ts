import { draft } from "./draft";
import { expect, test, type Page } from "@playwright/test";
import { blank, createBlock, type Worksheet } from "../../src/core/model";

const region = (page: Page, id: string) =>
  page.locator(`.editor-paper [data-region="${id}"]`);
function memory() {
  return {
    ...blank(),
    blocks: [
      {
        ...createBlock("text", 100, 60),
        id: "one",
        w: 120,
        text: "Nota curta",
      },
      {
        ...createBlock("image", 300, 60),
        id: "two",
        w: 90,
        src: "sketch:beam",
        height: 75,
      },
      {
        ...createBlock("text", 520, 60),
        id: "three",
        w: 180,
        text: "Explicação longa que se divide em várias linhas para testar a dimensão real da região e o alinhamento de sua borda inferior.",
      },
    ],
  } as Worksheet;
}
async function open(page: Page, doc = memory()) {
  await page.goto("/");
  await page.getByLabel("Abrir documento MathStruct").setInputFiles({
    name: "organizacao.mathstruct",
    mimeType: "application/json",
    buffer: Buffer.from(JSON.stringify(doc)),
  });
  await expect
    .poll(async () => (await draft(page)).blocks.map((b) => b.id))
    .toEqual(doc.blocks.map((b) => b.id));
}
async function organize(page: Page, select = true) {
  if (select) {
    await page.locator(".free-stage").focus();
    await page.keyboard.press("Control+a");
  }
  await page
    .getByRole("button", { name: "Organizar regiões", exact: true })
    .click();
}
async function command(page: Page, name: string) {
  await page.getByRole("button", { name, exact: true }).click();
  await expect(page.locator(".layout-measure")).toHaveCount(0);
}
const coords = async (page: Page) =>
  (await draft(page)).blocks.map((b) => [b.id, b.x, b.y]);

for (const zoom of [1, 0.7])
  test(`alinha e distribui larguras diferentes com extremos fixos em zoom ${zoom}`, async ({
    page,
  }) => {
    await open(page);
    if (zoom < 1)
      for (let i = 0; i < 3; i++)
        await page.getByRole("button", { name: "Diminuir zoom" }).click();
    await organize(page);
    const original = await coords(page);
    await command(page, "Alinhar à esquerda");
    expect((await draft(page)).blocks.map((b) => b.x)).toEqual([100, 100, 100]);
    await page.keyboard.press("Control+z");
    expect(await coords(page)).toEqual(original);
    await command(page, "Distribuir horizontalmente");
    expect((await draft(page)).blocks.map((b) => b.x)).toEqual([100, 325, 520]);
    await page.keyboard.press("Control+z");
    expect(await coords(page)).toEqual(original);
    await page.keyboard.press("Control+Shift+z");
    expect((await draft(page)).blocks.map((b) => b.x)).toEqual([100, 325, 520]);
  });

test("alinhamento inferior e distribuição vertical usam texto e figuras realmente renderizados", async ({
  page,
}) => {
  const doc = memory();
  doc.blocks[0].y = 60;
  doc.blocks[1].y = 230;
  doc.blocks[2].y = 420;
  await open(page, doc);
  await organize(page);
  await command(page, "Alinhar à base");
  const bottoms = await Promise.all(
    doc.blocks.map(async (b) => {
      const r = (await region(page, b.id).boundingBox())!;
      return r.y + r.height;
    }),
  );
  expect(Math.max(...bottoms) - Math.min(...bottoms)).toBeLessThan(1.1);
  await page.keyboard.press("Control+z");
  await command(page, "Distribuir verticalmente");
  const bounds = await Promise.all(
    doc.blocks.map((b) => region(page, b.id).boundingBox()),
  );
  const gaps = [
    bounds[1]!.y - bounds[0]!.y - bounds[0]!.height,
    bounds[2]!.y - bounds[1]!.y - bounds[1]!.height,
  ];
  expect(Math.abs(gaps[0] - gaps[1])).toBeLessThan(1.1);
  expect((await draft(page)).blocks[0].y).toBe(60);
  expect((await draft(page)).blocks[2].y).toBe(420);
});

function calculation(): Worksheet {
  const doc = blank();
  doc.blocks = [
    {
      ...createBlock("equation", 100, 50),
      id: "definition",
      kind: "equation",
      source: "a := 2",
      unit: "",
      precision: 4,
      substitution: false,
    },
    {
      ...createBlock("text", 100, 120),
      id: "upper",
      kind: "text",
      text: "Linha superior",
      style: "body",
    },
    {
      ...createBlock("equation", 100, 250),
      id: "result",
      kind: "equation",
      source: "b := a+1",
      unit: "",
      precision: 4,
      substitution: false,
    },
  ];
  return doc;
}

test("insere e retira 30 px entre linhas, com prévia e histórico por comando", async ({
  page,
}) => {
  await open(page, calculation());
  await organize(page, false);
  const original = await coords(page);
  await page.getByLabel("Linha Y (px lógicos)", { exact: true }).fill("200");
  await command(page, "Inserir espaço");
  expect((await draft(page)).blocks.map((b) => b.y)).toEqual([50, 120, 280]);
  await command(page, "Retirar espaço…");
  await expect(
    page.getByRole("region", {
      name: "Prévia da retirada de espaço",
      exact: true,
    }),
  ).toBeVisible();
  expect((await draft(page)).blocks[2].y).toBe(280);
  await expect(page.locator('[data-preview-region="result"]')).toBeVisible();
  await page.getByRole("button", { name: "Cancelar retirada" }).click();
  expect((await draft(page)).blocks[2].y).toBe(280);
  await command(page, "Retirar espaço…");
  await page.getByRole("button", { name: "Aplicar retirada" }).click();
  expect(await coords(page)).toEqual(original);
  await page.keyboard.press("Control+z");
  expect((await draft(page)).blocks[2].y).toBe(280);
  await page.keyboard.press("Control+z");
  expect(await coords(page)).toEqual(original);
  await page.keyboard.press("Control+Shift+z");
  expect((await draft(page)).blocks[2].y).toBe(280);
});

test("a retirada avisa sobreposição/ordem, recalcula e desfaz os resultados", async ({
  page,
}) => {
  await open(page, calculation());
  await organize(page, false);
  await page.getByLabel("Linha Y (px lógicos)", { exact: true }).fill("200");
  await page.getByLabel("Espaço (px lógicos)", { exact: true }).fill("225");
  await command(page, "Retirar espaço…");
  const preview = page.getByRole("region", {
    name: "Prévia da retirada de espaço",
    exact: true,
  });
  await expect(preview).toContainText("1 sobreposição");
  await expect(preview).toContainText("ordem de cálculo será alterada");
  await expect(region(page, "result").locator(".formula-line")).toHaveAttribute(
    "aria-label",
    / = 3$/,
  );
  await page.getByRole("button", { name: "Aplicar retirada" }).click();
  await expect(region(page, "result")).toContainText(
    "a ainda não foi definido",
  );
  expect((await draft(page)).blocks[2].y).toBe(25);
  await page.keyboard.press("Control+z");
  await expect(region(page, "result").locator(".formula-line")).toHaveAttribute(
    "aria-label",
    / = 3$/,
  );
  await page.keyboard.press("Control+Shift+z");
  await expect(region(page, "result")).toContainText(
    "a ainda não foi definido",
  );
});

test("comandos explicam mínimos de seleção e rejeitam espaço inválido", async ({
  page,
}) => {
  await open(page);
  await organize(page, false);
  await expect(
    page.getByRole("button", { name: "Alinhar à esquerda", exact: true }),
  ).toBeDisabled();
  await expect(
    page.getByRole("button", { name: "Distribuir horizontalmente" }),
  ).toBeDisabled();
  await page.getByLabel("Espaço (px lógicos)", { exact: true }).fill("-2");
  await command(page, "Inserir espaço");
  await expect(page.getByRole("status")).toContainText("maior que zero");
  await expect(
    page.getByRole("button", { name: "Desfazer", exact: true }),
  ).toBeDisabled();
});

test("réguas físicas e guias reposicionáveis não alteram os dados até alinhar", async ({
  page,
}) => {
  await open(page);
  await organize(page, false);
  const before = await coords(page);
  await page.getByLabel("Mostrar réguas").check();
  await expect(
    page.getByRole("img", { name: "Régua horizontal em px", exact: true }),
  ).toBeVisible();
  await page.getByLabel("Unidade da régua").selectOption("mm");
  await expect(
    page.getByRole("img", { name: "Régua horizontal em mm", exact: true }),
  ).toBeVisible();
  await page
    .getByRole("button", { name: "Adicionar guia vertical", exact: true })
    .click();
  const guide = page.getByRole("separator", {
    name: "Guia vertical",
    exact: true,
  });
  const initial = Number(await guide.getAttribute("aria-valuenow"));
  const rect = (await guide.boundingBox())!;
  await page.mouse.move(rect.x + 3, rect.y + 55);
  await page.mouse.down();
  await page.mouse.move(rect.x + 83, rect.y + 55, { steps: 5 });
  await page.mouse.up();
  await expect(guide).toHaveAttribute("aria-valuenow", String(initial + 80));
  await guide.focus();
  await page.keyboard.press("Shift+ArrowLeft");
  await expect(guide).toHaveAttribute("aria-valuenow", String(initial + 72));
  expect(await coords(page)).toEqual(before);
  await expect(
    page.getByRole("button", { name: "Desfazer", exact: true }),
  ).toBeDisabled();
  await page.locator(".free-stage").focus();
  await page.keyboard.press("Control+a");
  await command(page, "Alinhar à guia vertical");
  expect((await draft(page)).blocks.map((b) => b.x)).toEqual([
    initial + 72,
    initial + 72,
    initial + 72,
  ]);
  await page.keyboard.press("Control+z");
  expect(await coords(page)).toEqual(before);
  await guide.focus();
  await page.keyboard.press("Delete");
  await expect(guide).toHaveCount(0);
  expect((await draft(page)).blocks).toHaveLength(3);
});

test("alinhar recalcula a ordem espacial e desfazer/refazer restaura os valores", async ({
  page,
}) => {
  const doc = calculation();
  doc.blocks = [
    { ...doc.blocks[0], id: "initial", x: 100, y: 50, w: 100 },
    { ...doc.blocks[2], id: "result", x: 250, y: 50, w: 100 },
    {
      ...doc.blocks[0],
      id: "new",
      x: 400,
      y: 50,
      w: 100,
      source: "a := 10",
    } as (typeof doc.blocks)[0],
  ];
  await open(page, doc);
  await expect(region(page, "result").locator(".formula-line")).toHaveAttribute(
    "aria-label",
    / = 3$/,
  );
  await region(page, "initial").click();
  await region(page, "new").click({ modifiers: ["Control"] });
  await page
    .getByRole("button", { name: "Organizar regiões", exact: true })
    .click();
  await command(page, "Alinhar à esquerda");
  await expect(region(page, "result").locator(".formula-line")).toHaveAttribute(
    "aria-label",
    / = 11$/,
  );
  await page.keyboard.press("Control+z");
  await expect(region(page, "result").locator(".formula-line")).toHaveAttribute(
    "aria-label",
    / = 3$/,
  );
  await page.keyboard.press("Control+Shift+z");
  await expect(region(page, "result").locator(".formula-line")).toHaveAttribute(
    "aria-label",
    / = 11$/,
  );
});

test("organiza regiões fora da tela com zoom e rolagem e omite auxiliares na impressão", async ({
  page,
}) => {
  const doc = memory();
  doc.blocks = doc.blocks.map((b) => ({ ...b, x: b.x + 2600, y: b.y + 2100 }));
  await open(page, doc);
  await page.locator(".outline-list button").first().click();
  await page.getByRole("button", { name: "Fechar inspetor" }).click();
  await page.getByRole("button", { name: "Diminuir zoom" }).click();
  await page.getByRole("button", { name: "Diminuir zoom" }).click();
  await organize(page);
  await command(page, "Distribuir horizontalmente");
  expect((await draft(page)).blocks.map((b) => b.x)).toEqual([
    2700, 2925, 3120,
  ]);
  await page.getByLabel("Mostrar réguas").check();
  await page
    .getByRole("button", { name: "Adicionar guia vertical", exact: true })
    .click();
  await page.emulateMedia({ media: "print" });
  await expect(page.locator(".layout-tools")).toBeHidden();
  await expect(page.locator(".layout-overlay").first()).toBeHidden();
  await expect(page.locator(".print-pages .layout-guide")).toHaveCount(0);
});

test("no celular, réguas e guias permanecem sob o navegador lateral", async ({
  page,
}) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await open(page);
  await organize(page, false);
  await page.getByLabel("Mostrar réguas").check();
  await page
    .getByRole("button", { name: "Adicionar guia vertical", exact: true })
    .click();
  const guide = page.getByRole("separator", {
    name: "Guia vertical",
    exact: true,
  });
  const rect = (await guide.boundingBox())!;
  await page
    .getByRole("button", { name: "Alternar navegador", exact: true })
    .click();
  expect(
    await page.evaluate(
      ({ x, y }) => !!document.elementFromPoint(x, y)?.closest(".sidebar"),
      { x: rect.x + 3, y: rect.y + 55 },
    ),
  ).toBe(true);
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(
    390,
  );
});
