import { invoke, isTauri } from "@tauri-apps/api/core";
import { deserialize, fileName, MAX_FILE_BYTES, serialize } from "./file";
import type { Worksheet } from "./model";

const filters = [{ name: "MathStruct", extensions: ["mathstruct"] }];
const csvFilters = [{ name: "CSV", extensions: ["csv"] }];

async function pickNativeFile(
  filters: { name: string; extensions: string[] }[],
) {
  const { open } = await import("@tauri-apps/plugin-dialog");
  const path = await open({ multiple: false, filters });
  if (!path) return null;
  const { stat } = await import("@tauri-apps/plugin-fs");
  if ((await stat(path)).size > MAX_FILE_BYTES)
    throw new Error("O arquivo excede 16 MiB.");
  return path;
}

export async function openNative() {
  const path = await pickNativeFile(filters);
  if (!path) return null;
  const { readTextFile } = await import("@tauri-apps/plugin-fs");
  return { doc: deserialize(await readTextFile(path)), path };
}

export async function openNativeCsv() {
  const path = await pickNativeFile(csvFilters);
  if (!path) return null;
  const { readFile } = await import("@tauri-apps/plugin-fs");
  const text = decodeCsv(await readFile(path));
  return { text, name: path.split(/[\\/]/).pop()! };
}

function decodeCsv(bytes: ArrayBuffer | Uint8Array) {
  if (bytes.byteLength > MAX_FILE_BYTES)
    throw new Error("O arquivo excede 16 MiB.");
  try {
    return new TextDecoder("utf-8", { fatal: true }).decode(bytes);
  } catch {
    throw new Error("O CSV deve estar codificado em UTF-8.");
  }
}

export async function readCsvFile(file: File) {
  if (file.size > MAX_FILE_BYTES) throw new Error("O arquivo excede 16 MiB.");
  return { name: file.name, text: decodeCsv(await file.arrayBuffer()) };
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
