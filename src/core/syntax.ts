import { ITERATION_FUNCTIONS, iterationIndices, type IterationName } from "./iteration";
import { columnReference, TABLE_FUNCTION, tableColumnIdentifier } from "./table";
import {
  thermalNames,
  thermalNotation,
  thermalSymbol,
  thermalUnit,
} from "./temperature";
import math, { type MathNode } from "mathjs/lib/browser/math.js";
import { nativeFunctions } from "./nativeFunctions";

import { matrixHasEmptyCells, matrixLine, matrixShape, MAX_MATRIX_SIDE } from "./matrix";

export const identifier = /^[\p{L}][\p{L}\p{N}\p{M}_]*$/u;
const unitGroups = [
  ["Comprimento", "mm cm dm m km in ft"],
  ["Área", "mm2 cm2 m2"],
  ["Volume", "mm3 cm3 m3 L l mL"],
  ["Massa", "kg g mg"],
  ["Força", "N kN MN kgf tf"],
  ["Pressão ou tensão", "Pa kPa MPa GPa psi"],
  ["Tempo", "s ms min h"],
  ["Frequência", "Hz"],
  ["Ângulo", "rad deg"],
  ["Temperatura", thermalNames.join(" ")],
  ["Corrente elétrica", "A"],
  ["Tensão elétrica", "V"],
  ["Potência", "W kW"],
  ["Energia", "J kJ"],
];
export const unitsByName: ReadonlyMap<string, string> = new Map(
  unitGroups.flatMap(([dimension, names]) =>
    names.split(" ").map((name) => [name, dimension] as const),
  ),
);
const numberLiteral =
  "(?<![\\p{L}\\p{N}_.])(?:\\d+(?:\\.\\d*)?|\\.\\d+)(?:[eE][+-]?\\d+)?";
const compactTemperature = new RegExp(
  `(${numberLiteral})(?=(?:Delta)?°[CF]|DeltaK(?![\\p{L}\\p{N}_]))`, "gu",
);
function unitPatterns(extra?: ReadonlySet<string>) {
  const names = [...unitsByName.keys(), "Δ°C", "Δ°F", "°C", "°F", "ΔK", ...(extra ?? [])];
  const listed = names.sort((a, b) => b.length - a.length).join("|");
  const boundary = "[\\p{L}\\p{M}\\p{N}_]";
  const term = `(?:${listed})(?!${boundary})(?:\\s*\\^\\s*-?\\d+)?`;
  return {
    key: extra?.size ? JSON.stringify([...extra].sort()) : "",
    quantitySuffix: new RegExp(`(${numberLiteral})(?:\\s+|(?=Δ(?:°[CF]|K)|°[CF]))(${term}(?:\\s*[*/]\\s*${term})*)`, "gu"),
    namesOfUnits: new RegExp(`(?<!${boundary})(?:${listed})(?!${boundary})`, "gu"),
  };
}
const standardUnitPatterns = unitPatterns();
const customUnitPatterns = new WeakMap<ReadonlySet<string>, ReturnType<typeof unitPatterns>>();
function patternsFor(extra?: ReadonlySet<string>) {
  if (!extra?.size) return standardUnitPatterns;
  let patterns = customUnitPatterns.get(extra);
  if (!patterns) {
    patterns = unitPatterns(extra);
    customUnitPatterns.set(extra, patterns);
  }
  return patterns;
}
export const ROOT_FUNCTION = "raiz";
export const LINEAR_FUNCTION = "resolverLinear";
export const INTERPOLATION_FUNCTION = "interpolar";
export const MATRIX_FUNCTIONS = ["transposta", "linha", "coluna"] as const;
export const builtins = new Set(nativeFunctions.keys());
export const constants = new Map([
  ["pi", Math.PI],
  ["e", Math.E],
]);
// The ASCII spelling is the portable name in the worksheet tree.
export const greekNames = new Map(
  Object.entries({
    alpha: "α",
    beta: "β",
    gamma: "γ",
    delta: "δ",
    epsilon: "ε",
    zeta: "ζ",
    eta: "η",
    theta: "θ",
    iota: "ι",
    kappa: "κ",
    lambda: "λ",
    mu: "μ",
    nu: "ν",
    xi: "ξ",
    omicron: "ο",
    pi: "π",
    rho: "ρ",
    sigma: "σ",
    tau: "τ",
    upsilon: "υ",
    phi: "φ",
    chi: "χ",
    psi: "ψ",
    omega: "ω",
    Gamma: "Γ",
    Delta: "Δ",
    Theta: "Θ",
    Lambda: "Λ",
    Xi: "Ξ",
    Pi: "Π",
    Sigma: "Σ",
    Upsilon: "Υ",
    Phi: "Φ",
    Psi: "Ψ",
    Omega: "Ω",
    varepsilon: "ϵ",
    vartheta: "ϑ",
    varphi: "ϕ",
    varpi: "ϖ",
    varrho: "ϱ",
    varsigma: "ς",
  }),
);
const greekInput = new Map(
  [...greekNames].map(([name, glyph]) => [glyph, name]),
);
export function canonicalNames(source: string) {
  return source
    .normalize("NFC")
    .replace(/\p{Script=Greek}/gu, (glyph) => greekInput.get(glyph) ?? glyph);
}
export function prettyName(name: string) {
  const [base, ...suffix] = name.split("_");
  return [greekNames.get(base) ?? base, ...suffix].join("_");
}
export function normal(source: string) {
  return thermalNotation(
    canonicalNames(source).replace(compactTemperature, "$1 "),
  )
    .trim()
    .replaceAll("−", "-")
    .replace(/[·×⋅]/g, "*")
    .replaceAll("÷", "/")
    .replaceAll("²", "^2")
    .replaceAll("³", "^3")
    .replaceAll("⁴", "^4")
    .replace(/(\d),(?=\d)/g, "$1.")
    .replaceAll(";", ",");
}
export function unitSpelling(name: string) {
  const unit = thermalUnit(name);
  return unit ? thermalSymbol(unit) : name;
}
export function isUnitName(name: string) {
  return unitsByName.has(name);
}
const trees = new Map<string, { node: MathNode; expression: Syntax }>();
const rootCallPrefix = /(?<![\p{L}\p{N}\p{M}_])raiz\s*\(\s*$/u;
const blockNames = ["casos", ...ITERATION_FUNCTIONS] as const;
const blockTokens = new RegExp(`(?<![\\p{L}\\p{N}\\p{M}_@$])(${blockNames.join("|")})\\s*\\{|[{}]`, "gu");
function lowerBlocks(source: string, aliases: ReadonlyMap<string, string>) {
  const braces: boolean[] = [];
  let invalid = false;
  const lowered = source.replace(blockTokens, (token, name?: string) => {
    if (token === "}" && braces.length === 0) invalid = true;
    if (token === "}") return braces.pop() ? ")" : "}";
    braces.push(!!name);
    return name ? aliases.get(name) + "(" : token;
  });
  if (invalid || braces.length) throw new Error("Confira as chaves da expressão.");
  return lowered;
}
function parsed(source: string, unitNames?: ReadonlySet<string>) {
  const { key, quantitySuffix, namesOfUnits } = patternsFor(unitNames);
  const norm = normal(source);
  if (!norm || norm.length > 1200)
    throw new Error("A expressão deve ter entre 1 e 1.200 caracteres.");
  if (matrixHasEmptyCells(source))
    throw new Error("A matriz tem uma célula vazia. Preencha-a no editor de células.");
  const cacheKey = key ? key + "\0" + norm : norm;
  const cached = trees.get(cacheKey);
  if (cached) return cached;
  const tagged = norm
    .replace(/≥|≤|≠|&&|\|\||[∧∨¬]/g, (op) =>
      ({ "≥": ">=", "≤": "<=", "≠": "!=", "&&": " and ", "∧": " and ",
        "||": " or ", "∨": " or ", "¬": " not " })[op] ?? op,
    )
    .replace(/(?<![=!<>:])=(?!=)/g, "==")
    .replace(
      /([@$])([\p{L}][\p{L}\p{N}\p{M}_]*)/gu,
      (_, role: string, name: string) => (role === "@" ? "u__" : "v__") + name,
    )
    .replace(
      quantitySuffix,
      (_, n: string, suffix: string) =>
        n + " " + suffix.replace(namesOfUnits, (name) => "u__" + name),
    );
  // math.js accepts only part of Unicode's identifier repertoire. Token aliases
  // let the worksheet own its naming rules without exposing parser internals.
  const aliases = new Map<string, string>();
  const blockAliases = new Map<string, string>();
  const blockByAlias = new Map<string, (typeof blockNames)[number]>();
  for (const name of blockNames) {
    let alias = `mathstruct__${name}`;
    while (tagged.includes(alias) || blockByAlias.has(alias)) alias += "x";
    blockAliases.set(name, alias);
    blockByAlias.set(alias, name);
  }
  const input = lowerBlocks(tagged, blockAliases).replace(
    /(?<![\p{L}\p{N}\p{M}_])[\p{L}][\p{L}\p{N}\p{M}_]*/gu,
    (name) => {
      if (/^[A-Za-z][A-Za-z0-9_]*$/.test(name)) return name;
      let alias = "unicode__" + aliases.size;
      while (tagged.includes(alias) || aliases.has(alias)) alias += "x";
      aliases.set(alias, name);
      return alias;
    },
  );
  let node: MathNode;
  try {
    node = math.parse(input);
    function restore(n: MathNode) {
      if (n.name && aliases.has(n.name)) n.name = aliases.get(n.name)!;
      if (n.type === "FunctionNode" && typeof n.fn === "object") {
        const block = blockByAlias.get(n.fn.name);
        if (block === "casos") n.piecewise = true;
        else if (block) n.iteration = block;
      }
      if (typeof n.fn === "object" && aliases.has(n.fn.name))
        n.fn.name = aliases.get(n.fn.name)!;
      formulaChildren(n).forEach(restore);
    }
    restore(node);
  } catch {
    throw new Error("Expressão incompleta ou com sintaxe inválida.");
  }
  if (trees.size > 2048) trees.clear();
  const formula = { node, expression: expression(node) };
  trees.set(cacheKey, formula);
  return formula;
}
export function tree(source: string, unitNames?: ReadonlySet<string>) {
  return parsed(source, unitNames).node;
}
export function formulaChildren(node: MathNode): readonly MathNode[] {
  if (node.type === "ArrayNode") return node.items!;
  if (node.type === "AccessorNode")
    return [node.object!, ...node.index!.dimensions];
  if (node.content) return [node.content];
  return node.args ?? [];
}
export function reservedName(name: string) {
  return (
    name.startsWith("u__") ||
    name.startsWith("v__") ||
    constants.has(name) ||
    builtins.has(name)
  );
}
const assignmentOperator = /::=|[≔≡]|:=|:(?!=)/;

export function statement(source: string) {
  const raw = canonicalNames(source).trim();
  const evaluate = /(?<![:=<>!])=$/.test(raw);
  const clean = evaluate ? raw.slice(0, -1).trimEnd() : raw;
  const operator = assignmentOperator.exec(clean);
  if (!operator)
    return { name: "", params: null, targets: null, evaluate, body: clean, global: false };
  const lhs = clean.slice(0, operator.index).trim();
  const global = /::=|[≔≡]/.test(operator[0]);
  const body = clean.slice(operator.index + operator[0].length).trim();
  if (lhs.startsWith("[") && lhs.endsWith("]")) {
    const targets = lhs.slice(1, -1).split(";").map((name) => name.trim());
    if (global) throw new Error("Use := para a atribuição conjunta na folha.");
    if (targets.length < 2 || targets.length > MAX_MATRIX_SIDE ||
        targets.some((name) => !identifier.test(name) || reservedName(name)) ||
        new Set(targets).size !== targets.length)
      throw new Error("Informe de 2 a " + MAX_MATRIX_SIDE + " nomes distintos em [a; b] antes de :=.");
    return { name: "", params: null, targets, evaluate, body, global: false };
  }
  const match = /^([\p{L}][\p{L}\p{N}\p{M}_]*)(?:\(([^()]*)\))?$/u.exec(lhs);
  if (!match || reservedName(match[1]))
    throw new Error(
      "Use um nome de variável ou uma função, como M(x), antes de " +
        (global ? "::=." : ":=."),
    );
  const params =
    match[2] === undefined ? null : match[2].split(/[;,]/).map((x) => x.trim());
  if (
    params &&
    (!params.length ||
      params.length > 6 ||
      params.some((p) => !identifier.test(p) || reservedName(p)) ||
      new Set(params).size !== params.length)
  )
    throw new Error("Confira os argumentos da função.");
  return {
    name: match[1],
    params,
    targets: null,
    evaluate,
    body,
    global,
  };
}
export const comparisons = new Set(["==", "!=", "<", "<=", ">", ">="]);
const binaryRanks = new Map([
  ["or", 1], ["and", 2],
  ...[...comparisons].map((op): [string, number] => [op, 3]),
  ["+", 4], ["-", 4], ["*", 5], ["/", 5], ["^", 7],
]);
export function operatorRank(op: string, arity: number) {
  return arity === 1 ? 6 : binaryRanks.get(op)!;
}
export function tableColumnId(node: MathNode) {
  const arg = node.args?.[0];
  if (
    node.type === "FunctionNode" && typeof node.fn === "object" &&
    node.fn.name === TABLE_FUNCTION && node.args?.length === 1 &&
    arg?.type === "SymbolNode" && arg.name && tableColumnIdentifier.test(arg.name)
  ) return arg.name;
}

export function iterationParts(name: IterationName, args: readonly MathNode[]) {
  const bindings = iterationIndices(name, args.length);
  if (bindings === undefined) {
    const signature = name === "intervalo" ? "intervalo{início; segundo; limite}"
      : name === "matriz" ? "matriz{i; j; linhas; colunas; parcela}"
      : "somatorio{vetor}, somatorio{i; vetor; parcela} ou somatorio{i; início; passo; limite; parcela}";
    throw new Error(`Use ${signature}.`);
  }
  const indices = args.slice(0, bindings).map(node => {
    const index = node.name ?? "";
    if (node.type !== "SymbolNode" || !identifier.test(index) || reservedName(index))
      throw new Error("Informe um nome de índice local, como i ou j.");
    return index;
  });
  if (new Set(indices).size !== indices.length)
    throw new Error("Use nomes diferentes para os índices de linha e coluna.");
  return {
    indices,
    inputs: bindings ? args.slice(bindings, -1) : args,
    body: bindings ? args.at(-1) : undefined,
  };
}

export type Syntax =
  | { n: number }
  | { symbol: string }
  | { tableColumn: string }
  | { unit: string }
  | { variable: string }
  | { constant: string }
  | { cases: { condition: Syntax; value: Syntax }[]; otherwise: Syntax }
  | { vector: Syntax[] }
  | { matrix: Syntax[][] }
  | { collection: Syntax; index: Syntax; column?: Syntax }
  | { op: string; args: Syntax[] }
  | { iteration: IterationName; args: Syntax[] }
  | { call: string; args: Syntax[] };
function expression(node: MathNode, depth = 0): Syntax {
  if (depth > 64) throw new Error("Expressão muito profunda.");
  if (node.type === "ParenthesisNode")
    return expression(node.content!, depth + 1);
  if (node.type === "ConstantNode") {
    if (typeof node.value !== "number" || !Number.isFinite(node.value))
      throw new Error("Número inválido.");
    return { n: node.value };
  }
  if (node.type === "SymbolNode" && node.name && identifier.test(node.name))
    return node.name!.startsWith("u__")
      ? { unit: node.name!.slice(3) }
      : node.name.startsWith("v__")
        ? { variable: node.name.slice(3) }
        : constants.has(node.name)
          ? { constant: node.name }
          : { symbol: node.name! };
  if (node.type === "ArrayNode") {
    if (!node.items?.length) throw new Error("Informe ao menos um elemento do vetor.");
    const rows = matrixNodes(node);
    if (rows) return { matrix: rows.map((row) => row.map((cell) => expression(cell, depth + 2))) };
    return { vector: node.items.map((item) => expression(item, depth + 1)) };
  }
  if (node.type === "AccessorNode") {
    const index = node.index!;
    if (node.optionalChaining || index.dotNotation || ![1, 2].includes(index.dimensions.length))
      throw new Error("Use um índice para vetores e dois para matrizes, entre colchetes.");
    return {
      collection: expression(node.object!, depth + 1),
      index: expression(index.dimensions[0], depth + 1),
      ...(index.dimensions.length === 2 ? { column: expression(index.dimensions[1], depth + 1) } : {}),
    };
  }
  const column = tableColumnId(node);
  if (column) return { tableColumn: column };
  const args = (node.args ?? []).map((a) => expression(a, depth + 1));
  if (node.iteration) {
    iterationParts(node.iteration, node.args ?? []);
    return { iteration: node.iteration, args };
  }
  if (node.piecewise) {
    if (args.length < 3 || args.length % 2 !== 1)
      throw new Error("Informe uma condição, seu valor e uma alternativa final em casos{…}.");
    const cases = [];
    for (let i = 0; i < args.length - 1; i += 2)
      cases.push({ condition: args[i], value: args[i + 1] });
    return { cases, otherwise: args.at(-1)! };
  }
  if (node.type === "OperatorNode" && (binaryRanks.has(node.op!) || node.op === "not"))
    return { op: node.op!, args };
  if (
    node.type === "FunctionNode" &&
    typeof node.fn === "object" &&
    node.fn.type === "SymbolNode" &&
    identifier.test(node.fn.name)
  ) {
    if (!args.length) throw new Error("Informe os argumentos da função.");
    return { call: node.fn.name, args };
  }
  throw new Error(
    node.op
      ? "Operador ainda sem representação: " + node.op + "."
      : "Esta construção ainda não tem representação na folha.",
  );
}
export function matrixNodes(node: MathNode): MathNode[][] | undefined {
  const items = node.items ?? [];
  if (!items.some((item) => item.type === "ArrayNode")) return;
  if (items.some((item) => item.type !== "ArrayNode"))
    throw new Error("Escreva cada linha da matriz entre colchetes.");
  const rows = items.map((item) => item.items ?? []);
  matrixShape(rows);
  if (rows.some((row) => row.some((cell) => cell.type === "ArrayNode")))
    throw new Error("Use apenas duas dimensões na matriz.");
  return rows;
}
export function formulaSyntax(source: string, unitNames?: ReadonlySet<string>) {
  try {
    const s = statement(source);
    return {
      name: s.name || null,
      parameters: s.params,
      ...(s.targets ? { targets: s.targets } : {}),
      ...(s.global ? { scope: "global" as const } : {}),
      ...(s.evaluate ? { evaluate: true } : {}),
      expression: parsed(s.body, unitNames).expression,
    };
  } catch {
    return undefined;
  }
}

// Print only the parentheses required to reconstruct this exact tree, including
// right-nested sums/products (which can differ in floating-point arithmetic).
function linearExpression(node: Syntax, parent = 0): string {
  if ("n" in node) return String(node.n);
  if ("symbol" in node) return node.symbol;
  if ("tableColumn" in node) return columnReference(node.tableColumn);
  if ("unit" in node) return "@" + unitSpelling(node.unit);
  if ("variable" in node) return "$" + node.variable;
  if ("constant" in node) return node.constant;
  if ("cases" in node) {
    const pieces = node.cases.flatMap(({ condition, value }) => [condition, value]);
    return "casos{" + [...pieces, node.otherwise].map((part) => linearExpression(part)).join("; ") + "}";
  }
  if ("vector" in node)
    return "[" + node.vector.map((item) => linearExpression(item)).join("; ") + "]";
  if ("matrix" in node)
    return matrixLine(node.matrix.map((row) => row.map((cell) => linearExpression(cell))));
  if ("collection" in node) {
    // Bracket access binds more tightly than any operator, including powers.
    const collection = linearExpression(node.collection, 8);
    const target = "n" in node.collection ? "(" + collection + ")" : collection;
    return target + "[" + linearExpression(node.index) +
      (node.column ? "; " + linearExpression(node.column) : "") + "]";
  }
  if ("iteration" in node)
    return node.iteration + "{" + node.args.map(arg => linearExpression(arg)).join("; ") + "}";
  if ("call" in node)
    return (
      node.call +
      "(" +
      node.args.map((a) => linearExpression(a)).join("; ") +
      ")"
    );
  const { op, args } = node;
  const rank = operatorRank(op, args.length);
  let out: string;
  if (args.length === 1)
    out = (op === "not" ? "not " : op) + linearExpression(args[0], rank);
  else if (
    op === "*" &&
    "n" in args[0] &&
    "unit" in args[1] &&
    isUnitName(args[1].unit)
  )
    out = String(args[0].n) + " " + unitSpelling(args[1].unit);
  else {
    const left = linearExpression(
      args[0],
      rank + (op === "^" || comparisons.has(op) ? 1 : 0),
    );
    const right = linearExpression(args[1], rank + (op === "^" ? 0 : 1));
    const sign = op === "and" ? "&&" : op === "or" ? "||" : op;
    out = left + (op === "^" ? sign : " " + sign + " ") + right;
  }
  return rank < parent ? "(" + out + ")" : out;
}
export function canonicalLinear(source: string) {
  const syntax = formulaSyntax(source);
  if (!syntax) return source;
  return (
    statementPrefix(statement(source)) +
    linearExpression(syntax.expression) +
    (syntax.evaluate ? " =" : "")
  );
}

export function statementPrefix(s: ReturnType<typeof statement>) {
  if (s.targets) return "[" + s.targets.join("; ") + "] := ";
  const params = s.params ? "(" + s.params.join("; ") + ")" : "";
  return s.name ? s.name + params + (s.global ? " ::= " : " := ") : "";
}

export interface SymbolToken {
  name: string;
  start: number;
  end: number;
  prefix: string;
  call: boolean;
  literalUnit: boolean;
}
// Offsets refer to the original UTF-16 source, so role changes replace one token.
export function symbolTokens(source: string, unitNames?: ReadonlySet<string>): SymbolToken[] {
  const { quantitySuffix } = patternsFor(unitNames);
  const assignment = assignmentOperator.exec(source);
  const offset = assignment ? assignment.index + assignment[0].length : 0;
  const body = source.slice(offset);
  const quantities = [...body.matchAll(quantitySuffix)].map((m) => ({
    start: m.index!,
    end: m.index! + m[0].length,
  }));
  return [
    ...body.matchAll(
      /(?:(?<![\p{L}\p{N}\p{M}_])|(?<=\d)(?=Δ(?:°[CF]|K)|°[CF]))([@$]?)((?:Δ|Delta)?°[CF]|[\p{L}][\p{L}\p{N}\p{M}_]*)/gu,
    ),
  ].filter((m) => m[1] || m[2] !== "casos" ||
    !body.slice(m.index! + m[0].length).trimStart().startsWith("{")
  ).map((m) => ({
    name: thermalNotation(canonicalNames(m[2])),
    prefix: m[1],
    start: offset + m.index!,
    end: offset + m.index! + m[0].length,
    literalUnit: quantities.some(
      (q) => m.index! >= q.start && m.index! < q.end,
    ),
    call:
      body.slice(m.index! + m[0].length).trimStart().startsWith("(") ||
      rootCallPrefix.test(body.slice(0, m.index!)),
  }));
}
export function setTokenRole(
  source: string,
  token: SymbolToken,
  role: "auto" | "variable" | "unit" | "constant",
  unitNames?: ReadonlySet<string>,
) {
  if (token.call)
    throw new Error("O nome de uma chamada identifica uma função.");
  if (role === "unit" && !isUnitName(token.name) && !unitNames?.has(token.name))
    throw new Error("Unidade desconhecida: " + token.name);
  if (role === "constant" && !constants.has(token.name))
    throw new Error("Constante desconhecida: " + token.name);
  if (role === "variable" && reservedName(token.name))
    throw new Error("Este nome é reservado.");
  const next =
    source.slice(0, token.start) +
    (role === "unit" ? "@" : role === "variable" ? "$" : "") +
    token.name +
    source.slice(token.end);
  if (next.length > 1200) throw new Error("A equação excede 1200 caracteres.");
  return next;
}
