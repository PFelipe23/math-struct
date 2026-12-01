import { describe, expect, it } from "vitest";
import { calculate } from "../src/core/engine";
import { blank, createBlock, type Equation } from "../src/core/model";
import { copyRegions } from "../src/ui/regionClipboard";
import { chapterPage, diagnosticHelp, HELP_VERSION, HOME_PAGE, readHelpState, releaseNotes, searchHelp } from "../src/data/help";
import { instantiateWorkbook, lessonPlacement, lessonRegions, readWorkbook, workbooks } from "../src/data/workbooks";

const equation = (id: string, source: string, y = 20): Equation => ({
  ...createBlock("equation", 35, y), kind: "equation", id, source, unit: "",
  precision: 9, substitution: false,
});

describe("central de ajuda", () => {
  it("busca operadores, funções, unidades e mensagens com/sem acentos", () => {
    expect(searchHelp("≥")[0]?.id).toBe("comparar");
    expect(searchHelp("≠")[0]?.id).toBe("comparar");
    expect(searchHelp("::=")[0]?.id).toBe("definir");
    expect(searchHelp("interpolar")[0]?.id).toBe("funcao-interpolar");
    expect(searchHelp("tensao").map((r) => r.id)).toContain("forca-tensao");
    expect(searchHelp("kg")[0]?.id).toBe("unidade-massa");
    expect(searchHelp("Σ")[0]?.id).toBe("funcao-somatorio");
    expect(searchHelp("Grandezas incompativeis nesta operacao. Confira as unidades.")[0]?.id).toBe("unidades-incompativeis");
    expect(searchHelp("deslocamento no intervalo sem correspondência zz").length).toBe(0);
  });

  it("direciona mensagens reais do motor e mantém orientação para um caso não catalogado", () => {
    const invalid = [
      equation("soma", "1*@m + 2*@kN ="),
      { ...equation("saida", "3*@kN ="), unit: "m" },
      equation("simb", "falta + 2"),
    ];
    const results = calculate({ ...blank(), blocks: invalid });
    expect(invalid.map(({ id }) => diagnosticHelp(results.get(id)!.error!))).toEqual([
      "unidades-incompativeis", "saida-incompativel", "nome-nao-definido",
    ]);
    expect(diagnosticHelp("Consulta fora do intervalo das abscissas.")).toBe("consulta-dados");
    expect(diagnosticHelp("Os limites têm o mesmo sinal.")).toBe("intervalo-raiz");
    expect(diagnosticHelp("Diagnóstico ainda não catalogado.")).toBe("resultado-invalido");
  });

  it("lê preferências versionadas e descarta referências que não existem mais", () => {
    const chapter = chapterPage("comp");
    const state = { version: 1, lastPage: chapter, favorites: [chapter, chapter, "antigo"], notes: {
      [chapter]: "Hipótese de ensaio", antigo: "Obsoleta",
    } };
    expect(readHelpState(JSON.stringify(state))).toEqual({
      version: 1, lastPage: chapter, favorites: [chapter], notes: { [chapter]: "Hipótese de ensaio" },
    });
    expect(readHelpState("{").lastPage).toBe(HOME_PAGE);
    expect(readHelpState(JSON.stringify({ ...state, version: 999 })).lastPage).toBe(HOME_PAGE);
    expect(HELP_VERSION).toMatch(/^\d+\.\d+\.\d+$/);
    expect(releaseNotes.map((r) => r.version)).toContain("v0.2.0");
    expect(releaseNotes.find((r) => r.version === "v0.2.0")?.notes).toContain("## MathStruct 0.2.0");
  });
});

describe("cadernos executáveis", () => {
  it("cada exercício isolado calcula o resultado esperado, com todas as dependências e vínculos", () => {
    const reference: Record<string, string> = { comp: "1,55 m", ten: "40 MPa", int: "14 kN", sis: "[[2]; [3]]" };
    for (const book of workbooks) {
      const complete = readWorkbook(book.id);
      const chapters = complete.blocks.filter((block) => block.links?.length);
      expect(chapters).toHaveLength(book.chapters.length + 1);
      const fullResults = calculate(complete);
      expect([...fullResults.values()].filter((r) => r.error)).toEqual([]);
      for (const lesson of book.chapters) {
        const copied = instantiateWorkbook(book.id, lesson.id);
        expect(copied.documentId).not.toBe(complete.documentId);
        expect(copied.print.breaks).toHaveLength(1);
        const results = calculate(copied);
        expect([...results.values()].filter((r) => r.error)).toEqual([]);
        const result = results.get(lesson.result);
        if (lesson.id === "bis") expect(result?.number).toBeCloseTo(Math.SQRT2, 7);
        else expect(result?.display).toBe(reference[lesson.id]);
        for (const block of copied.blocks) {
          if (block.kind === "summary") expect(results.get(block.target)?.display).toBeTruthy();
          for (const link of block.links ?? []) {
            expect(link.destination.kind).toBe("anchor");
            const id = link.destination.kind === "anchor" ? link.destination.regionId : "";
            expect(copied.blocks.find((b) => b.id === id)?.anchor).toBeTruthy();
          }
        }
      }
    }
  });

  it("insere duas cópias sem mudar fórmulas anteriores e preserva apenas os destinos locais", () => {
    const before = { ...blank(), blocks: [equation("original", "ex_base := 20*@m"), equation("avaliacao", "ex_base =", 105)] };
    const source = lessonRegions("comp");
    const first = copyRegions(before, source, lessonPlacement(before, source));
    const combined = { ...before, blocks: [...before.blocks, ...first] };
    const second = copyRegions(combined, source, lessonPlacement(combined, source));
    const results = calculate({ ...before, blocks: [...combined.blocks, ...second] });
    expect(results.get("avaliacao")?.display).toBe("20 m");
    for (const copy of [first, second]) {
      const summary = copy.find((b) => b.kind === "summary");
      const target = copy.find((b) => b.label === "Soma em metros")!;
      const origin = copy.find((b) => b.links?.length);
      expect(target.id).not.toBe("comp-soma");
      expect(summary?.target).toBe(target.id);
      expect(origin?.links?.[0].destination).toMatchObject({ kind: "anchor", regionId: target.id });
      expect(results.get(target.id)?.display).toBe("1,55 m");
      expect(results.get(target.id)?.definitionIds.size).toBe(2);
      expect([...results.get(target.id)!.definitionIds].every((id) => copy.some((block) => block.id === id))).toBe(true);
    }
  });

  it("remapeia as colunas de um capítulo e não altera a fonte distribuída", () => {
    const source = lessonRegions("int");
    const workspace = blank();
    const blocks = copyRegions(workspace, source, lessonPlacement(workspace, source));
    const calc = blocks.find((b) => b.kind === "equation")!;
    const data = blocks.find((b) => b.kind === "table")!;
    expect(calc.source).toContain(data.columns[0].id);
    expect(data.columns[0].id).not.toBe("colCadernoX");
    expect(calculate({ ...workspace, blocks }).get(calc.id)?.display).toBe("14 kN");
    const draft = instantiateWorkbook("grandezas");
    draft.blocks.find((b) => b.kind === "equation")!.source = "0";
    expect(instantiateWorkbook("grandezas").blocks.find((b) => b.kind === "equation")!.source).toBe("ex_base := 1.2*@m");
  });
});
