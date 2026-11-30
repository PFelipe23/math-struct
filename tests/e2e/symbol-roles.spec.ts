import { readFile } from "node:fs/promises";
import { expect, test, type Page } from "@playwright/test";
import type { MathfieldElement } from "mathlive";
import { blank, createBlock, type Worksheet } from "../../src/core/model";
import { deserialize } from "../../src/core/file";
import { calculate } from "../../src/core/engine";
import { formulaSyntax } from "../../src/core/syntax";
import { draft } from "./draft";
const region = (page: Page, id: string) =>
  page.locator(`.editor-paper [data-region="${id}"]`);
const button = (page: Page, name: string) =>
  page.getByRole("button", { name, exact: true });
function memory(
  sources = [
    "m := 3",
    "2*m",
    "6*@m",
    "2*$m",
    "N := 2",
    "L := 3",
    "N + L + pi",
    "F := 2",
    "f := 3",
    "F + f",
  ],
): Worksheet {
  const doc = blank();
  doc.blocks = sources.map((source, i) => ({
    ...createBlock("equation", 50, i * 100 + 30),
    kind: "equation",
    id: "r" + i,
    label: "Região " + i,
    source,
    precision: 10,
    unit: "",
    substitution: false,
  }));
  return doc;
}
async function open(page: Page, doc = memory()) {
  await page.goto("/");
  await page.getByLabel("Abrir documento MathStruct").setInputFiles({
    name: "simbolos.mathstruct",
    mimeType: "application/json",
    buffer: Buffer.from(JSON.stringify(doc)),
  });
  await expect
    .poll(async () => (await draft(page)).documentId)
    .toBe(doc.documentId);
  return doc;
}
async function choose(page: Page, i: number) {
  await page
    .locator(".outline-list")
    .getByRole("button", { name: "Região " + i, exact: true })
    .click();
  await expect(region(page, "r" + i)).toHaveClass(/selected/);
}
async function saved(page: Page) {
  const download = page.waitForEvent("download");
  await button(page, "Salvar").click();
  return readFile((await (await download).path())!, "utf8");
}

test("m variável e metro explícito permanecem distintos ao editar, formatar e reabrir", async ({
  page,
}) => {
  await open(page);
  for (const i of [1, 2, 3]) {
    await choose(page, i);
    const b = region(page, "r" + i);
    await b.press("Enter");
    const math = b.locator("math-field");
    const original = (await draft(page)).blocks[i];
    if (original.kind !== "equation") throw Error("Equação");
    const latex = await math.evaluate((el) =>
      (el as MathfieldElement).getValue(),
    );
    if (i !== 1) expect(latex).toContain("ms-role=");
    await math.evaluate((el) => {
      const mf = el as MathfieldElement;
      mf.executeCommand("selectAll");
      mf.applyStyle({ variantStyle: "bold" });
      mf.dispatchEvent(
        new InputEvent("input", { bubbles: true, composed: true }),
      );
    });
    await b
      .getByRole("button", { name: "Entrada linear", exact: true })
      .click();
    const linear = b.getByRole("textbox", {
      name: "Entrada linear",
      exact: true,
    });
    expect(formulaSyntax(await linear.inputValue())).toEqual(
      formulaSyntax(original.source),
    );
    await linear.press("Control+Enter");
    await expect(b.locator('[role="math"]').first()).toHaveAttribute(
      "aria-description",
      i === 2 ? /Unidade.*explícita/ : /Variável/,
    );
  }
  const doc = deserialize(await saved(page));
  const r = calculate(doc);
  expect(r.get("r1")).toMatchObject({ number: 6, unit: "" });
  expect(r.get("r2")).toMatchObject({ number: 6, unit: "m" });
  expect(r.get("r3")).toMatchObject({ number: 6, unit: "" });
  await page.reload();
  await expect
    .poll(async () => calculate(await draft(page)).get("r3")?.number)
    .toBe(6);
  await choose(page, 2);
  await expect(page.locator(".symbol-inspection")).toContainText(
    "m — Unidade · explícita",
  );
});

test("a escolha de papel troca só uma ocorrência e tem indicação textual nos dois modos", async ({
  page,
}) => {
  await open(page, memory(["m := 3", "2*m + 4*@m"]));
  await choose(page, 1);
  const b = region(page, "r1");
  await b.press("Enter");
  await b.getByText("Papéis dos símbolos", { exact: true }).click();
  await b
    .getByRole("combobox", { name: "Ocorrência na expressão", exact: true })
    .selectOption("1");
  await b
    .getByRole("combobox", { name: "Papel do símbolo", exact: true })
    .selectOption("variable");
  await expect(b.locator(".symbol-meanings")).toContainText(
    "m — Variável · explícita",
  );
  await b.locator("math-field").press("Control+z");
  await expect(b.locator(".symbol-meanings")).toContainText(
    "m — Unidade · explícita",
  );
  await b.locator("math-field").press("Control+Shift+z");
  await expect(b.locator(".symbol-meanings")).toContainText(
    "m — Variável · explícita",
  );
  await b.getByRole("button", { name: "Entrada linear", exact: true }).click();
  const input = b.getByRole("textbox", { name: "Entrada linear", exact: true });
  expect(formulaSyntax(await input.inputValue())).toEqual(
    formulaSyntax("2*m + 4*$m"),
  );
  await input.press("Control+Enter");
  await expect(page.locator(".result-card")).toContainText("18");
  await button(page, "Desfazer").click();
  await expect(page.locator(".inspector .error")).toContainText(
    "incompatíveis",
  );
  await button(page, "Refazer").click();
  await expect(page.locator(".result-card")).toContainText("18");
});

test("consulta N, L, pi e as origens de F/f depois de mudar a apresentação", async ({
  page,
}) => {
  await open(page);
  await choose(page, 6);
  const symbols = page.locator(".symbol-inspection");
  await expect(symbols).toContainText("N — Variável");
  await expect(symbols).toContainText("L — Variável");
  await expect(symbols).toContainText("π (pi) — Constante");
  await symbols
    .getByRole("button", { name: "Ver origem de N", exact: true })
    .click();
  await expect(region(page, "r4")).toHaveClass(/selected/);
  await choose(page, 7);
  await page.getByText("Apresentação matemática", { exact: true }).click();
  await page
    .getByRole("combobox", { name: "Fonte matemática", exact: true })
    .selectOption("sans-serif");
  await page.getByLabel("Tamanho da fórmula (px)", { exact: true }).fill("24");
  await page.getByLabel("Negrito na fórmula", { exact: true }).check();
  await choose(page, 9);
  await expect(page.locator(".result-card")).toContainText("5");
  await expect(symbols).toContainText("F — Variável");
  await expect(symbols).toContainText("f — Variável");
  await symbols
    .getByRole("button", { name: "Ver origem de f", exact: true })
    .click();
  await expect(region(page, "r8")).toHaveClass(/selected/);
  const file = deserialize(await saved(page));
  expect(calculate(file).get("r9")?.number).toBe(5);
  expect(file.blocks[7]).toMatchObject({
    source: "F := 2",
    appearance: { font: "sans-serif", size: 24, bold: true },
  });
  await page.emulateMedia({ media: "print" });
  // MathML uses the actual bold sans-serif F glyph; the name stays F.
  await expect(
    page.locator('.print-pages [data-region="r7"] math'),
  ).toContainText("𝗙");
  const pdf = await page.pdf({ preferCSSPageSize: true });
  expect(pdf.length).toBeGreaterThan(1000);
});

test("explica a definição futura e preserva Unicode e subscritos entre modos", async ({
  page,
}) => {
  await open(
    page,
    memory(["2*N", "N := 2", "ação := 3", "σ_sd := 4", "ação + σ_sd"]),
  );
  await choose(page, 0);
  await expect(page.locator(".symbol-inspection")).toContainText(
    "Nome ainda indisponível",
  );
  await page
    .locator(".symbol-inspection")
    .getByRole("button", {
      name: "Consultar definição posterior de N",
      exact: true,
    })
    .click();
  await expect(region(page, "r1")).toHaveClass(/selected/);
  await choose(page, 4);
  await region(page, "r4").press("Enter");
  await region(page, "r4")
    .getByRole("button", { name: "Entrada linear", exact: true })
    .click();
  const input = region(page, "r4").getByRole("textbox", {
    name: "Entrada linear",
    exact: true,
  });
  await input.fill("ação + σ_sd");
  await region(page, "r4")
    .getByRole("button", { name: "Notação matemática", exact: true })
    .click();
  await region(page, "r4").locator("math-field").press("End");
  await region(page, "r4").locator("math-field").press("Control+Enter");
  expect(calculate(await draft(page)).get("r4")?.number).toBe(7);
});
