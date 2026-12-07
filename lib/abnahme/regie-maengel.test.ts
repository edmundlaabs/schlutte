import { test } from "node:test";
import assert from "node:assert/strict";
import { deDatum, gruppiereRegieMaengel, regieBelegung } from "./regie-maengel.ts";
import type { BehebungPunkt } from "./behebung.ts";

const punkt = (id: string, protokollId: string, raum: string, sort: number, extra: Partial<BehebungPunkt> = {}) => ({
  punktKey: id, positionId: "p", pruefpunktId: null, mangelId: null, art: "mangel" as const, raum, titel: `T ${id}`, bemerkung: "",
  frist: "", verantwortlich: "intern" as const, firma: "", behobenAt: null, sort, id, protokollId, ...extra,
});

test("Gruppierung: Protokolle chronologisch (2. Abnahme danach), Räume in Listenreihenfolge, Verweise gesetzt", () => {
  const g = gruppiereRegieMaengel(
    [
      { id: "p2", titel: "", abgeschlossenAt: "2026-12-05T08:00:00Z", zweite: true },
      { id: "p1", titel: "EG", abgeschlossenAt: "2026-11-20T08:00:00Z", zweite: false },
      { id: "p3", titel: "leer", abgeschlossenAt: "2026-12-06T08:00:00Z", zweite: false },
    ],
    [punkt("a", "p1", "Küche", 1), punkt("b", "p1", "Bad", 2), punkt("c", "p1", "Küche", 3), punkt("d", "p2", "Küche", 0, { art: "nicht_pruefbar", verantwortlich: null })],
    new Map([["b", { id: "r1", datum: "2026-12-03" }]]),
  );
  assert.deepEqual(g.map((x) => x.protokoll.id), ["p1", "p2"]); // ohne Punkte keine Gruppe
  assert.deepEqual(g[0].raeume.map((r) => [r.raum, r.punkte.map((p) => p.id)]), [["Küche", ["a", "c"]], ["Bad", ["b"]]]);
  assert.deepEqual(g[0].raeume[1].punkte[0].regie, { id: "r1", datum: "2026-12-03" });
  assert.equal(g[1].raeume[0].punkte[0].art, "nicht_pruefbar");
});

test("Doppelschutz: anderer Bericht gesperrt mit Verweis, eigener lokal gelöscht = frei, lokal vorhanden = gesperrt", () => {
  const p = { id: "m", regie: { id: "r-anders", datum: "2026-12-03" } };
  assert.deepEqual(regieBelegung(p, "r-ich", new Set()), { frei: false, verweis: p.regie });
  assert.deepEqual(regieBelegung({ id: "m", regie: { id: "r-ich", datum: "x" } }, "r-ich", new Set()), { frei: true, verweis: null });
  assert.deepEqual(regieBelegung({ id: "m", regie: null }, "r-ich", new Set(["m"])), { frei: false, verweis: null });
  assert.deepEqual(regieBelegung({ id: "m", regie: null }, "r-ich", new Set()), { frei: true, verweis: null });
});

test("Datum deutsch", () => {
  assert.equal(deDatum("2026-12-03"), "03.12.2026");
});
