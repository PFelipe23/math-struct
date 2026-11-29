import { thermalNotation } from "./temperature";
import { matrixLine, matrixShape } from "./matrix";
import {
  canonicalLinear,
  greekNames,
  isUnitName,
  constants,
  identifier,
} from "./syntax";

const words = new Map(
  Object.entries({
    cdot: "*",
    times: "*",
    div: "/",
    coloneq: ":=",
    coloneqq: ":=",
    equiv: "::=",
    colon: ":",
    lparen: "(",
    rparen: ")",
    lbrack: "[",
    rbrack: "]",
    le: "<=",
    leq: "<=",
    ge: ">=",
    geq: ">=",
    ne: "!=",
    neq: "!=",
    lt: "<",
    gt: ">",
    land: " && ",
    wedge: " && ",
    lor: " || ",
    vee: " || ",
    neg: " not ",
    in: " ∈ ",
    lnot: " not ",
    sin: "sin",
    cos: "cos",
    tan: "tan",
    ln: "ln",
    log: "log",
    exp: "exp",
    min: "min",
    max: "max",
  }),
);
const styledNames = new Set([
  "mathrm",
  "mathit",
  "operatorname",
  "text",
  "mathnormal",
  "mathbf",
  "mathsf",
  "mathtt",
  "mathcal",
  "mathbb",
  "boldsymbol",
  "bm",
  "mathbin",
  "mathrel",
  "mathpunct",
]);
export function fromLatex(latex: string, semantic = false): string {
  const s = latex
    .replace(/\^\s*\{?\\circ\s*\}?|\\degree\b\s*/g, "°")
    .replace(/\\(?:left|right|mleft|mright)\b/g, "")
    .replace(/\\\\|\\(?:,|;|:|!|quad\b|qquad\b| )|~/g, (token) =>
      token === "\\\\" ? token : " ",
    )
    .replaceAll("{,}", ",");
  let i = 0;
  let role: string | undefined;
  const rowEnd = "\\\\";
  const casesEnd = "\\end{cases}";
  function readCases(depth: number): string {
    const parts = [];
    while (i < s.length) {
      const value = read(false, depth + 1, casesEnd).trim();
      if (s[i++] !== "&" || !value)
        throw new Error("Preencha o valor e a condição de cada trecho.");
      const test = read(false, depth + 1, casesEnd).trim();
      if (test === "senão" && parts.length && s.startsWith(casesEnd, i)) {
        i += casesEnd.length;
        return "casos{" + [...parts, value].join("; ") + "}";
      }
      const condition = test.replace(/^se\s+/, "");
      if (!condition || test === "senão" || !s.startsWith(rowEnd, i))
        throw new Error("Informe a condição de cada trecho e use senão na última linha.");
      parts.push(condition, value);
      i += rowEnd.length;
    }
    throw new Error("Informe uma alternativa final para a função por trechos.");
  }
  function readMatrix(depth: number, environment: string): string {
    const end = "\\end{" + environment + "}";
    const rows: string[][] = [];
    let row: string[] = [];
    while (i < s.length) {
      const cell = read(false, depth + 1, end).trim();
      if (!cell) throw new Error("Preencha a célula vazia da matriz.");
      row.push(cell);
      if (s[i] === "&") {
        i++;
        continue;
      }
      rows.push(row);
      if (s.startsWith(end, i)) {
        i += end.length;
        matrixShape(rows);
        return matrixLine(rows);
      }
      if (!s.startsWith(rowEnd, i)) break;
      i += rowEnd.length;
      row = [];
    }
    throw new Error("Matriz incompleta.");
  }
  function readSum(depth: number) {
    let lower: string | undefined;
    let upper: string | undefined;
    while (i < s.length) {
      if (s[i] === " ") {
        i++;
        continue;
      }
      const limits = /^\\(?:no)?limits\b/.exec(s.slice(i));
      if (limits) i += limits[0].length;
      else if (s[i] === "_" && lower === undefined) {
        i++;
        lower = group(depth);
      } else if (s[i] === "^" && upper === undefined) {
        i++;
        upper = group(depth);
      } else break;
    }
    let body: string;
    if (s[i] === "(") {
      i++;
      body = read(false, depth + 1, undefined, true);
    } else if (s[i] === "{") body = group(depth);
    else throw new Error("Escreva a parcela do somatório entre parênteses.");
    if (!body.trim()) throw new Error("Informe a parcela do somatório.");
    if (lower === undefined && upper === undefined) return `somatorio{${body}}`;
    const over = /^(.*?)∈(.+)$/s.exec(lower ?? "");
    if (over && upper === undefined) return `somatorio{${over[1]}; ${over[2]}; ${body}}`;
    const bounds = /^(.*?)=(.+?)(?:;\s*Delta\s*=(.+))?$/s.exec(lower ?? "");
    if (!bounds || upper === undefined)
      throw new Error("Informe o índice, o início e o limite do somatório.");
    return `somatorio{${bounds[1]}; ${bounds[2]}; ${bounds[3] ?? "1"}; ${upper}; ${body}}`;
  }
  function group(depth: number): string {
    while (s[i] === " ") i++;
    if (i >= s.length || s[i] === "}") throw new Error("Expressão incompleta.");
    const token = s[i++];
    const value = atom(token, depth + 1, "");
    if (!value.trim()) throw new Error("Preencha o espaço vazio da fórmula.");
    return value;
  }
  function atom(c: string, depth: number, previous: string): string {
    if (depth > 64) throw new Error("Expressão muito profunda.");
    if (c === "{") return read(true, depth + 1);
    if (c === "^") return "^(" + group(depth) + ")";
    if (c === "_") {
      const name = group(depth).trim().replace(/^@/, "");
      if (!/^[\p{L}\p{N}_]+$/u.test(name))
        throw new Error("Use letras, dígitos ou _ no subscrito literal.");
      return "_" + name;
    }
    if (c !== "\\") return c;
    if (s[i] === "_" || s[i] === "$" || s[i] === "{" || s[i] === "}") return s[i++];
    const cmd = /^[A-Za-z]+/.exec(s.slice(i))?.[0];
    if (!cmd) throw new Error("Comando LaTeX não reconhecido.");
    i += cmd.length;
    const adjacent = /[\p{L}\p{N})]$/u.test(previous.trimEnd());
    if (["frac", "dfrac", "tfrac"].includes(cmd)) {
      const a = group(depth),
        b = group(depth);
      return (adjacent ? " * " : "") + "((" + a + ")/(" + b + "))";
    }
    if (cmd === "sum") return (adjacent ? " * " : "") + readSum(depth);
    if (cmd === "sqrt") {
      if (s.slice(i).trimStart().startsWith("["))
        throw new Error(
          "A raiz com índice ainda não tem representação na folha.",
        );
      return (adjacent ? " * " : "") + "sqrt(" + group(depth) + ")";
    }
    if (cmd === "placeholder")
      throw new Error("Preencha o espaço vazio da fórmula.");
    if (cmd === "begin") {
      const environment = group(depth);
      if (environment === "cases") return " " + readCases(depth);
      if (["matrix", "bmatrix", "pmatrix"].includes(environment))
        return (adjacent ? " * " : "") + readMatrix(depth, environment);
      throw new Error("Ambiente LaTeX ainda não suportado: " + environment + ".");
    }
    if (cmd === "htmlData") {
      const attribute = group(depth);
      const match = /^ms-role=(auto|variable|unit|constant)$/.exec(attribute);
      if (!match) throw new Error("Marcação de símbolo desconhecida.");
      const previousRole = role;
      role = match[1];
      const name = thermalNotation(group(depth).trim());
      role = previousRole;
      if (!identifier.test(name))
        throw new Error("A marcação de papel deve conter um único nome.");
      if (match[1] === "unit") return " @" + name;
      if (match[1] === "variable") return " $" + name;
      if (match[1] === "constant" && !constants.has(name))
        throw new Error("Constante desconhecida: " + name);
      return name;
    }
    if (["textcolor", "colorbox"].includes(cmd)) {
      group(depth);
      return group(depth);
    }
    if (cmd === "color") {
      group(depth);
      return "";
    }
    if (
      [
        "tiny",
        "scriptsize",
        "footnotesize",
        "small",
        "normalsize",
        "large",
        "Large",
        "LARGE",
        "huge",
        "Huge",
      ].includes(cmd)
    )
      return "";
    if (
      [
        "acute",
        "grave",
        "hat",
        "tilde",
        "bar",
        "ddot",
        "dot",
        "breve",
        "check",
      ].includes(cmd)
    ) {
      const accents: Record<string, string> = {
        acute: "\u0301",
        grave: "\u0300",
        hat: "\u0302",
        tilde: "\u0303",
        bar: "\u0304",
        ddot: "\u0308",
        dot: "\u0307",
        breve: "\u0306",
        check: "\u030c",
      };
      const base = group(depth);
      if (!/^\p{L}$/u.test(base))
        throw new Error("Acento de identificador inválido.");
      return (base + accents[cmd]).normalize("NFC");
    }
    if (styledNames.has(cmd)) {
      const name = group(depth);
      if (
        !semantic &&
        !role &&
        cmd === "mathrm" &&
        isUnitName(thermalNotation(name))
      )
        return " @" + thermalNotation(name);
      return name;
    }
    if (greekNames.has(cmd)) return (adjacent ? " " : "") + cmd;
    const word = words.get(cmd);
    if (word !== undefined) return word;
    throw new Error("Comando LaTeX ainda não suportado: \\" + cmd + ".");
  }
  function read(
    braced: boolean,
    depth: number,
    cellEnd?: string,
    parenthesized = false,
  ): string {
    if (depth > 64) throw new Error("Expressão muito profunda.");
    let out = "";
    while (i < s.length) {
      if (cellEnd && (s[i] === "&" || s.startsWith(rowEnd, i) || s.startsWith(cellEnd, i)))
        return out;
      const c = s[i++];
      if (parenthesized && c === ")") return out;
      if (parenthesized && c === "(") {
        out += "(" + read(false, depth + 1, undefined, true) + ")";
        continue;
      }
      if (c === "}") {
        if (!braced) throw new Error("Chaves desequilibradas.");
        return out;
      }
      out += atom(c, depth, out);
    }
    if (braced || parenthesized) throw new Error("Expressão incompleta.");
    return out;
  }
  const linear = read(false, 0)
    .trim()
    .replace(/\s*_\s*/g, "_")
    .replace(/\s*(::?)\s*=\s*/g, " $1= ")
    .replace(/(?<![:<>=!])=(?!=|$)/g, " == ")
    .replace(/\s+/g, " ")
    .trim();
  return canonicalLinear(linear);
}
