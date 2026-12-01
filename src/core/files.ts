import { invoke, isTauri } from "@tauri-apps/api/core";
import { deserialize, fileName, MAX_FILE_BYTES, serialize } from "./file";
import type { Worksheet } from "./model";
import { nativeLinkPath, sameNativeLinkFile, webDestination, worksheetLinkPath } from "./navigation";

const filters = [{ name: "MathStruct", extensions: ["mathstruct"] }];
const csvFilters = [{ name: "CSV", extensions: ["csv"] }];

async function pickNativeFile(
  filters: { name: string; extensions: string[] }[],
  defaultPath?: string,
) {
  const { open } = await import("@tauri-apps/plugin-dialog");
  const path = await open({ multiple: false, filters, ...(defaultPath ? { defaultPath } : {}) });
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

export async function chooseNativeWorksheet(defaultPath?: string) {
  return pickNativeFile(filters, defaultPath);
}

export async function openNativeLink(source: string, relative: string) {
  const expected = nativeLinkPath(source, relative);
  const { readTextFile, stat } = await import("@tauri-apps/plugin-fs");
  // A previously approved file can be opened again. Otherwise the file dialog
  // grants access only to the file explicitly chosen by the user.
  const info = await stat(expected).catch((error: unknown) => {
    const message = error instanceof Error ? error.message : String(error);
    if (message.startsWith("forbidden path:")) return null;
    throw new Error("Não foi possível localizar ou ler o arquivo do vínculo.");
  });
  if (info && !info.isFile) throw new Error("O destino não é um arquivo .mathstruct.");
  const path = info ? expected : await chooseNativeWorksheet(expected);
  if (!path) return null;
  if (!sameNativeLinkFile(expected, path))
    throw new Error("O arquivo selecionado não corresponde ao destino. Use Reparar vínculo para escolher outro.");
  if (info && info.size > MAX_FILE_BYTES) throw new Error("O arquivo excede 16 MiB.");
  return { doc: deserialize(await readTextFile(path)), path };
}

export async function openNativeWebLink(address: string) {
  await invoke("open_web_link", { address: webDestination(address) });
}

export function browserFolderFiles(files: Iterable<File>) {
  const members = new Map<string, File>();
  let folder = "";
  for (const file of files) {
    const [root, ...parts] = file.webkitRelativePath.split("/");
    if (!root || !parts.length || !/\.mathstruct$/i.test(file.name)) continue;
    const path = parts.join("/");
    if ((folder && root !== folder) || members.has(path))
      throw new Error("Selecione uma única pasta de memórias.");
    try {
      if (worksheetLinkPath(path) !== path) continue;
    } catch {
      continue;
    }
    folder = root;
    members.set(path, file);
  }
  if (!members.size) throw new Error("A pasta não contém memórias .mathstruct.");
  return { name: folder, members };
}

export async function readBrowserWorksheet(file: File) {
  if (file.size > MAX_FILE_BYTES) throw new Error("O arquivo excede 16 MiB.");
  return deserialize(await file.text());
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
