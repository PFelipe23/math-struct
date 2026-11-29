// Internal names are valid identifiers in the portable expression tree.
const scales = {
  K: { symbol: "K", size: [1, 1], reference: 273.15 },
  degC: { symbol: "°C", size: [1, 1], reference: 0 },
  degF: { symbol: "°F", size: [5, 9], reference: 32 },
} as const;
type Scale = keyof typeof scales;
const differences = {
  K: "DeltaK",
  degC: "DeltaDegC",
  degF: "DeltaDegF",
} as const;
export type TemperatureKind = "absolute" | "difference";
export interface ThermalUnit {
  scale: Scale;
  kind: TemperatureKind;
}
export interface Temperature extends ThermalUnit {
  kelvin: number;
  coordinate: number;
}
const units = new Map<string, ThermalUnit>();
for (const scale of Object.keys(scales) as Scale[]) {
  units.set(scale, { scale, kind: "absolute" });
  units.set(differences[scale], { scale, kind: "difference" });
}
export const thermalNames = [...units.keys()];
export function thermalUnit(name: string) {
  return units.get(name);
}
export function thermalNotation(text: string) {
  return text
    .replace(
      /(Δ|Delta)?°([CF])/g,
      (_, delta, scale) => (delta ? "DeltaDeg" : "deg") + scale,
    )
    .replace(/ΔK\b/g, "DeltaK");
}
export function thermalSymbol(unit: ThermalUnit) {
  return (unit.kind === "difference" ? "Δ" : "") + scales[unit.scale].symbol;
}
function toKelvinDifference(n: number, scale: Scale) {
  const [num, den] = scales[scale].size;
  return (n * num) / den;
}
function fromKelvinDifference(k: number, scale: Scale) {
  const [num, den] = scales[scale].size;
  return (k * den) / num;
}
export function thermalFactor(unit: ThermalUnit) {
  return toKelvinDifference(1, unit.scale);
}
function coordinateAt(k: number, unit: ThermalUnit) {
  if (unit.kind === "difference" || unit.scale === "K")
    return fromKelvinDifference(k, unit.scale);
  return (
    fromKelvinDifference(k - 273.15, unit.scale) + scales[unit.scale].reference
  );
}
export function thermalValue(
  kelvin: number,
  unit: ThermalUnit,
  coordinate = coordinateAt(kelvin, unit),
): Temperature {
  if (!Number.isFinite(kelvin) || !Number.isFinite(coordinate))
    throw new Error("A temperatura deve ser finita.");
  if (unit.kind === "absolute" && kelvin < 0)
    throw new Error("Temperatura absoluta abaixo de zero kelvin.");
  return { kind: unit.kind, scale: unit.scale, kelvin, coordinate };
}
export function temperatureAt(n: number, unit: ThermalUnit) {
  const k =
    unit.kind === "difference" || unit.scale === "K"
      ? toKelvinDifference(n, unit.scale)
      : toKelvinDifference(n - scales[unit.scale].reference, unit.scale) +
        273.15;
  return thermalValue(k, unit, n);
}
export function measureTemperature(t: Temperature, target?: ThermalUnit) {
  const unit = target ?? t;
  // A plain output scale is also usable for a difference; the result keeps Δ.
  if (t.kind === "absolute" && unit.kind === "difference")
    throw new Error(
      "Uma temperatura absoluta requer uma escala absoluta de saída.",
    );
  const output = { scale: unit.scale, kind: t.kind };
  return {
    n: unit.scale === t.scale ? t.coordinate : coordinateAt(t.kelvin, output),
    u: thermalSymbol(output),
  };
}
export function combineTemperatures(
  op: string,
  a: Temperature,
  b: Temperature,
) {
  if (op === "+" && a.kind === "absolute" && b.kind === "absolute")
    throw new Error(
      "Não é possível somar duas temperaturas absolutas. Some uma variação a uma temperatura.",
    );
  if (op === "-" && a.kind === "difference" && b.kind === "absolute")
    throw new Error(
      "Não é possível subtrair uma temperatura absoluta de uma variação.",
    );
  const kind =
    op === "-" && a.kind === b.kind
      ? "difference"
      : a.kind === "absolute" || b.kind === "absolute"
        ? "absolute"
        : "difference";
  const scale =
    a.kind === "difference" && b.kind === "absolute" ? b.scale : a.scale;
  const left = measureTemperature(a, { scale, kind: a.kind }).n;
  const right = measureTemperature(b, { scale, kind: b.kind }).n;
  return temperatureAt(op === "+" ? left + right : left - right, {
    kind,
    scale,
  });
}
