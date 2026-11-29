import { invoke, isTauri } from "@tauri-apps/api/core";
import { deserialize, fileName, MAX_FILE_BYTES, serialize } from "./file";
import type { Worksheet } from "./model";

const filters = [{ name: "MathStruct", extensions: ["mathstruct"] }];
const csvFilters = [{ name: "CSV", extensions: ["csv"] }];

async function readNativeText(
  filters: { name: string; extensions: string[] }[],
) {
  const { open } = await import("@tauri-apps/plugin-dialog");
  const path = await open({ multiple: false, filters });
  if (!path) return null;
  const { readTextFile, stat } = await import("@tauri-apps/plugin-fs");
  if ((await stat(path)).size > MAX_FILE_BYTES)
    throw new Error("O arquivo excede 16 MiB.");
  const text = await readTextFile(path);
  if (new Blob([text]).size > MAX_FILE_BYTES)
    throw new Error("O arquivo excede 16 MiB.");
  return { text, path };
}

export async function openNative() {
  const file = await readNativeText(filters);
  return file && { doc: deserialize(file.text), path: file.path };
}

export async function openNativeCsv() {
  const file = await readNativeText(csvFilters);
  return file && { text: file.text, name: file.path.split(/[\\/]/).pop()! };
}

export async function readCsvFile(file: File) {
  if (file.size > MAX_FILE_BYTES) throw new Error("O arquivo excede 16 MiB.");
  const bytes = await file.arrayBuffer();
  try {
    return {
      name: file.name,
      text: new TextDecoder("utf-8", { fatal: true }).decode(bytes),
    };
  } catch {
    throw new Error("O CSV deve estar codificado em UTF-8.");
  }
}

function download(blob: Blob, name: string) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 3000);
}

export async function saveCsv(csv: string, title: string) {
  const data = "\uFEFF" + csv;
  const name = fileName(title).replace(/\.mathstruct$/, ".csv");
  const blob = new Blob([data], { type: "text/csv;charset=utf-8" });
  if (blob.size > MAX_FILE_BYTES) throw new Error("O arquivo excede 16 MiB.");
  if (isTauri()) {
    const { save } = await import("@tauri-apps/plugin-dialog");
    const path = await save({ defaultPath: name, filters: csvFilters });
    if (!path) return false;
    await invoke("save_csv", { path, data });
  } else download(blob, name);
  return true;
}
export async function saveDocument(
  doc: Worksheet,
  previous: string | null,
  asCopy = false,
) {
  const data = serialize(doc);
  if (new Blob([data]).size > MAX_FILE_BYTES)
    throw new Error("O arquivo excede 16 MiB.");
  if (isTauri()) {
    const { save } = await import("@tauri-apps/plugin-dialog");
    const path =
      (!asCopy && previous) ||
      (await save({ defaultPath: fileName(doc.title), filters }));
    if (!path) return { saved: false, path: previous };
    await invoke("save_worksheet", { path, data });
    return { saved: true, path };
  }
  download(new Blob([data], { type: "application/json" }), fileName(doc.title));
  return { saved: true, path: null };
}
export { isTauri };
