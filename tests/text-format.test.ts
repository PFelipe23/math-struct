import { describe, expect, it } from "vitest";
import { calculate } from "../src/core/engine";
import { deserialize, deserializeRegions, serialize } from "../src/core/file";
import { blank, blockHeight, createBlock, LINE_BREAK, type Equation, type Note, type Worksheet } from "../src/core/model";
import {
  contrastRatio, paragraphsAt, paragraphsOf, reflowNoteFormat, resolveMathAppearance, resolveParagraph,
  toggleMark, withParagraphFormat, type NoteFormat, type WorksheetStyles,
} from "../src/core/textFormat";
import { copyRegions } from "../src/ui/regionClipboard";

const note: Note = { ...createBlock("text", 20, 30), id: "a", kind: "text", style: "body", text: "Ângulo\nAção" };
const equation: Equation = { ...createBlock("equation", 30, 200), id: "m1", kind: "equation", source: "M := 54 kN*m", precision: 4, unit: "kN*m", substitution: false };
const styles: WorksheetStyles = {
  paragraphs: [{ id: "heading", name: "Título de projeto", appearance: { role: "heading", size: 30, align: "center" } }],
  mathematics: [{ id: "resultado", name: "Resultado final", appearance: { color: "#005544", size: 28, bold: true } }],
  mathDefault: "resultado",
  background: "#f5f3ec",
};

describe("formatação de texto e estilos do documento", () => {
  it("interpreta estilos antigos e guarda o texto e a formatação versionada separadamente", () => {
    const old = deserialize(JSON.stringify({ ...blank(), blocks: [{ ...note, style: "heading" }] }));
    const oldNote = old.blocks[0] as Note;
    expect(oldNote.formatting).toBeUndefined();
    expect(paragraphsOf(oldNote.text).map(() => resolveParagraph(oldNote.style).role)).toEqual(["heading", "heading"]);
    const formatted: Note = { ...note, formatting: {
      version: 1, paragraphs: [{ index: 0, styleId: "heading" }, { index: 1, list: "number", local: { indent: 24, tabSize: 6 } }],
      marks: [{ start: 0, end: 6, italic: true }],
    }, decoration: { border: "#223344", background: "#f1ebdb" } };
    const doc: Worksheet = { ...blank(), styles, blocks: [formatted, { ...equation, mathStyle: "resultado" }] };
    expect(deserialize(serialize(doc))).toEqual(doc);
    expect(blockHeight(formatted, styles)).toBeGreaterThan(blockHeight(note));
    expect(contrastRatio("#000000", "#ffffff")).toBeCloseTo(21);
  });

  it("preserva a ênfase local quando um estilo é reutilizado e depois alterado", () => {
    const text = "Título\nCorpo";
    let format = withParagraphFormat(undefined, [0], { styleId: "heading" });
    format = toggleMark(text, format, 0, 6, "bold", () => true);
    format = toggleMark(text, format, 0, 6, "italic", () => false);
    expect(format?.marks).toEqual([{ start: 0, end: 6, bold: false, italic: true }]);
    expect(resolveParagraph("body", format?.paragraphs?.[0], styles)).toMatchObject({ role: "heading", size: 30, bold: true });
    format = withParagraphFormat(format, [0], { local: { align: "right" } });
    expect(resolveParagraph("body", format?.paragraphs?.[0], styles)).toMatchObject({ size: 30, align: "right" });
    format = withParagraphFormat(format, [0], { local: undefined });
    expect(resolveParagraph("body", format?.paragraphs?.[0], styles).align).toBe("center");
    expect(format?.marks?.[0]).toMatchObject({ bold: false, italic: true });
  });

  it("mantém a seleção Unicode, a tabulação e quebras manuais ao editar os parágrafos", () => {
    const text = "P\nAção 😀" + LINE_BREAK + "\tEnsaio\nLista";
    const emoji = text.indexOf("😀");
    const format: NoteFormat = {
      version: 1, paragraphs: [{ index: 1, local: { indent: 24, tabSize: 6 } }, { index: 2, list: "bullet" }],
      marks: [{ start: emoji, end: emoji + 2, italic: true }],
    };
    const after = "Novo\n" + text;
    const shifted = reflowNoteFormat(text, after, format, [0, 0]);
    expect(paragraphsOf(after)).toHaveLength(4);
    expect(paragraphsAt(after, after.indexOf(LINE_BREAK), after.indexOf("\t") + 2)).toEqual([2]);
    expect(shifted?.paragraphs).toEqual([{ index: 2, local: { indent: 24, tabSize: 6 } }, { index: 3, list: "bullet" }]);
    expect(shifted?.marks).toEqual([{ start: emoji + 5, end: emoji + 7, italic: true }]);
    expect(toggleMark(text, undefined, emoji + 1, emoji + 2, "bold", () => false)?.marks)
      .toEqual([{ start: emoji, end: emoji + 2, bold: true }]);
  });

  it("rejeita cores inválidas, formatos futuros e índices que cortam um caractere", () => {
    const record = (formatting: unknown) => JSON.stringify({ ...blank(), blocks: [{ ...note, text: "a😀b", formatting }] });
    expect(() => deserialize(record({ version: 2 }))).toThrow(/versão/i);
    expect(() => deserialize(record({ version: 1, marks: [{ start: 2, end: 3, bold: true }] }))).toThrow(/trecho/i);
    expect(() => deserialize(record({ version: 1, paragraphs: [{ index: 0, local: { color: "url(invalid)" } }] }))).toThrow(/cor/i);
    expect(() => deserialize(record({ version: 1, paragraphs: [{ index: 0, list: "bullet" }, { index: 0, list: "number" }] }))).toThrow(/lista/i);
  });

  it("reutiliza a aparência matemática sem alterar M e preserva estilos ao copiar para outra memória", () => {
    const b = { ...equation, mathStyle: "resultado", appearance: { bold: false } };
    const title: Note = { ...note, style: "heading" };
    const source = { ...blank(), blocks: [b, title], styles };
    expect(resolveMathAppearance(b, styles)).toEqual({ color: "#005544", size: 28, bold: false });
    expect(calculate(source).get(b.id)?.display).toBe("54 kN·m");
    const envelope = deserializeRegions(JSON.stringify({ ...source, format: "openstruct.mathstruct.regions", version: 1 }));
    const [copiedEquation, copiedTitle] = copyRegions(blank(), envelope);
    expect(copiedEquation).toMatchObject({ appearance: { size: 28, bold: false }, source: b.source });
    expect((copiedEquation as Equation).mathStyle).toBeUndefined();
    expect((copiedTitle as Note).formatting?.paragraphs?.[0].local).toMatchObject({ role: "heading", size: 30 });
    const same = copyRegions(source, envelope)[0] as Equation;
    expect(same.mathStyle).toBe("resultado");
  });
});
