import type { MathNode } from "mathjs/lib/browser/math.js";
import { canonicalNames, comparisons, matrixNodes, tableColumnId, type statement } from "./syntax";

const greek: Record<string, string> = {
  alpha: "alfa", beta: "beta", gamma: "gama", delta: "delta", epsilon: "épsilon",
  zeta: "zeta", eta: "eta", theta: "teta", iota: "iota", kappa: "capa",
  lambda: "lambda", mu: "mi", nu: "ni", xi: "csi", omicron: "ômicron",
  pi: "pi", rho: "rô", sigma: "sigma", tau: "tau", upsilon: "ípsilon",
  phi: "fi", chi: "qui", psi: "psi", omega: "ômega",
};
const units: Record<string, string> = {
  mm: "milímetro", cm: "centímetro", dm: "decímetro", m: "metro", km: "quilômetro",
  g: "grama", kg: "quilograma", t: "tonelada", N: "newton", kN: "quilonewton",
  kgf: "quilograma-força", tf: "tonelada-força",
  Pa: "pascal", kPa: "quilopascal", MPa: "megapascal", GPa: "gigapascal",
  s: "segundo", ms: "milissegundo", min: "minuto", h: "hora",
  rad: "radiano", deg: "grau", Hz: "hertz",
  K: "kelvin", "°C": "grau Celsius", degC: "grau Celsius", "°F": "grau Fahrenheit", degF: "grau Fahrenheit",
  "ΔK": "diferença em kelvin", DeltaK: "diferença em kelvin",
  "Δ°C": "diferença em graus Celsius", DeltaDegC: "diferença em graus Celsius",
  "Δ°F": "diferença em graus Fahrenheit", DeltaDegF: "diferença em graus Fahrenheit",
};
const operators: Record<string, string> = {
  "+": "mais", "-": "menos", "*": "vezes", "==": "é igual a",
  "!=": "é diferente de", "<": "é menor que", "<=": "é menor ou igual a",
  ">": "é maior que", ">=": "é maior ou igual a", and: "e", or: "ou",
};
const functions: Record<string, string> = {
  sin: "seno", cos: "cosseno", tan: "tangente", exp: "exponencial",
  ln: "logaritmo natural", log: "logaritmo decimal", abs: "valor absoluto",
};
const own = (names: Record<string, string>, key: string) => Object.hasOwn(names, key) ? names[key] : undefined;

export function speakIdentifier(name: string) {
  const [base, ...indexes] = canonicalNames(name).split("_");
  const simple = (part: string) => {
    const letter = own(greek, part.toLowerCase().replace(/^var/, ""));
    return letter ? letter + (/^[A-Z]/.test(part) ? " maiúsculo" : "") : part;
  };
  return [simple(base), ...indexes.map((index) => "subscrito " + (simple(index) || "vazio"))].join(" ");
}

export function speakUnit(unit: string) {
  return unit.replace(/[²³⁴]/g, (c) => "^" + ({ "²": 2, "³": 3, "⁴": 4 }[c]!))
    .split("/").map((part) =>
      part.trim().split(/[\s*·]+/).map((term) => {
        const [name, exponent] = term.split("^");
        const word = own(units, name) ?? (name === "1" ? "um" : speakIdentifier(name));
        return exponent ? `${word} elevado a ${exponent}` : word;
      }).join(" vezes "),
    ).join(" por ");
}

export function speakFormula(
  header: ReturnType<typeof statement>,
  root: MathNode,
  automaticUnit: (name: string) => boolean,
) {
  const unitNode = (node: MathNode) => node.type === "SymbolNode" &&
    (node.name!.startsWith("u__") || (!node.name!.startsWith("v__") && automaticUnit(node.name!)));
  let remaining = 280;
  function show(node: MathNode, depth = 0): string {
    if (--remaining < 0 || depth > 48) return "expressão extensa";
    const child = (part: MathNode) => show(part, depth + 1);
    if (node.type === "ParenthesisNode") return `abre parênteses, ${child(node.content!)}, fecha parênteses`;
    if (node.type === "ConstantNode") return String(node.value).replace(".", ",");
    if (node.type === "SymbolNode") {
      const name = node.name!.replace(/^[uv]__/, "");
      return unitNode(node) ? speakUnit(name) : speakIdentifier(name);
    }
    if (node.type === "AccessorNode")
      return `${child(node.object!)}, índice ${node.index!.dimensions.map(child).join(", ")}, fim do índice`;
    if (node.type === "ArrayNode") {
      const rows = matrixNodes(node);
      return rows
        ? `matriz. ${rows.map((row, i) => `Linha ${i + 1}, ${row.map(child).join(", ")}`).join(". ")}. Fim da matriz`
        : `vetor, ${node.items!.map(child).join(", ")}, fim do vetor`;
    }
    if (node.type === "OperatorNode") {
      const [left, right] = node.args!, op = node.op!;
      if (!right) return `${op === "not" ? "não" : own(operators, op) ?? op} ${child(left)}`;
      if (op === "/") return `fração. Numerador, ${child(left)}. Denominador, ${child(right)}. Fim da fração`;
      if (op === "^") return `${child(left)} elevado a ${child(right)}, fim do expoente`;
      if (op === "*" && left.type === "ConstantNode" && unitNode(right)) return `${child(left)} ${child(right)}`;
      return `${child(left)} ${own(operators, op) ?? op} ${child(right)}`;
    }
    if (node.type === "FunctionNode") {
      const args = node.args!;
      const column = tableColumnId(node);
      if (column) return "dados da coluna " + column;
      const name = typeof node.fn === "object" ? node.fn.name ?? "" : "";
      if (name === "sqrt" && args.length === 1) return `raiz quadrada de ${child(args[0])}, fim da raiz`;
      if (node.piecewise) {
        const branches = args.slice(0, -1).flatMap((condition, i) =>
          i % 2 === 0 ? [`se ${child(condition)}, então ${child(args[i + 1])}`] : [],
        );
        return `casos. ${branches.join(". ")}. Senão, ${child(args.at(-1)!)}. Fim dos casos`;
      }
      const label = own(functions, name) ?? speakIdentifier(node.iteration ?? name);
      return args.length ? `${label}, argumentos ${args.map(child).join(", ")}, fim dos argumentos` : label + ", sem argumentos";
    }
    return "expressão matemática";
  }
  const comparison = (node: MathNode): boolean =>
    node.type === "ParenthesisNode" ? comparison(node.content!) :
    node.type === "OperatorNode" && (comparisons.has(node.op!) || ["and", "or", "not"].includes(node.op!));
  const description = show(root);
  if (header.targets) return "Definição conjunta de " + header.targets.map(speakIdentifier).join(", ") + ", como " + description;
  if (header.name) {
    const name = speakIdentifier(header.name);
    const target = header.params ? `função ${name} de ${header.params.map(speakIdentifier).join(", ")}` : name;
    return `${header.global ? "Definição global" : "Definição"}. Define ${target} como ${description}`;
  }
  if (comparison(root)) return "Comparação. " + description;
  return (header.evaluate ? "Avaliação. " : "Expressão. ") + description;
}
