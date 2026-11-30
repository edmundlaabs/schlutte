import { test } from "node:test";
import assert from "node:assert/strict";
import { BildFehltFehler, blobBytes } from "./db.ts";

test("blobBytes: liefert den Inhalt eines lesbaren Bilds", async () => {
  const bytes = await blobBytes({ id: "f1", blob: new Blob([new Uint8Array([1, 2, 3])], { type: "image/jpeg" }) });
  assert.deepEqual([...bytes], [1, 2, 3]);
});

test("blobBytes: leeres Bild wird abgelehnt (nie 0 Byte hochladen)", async () => {
  await assert.rejects(blobBytes({ id: "f2", blob: new Blob([], { type: "image/png" }) }), (e) => e instanceof BildFehltFehler && /leer/.test(e.message));
});

test("blobBytes: unlesbares Bild (Safari NotFoundError) wird als BildFehltFehler gemeldet", async () => {
  const kaputt = { arrayBuffer: () => Promise.reject(Object.assign(new Error("The object can not be found here."), { name: "NotFoundError" })) } as unknown as Blob;
  await assert.rejects(blobBytes({ id: "f3", blob: kaputt }), (e) => e instanceof BildFehltFehler && /NotFoundError/.test(e.message));
});
