import math, {
  type MathNode,
  type Scalar,
  type Unit,
} from "mathjs/lib/browser/math.js";
import type { UnitDefinition } from "./model";
import {
  canonicalNames,
  identifier,
  isUnitName,
  normal,
  reservedName,
  tree,
} from "./syntax";
import { thermalFactor, thermalUnit } from "./temperature";

export const MAX_CUSTOM_UNITS = 64;
export const MAX_UNIT_SYMBOL = 32;
export const MAX_UNIT_REFERENCE = 100;

export interface ResolvedUnit {
  symbol: string;
  definition: UnitDefinition;
  quantity: Unit;
}
export interface UnitRegistry {
  names: ReadonlySet<string>;
  units: ReadonlyMap<string, ResolvedUnit>;
  errors: ReadonlyMap<number, string>;
  lookup: (name: string) => Unit;
}

export function unitKey(name: string) {
  return name === "tf" ? "kgf" : name.replace(/^([cm]*m)([23])$/, "$1^$2");
}

export function standardUnit(name: string): Unit {
  if (!isUnitName(name)) throw new Error(`Unidade desconhecida: ${name}.`);
  return math.unit(name === "tf" ? 1000 : 1, unitKey(name));
}

function referenceUnit(name: string) {
  const thermal = thermalUnit(name);
  if (!thermal) return standardUnit(name);
  if (thermal.kind === "absolute" && thermal.scale !== "K")
    throw new Error("Use uma variação de temperatura em uma unidade composta.");
  return math.unit(thermalFactor(thermal), "K");
}

export function unitScale(source: string, resolve = referenceUnit): Scalar {
  const normalized = normal(source);
  if (!/^[\p{L}\p{M}\p{N}_@/*^(). +\-]+$/u.test(normalized))
    throw new Error("Informe um símbolo ou uma expressão de unidades.");
  function scale(node: MathNode): Scalar {
    if (node.type === "ParenthesisNode") return scale(node.content!);
    if (node.type === "ConstantNode") return Number(node.value);
    if (node.type === "SymbolNode")
      return resolve(node.name!.replace(/^u__/, ""));
    if (node.type === "OperatorNode") {
      const [a, b] = node.args!.map(scale);
      if (node.op === "*") return math.multiply(a, b);
      if (node.op === "/") return math.divide(a, b);
      if (node.op === "^" && typeof b === "number" && Number.isFinite(b))
        return math.pow(a, b);
      if (node.op === "-" && node.args!.length === 1) return math.unaryMinus(a);
    }
    throw new Error("Use produtos, quocientes e potências na unidade.");
  }
  const value = scale(tree(normalized));
  const magnitude = typeof value === "number" ? value : value.value;
  if (!Number.isFinite(magnitude) || magnitude <= 0)
    throw new Error("A escala da unidade deve ser positiva e finita.");
  return typeof value !== "number" &&
    value.dimensions.every((power) => power === 0)
    ? magnitude
    : value;
}

const reserved = new Set([
  "casos",
  "and",
  "or",
  "not",
  "xor",
  "mod",
  "to",
  "Infinity",
  "NaN",
  "true",
  "false",
  "null",
  "undefined",
]);
const empty: readonly UnitDefinition[] = [];
const registries = new WeakMap<readonly UnitDefinition[], UnitRegistry>();

export function resolveUnits(
  definitions: readonly UnitDefinition[] = empty,
): UnitRegistry {
  const cached = registries.get(definitions);
  if (cached) return cached;
  const units = new Map<string, ResolvedUnit>();
  const errors = new Map<number, string>();
  const candidates = new Map<string, number[]>();
  definitions.forEach(({ symbol }, index) => {
    const name = canonicalNames(symbol.trim());
    if (!identifier.test(name) || name.length > MAX_UNIT_SYMBOL) {
      errors.set(index, "Informe um símbolo válido que comece por uma letra.");
    } else if (isUnitName(name) || reservedName(name) || reserved.has(name)) {
      errors.set(index, `O símbolo ${symbol} é reservado.`);
    } else {
      const group = candidates.get(name) ?? [];
      group.push(index);
      candidates.set(name, group);
    }
  });
  for (const [name, indices] of candidates)
    if (indices.length > 1)
      for (const index of indices)
        errors.set(index, `Símbolo duplicado: ${name}.`);

  const path: string[] = [];
  function resolve(name: string): Unit {
    const existing = units.get(name);
    if (existing) return existing.quantity;
    const index = candidates.get(name)?.[0];
    if (index === undefined) return referenceUnit(name);
    if (path.includes(name))
      throw new Error(
        `Ciclo de unidades: ${[...path.slice(path.indexOf(name)), name].join(" → ")}.`,
      );
    if (errors.has(index)) throw new Error(errors.get(index));
    const definition = definitions[index];
    path.push(name);
    try {
      if (!Number.isFinite(definition.factor) || definition.factor <= 0)
        throw new Error("O fator deve ser positivo e finito.");
      const base = unitScale(definition.reference, resolve);
      if (typeof base === "number")
        throw new Error("A referência precisa ter dimensão física.");
      const quantity = math.multiply(definition.factor, base) as Unit;
      if (!Number.isFinite(quantity.value) || quantity.value <= 0)
        throw new Error(
          "O fator e a referência produzem uma escala fora do intervalo numérico.",
        );
      units.set(name, { symbol: name, definition, quantity });
      return quantity;
    } catch (error) {
      const detail = error instanceof Error ? error.message : String(error);
      const message = `${definition.symbol}: ${detail}`;
      errors.set(index, message);
      throw new Error(message);
    } finally {
      path.pop();
    }
  }
  for (const name of candidates.keys()) {
    try {
      resolve(name);
    } catch {
      /* Each row keeps its own diagnostic. */
    }
  }
  const registry = {
    names: new Set(candidates.keys()),
    units,
    errors,
    lookup: resolve,
  };
  registries.set(definitions, registry);
  return registry;
}

const dimensionLabels = [
  ["Comprimento", "m"],
  ["Área", "m^2"],
  ["Volume", "m^3"],
  ["Massa", "kg"],
  ["Força", "N"],
  ["Pressão ou tensão", "Pa"],
  ["Tempo", "s"],
  ["Temperatura", "K"],
  ["Ângulo", "rad"],
  ["Energia", "J"],
  ["Potência", "W"],
].map(([label, unit]) => ({ label, base: math.unit(1, unit) }));

export function dimensionText(value: Scalar) {
  if (typeof value === "number") return "adimensional";
  const unit = value.formatUnits();
  const label = dimensionLabels.find(({ base }) =>
    value.equalBase(base),
  )?.label;
  return label ? `${label.toLowerCase()} (${unit})` : unit;
}
