import { expect, test } from "@playwright/test";
import { blank, createBlock } from "../../src/core/model";

test("investiga uma chamada distante, volta ao resultado e limpa a cadeia após corrigir", async ({
  page,
}) => {
  const doc = blank();
  doc.blocks = ["f(t) := sqrt(t)", "g(v) := 2*f(v)", "g(-1)", "g(4)"].map(
    (source, i) => ({
      ...createBlock("equation", i === 2 ? 4500 : 0, i * 130),
      id: "r" + i,
      kind: "equation",
      source,
      precision: 4,
      unit: "",
      substitution: false,
    }),
  );
  await page.goto("/");
  await page.getByLabel("Abrir documento MathStruct").setInputFiles({
    name: "falhas.mathstruct",
    mimeType: "application/json",
    buffer: Buffer.from(JSON.stringify(doc)),
  });
  await page.getByRole("button", { name: /região\(ões\) com erro/ }).click();
  const panel = page.getByRole("region", { name: "Rastreamento do cálculo" });
  const selected = (id: string) =>
    page.locator('.free-surface [data-region="' + id + '"].selected');
  await expect(panel.getByLabel("Resultado investigado")).toHaveValue("r2");
  await panel.getByRole("button", { name: /Causa inicial/ }).click();
  await expect(selected("r0")).toBeInViewport();
  await expect(panel.getByText("Argumento de sqrt")).toBeVisible();
  await panel.getByText("Resultados afetados (1)").click();
  await expect(
    panel.getByRole("button", { name: "Indireto g(-1)" }),
  ).toBeVisible();
  await panel.getByRole("button", { name: /Dependência direta/ }).click();
  await expect(selected("r1")).toBeInViewport();
  await panel
    .getByRole("button", { name: "Voltar ao resultado investigado" })
    .click();
  await expect(selected("r2")).toBeInViewport();
  await panel.getByRole("button", { name: /Causa inicial/ }).click();
  await page
    .getByRole("textbox", { name: "Expressão", exact: true })
    .fill("f(t) := abs(t)");
  await expect(panel).toHaveCount(0);
  await expect(
    page.getByText("Cálculos atualizados", { exact: true }),
  ).toBeVisible();
});
