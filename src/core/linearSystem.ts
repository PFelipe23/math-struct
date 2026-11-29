import { matrixShape } from "./matrix";

export const CONDITION_WARNING = Math.sqrt(Number.EPSILON);
export const LINEAR_METHOD = "Fatoração LU com pivoteamento parcial";

export interface LinearSystemReport {
  order: number;
  reciprocalCondition: number;
  residual: readonly number[];
  residualUnit: string;
  residualNorm: number;
  scaledResidual: number;
}

type Coefficients = readonly (readonly number[])[];
const maxAbs = (values: readonly number[]) =>
  values.reduce((max, x) => Math.max(max, Math.abs(x)), 0);
const matrixNorm = (a: Coefficients) =>
  Math.max(...a.map((row) => row.reduce((sum, x) => sum + Math.abs(x), 0)));
const powerOf = (x: number) => Math.min(1023, Math.floor(Math.log2(Math.abs(x))));

// Compute value * numerator / denominator without losing the intermediate scale
// when the ratio alone overflows or would have subnormal precision.
function scaleRatio(value: number, numerator: number, denominator: number, multiplier = 1) {
  if (value === 0 || numerator === 0 || multiplier === 0) return 0;
  const ratio = numerator / denominator;
  const combined = ratio * multiplier;
  if (Number.isFinite(ratio) && ratio >= 2 ** -1022 &&
      Number.isFinite(combined) && combined >= 2 ** -1022) return value * combined;
  const v = powerOf(value), n = powerOf(numerator), d = powerOf(denominator), m = powerOf(multiplier);
  const fraction = (value / 2 ** v) * (numerator / 2 ** n) / (denominator / 2 ** d) * (multiplier / 2 ** m);
  const power = v + n - d + m;
  const outer = Math.max(-1022, Math.min(1023, power));
  return (fraction * 2 ** (power - outer)) * 2 ** outer;
}

function squareOrder(a: Coefficients, b: readonly number[]) {
  const { height, width } = matrixShape(a);
  if (height !== width)
    throw new Error("A matriz de coeficientes K deve ser quadrada. Recebido " + height + " × " + width + ".");
  if (b.length !== height)
    throw new Error("O vetor F tem " + b.length + " termos para uma matriz K de ordem " + height + ".");
  if (a.some((row) => row.some((x) => !Number.isFinite(x))) || !b.every(Number.isFinite))
    throw new Error("O sistema linear só aceita coeficientes e termos independentes reais finitos.");
  return height;
}

function prepare(coefficients: Coefficients, rhs: readonly number[]) {
  const order = squareOrder(coefficients, rhs);
  const aMax = Math.max(...coefficients.map(maxAbs)), bMax = maxAbs(rhs);
  if (aMax === 0) throw new Error("Matriz singular. Todos os coeficientes são zero.");
  // Powers of two avoid rounding the coefficients just to change their scale.
  const aScale = 2 ** powerOf(aMax), bScale = bMax > 0 ? 2 ** powerOf(bMax) : 0;
  const a = coefficients.map((row) => row.map((x) => x / aScale));
  const b = bScale === 0 ? [...rhs] : rhs.map((x) => x / bScale);
  return { order, aScale, bScale, a, b };
}

function luSolve(a: Coefficients) {
  const order = a.length;
  const lu = a.map((row) => [...row]);
  const permutation = lu.map((_, i) => i);
  const tolerance = order * Number.EPSILON * Math.max(...a.map(maxAbs));
  for (let k = 0; k < order; k++) {
    let pivot = k;
    for (let i = k + 1; i < order; i++)
      if (Math.abs(lu[i][k]) > Math.abs(lu[pivot][k])) pivot = i;
    if (Math.abs(lu[pivot][k]) <= tolerance)
      throw new Error("Matriz singular na precisão disponível. Pivô indistinguível de zero na etapa " + (k + 1) + ".");
    [lu[k], lu[pivot]] = [lu[pivot], lu[k]];
    [permutation[k], permutation[pivot]] = [permutation[pivot], permutation[k]];
    for (let i = k + 1; i < order; i++) {
      lu[i][k] /= lu[k][k];
      for (let j = k + 1; j < order; j++) lu[i][j] -= lu[i][k] * lu[k][j];
    }
  }
  return (rhs: readonly number[]) => {
    const x = permutation.map((i) => rhs[i]);
    for (let i = 0; i < order; i++)
      for (let j = 0; j < i; j++) x[i] -= lu[i][j] * x[j];
    for (let i = order - 1; i >= 0; i--) {
      for (let j = i + 1; j < order; j++) x[i] -= lu[i][j] * x[j];
      x[i] /= lu[i][i];
    }
    if (!x.every(Number.isFinite)) throw new Error("A solução ultrapassou a faixa numérica disponível.");
    return x;
  };
}

export function solveLinearSystem(coefficients: Coefficients, rhs: readonly number[]) {
  const { a, b, order, aScale, bScale } = prepare(coefficients, rhs);
  const solve = luSolve(a);
  const scaled = solve(b);
  const solution = scaled.map((x) => scaleRatio(x, bScale, aScale));
  if (solution.some((x, i) => !Number.isFinite(x) || (x === 0 && scaled[i] !== 0)))
    throw new Error("A solução ultrapassou a faixa numérica disponível.");

  // Reuse the factorization with each column of the identity. Only the row sums
  // of the inverse are needed, and none of its entries are stored as a matrix.
  const inverseRowSums = Array<number>(order).fill(0);
  for (let j = 0; j < order; j++) {
    const col = solve(a.map((_, i) => (i === j ? 1 : 0)));
    for (let i = 0; i < order; i++) inverseRowSums[i] += Math.abs(col[i]);
  }
  const reciprocalCondition = Math.min(1, 1 / Math.max(...inverseRowSums) / matrixNorm(a));
  return { solution, reciprocalCondition };
}

export function linearResidual(coefficients: Coefficients, rhs: readonly number[], solution: readonly number[]) {
  const { a, b, aScale, bScale, order } = prepare(coefficients, rhs);
  if (solution.length !== order || !solution.every(Number.isFinite))
    throw new Error("Solução inválida para o cálculo do resíduo.");
  const xScale = maxAbs(solution);
  if (bScale === 0 && xScale === 0)
    return { residual: rhs.map(() => 0), residualNorm: 0, scaledResidual: 0 };

  // Evaluate r = K·u − F from the original entries, not from the LU factors.
  // Each term is rescaled without changing the normwise ratio.
  const x = bScale > 0
    ? solution.map((v) => scaleRatio(v, aScale, bScale))
    : solution.map((v) => v / xScale);
  const scaled = a.map((row, i) => {
    let sum = -b[i], correction = 0;
    row.forEach((value, j) => {
      const term = value * x[j], next = sum + term;
      correction += Math.abs(sum) >= Math.abs(term) ? (sum - next) + term : (term - next) + sum;
      sum = next;
    });
    return sum + correction;
  });
  const residual = scaled.map((v) => bScale > 0
    ? v * bScale
    : scaleRatio(v, aScale, 1, xScale));
  const scaledResidual = maxAbs(scaled) / (matrixNorm(a) * maxAbs(x) + maxAbs(b));
  if (!residual.every(Number.isFinite) || !Number.isFinite(scaledResidual))
    throw new Error("O resíduo ultrapassou a faixa numérica disponível.");
  return { residual, residualNorm: maxAbs(residual), scaledResidual };
}
