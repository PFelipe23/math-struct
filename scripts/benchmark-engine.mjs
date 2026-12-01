import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import { mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { availableParallelism, cpus, release, tmpdir } from "node:os";
import { join } from "node:path";
import { parseArgs } from "node:util";
import { createServer } from "vite";

const { values } = parseArgs({
  options: {
    warmup: { type: "string", default: "5" },
    repetitions: { type: "string", default: "15" },
    "write-document": { type: "string" },
    help: { type: "boolean", short: "h" },
  },
});

function count(name, minimum) {
  const raw = values[name];
  const value = Number(raw);
  if (!/^\d+$/.test(raw) || !Number.isSafeInteger(value) || value < minimum)
    throw new Error(`--${name} deve ser um número inteiro a partir de ${minimum}.`);
  return value;
}

function git(...args) {
  return execFileSync("git", args, { encoding: "utf8" }).trim();
}

if (values.help) {
  console.log("npm run benchmark:engine -- [--warmup 5] [--repetitions 15] [--write-document arquivo.mathstruct]");
} else {
  const warmup = count("warmup", 0);
  const repetitions = count("repetitions", 1);
  const { version } = JSON.parse(await readFile(new URL("../package.json", import.meta.url), "utf8"));
  const code = { version, revision: git("rev-parse", "HEAD"), dirty: Boolean(git("status", "--porcelain")) };
  const directory = await mkdtemp(join(tmpdir(), "mathstruct-benchmark-"));
  try {
    const vite = await createServer({
      configFile: false,
      appType: "custom",
      optimizeDeps: { noDiscovery: true, include: [] },
      server: { middlewareMode: true, hmr: false, watch: null },
    });
    try {
      const { benchmarkDocument, runBenchmark } = await vite.ssrLoadModule("/scripts/benchmark-worksheet.ts");
      const document = benchmarkDocument();
      const path = join(directory, "ms27-300.mathstruct");
      await writeFile(path, document);
      const environment = {
        node: process.version, platform: process.platform, release: release(), arch: process.arch,
        cpu: cpus()[0]?.model, availableParallelism: availableParallelism(),
      };
      const fixture = { bytes: Buffer.byteLength(document), sha256: createHash("sha256").update(document).digest("hex") };
      const result = runBenchmark(path, warmup, repetitions);
      if (values["write-document"])
        await writeFile(values["write-document"], document, { flag: "wx" });
      console.log(JSON.stringify({ code, environment, fixture, ...result }, null, 2));
    } finally {
      await vite.close();
    }
  } finally {
    await rm(directory, { recursive: true, force: true });
  }
}
