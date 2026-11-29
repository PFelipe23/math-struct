import { expect, test, type Page } from "@playwright/test";
import type { MathfieldElement } from "mathlive";
import { blank, createBlock } from "../../src/core/model";
import { calculate } from "../../src/core/engine";
import { deserialize } from "../../src/core/file";

const region = (page: Page, index: number) =>
  page.locator(`.editor-paper [data-region="eq-${index}"]`);
const linear = (page: Page) =>
  page.getByRole("textbox", { name: "Entrada linear", exact: true });
const list = (page: Page) =>
  page.getByRole("listbox", { name: "Sugestões de matemática" });
const draft = async (page: Page) =>
  deserialize(
    await page.evaluate(
      () => localStorage.getItem("openstruct.mathstruct.v2.draft")!,
    ),
  );

async function open(page: Page, sources: string[]) {
  const doc = blank();
  doc.blocks = sources.map((source, i) => ({
    ...createBlock("equation", 70, 40 + i * 85),
    kind: "equation",
    id: `eq-${i}`,
    label: `Fórmula ${i}`,
    source,
    unit: "",
    precision: 9,
    substitution: false,
  }));
  await page.goto("/");
  await page.getByLabel("Abrir documento MathStruct").setInputFiles({
    name: "sugestoes.mathstruct",
    mimeType: "application/json",
    buffer: Buffer.from(JSON.stringify(doc)),
  });
  await expect
    .poll(async () => (await draft(page)).documentId)
    .toBe(doc.documentId);
}
async function edit(
  page: Page,
  index: number,
  mode: "linear" | "visual" = "linear",
) {
  await page
    .locator(".outline-list")
    .getByRole("button", { name: `Fórmula ${index}`, exact: true })
    .click();
  await region(page, index).press("Enter");
  if (mode === "linear")
    await region(page, index)
      .getByRole("button", { name: "Entrada linear", exact: true })
      .click();
}

test("sugere a redefinição em escopo e omite a definição futura", async ({
  page,
}) => {
  await open(page, [
    "carga := 2 kN",
    "0",
    "carga := 9 kN",
    "0",
    "carga_futura := 15 kN",
  ]);
  for (const [index, expected, absent] of [
    [1, "2 kN", "9 kN"],
    [3, "9 kN", "2 kN"],
  ] as const) {
    await edit(page, index);
    await linear(page).fill("ca");
    const suggestion = list(page).getByRole("option", {
      name: /carga.*Variável/,
    });
    await expect(suggestion).toContainText(expected);
    await expect(suggestion).toHaveAttribute(
      "data-definition",
      `eq-${index - 1}`,
    );
    await expect(list(page)).not.toContainText(absent);
    await expect(list(page)).not.toContainText("carga_futura");
    await linear(page).press("Enter");
    await expect(linear(page)).toHaveValue("carga");
    await linear(page).press("Control+Enter");
  }
});

test("seleciona unidade por teclado e troca só a ocorrência no meio da fórmula", async ({
  page,
}) => {
  await open(page, ["0", "a := 100", "f(altura) := 0"]);
  await edit(page, 0);
  await linear(page).fill("6*@k + 2*@kN");
  await linear(page).evaluate((el) =>
    (el as HTMLInputElement).setSelectionRange(4, 4),
  );
  await linear(page).press("Control+Space");
  const first = await list(page)
    .getByRole("option", { selected: true })
    .innerText();
  await linear(page).press("ArrowDown");
  await expect(
    list(page).getByRole("option", { selected: true }),
  ).not.toHaveText(first);
  for (let i = 0; i < 8; i++) {
    if (
      (
        await list(page).getByRole("option", { selected: true }).innerText()
      ).startsWith("@kN")
    )
      break;
    await linear(page).press("ArrowDown");
  }
  await expect(
    list(page).getByRole("option", { selected: true }),
  ).toContainText("@kN");
  await linear(page).press("Enter");
  await expect(linear(page)).toHaveValue("6*@kN + 2*@kN");
  await linear(page).press("Control+Enter");
  await expect
    .poll(async () => calculate(await draft(page)).get("eq-0")?.display)
    .toBe("8 kN");
  await edit(page, 2);
  await linear(page).fill("f(altura) := al");
  await expect(
    list(page).getByRole("option", { name: /altura.*Parâmetro local/ }),
  ).toBeVisible();
  await linear(page).press("Escape");
  await expect(list(page)).toHaveCount(0);
  await expect(linear(page)).toHaveValue("f(altura) := al");
});

test("consulta ajuda offline, retorna ao mesmo cursor e insere um modelo de função", async ({
  page,
  context,
}) => {
  await open(page, ["0"]);
  await edit(page, 0);
  await context.setOffline(true);
  await linear(page).fill("2 + si + 3");
  await linear(page).evaluate((el) =>
    (el as HTMLInputElement).setSelectionRange(6, 6),
  );
  await linear(page).press("Control+Space");
  await linear(page).press("F1");
  const help = page.getByRole("region", { name: "Seno", exact: true });
  await expect(help).toContainText("sin(ângulo)");
  await expect(help).toContainText("sin(30 deg)");
  await expect(help).toContainText("radianos");
  await page.keyboard.press("Escape");
  await expect(linear(page)).toBeFocused();
  await expect(linear(page)).toHaveValue("2 + si + 3");
  expect(
    await linear(page).evaluate(
      (el) => (el as HTMLInputElement).selectionStart,
    ),
  ).toBe(6);
  await linear(page).press("F1");
  await help.getByRole("button", { name: "Inserir modelo" }).click();
  await expect(linear(page)).toHaveValue("2 + sin(ângulo) + 3");
  expect(
    await linear(page).evaluate((el) => {
      const input = el as HTMLInputElement;
      return input.value.slice(input.selectionStart!, input.selectionEnd!);
    }),
  ).toBe("ângulo");
  await page.keyboard.insertText("30 deg");
  await linear(page).press("Control+Enter");
  await expect
    .poll(async () => calculate(await draft(page)).get("eq-0")?.number)
    .toBeCloseTo(5.5);
  await edit(page, 0);
  await linear(page).fill("zzzz");
  await linear(page).press("Control+Space");
  await expect(
    page.getByRole("status").filter({ hasText: "Nenhuma sugestão encontrada" }),
  ).toBeVisible();
  await linear(page).press("Escape");
  await expect(linear(page)).toHaveValue("zzzz");
});

test("na fração visual insere a função no denominador e preserva operações vizinhas", async ({
  page,
}) => {
  await open(page, ["4 / (si + 2)"]);
  await edit(page, 0, "visual");
  const math = region(page, 0).locator("math-field");
  await math.evaluate((el) => {
    const field = el as MathfieldElement;
    for (let offset = 0; offset <= field.lastOffset; offset++) {
      if (
        ["i", "\\mathit{i}"].includes(field.getElementInfo(offset)?.latex ?? "")
      ) {
        field.position = offset;
        break;
      }
    }
  });
  await math.press("Control+Space");
  await expect(
    list(page).getByRole("option", { name: /sin.*Função nativa/ }),
  ).toBeVisible();
  await math.press("F1");
  await page.getByRole("button", { name: "Inserir exemplo" }).click();
  await math.press("Control+Enter");
  await expect
    .poll(async () => calculate(await draft(page)).get("eq-0")?.number)
    .toBeCloseTo(1.6);
});

test("escreve unidade e preenche o argumento do modelo no editor visual", async ({
  page,
}) => {
  await open(page, ["0", "0"]);
  await edit(page, 0, "visual");
  let math = region(page, 0).locator("math-field");
  await math.press("Control+a");
  await page.keyboard.type("6@k");
  await expect(
    list(page).getByRole("option", { name: /@kN.*Força/ }),
  ).toBeVisible();
  await list(page)
    .getByRole("option", { name: /@kN.*Força/ })
    .click();
  await math.press("Control+Enter");
  await expect
    .poll(async () => calculate(await draft(page)).get("eq-0")?.display)
    .toBe("6 kN");

  await edit(page, 1, "visual");
  math = region(page, 1).locator("math-field");
  await math.press("Control+a");
  await page.keyboard.type("si");
  await expect(
    list(page).getByRole("option", { name: /sin.*Função nativa/ }),
  ).toBeVisible();
  await math.press("Enter");
  await math.evaluate((el) =>
    (el as MathfieldElement).insert(
      "30\\htmlData{ms-role=unit}{\\mathrm{deg}}",
    ),
  );
  await math.press("Control+Enter");
  await expect
    .poll(async () => calculate(await draft(page)).get("eq-1")?.number)
    .toBeCloseTo(0.5);
});
