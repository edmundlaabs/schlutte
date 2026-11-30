import { test } from "node:test";
import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";

const wurzel = fileURLToPath(new URL("../../", import.meta.url));

test("Lokaler pdf.js-Worker passt exakt zur installierten pdfjs-dist-Version (sonst „API/Worker version mismatch“)", () => {
  const pkg = JSON.parse(readFileSync(`${wurzel}node_modules/pdfjs-dist/package.json`, "utf8")) as { version: string };
  const version = readFileSync(`${wurzel}public/pdfjs/VERSION.txt`, "utf8").trim();
  assert.equal(version, pkg.version, "public/pdfjs aktualisieren: cp node_modules/pdfjs-dist/legacy/build/pdf.worker.min.mjs public/pdfjs/ und VERSION.txt anpassen");
  const lokal = `${wurzel}public/pdfjs/pdf.worker.min.mjs`;
  assert.ok(existsSync(lokal));
  assert.ok(readFileSync(lokal).equals(readFileSync(`${wurzel}node_modules/pdfjs-dist/legacy/build/pdf.worker.min.mjs`)));
});

test("Service Worker liefert den pdf.js-Worker offline aus", () => {
  const sw = readFileSync(`${wurzel}public/sw-abnahme.js`, "utf8");
  assert.ok(sw.includes("/pdfjs/pdf.worker.min.mjs"), "Worker wird vorgehalten");
  assert.ok(sw.includes('startsWith("/pdfjs/")'), "Worker wird cache-first ausgeliefert");
});
