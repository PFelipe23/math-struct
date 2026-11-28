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
]);

export function functionSignature(name: string, help: FunctionHelp) {
  const args = help.parameters.join("; ");
  return `${name}(${help.variadic ? `${help.parameters[0]}[; ${help.parameters[1]}; …]` : args})`;
}
