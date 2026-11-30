import type { ReactNode } from "react";
import { ArrowUpRight } from "lucide-react";
import { quantityText } from "../core/engine";
import type { Verification } from "../core/model";
import {
  verificationOperators,
  verificationSides,
  verificationSymbols,
  type VerificationReport,
} from "../core/verification";

const conclusion = {
  pass: "Atende",
  fail: "Não atende",
  indeterminate: "Não foi possível avaliar",
};
const ratioText = new Intl.NumberFormat("pt-BR", {
  useGrouping: false,
  minimumFractionDigits: 2,
  maximumFractionDigits: 6,
});
const scientificRatio = new Intl.NumberFormat("pt-BR", {
  notation: "scientific",
  minimumFractionDigits: 2,
  maximumFractionDigits: 6,
});
function formatRatio(ratio: number) {
  const magnitude = Math.abs(ratio);
  const format = (magnitude > 0 && magnitude < 0.01) || magnitude >= 1e8
    ? scientificRatio
    : ratioText;
  return format.format(Object.is(ratio, -0) ? 0 : ratio);
}

export function VerificationView({
  block,
  report,
  title,
  onJump,
}: {
  block: Verification;
  report?: VerificationReport;
  title: ReactNode;
  onJump?: (id: string) => void;
}) {
  const status = report?.status ?? "indeterminate";
  return (
    <div className="verification-card" data-verification-status={status}>
      <div className="verification-title">{title}</div>
      <p>Critério <strong>S {verificationOperators[block.operator]} R</strong></p>
      {verificationSides.map((side) => {
        const operand = block[side];
        const data = report?.[side];
        const name = verificationSymbols[side];
        const quantity = data?.quantity;
        return (
          <div key={side} className="verification-operand">
            <p>
              <strong>{name}</strong>{" · "}
              {operand.mode === "expression"
                ? <span>{operand.expression || "Expressão não informada"}</span>
                : "Resultado vinculado"}
              {" → "}
              <strong>{quantity ? quantityText(quantity.n, quantity.u) : "—"}</strong>
            </p>
            {data?.origins.map((origin) => {
              const label = origin.label || origin.source || origin.id;
              const details = origin.source && origin.source !== label
                ? " (" + origin.source + ")"
                : "";
              return (
                <div key={origin.id} className="verification-origin">
                  <span>Origem de {name} · </span>
                  {onJump ? (
                    <button
                      type="button"
                      aria-label={`Ir à origem de ${name}: ${label}`}
                      onClick={(event) => {
                        event.stopPropagation();
                        onJump(origin.id);
                      }}
                    >
                      {label}{details}
                      <ArrowUpRight size={12} aria-hidden="true" />
                    </button>
                  ) : <span>{label}{details}</span>}
                  {origin.scratch && " · Rascunho"}
                </div>
              );
            })}
            {data?.error && <p className="verification-error">{data.error}</p>}
          </div>
        );
      })}
      {report?.error && <p className="verification-error">{report.error}</p>}
      {report?.ratio !== undefined && <p>Relação S/R <strong>{formatRatio(report.ratio)}</strong></p>}
      <p className="verification-conclusion" aria-live={onJump ? "polite" : undefined}>
        Conclusão <strong>{conclusion[status]}</strong>
      </p>
    </div>
  );
}
