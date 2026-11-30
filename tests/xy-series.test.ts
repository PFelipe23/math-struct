import { describe, expect, it } from "vitest";
import { calculate } from "../src/core/engine";
import { deserialize, serialize } from "../src/core/file";
import {
  blank,
  createBlock,
  type DataTable,
  type Plot,
  type PlotSeries,
} from "../src/core/model";
import { copyRegions } from "../src/ui/regionClipboard";

function line(
  id: string,
  expression: string,
  end: string,
  start: string,
): PlotSeries {
  return {
    id,
    name: id,
    source: "function",
    visible: true,
    line: "dash",
    marker: "none",
    expression,
    variable: "x",
    start,
    end,
  };
}

function fixture() {
  const doc = blank();
  const table: DataTable = {
    ...createBlock("table", 40, 420),
    kind: "table",
    id: "medicoes",
    mode: "input",
    target: "",
    columns: [
      { id: "colX", title: "Deslocamento", unit: "cm" },
      { id: "colF", title: "Força", unit: "kN" },
    ],
    rows: [
      ["0", "0"],
      ["0,2", "10"],
      ["0,4", "20"],
    ],
  };
  const plot: Plot = {
    ...createBlock("plot", 40, 40),
    kind: "plot",
    id: "xy",
    expression: "x",
    variable: "x",
    start: "0",
    end: "1",
    xUnit: "mm",
    yUnit: "kN",
    series: [
      line("Previsão mm", "5 kN/mm * x", "4 mm", "0 mm"),
      line("Previsão cm", "60 kN/cm * x", "0,4 cm", "0 cm"),
      {
        id: "ensaio",
        name: "Ensaio",
        source: "columns",
        visible: true,
        line: "none",
        marker: "circle",
        xColumn: "colX",
        yColumn: "colF",
      },
    ],
  };
  doc.blocks = [plot, table];
  return { doc, table, plot };
}

describe("séries XY", () => {
  it("sobrepõe previsões em escalas distintas e recalcula os pares vinculados", () => {
    const { doc, table, plot } = fixture();
    const result = calculate(doc).get(plot.id)!;
    expect(result.plot).toMatchObject({
      domain: [0, 4],
      xUnit: "mm",
      yUnit: "kN",
    });
    const [mm, cm, measured] = result.plotSeries!;
    expect(mm.curve?.points[40]).toEqual([2, 10]);
    expect(cm.curve?.points[40]?.[0]).toBe(2);
    expect(cm.curve?.points[40]?.[1]).toBeCloseTo(12);
    expect(measured.curve?.points).toEqual([
      [0, 0],
      [2, 10],
      [4, 20],
    ]);
    expect(measured.curve?.pairs).toBe(3);
    expect(result.definitionIds.has(table.id)).toBe(true);
    table.rows[1][1] = "12";
    table.columns[1].title = "Força revisada";
    const opened = deserialize(serialize(doc));
    expect(opened.blocks[0]).toEqual(plot);
    expect(
      calculate(opened).get(plot.id)?.plotSeries?.[2].curve?.points[1],
    ).toEqual([2, 12]);
    const copy = blank();
    copy.blocks = copyRegions(copy, doc);
    const copied = copy.blocks.find((block) => block.kind === "plot")!;
    expect(
      calculate(copy).get(copied.id)?.plotSeries?.[2].curve?.points[1],
    ).toEqual([2, 12]);
  });

  it("isola erros de unidade e conserva a escolha de visibilidade", () => {
    const { doc, plot } = fixture();
    plot.series!.push(line("Tempo", "1 kN", "4 s", "0 s"));
    let result = calculate(doc).get(plot.id)!;
    expect(result.error).toBeUndefined();
    expect(
      result.plotSeries?.slice(0, 3).every(({ curve }) => curve !== undefined),
    ).toBe(true);
    expect(result.plotSeries?.[3].error).toMatch(/Eixo X.*incompatível/);
    plot.series![1].visible = false;
    result = calculate(deserialize(serialize(doc))).get(plot.id)!;
    expect(result.plotSeries?.[1]).toMatchObject({
      configuration: { visible: false },
    });
    expect(result.plotSeries?.[1].curve).toBeUndefined();
    expect(result.plotSeries?.[2].curve?.pairs).toBe(3);
  });

  it("usa a base da memória no vetor isolado e diagnostica comprimentos diferentes", () => {
    const { doc, plot } = fixture();
    plot.xUnit = plot.yUnit = "";
    const vector: PlotSeries = {
      id: "v",
      name: "Vetor",
      source: "vectors",
      visible: true,
      line: "none",
      marker: "square",
      x: "",
      y: "[5; 8; 13]",
    };
    plot.series = [vector];
    expect(calculate(doc).get(plot.id)?.plot?.points).toEqual([
      [1, 5],
      [2, 8],
      [3, 13],
    ]);
    expect(
      calculate({ ...doc, indexBase: 0 }).get(plot.id)?.plot?.points,
    ).toEqual([
      [0, 5],
      [1, 8],
      [2, 13],
    ]);
    vector.x = "[1; 2]";
    const result = calculate(doc).get(plot.id)!;
    expect(result.plot).toBeUndefined();
    expect(result.plotSeries?.[0].error).toMatch(
      /mesmo comprimento.*X com 2.*Y com 3/,
    );
  });

  it("escolhe cada eixo na primeira série válida e preserva os intervalos de traçado", () => {
    const { doc, plot } = fixture();
    plot.xUnit = plot.yUnit = "";
    plot.series = [
      line("Sem valor", "sqrt(-1)", "10 m", "0 m"),
      line("Descontinuidade", "1/(x-0,37)", "1", "0"),
      {
        id: "pontos",
        name: "Pontos",
        source: "vectors",
        visible: true,
        line: "solid",
        marker: "none",
        x: "[-1; 2]",
        y: "[10; 15]",
      },
      line("Incompatível", "10 N", "1", "0"),
    ];
    const result = calculate(doc).get(plot.id)!;
    expect(result.plot?.domain).toEqual([-1, 2]);
    expect(result.plot?.xUnit).toBe("");
    expect(result.plot?.yUnit).toBe("");
    expect(result.plotSeries?.[0].error).toBeTruthy();
    expect(result.plotSeries?.[1].curve?.points).toContain(null);
    expect(result.plotSeries?.[2].curve?.points).toEqual([
      [-1, 10],
      [2, 15],
    ]);
    expect(result.plotSeries?.[3].error).toMatch(/Eixo Y.*incompatível/);
  });

  it("valida estilos e identificadores estáveis no arquivo", () => {
    const { doc, plot } = fixture();
    plot.series![1].id = plot.series![0].id;
    expect(() => deserialize(serialize(doc))).toThrow(
      /Identificador ausente ou repetido/,
    );
    plot.series![1].id = "valida";
    plot.series![1].line = "none";
    expect(() => deserialize(serialize(doc))).toThrow(
      /Estilo ou visibilidade inválidos/,
    );
  });
});
