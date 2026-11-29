export const MAX_ROOT_ITERATIONS = 1024;

interface Sample {
  x: number;
  y: number;
}

export type BisectionResult =
  | {
      status: "same-sign";
      iterations: 0;
      endpoints: readonly [Sample, Sample];
    }
  | {
      status: "exact" | "tolerance" | "iteration-limit" | "precision-limit";
      iterations: number;
      estimate: Sample;
      error: number;
    };

export interface RootReport {
  functionName: string;
  domainUnit: string;
  residueUnit: string;
  tolerance: number;
  toleranceUnit: string;
  maxIterations: number;
  search: BisectionResult;
}

export function bisect(
  evaluate: (x: number) => number,
  lower: number,
  upper: number,
  tolerance: number,
  maxIterations: number,
): BisectionResult {
  if (!Number.isFinite(lower) || !Number.isFinite(upper) || lower >= upper)
    throw new Error("O extremo inferior deve ser menor que o superior em um intervalo finito.");
  if (!Number.isFinite(tolerance) || tolerance <= 0)
    throw new Error("A tolerância em x deve ser positiva e finita.");
  if (!Number.isInteger(maxIterations) || maxIterations < 1 || maxIterations > MAX_ROOT_ITERATIONS)
    throw new Error("O limite de iterações deve ser um inteiro de 1 a " + MAX_ROOT_ITERATIONS + ".");

  function sample(x: number): Sample {
    const y = evaluate(x);
    if (!Number.isFinite(y))
      throw new Error("A função não retornou um resíduo real finito.");
    return { x, y };
  }
  let a = sample(lower);
  let b = sample(upper);
  if (a.y === 0 || b.y === 0)
    return { status: "exact", iterations: 0, estimate: a.y === 0 ? a : b, error: 0 };
  // Do not multiply the residues: that can underflow even with opposite signs.
  if ((a.y < 0) === (b.y < 0))
    return { status: "same-sign", iterations: 0, endpoints: [a, b] };

  for (let iterations = 1; ; iterations++) {
    const width = b.x - a.x;
    const x = Number.isFinite(width) ? a.x + width / 2 : a.x / 2 + b.x / 2;
    const rounded = x === a.x || x === b.x;
    const estimate = x === a.x ? a : x === b.x ? b : sample(x);
    if (estimate.y === 0)
      return { status: "exact", iterations, estimate, error: 0 };
    // Use the larger distance so rounding the midpoint cannot understate the bound.
    const error = Math.max(x - a.x, b.x - x);
    if (error <= tolerance)
      return { status: "tolerance", iterations, estimate, error };
    if (rounded)
      return { status: "precision-limit", iterations, estimate, error };
    if (iterations === maxIterations)
      return { status: "iteration-limit", iterations, estimate, error };
    if ((estimate.y < 0) === (a.y < 0)) a = estimate;
    else b = estimate;
  }
}
