import { readFile, writeFile } from "node:fs/promises";
import { parseArgs } from "node:util";
import Ajv2020 from "ajv/dist/2020.js";

const schema = JSON.parse(await readFile(new URL("../schemas/mathstruct.schema.json", import.meta.url), "utf8"));
const ajv = new Ajv2020({ strict: true, strictTuples: false });
const validate = ajv.compile(schema);
const maxBytes = 16 * 1024 * 1024;

function unique(ids, id) {
  if (ids.has(id)) throw new Error("Identificador repetido: " + id);
  ids.add(id);
}

function worksheetRegions(doc) {
  return doc.version === 1 ? doc.pages.flatMap((page) => page.blocks) : doc.blocks;
}

function regionInfo({ id, kind, x, y, w, source, target, links }) {
  return { id, kind, x, y, w, source, target, links };
}

function verifyRelations(doc, regions) {
  if (regions.length > 650) throw new Error("A memória admite até 650 regiões.");
  const ids = new Set();
  if (doc.version === 1) {
    for (const page of doc.pages) {
      unique(ids, page.id);
      for (const block of page.blocks)
        if (block.x > 682 - block.w + 0.01)
          throw new Error("A região excede a largura da página v1: " + block.id);
    }
  } else {
    let lastY = -1;
    for (const page of doc.print.breaks) {
      unique(ids, page.id);
      if (page.startY <= lastY) throw new Error("Quebras fora de ordem crescente.");
      lastY = page.startY;
    }
  }
  for (const block of regions) {
    unique(ids, block.id);
    const links = new Set(), series = new Set();
    for (const link of block.links ?? []) unique(links, link.id);
    if (block.kind === "plot") {
      for (const item of block.series ?? []) unique(series, item.id);
    }
    if (block.kind === "table") {
      for (const column of block.columns) unique(ids, column.id);
      if (block.rows.some((row) => row.length !== block.columns.length))
        throw new Error("Cada linha precisa de uma célula por coluna: " + block.id);
    }
  }
}

function checkSchema(doc) {
  if (!validate(doc))
    throw new Error("Arquivo fora do esquema. " + ajv.errorsText(validate.errors));
}

async function main() {
  const { values, positionals } = parseArgs({
    allowPositionals: true,
    options: {
      help: { type: "boolean", short: "h" },
      "set-source": { type: "string" },
      source: { type: "string" },
      output: { type: "string" },
    },
  });
  if (values.help) {
    console.log("node scripts/mathstruct-json.mjs arquivo.mathstruct [--set-source ID --source EXPRESSÃO --output cópia.mathstruct]");
    return;
  }
  const [path] = positionals, id = values["set-source"], { source, output } = values;
  const editing = id !== undefined || source !== undefined || output !== undefined;
  if (positionals.length !== 1 || (editing && (!id || source === undefined || !output)))
    throw new Error("Informe um arquivo. Para editar, use --set-source ID --source EXPRESSÃO --output CÓPIA.");

  const bytes = await readFile(path);
  if (bytes.length > maxBytes) throw new Error("O arquivo excede 16 MiB.");
  const doc = JSON.parse(new TextDecoder("utf-8", { fatal: true }).decode(bytes), (_key, value) => {
    if (typeof value === "number" && !Number.isFinite(value))
      throw new Error("Número fora da faixa finita de JavaScript.");
    return value;
  });
  checkSchema(doc);
  const regions = worksheetRegions(doc);
  verifyRelations(doc, regions);

  if (editing) {
    const equation = regions.find((region) => region.id === id && region.kind === "equation");
    if (!equation) throw new Error("Equação ausente: " + id);
    equation.source = source;
    delete equation.syntax;
    delete equation.sourceFormat;
    checkSchema(doc);
    const updated = JSON.stringify(doc, null, 2) + "\n";
    if (Buffer.byteLength(updated) > maxBytes) throw new Error("A cópia excede 16 MiB.");
    await writeFile(output, updated, { flag: "wx" });
  }

  const breaks = doc.version === 1
    ? doc.pages.map(({ id, name }, i) => ({ id, name, startY: i * 1123 }))
    : doc.print.breaks;
  console.log(JSON.stringify({
    version: doc.version,
    title: doc.title,
    indexBase: doc.indexBase ?? 1,
    breaks,
    regions: doc.version === 1
      ? doc.pages.flatMap((page, i) => page.blocks.map((block) => ({
        ...regionInfo(block), pageId: page.id, yDocument: breaks[i].startY + block.y,
      })))
      : regions.map(regionInfo),
  }, null, 2));
}

try {
  await main();
} catch (error) {
  console.error(error.message);
  process.exitCode = 1;
}
