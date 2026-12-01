import grandezas from "../../examples/cadernos/grandezas.mathstruct?raw";
import metodos from "../../examples/cadernos/metodos.mathstruct?raw";
import { deserialize, type RegionTransfer } from "../core/file";
import { blockHeight, ordered, uid, type Point, type Worksheet } from "../core/model";

export interface Lesson {
  id: string;
  title: string;
  keywords: string[];
  inputs: string;
  expected: string;
  explanation: string;
  exercise: string;
  result: string;
}

export const workbooks = [
  {
    id: "grandezas", title: "Grandezas e unidades",
    description: "Compatibilidade dimensional e conversões na mesma unidade.",
    source: grandezas,
    chapters: [
      {
        id: "comp", title: "Somar comprimentos", keywords: ["soma", "compatibilidade", "comprimento", "m", "cm"],
        inputs: "Comprimento de 1,2 m e acréscimo de 35 cm.", expected: "1,55 m.",
        explanation: "Os termos têm a mesma dimensão. Converta 35 cm em 0,35 m, some e apresente a saída em m.",
        exercise: "Troque o acréscimo por 80 cm. Confira 2 m no cálculo e no resultado vinculado.",
        result: "comp-soma",
      },
      {
        id: "ten", title: "Converter uma tensão", keywords: ["tensão", "MPa", "kN", "mm²", "área", "unidade de saída"],
        inputs: "Força de 24 kN sobre uma área de 600 mm².", expected: "40 MPa.",
        explanation: "Força dividida por área tem dimensão de tensão. Divida 24.000 N por 600 mm² e use a equivalência 1 N/mm² = 1 MPa.",
        exercise: "Dobre a área sem alterar a força. Confira se o resultado passa para 20 MPa.",
        result: "ten-tensao",
      },
    ],
  },
  {
    id: "metodos", title: "Medições e métodos numéricos",
    description: "Interpolação de dados, raízes escalares e sistemas lineares em exemplos pequenos.",
    source: metodos,
    chapters: [
      {
        id: "int", title: "Interpolar uma força medida", keywords: ["interpolar", "curva", "dados", "tabela", "medições"],
        inputs: "Pares (0 mm, 0 kN), (2 mm, 8 kN) e (4 mm, 20 kN). Consulta em 3 mm.", expected: "14 kN.",
        explanation: "A consulta está na metade do intervalo entre 2 e 4 mm. A estimativa é a média entre 8 e 20 kN.",
        exercise: "Consulte em 3,5 mm e compare com 17 kN. Observe a referência da coluna quando duplicar o exemplo.",
        result: "int-estimativa",
      },
      {
        id: "bis", title: "Encontrar uma raiz por bisseção", keywords: ["raiz", "intervalo", "convergência", "resíduo"],
        inputs: "Função x² − 2, intervalo [1, 2] e tolerância 10⁻⁸.", expected: "Aproximadamente 1,41421356.",
        explanation: "A função contínua tem valores de sinais opostos nas pontas. A bisseção mantém uma mudança de sinal a cada redução do intervalo.",
        exercise: "Troque os extremos por −2 e −1. Confira a raiz negativa e o resíduo no inspetor.",
        result: "bis-raiz",
      },
      {
        id: "sis", title: "Resolver um sistema linear", keywords: ["resolverLinear", "matriz", "vetor", "resíduo"],
        inputs: "Sistema 3x + y = 9 e x + 2y = 8.", expected: "x = 2 e y = 3.",
        explanation: "O resultado é uma coluna. Substitua x e y nas equações e confira a consistência e o resíduo.",
        exercise: "Dobre os termos independentes. Com a matriz fixa, a solução esperada é x = 4 e y = 6.",
        result: "sis-solucao",
      },
    ],
  },
] satisfies {
  id: string; title: string; description: string; source: string; chapters: Lesson[];
}[];

export type Workbook = typeof workbooks[number];

export function lessonFor(id: string) {
  for (const book of workbooks) {
    const lesson = book.chapters.find((candidate) => candidate.id === id);
    if (lesson) return { book, lesson };
  }
}

export function readWorkbook(id: string) {
  const book = workbooks.find((item) => item.id === id);
  if (!book) throw new Error("Caderno não encontrado.");
  return deserialize(book.source);
}

export function lessonRegions(id: string): RegionTransfer {
  const entry = lessonFor(id);
  if (!entry) throw new Error("Exemplo não encontrado.");
  const { documentId, blocks } = readWorkbook(entry.book.id);
  return { documentId, blocks: ordered(blocks.filter((block) => block.id.startsWith(id + "-"))) };
}

export function instantiateWorkbook(id: string, chapter?: string): Worksheet {
  const doc = readWorkbook(id);
  if (!chapter) return { ...doc, documentId: uid() };
  const entry = lessonFor(chapter);
  if (!entry || entry.book.id !== id) throw new Error("Capítulo não encontrado neste caderno.");
  const regions = lessonRegions(chapter).blocks;
  const start = regions[0].y - 20;
  return {
    ...doc, documentId: uid(), title: entry.lesson.title,
    blocks: regions.map((block) => ({ ...block, y: block.y - start })),
    print: { ...doc.print, breaks: [{ id: uid(), name: entry.lesson.title, startY: 0 }] },
  };
}

export function lessonPlacement(doc: Worksheet, source: RegionTransfer): Point {
  if (!source.blocks.length) throw new Error("O exemplo não contém regiões.");
  // Append the group after all existing content. No existing formula can
  // observe the example's local definitions or a definition from its copy.
  const bottom = doc.blocks.reduce((y, block) => Math.max(y, block.y + blockHeight(block, doc.styles)), 0);
  const first = Math.min(...source.blocks.map((block) => block.y));
  const height = Math.max(...source.blocks.map((block) => block.y - first + blockHeight(block, doc.styles)));
  const y = bottom ? Math.ceil(bottom + 40) : 30;
  if (y + height > Number.MAX_SAFE_INTEGER)
    throw new Error("Não há espaço abaixo das regiões atuais para inserir o exemplo.");
  return { x: 32, y };
}
