import { test } from "node:test";
import assert from "node:assert/strict";
import { existsSync } from "node:fs";
import { join } from "node:path";
import { PRAESENTATIONEN, findePraesentation } from "./praesentationen.ts";
import { CHANGELOG } from "../changelog.ts";
import { APP_VERSION } from "../version.ts";

test("Präsentationen: eindeutige ids, nicht leer, Bilder vorhanden", () => {
  const ids = PRAESENTATIONEN.map((p) => p.id);
  assert.equal(new Set(ids).size, ids.length);
  for (const p of PRAESENTATIONEN) {
    assert.ok(p.folien.length > 0, `${p.id} hat keine Folien`);
    for (const f of p.folien) {
      assert.ok(f.titel.trim().length > 0);
      if (f.art === "bild") {
        assert.ok(f.bild.src.startsWith("/news/"), `Bild ${f.bild.src} nicht unter /news/`);
        assert.ok(existsSync(join(process.cwd(), "public", f.bild.src)), `Bild fehlt: ${f.bild.src}`);
        assert.ok(f.bild.alt.trim().length > 0);
      }
      if (f.art === "karten" || f.art === "zeilen" || f.art === "schritte" || f.art === "bild") {
        const titel = f.punkte.map((x) => x.titel);
        assert.equal(new Set(titel).size, titel.length, `doppelte Punkt-Titel (React-Keys) in „${f.titel}“`);
      }
    }
  }
});

test("Changelog verweist nur auf vorhandene Präsentationen", () => {
  for (const e of CHANGELOG) {
    if (e.praesentation) assert.ok(findePraesentation(e.praesentation), `${e.version}: ${e.praesentation} fehlt`);
  }
  assert.equal(findePraesentation(undefined), null);
  assert.equal(findePraesentation("gibt-es-nicht"), null);
});

test("Aktuelle Version = oberster Changelog-Eintrag; Präsentation (falls angegeben) existiert", () => {
  const e = CHANGELOG.find((x) => x.version === APP_VERSION);
  assert.ok(e, "Kein Changelog-Eintrag für APP_VERSION");
  assert.equal(CHANGELOG[0].version, APP_VERSION);
  if (e.praesentation) assert.ok(findePraesentation(e.praesentation));
  // Die Abnahme-Präsentation vom 02.12. bleibt am Eintrag 1.11.4.
  assert.equal(CHANGELOG.find((x) => x.version === "1.11.4")?.praesentation, "abnahme-update-2026-12");
});
