import { describe, expect, it } from "vitest";
import { calculate } from "../src/core/engine";
import { deserialize, serialize } from "../src/core/file";
import { addModelRevision, modelPrintPages } from "../src/core/modelInfo";
import { paperGeometry } from "../src/core/paper";
import { instantiateModel, modelCatalog, readModel } from "../src/data/templates";

const revision = {
  code: "2.0",
  date: "2026-11-30",
  author: "Equipe de revisão",
  summary: "Vão alterado para 8 m.",
};

describe("modelos versionados", () => {
  it("cria cópias independentes de uma viga com os vínculos internos preservados", () => {
    const original = readModel("viga-biapoiada");
    const a = instantiateModel("viga-biapoiada"), b = instantiateModel("viga-biapoiada");
    expect(new Set([original.documentId, a.documentId, b.documentId]).size).toBe(3);
    expect(a.blocks).toEqual(original.blocks);
    expect(a.modelInfo).toEqual(original.modelInfo);
    const span = a.blocks.find((block) => block.id === "span")!;
    if (span.kind !== "equation") throw new Error("Falta a entrada do vão.");
    span.source = "L := 8 m";
    a.modelInfo = addModelRevision(a.modelInfo, revision);
    expect(a.blocks.find((block) => block.id === "beam-summary")).toMatchObject({ target: "moment" });
    const r = calculate(a);
    expect(r.get("moment")?.number).toBe(96);
    expect(r.get("beam-plot")?.plot?.points).toContainEqual([4, 96]);
    expect(r.get("model-verification")?.verification).toMatchObject({ status: "pass", ratio: 1 });
    expect(calculate(b).get("moment")?.number).toBe(54);
    expect(calculate(original).get("moment")?.number).toBe(54);
    expect(original.modelInfo.history).toHaveLength(1);
    expect(readModel("viga-biapoiada")).toEqual(original);
    expect(b.modelInfo).toEqual(original.modelInfo);
  });

  it("publica dois modelos preenchidos e um modelo A4 só com papel e estilos", () => {
    expect(modelCatalog.map((m) => m.info.origin.kind)).toEqual(["calculation", "calculation", "style"]);
    for (const { id, info } of modelCatalog) {
      const doc = readModel(id);
      expect(deserialize(serialize(doc))).toEqual(doc);
      expect(info.description).not.toBe("");
      expect(info.keywords.length).toBeGreaterThan(0);
      expect([...calculate(doc).values()].filter((r) => r.error)).toEqual([]);
    }
    const oscillator = calculate(instantiateModel("oscilador-amortecido"));
    expect(oscillator.get("model-verification")?.verification?.status).toBe("pass");
    const blank = instantiateModel("memoria-tecnica-a4");
    expect(blank.blocks).toEqual([]);
    expect(blank.print).toMatchObject({ paper: "A4", margins: { top: 68 }, report: { numbering: true } });
    expect(blank.modelInfo).toMatchObject({
      view: { mode: "pages", grid: true },
      equationAppearance: { font: "serif", size: 20, color: "#24344c" },
    });
  });

  it("reabre autoria e revisão sem mudar a origem e rejeita datas ou preferências inválidas", () => {
    const doc = instantiateModel("viga-biapoiada");
    doc.modelInfo = addModelRevision(doc.modelInfo, revision);
    expect(deserialize(serialize(doc)).modelInfo).toEqual(doc.modelInfo);
    expect(doc.modelInfo.history.at(-1)).toEqual(revision);
    expect(doc.modelInfo.origin.revision).toBe("1.0");
    expect(() => addModelRevision(doc.modelInfo, revision)).toThrow(/código/);
    expect(() => addModelRevision(doc.modelInfo, { ...revision, code: "3.0", date: "2026-02-30" }))
      .toThrow(/data/);
    const raw = JSON.parse(serialize(doc));
    raw.modelInfo.history.push(revision);
    expect(() => deserialize(JSON.stringify(raw))).toThrow(/repetidas/);
    raw.modelInfo.history.pop();
    raw.modelInfo.view.mode = "desconhecido";
    expect(() => deserialize(JSON.stringify(raw))).toThrow(/visualização/);
  });

  it("pagina uma ficha extensa dentro da área útil sem deslocar regiões", () => {
    const doc = instantiateModel("viga-biapoiada");
    const info = addModelRevision(doc.modelInfo, revision);
    const paper = paperGeometry({ paper: "A4", orientation: "portrait", margins: { left: 310, right: 310, top: 460, bottom: 460 } });
    const pages = modelPrintPages(info, paper);
    expect(pages.length).toBeGreaterThan(1);
    const contents = pages.flat().join(" ");
    expect(contents).toContain("Hipóteses");
    expect(contents).toContain("Referências");
    expect(contents).toContain("Histórico de revisão");
    expect(contents).toContain("Vão alterado para 8 m.");
    expect(pages.every((p) => p.length * 15 <= paper.bodyHeight)).toBe(true);
    expect(doc.blocks).toEqual(readModel("viga-biapoiada").blocks);
  });
});
