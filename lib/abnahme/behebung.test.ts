import test from "node:test";
import assert from "node:assert/strict";
import { anzahlOffen, baueBehebungsPunkte, gruppiereBehebung, mangelIdFuer, punktKey, punktZuRow, rowZuPunkt, zerlegePunktKey } from "./behebung.ts";
import { erzeugeZweiteAbnahme } from "./folge.ts";
import { setzeMangel } from "./logic.ts";
import type { Position, ProtokollDoc } from "./types.ts";

const pos = (id: string, status: Position["status"], punkte: Position["pruefpunkte"] = [], raumId = "r1"): Position => ({
  id, raumId, sort: Number(id.slice(1)), nr: id.toUpperCase(), menge: "1", einheit: "Stk", artikel: "x", titel: `Pos ${id}`, langtext: "",
  relevant: true, vorlageId: null, status, bemerkung: "", pruefpunkte: punkte,
});
const pp = (id: string, status: Position["pruefpunkte"][number]["status"]) => ({ id, sort: 0, textDe: `Punkt ${id}`, textEn: id, status, bemerkung: "" });
const basis = (): ProtokollDoc => ({
  id: "d", commissionId: null, kommissionNr: "123456", kunde: "K", projekt: "", titel: "Haus A", ort: "O", sprache: "de", status: "abgeschlossen",
  quelle: "profacto", version: 1, parentId: null, mitarbeiterId: null, mitarbeiterName: "", teilnehmer: [{ name: "x" }], kundeEmail: "", kopieEmail: "",
  bemerkung: "b", beginnAt: null, abgeschlossenAt: "2026-12-01", originalPath: "o.pdf", pdfPath: "p.pdf", rev: 3, publicToken: "T",
  raeume: [
    { id: "r1", sort: 0, name: "Küche", etage: "EG", materialText: "Eiche", bemerkung: "" },
    { id: "r2", sort: 1, name: "Bad", etage: "", materialText: "", bemerkung: "" },
  ],
  positionen: [pos("p1", "io"), pos("p2", "mangel"), pos("p3", "nicht_pruefbar", [], "r2"), pos("p4", "fehlt", [pp("k1", "io"), pp("k2", "fehlt")], "r2")],
  maengel: [], fotos: [], unterschriften: [],
});
const mitMaengeln = (): ProtokollDoc => {
  let d = basis();
  d = setzeMangel(d, { positionId: "p2", pruefpunktId: null }, { text: "Kratzer", frist: "2026-12-24" });
  d = { ...d, maengel: d.maengel.map((m) => ({ ...m, verantwortlich: "extern" as const, verantwortlichFirma: "Glaser Müller" })) };
  d = setzeMangel(d, { positionId: "p4", pruefpunktId: "k2" }, { text: "", frist: "" }, "fehlt");
  return d;
};

test("Behebungsliste: Mangel, fehlt, nicht prüfbar – i. O. nicht", () => {
  const l = baueBehebungsPunkte(mitMaengeln());
  assert.deepEqual(l.map((p) => [p.punktKey, p.art]), [[punktKey("p2", null), "mangel"], [punktKey("p3", null), "nicht_pruefbar"], [punktKey("p4", "k2"), "fehlt"]]);
  assert.equal(l[0].raum, "EG · Küche");
  assert.equal(l[0].bemerkung, "Kratzer");
  assert.equal(l[0].verantwortlich, "extern");
  assert.equal(l[0].firma, "Glaser Müller");
  assert.equal(l[2].bemerkung, "", "Standardtext „Fehlt“ ist keine Bemerkung");
  assert.equal(l[2].titel, "P4 Pos p4 – Punkt k2");
});

test("Gruppierung: intern / extern / nicht zugeordnet; Zähler offen", () => {
  const g = gruppiereBehebung(baueBehebungsPunkte(mitMaengeln()));
  assert.equal(g.extern.length, 1);
  assert.equal(g.intern.length, 1, "Mangel/fehlt ohne Zuordnung sind automatisch intern");
  assert.equal(g.offen.length, 1, "nicht prüfbar bleibt unzugeordnet");
  assert.equal(anzahlOffen([{ ...g.extern[0], behobenAt: "x" }, ...g.intern, ...g.offen]), 2);
});

test("Datenbankzeile ⇄ Punkt", () => {
  const p = baueBehebungsPunkte(mitMaengeln())[2];
  const r = punktZuRow("d", p);
  assert.equal(r.punkt_key, `p4|k2`);
  const zurueck = rowZuPunkt({ ...r, frist: null, behoben_at: "2026-12-02T10:00:00Z" });
  assert.equal(zurueck.pruefpunktId, "k2");
  assert.equal(zurueck.behobenAt, "2026-12-02T10:00:00Z");
});

test("2. Abnahme: nur gewählte Punkte, neue IDs, alles offen, verknüpft, Original unverändert", () => {
  const alt = mitMaengeln();
  const neu = erzeugeZweiteAbnahme(alt, [{ positionId: "p2", pruefpunktId: null }, { positionId: "p4", pruefpunktId: "k2" }], "neu1");
  assert.equal(neu.folgeVon, "d");
  assert.equal(neu.parentId, null);
  assert.equal(neu.version, 1);
  assert.equal(neu.status, "bereit");
  assert.equal(neu.titel, "2. Abnahme – Haus A");
  assert.deepEqual(neu.raeume.map((r) => r.name), ["Küche", "Bad"]);
  assert.equal(neu.positionen.length, 2);
  assert.deepEqual(neu.positionen[1].pruefpunkte.map((k) => k.textDe), ["Punkt k2"]);
  assert.ok(neu.positionen.every((p) => p.status === "offen" && p.pruefpunkte.every((k) => k.status === "offen")));
  assert.ok(!neu.positionen.some((p) => alt.positionen.some((a) => a.id === p.id)));
  assert.equal(neu.positionen[0].raumId, neu.raeume[0].id);
  assert.deepEqual([neu.maengel.length, neu.fotos.length, neu.unterschriften.length, neu.pdfPath, neu.publicToken, neu.originalPath], [0, 0, 0, null, null, null]);
  assert.equal(alt.positionen[1].status, "mangel", "ursprüngliches Protokoll bleibt unverändert");
  assert.throws(() => erzeugeZweiteAbnahme(alt, [], "x"));
});

test("Behebungsliste: Mangel ohne Zuordnung ist automatisch intern, extern bleibt extern", () => {
  const d = mitMaengeln();
  const l = baueBehebungsPunkte({ ...d, maengel: d.maengel.map((m) => ({ ...m, verantwortlich: null, verantwortlichFirma: "" })) });
  assert.ok(l.length > 0);
  for (const p of l) assert.equal(p.verantwortlich, p.art === "nicht_pruefbar" ? null : "intern");
});

test("1.12.0: mehrere Mängel je Prüfpunkt – je Mangel eine Zeile, erster behält den Altschlüssel", () => {
  let d: ProtokollDoc = { ...basis(), status: "in_arbeit", positionen: [pos("p1", "offen", [pp("k1", "offen"), pp("k2", "offen")])] };
  d = setzeMangel(d, { positionId: "p1", pruefpunktId: "k1" }, { text: "Kratzer", frist: "" });
  d = setzeMangel(d, { positionId: "p1", pruefpunktId: "k1" }, { id: "m-zwei", text: "Delle", frist: "2027-01-10" });
  const l = baueBehebungsPunkte(d);
  assert.equal(l.length, 2);
  assert.equal(l[0].punktKey, "p1|k1", "erster Mangel: bisheriger Schlüssel");
  assert.equal(l[1].punktKey, "p1|k1|m-zwei");
  assert.equal(new Set(l.map((p) => p.punktKey)).size, 2, "eindeutig je Mangel");
  assert.equal(l[1].bemerkung, "Delle");
  assert.equal(l[1].frist, "2027-01-10");
  assert.match(l[0].titel, /\(1\/2\)$/);
  // Rückweg aus der Datenbank: Altschlüssel → erster Mangel, neuer Schlüssel → genau dieser Mangel.
  const alt = rowZuPunkt({ punkt_key: "p1|k1", art: "mangel", titel: "x", behoben_at: "2026-12-02", verantwortlich: "extern", firma: "Maler" });
  assert.equal(alt.mangelId, null);
  assert.equal(mangelIdFuer(d, alt), d.maengel.find((m) => m.text === "Kratzer")!.id);
  assert.equal(alt.behobenAt, "2026-12-02", "Stand bleibt erhalten");
  assert.equal(alt.firma, "Maler");
  const neu = rowZuPunkt({ punkt_key: "p1|k1|m-zwei", art: "mangel", titel: "x" });
  assert.deepEqual([neu.positionId, neu.pruefpunktId, neu.mangelId], ["p1", "k1", "m-zwei"]);
  assert.equal(mangelIdFuer(d, neu), "m-zwei");
  assert.deepEqual(zerlegePunktKey("p3|"), { positionId: "p3", pruefpunktId: null, mangelId: null });
});

test("Nachher-Fotos 1.12: Pfade, Pfadprüfung, verworfene ausgeblendet, Pflichtangaben", async () => {
  const { behebungFotoPfade, istBehebungFotoPfad, nachherFotosVon, behebenFehlt, rowZuBehebungFoto } = await import("./behebung.ts");
  const p = behebungFotoPfade("prot1", "f1");
  assert.equal(p.path, "protokoll/prot1/behebung/f1.jpg");
  assert.equal(p.pathThumb, "protokoll/prot1/behebung/f1.thumb.jpg");
  assert.ok(istBehebungFotoPfad("prot1", "f1", p.pathOriginal));
  assert.ok(!istBehebungFotoPfad("prot1", "f1", "protokoll/andere/behebung/f1.jpg"));
  const fotos = [
    rowZuBehebungFoto({ id: "a", behebung_id: "b1", path: "x", aufgenommen_at: "2026-12-03T10:00:00Z" }),
    rowZuBehebungFoto({ id: "b", behebung_id: "b1", path: "y", aufgenommen_at: "2026-12-03T09:00:00Z" }),
    rowZuBehebungFoto({ id: "c", behebung_id: "b1", path: "z", aufgenommen_at: "2026-12-03T08:00:00Z", verworfen_at: "2026-12-03T11:00:00Z" }),
  ];
  assert.deepEqual(nachherFotosVon(fotos, "b1").map((f) => f.id), ["b", "a"]);
  assert.deepEqual(nachherFotosVon(fotos, undefined), []);
  assert.match(behebenFehlt({ behobenVon: "", fotos: [] }) ?? "", /Nachher-Foto.*Behoben von/);
  assert.match(behebenFehlt({ behobenVon: "e1", fotos: [] }) ?? "", /Nachher-Foto/);
  assert.match(behebenFehlt({ behobenVon: null, fotos: [1] }) ?? "", /Behoben von/);
  assert.equal(behebenFehlt({ behobenVon: "e1", fotos: [1] }), null);
});
