import { describe, expect, it } from "vitest";
import {
  csvSelection,
  DEFAULT_CSV_DIALECT,
  previewCsv,
  writeCsv,
} from "../src/core/csv";
import { readCsvFile } from "../src/core/files";

const brazil = DEFAULT_CSV_DIALECT;
const english = { delimiter: ",", decimal: "." } as const;

describe("intercâmbio de tabelas CSV", () => {
  it("preserva títulos, unidades e casas decimais em UTF-8 com ou sem BOM", () => {
    const preview = previewCsv(
      '\uFEFF"Deslocamento; medição";"Força ""aplicada"""\r\n#unidades:mm;kN\r\n0,00;0\r\n2,125000000000003;10,001\r\n4;20\r\n',
      brazil,
      true,
    );
    expect(preview.issue).toBeUndefined();
    expect(preview.columns).toEqual([
      { title: "Deslocamento; medição", unit: "mm" },
      { title: 'Força "aplicada"', unit: "kN" },
    ]);
    expect(preview.rows[1]).toEqual(["2,125000000000003", "10,001"]);
    expect(previewCsv(writeCsv(preview, brazil), brazil, true)).toEqual(
      preview,
    );

    const converted = previewCsv(writeCsv(preview, english), english, true);
    expect(converted.columns).toEqual(preview.columns);
    expect(converted.rows[1]).toEqual(["2.125000000000003", "10.001"]);
  });

  it("distingue separador de campos e vírgula decimal mesmo no mesmo arquivo", () => {
    const options = { delimiter: ",", decimal: "," } as const;
    const preview = previewCsv('"1,1",2\n"3,125e-4",4\n', options, false);
    expect(preview).toEqual({
      columns: [
        { title: "Coluna 1", unit: "" },
        { title: "Coluna 2", unit: "" },
      ],
      rows: [
        ["1,1", "2"],
        ["3,125e-4", "4"],
      ],
    });
    expect(writeCsv(preview, options)).toContain('"3,125e-4",4');
    expect(
      previewCsv("1.2\t3,5\n", { delimiter: "\t", decimal: "," }, false).issue
        ?.message,
    ).toMatch(/Linha 1, coluna 1.*separador decimal/);
  });

  it("informa a célula de dados mesmo após cabeçalho multilinha e aspas", () => {
    const header = '"Deslocamento;\nmedição";Força\n#unidades:mm;kN\n';
    const invalid = previewCsv(
      header + '0;0\n2;10\n4;"valor; inválido"\n',
      brazil,
      true,
    );
    expect(invalid.issue).toMatchObject({
      row: 2,
      column: 1,
      message: expect.stringMatching(/^Linha 3, coluna 2\. Informe um número finito\b/),
    });
    expect(invalid.rows[2][1]).toBe("valor; inválido");
    expect(
      previewCsv(header + "0;0\n2;10\n4;20\n", brazil, true).issue,
    ).toBeUndefined();
    expect(previewCsv('X;Y\n1;"sem fim', brazil, true).issue?.message).toMatch(
      /Registro 2, coluna 2.*aspas/,
    );
    expect(previewCsv("X;Y\n1\n", brazil, true).issue?.message).toMatch(
      /Linha 1, coluna 2/,
    );
    expect(previewCsv("X;Y\n1;\n", brazil, true).issue?.message).toMatch(
      /Linha 1, coluna 2.*vazia/,
    );
  });

  it("preserva linhas, colunas e todos os dígitos do retângulo escolhido", () => {
    const data = {
      columns: [
        { id: "colA", title: "A", unit: "mm" },
        { id: "colB", title: "B", unit: "kN" },
      ],
      rows: [
        ["0", "1"],
        ["2", "3"],
        ["4", "5.123456789012345"],
        ["6", "7"],
        ["8", "9"],
      ],
    };
    const chosen = csvSelection(data, { top: 1, bottom: 3, left: 0, right: 1 });
    expect(previewCsv(writeCsv(chosen, english), english, true)).toMatchObject({
      columns: [
        { title: "A", unit: "mm" },
        { title: "B", unit: "kN" },
      ],
      rows: data.rows.slice(1, 4),
    });
  });

  it("decodifica o arquivo do navegador sem substituir UTF-8 inválido", async () => {
    const source = "\uFEFFDeslocamento;Força\r\n1;2\r\n";
    expect(await readCsvFile(new File([source], "ensaio.csv"))).toEqual({
      name: "ensaio.csv",
      text: source.slice(1),
    });
    await expect(
      readCsvFile(new File([Uint8Array.of(0xff)], "ilegível.csv")),
    ).rejects.toThrow(/UTF-8/);
  });
});
