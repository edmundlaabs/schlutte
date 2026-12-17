import { test } from "node:test";
import assert from "node:assert/strict";
import { CHANGELOG, NEWS_EINTRAEGE } from "../changelog.ts";

// NEWS ist für Mitarbeiter: kurz, verständlich, ohne Technik und ohne Feintuning.
const VERBOTEN = [/migration/i, /server/i, /cache/i, /\bRLS\b/, /supabase/i, /worker/i, /\d\s?px\b/, /\d+\s?s\b/, /sekunden/i, /version/i];

test("Changelog: jeder Eintrag hat kurze, verständliche news", () => {
  for (const e of CHANGELOG) {
    assert.ok(Array.isArray(e.news), `${e.version}: news fehlt`);
    assert.ok(e.news.length <= 3, `${e.version}: höchstens 3 News-Punkte`);
    for (const p of e.news) {
      assert.ok(p.trim().length > 0, `${e.version}: leerer News-Punkt`);
      assert.ok(p.length <= 180, `${e.version}: News-Punkt zu lang (${p.length} Zeichen)`);
      for (const re of VERBOTEN) assert.ok(!re.test(p), `${e.version}: „${p}“ enthält ${re}`);
    }
  }
});

test("NEWS_EINTRAEGE enthält nur Versionen mit News, neueste zuerst", () => {
  assert.ok(NEWS_EINTRAEGE.length > 0);
  assert.ok(NEWS_EINTRAEGE.every((e) => e.news.length > 0));
  const reihenfolge = CHANGELOG.filter((e) => e.news.length > 0).map((e) => e.version);
  assert.deepEqual(NEWS_EINTRAEGE.map((e) => e.version), reihenfolge);
});
