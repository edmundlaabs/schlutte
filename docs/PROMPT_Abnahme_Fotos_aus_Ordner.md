# Prompt: Abnahme – Fotos auch aus dem Ordner/Galerie hochladen (Android)

Stand 17.12.2026. Basis: `origin/main` (aktuell 1.26.0 – Version dort prüfen). Bugfix, Patch-Version (+0.0.1).

## Problem (gemeldet von Tobi, Android-Tablet)
Fotos lassen sich in der Begehung nicht aus einem Ordner/der Galerie hochladen, nur direkt aufnehmen.

## Ursache (geprüft am 17.12. auf Zweig `abnahme-2-regie-auftraggeber`, 1.19.0 – auf `origin/main` verifizieren)
Die betroffenen Dateifelder haben `capture="environment"`. Android/Chrome öffnet damit sofort die Kamera, eine Ordner- oder Galerieauswahl gibt es nicht. Ein zweites Feld ohne `capture` existiert nur in `FotoAuswahl` (WunschListe/Regie, Knopf „Datei wählen“).

Betroffen:
1. `components/abnahme/begehung/MangelDialog.tsx` – Fotos zum Mangel: nur „Foto aufnehmen“ (KameraOverlay, Fallback-Input mit `capture`).
2. `components/abnahme/begehung/Protokollansicht.tsx` – `FotoKnopf` (Objektfotos je Position und je Prüfpunkt): nur Kamera.
3. `components/abnahme/BehebungListe.tsx` – Nachher-Foto „Als behoben markieren“: Input mit `capture`.

Nicht betroffen: `FotoAuswahl` in `WunschListe.tsx` (hat bereits „Datei wählen“).

## Vorbereitung (zwingend)
1. CLAUDE.md/AGENTS.md, DECISIONS.md inkl. Lessons, docs/ABNAHME.md lesen.
2. Nicht committete Änderungen sichern (Stash oder Sicherungs-Commit auf eigenem Zweig), melden. Neuer Zweig von `origin/main`: `abnahme-fotos-aus-ordner`.
3. Prompt nach `docs/PROMPT_Abnahme_Fotos_aus_Ordner.md`.
4. Erst Plan kurz ausgeben (Dateien, Tests), dann umsetzen. Backup der betroffenen Dateien nach `../Backup/abnahme-fotos-aus-ordner-<datum>/`.

## Ziel
Überall, wo in der Abnahme ein Foto aufgenommen werden kann, gibt es zusätzlich **„Aus Ordner wählen“**:
* Zweites `<input type="file" accept="image/*" multiple>` **ohne** `capture`. Bestehende Kamera-Wege (KameraOverlay + Fallback mit `capture`) bleiben unverändert.
* Ein Weg je Zweck (Lesson 1.19.0): gemeinsame Lösung, nicht dreimal neu bauen. `FotoAuswahl` wiederverwenden oder einen kleinen gemeinsamen Baustein daraus ableiten.
* `FotoKnopf` (runder Kameraknopf, auch klein je Prüfpunkt): Ordnerauswahl ohne das Layout zu sprengen, z. B. kleines Ordner-Symbol daneben oder Auswahl „Kamera / Ordner“ beim Tippen. Vorschlag im Plan.
* Gewählte Dateien laufen durch dieselbe Verarbeitung wie Kamerafotos (Komprimierung 1600 px, Thumb, Original, Offline-Speicher, Sync). Nichts davon doppeln.
* Mehrfachauswahl möglich. `e.target.value = ""` nach Auswahl (gleiche Datei erneut wählbar).
* HEIC/HEIF und große Dateien (Galerie-Originale, 10+ MB): prüfen, dass die vorhandene Verarbeitung sie schafft oder verständlich meldet. Keine stille Ablehnung.
* Offline-Fähigkeit der Begehung darf nicht leiden. BehebungListe bleibt online-only wie bisher.
* Touch-Ziele ≥ 44 px, Light/Dark.

## Tests
* `npm test`, `npm run lint`, `npx tsc --noEmit` grün.
* Unit-Test: Ordner-Input hat kein `capture`, Kamera-Fallback behält `capture="environment"`.
* Playwright-Screenshots (Tablet 820×1180, Light/Dark): Mangel-Dialog, Position mit FotoKnopf, Behebung-Dialog nach `../Claude outputs/abnahme-fotos-aus-ordner/`.
* Hinweis an mich: Echttest auf Android-Tablet (Chrome) nötig – Galerie, Dateien-App, Mehrfachauswahl.

## Abschluss
* `lib/version.ts` Patch-Version, `lib/changelog.ts` Mailpunkt Bereich „Abnahme“: „Fotos lassen sich jetzt auch aus der Galerie oder einem Ordner hinzufügen – bei Mängeln, Positionen und Behebungen.“
* DECISIONS.md Lesson: `capture` erzwingt auf Android die Kamera – Foto-Eingaben immer mit zusätzlicher Ordnerauswahl.
* Kurzbericht: geänderte Dateien, Screenshots, offene Punkte.
