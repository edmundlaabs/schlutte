# Prompt: Abnahme – Import aus Profacto-Auftragsbestätigung (AB) + Kulanz

Stand 07.12.2026. Basis: `origin/main` (App 1.15.2). Ziel-Version 1.16.0.
Beispiel-PDF: eine echte Kunden-AB (5 Seiten, liegt nur lokal unter `../Abnahmeprotokoll/Content/`; im Repo anonymisiert: AB-Nr. <AB-Nr.>, Kommission <Kommission>, Kunde <Kunde>).

## Vorbereitung (zwingend)

1. Lies CLAUDE.md/AGENTS.md, docs/ABNAHME.md, docs/PLAN_ABNAHME.md (Abschnitt Parser), DECISIONS.md inkl. Lessons.
2. Nicht committete Änderungen im lokalen Ordner nicht verwerfen: erst sichern (Stash oder Sicherungs-Commit auf eigenem Zweig), mir melden, was gesichert wurde. Neuer Zweig von `origin/main`: `abnahme-ab-import`.
3. Dieser Prompt liegt unter `docs/PROMPT_Abnahme_AB_Import.md`.
4. Erst planen, Plan kurz ausgeben (Dateien, Migration, Tests), dann umsetzen. Backup der betroffenen Dateien nach `../Backup/abnahme-ab-import-<datum>/`.
5. `npm test`, `npm run lint`, `npx tsc --noEmit` grün. Playwright-Screenshots (iPad 820×1180, Light/Dark) von Import-Prüfansicht, Begehung und PDF-Seite mit Kulanz nach `../Claude outputs/abnahme-ab-import/`.

## Feste Regeln

* Der bestehende Parser für die „Einfache Positionsliste“ (`lib/abnahme/parser/profacto.ts`) bleibt fachlich unverändert. Alle Tests in `profacto.test.ts` bleiben grün.
* Abgeschlossene Protokolle und ihre PDFs werden nicht verändert (alle bisher abgeschlossenen). Kein automatisches PDF-Neuerzeugen, kein erneuter Versand.
* Neues Feld im Dokument optional (ältere Tablets). Mapping, Sync, Abgleich, PDF, `/p/` und i18n DE/EN mitziehen.
* Migration idempotent, RLS wie die übrigen `abnahme_*`, Sperr-Trigger beachten, Rollback ins Backup. Ich führe sie im Supabase SQL-Editor aus.
* Preise und Summen aus der AB landen nirgends im Protokoll.
* Offline-Fähigkeit der Begehung darf nicht leiden (pdfjs läuft schon im Browser).
* Fehler während der Umsetzung als Lesson in DECISIONS.md.

## Ausgangslage (geprüft am 07.12.)

* `parseProfactoPdf` liefert für die AB **0 Positionen, keine Kommission**. Gründe: Pos.-Nr. muss bei x < 80 stehen (AB: x ≈ 93, rechtsbündig), Seitenkopf nur bis y = 95 (AB-Briefkopf bis y ≈ 410), Räume = nummerierte Zeilen ohne Menge (AB: Räume ohne Nummer).
* Die AB ist reiner Text (ArialMT / Arial-BoldMT), Fettschrift erkennt `extractPdfPages` korrekt.
* Die Kommission der Beispiel-AB existiert in `commissions`. `kommissionAusPdf` im ImportWizard ordnet automatisch zu, sobald der Parser die Nummer liefert.
* Positionen ohne Prüfpunkte werden bereits als Ganzes abgenommen (`logic.ts`). Für AB-Positionen werden **keine** Prüfpunkte erzeugt, `suggestVorlage` bleibt wie es ist.

## Layout der AB (Koordinaten pdf.js, y von oben, Seite 842 pt)

Seite 1:
* Adressblock links x ≈ 71, y 197–220: „<Kunde>“ / „<Straße>“ / „D <PLZ> <Ort>“.
* Rechts ab x ≈ 354: fett „Auftragsbestätigung“, darunter Label/Wert-Paare (Auftragsbestätigung-Nr., -datum, Liefertermin, Kunden-Nr., Sachbearbeiter, Telefon, E-Mail).
* y ≈ 316 fett „Projekt-Nr. <Kommission>“, y ≈ 329 fett Projekttitel „<Projekttitel>“, rechts „<Ort>, <Datum>“.
* y ≈ 365 Anrede „Hallo <Vorname>,“, danach Einleitungssatz.
* y ≈ 409 Tabellenkopf: „Pos.“ (x 71) | „Anz.“ (112) „ME“ (133) | „Bezeichnung“ (173) | „Einzelpreis“ (427) | „Gesamtpreis“ (510).

Folgeseiten: zentriert fett „Auftragsbestätigung <AB-Nr.>“, „Bauvorhaben:…“ mit „Übertrag: 75,00 €“, Tabellenkopf y ≈ 225, Unterstrich y ≈ 230.

Tabelleninhalt:
* Raumzeile: fett, x ≈ 173, ohne Pos./Anz., z. B. „2. OG Küche“, „2. OG Besprechungsraum“, „2. OG Geschäftsführerbüro“.
* Positionszeile: Pos. x ≈ 93, Anz. x ≈ 125, ME x ≈ 133 („Std.“, „Stk“), Titel fett ab x 173 (teils zweizeilig, zweite fette Zeile ~10 pt darunter, auch als eigene Zeile direkt unter der Positionszeile), Einzel-/Gesamtpreis x ≈ 447/511, „€“ x ≈ 558.
* Langtext normal ab x 173. „Aufwand auf Nachweis“ als eigene Zeile. „Kulanz“ als eigene Zeile (orange, Farbe nicht nötig).
* Je nach Extraktion können Beträge als eigene Zeile auftauchen (in einer Textausgabe stand „75,00“ unter dem Langtext von Pos. 1 und 8; in den Koordinaten von pdfplumber nicht) → alle Stücke ab der Einzelpreis-Spalte verwerfen und Zeilen, die nur Betrag/„€“ enthalten, ebenfalls.
* Seitenende: „Zwischensumme: … €“, Linie, AGB-Zeile „Es gelten unsere Allgemeinen Geschäftsbedingungen …“.
* Seite 3: nach Pos. 9 „Gesamtbetrag Netto“, „zzgl. 19% MwSt.“, „Endbetrag Brutto“ → Ende der Positionen. Seite 4–5 (Zahlungsvereinbarung, Widerruf, Muster-Formular) komplett ignorieren.

## Teil A · Format-Erkennung

* In `lib/abnahme/parser/pdf-text.ts`: `erkenneFormat(pages)` → `"positionsliste" | "auftragsbestaetigung"`. AB = Seite 1 enthält fettes Wort „Auftragsbestätigung“ **und** eine Zeile mit „Pos.“ und „Bezeichnung“. Sonst Positionsliste (bisheriges Verhalten).
* `parseProfactoPdf` verzweigt; `ParsedList` bekommt `format` (optional) für die Anzeige im Wizard.
* Später sollen auch Profacto-Angebote im selben Layout gehen – Erkennung so schreiben, dass „Angebot“ leicht ergänzt werden kann, aber jetzt nicht einbauen.

## Teil B · Parser `lib/abnahme/parser/profacto-ab.ts`

Ergebnis: dieselbe `ParsedList` wie der alte Parser, damit `buildDocFromParsed`, Wizard, DB und Begehung unverändert funktionieren.

* **Spalten je Seite aus dem Tabellenkopf** ermitteln (x von „Anz.“, „Bezeichnung“, „Einzelpreis“), keine festen Werte. Toleranz für rechtsbündige Zahlen.
* **Inhaltsbereich je Seite**: unterhalb des Tabellenkopfs bis vor „Zwischensumme:“ bzw. die AGB-Zeile. Nach „Gesamtbetrag Netto“ endet die Liste (restliche Seiten ignorieren).
* **Kopf**:
  * `kommissionNr` = Zahl nach „Projekt-Nr.“ (6-stellig).
  * `projekt` = fette Zeile direkt unter „Projekt-Nr.“ (links, ohne Ort/Datum rechts).
  * `kunde` = erste Zeile des Adressblocks links oberhalb von „Projekt-Nr.“.
  * Zusätzlich (neu, optional in `ParsedList.kopf`): `ort` (aus PLZ-Zeile des Adressblocks, ohne Länderkürzel/PLZ), `ansprechpartner` (aus „Hallo X,“ bzw. „Sehr geehrte/r … X,“), `abNr`, `abDatum`, `sachbearbeiter`.
* **Position** = Zeile mit Zahl in der Pos.-Spalte. Menge = Zahl in Anz.-Spalte, Einheit = Text davor bis Bezeichnung, Titel = fette Stücke in Bezeichnung (bis Einzelpreis-Spalte), Preise verwerfen.
* **Titelfortsetzung** = fette Zeile in Bezeichnung, max. ca. 14 pt unter der vorherigen Zeile, solange die Position noch keinen Langtext hat.
* **Raum** = fette Zeile in Bezeichnung ohne Pos./Anz., die keine Titelfortsetzung ist. Als `typ: "raum"` ausgeben wie im alten Parser.
* **Etage** abspalten: Präfix `UG|KG|EG|DG|OG|\d+\.\s*OG|\d+\.\s*UG` → `etage`, Rest → Raumname. Dafür `ParsedPosition.etage` (optional) und in `buildDocFromParsed` in `Raum.etage` übernehmen (alter Parser: leer wie bisher).
* **Langtext**: normale Zeilen in Bezeichnung. Entfernen: Zeile „Aufwand auf Nachweis“, Zeilen nur mit Betrag/„€“.
* **Kulanz**: Zeile, die (getrimmt, ohne Satzzeichen) genau „Kulanz“ lautet → `kulanz: true`, Zeile aus Langtext entfernen. Steht „Kulanz“ im Titel, ebenfalls `kulanz: true`, Titel bleibt.
* **Klassifizierung**: alle Positionen `abnahme` (keine Z_-Artikel in der AB). Positionen vor dem ersten Raum → „Allgemein“ wie bisher.
* Warnungen wie beim alten Parser (keine Kommission, keine Positionen, doppelte Nr.).

## Teil C · Kulanz im Datenmodell

* `Position.kulanz?: boolean` in `lib/abnahme/types.ts`, `ParsedPosition.kulanz?: boolean`.
* Migration `supabase/migrations/20261207_abnahme_kulanz.sql`: `alter table public.abnahme_positionen add column if not exists kulanz boolean not null default false;` Sperr-Trigger prüfen (neue Spalte bei abgeschlossenen Protokollen gesperrt wie der Rest).
* Mapping (`docToRows`): `kulanz` nur senden, wenn das Feld im Dokument definiert ist (Muster wie `grabnerordner`). `rowsToDoc`: `kulanz: r.kulanz === true`.
* Sync, Abgleich (`abgleich.ts`: Konflikt-/Änderungsfelder), Nachtrag/Folgeprotokoll (`folge.ts`, `nachtrag.ts`): Feld mitnehmen.
* Bestehende Protokolle: `false`, Darstellung unverändert.

## Teil D · Kulanz anzeigen und bearbeiten

* **Import-Prüfansicht** (ImportWizard/StrukturEditor): Badge „Kulanz“ an der Position, per Schalter änderbar. Kopfzeile zeigt „Erkannt: Auftragsbestätigung <AB-Nr.>“ bzw. „Positionsliste“.
* **StrukturEditor** (Büro, auch manuelle Protokolle): Schalter „Kulanz“ je Position.
* **Begehung**: dezentes Label „Kulanz“ am Positionstitel (Stil wie vorhandene Chips, nicht farbig wie Mangel). Im Positions-Dialog (`PositionDialog.tsx`) Schalter „Kulanz“ beim Anlegen/Bearbeiten.
* **Protokoll-PDF** (`lib/abnahme/pdf/protokoll.ts`): hinter dem Positionstitel „· Kulanz“ / „· Goodwill“ (EN) in Messing/gedeckt, nicht rot. In der Zusammenfassung Seite 1 eine Zeile „Auf Kulanz ausgeführt: Pos. 2, 3, 6“ (nur wenn mind. eine Position Kulanz hat).
* **Online-Ansicht `/p/`** (`public-view.ts` + Seite): gleiche Kennzeichnung und Zusammenfassungszeile.
* **Versand-Mail**: keine Änderung.
* i18n DE/EN in `lib/abnahme/i18n.ts`.

## Teil E · ImportWizard

* Fehlertext: „Die PDF konnte nicht gelesen werden. Erwartet wird eine Profacto-Positionsliste oder -Auftragsbestätigung.“
* Vorbelegung aus AB-Kopf: `ort`, `abnehmerName` (Ansprechpartner, nur Vorschlag, editierbar), Projekt. Bei gefundener Kommission gilt der Kundenname aus der Schlutte (bestehendes Verhalten).
* AB-Nr., AB-Datum und Sachbearbeiter nur im Wizard als Info anzeigen. Nicht speichern, auch nicht automatisch in `bemerkung`.

## Teil F · Tests

* Fixture `lib/abnahme/parser/__fixtures__/Auftragsbestaetigung.pdf` (+ lokale Erwartungswerte `Auftragsbestaetigung.erwartung.json`) (nur lokal, wie die bestehende Fixture; ohne Datei skip, in `.gitignore` prüfen).
* `profacto-ab.test.ts`:
  * Format = Auftragsbestätigung; alte Fixture = Positionsliste.
  * Kopf: Kommission, Projekt, Kunde, Ort, Ansprechpartner wie in der lokalen Erwartungsdatei.
  * 3 Räume: Küche / Besprechungsraum / Geschäftsführerbüro, jeweils Etage „2. OG“.
  * 9 Positionen (Nr. 1–9), Raumzuordnung: 1–3 Küche, 4–7 Besprechungsraum, 8–9 Geschäftsführerbüro (Pos. 9 steht auf Seite 3 ohne neue Raumzeile).
  * Titel Pos. 4 = „Aufbereitung der Oberflächen des Besprechungstisches.“, Pos. 6 = „Reperatur der Seitenblende neben dem Hochschrank im Besprechungszimmer“ (Schreibfehler aus der AB bleiben).
  * Menge/Einheit: Pos. 1 „1“/„Std.“, Pos. 2 „1“/„Stk“.
  * Kulanz genau bei Pos. 2, 3, 6; in keinem Langtext steht „Kulanz“, „Aufwand auf Nachweis“, „75,00“, „€“, „Zwischensumme“, „Übertrag“, „MwSt“, „Widerruf“.
* Synthetische Tests (ohne PDF, mit `PdfPage`-Objekten): Titel nur zweizeilig ohne Langtext direkt gefolgt von Raum, Raum direkt am Seitenanfang, Position ohne Raum → „Allgemein“.
* Mapping: `kulanz` Roundtrip; Dokument ohne Feld sendet keine Spalte.
* PDF: Zusammenfassungszeile nur mit Kulanz-Positionen.

## Abschluss

* `lib/version.ts` 1.16.0, `lib/changelog.ts` mit Mailpunkt Bereich „Abnahme“ (z. B. „Auftragsbestätigungen aus Profacto lassen sich jetzt direkt einlesen – Räume, Positionen und Kulanz werden automatisch übernommen.“).
* docs/ABNAHME.md: Abschnitt „Import: Positionsliste und Auftragsbestätigung“, Kulanz.
* DECISIONS.md: Format-Erkennung, Spalten aus Tabellenkopf, Kulanz als Positionsmerkmal, keine Preise.
* Kurzbericht an mich: was erkannt wird, Screenshots, Migration zum Ausführen, offene Punkte.
