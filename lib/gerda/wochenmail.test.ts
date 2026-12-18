import test from "node:test";
import assert from "node:assert/strict";
import { baueUebersicht, baueWochenMail, type GerdaAufgabe } from "./wochenmail.ts";

const a = (o: Partial<GerdaAufgabe> & { id: string }): GerdaAufgabe => ({
  person: "Tobi", kommissions_nummer: "260050", kunde: "Costantini", priorisierung: 2, bezeichnung: o.id, deadline: "", erledigt: false, parent_id: null, ...o,
});
const heute = "2026-12-20";

const aufgaben: GerdaAufgabe[] = [
  a({ id: "H", bezeichnung: "Mängel Abnahme 04.12.2026", deadline: "2026-12-30" }),
  a({ id: "T1", parent_id: "H", bezeichnung: "Küche – Kante", deadline: "2026-12-15", sort_order: 1 }),
  a({ id: "T2", parent_id: "H", bezeichnung: "Bad – Fuge", deadline: "2027-01-10", sort_order: 2 }),
  a({ id: "T3", parent_id: "H", bezeichnung: "erledigt", erledigt: true }),
  a({ id: "X", kunde: "Wagener", kommissions_nummer: "", bezeichnung: "Angebot <schicken>", priorisierung: 1 }),
  a({ id: "Y", kunde: "", kommissions_nummer: "", bezeichnung: "Werkstatt aufräumen", deadline: "2026-12-01", parent_id: "" }),
  a({ id: "E", bezeichnung: "fertig", erledigt: true }),
  // offene Teilaufgabe einer erledigten Hauptaufgabe
  a({ id: "HE", kunde: "Cassel", bezeichnung: "Montage", erledigt: true }),
  a({ id: "TE", kunde: "Cassel", parent_id: "HE", bezeichnung: "Sockel" }),
  // Teilaufgabe, deren Hauptaufgabe gelöscht wurde
  a({ id: "TW", kunde: "Cassel", parent_id: "weg", bezeichnung: "Waise" }),
];

test("Anzahl, Überfällig-Block, Gruppen, Teilaufgaben unter Hauptaufgabe", () => {
  const u = baueUebersicht(aufgaben, heute);
  assert.equal(u.anzahl, 7); // H, T1, T2, X, Y, TE, TW
  assert.equal(u.ueberfaellig, 2); // T1, Y
  assert.deepEqual(u.ueberfaelligBlock.map((e) => [e.titel, e.teile.map((t) => t.titel)]), [
    ["Ohne Kunde – Werkstatt aufräumen", []],
    ["Costantini · Kommission 260050 – Mängel Abnahme 04.12.2026", ["Küche – Kante"]],
  ]);
  assert.deepEqual(u.gruppen.map((g) => g.titel), ["Cassel · Kommission 260050", "Costantini · Kommission 260050", "Wagener"]);
  const cost = u.gruppen[1].eintraege[0];
  assert.deepEqual([cost.titel, cost.teile.map((t) => t.titel)], ["Mängel Abnahme 04.12.2026", ["Bad – Fuge"]]);
  const cassel = u.gruppen[0].eintraege.map((e) => [e.titel, e.frist, e.teile.map((t) => t.titel)]);
  assert.deepEqual(cassel, [["Montage", null, ["Sockel"]], ["Waise", null, []]]);
});

test("Mail: Betreff, Anrede, Text, Escaping, Priorität, Link", () => {
  const m = baueWochenMail(baueUebersicht(aufgaben, heute), { vorname: "Tobias", basisUrl: "https://intern.grabner.design/", kw: 51 });
  assert.equal(m.subject, "Deine offenen Aufgaben – KW 51");
  const zeilen = m.text.split("\n");
  assert.equal(zeilen[0], "Hallo Tobias,");
  assert.equal(zeilen[2], "hier sind deine offenen Aufgaben in der Gerda (7, davon 2 überfällig).");
  assert.equal(zeilen[4], "Überfällig");
  assert.ok(m.text.includes("• Costantini · Kommission 260050 – Mängel Abnahme 04.12.2026 (bis 30.12.2026)\n    – Küche – Kante (bis 15.12.2026)"));
  assert.ok(m.text.includes("• Angebot <schicken> · Priorität 1"));
  assert.ok(m.text.includes("Gerda öffnen: https://intern.grabner.design/gerda"));
  assert.ok(m.html.includes("Angebot &lt;schicken&gt;"));
  assert.ok(!m.html.includes("<schicken>"));
  assert.ok(m.html.includes('href="https://intern.grabner.design/gerda"'));
  assert.ok(m.html.includes("Priorität 1"));
  assert.ok(m.html.indexOf("Überfällig") < m.html.indexOf("Wagener"));
});

test("ohne Überfälliges kein Block; ohne Vorname „Hallo,“; leer = 0", () => {
  const m = baueWochenMail(baueUebersicht([a({ id: "X", deadline: "2027-02-01" })], heute), { vorname: "", basisUrl: "https://x", kw: 1 });
  assert.ok(m.text.startsWith("Hallo,\n"));
  assert.ok(!m.text.includes("Überfällig"));
  assert.match(m.text, /\(1\)\./);
  assert.equal(baueUebersicht([a({ id: "E", erledigt: true })], heute).anzahl, 0);
});

test("überfällige Hauptaufgabe mit nicht überfälligen Teilen: oben im Block, Teile in der Gruppe", () => {
  const u = baueUebersicht([a({ id: "H", deadline: "2026-12-01" }), a({ id: "T", parent_id: "H", deadline: "2027-01-01" })], heute);
  assert.equal(u.ueberfaelligBlock.length, 1);
  assert.equal(u.gruppen[0].eintraege[0].ueberfaellig, true);
  assert.deepEqual(u.gruppen[0].eintraege[0].teile.map((t) => t.id), ["T"]);
  const m = baueWochenMail(u, { vorname: "A", basisUrl: "https://x", kw: 1 });
  assert.ok(m.text.includes("• H (bis 01.12.2026) – überfällig"));
});
