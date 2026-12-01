import beam from "../../examples/modelos/viga-biapoiada.mathstruct?raw";
import oscillator from "../../examples/modelos/oscilador-amortecido.mathstruct?raw";
import technicalA4 from "../../examples/modelos/memoria-tecnica-a4.mathstruct?raw";
import { deserialize } from "../core/file";
import { uid } from "../core/model";

const files = {
  "viga-biapoiada": beam,
  "oscilador-amortecido": oscillator,
  "memoria-tecnica-a4": technicalA4,
} as const;

export type TemplateId = keyof typeof files;

export function readModel(id: TemplateId) {
  const doc = deserialize(files[id]);
  if (doc.modelInfo?.origin.id !== id) throw new Error("Identificação inválida no modelo " + id + ".");
  return { ...doc, modelInfo: doc.modelInfo };
}

export const modelCatalog = (Object.keys(files) as TemplateId[]).map((id) => {
  const { modelInfo, title } = readModel(id);
  return { id, title, info: modelInfo };
});

export function instantiateModel(id: TemplateId) {
  // IDs of regions and columns are local to a memory. Keep them, including
  // the order of coincident definitions and every explicit link.
  return { ...readModel(id), documentId: uid() };
}
