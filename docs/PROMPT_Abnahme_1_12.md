# Prompt: Abnahme 1.12.0 – Mitarbeiter, Kalender, Begehung, Abschluss, Mängelliste, PDF

Stand 03.12.2026. Basis: `origin/main` (Abnahme 1.11.1).

## Vorbereitung (zwingend)

1. Lies CLAUDE.md/AGENTS.md, docs/ABNAHME.md (ab 1.9.0), DECISIONS.md inkl. Lessons.
2. Der lokale Ordner `schlutte_develop` steht auf dem Zweig `wip-mailversand` und hat nicht committete Änderungen (u. a. `Protokollansicht.tsx`, `MangelDialog.tsx`, `KameraOverlay.tsx` neu). Nichts davon verwerfen: erst `git stash push -u -m "wip vor 1.12"` oder einen Sicherungs-Commit auf einem eigenen Zweig, mir kurz melden, was gesichert wurde. Dann `git fetch` und von `origin/main` einen neuen Zweig je Block anlegen (`abnahme-1-12-a` … `-e`), je Block ein eigener PR.
3. Diesen Prompt nach `docs/PROMPT_Abnahme_1_12.md` legen.
4. Erst planen: kurzen Plan je Block ausgeben (Dateien, Migration, Tests), dann umsetzen. Vor Änderungen Backup der betroffenen Dateien nach `../Backup/abnahme-1-12-<datum>/`.
5. Je Block: `npm test`, `npm run lint`, `npx tsc --noEmit` grün; Playwright-Screenshots (iPad 820×1180, Light/Dark) nach `../Claude outputs/abnahme-1-12/`.

## Feste Regeln

- Bestehende abgeschlossene Protokolle und ihre PDFs werden nie automatisch verändert (echte Kunden: Costantini, Wagener, Stadt Kandern). Alte Daten müssen weiter gelesen, angezeigt, synchronisiert und abgeglichen werden können.
- Neue Felder im `ProtokollDoc` optional, damit lokale Dokumente älterer Tablets weiter laufen. Mapping, Sync, Abgleich, PDF, Online-Link (`/p/`) und i18n (DE/EN) jeweils mitziehen.
- Eine Migration `supabase/migrations/20261203_abnahme_1120.sql` (idempotent, RLS wie die übrigen `abnahme_*`, Sperr-Trigger beachten) plus Rollback im Backup. Ich führe sie im Supabase SQL-Editor aus; Reihenfolge im Bericht nennen.
- Offline-Fähigkeit der Begehung darf nicht leiden (Service Worker, IndexedDB).
- Fehler während der Umsetzung als Lesson in DECISIONS.md (Selbstverbesserungsloop).

## Block A · Grundlagen

### A1 Mitarbeiter mit Vor- und Nachname (Punkt 11)

- `employees.name` bleibt das Feld, Inhalt „Vorname Nachname“. Admin-Formular (anlegen/bearbeiten) mit zwei Pflichtfeldern Vorname und Nachname, die zu `name` zusammengesetzt werden; beim Bearbeiten bestehenden Namen am letzten Leerzeichen aufteilen.
- Admin-Mitarbeiterliste: Hinweis-Chip „Nachname fehlt“ bzw. „E-Mail fehlt“ bei aktiven Mitarbeitern. Derzeit betrifft das Janne, Mailin, Manni, Maria, Tobi (Nachname) und Janne, Mailin, Manni, Maria (E-Mail). Die Daten trage ich selbst ein, keine Namen erfinden oder per SQL setzen.
- Prüfen, dass überall in der Abnahme (Auswahl Mitarbeiter, Abschluss, PDF, Mängelliste, Ablage-Filter) der volle Name angezeigt wird, nicht Kürzel oder nur Vorname. `mitarbeiter_name` in alten Protokollen bleibt unverändert.

### A2 Regiebericht ausblenden (Punkt 12)

- Nur ausblenden, nichts löschen: eine Konstante (z. B. `REGIE_AKTIV = false` in `lib/abnahme/`). Ausblenden: Menüpunkt Regiebericht, „Neuer Regiebericht“ in der Begehung, Regie-Typ im Ablage-Filter und Regie-Einträge in der Neu-Auswahl. Bestehende Regieberichte bleiben über Ablage/Direktlink erreichbar und synchronisieren weiter. In DECISIONS.md notieren, wie man es wieder einschaltet.

### A3 Kalender-Pop-up (Punkt 16)

- Knopf im Schlutte-Header (alle Apps), öffnet rechts ein Seitenpanel (Drawer, schließt mit Esc/Klick daneben, auf schmalen Geräten Vollbild).
- Monatsansicht mit Kalenderwochen (ISO 8601), Monat/Jahr vor und zurück, „Heute“. Heute markiert, Wochenenden dezent.
- Schalter (einzeln ein-/ausblendbar, Einstellung je Gerät in localStorage mit try/catch):
  - Feiertage Deutschland, Bundesland wählbar, Standard Baden-Württemberg.
  - Feiertage Schweiz: Bundesfeiertag (1. August) plus Feiertage der gewählten Kantone (Mehrfachauswahl).
- Feiertage rein berechnet (Ostern-basiert usw.), keine externe API, damit auch offline. `lib/urlaub/feiertage.ts` wiederverwenden bzw. zu `lib/feiertage/` verallgemeinern, ohne die Urlaubs-App zu ändern (deren Tests müssen grün bleiben).
- Kantonale Regeln als Datentabelle mit Quellenangabe im Code. Tests mit bekannten Daten 2026 und 2027 (DE: alle Bundesländer stichprobenartig, CH: mindestens ZH, BS, BL, AG, BE, LU, SG). Unsichere Kantonsregeln im Bericht auflisten, damit ich sie prüfe.
- Feiertag im Kalender: Punkt/Farbe am Tag, Name per Tooltip bzw. Liste der Feiertage des Monats unter dem Kalender mit Kennzeichnung DE/CH-Kanton.

## Block B · Begehung

### B1 Tagcloud Prüfpunkte (Punkt 17)

- Immer zuerst, in dieser Reihenfolge: Optik, Funktion, LED-Beleuchtung (EN: Appearance, Function, LED lighting).
- Danach alle jemals eingegebenen Prüfpunkt-Texte über alle Protokolle, sortiert nach Häufigkeit (absteigend, bei Gleichstand alphabetisch), Dubletten zusammenführen (getrimmt, Groß-/Kleinschreibung). Die drei festen nicht doppelt.
- Server liefert die Liste (z. B. `/api/abnahme/pruefpunkte-haeufig`, Top 60), Tablet speichert sie beim Laden für die Baustelle bzw. beim Sync, damit sie offline da ist. Lokal neu eingegebene Texte des aktuellen Protokolls zusätzlich berücksichtigen.
- `pruefpunktVorschlaege` entsprechend umbauen, mit Test. Gilt für „+ Prüfpunkt“ und den Positionsdialog.

### B2 Position duplizieren (Punkt 15)

- Im ⋯-Menü jeder Position „Duplizieren“: neue Position direkt darunter im selben Raum, nächste freie N-Nummer, Titel/Menge/Einheit/Beschreibung und alle Prüfpunkt-Texte kopiert. Status, Mängel, Fotos, Bemerkungen werden nicht kopiert. Danach Positionsdialog der Kopie öffnen. Offline-fähig. Test.

### B3 Fotos und Mängel je Prüfpunkt (Punkt 5)

- Objektfotos lassen sich einem Prüfpunkt zuordnen: `abnahme_objektfotos.pruefpunkt_id` (nullable, FK, on delete set null). Kamera-Knopf an jedem Prüfpunkt; ohne Prüfpunkt bleibt das Foto an der Position (Altdaten).
- An einem Prüfpunkt können mehrere Mängel angelegt werden („+ weiterer Mangel“), jeder mit eigener Bemerkung, Frist und Fotos. Prüfen, wo heute 1:1 Prüfpunkt↔Mangel angenommen wird (Begehung, `maengelPositionen`, Abgleich, PDF, `/p/`, `abnahme_behebung.punkt_key`). Achtung: Der `punkt_key` der Behebungsliste muss je Mangel eindeutig werden, bestehende Behebungszeilen müssen ihren Stand (behoben, verantwortlich, Firma) behalten. Schema für den neuen Schlüssel festlegen, Altschlüssel weiter auflösen, mit Test.
- PDF und Online-Link: Fotos unter dem jeweiligen Prüfpunkt, Mängel einzeln nummeriert.

## Block C · Abschluss

### C1 Teilnehmer (Punkte 3 und 4)

- Beim Öffnen des Abschlusses ist der Kundenname (`doc.kunde`) als Teilnehmer mit Rolle „Kunde“ vorbefüllt (nur wenn noch nicht vorhanden; entfernbar).
- Teilnehmer bekommen Rolle (Auswahl: Kunde, Bauherr, Projektleiter, Architekt, Sonstige) und E-Mail (optional, validiert). Im JSON `teilnehmer` mitspeichern, alte Einträge ohne E-Mail bleiben gültig.

### C2 Mitarbeiter und Versand (Punkt 2)

- „Durchführender Mitarbeiter“ wie bisher, darunter „+ weiterer Mitarbeiter“ (Mehrfachauswahl aus der Mitarbeiterliste, offline aus der geladenen Liste). Weitere Mitarbeiter unterschreiben nicht, erscheinen aber im PDF.
- Empfänger des Versands = E-Mails aller Teilnehmer + E-Mails des durchführenden und der weiteren Mitarbeiter + optional info@grabner.design (Haken „Kopie an info@grabner.design“, Standard aus). Dubletten entfernen. Vor dem Abschluss die Empfängerliste sichtbar anzeigen; Mitarbeiter ohne E-Mail mit Hinweis „keine E-Mail hinterlegt“.
- Bisheriges Feld `kunde_email` (kommagetrennt) für Altdaten weiter lesen; neue Protokolle nutzen die neue Logik. Versand weiter ein Mail je Adresse, idempotent über den bestehenden Schlüssel, `MAIL_REDIRECT_TO` bleibt wirksam.

### C3 Grabnerordner (Punkt 14)

- Neben „Pflegeanleitung“ ein Haken „Grabnerordner übergeben“, gleiche Behandlung wie Pflegeanleitung (Spalte, Doc, Mapping, Sync, Abgleich, PDF, `/p/`, i18n EN „Grabner folder handed over“).

### C4 Teilabnahme (Punkt 13)

- Im Abschluss Auswahl Abnahme / Teilabnahme. Gibt es offene Punkte (Mangel, fehlt, nicht prüfbar), ist Teilabnahme vorausgewählt; Abnahme bleibt wählbar. Ohne offene Punkte nur Abnahme.
- Teilabnahme: Titel im PDF, Mail-Betreff, Ablage-Chip, Protokollseite und `/p/` lauten „Teilabnahme“ (EN „Partial acceptance“). Die offenen Punkte stehen wie gewohnt in der Mängelliste/Behebungsliste. Feld z. B. `abnahme_art` (`abnahme` | `teilabnahme`, Default `abnahme`, Altdaten = `abnahme`).
- 2. Abnahme aus der Mängelliste darf ebenfalls als Teilabnahme abgeschlossen werden.

## Block D · Mängelliste (`/abnahme/protokoll/[id]/behebung`)

### D1 Zeilen und Fotos (Punkte 6 und 8)

- Texte (Titel, Bemerkung, Raum) umbrechen statt abschneiden/überlaufen, auch im Druck.
- Je Zeile Miniaturen der Mangel-Fotos (Thumb-Variante, max. 3 + „+n“). Klick auf die Zeile klappt sie auf: alle Fotos groß (Lightbox wie auf `/p/`), volle Bemerkung, Frist, Position.
- Druck („Behebungsliste drucken / als PDF“): Fotos je Mangel in der Zeile mit ausgeben (Print-CSS, Seitenumbruch nicht mitten in einer Zeile).

### D2 Behoben mit Nachher-Foto und Mitarbeiter (Punkte 7 und 10)

- Abhaken „behoben“ öffnet einen Dialog: Nachher-Foto (Pflicht, Kamera, mehrere möglich) und „Behoben von“ (Pflicht, Mitarbeiterauswahl, Standard: angemeldeter Nutzer). Ohne Foto und Mitarbeiter kein Speichern. Online reicht (kein Offline-Modus für diese Seite).
- Neue Tabelle `abnahme_behebung_fotos` (behebung_id, path, path_thumb, path_original, Maße, aufgenommen_at), Pfade über `pfadFuer`, Bucket `abnahme` privat, gleiche Komprimierung wie in der Begehung. Kein Sperr-Trigger (Liste bleibt nach Abschluss bearbeitbar). `behoben_von` existiert schon.
- Spalte Vorher / Nachher in Ansicht und Druck. Rückgängig machen (Haken entfernen) mit Rückfrage; Nachher-Fotos bleiben gespeichert, werden aber als „verworfen“ nicht mehr angezeigt oder nach Rückfrage gelöscht (Variante im Plan begründen).
- Nachher-Fotos in die Dateiübersicht und das ZIP-Archiv aufnehmen.

### D3 Schwebender Speichern-Knopf (Punkt 9)

- Unten rechts immer sichtbar (sticky/fixed, über der Fußleiste, nicht im Druck). Zeigt den Zustand: „Alles gespeichert“ (ruhig) / „n Änderungen nicht gespeichert – Speichern“ (Akzent) / „Speichert …“ / „Fehler – erneut versuchen“.
- Änderungen gehen weiterhin sofort an den Server; der Knopf sammelt fehlgeschlagene oder noch laufende Änderungen (inkl. Foto-Uploads) und schickt sie erneut. `beforeunload`-Warnung bei ungespeicherten Änderungen. Erst „gespeichert“ anzeigen, wenn der Server bestätigt hat.

## Block E · PDF neu erzeugen (Punkt 1)

- Auf der Protokollseite (CEO/Admin) „PDF neu erzeugen“: erzeugt das PDF eines abgeschlossenen Protokolls mit dem aktuellen Layout aus dem Serverstand (Inhalt, Unterschriften, Zeitstempel unverändert), dazu die Mail-Fassung. Das bisherige PDF und die bisherige Mail-Fassung bleiben in `abnahme_pdf_historie` und in der Dateiübersicht unter „Ältere Fassungen“. Rückfrage vor dem Erzeugen.
- Nur einzeln per Knopf, keine Massen-Neuerzeugung, nichts automatisch beim Deploy.
- Bestehende Aktion „PDF mit Foto-Link neu erzeugen“ in diese Aktion zusammenführen, falls sinnvoll (Begründung in DECISIONS.md).
- Prüfen, dass alle neuen Inhalte aus A–D im PDF stehen: weitere Mitarbeiter, Teilnehmer mit Rolle (E-Mail nicht im PDF), Grabnerordner, Teilabnahme, Fotos je Prüfpunkt, mehrere Mängel je Prüfpunkt. PDF-Tests erweitern.

## Abschluss

- docs/ABNAHME.md: Abschnitt „Version 1.12.0“, DECISIONS.md fortschreiben, Changelog (`lib/changelog.ts`).
- Kurzbericht: je Block geänderte Dateien, Migration (Datei, Reihenfolge, Rollback), PR-Links, offene Punkte, unsichere Feiertagsregeln, welche Mitarbeiter noch Nachname/E-Mail brauchen.
