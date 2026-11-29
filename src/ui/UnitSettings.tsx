import { useState } from "react";
import type { UnitDefinition } from "../core/model";
import { canonicalNames } from "../core/syntax";
import {
  dimensionText,
  MAX_CUSTOM_UNITS,
  MAX_UNIT_REFERENCE,
  MAX_UNIT_SYMBOL,
  resolveUnits,
} from "../core/units";

export function UnitSettings({
  definitions,
  onApply,
  onClose,
}: {
  definitions: readonly UnitDefinition[];
  onApply: (definitions: UnitDefinition[]) => void;
  onClose: () => void;
}) {
  const [draft, setDraft] = useState([...definitions]);
  const registry = resolveUnits(draft);
  function update(index: number, patch: Partial<UnitDefinition>) {
    setDraft((rows) =>
      rows.map((row, i) => (i === index ? { ...row, ...patch } : row)),
    );
  }
  return (
    <>
      <p>
        Defina um símbolo como múltiplo de outra unidade. Por exemplo, uFrc com
        fator 2 e referência kN. Também é possível usar referências compostas,
        como N/mm².
      </p>
      <div className="unit-settings-rows">
        {draft.map((row, index) => {
          const error = registry.errors.get(index);
          const resolved = registry.units.get(
            canonicalNames(row.symbol.trim()),
          );
          const description = `custom-unit-${index}-status`;
          return (
            <fieldset key={index} aria-describedby={description}>
              <legend>Unidade {index + 1}</legend>
              <label className="field">
                Símbolo
                <input
                  autoFocus={index === 0}
                  value={row.symbol}
                  maxLength={MAX_UNIT_SYMBOL}
                  onChange={(e) => update(index, { symbol: e.target.value })}
                />
              </label>
              <label className="field">
                Fator
                <input
                  type="number"
                  step="any"
                  value={Number.isFinite(row.factor) ? row.factor : ""}
                  onChange={(e) =>
                    update(index, { factor: e.target.valueAsNumber })
                  }
                />
              </label>
              <label className="field">
                Referência
                <input
                  value={row.reference}
                  maxLength={MAX_UNIT_REFERENCE}
                  onChange={(e) => update(index, { reference: e.target.value })}
                />
              </label>
              <button
                type="button"
                className="text-button"
                aria-label={`Remover unidade ${index + 1}`}
                onClick={() =>
                  setDraft((rows) => rows.filter((_, i) => i !== index))
                }
              >
                Remover
              </button>
              <small id={description} className={error ? "error" : "hint"}>
                {error ??
                  (resolved && `Dimensão ${dimensionText(resolved.quantity)}`)}
              </small>
            </fieldset>
          );
        })}
      </div>
      <button
        type="button"
        className="outline"
        autoFocus={!draft.length}
        disabled={draft.length >= MAX_CUSTOM_UNITS}
        onClick={() =>
          setDraft((rows) => [
            ...rows,
            { symbol: "", factor: 1, reference: "" },
          ])
        }
      >
        Adicionar unidade
      </button>
      <p className="hint">
        O cadastro fica na memória. Itens com erro permanecem disponíveis para
        correção.
      </p>
      <div className="dialog-actions">
        <button type="button" onClick={onClose}>
          Cancelar
        </button>
        <button
          type="button"
          className="primary"
          disabled={draft.some((row) => !Number.isFinite(row.factor))}
          onClick={() => onApply(draft)}
        >
          Aplicar cadastro
        </button>
      </div>
    </>
  );
}
