# Onboarding – Pflege

Pflicht-Durchlauf bei der ersten Anmeldung (vorneweg „Herzlich Willkommen, <Vorname>“ mit Knopf „Zu deinem Onboarding“; alle Folien dunkel und animiert, großes Linienmotiv je Folie hinter dem Inhalt, Auswahl über Stichworte in `lib/onboarding/motiv.ts`, Zeichnungen in `components/onboarding/FolieSymbol.tsx`) für Mitarbeiter mit Häkchen **„Onboarding freigeschaltet“** (Verwaltung → Mitarbeiter → Bearbeiten; Spalte `employees.onboarding_aktiv`, Standard aus): Intro „Grabner Spirit“ → Firma und Philosophie → Grundregeln → Regeln der eigenen Bereiche → Bestätigung → Einführung in die Schlutte. Bis zum Abschluss leitet `app/(app)/layout.tsx` auf `/willkommen` um. Ohne Häkchen sieht ein Mitarbeiter nichts vom Onboarding. CEO/Admin sind von der Pflicht ausgenommen, sehen es aber immer. Alles ist unter **Mein Konto → Onboarding & Regeln** (`/konto/onboarding`) jederzeit wieder ansehbar.

## Wo steht was

| Inhalt | Datei |
| --- | --- |
| Grundregeln, Qualität, Bestätigungsfolie, Version, Neuerungen | `lib/onboarding/regeln.ts` |
| Intro „Grabner Spirit“, Firma und Philosophie | `lib/onboarding/firma.ts` |
| Regeln je Bereich (Büro, Vertrieb, Werkstatt, Montage) | `lib/onboarding/bereiche.ts` |
| Einführung in die Schlutte, Folien je App, Abschlussfolie | `lib/onboarding/schlutte.ts` |
| Zusammenbau, Status, Sperre | `lib/onboarding/index.ts` |
| Freigegebene Texte und Entscheidungen | `docs/ONBOARDING_FOLIEN.md` |
| Datenbank | `supabase/migrations/20261217_onboarding.sql` |

Folienarten: die NEWS-Folien (`titel`, `zeilen`, `schritte`, `karten`, `bild`) plus `spirit`, `dos-donts`, `bestaetigung`, `abschluss` (`lib/onboarding/typen.ts`). Do's/Don'ts mit mehr als 6 Punkten je Spalte teilt `thema()` automatisch auf mehrere Folien.

## Regeln ändern

1. Text in der passenden Datei ändern. Nur Inhalte aus den Leitfäden; Zeiten, Fristen, Beträge und Maße wörtlich; keine Personennamen, nur Rollen.
2. `REGELN_VERSION` in `lib/onboarding/regeln.ts` erhöhen (Format `JJJJ-MM`, ggf. `JJJJ-MM-b`).
3. Eintrag oben in `REGELN_NEUERUNGEN`: `{ version, datum: "TT.MM.JJJJ", punkte: ["…"] }` – kurz, was sich geändert hat.
4. `npm test` (prüft u. a. Folien, Punktzahl, keine Namen, 1.500 €-Grenze).

Wirkung: Mitarbeiter, die eine ältere Version bestätigt haben, sehen bei der nächsten Anmeldung das Popup „Neuerungen in den Regeln“ (Vorrang vor „Was ist neu“). „Gesehen“ speichert eine Zeile `neuerung`; eine erneute Sperre gibt es nicht. Ohne Erhöhung der Version gilt eine Textänderung still.

## Neue App in der Schlutte-Einführung

In `APP_FOLIEN` (`lib/onboarding/schlutte.ts`) 1–3 Folien unter dem App-Schlüssel aus `lib/apps.ts` ergänzen. Gezeigt werden nur Apps, die der Mitarbeiter freigeschaltet hat. Nur Apps, die live sind (Test).

## Freischalten

Verwaltung → Mitarbeiter → Bearbeiten → „Onboarding freigeschaltet“. Nur CEO/Admin (Trigger `employees_guard_bereiche`). Die Liste zeigt „nicht freigeschaltet“, „Onboarding offen“ oder „Onboarding TT.MM.JJJJ“. Für alle freischalten (später, im SQL-Editor): `update public.employees set onboarding_aktiv = true where is_active;` – dann auch Mailpunkte im Changelog ergänzen.

## Bereiche zuordnen

Verwaltung → Mitarbeiter → Bearbeiten → „Bereiche“ (Mehrfachauswahl). Nur CEO/Admin dürfen das (Trigger `employees_guard_bereiche`). Ohne Bereich entfällt das Kapitel „Mein Bereich“; die Liste zeigt dann „Bereich fehlt“.

## Datenbank

- `employees.bereiche text[]` (buero, vertrieb, werkstatt, montage), `employees.onboarding_aktiv boolean` (Standard false).
- `onboarding_bestaetigungen` (employee_id, teil `regeln`/`abschluss`/`neuerung`, version, bestaetigt_at), eindeutig je Person/Teil/Version. RLS: eigene Zeilen lesen und einfügen, CEO/Admin lesen alle; kein Update/Delete.
- Die Version setzt der Server (`lib/onboarding/bestaetigen.ts`), nie der Client.
- Fehlt die Tabelle, wird niemand gesperrt (fail-open).

## Onboarding für eine Person zurücksetzen

Nur im Supabase-SQL-Editor, bewusst nicht in der App:

```sql
delete from public.onboarding_bestaetigungen where employee_id = '<id>';
```

## Themen je Mitarbeiter (ab 1.25.0)

Kapitel 1 (Intro, Philosophie, Grundregeln, Qualität) ist für alle gleich. Ab Kapitel 2 legt CEO/Admin im Mitarbeiter-Formular fest, welche Themen vorkommen (`employees.onboarding_themen`, Migration `20261218_onboarding_themen.sql`):

- **Automatisch** (`NULL`, Standard): Themen der angehakten Bereiche plus Folien der freigeschalteten Apps – wie vor 1.25.0.
- **Selbst auswählen**: Liste von Themen-IDs. Bereichsthemen haben feste IDs in `lib/onboarding/bereiche.ts` (`maschinen`, `cnc`, `bankraum`, `oberflaeche`, `verpackung`, `palette`, `montage`, `kfz`, `auftragsabwicklung`, `konstruktion`, `einkauf`, `vertrieb`), App-Themen heißen `app.<AppKey>`. IDs nie umbenennen. Eine leere Auswahl lässt „Mein Bereich“ und die App-Folien weg.
- Die Schlutte-Grundlagen kommen immer. Unbekannte IDs verwirft `parseThemen`. Logik: `lib/onboarding/index.ts` (`waehlbareThemen`, `automatischeThemen`, `gewaehlteThemen`).

## Sprache Deutsch / Englisch (ab 1.26.0)

Auf der Willkommensseite wählt der Mitarbeiter Deutsch oder English; die Wahl merkt sich das Gerät (`localStorage` „schlutte.onboarding.sprache“) und gilt auch für die Abschnitte unter „Mein Konto“.

- Deutsch bleibt die Quelle: Struktur, Reihenfolge, Themen-IDs, Fortschritt und Motiv-Auswahl kommen immer aus den deutschen Folien.
- Englisch ist ein Wörterbuch Deutsch → Englisch in `lib/onboarding/englisch.ts` (Schlüssel = deutscher Text, exakt). **Wer einen deutschen Folientext ändert oder ergänzt, muss dort den englischen Eintrag anpassen** – `englisch.test.ts` schlägt sonst fehl.
- Oberflächentexte des Viewers (Knöpfe, Kopfzeile, Fehlermeldungen): `components/onboarding/sprache.tsx`.
- Bestätigung und Abschluss werden sprachunabhängig gespeichert. Die englischen Texte sind eine Arbeitsübersetzung, fachlich gegenzulesen.
