import { test } from "node:test";
import assert from "node:assert/strict";
import { bestaetige, type BestaetigungsDb, type BestaetigungsZeile } from "./bestaetigen.ts";
import { REGELN_VERSION } from "./regeln.ts";

function stubDb(antworten: ({ code?: string; message?: string } | null)[] = []) {
  const zeilen: BestaetigungsZeile[] = [];
  const db: BestaetigungsDb = {
    insert: async (zeile) => {
      zeilen.push(zeile);
      return { error: antworten.shift() ?? null };
    },
  };
  return { db, zeilen };
}

test("Version setzt der Server, employee_id kommt aus dem Kontext", async () => {
  const { db, zeilen } = stubDb();
  const r = await bestaetige(db, "eigene-id", "regeln");
  assert.deepEqual(r, { ok: true, neu: true });
  assert.deepEqual(zeilen, [{ employee_id: "eigene-id", teil: "regeln", version: REGELN_VERSION }]);
});

test("fremde employee_id wird abgelehnt, ohne zu schreiben", async () => {
  const { db, zeilen } = stubDb();
  const r = await bestaetige(db, "eigene-id", "abschluss", "fremde-id");
  assert.equal(r.ok, false);
  assert.equal(zeilen.length, 0);
});

test("ohne Mitarbeiter-Datensatz wird nichts geschrieben", async () => {
  const { db, zeilen } = stubDb();
  assert.equal((await bestaetige(db, null, "regeln")).ok, false);
  assert.equal(zeilen.length, 0);
});

test("doppelte Bestätigung (unique_violation) ist kein Fehler", async () => {
  const { db } = stubDb([{ code: "23505", message: "duplicate key" }]);
  assert.deepEqual(await bestaetige(db, "eigene-id", "neuerung"), { ok: true, neu: false });
});

test("andere DB-Fehler werden gemeldet", async () => {
  const { db } = stubDb([{ code: "42501", message: "new row violates row-level security policy" }]);
  const r = await bestaetige(db, "eigene-id", "regeln");
  assert.equal(r.ok, false);
});

test("unbekannter Teil wird abgelehnt", async () => {
  const { db, zeilen } = stubDb();
  // @ts-expect-error absichtlich ungültig
  assert.equal((await bestaetige(db, "eigene-id", "alles")).ok, false);
  assert.equal(zeilen.length, 0);
});
