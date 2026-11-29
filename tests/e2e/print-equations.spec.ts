import { test, expect } from "@playwright/test";
import { execFileSync } from "node:child_process";
import { blank, createBlock, type Equation } from "../../src/core/model";

const eq = (
  id: string,
  source: string,
  x: number,
  y: number,
  w: number,
): Equation => ({
  ...createBlock("equation", x, y),
  kind: "equation",
  id,
  source,
  w,
  unit: "",
  substitution: false,
  precision: 4,
});
test("mantém as oito parcelas, substituições e resultado juntos em A4 e A3", async ({
  page,
}) => {
  const doc = blank();
  const terms = Array.from({ length: 8 }, (_, i) => i + 1 + "*α_sd*1 m");
  terms[0] = "-α_sd/2*2 m";
  doc.blocks = [
    eq("a", "α_sd := 2 kN", 10, 5, 230),
    {
      ...eq("moment", "M := " + terms.join(" + "), 290, 884, 1450),
      label: "Momento composto",
      substitution: true,
      unit: "kN*m",
    },
  ];
  await page.goto("/");
  await page.getByLabel("Abrir documento MathStruct").setInputFiles({
    name: "parcelas.mathstruct",
    mimeType: "application/json",
    buffer: Buffer.from(JSON.stringify(doc)),
  });
  const btn = (name: string) => page.getByRole("button", { name, exact: true });
  const substitutionRows: number[] = [];
  for (const paper of ["A4", "A3"]) {
    if (paper === "A3") {
      await btn("Configurar impressão").click();
      await page
        .getByRole("combobox", { name: "Formato do papel" })
        .selectOption("A3");
      await page
        .getByRole("combobox", { name: "Orientação", exact: true })
        .selectOption("landscape");
      await btn("Fechar configuração de impressão").click();
    }
    await btn("Exportar PDF").click();
    const dialog = page.getByRole("dialog", { name: "Prévia de impressão" });
    await expect(dialog.locator(".export-pages button")).toHaveCount(2);
    await dialog.locator(".export-pages button").nth(1).click();
    const b = dialog.locator('[data-region="moment"]');
    await expect(b.locator(".formula-line .print-math")).toHaveCount(9);
    await expect(b.locator(".substituted .print-math")).toHaveCount(9);
    await expect(b.locator(".formula-line mfrac")).toHaveCount(1);
    await expect(b.locator(".formula-line msub").first()).toContainText("α");
    await expect(b.locator(".numeric-result")).toContainText("68");
    expect(
      await b.evaluate((el) => {
        const body = el.closest(".page-body")!.getBoundingClientRect();
        return [...el.querySelectorAll("math")].every((m) => {
          const r = m.getBoundingClientRect();
          return (
            r.left >= body.left - 1 &&
            r.right <= body.right + 1 &&
            r.top >= body.top - 1 &&
            r.bottom <= body.bottom + 1
          );
        });
      }),
    ).toBe(true);
    const sheets = execFileSync("pdftotext", ["-layout", "-", "-"], {
      input: await page.pdf({ preferCSSPageSize: true }),
      encoding: "utf8",
    }).split("\f");
    substitutionRows.push(
      await b.locator(".substituted .print-math").evaluateAll(
        (els) =>
          new Set(
            els.map((node) => {
              const el = node as HTMLElement;
              return Math.round((el.offsetTop + el.offsetHeight / 2) / 2);
            }),
          ).size,
      ),
    );
    expect(sheets[1].normalize("NFKC")).toMatch(/[−-]/);
    expect(sheets[0]).not.toContain("Momento composto");
    expect(sheets[1]).toContain("Momento composto");
    expect(sheets[1].match(/68/g)).toHaveLength(2);
    expect(sheets[1].match(/\+/g)).toHaveLength(14);
    await btn("Fechar prévia").click();
  }
  expect(substitutionRows[0]).toBeGreaterThan(substitutionRows[1]);
});
test("avisa sobre grupo largo e oferece ajuste à largura", async ({ page }) => {
  const doc = blank();
  doc.blocks = [
    {
      ...eq(
        "wide",
        "M := (" + Array(40).fill("123").join("+") + ") / 2",
        0,
        20,
        680,
      ),
      label: "Fração longa",
    },
  ];
  await page.goto("/");
  await page.getByLabel("Abrir documento MathStruct").setInputFiles({
    name: "fracao.mathstruct",
    mimeType: "application/json",
    buffer: Buffer.from(JSON.stringify(doc)),
  });
  await page.getByRole("button", { name: "Exportar PDF" }).click();
  const dialog = page.getByRole("dialog", { name: "Prévia de impressão" });
  await expect(
    dialog.getByText(/Equação que excede o espaço útil/),
  ).toContainText("Fração longa");
  await dialog.getByLabel("Escala").selectOption("fit");
  await expect(
    dialog.getByText(/Equação que excede o espaço útil/),
  ).toHaveCount(0);
  await expect(dialog.locator(".export-pages button")).toHaveCount(1);
  await expect(dialog.locator("mfrac")).toHaveCount(1);
});
