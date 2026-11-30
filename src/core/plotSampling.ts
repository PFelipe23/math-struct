export const PLOT_INITIAL_INTERVALS = 80;
export const PLOT_EVALUATION_LIMIT = 1025;
const MAX_REFINEMENT = 12;
const AXIS_TOLERANCE = 0.0025;
const LOCAL_TOLERANCE = 0.075;

// Subtracting two finite coordinates can overflow when they straddle zero.
export function plotFraction(value: number, start: number, end: number) {
  const span = end - start;
  return Number.isFinite(span)
    ? (value - start) / (span || 1)
    : (value / 2 - start / 2) / (end / 2 - start / 2);
}

export function plotCoordinate(start: number, end: number, fraction: number) {
  if (fraction === 0) return start;
  if (fraction === 1) return end;
  const span = end - start;
  return Number.isFinite(span)
    ? start + fraction * span
    : (1 - fraction) * start + fraction * end;
}

interface Probe<T> {
  x: number;
  value?: T;
}

interface Interval<T> {
  left: Probe<T>;
  middle: Probe<T>;
  right: Probe<T>;
  quarters?: readonly [Probe<T>, Probe<T>];
  depth: number;
}

function supported<T extends { y: number }>(
  samples: readonly Probe<T>[],
  axisLow: number,
  axisHigh: number,
) {
  if (samples.some(({ value }) => !value)) return false;
  const ordinates = samples.map(({ value }) => value!.y);
  const scale = Math.max(
    ...ordinates.map(Math.abs),
    Math.abs(axisLow),
    Math.abs(axisHigh),
  );
  if (!scale) return true;
  const normalized = ordinates.map((y) => y / scale);
  const local = Math.max(...normalized) - Math.min(...normalized);
  const axis = axisHigh / scale - axisLow / scale;
  const tolerance = Math.max(
    AXIS_TOLERANCE * axis,
    LOCAL_TOLERANCE * local,
    8 * Number.EPSILON,
  );
  const last = samples.length - 1;
  return samples.slice(1, last).every(({ x }, index) => {
    const fraction = plotFraction(x, samples[0].x, samples[last].x);
    const chord = plotCoordinate(normalized[0], normalized[last], fraction);
    return Math.abs(normalized[index + 1] - chord) <= tolerance;
  });
}

export function adaptiveSamples<T extends { y: number }>(
  start: number,
  end: number,
  evaluate: (x: number) => T | undefined,
  canEvaluate: () => boolean,
) {
  const samples = new Map<number, Probe<T>>();
  let limited = false;
  function probe(x: number): Probe<T> {
    const prior = samples.get(x);
    if (prior) return prior;
    if (samples.size >= PLOT_EVALUATION_LIMIT || !canEvaluate()) {
      limited = true;
      return { x };
    }
    const value = evaluate(x);
    const result = {
      x,
      value: value && Number.isFinite(value.y) ? value : undefined,
    };
    samples.set(x, result);
    return result;
  }

  const initial = Array.from({ length: PLOT_INITIAL_INTERVALS + 1 }, (_, i) =>
    probe(plotCoordinate(start, end, i / PLOT_INITIAL_INTERVALS)),
  );
  // Use the central 80% of the first finite samples to set the vertical scale.
  // A value near a pole must not dominate the tolerance for the whole curve.
  const values = [...samples.values()]
    .flatMap(({ value }) => (value ? [value.y] : []))
    .sort((a, b) => a - b);
  const last = values.length - 1;
  const axisLow = values[Math.floor(last * 0.1)] ?? 0;
  const axisHigh = values[Math.ceil(last * 0.9)] ?? 0;

  const pending: Interval<T>[] = [];
  for (let i = 0; i < PLOT_INITIAL_INTERVALS; i += 4)
    pending.push({
      left: initial[i],
      middle: initial[i + 2],
      right: initial[i + 4],
      quarters: [initial[i + 1], initial[i + 3]],
      depth: 0,
    });

  // Breadth-first refinement gives each part of the domain a chance to use
  // the budget. Quarter points catch departures that the midpoint can miss.
  const nextInSegment = new Map<Probe<T>, Probe<T>>();
  for (let i = 0; i < pending.length; i++) {
    const { left, right, depth } = pending[i];
    if (!(left.x < right.x)) continue;
    let { middle, quarters } = pending[i];
    if (!(left.x < middle.x && middle.x < right.x)) {
      const x = plotCoordinate(left.x, right.x, 0.5);
      if (!(left.x < x && x < right.x)) {
        // No distinct abscissa fits between these two floating-point values.
        if (left.value && right.value) nextInSegment.set(left, right);
        continue;
      }
      middle = probe(x);
      quarters = undefined;
    }
    const [innerLeft, innerRight] = quarters ?? [
      probe(plotCoordinate(left.x, middle.x, 0.5)),
      probe(plotCoordinate(middle.x, right.x, 0.5)),
    ];
    const samples = [left, innerLeft, middle, innerRight, right];
    if (supported(samples, axisLow, axisHigh)) {
      for (let j = 1; j < samples.length; j++)
        if (samples[j - 1].x < samples[j].x)
          nextInSegment.set(samples[j - 1], samples[j]);
      continue;
    }
    if (limited || depth >= MAX_REFINEMENT) continue;
    if (left.value || innerLeft.value || middle.value)
      pending.push({
        left,
        middle: innerLeft,
        right: middle,
        depth: depth + 1,
      });
    if (middle.value || innerRight.value || right.value)
      pending.push({
        left: middle,
        middle: innerRight,
        right,
        depth: depth + 1,
      });
  }

  const points: (Probe<T> | null)[] = [];
  let previous: Probe<T> | undefined;
  for (const sample of [...samples.values()].sort((a, b) => a.x - b.x)) {
    if (!sample.value) {
      if (points.at(-1) !== null) points.push(null);
      previous = undefined;
      continue;
    }
    if (previous && nextInSegment.get(previous) !== sample) points.push(null);
    points.push(sample);
    previous = sample;
  }
  if (limited && points.at(-1) !== null && (points.at(-1)?.x ?? start) < end)
    points.push(null);
  return { points, evaluations: samples.size, limited };
}
