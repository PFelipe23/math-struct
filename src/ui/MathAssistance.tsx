import { useLayoutEffect, useRef } from "react";
import { nativeFunctions, functionSignature } from "../core/nativeFunctions";
import type { Suggestion, SuggestionKind } from "../core/assistance";
import { prettyName } from "../core/syntax";

const categories: Record<SuggestionKind, string> = {
  variable: "Variável",
  parameter: "Parâmetro local",
  function: "Função da memória",
  constant: "Constante",
  unit: "Unidade",
  builtin: "Função nativa",
};

export function MathSuggestions({
  id,
  items,
  active,
  onChoose,
  onHelp,
}: {
  id: string;
  items: Suggestion[];
  active: number;
  onChoose: (item: Suggestion) => void;
  onHelp: () => void;
}) {
  const selected = useRef<HTMLLIElement>(null);
  useLayoutEffect(() => {
    selected.current?.scrollIntoView({ block: "nearest", inline: "nearest" });
  }, [active, items]);
  return (
    <div className="math-assistance">
      {!items.length && <p role="status">Nenhuma sugestão encontrada.</p>}
      <ul id={id} role="listbox" aria-label="Sugestões de matemática">
        {items.map((item, index) => (
          <li
            key={`${item.kind}:${item.name}`}
            id={`${id}-${index}`}
            role="option"
            data-definition={item.definitionId}
            aria-selected={active === index}
            ref={active === index ? selected : undefined}
            onPointerDown={(e) => e.preventDefault()}
            onClick={() => onChoose(item)}
          >
            <strong>
              {item.kind === "unit" ? "@" + item.name : prettyName(item.name)}
            </strong>
            <span>{categories[item.kind]}</span>
            {item.detail && <small>{item.detail}</small>}
          </li>
        ))}
      </ul>
      {items[active] && (
        <button type="button" className="text-button" onClick={onHelp}>
          {items[active].kind === "unit"
            ? "Ajuda da unidade (F1)"
            : items[active].kind === "builtin" ? "Ajuda da função (F1)" : "Ajuda do símbolo (F1)"}
        </button>
      )}
    </div>
  );
}

export function MathSymbolHelp({
  id,
  item,
  allowExample,
  onClose,
  onInsert,
}: {
  id: string;
  item: Suggestion;
  allowExample: boolean;
  onClose: () => void;
  onInsert: (example?: string) => void;
}) {
  const title = useRef<HTMLHeadingElement>(null);
  useLayoutEffect(() => {
    title.current?.focus({ preventScroll: true });
  }, []);
  const help =
    item.kind === "builtin" ? nativeFunctions.get(item.name) : undefined;
  const heading = help?.description ?? (item.kind === "unit"
    ? `Unidade ${item.name}`
    : `${categories[item.kind]} ${prettyName(item.name)}`);
  return (
    <section
      className="math-assistance math-function-help"
      aria-labelledby={id}
    >
      <h4 ref={title} id={id} tabIndex={-1}>
        {heading}
      </h4>
      {help ? (
        <>
          <code>{functionSignature(item.name, help)}</code>
          <p>{help.domain}</p>
          <p>
            Exemplo <code>{help.example}</code>
          </p>
        </>
      ) : (
        <p>{item.detail || "Este símbolo está disponível nesta posição da folha."}</p>
      )}
      <div className="inline-tools">
        {(help || item.kind === "unit") && (
          <button type="button" onClick={() => onInsert()}>
            {help ? "Inserir modelo" : "Inserir unidade"}
          </button>
        )}
        {help && (
          <button
            type="button"
            disabled={!allowExample}
            onClick={() => onInsert(help.example)}
          >
            Inserir exemplo
          </button>
        )}
        <button type="button" onClick={onClose}>
          Voltar à fórmula
        </button>
      </div>
    </section>
  );
}
