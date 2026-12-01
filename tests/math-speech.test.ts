import { describe, expect, it } from "vitest";
import { calculate, spokenEquation } from "../src/core/engine";
import { speakIdentifier, speakUnit } from "../src/core/mathSpeech";
import { blank, createBlock, type Equation } from "../src/core/model";

function voice(...sources: string[]) {
  const blocks = sources.map((source, i): Equation => ({
    ...createBlock("equation", 30, i * 90), kind: "equation", id: String(i),
    source, precision: 6, unit: "", substitution: false,
  }));
  const results = calculate({ ...blank(), blocks });
  return blocks.map((block) => spokenEquation(block, results.get(block.id)));
}

describe("descrição falada das fórmulas", () => {
  it("indica a definição com alfa, o numerador, o expoente e o denominador na ordem certa", () => {
    const [_, definition] = voice("L := 3 m", "α := L^2/(2*L)");
    expect(definition).toMatch(/^Definição\. Define alfa como fração\. Numerador, L elevado a 2, fim do expoente\. Denominador, .*2 vezes L.*\. Fim da fração\. Resultado 1,5\. Unidade metro elevado a 2 por metro\./);
  });

  it("distingue avaliar de comparar e pronuncia a unidade composta", () => {
    const [, evaluation, comparison, force] = voice("α := 3 m", "α =", "α >= 2 m", "12 kN/m =");
    expect(evaluation).toBe("Avaliação. alfa. Resultado 3. Unidade metro.");
    expect(comparison).toBe("Comparação. alfa é maior ou igual a 2 metro. Resultado 1.");
    expect(force).toContain("Resultado 12. Unidade quilonewton por metro.");
    expect(speakIdentifier("Λ_i")).toBe("lambda maiúsculo subscrito i");
    expect(speakUnit("N/mm²")).toBe("newton por milímetro elevado a 2");
  });

  it("não anuncia valor antigo ou válido para uma fórmula com diagnóstico", () => {
    const [_, incompatible, broken, call] = voice("α := 3 m", "α + 2 kN =", "α +", "sqrt()");
    expect(incompatible).toMatch(/Erro.*incompatíveis/);
    expect(broken).toMatch(/Erro/);
    expect(call).toMatch(/Erro/);
    for (const failed of [incompatible, broken, call]) expect(failed).not.toContain("Resultado ");
  });
});
