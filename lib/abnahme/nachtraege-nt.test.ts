import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import {
  entferneWunschFoto, fuegeWunschFotosHinzu, fuegeWunschHinzu, kundenwuenscheVon, loescheWunsch, naechsteNtNr, ntEintraege, ntLabel,
  wendeNtNummernAn, wunschFotoPfade, wunschFotosVon,
} from "./kundenwunsch.ts";
import { nachtraegeFuerKunde } from "./nachtraege-kunde.ts";
import { baueModell, sammlePfade } from "./public-view.ts";
import { berechneAenderungen, fuehreZusammen } from "./abgleich.ts";
import { docToRows, rowsToDoc } from "./mapping.ts";
import { leeresProtokoll, neuerRaum } from "./edit.ts";
import { leitePfadeAb, pfadWarnungen } from "./pfade.ts";
import type { KundenwunschFoto, ProtokollDoc } from "./types.ts";

const foto = (id: string, mit = true): KundenwunschFoto => ({
  id, path: mit ? `protokoll/p/fotos/${id}.jpg` : null, pathThumb: mit ? `protokoll/p/fotos/${id}.thumb.jpg` : null,
  pathOriginal: mit ? `protokoll/p/fotos/${id}.orig.jpg` : null, breite: 1600, hoehe: 1200, aufgenommenAt: "2026-12-03T10:00:00Z",
});

function basis(): ProtokollDoc {
  let d = leeresProtokoll({ id: "p", mitarbeiterId: "m1", mitarbeiterName: "Anna" });
  d = { ...d, kunde: "Meier", kommissionNr: "250148", status: "in_arbeit", rev: 3, kundenwuensche: [] };
  return neuerRaum(d, "Küche").doc;
}
const klon = <T,>(x: T): T => JSON.parse(JSON.stringify(x));

// ─── A1 · Nummer ─────────────────────────────────────────────────────────────

test("NT: vorläufige Nummer offline = höchste bekannte + 1 (Server-Stand und eigene Einträge)", () => {
  let d: ProtokollDoc = { ...basis(), ntHoechste: 4 };
  d = fuegeWunschHinzu(d, { text: "A", raumId: null, position: "" }, "w1");
  d = fuegeWunschHinzu(d, { text: "B", raumId: null, position: "" }, "w2");
  assert.deepEqual(kundenwuenscheVon(d).map((w) => [ntLabel(w), w.nrVorlaeufig, w.ursprungId]), [["NT5", true, "w1"], ["NT6", true, "w2"]]);
  assert.equal(naechsteNtNr(basis()), 1);
});

test("NT: Löschen und Sortieren nummerieren nie neu", () => {
  let d = basis();
  for (const t of ["A", "B", "C"]) d = fuegeWunschHinzu(d, { text: t, raumId: null, position: "" }, t);
  d = loescheWunsch(d, "B").doc;
  assert.deepEqual(kundenwuenscheVon(d).map((w) => [w.text, w.sort, w.nr]), [["A", 0, 1], ["C", 1, 3]]);
  // Nach Bestätigung durch den Server ist 2 belegt (ntHoechste): der nächste Eintrag wird NT4, nicht NT2.
  d = wendeNtNummernAn(d, { A: 1, C: 3 }, 3);
  d = fuegeWunschHinzu(d, { text: "D", raumId: null, position: "" }, "D");
  assert.equal(kundenwuenscheVon(d).at(-1)!.nr, 4);
});

test("NT offline, zwei Geräte: Server vergibt endgültig, Gerät übernimmt; nur Einträge aus dem Sync werden bestätigt", () => {
  // Beide Geräte haben ntHoechste = 2 geladen und legen offline je einen Nachtrag an → beide vorläufig NT3.
  const a = fuegeWunschHinzu({ ...basis(), ntHoechste: 2 }, { text: "Gerät A", raumId: null, position: "" }, "wa");
  const b = fuegeWunschHinzu({ ...basis(), ntHoechste: 2 }, { text: "Gerät B", raumId: null, position: "" }, "wb");
  assert.equal(a.kundenwuensche![0].nr, 3);
  assert.equal(b.kundenwuensche![0].nr, 3);
  // Was der Sync an den Server schickt (Ursprung + Wunschnummer):
  assert.deepEqual(ntEintraege(a), [{ wunschId: "wa", ursprung: "wa", nr: 3 }]);
  // Server (Funktion abnahme_nt_vergeben): A kommt zuerst → 3 frei → 3; B danach → 3 belegt → 4. Antwort an B:
  const b2 = wendeNtNummernAn(b, { wb: 4 }, 4);
  assert.deepEqual([b2.kundenwuensche![0].nr, b2.kundenwuensche![0].nrVorlaeufig, b2.ntHoechste], [4, false, 4]);
  // Während des Syncs auf B neu angelegt: bleibt vorläufig und baut auf der neuen Höchstnummer auf.
  const b3 = fuegeWunschHinzu(b2, { text: "später", raumId: null, position: "" }, "wc");
  const b4 = wendeNtNummernAn(b3, { wb: 4 }, 4);
  assert.deepEqual(kundenwuenscheVon(b4).map((w) => [w.id, w.nr, w.nrVorlaeufig]), [["wb", 4, false], ["wc", 5, true]]);
});

test("NT: Migration ist idempotent, Altdaten nur nicht abgeschlossener Protokolle, Register ohne direkten Schreibzugriff", () => {
  const sql = readFileSync(new URL("../../supabase/migrations/20261205_abnahme_nachtraege_nt.sql", import.meta.url), "utf8");
  assert.match(sql, /add column if not exists nt_nr/);
  assert.match(sql, /create table if not exists public\.abnahme_nt_nummern/);
  assert.match(sql, /create table if not exists public\.abnahme_kundenwunsch_fotos/);
  assert.match(sql, /abnahme_kundenwunsch_fotos_guard[\s\S]*abnahme_guard_kinder/);
  assert.match(sql, /where p\.status <> 'abgeschlossen' and k\.nt_nr is null\s+order by k\.created_at/);
  assert.match(sql, /pg_advisory_xact_lock/);
  assert.match(sql, /revoke insert, update, delete on public\.abnahme_nt_nummern from authenticated, anon/);
  assert.match(sql, /revoke all on function public\.abnahme_nt_eins/);
});

// ─── A2 · Fotos ──────────────────────────────────────────────────────────────

test("Fotos: mehrere je Nachtrag, altes Einzelfoto bleibt zuerst; Entfernen liefert ID zum Aufräumen", () => {
  let d = fuegeWunschHinzu(basis(), { text: "A", raumId: null, position: "", foto: foto("alt") }, "w1");
  d = fuegeWunschFotosHinzu(d, "w1", [foto("n1"), foto("n2")]);
  assert.deepEqual(wunschFotosVon(d.kundenwuensche![0]).map((f) => f.id), ["alt", "n1", "n2"]);
  const r = entferneWunschFoto(d, "w1", "n1");
  assert.equal(r.entferntesFoto, "n1");
  assert.deepEqual(wunschFotosVon(r.doc.kundenwuensche![0]).map((f) => f.id), ["alt", "n2"]);
  assert.deepEqual(loescheWunsch(d, "w1").entfernteFotos, ["alt", "n1", "n2"]);
  assert.ok(wunschFotoPfade(d).includes("protokoll/p/fotos/n2.thumb.jpg"));
});

test("Fotos: Pfade werden abgeleitet und gewarnt wie bei Begehungsfotos", () => {
  const d = fuegeWunschFotosHinzu(fuegeWunschHinzu(basis(), { text: "A", raumId: null, position: "" }, "w1"), "w1", [foto("x", false)]);
  assert.equal(pfadWarnungen(d).fotos, 1);
  const gesetzt = new Map<string, string>();
  leitePfadeAb(d, "p", [{ id: "x", art: "foto", hochgeladen: true }, { id: "x:thumb", art: "thumb", hochgeladen: true }], gesetzt);
  assert.equal(gesetzt.get("x"), "protokoll/p/fotos/x.jpg");
  assert.equal(gesetzt.get("x:thumb"), "protokoll/p/fotos/x.thumb.jpg");
});

test("Mapping: Nummer, Ursprung und weitere Fotos hin und zurück; ältere Geräte senden nichts davon", () => {
  let d = fuegeWunschHinzu(basis(), { text: "A", raumId: null, position: "Wand" }, "w1");
  d = fuegeWunschFotosHinzu(d, "w1", [foto("n1"), foto("n2")]);
  const rows = docToRows(d);
  assert.equal(rows.kundenwuensche![0].nt_nr, 1);
  assert.equal(rows.kundenwuensche![0].ursprung_id, "w1");
  assert.deepEqual(rows.kundenwunschFotos!.map((r) => [r.id, r.wunsch_id, r.sort, r.path_original]), [["n1", "w1", 0, "protokoll/p/fotos/n1.orig.jpg"], ["n2", "w1", 1, "protokoll/p/fotos/n2.orig.jpg"]]);
  const zurueck = rowsToDoc(rows);
  const w = zurueck.kundenwuensche![0];
  assert.deepEqual([w.nr, w.nrVorlaeufig, w.ursprungId, w.fotos!.map((f) => f.id)], [1, false, "w1", ["n1", "n2"]]);
  // Alter Gerätestand (vor 1.13.0): keine Felder → keine Spalten, keine Fotozeilen.
  const alt = docToRows({ ...d, kundenwuensche: [{ id: "w1", sort: 0, text: "A", raumId: null, position: "", foto: null }] });
  assert.ok(!("nt_nr" in alt.kundenwuensche![0]) && !("ursprung_id" in alt.kundenwuensche![0]));
  assert.deepEqual(alt.kundenwunschFotos, []);
  // Vor der Migration (keine Spalten, keine Fototabelle): Felder bleiben undefiniert.
  const vorher = rowsToDoc({ ...rows, kundenwuensche: [{ id: "w1", protokoll_id: "p", sort: 0, text: "A" }], kundenwunschFotos: undefined });
  assert.equal(vorher.kundenwuensche![0].nr, undefined);
  assert.equal(vorher.kundenwuensche![0].fotos, undefined);
});

test("Abgleich: offline angelegter Nachtrag bleibt erhalten, endgültige Nummer kommt vom Server", () => {
  const b = fuegeWunschHinzu(basis(), { text: "gemeinsam", raumId: null, position: "" }, "w0");
  const bSync = wendeNtNummernAn(b, { w0: 1 }, 1);
  const lokal = fuegeWunschHinzu(klon(bSync), { text: "offline", raumId: null, position: "" }, "w1");
  const server = { ...klon(bSync), kunde: "Meier & Co", rev: 4 };
  const a = berechneAenderungen(bSync, lokal, server);
  assert.ok(a.some((x) => x.key === "wunsch:w1" && x.von === "lokal" && x.gruppe === "Nachtrag"));
  const m = fuehreZusammen(bSync, lokal, server, {});
  assert.deepEqual(kundenwuenscheVon(m).map((w) => [w.id, w.nr, w.nrVorlaeufig]), [["w0", 1, false], ["w1", 2, true]]);
  assert.equal(m.kunde, "Meier & Co");
});

// ─── A3 · Whitelist für PDF und /p/ ──────────────────────────────────────────

test("Whitelist: Kunden-Nachträge enthalten nur Nummer, Beschreibung, Bezug, Fotos – nie interne Felder", () => {
  let d = basis();
  d = fuegeWunschHinzu(d, { text: "Schubladeneinsätze", raumId: d.raeume[0].id, position: "Unterschrank" }, "w1");
  d = wendeNtNummernAn(fuegeWunschFotosHinzu(d, "w1", [foto("n1")]), { w1: 7 });
  // Interne Angaben, die je irgendwo am Objekt hängen könnten (Nachtragsliste, Frist, Stunden …):
  const intern = { stunden: 12.5, employeeName: "GEHEIM-MITARBEITER", frist: "2026-12-24", erledigt: true, notiz: "GEHEIM-NOTIZ", zeiten: [{ stunden: 3 }] };
  d = { ...d, kundenwuensche: d.kundenwuensche!.map((w) => ({ ...w, ...intern })) };
  const liste = nachtraegeFuerKunde(d);
  assert.deepEqual(Object.keys(liste[0]).sort(), ["bezug", "fotos", "nr", "text"]);
  assert.deepEqual(Object.keys(liste[0].fotos[0]).sort(), ["breite", "hoehe", "id", "path", "pathOriginal", "pathThumb"]);
  assert.deepEqual([liste[0].nr, liste[0].text, liste[0].bezug], ["NT7", "Schubladeneinsätze", "Küche · Unterschrank"]);

  // Öffentliches Modell (wird als HTML ausgeliefert): nichts Internes, auch nicht serialisiert.
  const fertig = { ...d, status: "abgeschlossen" as const, abgeschlossenAt: "2026-12-03T10:00:00Z" };
  const signed = Object.fromEntries(sammlePfade(fertig).map((p) => [p, `https://signed/${p}`]));
  const m = baueModell(fertig, signed, true);
  assert.equal(m.nachtraege.length, 1);
  assert.deepEqual(Object.keys(m.nachtraege[0]).sort(), ["bezug", "fotos", "nr", "text"]);
  assert.equal(m.nachtraege[0].fotos[0].vorschau, "https://signed/protokoll/p/fotos/n1.thumb.jpg");
  assert.equal(m.nachtraege[0].fotos[0].original, "https://signed/protokoll/p/fotos/n1.orig.jpg");
  const json = JSON.stringify(m);
  for (const geheim of ["GEHEIM", "12.5", "2026-12-24", "stunden", "employeeName", "notiz", "zeiten", "erledigt\":true", "ursprung", "nrVorlaeufig"]) {
    assert.ok(!json.includes(geheim), `${geheim} darf nicht in /p/ landen`);
  }
});

test("Whitelist: ohne Nachträge kein Abschnitt; Altdaten ohne Nummer zeigen keine erfundene Nummer", () => {
  assert.deepEqual(nachtraegeFuerKunde(basis()), []);
  const alt = { ...basis(), kundenwuensche: [{ id: "x", sort: 0, text: "Alt", raumId: null, position: "", foto: null }] };
  assert.equal(nachtraegeFuerKunde(alt)[0].nr, "");
});
