export const MAX_MATRIX_SIDE = 20;

export interface Matrix<T> {
  kind: "matrix";
  rows: readonly (readonly T[])[];
}

export function matrixShape(rows: readonly (readonly unknown[])[]) {
  const height = rows.length, width = rows[0]?.length ?? 0;
  if (!height || !width) throw new Error("Informe pelo menos uma linha e uma coluna na matriz.");
  if (height > MAX_MATRIX_SIDE || width > MAX_MATRIX_SIDE)
    throw new Error("A matriz admite até " + MAX_MATRIX_SIDE + " linhas e colunas.");
  if (rows.some((row) => row.length !== width))
    throw new Error("Todas as linhas da matriz devem ter o mesmo número de colunas.");
  return { height, width };
}

export function matrix<T>(rows: readonly (readonly T[])[]): Matrix<T> {
  matrixShape(rows);
  return { kind: "matrix", rows };
}

export function transpose<T>({ rows }: Matrix<T>): Matrix<T> {
  return matrix(rows[0].map((_, j) => rows.map((row) => row[j])));
}

export function matrixProduct<T>(
  left: Matrix<T>,
  right: Matrix<T>,
  innerProduct: (row: readonly T[], column: readonly T[]) => T,
  charge: (operations: number) => void,
): Matrix<T> {
  const a = matrixShape(left.rows), b = matrixShape(right.rows);
  if (a.width !== b.height)
    throw new Error(
      "Produto matricial incompatível: " + a.height + " × " + a.width + " por " +
      b.height + " × " + b.width + ". As colunas da primeira devem corresponder às linhas da segunda.",
    );
  charge(a.height * a.width * b.width);
  const columns = transpose(right).rows;
  return matrix(left.rows.map((row) => columns.map((column) => innerProduct(row, column))));
}

export function matrixLine(rows: readonly (readonly string[])[], separator = "; "): string {
  return "[" + rows.map((row) => "[" + row.join(separator) + "]").join(separator) + "]";
}

// Split only at the current level, keeping semicolons in calls and cases
// and decimal commas in the text of each cell.
function bracketItems(source: string): string[] | undefined {
  const text = source.trim();
  if (!text.startsWith("[") || !text.endsWith("]")) return;
  const closing: Record<string, string> = { "[": "]", "(": ")", "{": "}" };
  const stack: string[] = [];
  const parts = [];
  let start = 1;
  for (let i = 1; i < text.length - 1; i++) {
    const token = text[i];
    if (closing[token]) stack.push(closing[token]);
    else if ("])}".includes(token)) {
      if (stack.pop() !== token) return;
    } else if (stack.length === 0 && (token === ";" ||
        (token === "," && !/\d,\d/.test(text.slice(i - 1, i + 2))))) {
      parts.push(text.slice(start, i).trim());
      start = i + 1;
    }
  }
  if (stack.length) return;
  parts.push(text.slice(start, -1).trim());
  return parts;
}

export function matrixLiteralRows(source: string): string[][] | undefined {
  const parts = bracketItems(source);
  if (!parts) return;
  const rows = parts.map(bracketItems);
  if (rows.every((row): row is string[] => row !== undefined)) return rows;
}

export function matrixHasEmptyCells(source: string) {
  if (!/\[\s*\[/.test(source)) return false;
  const openings: number[] = [];
  for (let i = 0; i < source.length; i++) {
    if (source[i] === "[") openings.push(i);
    if (source[i] !== "]") continue;
    const start = openings.pop();
    if (start === undefined || !source.slice(start + 1, i).trimStart().startsWith("[")) continue;
    const rows = matrixLiteralRows(source.slice(start, i + 1));
    if (rows?.some((row) => row.includes(""))) return true;
  }
  return false;
}
