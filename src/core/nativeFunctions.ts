interface FunctionHelp {
  description: string;
  parameters: readonly string[];
  domain: string;
  example: string;
  variadic?: boolean;
}

const angle =
  "Aceita um ângulo em rad, deg ou um número interpretado em radianos. Retorna um número adimensional.";
const dimensionless =
  "O argumento deve ser adimensional e o resultado deve ser real e finito.";
const positive = "O argumento deve ser adimensional e estritamente positivo.";
const comparable =
  "Informe um ou mais valores. As grandezas devem ter dimensões compatíveis.";

export const nativeFunctions = new Map<string, FunctionHelp>([
  [
    "sin",
    {
      description: "Seno",
      parameters: ["ângulo"],
      domain: angle,
      example: "sin(30 deg)",
    },
  ],
  [
    "cos",
    {
      description: "Cosseno",
      parameters: ["ângulo"],
      domain: angle,
      example: "cos(60 deg)",
    },
  ],
  [
    "tan",
    {
      description: "Tangente",
      parameters: ["ângulo"],
      domain:
        angle + " Matematicamente indefinida em múltiplos ímpares de π/2.",
      example: "tan(45 deg)",
    },
  ],
  [
    "abs",
    {
      description: "Valor absoluto",
      parameters: ["valor"],
      domain: "Aceita um número real ou uma grandeza. Conserva sua unidade.",
      example: "abs(-8 kN)",
    },
  ],
  [
    "sqrt",
    {
      description: "Raiz quadrada",
      parameters: ["radicando"],
      domain:
        "Aceita um valor não negativo. Para uma grandeza, extrai também a raiz de sua unidade.",
      example: "sqrt(9 m^2)",
    },
  ],
  [
    "exp",
    {
      description: "Exponencial de base e",
      parameters: ["expoente"],
      domain: dimensionless,
      example: "exp(1)",
    },
  ],
  [
    "ln",
    {
      description: "Logaritmo natural",
      parameters: ["valor"],
      domain: positive,
      example: "ln(e)",
    },
  ],
  [
    "log",
    {
      description: "Logaritmo de base 10",
      parameters: ["valor"],
      domain: positive,
      example: "log(100)",
    },
  ],
  [
    "min",
    {
      description: "Menor valor",
      parameters: ["primeiro", "segundo"],
      domain: comparable,
      example: "min(5 kN; 2 kN)",
      variadic: true,
    },
  ],
  [
    "max",
    {
      description: "Maior valor",
      parameters: ["primeiro", "segundo"],
      domain: comparable,
      example: "max(5 kN; 2 kN)",
      variadic: true,
    },
  ],
  [
    "raiz",
    {
      description: "Raiz escalar por bisseção",
      parameters: [
        "função",
        "limite_inferior",
        "limite_superior",
        "tolerância",
        "iterações",
      ],
      domain:
        "Use uma função de um argumento, um intervalo com mudança de sinal e tolerância positiva com a dimensão do intervalo. Para o exemplo, defina f(x) := x^2 - 2.",
      example: "raiz(f; 1; 2; 1e-10; 100)",
    },
  ],
  [
    "resolverLinear",
    {
      description: "Resolver um sistema linear",
      parameters: ["matriz", "vetor_ou_coluna"],
      domain:
        "A matriz deve ser quadrada e ter o mesmo número de linhas que o vetor ou coluna. As unidades devem ser compatíveis dentro de cada argumento. A solução é uma coluna.",
      example: "resolverLinear([[2; 0]; [0; 1]]; [4; 3])",
    },
  ],
  [
    "interpolar",
    {
      description: "Interpolar uma curva por trechos lineares",
      parameters: ["abscissas", "ordenadas", "consulta"],
      domain:
        "Use dois vetores ou colunas com pelo menos dois pares. As abscissas devem crescer estritamente e a consulta deve ter a mesma dimensão. O primeiro e o último ponto pertencem ao domínio.",
      example: "interpolar([0 mm; 2 mm; 4 mm]; [0 kN; 10 kN; 30 kN]; 3 mm)",
    },
  ],
  [
    "transposta",
    {
      description: "Transposta de matriz",
      parameters: ["matriz"],
      domain:
        "Informe uma matriz. As linhas tornam-se colunas e as unidades das células são preservadas.",
      example: "transposta([[1; 2]; [3; 4]])",
    },
  ],
  [
    "linha",
    {
      description: "Extrair linha de uma matriz",
      parameters: ["matriz", "índice"],
      domain:
        "Use um índice inteiro dentro dos limites, conforme a base de índices da memória.",
      example: "linha([[1; 2]; [3; 4]]; 1)",
    },
  ],
  [
    "coluna",
    {
      description: "Extrair coluna de uma matriz",
      parameters: ["matriz", "índice"],
      domain:
        "Use um índice inteiro dentro dos limites, conforme a base de índices da memória.",
      example: "coluna([[1; 2]; [3; 4]]; 1)",
    },
  ],
]);

export function functionSignature(name: string, help: FunctionHelp) {
  const args = help.parameters.join("; ");
  return `${name}(${help.variadic ? `${help.parameters[0]}[; ${help.parameters[1]}; …]` : args})`;
}
