import { describe, expect, it } from "vitest";
import { calculate } from "../src/core/engine";
import { blank, createBlock, type Plot } from "../src/core/model";
import {
  adaptiveSamples,
  PLOT_EVALUATION_LIMIT,
  PLOT_INITIAL_INTERVALS,
} from "../src/core/plotSampling";

function graph(
  expression: string,
  start: string,
  end: string,
  units?: Pick<Plot, "xUnit" | "yUnit">,
) {
  const block: Plot = {
    ...createBlock("plot", 20, 20),
    kind: "plot",
    id: "xy",
    expression,
    variable: "x",
    start,
    end,
    xUnit: "",
    yUnit: "",
    ...units,
  };
  const r = calculate({ ...blank(), blocks: [block] }).get(block.id)!;
  expect(r.error).toBeUndefined();
  return r.plot!;
}

describe("amostragem adaptativa do gráfico XY", () => {
  it.each([
    ["1/(x - 0,37)", 0.37],
    ["1/(x - 0,35525)^2", 0.35525],
  ])("refina o polo de %s e mantém os lados separados", (expression, pole) => {
    const curve = graph(expression, "0", "1");
    expect(pole * PLOT_INITIAL_INTERVALS).not.toBe(
      Math.round(pole * PLOT_INITIAL_INTERVALS),
    );
    expect(curve.domain).toEqual([0, 1]);
    expect(curve.evaluations).toBeGreaterThan(PLOT_INITIAL_INTERVALS + 1);
    expect(curve.evaluations).toBeLessThanOrEqual(PLOT_EVALUATION_LIMIT);
    expect(curve.points[0]?.[0]).toBe(0);
    expect(curve.points.at(-1)?.[0]).toBe(1);
    expect(curve.points).toContain(null);
    let previous = null;
    let leftConnections = 0;
    let rightConnections = 0;
    for (const next of curve.points) {
      if (previous && next) {
        expect(previous[0]).toBeLessThan(next[0]);
        expect(previous[0] < pole && next[0] > pole).toBe(false);
        if (next[0] < pole) leftConnections++;
        else if (previous[0] > pole) rightConnections++;
      }
      previous = next;
    }
    expect(leftConnections).toBeGreaterThan(0);
    expect(rightConnections).toBeGreaterThan(0);
  });

  it("mantém o domínio pedido e liga a parte real de sqrt(x)", () => {
    const curve = graph("sqrt(x)", "-1", "1");
    expect(curve.domain).toEqual([-1, 1]);
    expect(curve.points[0]).toBeNull();
    expect(curve.points[1]).toEqual([0, 0]);
    expect(curve.points.at(-1)).toEqual([1, 1]);
    expect(
      curve.points.slice(1).every((point) => point !== null && point[0] >= 0),
    ).toBe(true);
  });

  it("preserva as amostras válidas quando outras excedem a faixa da unidade Y", () => {
    const curve = graph("x", "0 °C", "1e308 °C", { xUnit: "°C", yUnit: "°F" });
    expect(curve.domain).toEqual([0, 1e308]);
    expect(curve.yUnit).toBe("°F");
    expect(curve.points[0]).toEqual([0, 32]);
    expect(curve.points.at(-1)).toBeNull();
    expect(curve.points.filter(Boolean).length).toBeGreaterThan(1);
  });

  it("mantém a reta de inclinação 1000 contínua com 81 avaliações", () => {
    const curve = graph("1000*x", "-1", "1");
    expect(curve.evaluations).toBe(81);
    expect(curve.limited).toBe(false);
    expect(curve.points).toHaveLength(81);
    expect(curve.points.every(Boolean)).toBe(true);
    expect(curve.points[0]).toEqual([-1, -1000]);
    expect(curve.points.at(-1)).toEqual([1, 1000]);
  });

  it("liga uma reta mesmo quando a malha inicial repete abscissas por arredondamento", () => {
    const curve = graph("1000*(x - 1e16)", "1e16", "1e16 + 16");
    expect(curve.domain).toEqual([1e16, 1e16 + 16]);
    expect(curve.evaluations).toBe(9);
    expect(curve.points).toEqual(
      Array.from({ length: 9 }, (_, i) => [1e16 + 2 * i, 2000 * i]),
    );
  });

  it("ainda deixa uma lacuna quando uma abscissa adjacente é indefinida", () => {
    const curve = graph("1/(x - (1e16 + 8))", "1e16", "1e16 + 16");
    expect(curve.evaluations).toBe(9);
    expect(curve.points.map((point) => point?.[0] ?? null)).toEqual(
      Array.from({ length: 9 }, (_, i) => (i === 4 ? null : 1e16 + 2 * i)),
    );
  });

  it("mede o teto real de 1025 chamadas mesmo para uma função de variação rápida", () => {
    const curve = graph("sin(100000*x)", "0", "1");
    expect(curve.evaluations).toBe(PLOT_EVALUATION_LIMIT);
    expect(curve.limited).toBe(true);
    expect(curve.points).toContain(null);
    const seen = new Set<number>();
    const sampled = adaptiveSamples(
      0,
      1,
      (x) => {
        expect(seen.has(x)).toBe(false);
        seen.add(x);
        return { y: Math.sin(100000 * x) };
      },
      () => true,
    );
    expect(seen.size).toBe(PLOT_EVALUATION_LIMIT);
    expect(sampled.evaluations).toBe(seen.size);
  });

  it("respeita o orçamento da expressão e separa amostras que ficaram sem suporte", () => {
    let calls = 0;
    const sampled = adaptiveSamples(
      0,
      1,
      (x) => {
        calls++;
        return { y: x };
      },
      () => calls < 20,
    );
    expect(sampled.evaluations).toBe(20);
    expect(sampled.limited).toBe(true);
    expect(sampled.points.at(-1)).toBeNull();
  });
});
