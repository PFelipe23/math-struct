import { expect, type Page } from "@playwright/test";
import { deserialize } from "../../src/core/file";
import type { Worksheet } from "../../src/core/model";

// The UI confirms transaction completion; tests read the same durable store as recovery.
export async function draft(page: Page): Promise<Worksheet> {
  await expect(page.locator(".draft-status")).toHaveText(
    "Rascunho salvo neste dispositivo",
  );
  const data = await page.evaluate(async () => {
    const db = await new Promise<IDBDatabase>((resolve, reject) => {
      const r = indexedDB.open("openstruct.mathstruct.drafts", 1);
      r.onsuccess = () => resolve(r.result);
      r.onerror = () => reject(r.error);
    });
    try {
      const tx = db.transaction(["documents", "snapshots"], "readonly");
      const document = await new Promise<{ headId: number }>(
        (resolve, reject) => {
          const r = tx
            .objectStore("documents")
            .get(
              (sessionStorage.getItem("openstruct.mathstruct.activeDocument") ??
                localStorage.getItem("openstruct.mathstruct.activeDocument"))!,
            );
          r.onsuccess = () => resolve(r.result);
          r.onerror = () => reject(r.error);
        },
      );
      const snapshot = await new Promise<{ data: string }>(
        (resolve, reject) => {
          const r = tx.objectStore("snapshots").get(document.headId);
          r.onsuccess = () => resolve(r.result);
          r.onerror = () => reject(r.error);
        },
      );
      return snapshot.data;
    } finally {
      db.close();
    }
  });
  return deserialize(data);
}
