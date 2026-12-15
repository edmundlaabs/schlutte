# Onboarding – Umsetzungsplan (zur Freigabe)

Stand 15.12.2026 · Zweig `onboarding` (Worktree `../schlutte_onboarding`, Basis `origin/main` 987a7a8, 1.22.1) · Zielversion **1.23.0**.
Folientexte Kapitel 1 und 2: `docs/ONBOARDING_FOLIEN.md`.

## 1. Daten – `supabase/migrations/20261217_onboarding.sql`

Idempotent, ändert keine Bestandsdaten, kein Backfill.

1. `employees.bereiche text[] not null default '{}'` plus Check-Constraint `employees_bereiche_check`
   (`bereiche <@ array['buero','vertrieb','werkstatt','montage']`).
2. Trigger `employees_guard_bereiche` (gleiches Muster wie `employees_guard_app_access`): Beim INSERT mit
   nicht-leeren Bereichen und bei jeder Änderung prüft er `app_role() in ('ceo','admin')`. Grund: Die
   restriktive Update-Policy schützt Updates schon, aber das Self-Provisioning darf seine eigene Zeile **einfügen**.
   Ohne Trigger könnte jemand sich selbst Bereiche geben.
3. Hilfsfunktion `onboarding_my_employee_id()` (security definer, gleiches Muster wie `urlaub_my_employee_id`:
   `id = auth.uid()` oder E-Mail aus dem JWT). So funktionieren auch Mitarbeiter, die der Admin angelegt hat
   (deren id ≠ auth.uid).
4. Tabelle `onboarding_bestaetigungen` wie im Auftrag (`teil in ('regeln','abschluss','neuerung')`,
   `unique (employee_id, teil, version)`), Index auf `employee_id`.
5. RLS: `select` eigene Zeilen (`employee_id = onboarding_my_employee_id()`) oder `app_role() in ('ceo','admin')`;
   `insert` nur mit `employee_id = onboarding_my_employee_id()`; keine Update- und Delete-Policy, `revoke update, delete`.
6. `notify pgrst, 'reload schema'`.

Rollback: `../Backup/onboarding-2026-12-15/rollback_20261217_onboarding.sql` (Trigger, Funktion, Tabelle und
Spalte entfernen). Der Rollback löscht Nachweise, deshalb steht ein Warnkopf darüber.

**Reihenfolge:** zuerst die Migration im SQL-Editor ausführen, dann mergen und deployen. Läuft der Code vor der
Migration, öffnet er **freigegeben** (fehlende Tabelle → Status „frei“, keine Sperre) – so wird niemand
ausgesperrt. Die Admin-Liste zeigt dann den Hinweis „Migration fehlt“.

## 2. Register `lib/onboarding/` (reine Daten und Funktionen, testbar mit `node --test`)

| Datei | Inhalt |
|---|---|
| `typen.ts` | `OnboardingFolie = Folie` (aus `lib/news/praesentationen.ts`, **unverändert**) `| DosDonts | Spirit | Bestaetigung | Abschluss`; `Kapitel = { id, titel, folien }`; `Bereich = 'buero'|'vertrieb'|'werkstatt'|'montage'` |
| `firma.ts` | Intro (`spirit`) + 4 Philosophie-Folien |
| `regeln.ts` | Grundregeln, Qualität, `REGELN_VERSION = "2026-12"`, `REGELN_NEUERUNGEN = []` |
| `bereiche.ts` | `BEREICHE: Record<Bereich, { titel, folien }>` |
| `schlutte.ts` | Grundlagen (Anmeldung, Passwort vergessen, Startseite/Kacheln, App-Wechsler, Konto, `/app`, News/Updates, Feedback) + `APP_FOLIEN: Partial<Record<AppKey, OnboardingFolie[]>>` |
| `index.ts` | `onboardingFuer({ bereiche, apps })` → Kapitel; `onboardingStatus({ role, bestaetigungen })` → `"frei" | "pflicht" | "neuerung"` |
| `*.test.ts` | siehe Tests |

Statuslogik: Admin/CEO → `frei`. Keine Zeile `abschluss` → `pflicht`. Die neueste `regeln`-Version ist älter als
`REGELN_VERSION` und es gibt keine `neuerung` für `REGELN_VERSION` → `neuerung`. Sonst `frei`.
Versionen sind Strings im Format `JJJJ-MM` (sortierbar). Ein Vergleich per Semver ist dafür nicht nötig.

## 3. Viewer und Intro

- `components/onboarding/OnboardingViewer.tsx` (Client): Seite statt Modal. Er nutzt die Klassen aus
  `styles/news-praesentation.css` und zusätzlich `styles/onboarding.css` (Do's/Don'ts in zwei Spalten, mobil
  untereinander, Fortschritt „Kapitel 2 von 3 · Folie 4 von 9“ plus Balken). Zurück/Weiter (≥ 44 px), ← →,
  Wischen, sichtbarer Fokus. Der Zwischenstand landet in `localStorage` (`schlutte.onboarding.v1`) mit try/catch.
- Damit nichts doppelt gepflegt wird, ziehe ich die Darstellung der vorhandenen Folienarten aus
  `PraesentationViewer.tsx` in `components/news/FolieInhalt.tsx` heraus. Das ist eine reine Verschiebung,
  das Markup bleibt gleich, und NEWS und Release-Popup nutzen sie unverändert weiter. Alternative, falls du
  `PraesentationViewer` gar nicht anfassen willst: eine Kopie im Onboarding-Viewer (Nachteil: zwei Stellen).
- `components/onboarding/SpiritIntro.tsx` (Canvas) nach dem Prototyp: gleiche Bänder, Partikel, Zeiten (~8,2 s).
  Bei Unmount und verstecktem Tab stoppt `requestAnimationFrame` (`visibilitychange`). Resize ist entprellt.
  `prefers-reduced-motion` zeigt das fertige Standbild. Partikel: Raster 3/4 px wie im Prototyp, höchstens
  ~2.500; liegt der Mittelwert der ersten 30 Frames unter 50 fps, halbiere ich die Partikel. `devicePixelRatio`
  ist auf 2 gedeckelt. „Überspringen“ ist immer sichtbar. Schrift IBM Plex Sans 300 (lokal vorhanden), kein CDN.
- Farben: in `styles/tokens.css` neu `--gd-sage: #8FB38A` und `--gd-sage-deep: #6E9C8E` (Salbei-Töne aus dem
  Prototyp). Messing `--gd-brass-light` (#C9A86A) und Sand `--gd-brass-soft` (#E8D5A8) gibt es schon.
  Im Canvas als RGB-Konstanten in `lib/onboarding/spirit-farben.ts` mit Verweis auf die Tokens.

## 4. Routen und Sperre

- `app/(onboarding)/willkommen/page.tsx` + eigenes `layout.tsx` ohne Shell. Der Server lädt Kontext, Bereiche,
  Apps und Bestätigungen. Ohne Anmeldung (der Proxy schickt ohnehin zum Login) und bei Status ≠ `pflicht` geht
  es weiter auf `/`. Hat jemand `regeln` schon bestätigt, aber nicht abgeschlossen, startet er bei Kapitel 3.
- `app/(app)/layout.tsx`: `ctx.role === 'mitarbeiter' && ctx.employee && status === 'pflicht'` → `redirect('/willkommen')`.
  Das kostet eine zusätzliche Abfrage, die parallel zu den vorhandenen läuft. Ohne Mitarbeiter-Datensatz gibt
  es keine Sperre (der Nutzer hat dann ohnehin keine Apps und kann nichts bestätigen).
- Nicht betroffen, weil sie außerhalb von `(app)` liegen: `/api`, `/print*`, `/p/`, `/k/`, `/app`, `/login`,
  `/passwort-*`, `/registrieren`. `proxy.ts` bleibt unverändert. Ein Test listet die `app/`-Ordner und stellt
  sicher, dass `willkommen` nicht unter `(app)` liegt und die ausgenommenen Routen nicht unter `(app)` liegen.
- Server Actions (`app/(onboarding)/willkommen/actions.ts`):
  - `bestaetigeRegelnAction()` – schreibt `regeln` mit `REGELN_VERSION` vom Server.
  - `schliesseAbAction()` – schreibt `abschluss` und ruft danach `mark_release_seen(APP_VERSION)` auf.
  - `neuerungGesehenAction()` – schreibt `neuerung`.
  Alle Actions setzen `employee_id` aus dem Server-Kontext, nie vom Client, und nutzen `upsert … ignoreDuplicates`
  (doppelt = ok, kein Update nötig). Für Tests liegt die Kernlogik in einer injizierbaren Funktion
  `lib/onboarding/bestaetigen.ts`.
- Registrierung und Self-Provisioning legen Mitarbeiter mit Rolle `mitarbeiter` und ohne Zeilen an, also gilt
  `pflicht` automatisch. Das prüfe ich im Code und mit einem Test der Statusfunktion.

## 5. Konto

- `app/(app)/konto/onboarding/page.tsx`: Kapitelliste (Intro, Firma, Grundregeln, eigene Bereiche – Admin/CEO
  alle –, Schlutte), jedes Kapitel öffnet den Viewer ohne Bestätigungsfolie. Dazu die eigenen Bestätigungen
  (Teil, Version, Datum TT.MM.JJJJ) und die Liste `REGELN_NEUERUNGEN`.
- Links aus `/konto` und aus dem Avatar-Menü (`ShellHeader.tsx`, unter „Mein Konto“: „Onboarding & Regeln“).

## 6. Admin

- `EmployeeForm.tsx`: Checkbox-Gruppe „Bereiche“ (Büro, Vertrieb, Werkstatt, Montage). Sie hängt an
  `lib/data/employees.ts`: Die Spalte `bereiche` wird gelesen und geschrieben, mit dem gleichen Fallback wie bei
  `app_access`, falls die Spalte fehlt. Die Actions nutzen den vorhandenen Admin-Guard; die Datenbank sichert
  zusätzlich per Trigger und RLS.
- Mitarbeiterliste: eine Abfrage aller Bestätigungen (RLS: Admin/CEO), Chips „Onboarding offen“ /
  „Onboarding TT.MM.JJJJ“ / „Neuerung offen“, Hinweis „Bereich fehlt“ bei aktiven Mitarbeitern ohne Bereich.
  Admin/CEO-Zeilen bekommen kein Chip.

## 7. Neuerungen

- `components/onboarding/NeuerungenPopup.tsx` (Stil wie ReleasePopup, `useSyncExternalStore` statt `document`
  im Render, siehe Lesson). `AppShell` zeigt bei Status `neuerung` dieses Popup **statt** des Release-Popups.
  „Gesehen“ → `neuerungGesehenAction`. Ohne Klick kommt es beim nächsten Seitenaufruf wieder (keine Sperre).
- Neue Mitarbeiter bestätigen direkt `REGELN_VERSION`, sehen also nie Neuerungen.

## 8. Kapitel 3 – Schlutte

- Texte aus `hint` in `lib/apps.ts` und den Docs (`ABNAHME.md`, `URLAUB.md`, `AUSLAGEN-SETUP.md`, `VISITENKARTEN.md`, `ZUGAENGE.md`).
  Live-Apps: Werkstatt, Abnahme, Warenbestand, Bestellliste, Vorlagen, Auslagen, Urlaub, Gerda, PandaCAD,
  Visitenkarten (nur Admin/CEO, `adminOnly`). Projekte ist nicht live und kommt deshalb nicht vor.
- Ich lege die Folien für Kapitel 3 dir beim Bauen (Schritt 2) zur Durchsicht vor; sie sind nicht Teil dieses Entwurfs.

## 9. Tests

- `lib/onboarding/register.test.ts`: jede Folie gültig, kein leerer Punkt, ≤ 6 je Spalte, `APP_FOLIEN` nur mit
  existierenden und live `AppKey`s, jeder Bereich hat Folien, Bild-Pfade unter `/onboarding/` existieren.
- `index.test.ts`: Filter nach Bereichen und Apps, ohne Bereich entfällt Kapitel 2 und die Bestätigung hängt
  an Kapitel 1; Statusfälle laut Auftrag (+ CEO, + neue Version ohne Neuerung).
- `bestaetigen.test.ts` (injizierter DB-Stub): Version kommt vom Server, eine fremde `employee_id` wird abgelehnt
  (die RLS-Policy wird zusätzlich per SQL im Bericht als Prüf-Query mitgeliefert), Duplikat ohne Fehler.
- `sperre.test.ts`: reine Funktion `mussZumOnboarding(role, employee, status)` + Routen-Struktur (siehe 4).
- `lib/news/praesentationen.test.ts` bleibt grün; nach jedem Schritt `npm test`, `npm run lint`, `npx tsc --noEmit`.

## 10. Schritte und Commits

(1) Migration + Datenzugriff · (2) Register + Inhalte · (3) Viewer + Spirit-Intro · (4) `/willkommen` + Sperre ·
(5) Konto · (6) Admin · (7) Neuerungen · (8) Doku (`docs/ONBOARDING.md`, DECISIONS.md, Changelog 1.23.0 mit
`mail`-Punkten, `lib/version.ts`). Vorher Backup der betroffenen Dateien nach `../Backup/onboarding-2026-12-15/`.
Nichts auf `main`, kein Deploy, keine Mails.

## 11. Risiken

1. **Aussperren**: Ein Fehler in der Statusabfrage würde alle sperren → fail-open bei DB-Fehlern; Admin/CEO nie gesperrt.
2. **Abnahme offline**: Monteure mit Tablet, die das Onboarding noch nicht gemacht haben, landen beim nächsten
   Online-Seitenaufruf auf `/willkommen`. Die offline gecachte Begehung (Service Worker) läuft weiter; lokale
   Protokolle gehen nicht verloren. Bitte die Monteure vorher informieren bzw. das Onboarding am Handy machen lassen.
3. **Alle Bestandsmitarbeiter** müssen beim nächsten Login durch (so gewollt). Wer noch keinen Bereich hat, sieht
   nur Kapitel 1 und 3 → vor dem Deploy Bereiche setzen, die Admin-Liste zeigt „Bereich fehlt“.
4. **Version 1.23.0**: Parallel offene Zweige (Urlaub-Kalender, Visitenkarten) könnten dieselbe Nummer nehmen; ich prüfe vor dem letzten Commit erneut `origin/main`.
5. **Screenshots für Kapitel 3** brauchen Beispieldaten hinter dem Login (siehe Frage unten).
6. **Canvas-Leistung** auf älteren Android-Handys → adaptive Partikelzahl, Standbild bei Reduced Motion.

## 12. Offene Fragen an dich

1. Die markierten Stellen [N], [?], [E] in `docs/ONBOARDING_FOLIEN.md`.
2. Screenshots der Apps (Kapitel 3) und Abnahme-Durchläufe: (a) ein Wegwerf-Gerüst unter `/p/onboarding-demo`,
   das die echten Komponenten mit Beispieldaten ohne Login rendert und vor dem Merge gelöscht wird (so steht es
   in den Lessons), oder (b) ein Test-Login auf `localhost` mit Beispieldaten, das du anlegst.
3. `FolieInhalt` aus dem `PraesentationViewer` herausziehen (empfohlen) – ok?
4. Soll die Bestätigungsfolie bei „Ich habe die Regeln gelesen und verstanden“ zusätzlich die Version zeigen (z. B. „Stand Dezember 2026“)?
