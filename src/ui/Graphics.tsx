import { useId, useState } from "react";
import {
  branchLabel,
  numberText,
  type Curve,
  type EvaluatedSeries,
} from "../core/engine";
import type { PlotMarker } from "../core/model";
import { plotCoordinate, plotFraction } from "../core/plotSampling";

export function Sketch({ kind }: { kind: string }) {
  const beam = kind === "sketch:beam";
  return (
    <svg
      className="sketch"
      viewBox={beam ? "0 0 680 116" : "0 0 680 100"}
      role="img"
      aria-label={
        beam
          ? "Viga com apoio articulado e móvel e carga uniforme q no vão L"
          : "Sistema massa, mola e amortecedor"
      }
    >
      {beam ? (
        <>
          <g stroke="#6a73a0" strokeWidth="1.4" fill="none">
            <path d="M57 21H623" />
            {Array.from({ length: 18 }, (_, i) => {
              const x = 57 + (i * 566) / 17;
              return (
                <path key={i} d={`M${x} 21v26m-3.4-5.4L${x} 47l3.4-5.4`} />
              );
            })}
          </g>
          <g fill="#283c51" stroke="#283c51">
            <rect x="50" y="51" width="580" height="5" rx="1" />
            <path
              d="M58 57l-9 13h18zM622 57l-9 13h18z"
              fill="#f5f5fa"
              strokeWidth="1.6"
            />
            <path d="M45 72h26m538 6h26" />
            <circle cx="617" cy="73.5" r="2" fill="#fff" />
            <circle cx="627" cy="73.5" r="2" fill="#fff" />
          </g>
          <g stroke="#9ba7b6" strokeWidth="1" fill="none">
            <path d="M58 81v14m564-14v14M58 91h263m38 0h263M62 88l-4 3 4 3m556-6 4 3-4 3" />
          </g>
          <g
            fill="#38455a"
            fontFamily="Georgia,serif"
            fontSize="14"
            fontStyle="italic"
          >
            <text x="638" y="29">
              q
            </text>
            <text x="336" y="95">
              L
            </text>
            <text x="30" y="74">
              A
            </text>
            <text x="639" y="74">
              B
            </text>
          </g>
        </>
      ) : (
        <>
          <g fill="none" stroke="#596680" strokeWidth="2">
            <path d="M158 18v67m0-49h38l8-11 12 22 12-22 12 22 12-22 12 22 10-11h44M158 68h64m0-9v18h28m-28-18h28m-2 3v13m0-7h70" />
            <rect x="319" y="26" width="80" height="49" rx="5" fill="#e5e7f4" />
            <path d="M404 50h79l-8-5m8 5-8 5" />
          </g>
          <g
            fill="#38455a"
            fontFamily="Georgia,serif"
            fontStyle="italic"
            fontSize="15"
          >
            <text x="350" y="55">
              m
            </text>
            <text x="224" y="19">
              k
            </text>
            <text x="232" y="94">
              c
            </text>
            <text x="489" y="54">
              u(t)
            </text>
          </g>
        </>
      )}
    </svg>
  );
}
const palette = [
  "#5c4abb",
  "#08747b",
  "#a74526",
  "#315997",
  "#8d3c72",
  "#576735",
];
const dashes = { solid: undefined, dash: "9 5", dot: "2 4", none: undefined };

function PlotMarkerShape({
  shape,
  x,
  y,
  size = 3,
}: {
  shape: PlotMarker;
  x: number;
  y: number;
  size?: number;
}) {
  if (shape === "circle")
    return <circle cx={x} cy={y} r={size} fill="currentColor" />;
  if (shape === "square")
    return (
      <rect
        x={x - size}
        y={y - size}
        width={size * 2}
        height={size * 2}
        fill="currentColor"
      />
    );
  if (shape === "triangle")
    return (
      <path
        d={`M${x} ${y - size}L${x + size} ${y + size}H${x - size}Z`}
        fill="currentColor"
      />
    );
  if (shape === "diamond")
    return (
      <path
        d={`M${x} ${y - size}L${x + size} ${y}L${x} ${y + size}L${x - size} ${y}Z`}
        fill="currentColor"
      />
    );
  return null;
}

export function PlotLegend({ series }: { series: readonly EvaluatedSeries[] }) {
  return (
    <ul className="plot-legend" aria-label="Legenda das séries">
      {series.map(({ configuration, curve, error }, i) => {
        const { id, name, line, marker, visible } = configuration;
        return (
          <li key={id}>
            <svg
              aria-hidden="true"
              viewBox="0 0 32 12"
              className="plot-ink"
              style={{ color: palette[i % palette.length] }}
            >
              {line !== "none" && (
                <path
                  d="M1 6H31"
                  stroke="currentColor"
                  strokeWidth="2"
                  strokeDasharray={dashes[line]}
                />
              )}
              <PlotMarkerShape shape={marker} x={16} y={6} />
            </svg>
            <div>
              <strong>{name || "Série " + (i + 1)}</strong>
              <small>
                {error ||
                  (curve
                    ? `${curve.pairs} pares`
                    : visible
                      ? "Sem dados"
                      : "Oculta")}
              </small>
            </div>
          </li>
        );
      })}
    </ul>
  );
}

export function Chart({
  curve,
  series,
  width,
  variable,
}: {
  curve: Curve;
  series?: readonly EvaluatedSeries[];
  width: number;
  variable: string;
}) {
  const id = "g" + useId().replace(/:/g, "");
  const [hover, setHover] = useState<number | null>(null);
  const traces = series
    ? series.flatMap(({ configuration, curve }, index) =>
        curve
          ? [
              {
                curve,
                id: configuration.id,
                name: configuration.name || "Série " + (index + 1),
                line: configuration.line,
                marker: configuration.marker,
                color: palette[index % palette.length],
              },
            ]
          : [],
      )
    : ([
        {
          curve,
          id,
          name: "",
          line: "solid",
          marker: "none",
          color: palette[0],
        },
      ] as const);
  const samples = traces.flatMap((trace) =>
    trace.curve.points.flatMap((point, i) =>
      point ? [{ point, branches: trace.curve.branches?.[i], trace }] : [],
    ),
  );
  const W = Math.max(170, width - 12),
    H = 165,
    l = 52,
    r = 16,
    t = 15,
    bot = 34;
  const [xmin, xmax] = curve.domain;
  const padding = Math.max(1, Math.abs(xmin) * 0.1);
  const xlo =
    xmin === xmax ? Math.max(-Number.MAX_VALUE, xmin - padding) : xmin;
  const xhi = xmin === xmax ? Math.min(Number.MAX_VALUE, xmax + padding) : xmax;
  const low = samples.reduce((min, { point }) => Math.min(min, point[1]), 0);
  const high = samples.reduce((max, { point }) => Math.max(max, point[1]), 0);
  const ymin = low === high ? low - 1 : low;
  const ymax = low === high ? high + 1 : high;
  const X = (x: number) => l + plotFraction(x, xlo, xhi) * (W - l - r);
  const Y = (y: number) =>
    t + (1 - plotFraction(y, ymin, ymax)) * (H - t - bot);
  const marked = hover === null ? undefined : samples[hover];
  const keyboard = Boolean(series || curve.branches);
  const markedBranches = marked?.branches?.map(branchLabel).join(", ");
  const markedValue =
    marked &&
    [numberText(marked.point[1]), curve.yUnit].filter(Boolean).join(" ");
  const markedText = [marked?.trace.name, markedValue, markedBranches]
    .filter(Boolean)
    .join(" · ");
  const nearRight = marked && X(marked.point[0]) > W / 2;
  return (
    <svg
      className="chart"
      viewBox={`0 0 ${W} ${H}`}
      role="img"
      aria-label={`Gráfico XY, ${variable} de ${numberText(xmin)} a ${numberText(xmax)} ${curve.xUnit}, valores entre ${numberText(low)} e ${numberText(high)} ${curve.yUnit}`}
      aria-description={
        keyboard
          ? marked
            ? `${variable} = ${numberText(marked.point[0])} · ${markedText}`
            : "Use as setas para consultar as amostras."
          : undefined
      }
      tabIndex={keyboard ? 0 : undefined}
      onFocus={() => {
        if (keyboard && hover === null) setHover(0);
      }}
      onBlur={() => setHover(null)}
      onKeyDown={(e) => {
        if (
          !keyboard ||
          !["ArrowLeft", "ArrowRight", "Home", "End"].includes(e.key)
        )
          return;
        e.preventDefault();
        e.stopPropagation();
        const last = samples.length - 1;
        const requested =
          e.key === "Home"
            ? 0
            : e.key === "End"
              ? last
              : (hover ?? 0) + (e.key === "ArrowLeft" ? -1 : 1);
        setHover(Math.max(0, Math.min(last, requested)));
      }}
      onPointerMove={(e) => {
        const transform = e.currentTarget.getScreenCTM();
        if (!transform) return;
        const pointer = new DOMPoint(e.clientX, e.clientY).matrixTransform(
          transform.inverse(),
        );
        let closest: number | null = null,
          distance = Infinity;
        samples.forEach(({ point }, index) => {
          const dx = X(point[0]) - pointer.x;
          const dy = series ? Y(point[1]) - pointer.y : 0;
          const next = dx * dx + dy * dy;
          if (next < distance) {
            closest = index;
            distance = next;
          }
        });
        setHover(closest);
      }}
      onPointerLeave={() => setHover(null)}
    >
      {!series && (
        <defs>
          <linearGradient id={id} x1="0" y1="0" x2="0" y2="1">
            <stop stopColor="#6251cc" stopOpacity=".21" />
            <stop offset="1" stopColor="#7469d9" stopOpacity=".025" />
          </linearGradient>
        </defs>
      )}
      {Array.from({ length: 5 }, (_, i) => {
        const v = plotCoordinate(ymin, ymax, i / 4);
        return (
          <g key={i}>
            <path
              d={`M${l} ${Y(v)}H${W - r}`}
              stroke="#e1e5eb"
              strokeDasharray="3 4"
            />
            <text x={l - 7} y={Y(v) + 3} textAnchor="end">
              {numberText(v, 3)}
            </text>
          </g>
        );
      })}
      {Array.from({ length: xmin === xmax ? 1 : 7 }, (_, i) => {
        const v = xmin === xmax ? xmin : plotCoordinate(xmin, xmax, i / 6);
        return (
          <g key={i}>
            <path d={`M${X(v)} ${t}V${H - bot}`} stroke="#eeeef4" />
            <text x={X(v)} y={H - bot + 14} textAnchor="middle">
              {numberText(v, 3)}
            </text>
          </g>
        );
      })}
      {traces.map((trace) => {
        const chunks: (readonly [number, number])[][] = [];
        let points: (readonly [number, number])[] = [];
        for (const point of trace.curve.points) {
          if (point) points.push(point);
          else if (points.length) {
            chunks.push(points);
            points = [];
          }
        }
        if (points.length) chunks.push(points);
        return (
          <g
            key={trace.id}
            className="plot-ink"
            data-plot-series={trace.id}
            style={{ color: trace.color }}
          >
            {chunks.map((chunk, i) => {
              const d = chunk
                .map(([x, y], j) => (j ? "L" : "M") + X(x) + " " + Y(y))
                .join(" ");
              const single = chunk.length === 1;
              return (
                <g key={i}>
                  {!series && !single && (
                    <path
                      d={
                        d +
                        `L${X(chunk.at(-1)![0])} ${Y(0)}L${X(chunk[0][0])} ${Y(0)}Z`
                      }
                      fill={`url(#${id})`}
                    />
                  )}
                  {!single && trace.line !== "none" && (
                    <path
                      data-plot-segment=""
                      d={d}
                      fill="none"
                      stroke="currentColor"
                      strokeWidth="2.5"
                      strokeDasharray={dashes[trace.line]}
                    />
                  )}
                  {(trace.marker !== "none" || single) &&
                    chunk.map(([x, y], j) => (
                      <g key={j} data-plot-marker="">
                        <PlotMarkerShape
                          shape={
                            trace.marker === "none" ? "circle" : trace.marker
                          }
                          x={X(x)}
                          y={Y(y)}
                          size={trace.marker === "none" ? 1.5 : 3}
                        />
                      </g>
                    ))}
                </g>
              );
            })}
          </g>
        );
      })}
      <text x={l} y="10">
        {curve.yUnit}
      </text>
      <text x={(l + W - r) / 2} y={H - 2} textAnchor="middle">
        {variable}
        {curve.xUnit ? " (" + curve.xUnit + ")" : ""}
      </text>
      {marked && (
        <g>
          <circle
            cx={X(marked.point[0])}
            cy={Y(marked.point[1])}
            r="3.5"
            fill={marked.trace.color}
          />
          <text
            x={
              keyboard
                ? X(marked.point[0]) + (nearRight ? -7 : 7)
                : Math.min(W - 95, X(marked.point[0]) + 7)
            }
            y={Math.max(12, Y(marked.point[1]) - 7)}
            textAnchor={keyboard && nearRight ? "end" : "start"}
          >
            {markedText}
          </text>
        </g>
      )}
    </svg>
  );
}
