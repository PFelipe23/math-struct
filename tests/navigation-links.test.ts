import { describe, expect, it } from "vitest";
import { deserialize, deserializeRegions, serialize } from "../src/core/file";
import { blank, createBlock, type Block, type Note } from "../src/core/model";
import {
  browserLinkMember, inlineLinks, nativeLinkPath, relativeBrowserLink, relativeNativeLink,
  sameNativeLinkFile, webDestination, worksheetLinkPath, type NavigationLink,
} from "../src/core/navigation";
import { copyRegions } from "../src/ui/regionClipboard";

const target = { ...createBlock("equation", 40, 160), id: "formula", anchor: "Derivação" };
const link: NavigationLink = {
  id: "ir", label: "Calcular momento", inlineText: "Ver derivação",
  destination: { kind: "anchor", regionId: target.id, hint: target.anchor },
};
const note: Note = { ...createBlock("text", 40, 40), kind: "text", style: "body", id: "nota", text: "Ver derivação\nVerificação", links: [link] };

describe("âncoras e vínculos de navegação", () => {
  it("grava os vínculos sem mudar o formato e preserva um destino local ausente para reparo", () => {
    const doc = { ...blank(), blocks: [note, target] };
    expect(deserialize(serialize(doc))).toEqual(doc);
    expect(deserialize(serialize({ ...doc, blocks: [note] })).blocks[0].links).toEqual([link]);
    expect(deserializeRegions(JSON.stringify({
      format: "openstruct.mathstruct.regions", version: 1, documentId: doc.documentId, blocks: doc.blocks,
    })).blocks).toEqual(doc.blocks);
    expect(deserialize(serialize(blank())).blocks).toEqual([]);
  });

  it("resolve diretórios relativos em uma pasta movida, inclusive no Windows", () => {
    const relative = "../anexos/./Cálculo final.mathstruct";
    expect(worksheetLinkPath(relative)).toBe("../anexos/Cálculo final.mathstruct");
    expect(browserLinkMember("projeto/inicio.mathstruct", relative)).toBe("anexos/Cálculo final.mathstruct");
    expect(relativeBrowserLink("projeto/inicio.mathstruct", "anexos/Cálculo final.mathstruct")).toBe("../anexos/Cálculo final.mathstruct");
    expect(nativeLinkPath("/movido/projeto/inicio.mathstruct", relative)).toBe("/movido/anexos/Cálculo final.mathstruct");
    expect(nativeLinkPath("D:\\Movido\\Projeto\\inicio.mathstruct", relative)).toBe("D:\\Movido\\anexos\\Cálculo final.mathstruct");
    expect(relativeNativeLink("D:\\Movido\\Projeto\\inicio.mathstruct", "d:\\movido\\Anexos\\Novo.mathstruct")).toBe("../Anexos/Novo.mathstruct");
    expect(sameNativeLinkFile("D:\\Movido\\ALVO.mathstruct", "d:/movido/alvo.mathstruct")).toBe(true);
    expect(nativeLinkPath("\\\\nas\\projetos\\novo\\inicio.mathstruct", relative)).toBe("\\\\nas\\projetos\\anexos\\Cálculo final.mathstruct");
    expect(() => relativeNativeLink("D:\\a.mathstruct", "E:\\b.mathstruct")).toThrow(/mesmo disco/);
  });

  it("recusa caminhos absolutos, a saída da pasta selecionada e esquemas web indevidos", () => {
    for (const value of ["/tmp/alvo.mathstruct", "C:/alvo.mathstruct", "p\\x.mathstruct",
      "https://site/alvo.mathstruct", "anexos/CON.mathstruct", "a//b.mathstruct", "a.docx"])
      expect(() => worksheetLinkPath(value), value).toThrow(/relativo/);
    expect(() => browserLinkMember("entrada.mathstruct", "../alvo.mathstruct")).toThrow(/sai da pasta/);
    expect(() => nativeLinkPath("/a.mathstruct", "../b.mathstruct")).toThrow(/raiz/);
    expect(webDestination("https://example.test/café")).toBe("https://example.test/caf%C3%A9");
    for (const url of ["file:///tmp/file", "javascript:void(0)", "https://user:pw@example.test", "https:\\example.test", "https://example.test/a\nb"])
      expect(() => webDestination(url), url).toThrow(/http/);
    const doc = { ...blank(), blocks: [{ ...note, links: [{ ...link, destination: { kind: "web", url: "file:///home" } }] }] };
    expect(() => deserialize(JSON.stringify(doc))).toThrow(/http/);
  });

  it("mantém os links de trechos únicos após edição e evita duas sobreposições", () => {
    expect(inlineLinks(note.text, [link])).toEqual([{ start: 0, end: 13, link }]);
    expect(inlineLinks("Agora " + note.text, [link])[0]?.start).toBe(6);
    expect(inlineLinks("Ver derivação. Ver derivação.", [link])).toEqual([]);
    expect(inlineLinks(note.text, [link, { ...link, id: "sobreposto", inlineText: "derivação" }])).toHaveLength(1);
    expect(inlineLinks("Sem o trecho", [link])).toEqual([]);
  });

  it("duplica a âncora e atualiza os vínculos internos sem religar cópias parciais de outro arquivo", () => {
    const doc = { ...blank(), blocks: [note, target] };
    const [copy, anchor] = copyRegions(doc, { documentId: doc.documentId, blocks: doc.blocks });
    expect(anchor.anchor).toBe("Derivação (cópia)");
    expect(anchor.id).not.toBe(target.id);
    expect(copy.links![0].id).not.toBe(link.id);
    expect(copy.links![0].destination).toEqual({ kind: "anchor", regionId: anchor.id, hint: anchor.anchor });
    const keep = copyRegions(doc, { documentId: doc.documentId, blocks: [note] })[0];
    expect(keep.links![0].destination).toEqual(link.destination);
    const other = { ...blank(), blocks: [target] as Block[] };
    const detached = copyRegions(other, { documentId: doc.documentId, blocks: [note] })[0];
    expect(detached.links![0].destination).toEqual({ kind: "anchor", regionId: "", hint: target.anchor });
  });
});
