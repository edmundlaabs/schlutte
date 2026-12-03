import { test } from "node:test";
import assert from "node:assert/strict";
import { abnahmeArtVon, empfaengerListe, hatOffenePunkte, INFO_ADRESSE, mitKundeAlsTeilnehmer, protokollTitel, pruefeTeilnehmerEmail } from "./abschluss-daten.ts";
import { leeresProtokoll, neuePosition, neuerRaum } from "./edit.ts";
import { setzeMangel, setzeStatus } from "./logic.ts";
import type { ProtokollDoc } from "./types.ts";

function basis(): ProtokollDoc {
  let d: ProtokollDoc = { ...leeresProtokoll({ id: "p1", mitarbeiterId: "e1", mitarbeiterName: "Max Muster" }), kunde: "Erika Demo", status: "in_arbeit" };
  const r = neuerRaum(d, "Küche");
  d = r.doc;
  const p = neuePosition(d, r.raum.id, { titel: "Schrank" });
  return setzeStatus(p.doc, { positionId: p.position.id, pruefpunktId: null }, "io").doc;
}
const MA = [{ id: "e1", name: "Max Muster", email: "max@grabner.design" }, { id: "e2", name: "Janne", email: null }, { id: "e3", name: "Tobi Test", email: "MAX@grabner.design" }];

test("Kunde wird als Teilnehmer vorbefüllt, nicht doppelt", () => {
  const d = mitKundeAlsTeilnehmer(basis());
  assert.deepEqual(d.teilnehmer, [{ name: "Erika Demo", rolle: "Kunde" }]);
  assert.equal(mitKundeAlsTeilnehmer(d), d);
  assert.equal(mitKundeAlsTeilnehmer({ ...basis(), kunde: "" }).teilnehmer.length, 0);
});

test("Teilnehmer-E-Mail: leer erlaubt, ungültig gemeldet", () => {
  assert.equal(pruefeTeilnehmerEmail(""), null);
  assert.equal(pruefeTeilnehmerEmail("a@b.de"), null);
  assert.match(pruefeTeilnehmerEmail("a@b") ?? "", /keine gültige/);
});

test("Empfänger: Teilnehmer + Mitarbeiter + Kopie, Dubletten raus, Hinweis ohne E-Mail, Altfeld gelesen", () => {
  const d: ProtokollDoc = {
    ...basis(),
    teilnehmer: [{ name: "Erika Demo", rolle: "Kunde", email: "erika@example.com" }, { name: "Paul Architekt", rolle: "Architekt" }],
    weitereMitarbeiter: [{ employeeId: "e2", name: "Janne" }, { employeeId: "e3", name: "Tobi Test" }],
    kundeEmail: "ERIKA@example.com, alt@example.com",
    kopieInfo: true,
  };
  const { zeilen, adressen } = empfaengerListe(d, MA);
  assert.deepEqual(adressen, ["erika@example.com", "max@grabner.design", "alt@example.com", INFO_ADRESSE]);
  assert.equal(zeilen.find((z) => z.name === "Janne")?.hinweis, "keine E-Mail hinterlegt");
  assert.equal(zeilen.find((z) => z.name === "Paul Architekt")?.hinweis, "ohne E-Mail");
  assert.ok(!zeilen.some((z) => z.name === "Tobi Test"), "Dublette (gleiche Adresse wie Max) entfällt");
  assert.deepEqual(empfaengerListe({ ...d, kopieInfo: false }, MA).adressen.includes(INFO_ADRESSE), false);
});

test("Empfänger Altdaten: nur kundeEmail, Mitarbeiterliste ohne E-Mail-Feld", () => {
  const d = { ...basis(), kundeEmail: "kunde@example.com" };
  const { adressen, zeilen } = empfaengerListe(d, [{ id: "e1", name: "Max Muster" }]);
  assert.deepEqual(adressen, ["kunde@example.com"]);
  assert.equal(zeilen.find((z) => z.herkunft === "Mitarbeiter")?.hinweis, "keine E-Mail hinterlegt");
});

test("Teilabnahme: vorausgewählt bei offenen Punkten, sonst nur Abnahme; Altdaten = Abnahme", () => {
  const ohne = basis();
  assert.equal(hatOffenePunkte(ohne), false);
  assert.equal(abnahmeArtVon(ohne), "abnahme");
  assert.equal(abnahmeArtVon({ ...ohne, abnahmeArt: "teilabnahme" }), "abnahme", "ohne offene Punkte keine Teilabnahme");
  const p = ohne.positionen[0];
  const mit = setzeMangel(ohne, { positionId: p.id, pruefpunktId: null }, { text: "Kratzer", frist: "" });
  assert.equal(hatOffenePunkte(mit), true);
  assert.equal(abnahmeArtVon(mit), "teilabnahme");
  assert.equal(abnahmeArtVon({ ...mit, abnahmeArt: "abnahme" }), "abnahme");
  assert.equal(abnahmeArtVon({ ...mit, status: "abgeschlossen" }), "abnahme", "abgeschlossene Altdaten");
  assert.equal(abnahmeArtVon({ ...mit, status: "abgeschlossen", abnahmeArt: "teilabnahme" }), "teilabnahme");
  assert.equal(protokollTitel("teilabnahme", "de"), "Teilabnahme");
  assert.equal(protokollTitel("teilabnahme", "en"), "Partial acceptance");
  assert.equal(protokollTitel(undefined, "de"), "Abnahmeprotokoll");
});

test("Mapping 1.12: neue Abschlussfelder hin und zurück; Altdokument sendet die Spalten nicht", async () => {
  const { docToRows, rowsToDoc } = await import("./mapping.ts");
  const d: ProtokollDoc = {
    ...basis(),
    teilnehmer: [{ name: "Erika Demo", rolle: "Kunde", email: "erika@example.com" }, { name: "Paul", rolle: "Monteur", employeeId: "e2" }],
    weitereMitarbeiter: [{ employeeId: "e3", name: "Tobi Test" }], grabnerordner: true, abnahmeArt: "teilabnahme", kopieInfo: true,
  };
  const rows = docToRows(d);
  const p = rows.protokoll as Record<string, unknown>;
  assert.equal(p.grabnerordner, true);
  assert.equal(p.abnahme_art, "teilabnahme");
  assert.equal(p.kopie_info, true);
  assert.deepEqual(p.weitere_mitarbeiter, [{ employee_id: "e3", name: "Tobi Test" }]);
  assert.deepEqual((p.teilnehmer as unknown[])[1], { name: "Paul", rolle: "Monteur", employee_id: "e2" }, "ohne E-Mail kein email-Schlüssel");
  const z = rowsToDoc(rows);
  assert.deepEqual(JSON.parse(JSON.stringify(z.teilnehmer)), d.teilnehmer);
  assert.deepEqual(z.weitereMitarbeiter, d.weitereMitarbeiter);
  assert.equal(z.grabnerordner, true);
  assert.equal(z.abnahmeArt, "teilabnahme");
  assert.equal(z.kopieInfo, true);
  // Gerät mit altem Stand: Felder fehlen → Spalten nicht im Upsert (bleiben auf dem Server unverändert)
  const alt = docToRows(basis()).protokoll as Record<string, unknown>;
  for (const k of ["grabnerordner", "abnahme_art", "kopie_info", "weitere_mitarbeiter"]) assert.ok(!(k in alt), k);
  // Altzeile ohne Spalten (vor der Migration)
  const leer = rowsToDoc({ ...docToRows(basis()), protokoll: { ...alt } });
  assert.equal(leer.abnahmeArt, undefined);
  assert.equal(leer.grabnerordner, false);
  assert.deepEqual(leer.weitereMitarbeiter, []);
});
