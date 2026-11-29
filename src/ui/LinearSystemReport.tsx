import { numberText, quantityText } from "../core/engine";
import { CONDITION_WARNING, LINEAR_METHOD, type LinearSystemReport } from "../core/linearSystem";

export function LinearSystemReportView({ report, presentation = "inspector" }: {
  report: LinearSystemReport;
  presentation?: "inspector" | "sheet" | "print";
}) {
  const { order, reciprocalCondition, residual, residualUnit, residualNorm, scaledResidual } = report;
  const title = "Sistema linear " + order + " × " + order;
  const sensitive = reciprocalCondition < CONDITION_WARNING;
  const status = sensitive ? "Sensível a perturbações" : "Sem alerta de condicionamento";
  const conditionText = numberText(reciprocalCondition, 6);
  const normText = quantityText(residualNorm, residualUnit, 8);
  const scaledText = numberText(scaledResidual, 8);
  if (presentation !== "inspector") {
    return (
      <p className="linear-summary" data-sensitive={sensitive || undefined}>
        {title} · {LINEAR_METHOD} · {status}
        {presentation === "print" &&
          " · rcond∞ " + conditionText + " · Norma do resíduo " + normText +
          " · Resíduo relativo escalonado " + scaledText}
      </p>
    );
  }
  const fields = [
    ["Método", LINEAR_METHOD],
    ["rcond∞", conditionText],
    ["Resíduo K·u − F", "[" + residual.map((r) => quantityText(r, residualUnit, 8)).join("; ") + "]"],
    ["Norma do resíduo ‖r‖∞", normText],
    ["Resíduo relativo escalonado", scaledText],
  ];
  return (
    <section className="linear-report" aria-label={title}>
      <h3>{title}</h3>
      <p data-sensitive={sensitive || undefined}>{status}</p>
      <dl>
        {fields.map(([label, value]) => (
          <div key={label}><dt>{label}</dt><dd>{value}</dd></div>
        ))}
      </dl>
      <small>
        Alerta se rcond∞ &lt; {numberText(CONDITION_WARNING, 3)}.
        {sensitive && " Um resíduo pequeno não garante baixa sensibilidade aos dados."}
      </small>
    </section>
  );
}
