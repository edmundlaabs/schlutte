# Prompt: Onboarding Grabner Design in der Schlutte

Stand 15.12.2026. Basis: `origin/main`. Konzept: `claude/konzept-onboarding.md` (Projekt „Schlutte komplett“).

## Vorbereitung (zwingend)

1. Lies CLAUDE.md/AGENTS.md, DECISIONS.md inkl. Lessons, docs/ZUGAENGE.md.
2. `git status`: Der Ordner `schlutte_develop` steht auf `abnahme-2-regie-auftraggeber`, untracked sind `docs/PROMPT_Abnahme_Regie_Maengelliste.md` und `graphify-out/`. Nichts davon verwerfen oder überschreiben. Prüfen, ob `abnahme-2-regie-auftraggeber` in `origin/main` gemergt ist, und mir das melden. Dann `git fetch` und von `origin/main` einen neuen Zweig `onboarding` anlegen (eigener Worktree, wenn der Ordner belegt ist).
3. Diesen Prompt nach `docs/PROMPT_Onboarding.md` legen.
4. Quellen liegen in `../Onboarding/` (relativ zu `schlutte_develop`):
   - `Leitfaden_der_Grabner_Design_GmbH.docx` – **Hauptquelle** für alle Inhalte.
   - `Leitfaden_Verpackung_Palette_der_Grabner_Design_GmbH.docx` – Verpacken auf Palette (Bereich Werkstatt).
   - `Leitfaden_Onboarding_…docx` und `Leitfaden_Ausbildungsplan_…docx` – nur zur Information, **nicht** Inhalt dieses Auftrags (werden später Admin-Werkzeuge).
   - `grabner-spirit-prototyp.html` – Prototyp der Intro-Animation, Look 1:1 übernehmen.
   Word-Dateien mit `pandoc` (oder `mammoth`) lesen; nicht ins Repo kopieren.
5. **Erst planen, dann bauen.** Mir zeigen: (a) Plan mit Dateien, Migration, Routen, Sperrlogik, Risiken; (b) alle Folientexte von Kapitel 1 und 2 als Markdown (`docs/ONBOARDING_FOLIEN.md`). Bauen erst nach meinem OK.

## Ziel

Jeder Mitarbeiter durchläuft bei der ersten Anmeldung ein Pflicht-Onboarding: Intro „Grabner Spirit“ → Firma und Philosophie → Grundregeln → Regeln seiner Bereiche → Bestätigung → Einführung in die Schlutte. Bis zum Abschluss ist die Schlutte gesperrt. Bestehende Mitarbeiter durchlaufen es einmalig beim nächsten Login. Im Konto ist alles jederzeit wieder abrufbar.

## Feste Regeln

- **Inhalte nur aus den Quellen.** Kürzen, gliedern und in Du-Form bringen ist erlaubt, Bedeutung nicht ändern, nichts ergänzen. Zeiten, Fristen, Beträge, Maße wörtlich übernehmen.
- Vergleichsangebote: Die Grenze ist **1.500 €** (Kapitel Auftragsabwicklung). Das Kapitel Strategischer Einkauf nennt 3.500 € – dort ebenfalls 1.500 € verwenden.
- Personennamen aus den Quellen (z. B. „Rebecca fragen“, „Notfall-Nic“, „Tobias – Noah“) nicht auf Folien, sondern als Rolle („im Büro“, „Werkstattleitung“). Im Folien-Entwurf jede ersetzte Stelle markieren, ich entscheide.
- Keine Sicherheitsunterweisung. Auf der Bestätigungsfolie ein Satz: Sicherheits- und Maschineneinweisungen erhältst du persönlich im Betrieb.
- Admin und CEO sind von der Pflicht ausgenommen, können aber alles im Konto aufrufen.
- Bestehende Daten bleiben unverändert. Keine Mails in diesem Auftrag.
- Eine Migration `supabase/migrations/2026121x_onboarding.sql` (idempotent, RLS) plus Rollback im Backup. Ich führe sie im Supabase SQL-Editor aus; Reihenfolge im Bericht nennen.
- Tokens, Schrift (IBM Plex Sans) und Farben aus `styles/tokens.css`. Keine neuen Libraries ohne Rückfrage.
- Alles mobil bedienbar ab 375 px (Schreiner am Handy), Touch-Ziele ≥ 44 px, Wischen und Pfeiltasten.
- Fehler während der Umsetzung als Lesson in DECISIONS.md.
- Unklar → nachfragen statt raten.

## Inhalt

### Kapitel 1 – Für alle (Pflicht)
1. **Intro „Grabner Spirit“** (siehe Technik).
2. **Philosophie**, vier Folien: Spezialisten für Interior / Maßstab in Süddeutschland · Innovation und Unternehmen 4.0 (KI, Robotik) · Team und Miteinander · Generationen und Zukunftssicherheit.
3. **Grundregeln (Kapitel 1.1)**, nach Themen gruppiert: Arbeitszeit und Pünktlichkeit · Urlaub und Krankmeldung · Ordnung und Sauberkeit (Maschinen abends aus, Reinigungen, Einteilung über Werkstattleitung) · Verhalten (Handy, Erscheinung, Alkohol/Cannabis, Rauchen im KFZ) · Melden und Ehrlichkeit (Schäden sofort melden, Fehler nicht vertuschen, Internas nicht weitergeben) · Firmeneigentum (KFZ privat, Material, Diebstahl) · Vorbereitung in der Werkstatt / Montageoptimierung · kein Starkstrom und keine Wasseranschlüsse auf der Montage.
4. **Qualität (Kapitel 5)**: Anspruch „Streben nach Perfektion“, wichtigste Regeln und No-Go's.

### Kapitel 2 – Mein Bereich (nur zugeordnete Bereiche)
Je Kapitel Folien „Do's und Don'ts“ (Rules = Do's, No-Go's = Don'ts), max. 6 Punkte je Spalte und Folie, längere Listen auf mehrere Folien.
- **Büro:** Auftragsabwicklung (2), Konstruktion (3), Strategischer Einkauf (4)
- **Vertrieb:** Vertrieb (11)
- **Werkstatt:** Maschinen (6), CNC-Bearbeitung (14), Bankraum (7 und 15 zusammengeführt, ohne Dopplungen), Oberfläche/Lackierbereich (8), Verpackung/Logistik (9) plus Palettenleitfaden
- **Montage:** Montage (10), KFZ-Flotte (12)

Mitarbeiter ohne zugeordneten Bereich: Kapitel 2 entfällt.

**Bestätigung** am Ende von Kapitel 2 (bzw. Kapitel 1, wenn kein Bereich): Checkbox „Ich habe die Regeln gelesen und verstanden“ + Button „Bestätigen“.

### Kapitel 3 – Die Schlutte
- Grundlagen: Anmeldung und Passwort vergessen, Startseite und Kacheln, App-Wechsler, Konto, „Schlutte aufs Handy“ (`/app`), News/Updates, Feedback.
- Danach je **freigeschalteter** App 1–3 Folien (`appAccessOf(ctx)`, nur `live`-Apps). Texte aus den vorhandenen `hint`-Texten in `lib/apps.ts` und der jeweiligen Doku (`docs/ABNAHME.md`, `docs/URLAUB.md`, `docs/AUSLAGEN-SETUP.md` …) ableiten; Screenshots per Playwright erzeugen (Beispieldaten, keine echten Kunden) nach `public/onboarding/`.
- Abschlussfolie → Startseite `/`.

## Technik

### Register `lib/onboarding/`
- `typen.ts`: Folientyp aus `lib/news/praesentationen.ts` wiederverwenden und erweitern um `art: "dos-donts"` (`eyebrow, titel, dos: string[], donts: string[]`) und `art: "spirit"` (Intro).
- `firma.ts` (Intro + Philosophie), `regeln.ts` (Grundregeln, Qualität, `REGELN_VERSION`, `REGELN_NEUERUNGEN`), `bereiche.ts` (`BEREICHE`: `buero | vertrieb | werkstatt | montage` mit Titel und Folien), `schlutte.ts` (Grundlagen + `APP_FOLIEN: Partial<Record<AppKey, Folie[]>>`).
- `index.ts`: reine Funktion `onboardingFuer({ bereiche, apps })` → Kapitel und Folien; reine Funktion `onboardingStatus({ role, bestaetigungen })` → `"frei" | "pflicht" | "neuerung"`.
- Neue App später = neue Datei/Eintrag in `APP_FOLIEN`, keine Routen.

### Viewer
- Vorhandenen `components/news/PraesentationViewer.tsx` um die neuen Folienarten erweitern oder einen `OnboardingViewer` mit denselben Styles bauen – News und Release-Popup dürfen nicht brechen (`lib/news/praesentationen.test.ts` grün).
- Fortschrittsanzeige (Kapitel und Folie), Zurück/Weiter, Pfeiltasten, Wischen, Fokus sichtbar.
- Zwischenstand (Kapitel/Folie) in `localStorage` mit try/catch; ohne Speicher von vorn.

### Intro „Grabner Spirit“
- `components/onboarding/SpiritIntro.tsx` (Client-Komponente, Canvas) nach `../Onboarding/grabner-spirit-prototyp.html`: Polarlicht in Salbei/Messing/Sand über dunklem Grund, Partikel lösen sich aus den Bändern und bilden „Grabner Spirit“, Schriftzug wird scharf, darunter „Willkommen bei Grabner Design“ und die vier Werte; das Licht bleibt oben stehen. Ca. 8 s.
- Farben als Konstanten aus bzw. neben `tokens.css` (Salbei-Ton fehlt dort, sauber ergänzen).
- Überspringen jederzeit; `prefers-reduced-motion` → fertiges Standbild; `requestAnimationFrame` beim Unmount und bei verstecktem Tab stoppen; Resize neu berechnen; Partikel-Anzahl auf schwachen Geräten begrenzen (Ziel 60 fps auf iPhone, sonst reduzieren).

### Routen und Sperre
- `/willkommen` **außerhalb** der Gruppe `(app)` (eigene Gruppe ohne Shell, Login erforderlich), sonst Redirect-Schleife.
- `app/(app)/layout.tsx`: Rolle `mitarbeiter` ohne Zeile `abschluss` → `redirect("/willkommen")`. Admin/CEO nie. `proxy.ts`, `/api`, `/print*`, `/p/`, `/app`, Login/Passwort-Routen dürfen nicht betroffen sein – prüfen und testen.
- Nach `abschluss`: aktuelle App-Version als gesehen markieren (`mark_release_seen`), damit neue Mitarbeiter kein altes Release-Popup bekommen.
- Selbstregistrierung (`/registrieren`) und Self-Provisioning in `lib/auth/roles.ts` führen automatisch ins Onboarding – prüfen.

### Konto `/konto/onboarding`
- Alle Kapitel erneut ansehen: Intro, Firma, Grundregeln, eigene Bereiche, Schlutte. Admin/CEO sehen alle Bereiche.
- Eigene Bestätigungen mit Datum und Version, Liste der Neuerungen.
- Link aus `/konto` und aus dem Avatar-Menü.

### Neuerungen bei Regeländerung
- `REGELN_NEUERUNGEN`: `{ version, datum, punkte: string[] }[]`, anfangs leer.
- Wer `regeln` mit älterer Version bestätigt hat und für die aktuelle Version keine Zeile `neuerung` hat, sieht beim Login ein Popup (Vorrang vor dem Release-Popup) mit den Neuerungen und „Gesehen“. Keine Sperre; Popup kommt bei jedem Login wieder, bis „Gesehen“ geklickt ist.
- Neue Mitarbeiter sehen nur den aktuellen Stand, keine Neuerungen.

### Admin
- Mitarbeiter-Formular (`app/(app)/admin/mitarbeiter`): Bereiche als Checkboxen (Büro, Vertrieb, Werkstatt, Montage), Mehrfachauswahl. Nur Admin/CEO dürfen sie setzen (vorhandenen Write-Guard auf `employees` prüfen und ergänzen).
- Mitarbeiterliste: Chip „Onboarding offen“ / „Onboarding TT.MM.JJJJ“ / „Neuerung offen“ und Hinweis „Bereich fehlt“ bei aktiven Mitarbeitern.

### Daten (Migration)
- `employees.bereiche text[] not null default '{}'`, Check: nur `buero, vertrieb, werkstatt, montage`.
- Tabelle `onboarding_bestaetigungen`: `id uuid pk default gen_random_uuid(), employee_id uuid not null references employees on delete cascade, teil text not null check (teil in ('regeln','abschluss','neuerung')), version text not null, bestaetigt_at timestamptz not null default now(), unique (employee_id, teil, version)`.
- RLS: lesen eigene Zeilen, Admin/CEO alle (`public.app_role()`); einfügen nur mit eigener `employee_id`; **kein** Update/Delete (Nachweis).
- `version` setzt immer der Server aus `REGELN_VERSION`, nie der Client.
- Kein Backfill: bestehende Mitarbeiter haben keine Zeile und durchlaufen das Onboarding beim nächsten Login.

## Tests
- Register: jede Folie gültig, keine leeren Punkte, max. 6 Punkte je Spalte, `APP_FOLIEN` nur mit existierenden `AppKey`s, jeder Bereich hat Folien.
- `onboardingFuer`: Filter nach Bereichen und freigeschalteten Apps, kein Bereich → Kapitel 2 entfällt.
- `onboardingStatus`: Mitarbeiter ohne Zeilen → pflicht; Admin/CEO → frei; ältere Regel-Version ohne Neuerung → neuerung; nach „Gesehen“ → frei.
- Server Actions: Version vom Server, fremde `employee_id` wird abgelehnt, doppelte Bestätigung ohne Fehler.
- Sperre: geschützte und ausgenommene Routen.

## Arbeitsregeln
- In Schritten committen: (1) Migration + Datenzugriff, (2) Register + Inhalte, (3) Viewer + Spirit-Intro, (4) `/willkommen` + Sperre, (5) Konto, (6) Admin, (7) Neuerungen, (8) Doku.
- Nach jedem Schritt `npm test`, `npm run lint`, `npx tsc --noEmit` grün; Fehler selbst beheben.
- Nichts auf `main` pushen, nichts deployen.
- Vor Änderungen Backup der betroffenen Dateien nach `../Backup/onboarding-<datum>/`.
- Am Ende Playwright-Screenshots nach `../Claude outputs/onboarding/` bei 375, 390, 768 und 1280 px, hell und dunkel: Intro (Anfang, Mitte, Ende), Philosophie, Do's-und-Don'ts-Folie, Bestätigung, Schlutte-App-Folie, Konto-Onboarding, Admin-Mitarbeiterliste. Durchlauf als Mitarbeiter mit 2 Bereichen und 2 Apps, als Mitarbeiter ohne Bereich und als Admin (keine Sperre). Reduced Motion prüfen.
- `lib/changelog.ts`, `lib/version.ts` (nächste freie Version nach `origin/main`), DECISIONS.md und neue `docs/ONBOARDING.md` (Regeln ändern: Text in `regeln.ts`, `REGELN_VERSION` erhöhen, Eintrag in `REGELN_NEUERUNGEN`).

## Bericht am Ende
- Was gebaut, Migration und Reihenfolge der Ausführung.
- Liste der ersetzten Personennamen und aller Stellen, an denen Quelltext gekürzt oder zusammengeführt wurde.
- Screenshots, offene Punkte.
