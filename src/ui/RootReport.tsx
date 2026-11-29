import { quantityText } from "../core/engine";
import type { RootReport } from "../core/root";

const statusLabel = {
  exact: "Convergiu · resíduo zero",
  tolerance: "Convergiu pela tolerância em x",
  "same-sign": "Sem mudança de sinal",
  "iteration-limit": "Limite de iterações atingido",
  "precision-limit": "Limite de precisão numérica atingido",
};

export function RootReportView({ report, presentation = "inspector" }: {
  report: RootReport;
  presentation?: "inspector" | "sheet" | "print";
}) {
  const { search, functionName, domainUnit, tolerance, toleranceUnit, residueUnit } = report;
  const title = "Bisseção de " + functionName;
  const converged = search.status === "exact" || search.status === "tolerance";
  const status = search.status === "exact" && search.iterations === 0
    ? "Convergiu em um extremo"
    : statusLabel[search.status];
  const fields: [string, string][] = search.status === "same-sign"
    ? search.endpoints.map(({ x, y }) =>
        [functionName + "(" + quantityText(x, domainUnit) + ")", quantityText(y, residueUnit)])
    : [
        [converged ? "Estimativa" : "Estimativa não confirmada", quantityText(search.estimate.x, domainUnit)],
        ["Erro estimado em x", quantityText(search.error, toleranceUnit)],
        ["Resíduo f(x)", quantityText(search.estimate.y, residueUnit)],
      ];
  fields.push(["Tolerância em x", quantityText(tolerance, toleranceUnit)]);
  if (presentation !== "inspector") {
    if (!converged) return null;
    return (
      <p className="root-summary">
        {title} · {status}
        {presentation === "print" && " · " + fields.map(([label, value]) => label + " " + value).join(" · ")}
      </p>
    );
  }
  fields.push(["Iterações", search.iterations + " / " + report.maxIterations]);
  return (
    <section className="root-report" aria-label={title}>
      <h3>{title}</h3>
      <p>{status}</p>
      <dl>
        {fields.map(([label, value], i) => (
          <div key={i}>
            <dt>{label}</dt>
            <dd>{value}</dd>
          </div>
        ))}
      </dl>
    </section>
  );
}
