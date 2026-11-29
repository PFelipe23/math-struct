import { useId, useState } from "react";
import { branchLabel, numberText, type Curve } from "../core/engine";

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
export function Chart({
  curve,
  width,
  variable,
}: {
  curve: Curve;
  width: number;
  variable: string;
}) {
  const id = "g" + useId().replace(/:/g, ""),
    [hover, setHover] = useState<number | null>(null);
  const pts = curve.points.filter(
    (p): p is readonly [number, number] => p !== null,
  );
  const W = Math.max(170, width - 12),
    H = 165,
    l = 52,
    r = 16,
    t = 15,
    bot = 34;
  const xmin = pts[0][0],
    xmax = pts.at(-1)![0],
    low = Math.min(0, ...pts.map((p) => p[1])),
    high = Math.max(0, ...pts.map((p) => p[1]));
  const ymin = low === high ? low - 1 : low,
    ymax = low === high ? high + 1 : high;
  const X = (x: number) => l + ((x - xmin) / (xmax - xmin || 1)) * (W - l - r),
    Y = (y: number) => t + ((ymax - y) / (ymax - ymin)) * (H - t - bot);
  const chunks: (readonly [number, number])[][] = [];
  let line: (readonly [number, number])[] = [];
  for (const p of curve.points) {
    if (p) line.push(p);
    else if (line.length) {
      chunks.push(line);
      line = [];
    }
  }
  if (line.length) chunks.push(line);
  const marked = hover === null ? null : curve.points[hover];
  const last = curve.points.length - 1;
  const markedBranches = (hover === null ? undefined : curve.branches?.[hover])
    ?.map(branchLabel).join(", ");
  const markedValue = marked && [numberText(marked[1]), curve.yUnit].filter(Boolean).join(" ");
  const markedText = [markedValue, markedBranches].filter(Boolean).join(" · ");
  const nearRight = marked && X(marked[0]) > W / 2;
  return (
    <svg
      className="chart"
      viewBox={`0 0 ${W} ${H}`}
      role="img"
      aria-label={`Gráfico XY, ${variable} de ${numberText(xmin)} a ${numberText(xmax)} ${curve.xUnit}, valores entre ${numberText(low)} e ${numberText(high)} ${curve.yUnit}`}
      aria-description={curve.branches && (marked
        ? `${variable} = ${numberText(marked[0])} · ${markedText}`
        : "Use as setas para consultar as amostras e os ramos." )}
      tabIndex={curve.branches ? 0 : undefined}
      onFocus={() => {
        if (curve.branches && hover === null) setHover(curve.points.findIndex(Boolean));
      }}
      onBlur={() => setHover(null)}
      onKeyDown={(e) => {
        if (!curve.branches || !["ArrowLeft", "ArrowRight", "Home", "End"].includes(e.key)) return;
        e.preventDefault();
        e.stopPropagation();
        const direction = e.key === "ArrowLeft" || e.key === "End" ? -1 : 1;
        const start = e.key === "Home" ? 0 : e.key === "End" ? last : (hover ?? 0) + direction;
        for (let i = start; i >= 0 && i <= last; i += direction) {
          if (!curve.points[i]) continue;
          setHover(i);
          break;
        }
      }}
      onPointerMove={(e) => {
        const rect = e.currentTarget.getBoundingClientRect();
        const pointerX = ((e.clientX - rect.left) * W) / rect.width;
        if (curve.branches) {
          let closest = -1, distance = Infinity;
          curve.points.forEach((point, index) => {
            if (!point) return;
            const distanceToPoint = Math.abs(pointerX - X(point[0]));
            if (distanceToPoint < distance) {
              closest = index;
              distance = distanceToPoint;
            }
          });
          setHover(closest);
          return;
        }
        setHover(
          Math.max(
            0,
            Math.min(
              last,
              Math.round(
                ((pointerX - l) / (W - l - r)) * last,
              ),
            ),
          ),
        );
      }}
      onPointerLeave={() => setHover(null)}
    >
      <defs>
        <linearGradient id={id} x1="0" y1="0" x2="0" y2="1">
          <stop stopColor="#6251cc" stopOpacity=".21" />
          <stop offset="1" stopColor="#7469d9" stopOpacity=".025" />
        </linearGradient>
      </defs>
      {Array.from({ length: 5 }, (_, i) => {
        const v = ymin + ((ymax - ymin) * i) / 4;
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
      {Array.from({ length: 7 }, (_, i) => {
        const v = xmin + ((xmax - xmin) * i) / 6;
        return (
          <g key={i}>
            <path d={`M${X(v)} ${t}V${H - bot}`} stroke="#eeeef4" />
            <text x={X(v)} y={H - bot + 14} textAnchor="middle">
              {numberText(v, 3)}
            </text>
          </g>
        );
      })}
      {chunks.map((chunk, i) => {
        const d = chunk
          .map((p, j) => (j ? "L" : "M") + X(p[0]) + " " + Y(p[1]))
          .join(" ");
        return (
          <g key={i}>
            <path
              d={
                d + `L${X(chunk.at(-1)![0])} ${Y(0)}L${X(chunk[0][0])} ${Y(0)}Z`
              }
              fill={`url(#${id})`}
            />
            <path d={d} fill="none" stroke="#5c4abb" strokeWidth="2.5" />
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
          <circle cx={X(marked[0])} cy={Y(marked[1])} r="3.5" fill="#443394" />
          <text
            x={curve.branches ? X(marked[0]) + (nearRight ? -7 : 7) : Math.min(W - 95, X(marked[0]) + 7)}
            y={Math.max(12, Y(marked[1]) - 7)}
            textAnchor={curve.branches && nearRight ? "end" : "start"}
          >
            {markedText}
          </text>
        </g>
      )}
    </svg>
  );
}
