import { resolveUnits } from "../core/units";
import { useMemo, useState } from "react";
import { calculate, type SymbolUse } from "../core/engine";
import type { Worksheet } from "../core/model";
import {
  constants,
  isUnitName,
  prettyName,
  reservedName,
  setTokenRole,
  unitSpelling,
  symbolTokens,
} from "../core/syntax";

export const roleNames = {
  variable: "Variável",
  parameter: "Parâmetro local",
  unit: "Unidade",
  constant: "Constante",
  function: "Função da memória",
  builtin: "Função nativa",
  unresolved: "Nome ainda indisponível",
};
export function symbolDescription(use: SymbolUse) {
  let role = roleNames[use.role];
  if (use.scope === "global")
    role =
      use.role === "unresolved"
        ? "Global ainda indisponível"
        : use.role === "function"
          ? "Função global"
          : "Variável global";
  const choice =
    use.role === "unit" || use.explicit
      ? use.explicit
        ? " · explícita"
        : " · automática"
      : "";
  return (
    (use.role === "unit" ? unitSpelling(use.name) : prettyName(use.name)) +
    (prettyName(use.name) !== use.name ? " (" + use.name + ")" : "") +
    " — " +
    role +
    choice
  );
}
export function SymbolMeanings({
  uses,
  onJump,
}: {
  uses: readonly SymbolUse[];
  onJump?: (id: string) => void;
}) {
  return (
    <ul className="symbol-meanings" aria-label="Significados dos símbolos">
      {uses.map((use, i) => (
        <li key={i}>
          <span>
            {symbolDescription(use)}
            {use.role === "constant" ? " · " + constants.get(use.name) : ""}
          </span>
          {use.definitionId &&
            (onJump ? (
              <button
                type="button"
                onClick={() => onJump(use.definitionId!)}
                aria-label={
                  (use.role === "unresolved"
                    ? "Consultar definição posterior de "
                    : "Ver origem de ") + prettyName(use.name)
                }
              >
                Origem ↗
              </button>
            ) : (
              <small>
                {use.role === "unresolved"
                  ? "Definição posterior"
                  : "Definição"}
                : {use.definitionId}
              </small>
            ))}
        </li>
      ))}
    </ul>
  );
}
export function SymbolTools({
  source,
  doc,
  regionId,
  onChange,
}: {
  source: string;
  doc?: Worksheet;
  regionId: string;
  onChange: (source: string) => void;
}) {
  const [open, setOpen] = useState(false),
    [which, setWhich] = useState("0"),
    [error, setError] = useState("");
  const { names } = resolveUnits(doc?.customUnits);
  const tokens = useMemo(() => symbolTokens(source, names), [source, names]);
  const token = tokens[Number(which)] ?? tokens[0];
  const uses = useMemo(() => {
    if (!open || !doc) return [];
    return (
      calculate({
        ...doc,
        blocks: doc.blocks.map((b) =>
          b.id === regionId && b.kind === "equation"
            ? { ...b, source, sourceFormat: undefined }
            : b,
        ),
      }).get(regionId)?.symbols ?? []
    );
  }, [open, doc, source, regionId]);
  const current =
    token?.prefix === "@" || token?.literalUnit
      ? "unit"
      : token?.prefix === "$"
        ? "variable"
        : token && constants.has(token.name)
          ? "constant"
          : "auto";
  return (
    <details
      className="symbol-tools"
      onToggle={(e) => setOpen(e.currentTarget.open)}
    >
      <summary>Papéis dos símbolos</summary>
      {open && (
        <>
          <p>
            Selecione uma ocorrência para escolher seu papel. @ marca unidade; $
            exige variável. A tipografia preserva a identidade do nome.
          </p>
          <label>
            Ocorrência na expressão
            <select
              aria-label="Ocorrência na expressão"
              value={tokens[Number(which)] ? which : "0"}
              onChange={(e) => setWhich(e.target.value)}
            >
              {tokens.map((t, i) => (
                <option key={i} value={i}>
                  {i + 1} · {prettyName(t.name)}
                  {t.call ? " (chamada)" : ""}
                </option>
              ))}
            </select>
          </label>
          <label>
            Papel do símbolo
            <select
              aria-label="Papel do símbolo"
              value={current}
              disabled={!token || token.call}
              onChange={(e) => {
                try {
                  onChange(
                    setTokenRole(
                      source,
                      token,
                      e.target.value as
                        "auto" | "variable" | "unit" | "constant",
                      names,
                    ),
                  );
                  setError("");
                } catch (cause) {
                  setError((cause as Error).message);
                }
              }}
            >
              <option value="auto">Automático pelo escopo</option>
              <option
                value="variable"
                disabled={!token || reservedName(token.name)}
              >
                Variável explícita
              </option>
              <option value="unit" disabled={!token || (!isUnitName(token.name) && !names.has(token.name))}>
                Unidade explícita
              </option>
              <option
                value="constant"
                disabled={!token || !constants.has(token.name)}
              >
                Constante
              </option>
            </select>
          </label>
          {error && (
            <p className="error" role="alert">
              {error}
            </p>
          )}
          <SymbolMeanings uses={uses} />
          <small>
            Uma definição posterior impede a unidade automática. Constantes pi/π
            e e e funções nativas são reservadas. Nomes diferenciam maiúsculas e
            minúsculas.
          </small>
        </>
      )}
    </details>
  );
}
