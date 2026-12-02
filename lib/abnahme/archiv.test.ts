import { test } from "node:test";
import assert from "node:assert/strict";
import { archivStatus, bauePlan, istOriginalFoto, paketName } from "./archiv.ts";

const dok = (status = "abgeschlossen") => [{ id: "11111111-aaaa", typ: "abnahme" as const, datum: "2026-12-02T10:00:00Z", status }];

test("Plan: ohne Vorschaubilder, Originale markiert, sprechende Pfade", () => {
  const p = bauePlan("Kommission 1 – A/B", dok(), [
    { dok_id: "11111111-aaaa", name: "protokoll/11111111-aaaa/abnahme.pdf", size: 5 },
    { dok_id: "11111111-aaaa", name: "protokoll/11111111-aaaa/fotos/f1.jpg", size: 3 },
    { dok_id: "11111111-aaaa", name: "protokoll/11111111-aaaa/fotos/f1.thumb.jpg", size: 1 },
    { dok_id: "11111111-aaaa", name: "protokoll/11111111-aaaa/fotos/f1.orig.jpg", size: 9 },
    { dok_id: "fremd", name: "protokoll/fremd/x.pdf", size: 1 },
  ]);
  assert.equal(p.length, 3);
  assert.ok(p.every((d) => d.zip.startsWith("Kommission 1 – A_B/Abnahme_2026-12-02_11111111/")));
  assert.deepEqual(p.filter((d) => d.original).map((d) => d.storage), ["protokoll/11111111-aaaa/fotos/f1.orig.jpg"]);
  assert.equal(istOriginalFoto("protokoll/x/fotos/f.thumb.jpg"), false);
  assert.equal(paketName(null, "Müller"), "Ohne Kommission – Müller");
});

test("Löschen nur nach ZIP, nur bei abgeschlossenen, nur mit Originalen", () => {
  const zip = { aktion: "zip" as const, nutzer_name: "E", created_at: "2026-12-03T10:00:00Z", dateien: 3, bytes: 9 };
  assert.equal(archivStatus(dok(), [], 2).kannLoeschen, false);
  assert.equal(archivStatus(dok("in_arbeit"), [zip], 2).kannLoeschen, false);
  assert.equal(archivStatus(dok(), [zip], 0).kannLoeschen, false);
  assert.equal(archivStatus(dok(), [zip], 2).kannLoeschen, true);
});
