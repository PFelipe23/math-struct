import { readFileSync } from "node:fs";
import { expect, it, vi } from "vitest";
import { openNative, openNativeLink, openNativeWebLink, saveDocument } from "../src/core/files";
import { deserialize } from "../src/core/file";

const native = vi.hoisted(() => ({
  open: vi.fn(),
  save: vi.fn(),
  readTextFile: vi.fn(),
  stat: vi.fn(),
  invoke: vi.fn(),
}));
vi.mock("@tauri-apps/plugin-dialog", () => ({
  open: native.open,
  save: native.save,
}));
vi.mock("@tauri-apps/plugin-fs", () => ({
  readTextFile: native.readTextFile,
  stat: native.stat,
}));
vi.mock("@tauri-apps/api/core", () => ({
  isTauri: () => true,
  invoke: native.invoke,
}));

it("o desktop só grava a migração no caminho escolhido ao salvar explicitamente", async () => {
  const original = readFileSync(
    new URL("./fixtures/v1-duas-paginas.mathstruct", import.meta.url),
    "utf8",
  );
  const path = "/documentos/ensaio.mathstruct";
  const copy = "/documentos/cópia.mathstruct";
  native.open.mockResolvedValue(path);
  native.stat.mockResolvedValue({ size: Buffer.byteLength(original) });
  native.readTextFile.mockResolvedValue(original);
  const opened = await openNative();
  expect(opened?.doc.version).toBe(2);
  expect(opened?.path).toBe(path);
  expect(native.invoke).not.toHaveBeenCalled();

  native.save.mockResolvedValueOnce(null).mockResolvedValueOnce(copy);
  expect(await saveDocument(opened!.doc, path, true)).toEqual({
    saved: false,
    path,
  });
  expect(native.invoke).not.toHaveBeenCalled();
  await saveDocument(opened!.doc, path, true);
  await saveDocument(opened!.doc, path);
  const calls = native.invoke.mock.calls;
  expect(calls.map(([command, args]) => [command, args.path])).toEqual([
    ["save_worksheet", copy],
    ["save_worksheet", path],
  ]);
  for (const [, args] of calls) {
    expect(JSON.parse(args.data).version).toBe(2);
    expect(deserialize(args.data)).toEqual(opened!.doc);
  }
});

it("o desktop resolve o destino relativo pelo caminho atual e lê apenas o arquivo autorizado", async () => {
  const original = readFileSync(new URL("./fixtures/v1-duas-paginas.mathstruct", import.meta.url), "utf8");
  const source = "/pasta-movida/entrada.mathstruct";
  const target = "/pasta-movida/anexos/alvo.mathstruct";
  native.open.mockReset();
  native.stat.mockReset();
  native.readTextFile.mockReset().mockResolvedValue(original);
  native.stat.mockRejectedValueOnce("forbidden path: " + target).mockResolvedValueOnce({ isFile: true, size: Buffer.byteLength(original) });
  native.open.mockResolvedValueOnce(target);
  expect((await openNativeLink(source, "anexos/alvo.mathstruct"))?.path).toBe(target);
  expect(native.open).toHaveBeenCalledWith(expect.objectContaining({ defaultPath: target, multiple: false }));
  expect(native.readTextFile).toHaveBeenCalledExactlyOnceWith(target);

  native.readTextFile.mockClear();
  native.stat.mockRejectedValueOnce("forbidden path: " + target).mockResolvedValueOnce({ isFile: true, size: Buffer.byteLength(original) });
  native.open.mockResolvedValueOnce("/pasta-movida/anexos/renomeado.mathstruct");
  await expect(openNativeLink(source, "anexos/alvo.mathstruct")).rejects.toThrow(/Reparar vínculo/);
  expect(native.readTextFile).not.toHaveBeenCalled();

  native.open.mockClear();
  native.stat.mockResolvedValueOnce({ isFile: true, size: Buffer.byteLength(original) });
  expect((await openNativeLink(source, "anexos/alvo.mathstruct"))?.path).toBe(target);
  expect(native.open).not.toHaveBeenCalled();
  native.readTextFile.mockClear();
  native.stat.mockRejectedValueOnce("No such file or directory");
  await expect(openNativeLink(source, "anexos/alvo.mathstruct")).rejects.toThrow(/localizar/);
  expect(native.readTextFile).not.toHaveBeenCalled();
});

it("o desktop encaminha ao abridor externo apenas endereços HTTP ou HTTPS", async () => {
  native.invoke.mockClear().mockResolvedValue(undefined);
  await expect(openNativeWebLink("file:///documentos/ensaio.mathstruct")).rejects.toThrow(/http/);
  expect(native.invoke).not.toHaveBeenCalled();
  await openNativeWebLink("https://example.test/cálculo");
  expect(native.invoke).toHaveBeenCalledExactlyOnceWith("open_web_link", {
    address: "https://example.test/c%C3%A1lculo",
  });
});
