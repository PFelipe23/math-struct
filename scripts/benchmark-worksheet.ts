import { readFileSync } from "node:fs";
import { performance } from "node:perf_hooks";
import { calculate } from "../src/core/engine";
import { deserialize, serialize } from "../src/core/file";
import { blank, createBlock, type Equation, type Worksheet } from "../src/core/model";

const responseCount = 295;
const regionCount = 300;
const initialLoad = 12;
const editedLoad = 16;

export function benchmarkDocument() {
  const sheet = blank();
  function equation(id: string, source: string, unit = "") {
    const block: Equation = {
      ...createBlock("equation", 0, sheet.blocks.length * 72),
      kind: "equation", id, source, unit,
      precision: 6, substitution: false,
    };
    sheet.blocks.push(block);
  }
  sheet.documentId = "ms27-engine-300-v1";
  sheet.title = "MS-27 · Recálculo de 300 regiões";
  sheet.print.breaks[0].id = "ms27-engine-300-page-1";

  equation("carga", `carga := ${initialLoad} kN`, "kN");
  equation("primaria", "primaria(x) := carga * x / (1 m)");
  equation("secundaria", "secundaria(x) := primaria(x) + 1 kN");
  for (let i = 1; i <= responseCount; i++) {
    equation(`resposta-${i}`, `secundaria(${i} cm)`, "kN");
  }
  sheet.blocks.push({
    ...createBlock("table", 0, 298 * 72),
    kind: "table", id: "medicoes", label: "Medições",
    mode: "input", target: "",
    columns: [
      { id: "colX", title: "Posição", unit: "mm" },
      { id: "colY", title: "Força", unit: "kN" },
    ],
    rows: [["0", "0"], ["1000", "12"], ["3000", "36"]],
  });
  sheet.blocks.push({
    ...createBlock("plot", 0, 298 * 72 + 240),
    kind: "plot", id: "grafico", label: "Previsões e medições",
    expression: "primaria(x)", variable: "x", start: "0 m", end: "3 m",
    xUnit: "cm", yUnit: "kN",
    series: [
      {
        id: "primaria", name: "Previsão primária", line: "solid", marker: "none",
        source: "function", expression: "primaria(x)", variable: "x",
        start: "0 m", end: "3 m", visible: true,
      },
      {
        id: "secundaria", name: "Previsão secundária", line: "dash", marker: "none",
        source: "function", expression: "secundaria(x)", variable: "x",
        start: "0 cm", end: "300 cm", visible: true,
      },
      {
        id: "medicoes", name: "Medições", line: "none", marker: "circle",
        source: "columns", xColumn: "colX", yColumn: "colY", visible: true,
      },
    ],
  });
  return serialize(sheet);
}

function changeLoad(sheet: Worksheet): Worksheet {
  return {
    ...sheet,
    blocks: sheet.blocks.map((block) => block.kind === "equation" && block.id === "carga"
      ? { ...block, source: `carga := ${editedLoad} kN` }
      : block),
  };
}

function near(actual: number | undefined, expected: number, label: string) {
  if (actual === undefined || !Number.isFinite(actual) || Math.abs(actual - expected) > 1e-12)
    throw new Error(`${label}. Obtido ${actual}, esperado ${expected}.`);
}

function verify(results: ReturnType<typeof calculate>, load: number) {
  if (results.size !== regionCount)
    throw new Error(`Esperados ${regionCount} resultados. Obtidos ${results.size}.`);
  for (const [id, result] of results) {
    if (result.error) throw new Error(`${id}. ${result.error}`);
  }
  for (let i = 1; i <= responseCount; i++) {
    const result = results.get(`resposta-${i}`);
    if (result?.unit !== "kN") throw new Error(`resposta-${i}. Unidade esperada kN.`);
    near(result.number, 1 + i * load / 100, `resposta-${i} em kN`);
  }
  const plot = results.get("grafico")?.plotSeries;
  if (plot?.length !== 3 || plot[2].curve?.pairs !== 3)
    throw new Error("Esperadas duas curvas e três pontos de medição no gráfico.");
  const lastPoints = plot.map(({ error, curve }, i) => {
    if (error || curve?.xUnit !== "cm" || curve?.yUnit !== "kN")
      throw new Error(error ?? "Unidades esperadas no gráfico. cm e kN.");
    const point = curve.points.at(-1);
    near(point?.[0], 300, "Abscissa final em cm");
    near(point?.[1], [3 * load, 3 * load + 1, 36][i], "Ordenada final em kN");
    return point;
  });
  return { parameterKN: load, lastResponseKN: results.get(`resposta-${responseCount}`)!.number, lastPointsCmKN: lastPoints };
}

function measure<T>(operation: () => T) {
  const start = performance.now();
  const value = operation();
  return { value, ms: performance.now() - start };
}

function summarize(samplesMs: number[]) {
  const sorted = [...samplesMs].sort((a, b) => a - b);
  const middle = Math.floor(sorted.length / 2);
  const medianMs = sorted.length % 2 === 0
    ? (sorted[middle - 1] + sorted[middle]) / 2
    : sorted[middle];
  return { medianMs, samplesMs };
}

export function runBenchmark(path: string, warmup: number, repetitions: number) {
  function cycle() {
    const load = measure(() => deserialize(readFileSync(path, "utf8")));
    if (load.value.blocks.length !== regionCount)
      throw new Error(`Esperadas ${regionCount} regiões no arquivo.`);
    const recalculate = measure(() => calculate(load.value));
    const editAndRecalculate = measure(() => calculate(changeLoad(load.value)));
    return {
      loadMs: load.ms,
      recalculateMs: recalculate.ms,
      editAndRecalculateMs: editAndRecalculate.ms,
      before: verify(recalculate.value, initialLoad),
      after: verify(editAndRecalculate.value, editedLoad),
    };
  }
  for (let i = 0; i < warmup; i++) cycle();
  const runs = Array.from({ length: repetitions }, cycle);
  return {
    regions: regionCount,
    warmup,
    repetitions,
    before: runs[0].before,
    after: runs[0].after,
    load: summarize(runs.map((r) => r.loadMs)),
    recalculate: summarize(runs.map((r) => r.recalculateMs)),
    editAndRecalculate: summarize(runs.map((r) => r.editAndRecalculateMs)),
  };
}
