import { execFileSync } from "node:child_process";
import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { setTimeout } from "node:timers/promises";
import { chromium, expect } from "@playwright/test";

const [phase, version, pid, documentPath, evidence] = process.argv.slice(2);
const address = "http://127.0.0.1:9336";
const dialogScript = fileURLToPath(new URL("./windows-file-dialog.ps1", import.meta.url));
const attempts = 30;

let browser;
for (let attempt = 0; attempt < attempts; attempt += 1) {
  try {
    browser = await chromium.connectOverCDP(address, { timeout: 1000 });
    break;
  } catch (error) {
    if (attempt === attempts - 1) throw error;
    await setTimeout(500);
  }
}

const page = await browser.contexts()[0].waitForEvent("page", { timeout: 10000 })
  .catch(() => browser.contexts()[0].pages()[0]);
if (!page) throw new Error("Janela WebView2 ausente.");
const region = (id) => page.locator(`.editor-paper [data-region="${id}"]`);
const button = (name) => page.getByRole("button", { name, exact: true });
const wait = { timeout: 15000 };

async function pickFile() {
  execFileSync("pwsh", ["-NoProfile", "-File", dialogScript,
    "-AppProcessId", pid, "-DocumentPath", documentPath],
  { stdio: "inherit", timeout: 25000 });
}

try {
  await expect(page.locator("footer")).toContainText("v" + version, wait);
  if (phase === "previous") {
    await expect(region("beam-summary")).toContainText("54 kN·m", wait);
    await button("Salvar").click();
    await pickFile();
  } else {
    await button("Arquivo").click();
    await button("Abrir arquivo…").click();
    await pickFile();
    await expect(region("beam-summary")).toContainText("54 kN·m", wait);
    await region("span").click();
    await page.getByLabel("Expressão", { exact: true }).fill("L := 8 m");
    await page.getByLabel("Expressão", { exact: true }).press("Tab");
    await expect(region("beam-summary")).toContainText("96 kN·m", wait);
    await button("Salvar").click();
  }
  await expect.poll(async () => {
    try {
      const data = JSON.parse(await readFile(documentPath, "utf8"));
      return (data.blocks ?? data.pages.flatMap((item) => item.blocks)).find((block) => block.id === "span")?.source;
    } catch {
      return undefined;
    }
  }, wait).toBe(phase === "previous" ? "L := 6 m" : "L := 8 m");
  await page.screenshot({ path: join(evidence, phase + ".png") });
} catch (error) {
  await page.screenshot({ path: join(evidence, phase + "-erro.png"), timeout: 4000 }).catch(() => {});
  throw error;
} finally {
  await browser.close();
}
