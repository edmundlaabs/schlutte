# Prompt: Abnahme – Nachträge in PDF und Online-Link, neuer Mailtext

Stand 03.12.2026. Basis: `origin/main` (bzw. Stand nach 1.12, falls schon gemergt).

## Vorbereitung (zwingend)

1. Lies CLAUDE.md/AGENTS.md, docs/ABNAHME.md, DECISIONS.md inkl. Lessons.
2. Nicht committete Änderungen im lokalen Ordner nicht verwerfen: erst sichern (Stash oder Sicherungs-Commit auf eigenem Zweig), mir melden, was gesichert wurde. Neuer Zweig von `origin/main`, z. B. `abnahme-nachtraege-mail`.
3. Diesen Prompt nach `docs/PROMPT_Abnahme_Nachtraege_Mail.md` legen.
4. Erst planen, Plan kurz ausgeben (Dateien, Migration, Tests), dann umsetzen. Backup der betroffenen Dateien nach `../Backup/abnahme-nachtraege-<datum>/`.
5. `npm test`, `npm run lint`, `npx tsc --noEmit` grün. Playwright-Screenshots (iPad 820×1180, Light/Dark) der neuen Ansichten nach `../Claude outputs/abnahme-nachtraege/`.

## Feste Regeln

* Abgeschlossene Protokolle und ihre PDFs werden nicht automatisch verändert (Costantini, Wagener, Stadt Kandern). Kein automatisches PDF-Neuerzeugen, kein erneuter Versand.
* Neue Felder im `ProtokollDoc` optional (ältere Tablets). Mapping, Sync, Abgleich, PDF, `/p/` und i18n DE/EN mitziehen.
* Migration idempotent, RLS wie die übrigen `abnahme_*`, Sperr-Trigger beachten, Rollback ins Backup. Ich führe sie im Supabase SQL-Editor aus.
* Offline-Fähigkeit der Begehung darf nicht leiden.
* Fehler während der Umsetzung als Lesson in DECISIONS.md.

## Teil A · Nachträge für den Kunden sichtbar

### Ausgangslage prüfen (nicht raten)

Main hat bereits eine interne Nachtragsliste und Kundenwünsche. Vor dem Plan klären und im Plan beschreiben:

* Welche Tabellen/Felder gibt es (Beschreibung, Frist, Mitarbeiter, Stunden, Fotos, Status …)?
* Wie hängen Kundenwünsche und Nachträge zusammen (wird ein Kundenwunsch zum Nachtrag?)?
* Gibt es schon eine Nummerierung?

### A1 Nachtragsnummer „NT“

* Jeder Nachtrag bekommt automatisch eine fortlaufende Nummer je Kommission: NT1, NT2, … Präfix ist „NT“, nicht „N“ (N ist für Positionen reserviert).
* Nummer wird beim Anlegen vergeben und ändert sich danach nie: kein Neunummerieren beim Löschen oder Sortieren, gelöschte Nummern werden nicht neu vergeben. Bleibt über mehrere Abnahmen einer Kommission (1., 2. Abnahme, Teilabnahme) stabil.
* Ohne Kommission (Kleinaufträge): Zählung je Protokoll.
* Offline angelegte Nachträge: Nummernkonflikte beim Sync zwischen zwei Geräten verhindern. Lösung im Plan begründen (z. B. vorläufige Nummer offline, endgültige serverseitig, oder Vergabe nur online). Test.
* Bestehende Nachträge aus Altdaten: Nummern nach Anlagedatum vergeben, nur für Protokolle, die nicht abgeschlossen sind. Abgeschlossene bleiben unverändert.

### A2 Fotos an Nachträgen und Kundenwünschen

* An jedem Nachtrag und jedem Kundenwunsch lassen sich Fotos ergänzen: Kamera und/oder Datei (Dateiauswahl, mehrere möglich). Kein Pflichtfeld.
* Gleiche Komprimierung, Thumb- und Original-Varianten und Pfadlogik (`pfadFuer`, Bucket `abnahme` privat) wie in der Begehung; vorhandene Kamera-Komponente wiederverwenden, nichts doppelt bauen.
* Fotos in Dateiübersicht und ZIP-Archiv aufnehmen.

### A3 Ausgabe in PDF und Online-Link

* Neuer Abschnitt „Nachträge“ (EN „Additional work“) im Kunden-PDF (Mail-Fassung und interne Fassung) und auf `/p/`. Nur anzeigen, wenn es Nachträge gibt.
* Je Nachtrag nur: NT-Nummer, Beschreibung, Fotos (falls vorhanden Raum/Position als Bezug).
* Nicht ausgeben: Frist, Mitarbeiter, Stunden und alle übrigen internen Felder.
* Umsetzung als Whitelist: Nur die genannten Felder werden für PDF und `/p/` gelesen. `/p/` ist öffentlich erreichbar, interne Felder dürfen nicht im HTML, JSON oder in der API-Antwort landen, nicht nur unsichtbar sein. Test, der das prüft.
* `/p/`: Fotos in voller Auflösung mit Lightbox wie bei den Mängeln. PDF: Thumbs.
* Die interne Nachtragsliste bleibt unverändert mit allen Feldern.

## Teil B · Neuer Mailtext beim Versand

Der Kunde war bei der Abnahme dabei. Die Mail ist der schriftliche Beleg, kein Bericht. Offene Punkte und Nachträge entnimmt er dem PDF, sie stehen nicht im Mailtext.

### Betreff

* DE: `Ihr Abnahmeprotokoll – {Projektname}, {Datum}`
* Teilabnahme: `Ihr Teilabnahmeprotokoll – {Projektname}, {Datum}`
* EN: `Your acceptance report – {project}, {date}` / `Your partial acceptance report – …`
* Ohne Projektname: `– Kommission {Nr.}, {Datum}`; ohne Kommission: nur Kundenname und Datum.
* `[TEST → …]`-Präfix bei `MAIL_REDIRECT_TO` bleibt.

### Text DE

> Guten Tag {Anrede Name},
>
> vielen Dank für die gemeinsame Abnahme am {Datum}. Wie besprochen erhalten Sie hiermit das unterzeichnete Protokoll als PDF. Die Fotos können Sie online in voller Auflösung ansehen und herunterladen.
>
> [Fotos in voller Auflösung ansehen]
>
> Oder diesen Link kopieren: {Link}
>
> Bei Fragen erreichen Sie mich direkt: {Vorname Nachname} {Telefon} · {E-Mail}
>
> Grabner Design GmbH Tüchlinger Weg 1, 79400 Kandern

### Text EN

> Dear {name},
>
> thank you for the joint acceptance inspection on {date}. As discussed, please find the signed report attached as a PDF. You can view and download the photos online in full resolution.
>
> [View photos in full resolution]
>
> If you have any questions, please contact me directly: {name} · {phone} · {email}

### Regeln

* Anrede: Name des Teilnehmers mit Rolle „Kunde“ (bzw. `doc.kunde`). Fehlt er: nur „Guten Tag,“ / „Hello,“. Keine Anrede (Herr/Frau) raten.
* Absender im Text = durchführender Mitarbeiter (voller Name). Telefon nur, wenn in `employees` hinterlegt, sonst weglassen. Nichts erfinden.
* Reply-To = E-Mail des durchführenden Mitarbeiters, damit „Antworten“ trotz noreply ankommt. Ohne E-Mail: info@grabner.design.
* Footer „Diese Adresse empfängt keine Antworten – Kontakt: Grabner Design“ ersetzen durch: „Antworten auf diese E-Mail gehen an {Vorname Nachname}.“ (EN entsprechend).
* „herunterladen“ nur, wenn `/p/` einen Download der Originale anbietet. Sonst Satz ohne „und herunterladen“. Im Bericht nennen, welche Variante gilt.
* Gleicher Text für alle Empfänger (Teilnehmer, Mitarbeiter, Kopie info@).
* Text an einer zentralen Stelle (Template + i18n), Test für Betreff-Varianten, fehlenden Namen und fehlendes Telefon.
* Bereits versendete Mails und „Erneut senden“ alter Protokolle: neuer Text ist ok, PDF bleibt unverändert.

## Bericht am Ende

* Was gebaut, welche Migration, Reihenfolge der Ausführung.
* Wie Kundenwünsche und Nachträge zusammenhängen (Befund aus der Prüfung).
* Lösung für NT-Nummern offline.
* Screenshots: Nachtragsabschnitt PDF und `/p/`, Mail DE/EN, Teilabnahme-Betreff.
* docs/ABNAHME.md (neue Version), lib/changelog.ts und DECISIONS.md fortgeschrieben.
