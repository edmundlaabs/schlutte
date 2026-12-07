import { test } from "node:test";
import assert from "node:assert/strict";
import { halbeStunden, neueZeile, neuesRegieDoc, nummeriere, regieKannAbschliessen, regieToRows, rowsToRegie, summen } from "./regie-logic.ts";

test("0,5er-Schritte", () => {
  assert.equal(halbeStunden(0.7), 0.5);
  assert.equal(halbeStunden(0.8), 1);
  assert.equal(halbeStunden(-2), 0);
  assert.equal(halbeStunden(NaN), 0);
});

test("Summen je Rolle und gesamt, Pos automatisch", () => {
  let d = neuesRegieDoc({ kommissionNr: "250210", kunde: "Cathy Wei", sprache: "en", mitarbeiterId: null, mitarbeiterName: "M", heute: "2026-02-10" });
  d = { ...d, zeilen: [neueZeile(d, "2026-02-09")] };
  d = { ...d, zeilen: [...d.zeilen, neueZeile(d, "2026-02-10")] };
  d.zeilen[0].stdMeister = 1; d.zeilen[0].stdLehrling = 1;
  d.zeilen[1].stdMonteur = 0.5; d.zeilen[1].stdLehrling = 0.5;
  assert.deepEqual(d.zeilen.map((z) => z.pos), [1, 2]);
  assert.equal(d.zeilen[1].datum, "2026-02-09"); // übernimmt Datum der letzten Zeile
  const s = summen(d.zeilen);
  assert.deepEqual(s, { Meister: 1, Monteur: 0.5, Lehrling: 1.5, Helfer: 0, gesamt: 3 });
  assert.deepEqual(nummeriere([d.zeilen[1], d.zeilen[0]]).map((z) => z.pos), [1, 2]);
});

test("Abschluss braucht Zeilen, Zeit, Unterschrift; Mapping Runde", () => {
  let d = neuesRegieDoc({ kommissionNr: "250210", kunde: "Cathy Wei", sprache: "de", mitarbeiterId: "e", mitarbeiterName: "M", heute: "2026-02-10" });
  assert.equal(regieKannAbschliessen(d).ok, false);
  d = { ...d, zeilen: [{ ...neueZeile(d, "2026-02-10"), text: "Bücher ausräumen", stdMonteur: 1, km: 12.5 }], unterschriftName: "Cathy Wei" };
  assert.equal(regieKannAbschliessen(d).ok, true);
  const rows = regieToRows(d);
  const back = rowsToRegie(rows.regie, rows.zeilen);
  assert.equal(back.zeilen[0].text, "Bücher ausräumen");
  assert.equal(back.zeilen[0].km, 12.5);
  assert.equal(back.zeilen[0].stdMonteur, 1);
  assert.equal(back.kunde, "Cathy Wei");
});

// ─── 1.18.0: Zeilen aus der Mängelliste ─────────────────────────────────────
import { haengeMaengelAn, normalisiereRegie, regieTextAusMangel, verknuepfteBehebungen, zeileAusMangel } from "./regie-logic.ts";
import type { RegieDoc } from "./types.ts";

const mangel = (id: string, extra: Partial<{ raum: string; titel: string; bemerkung: string; behobenAt: string | null }> = {}) => ({
  id, raum: "EG · Küche", titel: "3.1 Hochschrank – Fronten justiert", bemerkung: "Tür schleift", behobenAt: null, ...extra,
});

test("Text aus Mangel: Raum · Titel · Bemerkung, leere Teile entfallen", () => {
  assert.equal(regieTextAusMangel(mangel("a")), "EG · Küche · 3.1 Hochschrank – Fronten justiert · Tür schleift");
  assert.equal(regieTextAusMangel(mangel("a", { raum: "", bemerkung: "  " })), "3.1 Hochschrank – Fronten justiert");
});

test("Zeile aus Mangel: Datum = behoben, sonst heute; Stunden/Maße leer; Verknüpfung gesetzt", () => {
  const offen = zeileAusMangel(mangel("b1"), "2026-12-07");
  assert.equal(offen.datum, "2026-12-07");
  assert.equal(offen.behebungId, "b1");
  assert.deepEqual([offen.menge, offen.laenge, offen.breite, offen.staerke, offen.km], ["", "", "", "", null]);
  assert.equal(offen.stdMeister + offen.stdMonteur + offen.stdLehrling + offen.stdHelfer, 0);
  const behoben = zeileAusMangel(mangel("b2", { behobenAt: "2026-12-01T10:00:00.000Z" }), "2026-12-07");
  assert.equal(behoben.datum, "2026-12-01");
});

test("Anhängen: hinten, fortlaufend nummeriert, kein Mangel doppelt im selben Bericht", () => {
  let d = neuesRegieDoc({ kommissionNr: "250210", kunde: "K", sprache: "de", mitarbeiterId: null, mitarbeiterName: "", heute: "2026-12-07" });
  d = { ...d, zeilen: [neueZeile(d, "2026-12-07")] };
  d = haengeMaengelAn(d, [mangel("x"), mangel("y")], "2026-12-07");
  assert.deepEqual(d.zeilen.map((z) => z.pos), [1, 2, 3]);
  assert.deepEqual(d.zeilen.map((z) => z.behebungId), [null, "x", "y"]);
  d = haengeMaengelAn(d, [mangel("x"), mangel("z")], "2026-12-07");
  assert.deepEqual(d.zeilen.map((z) => z.behebungId), [null, "x", "y", "z"]);
  assert.deepEqual([...verknuepfteBehebungen(d)].sort(), ["x", "y", "z"]);
  // Zeile löschen gibt den Mangel frei
  const ohneY = { ...d, zeilen: nummeriere(d.zeilen.filter((z) => z.behebungId !== "y")) };
  assert.equal(verknuepfteBehebungen(ohneY).has("y"), false);
});

test("DB-Zeilen mit behebungId hin und zurück; alte Zeilen/Dokumente ohne Feld = null", () => {
  let d = neuesRegieDoc({ kommissionNr: "250210", kunde: "K", sprache: "de", mitarbeiterId: null, mitarbeiterName: "", heute: "2026-12-07" });
  d = haengeMaengelAn({ ...d, zeilen: [neueZeile(d, "2026-12-07")] }, [mangel("m1")], "2026-12-07");
  const rows = regieToRows(d);
  assert.deepEqual(rows.zeilen.map((z) => z.behebung_id), [null, "m1"]);
  assert.deepEqual(rowsToRegie(rows.regie, rows.zeilen).zeilen.map((z) => z.behebungId), [null, "m1"]);
  // Zeile aus der Datenbank vor der Migration (Spalte fehlt)
  const { behebung_id: _weg, ...altRow } = rows.zeilen[1];
  void _weg;
  assert.equal(rowsToRegie(rows.regie, [altRow]).zeilen[0].behebungId, null);
  // Lokales Dokument von vor 1.18.0 (IndexedDB)
  const alt = { ...d, zeilen: d.zeilen.map((z) => { const k = { ...z } as Partial<typeof z>; delete k.behebungId; return k; }) } as unknown as RegieDoc;
  assert.deepEqual(normalisiereRegie(alt).zeilen.map((z) => z.behebungId), [null, null]);
  assert.equal(normalisiereRegie(d), d); // unverändert, wenn schon vollständig
  assert.deepEqual(regieToRows(alt).zeilen.map((z) => z.behebung_id), [null, null]);
});

test("Mitarbeiter beim Sync: ungültige Geräte-ID → Angemeldeter (kein Datenbankfehler)", async () => {
  const { regieMitarbeiterId } = await import("./regie-logic.ts");
  const ich = "2f1c6a1e-0000-4000-8000-000000000001";
  assert.equal(regieMitarbeiterId("emp1", ich), ich);
  assert.equal(regieMitarbeiterId(null, ich), ich);
  assert.equal(regieMitarbeiterId("2F1C6A1E-0000-4000-8000-00000000000A", ich), "2F1C6A1E-0000-4000-8000-00000000000A");
  assert.equal(regieMitarbeiterId("emp1", null), null);
});
