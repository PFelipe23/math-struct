import { describe, expect, it } from "vitest";
import { calculate } from "../src/core/engine";
import { deserialize, serialize } from "../src/core/file";
import { blank, createBlock, type DataTable, type Equation, type Verification } from "../src/core/model";
import { expressionOperand, type VerificationOperator } from "../src/core/verification";
import { copyRegions } from "../src/ui/regionClipboard";

function check(left: string, right: string, operator: VerificationOperator = "<="): Verification {
  return {
    ...createBlock("verification", 40, 400),
    kind: "verification",
    id: "check",
    left: expressionOperand(left),
    right: expressionOperand(right),
    operator,
  };
}

function equation(id: string, source: string, y: number): Equation {
  return {
    ...createBlock("equation", 40, y),
    kind: "equation", id, label: id, source, precision: 2, unit: "", substitution: false,
  };
}

describe("verificações de valores escalares", () => {
  it("converte as unidades e recalcula a conclusão quando muda a solicitação", () => {
    const source = equation("solicitação", "Sd := 80000 N", 40);
    const resistance = equation("resistência", "Rd := 100 kN", 140);
    const region = check("Sd", "Rd");
    const result = calculate({ blocks: [region, resistance, source] }).get(region.id)!;
    expect(result.error).toBeUndefined();
    expect(result.verification).toMatchObject({
      status: "pass", ratio: 0.8,
      left: { quantity: { n: 80, u: "kN" }, origins: [{ id: source.id, source: source.source }] },
      right: { quantity: { n: 100, u: "kN" }, origins: [{ id: resistance.id, source: resistance.source }] },
    });
    expect(result.definitionIds).toEqual(new Set([source.id, resistance.id]));
    source.source = "Sd := 110 kN";
    expect(calculate({ blocks: [region, resistance, source] }).get(region.id)?.verification)
      .toMatchObject({ status: "fail", ratio: 1.1, left: { quantity: { n: 110, u: "kN" } } });
  });

  it.each<[VerificationOperator, "pass" | "fail"]>([
    ["<=", "pass"], ["<", "fail"], [">=", "pass"],
    [">", "fail"], ["==", "pass"], ["!=", "fail"],
  ])("respeita %s quando os valores físicos são iguais", (op, status) => {
    const region = check("100000 N", "100 kN", op);
    const result = calculate({ blocks: [region] }).get(region.id);
    expect(result?.error).toBeUndefined();
    expect(result?.verification).toMatchObject({ status, ratio: 1 });
  });

  it("distingue unidades incompatíveis de uma relação indefinida, inclusive em 0 ≤ 0", () => {
    const incompatible = check("80 kN", "100 MPa");
    const result = calculate({ blocks: [incompatible] }).get(incompatible.id)!;
    expect(result.verification).toMatchObject({
      status: "indeterminate", error: expect.stringMatching(/Unidades incompatíveis/),
      left: { quantity: { n: 80, u: "kN" } },
      right: { quantity: { n: 100, u: "MPa" } },
    });
    for (const left of ["80 kN", "0 kN"]) {
      const zero = check(left, "0 kN");
      const result = calculate({ blocks: [zero] }).get(zero.id)!;
      expect(result.verification).toMatchObject({
        status: "indeterminate", error: expect.stringMatching(/Relação S\/R indefinida.*R é zero/),
      });
      expect(result.verification?.ratio).toBeUndefined();
      expect(result.diagnostic?.regionId).toBe(zero.id);
    }
  });

  it("mantém os vínculos por ID e compara o valor interno sem arredondar a equação", () => {
    const origin = equation("valor original", "100.01 kN", 140);
    const region: Verification = { ...check("0", "100 kN"), left: { mode: "result", target: origin.id } };
    let results = calculate({ blocks: [region, origin] });
    expect(results.get(origin.id)?.display).toBe("100 kN");
    expect(results.get(region.id)?.verification).toMatchObject({
      status: "fail", ratio: expect.closeTo(1.0001, 12),
      left: { origins: [{ id: origin.id }] },
    });
    results = calculate({ blocks: [region, { ...origin, y: region.y + 80 }] });
    expect(results.get(region.id)?.verification?.left.error).toMatch(/antes da verificação/);
    results = calculate({ blocks: [region] });
    expect(results.get(region.id)?.verification?.left.error).toMatch(/origem ausente/);
    expect(results.get(region.id)?.verification?.ratio).toBeUndefined();
  });

  it("rastreia a falha de expressão e de resultado e ainda avalia o outro operando", () => {
    const invalid = equation("dado", "Sd := 1/0", 80);
    const region = check("Sd", "100 kN");
    for (const left of [region.left, { mode: "result", target: invalid.id } as const]) {
      const result = calculate({ blocks: [invalid, { ...region, left }] }).get(region.id)!;
      expect(result.verification).toMatchObject({
        status: "indeterminate",
        left: { error: expect.stringMatching(/contém erro/), origins: [{ id: invalid.id }] },
        right: { quantity: { n: 100, u: "kN" } },
      });
      expect(result.diagnostic?.cause?.regionId).toBe(invalid.id);
    }
    const collection = check("[1; 2]", "variavelAusente");
    const result = calculate({ blocks: [collection] }).get(collection.id)!;
    expect(result.verification?.left.error).toMatch(/escalar/);
    expect(result.verification?.right.error).toMatch(/variavelAusente/);
  });

  it("usa kelvin na comparação e na relação entre temperaturas absolutas", () => {
    const region = check("0 °C", "32 °F");
    expect(calculate({ blocks: [region] }).get(region.id)?.verification).toMatchObject({
      status: "pass", ratio: 1,
      left: { quantity: { n: 273.15, u: "K" } },
      right: { quantity: { n: 273.15, u: "K" } },
    });
  });

  it("guarda apenas critério, expressões e referências no arquivo e rejeita modos inválidos", () => {
    const target = equation("origem", "100 kN", 40);
    const region: Verification = { ...check("80 kN", "", "<"), right: { mode: "result", target: target.id } };
    const doc = { ...blank(), blocks: [target, region] };
    const written = serialize(doc);
    const reopened = deserialize(written);
    expect(reopened).toEqual(doc);
    expect(JSON.parse(written).blocks[1]).not.toHaveProperty("status");
    expect(calculate(reopened).get(region.id)?.verification?.status).toBe("pass");
    expect(() => deserialize(JSON.stringify({ ...doc, blocks: [{ ...region, operator: "constructor" }] })))
      .toThrow(/Operador de verificação/);
    expect(() => deserialize(JSON.stringify({ ...doc, blocks: [{ ...region, left: { mode: "desconhecido" } }] })))
      .toThrow(/Origem de verificação/);
  });

  it("remapeia vínculos e referências a tabelas ao copiar, sem assumir IDs externos", () => {
    const source = blank();
    const other = blank();
    const target = equation("origem", "100 kN", 40);
    const table = { ...createBlock("table", 40, 140), id: "ensaio" } as DataTable;
    table.columns[0].unit = "kN";
    table.rows = [["80", ""]];
    const colId = table.columns[0].id;
    const region: Verification = {
      ...check(`dados(${colId})[1]`, ""),
      right: { mode: "result", target: target.id },
    };
    source.blocks = [target, table, region];
    const [newTarget, newTable, newCheck] = copyRegions(other, source);
    expect(newCheck).toMatchObject({
      left: { expression: `dados(${(newTable as DataTable).columns[0].id})[1]` },
      right: { target: newTarget.id },
    });
    expect(calculate({ blocks: [newTarget, newTable, newCheck] }).get(newCheck.id)?.verification)
      .toMatchObject({ status: "pass", ratio: 0.8 });
    expect(copyRegions(source, { documentId: source.documentId, blocks: [region] })[0])
      .toMatchObject({ right: { target: target.id } });
    expect(copyRegions({ ...other, blocks: [target] }, { documentId: source.documentId, blocks: [region] })[0])
      .toMatchObject({ right: { target: "", missingTarget: target.id } });
  });
});
