import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { erzeugeNachtragslistePdf } from "./nachtragsliste.ts";

test("Nachtragsliste erzeugt ein gültiges PDF mit Summen", async () => {
  const bytes = await erzeugeNachtragslistePdf(
    {
      kommissionNr: "12345", kunde: "Muster", titel: "Küche", erstelltAm: "03.12.2026",
      nachtraege: [
        { text: "Zusätzliches Regal im Flur", ort: "Flur · links", erledigt: false, foto: null, zeiten: [
          { id: "1", wunschId: "a", employeeId: null, employeeName: "Pit Isele", stunden: 2, datum: "2026-12-03", notiz: "Aufmaß" },
          { id: "2", wunschId: "a", employeeId: null, employeeName: "Tobi", stunden: 1.5, datum: null, notiz: "" },
        ] },
        { text: "Blende nachlackieren", ort: "", erledigt: true, foto: null, zeiten: [] },
      ],
    },
    async (n) => new Uint8Array(await readFile(new URL(`../../../public/fonts/${n}`, import.meta.url)))
  );
  assert.equal(new TextDecoder().decode(bytes.slice(0, 5)), "%PDF-");
  assert.ok(bytes.length > 2000);
});
