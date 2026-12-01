import { functionSignature, nativeFunctions } from "../core/nativeFunctions";
import { unitsByName } from "../core/syntax";
import { workbooks } from "./workbooks";

export const HELP_VERSION = "1.0.0";
export const HOME_PAGE = "index";
export const HELP_STORAGE = "openstruct.mathstruct.help.v1";
export const MAX_PERSONAL_NOTE = 2000;

export const community = [
  { title: "MathStruct no OpenStruct", url: "https://www.openstruct.com.br/apps/mathstruct" },
  { title: "Dúvidas e relatos no GitHub", url: "https://github.com/ricardocorsini/math-struct/issues" },
  { title: "Código e contribuições no GitHub", url: "https://github.com/ricardocorsini/math-struct" },
] as const;

const releases = import.meta.glob<string>("../../.github/release-notes/v*.md", {
  eager: true, query: "?raw", import: "default",
});
export const releaseNotes = Object.entries(releases).map(([path, notes]) => ({
  version: path.split("/").at(-1)!.replace(/\.md$/, ""), notes,
})).sort((a, b) => b.version.localeCompare(a.version, "en", { numeric: true }));

export type HelpTopic = {
  id: string;
  kind: "Operador" | "Função" | "Diagnóstico" | "Unidade";
  title: string;
  keywords: readonly string[];
  description: string;
  syntax?: string;
  example?: string;
  lesson?: string;
};

const operators: HelpTopic[] = [
  {
    id: "definir", kind: "Operador", title: "Definição e avaliação", keywords: [":=", "::=", "=", "global", "atribuição", "avaliação"],
    syntax: "nome := expressão   |   nome ::= expressão   |   expressão =",
    description: "Use := para definir um nome a partir daquela posição. Use ::= para fazer uma definição global. Um sinal = no fim de uma expressão pede seu resultado.",
    example: "L := 1.2*@m   →   L =", lesson: "comp",
  },
  {
    id: "aritmetica", kind: "Operador", title: "Soma, subtração, produto, divisão e potência",
    keywords: ["+", "-", "*", "/", "^", "fração", "expoente", "multiplicação", "raiz quadrada"],
    syntax: "a + b   |   a - b   |   a * b   |   a / b   |   a^b",
    description: "Use parênteses para indicar a ordem. Soma e subtração exigem dimensões compatíveis. Produto, divisão e potência combinam as dimensões dos termos.",
    example: "(12*@kN) / (300*@mm^2)", lesson: "ten",
  },
  {
    id: "comparar", kind: "Operador", title: "Comparações e lógica",
    keywords: ["==", "!=", "<", "<=", ">", ">=", "and", "or", "not", "igualdade", "condição", "booleano"],
    syntax: "a == b   |   a != b   |   a <= b   |   a >= b",
    description: "Uma comparação produz um valor lógico. Compare grandezas da mesma dimensão. Em uma expressão lógica, use and, or e not.",
    example: "1*@m == 100*@cm", lesson: "comp",
  },
  {
    id: "listas-e-indices", kind: "Operador", title: "Vetores, matrizes, índices e separadores",
    keywords: ["[", "]", ";", "índice", "vetor", "matriz", "delimitador", "base 0", "base 1"],
    syntax: "[a; b]   |   [[a; b]; [c; d]]   |   v[i]   |   A[i; j]",
    description: "Separe os argumentos e as entradas com ponto e vírgula. Confira no inspetor se a memória começa no índice 0 ou 1.",
    example: "A := [[3; 1]; [1; 2]]", lesson: "sis",
  },
  {
    id: "papeis", kind: "Operador", title: "Unidade e variável explícitas", keywords: ["@", "$", "unidade explícita", "variável explícita", "papel"],
    syntax: "@m   |   $m",
    description: "Use @ para pedir uma unidade mesmo se existir uma variável com o mesmo nome. Use $ para pedir explicitamente a variável. A aparência do símbolo não muda seu papel.",
    example: "35*@cm", lesson: "comp",
  },
];

const units: HelpTopic[] = [
  {
    id: "comprimento", kind: "Unidade", title: "Comprimento", keywords: ["m", "cm", "mm", "metro", "centímetro", "milímetro"],
    description: "1 m equivale a 100 cm e a 1.000 mm. A unidade de saída muda a apresentação, sem mudar o valor utilizado no cálculo.",
    syntax: "m, cm, mm", lesson: "comp",
  },
  {
    id: "forca-tensao", kind: "Unidade", title: "Força, área e tensão", keywords: ["N", "kN", "Pa", "MPa", "N/mm²", "mm^2", "pascal", "newton"],
    description: "1 kN equivale a 1.000 N. Dividir força por área dá tensão, e 1 N/mm² equivale a 1 MPa.",
    syntax: "N, kN, mm^2, Pa, MPa", lesson: "ten",
  },
  {
    id: "temperatura", kind: "Unidade", title: "Temperatura absoluta e variação",
    keywords: ["K", "°C", "°F", "ΔK", "Δ°C", "DeltaK", "DeltaDegC", "kelvin", "celsius", "fahrenheit"],
    description: "Temperatura absoluta e variação não são intercambiáveis. A diferença entre duas temperaturas absolutas é uma variação.",
    syntax: "°C, °F, K, Δ°C, Δ°F, ΔK",
    example: "20 °C - 10 °C",
  },
];
const coveredUnits = new Set(["Comprimento", "Força", "Pressão ou tensão", "Temperatura"]);
const remainingUnits = new Map<string, string[]>();
for (const [symbol, dimension] of unitsByName) {
  if (coveredUnits.has(dimension)) continue;
  const symbols = remainingUnits.get(dimension) ?? [];
  symbols.push(symbol);
  remainingUnits.set(dimension, symbols);
}
for (const [dimension, symbols] of remainingUnits) units.push({
  id: "unidade-" + dimension.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase().replaceAll(" ", "-"),
  kind: "Unidade", title: dimension, keywords: symbols, syntax: symbols.join(", "),
  description: "Use a grafia da unidade na expressão ou na saída. Para fixar seu papel mesmo quando o nome é usado como variável, preceda a unidade de @.",
});

const diagnostics: HelpTopic[] = [
  {
    id: "unidades-incompativeis", kind: "Diagnóstico", title: "Grandezas incompatíveis",
    keywords: ["Grandezas incompatíveis nesta operação. Confira as unidades.", "Grandezas incompatíveis na comparação. Confira as dimensões.",
      "Unidades incompatíveis na verificação", "dimensões incompatíveis", "unidades diferentes", "soma", "comparação"],
    description: "Uma soma, subtração ou comparação só faz sentido com grandezas da mesma dimensão. É possível combinar m e cm, mas não m e kN por soma. Confira a unidade de cada parcela. Se a intenção for obter outra grandeza, revise a relação física e o operador.",
    example: "1.2*@m + 35*@cm", lesson: "comp",
  },
  {
    id: "saida-incompativel", kind: "Diagnóstico", title: "Unidade de saída incompatível",
    keywords: ["Unidade de saída incompatível", "dimensão de temperatura", "saída pede", "conversão", "grandeza"],
    description: "A unidade de saída só converte grandezas da mesma dimensão. Para força dividida por área, use MPa ou N/mm², e não kN. Se a dimensão calculada estiver errada, confira o produto ou o quociente na expressão.",
    example: "(24*@kN) / (600*@mm^2)", lesson: "ten",
  },
  {
    id: "nome-nao-definido", kind: "Diagnóstico", title: "Nome inexistente ou usado antes da definição",
    keywords: ["símbolo", "não definido", "não definida", "definição posterior", "não encontrado", "escopo", "função"],
    description: "A memória é lida de cima para baixo e, na mesma altura, da esquerda para a direita. Mova a definição antes da fórmula que a usa. Verifique maiúsculas, subscritos e se um nome como m deveria ser unidade ou variável.",
    lesson: "comp",
  },
  {
    id: "intervalo-raiz", kind: "Diagnóstico", title: "Os extremos não cercam a raiz",
    keywords: ["mesmo sinal", "bisseção exige sinais opostos", "intervalo", "raiz tangente", "tolerância"],
    description: "A bisseção precisa de uma mudança de sinal entre as extremidades ou de uma raiz em uma delas. Avalie a função nos limites e escolha um intervalo coerente com seu domínio.",
    lesson: "bis",
  },
  {
    id: "consulta-dados", kind: "Diagnóstico", title: "Consulta de interpolação fora do domínio ou dimensão",
    keywords: ["dimensão compatível com a das abscissas", "abscissas", "consulta", "domínio", "fora do intervalo", "interpolar"],
    description: "Use abscissas em ordem estritamente crescente e uma consulta dentro do intervalo medido, na mesma dimensão das abscissas. A função não extrapola.",
    lesson: "int",
  },
  {
    id: "indices-e-dimensoes", kind: "Diagnóstico", title: "Índices ou dimensões de vetores e matrizes",
    keywords: ["fora do intervalo", "índice", "tamanho", "comprimentos iguais", "mesmo número", "linhas", "coluna"],
    description: "Confira os limites e a base de índices da memória. Para resolver um sistema, use uma matriz quadrada com o mesmo número de linhas que a coluna dos termos independentes.",
    lesson: "sis",
  },
  {
    id: "resultado-invalido", kind: "Diagnóstico", title: "Investigar um resultado inválido",
    keywords: ["erro", "resultado inválido", "origem contém erro", "não finito", "domínio", "divisão por zero"],
    description: "No inspetor, abra o rastreamento e comece pela causa inicial. Confira definições, unidades e o domínio da operação. Teste uma entrada simples e compare o resultado com um cálculo independente.",
  },
];

const functions: HelpTopic[] = Array.from(nativeFunctions, ([name, help]) => ({
  id: "funcao-" + name.toLowerCase(),
  kind: "Função",
  title: name + " · " + help.description,
  keywords: [name, help.description, ...help.parameters],
  syntax: functionSignature(name, help),
  description: help.domain,
  example: help.example,
  lesson: name === "raiz" ? "bis" : name === "interpolar" ? "int" : name === "resolverLinear" ? "sis" : undefined,
}));
functions.push(
  {
    id: "funcao-dados", kind: "Função", title: "dados · Coluna de tabela", keywords: ["dados", "dados(coluna)", "CSV", "tabela", "coluna"],
    syntax: "dados(identificador_da_coluna)",
    description: "Abra a tabela e use Referência na coluna para copiar a expressão. O identificador continua válido ao renomear a coluna.",
    lesson: "int",
  },
  {
    id: "funcao-intervalo", kind: "Função", title: "intervalo · Sequência de valores", keywords: ["intervalo", "passo", "amostragem"],
    syntax: "intervalo{início; próximo; fim}",
    description: "As duas primeiras entradas definem o passo. O último termo fica no limite ou antes dele, conforme o passo.",
    example: "intervalo{1; 3; 7}",
  },
  {
    id: "funcao-somatorio", kind: "Função", title: "somatorio · Soma de parcelas", keywords: ["somatorio", "somatório", "Σ", "índice local"],
    syntax: "somatorio{vetor}   |   somatorio{índice; início; passo; fim; parcela}",
    description: "Some um vetor ou avalie uma parcela para cada valor do índice local. As parcelas devem ter dimensões compatíveis.",
    example: "somatorio{i; 1; 1; 5; i}",
  },
);

export const helpTopics: readonly HelpTopic[] = [...operators, ...functions, ...units, ...diagnostics];
export const chapterPage = (id: string) => "capitulo-" + id;
export const bookPage = (id: string) => "caderno-" + id;
const staticPages = [HOME_PAGE, "referencia", "favoritos", "versoes", "atalhos"];
const readingPages = new Set([
  ...helpTopics.map((topic) => topic.id),
  ...workbooks.flatMap((book) => [bookPage(book.id), ...book.chapters.map((lesson) => chapterPage(lesson.id))]),
]);
export const isReadingPage = (page: string) => readingPages.has(page);
export const isHelpPage = (page: string) => readingPages.has(page) || staticPages.includes(page);

function normalize(value: string) {
  return value.replaceAll("≤", "<=").replaceAll("≥", ">=").replaceAll("≠", "!=")
    .replaceAll("≔", ":=").replaceAll("≡", "::=").replaceAll("×", "*")
    .replaceAll("·", "*").replaceAll("÷", "/").replaceAll("−", "-")
    .normalize("NFKD").toLocaleLowerCase("pt-BR").replace(/\p{M}/gu, "").trim();
}

export type HelpSearchRow = { id: string; kind: string; title: string; reference: string; keywords: readonly string[] };
const searchRows: HelpSearchRow[] = [
  ...helpTopics.map((topic) => ({
    id: topic.id, kind: topic.kind, title: topic.title, reference: topic.syntax ?? topic.description,
    keywords: [topic.kind, ...topic.keywords, topic.example ?? "", topic.description],
  })),
  ...workbooks.flatMap((book) => book.chapters.map((lesson) => ({
    id: chapterPage(lesson.id), kind: "Capítulo", title: lesson.title, reference: lesson.inputs,
    keywords: [book.title, ...lesson.keywords, lesson.exercise, lesson.explanation],
  }))),
];
const index = searchRows.map((row) => ({
  row, title: normalize(row.title), words: row.keywords.map(normalize),
  corpus: normalize([row.title, row.reference, ...row.keywords].join(" ")),
}));
const tokenize = (query: string): string[] => query.match(/::=|:=|==|!=|<=|>=|[\p{L}\p{N}_]+|[+*\/^=<>;@$\[\]\-]/gu) ?? [];

export function searchHelp(query: string) {
  const q = normalize(query);
  if (!q) return [];
  const tokens = tokenize(q);
  return index.flatMap(({ row, title, words, corpus }) => {
    const exact = title === q || words.includes(q);
    if (!exact && (!tokens.length || !tokens.every((token) => /[\p{L}\p{N}]/u.test(token)
      ? corpus.includes(token) : tokenize(corpus).includes(token)))) return [];
    const score = exact ? 100 : title.includes(q) ? 60 : corpus.includes(q) ? 30 : 10;
    return [{ row, score }];
  }).sort((a, b) => b.score - a.score).map(({ row }) => row);
}

export function diagnosticHelp(message: string) {
  const error = normalize(message);
  if (/unidade de saida/.test(error)) return "saida-incompativel";
  if (/grandezas incompativeis|unidades incompativeis|dimens(?:ao|oes) incompativ(?:el|eis)|temperatura e grandeza/.test(error))
    return "unidades-incompativeis";
  if (/mesmo sinal|bissecao exige/.test(error)) return "intervalo-raiz";
  if (/abscissas|interpolacao|consulta.*(?:intervalo|dominio)/.test(error)) return "consulta-dados";
  if (/indice|comprimentos iguais|matriz quadrada/.test(error)) return "indices-e-dimensoes";
  if (/nao definid|nao foi definid|antes de (?:sua |ser )?defini|referencia antecipada|nome desconhecido|simbolo desconhecido|sem definicao/.test(error))
    return "nome-nao-definido";
  return "resultado-invalido";
}

export type HelpState = { version: 1; lastPage: string; favorites: string[]; notes: Record<string, string> };

export function readHelpState(raw: string | null): HelpState {
  const fallback: HelpState = { version: 1, lastPage: HOME_PAGE, favorites: [], notes: {} };
  if (!raw) return fallback;
  try {
    const value = JSON.parse(raw);
    if (value?.version !== 1) return fallback;
    const lastPage = typeof value.lastPage === "string" && isHelpPage(value.lastPage) ? value.lastPage : HOME_PAGE;
    const favorites = Array.isArray(value.favorites)
      ? [...new Set<string>(value.favorites.filter((id: unknown) => typeof id === "string" && isReadingPage(id)))]
      : [];
    const notes = Object.fromEntries(Object.entries(value.notes ?? {}).flatMap(([id, note]) =>
      isReadingPage(id) && typeof note === "string" && note.trim() ? [[id, note.slice(0, MAX_PERSONAL_NOTE)]] : []));
    return { version: 1, lastPage, favorites, notes };
  } catch {
    return fallback;
  }
}
