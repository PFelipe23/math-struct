import { equationDeclaration, type Result } from "./engine";
import { ordered, type Worksheet } from "./model";
import { functionSignature, nativeFunctions } from "./nativeFunctions";
import { canonicalNames, constants, prettyName, unitsByName } from "./syntax";

export type SuggestionKind =
  | "parameter"
  | "variable"
  | "function"
  | "constant"
  | "unit"
  | "builtin";
export interface Suggestion {
  name: string;
  kind: SuggestionKind;
  detail: string;
  parameters?: readonly string[];
  definitionId?: string;
}

const catalog: Suggestion[] = [
  ...Array.from(
    constants,
    ([name, value]): Suggestion => ({
      name,
      kind: "constant",
      detail: String(value),
    }),
  ),
  ...Array.from(
    nativeFunctions,
    ([name, help]): Suggestion => ({
      name,
      kind: "builtin",
      detail: `${help.description} · ${functionSignature(name, help)}`,
      parameters: help.parameters,
    }),
  ),
  ...Array.from(
    unitsByName,
    ([name, dimension]): Suggestion => ({
      name,
      kind: "unit",
      detail: dimension,
    }),
  ),
];

export function definitionsAt(
  doc: Worksheet,
  regionId: string,
  results: ReadonlyMap<string, Result>,
) {
  const visible = new Map<string, Suggestion>();
  for (const block of ordered(doc.blocks)) {
    if (block.id === regionId) break;
    if (block.kind !== "equation") continue;
    let declaration;
    try {
      declaration = equationDeclaration(block);
    } catch {
      continue;
    }
    if (!declaration?.name) continue;
    const { name, params } = declaration;
    const result = results.get(block.id);
    if (!result || result.error) {
      visible.delete(name);
      continue;
    }
    const value = params ? `${name}(${params.join("; ")})` : result.display;
    visible.set(name, {
      name,
      kind: params ? "function" : "variable",
      detail: [block.label, value].filter(Boolean).join(" · "),
      parameters: params ?? undefined,
      definitionId: block.id,
    });
  }
  return visible;
}

export function suggestSymbols(
  definitions: ReadonlyMap<string, Suggestion>,
  local: readonly string[],
  query: string,
) {
  const scoped = new Map(definitions);
  for (const name of local)
    scoped.set(name, {
      name,
      kind: "parameter",
      detail: "Argumento da função em edição",
    });
  const marker = query[0];
  const prefix = canonicalNames(
    marker === "@" || marker === "$" ? query.slice(1) : query,
  );
  const candidates = [...scoped.values(), ...catalog].filter(
    ({ name, kind }) => {
      if (marker === "@" && kind !== "unit") return false;
      if (marker === "$" && kind !== "variable" && kind !== "parameter")
        return false;
      return name.startsWith(prefix) || prettyName(name).startsWith(prefix);
    },
  );
  const exact = candidates.some((item) => item.name === prefix);
  // Prefer exact names, then shorter completions. Keep case significant.
  return {
    exact,
    items: candidates.sort(
      (a, b) =>
        Number(b.name === prefix) - Number(a.name === prefix) ||
        a.name.length - b.name.length ||
        a.name.localeCompare(b.name, "pt-BR"),
    ),
  };
}
