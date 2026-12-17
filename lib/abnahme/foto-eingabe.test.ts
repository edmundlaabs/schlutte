import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import {
  dateienAus, FotoLesenFehler, fotoFehlerAnzeige, fotoFehlerText, GROSS_BYTES, istHeic, KAMERA_EINGABE, ORDNER_EINGABE,
} from "./foto-eingabe.ts";

test("Ordner-Feld hat kein capture, Kamera-Fallback behält capture=environment", () => {
  assert.equal("capture" in ORDNER_EINGABE, false);
  assert.equal(ORDNER_EINGABE.accept, "image/*");
  assert.equal(ORDNER_EINGABE.multiple, true);
  assert.equal(KAMERA_EINGABE.capture, "environment");
  assert.equal(KAMERA_EINGABE.accept, "image/*");
  assert.equal(KAMERA_EINGABE.multiple, true);
});

test("alle Foto-Stellen der Abnahme nutzen den gemeinsamen Baustein, kein eigenes capture-Feld", () => {
  const dateien = [
    "components/abnahme/begehung/MangelDialog.tsx",
    "components/abnahme/begehung/Protokollansicht.tsx",
    "components/abnahme/begehung/WunschListe.tsx",
    "components/abnahme/BehebungListe.tsx",
  ];
  for (const f of dateien) {
    const src = readFileSync(new URL(`../../${f}`, import.meta.url), "utf8");
    assert.doesNotMatch(src, /capture=/, `${f} setzt capture selbst`);
    assert.match(src, /useFotoEingabe/, `${f} nutzt useFotoEingabe nicht`);
  }
  const hook = readFileSync(new URL("../../components/abnahme/begehung/useFotoEingabe.tsx", import.meta.url), "utf8");
  assert.match(hook, /\{\.\.\.KAMERA_EINGABE\}/);
  assert.match(hook, /\{\.\.\.ORDNER_EINGABE\}/);
  assert.match(hook, /Aus Ordner wählen/);
});

test("dateienAus liest Dateien und leert das Feld (gleiche Datei erneut wählbar)", () => {
  const a = { name: "a.jpg" } as File;
  const b = { name: "b.jpg" } as File;
  const feld = { files: [a, b], value: "C:\\fakepath\\a.jpg" };
  assert.deepEqual(dateienAus(feld), [a, b]);
  assert.equal(feld.value, "");
  assert.deepEqual(dateienAus({ files: null, value: "" }), []);
});

test("HEIC wird an Typ oder Endung erkannt", () => {
  assert.equal(istHeic({ name: "IMG_1.HEIC", type: "" }), true);
  assert.equal(istHeic({ name: "x", type: "image/heif" }), true);
  assert.equal(istHeic({ name: "x.jpg", type: "image/jpeg" }), false);
});

test("Fehlertexte sind verständlich, nennen die Datei und die Ursache", () => {
  assert.match(fotoFehlerText({ name: "IMG_1.heic", type: "image/heic", size: 3e6 }), /„IMG_1\.heic“ ist im HEIC-Format/);
  assert.match(fotoFehlerText({ name: "gross.jpg", type: "image/jpeg", size: GROSS_BYTES + 1 }), /zu groß/);
  assert.match(fotoFehlerText({ name: "plan.pdf", type: "application/pdf", size: 1e5 }), /kein Foto/);
  assert.match(fotoFehlerText({ name: "kaputt.jpg", type: "image/jpeg", size: 1e6 }), /ließ sich nicht öffnen/);
  assert.equal(fotoFehlerAnzeige(new FotoLesenFehler({ name: "a.heic", type: "", size: 1 })), fotoFehlerText({ name: "a.heic", type: "", size: 1 }));
  assert.equal(fotoFehlerAnzeige(new Error("Canvas")), "Das Foto konnte nicht verarbeitet werden.");
});
