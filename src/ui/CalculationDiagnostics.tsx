import type { DiagnosticStep, Result } from "../core/engine";
import type { Block } from "../core/model";
import { MathView } from "./MathView";

function chain(step?: DiagnosticStep) {
  const steps: DiagnosticStep[] = [];
  while (step) {
    steps.push(step);
    step = step.cause;
  }
  return steps;
}

export function CalculationDiagnostics({
  blocks,
  results,
  selected,
  investigation,
  onInvestigate,
  onJump,
  onHelp,
}: {
  blocks: readonly Block[];
  results: Map<string, Result>;
  selected: string;
  investigation: string;
  onInvestigate: (id: string) => void;
  onJump: (id: string) => void;
  onHelp?: (regionId: string, message: string) => void;
}) {
  const findings = [...results.values()].flatMap((r) =>
    r.diagnostic ? [r.diagnostic] : [],
  );
  if (!findings.length) return null;
  const related = findings.flatMap((step) => {
    let current: DiagnosticStep | undefined = step;
    let distance = 0;
    while (current && current.regionId !== selected) {
      current = current.cause;
      distance++;
    }
    return current ? [{ step, distance }] : [];
  });
  const target =
    related.find((r) => r.step.regionId === investigation)?.step ??
    results.get(selected)?.diagnostic ??
    related[0]?.step;
  if (!target) return null;
  const affected = related.filter((r) => r.distance > 0);
  const steps = chain(target).reverse();
  const current = steps.find((s) => s.regionId === selected)!;
  const labels = new Map(
    blocks.map((b) => [
      b.id,
      b.label ||
        (b.kind === "equation"
          ? b.source
          : b.kind === "plot"
            ? b.expression
            : "Resultado vinculado") ||
        b.id,
    ]),
  );
  function inspect(resultId: string, regionId = resultId) {
    onInvestigate(resultId);
    onJump(regionId);
  }
  return (
    <section className="calc-diagnostics" aria-label="Rastreamento do cálculo">
      <h3>Rastreamento do cálculo</h3>
      <label className="field">
        Resultado investigado
        <select
          value={target.regionId}
          onChange={(e) => inspect(e.target.value)}
        >
          {findings.map((s) => (
            <option key={s.regionId} value={s.regionId}>
              {labels.get(s.regionId)}
            </option>
          ))}
        </select>
      </label>
      <ol>
        {steps.map((s, i) => (
          <li key={s.regionId}>
            <button
              type="button"
              aria-current={s === current ? "step" : undefined}
              onClick={() => inspect(target.regionId, s.regionId)}
            >
              <small>
                {i === 0
                  ? "Causa inicial"
                  : i === 1
                    ? "Dependência direta"
                    : "Dependência indireta"}
              </small>
              {labels.get(s.regionId)}
            </button>
          </li>
        ))}
      </ol>
      <p>{current.message}</p>
      {onHelp && <button type="button" className="text-button"
        onClick={() => onHelp(current.regionId, current.message)}>Ajuda sobre este erro</button>}
      {current.formula && (
        <div className="diagnostic-formula">
          <span>{current.detail}</span>
          <MathView latex={current.formula} />
        </div>
      )}
      {selected !== target.regionId && (
        <button
          className="text-button"
          onClick={() => inspect(target.regionId)}
        >
          Voltar ao resultado investigado
        </button>
      )}
      {affected.length > 0 && (
        <details>
          <summary>Resultados afetados ({affected.length})</summary>
          {affected.map(({ step, distance }) => (
            <button
              type="button"
              key={step.regionId}
              onClick={() => inspect(step.regionId)}
            >
              <small>{distance === 1 ? "Direto" : "Indireto"}</small>
              {labels.get(step.regionId)}
            </button>
          ))}
        </details>
      )}
    </section>
  );
}
