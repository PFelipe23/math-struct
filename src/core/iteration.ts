export const MAX_RANGE_TERMS = 1000;
export const ITERATION_FUNCTIONS = [
  "intervalo",
  "somatorio",
  "matriz",
] as const;
export type IterationName = (typeof ITERATION_FUNCTIONS)[number];

// Number of names bound only inside the final expression, for each valid form.
export function iterationIndices(
  name: IterationName,
  arity: number,
): number | undefined {
  if (name === "intervalo" && arity === 3) return 0;
  if (name === "somatorio" && arity === 1) return 0;
  if (name === "somatorio" && (arity === 3 || arity === 5)) return 1;
  if (name === "matriz" && arity === 5) return 2;
}

export function rangeLength(
  first: number,
  step: number,
  limit: number,
  stepFromSecond: boolean,
) {
  if (step === 0) throw new Error("O passo do intervalo não pode ser zero.");
  if (first === limit) return { count: 1, reachesLimit: true };
  if (first + step === first)
    throw new Error(
      "O passo é pequeno demais para a precisão numérica do intervalo.",
    );
  const distance = limit - first;
  if (Math.sign(distance) !== Math.sign(step))
    throw new Error("O passo do intervalo deve apontar para o limite.");
  const fraction = Number.isFinite(distance)
    ? distance / step
    : limit / step - first / step;
  if (!Number.isFinite(fraction) || fraction >= MAX_RANGE_TERMS)
    throw new Error(`O intervalo admite até ${MAX_RANGE_TERMS} termos.`);
  const nearest = Math.round(fraction);
  // A step obtained by subtracting nearby terms can lose precision. Its
  // rounding error accumulates with each term in the quotient.
  const scale = Math.max(Math.abs(first), Math.abs(limit));
  const roundoff = 8 * Number.EPSILON * (scale / Math.abs(step));
  const tolerance = Math.min(
    1e-7,
    roundoff * (stepFromSecond ? Math.max(1, fraction) : 1),
  );
  const reachesLimit =
    nearest > 0 &&
    Math.abs(fraction - nearest) <= tolerance;
  const count = 1 + (reachesLimit ? nearest : Math.floor(fraction));
  if (count > MAX_RANGE_TERMS)
    throw new Error(`O intervalo admite até ${MAX_RANGE_TERMS} termos.`);
  return { count, reachesLimit };
}
