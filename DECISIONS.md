


# Schlutte — Designentscheidungen

Stand: 2026-05-26 (Skelett, Daten-Kapselung & Browser-Druck implementiert).

## Designvarianten aus dem Export

| Bereich              | Gewählt                       | Quelle im Export                              |
|----------------------|-------------------------------|-----------------------------------------------|
| Navigation / Shell   | **A — Topbar voll**           | `section-navigation.jsx` → `NavVariantA`      |
| Dashboard            | **A — Action-first**          | `section-dashboard.jsx` → `DashboardA`        |
| Kommissionsdetail    | **B — Tabelle, dicht**        | `section-commission.jsx` → `CommissionB`      |
| Laufzettel-Druck A4  | **wie Palette A** (Zahl dominant, Klassisch) | abgeleitet von `PrintPaletteA` |
| Paletten-Druck A4    | **A — Klassisch, Zahl dominant** | `section-print-palette.jsx` → `PrintPaletteA` |

## Architektur

- **GitHub** ist die Codebasis. **Vercel** deployed die Next.js-App.
- **Supabase** liefert die Live-Datenbank (Tabellen: `employees`, `commissions`, `documents`, `document_prints`).
- Keine Secrets im Repo. Konfiguration ausschließlich über Umgebungsvariablen
  (lokal `.env.local`, in Vercel über das Projekt-Setting).
- Keine lokalen Dateisystem-Abhängigkeiten — alles serverless-kompatibel.

## Daten

- **Datenzugriff nur über `lib/data/*`.** Pages und Komponenten fragen Supabase nicht direkt ab.
- **Supabase ist live angebunden.** Die Daten-Funktionen in `lib/data/commissions.ts` und `lib/data/documents.ts` lesen und schreiben live in die Supabase-Datenbank.
- **Keine Ersatzdaten (seit 1.28.0).** Fehler beim Laden werden geworfen und von `error.tsx` angezeigt, leere Tabellen zeigen einen leeren Zustand. Ändern und Löschen prüfen mit `.select("id")`, ob wirklich eine Zeile betroffen war: RLS meldet gesperrte Änderungen nicht als Fehler (`lib/data/db-ergebnis.ts`).
- **Write-Pfad-Konvention:** Mutationen laufen über Next.js Server Actions
  (`"use server"`) in Routen-nahen `actions.ts`-Dateien, die wiederum die Data-Schicht aufrufen, `revalidatePath` ausführen und bei Erfolg weiterleiten. Die Data-Schicht wirft typisierte Fehler, die von den Server Actions an die Formulare gereicht werden.

## Druck

- **Print zunächst über HTML/CSS und Browser-Druck** (`window.print()`).
- A4 Querformat via `@page { size: A4 landscape; margin: 0 }` und `@media print`.
- Eigene Route-Group `app/print/` mit eigenem Layout — kein Topbar, kein
  Theme-Switch, immer hell (`color-scheme: light`).
- Mehrfachdruck Palette: `idx von total` (z. B. 1/5 … 5/5), eine Seite pro Aufruf;
  Batch-Druck später durch parallele Renderings + `page-break-after: always`.
- **PDF-Archivierung kommt später** über Supabase Storage. Server-seitiges
  Rendering dann via Headless Chromium (Playwright) auf einem separaten Worker —
  Vercel-Functions kommen dafür nicht in Frage (binäre Abhängigkeiten,
  Laufzeitlimits).
- Kein QR-Code im MVP.

## Drucklayout-Regeln (verbindlich)

- Drucklayouts bleiben immer hell. Dark-Mode existiert nur in der App-UI.
- Kommissionsnummer ist visuell dominant (200 px Display, light weight).
- Brass-Akzent `#A6824A` nur für Eyebrows / Index, nie für Flächen.
- Hairlines statt Schatten. Scharfe Ecken.

## Supabase-Schema (Produktiv)

Die Tabellen wurden verifiziert und die Data-Schicht auf das reale Schema angepasst:

- `commissions`
  - `id` (uuid, Primary Key)
  - `commission_number` (text, 6 Ziffern)
  - `customer_name` (text)
  - `project_name` (text, optional)
  - `notes` (text, optional)
  - `created_by_initials` (text)
  - `created_at` (timestamptz)
  - `updated_at` (timestamptz)
- `documents`
  - `id` (uuid, Primary Key)
  - `commission_id` (uuid references commissions)
  - `document_type` (text: 'laufzettel' | 'palette')
  - `title` (text, z.B. "Laufzettel")
  - `form_data` (jsonb, strukturiert nach `LaufzettelFormData` / `PaletteFormData`)
  - `created_by_initials` (text)
  - `created_at` (timestamptz)
  - `updated_at` (timestamptz)
- `document_prints`
  - `id` (uuid, Primary Key)
  - `document_id` (uuid references documents)
  - `print_label` (text, z.B. "Palette 1 / 5")
  - `pdf_url` (text, optional)
  - `created_by_initials` (text)
  - `created_at` (timestamptz)
- `employees`
  - `id` (uuid, Primary Key)
  - `initials` (text)
  - `name` (text)
  - `is_admin` (boolean)
  - `is_active` (boolean)
  - `created_at` (timestamptz)

- **Druck-Protokollierung:** Jeder Druckauftrag (Einzelseite oder Bereich) wird in der Tabelle `document_prints` protokolliert (sofern Berechtigungen dies zulassen).
- **RLS aktiv:** MVP-Policies verlangen für Schreiboperationen einen angemeldeten Benutzer (authenticated). RLS-Fehlermeldungen werden an den Client als nutzerfreundliche Fehlermeldungen durchgereicht.
- **Dokumenten-Speicherung:** Dokumente (Laufzettel und Palettenbeschriftungen) werden live in der Tabelle `documents` in Supabase gespeichert.
- **Formulardaten (form_data):** Alle dokumentenspezifischen Felder werden als JSONB im Feld `form_data` abgelegt:
  - *Laufzettel:* `area`, `componentName`, `material`, `surface`, `note`, `employeeInitials`, `categories`
  - *Palette:* `objectName`, `dimensions`, `positionNumber`, `packageCount`, `shippingNote`, `employeeInitials`
- **Kommissionsdetailseite:** Die Detailseite (`/werkstatt/kommissionen/[nr]`, früher `/kommissionen/[nr]`) lädt alle zugehörigen Dokumente aus Supabase und stellt sie in den jeweiligen Tabellen bzw. Rastern dar.

## Authentifizierung & Berechtigungen

- **Supabase Auth** ist als MVP-Voraussetzung integriert, um die Authentifizierung auf Datenbank-Ebene für RLS (Row Level Security) bereitzustellen.
- **Rollen und Rechte im MVP:** Alle angemeldeten Benutzer (authenticated) besitzen die gleichen Rechte und können Kommissionen und Dokumente erstellen, bearbeiten und drucken.
- **Zukünftige Erweiterung:** Feingranulare Rollenrechte, Admin-Rechte (z. B. für das Verwalten von Vorlagen) sowie die Kopplung an das `employees`-Schema sind für spätere Versionen vorgesehen.

## Offen

- Format/Sequenz der Kommissionsnummer (aktuell 6-stellig `260050`; Jahres-Präfix?).
- Bucket-Namen für Supabase Storage (`documents`, ggf. `templates`).

## Meilenstein: Formulare & Print-Finalisierung (2026-05-26)

- **Printlayouts für Laufzettel und Palettenbeschriftung** sind voll funktionsfähig und als MVP-Kern im A4-Querformat implementiert.
- **Formulare zur Dokumenterstellung** (neue Kommission, Laufzettel und Paletten) sind als clientseitige Formulare mit Server-Actions (für Kommission) / Client-Zustand (für Dokumente) vorbereitet, um die spätere Supabase-Anbindung minimalinvasiv zu gestalten.
- **Dauerhafte Speicherung** und Authentifizierung erfolgen im nächsten Schritt über Supabase.
- **HTML/CSS-Browserdruck** bleibt der primäre MVP-Druckweg, da er sich nahtlos über `@media print` und `break-after` konfigurieren lässt.
- **PDF-Archivierung** wird nachgelagert über einen separaten Worker mit Supabase Storage angebunden.

## Meilenstein: Admin- & Interne Ergänzungen (2026-05-26)

### Mitarbeiter & Kürzel

- **Mitarbeiterverwaltung** erfolgt über die bestehende `employees`-Tabelle in Supabase.
- **Kürzel** sind 1–3 Zeichen, werden uppercase gespeichert, müssen eindeutig sein.
- **Inaktive Mitarbeiter** werden per `is_active = false` behandelt (Soft-Delete bevorzugt). Historische Dokumente behalten ihr Kürzel.
- **Echter DELETE** ist nur möglich, wenn kein Dokument oder Druckauftrag auf das Kürzel verweist. Sonst Fallback auf Soft-Delete.
- **Auth-Verknüpfung:** Die Supabase Auth-Registrierung (Auth Dashboard) ist separat von der `employees`-Tabelle. Die `employees.id` muss der Supabase Auth-User-UUID entsprechen, damit die Topbar-Verknüpfung funktioniert.
- **Schema-Erweiterung:** `email` und `updated_at` werden optional über die Migration `20260526_add_employee_fields.sql` ergänzt.

### Datumsausgabe

- **Alle sichtbaren Datumsangaben** erscheinen im Format `TT.MM.JJJJ`.
- Die zentrale Utility-Funktion `formatDate()` (in `lib/utils.ts`) ist der einzige Ort für Datumsformatierung.
- Optional: `formatDateTime()` → `TT.MM.JJJJ, HH:mm`.
- Supabase speichert und liefert weiterhin `timestamptz`.

### Begrüßung

- **Tageszeit-abhängige Begrüßung** auf dem Dashboard:
  - 05:00–10:59 → „Guten Morgen, Name."
  - 11:00–17:59 → „Guten Tag, Name."
  - 18:00–04:59 → „Guten Abend, Name."
- **Geburtstag** (1.29.0): Am eigenen Geburtstag „Alles Gute zum Geburtstag, Name!“ plus Show (seit 1.30.0 `Geburtstagsshow.tsx`: einmal je Öffnen der Webseite, danach Knopf „Nochmal ansehen“). Die Liste `birthdays` ist nicht mit `employees` verknüpft; Abgleich über Vorname/Rufname in `lib/geburtstag.ts`. Neue Rufnamen dort ergänzen oder in der Liste den Vornamen aus dem Mitarbeiter-Eintrag verwenden.
- Fallback: „Willkommen in Schlutte." wenn kein Name verfügbar.
- Name wird aus `employees.name`, dann `employees.initials`, dann `email`-Prefix ermittelt.
- Logik in `getGreeting()` in `lib/utils.ts`.

### Versionierung

- **Zentrale Version** in `lib/version.ts` als `APP_VERSION`-Konstante.
- Wird neben dem Logo in der Topbar (BrandMark) angezeigt.
- Im Drucklayout ausgeblendet (`@media print { .grb-brand-version { display: none } }`).
- Auf der Feedback-Seite als „aktuell"-Badge beim Changelog-Eintrag sichtbar.

### Feedback

- **Feedback** wird in der Supabase-Tabelle `feedback` gespeichert.
- **Status-Werte:** `offen`, `beantwortet`, `erledigt`.
- **RLS:** Alle authenticated users dürfen Feedback erstellen, lesen und Status ändern (MVP — später auf Admin einschränken).
- **Antwort-Felder:** `response_text`, `response_by_initials`, `response_at`.
- Kein Service-Role-Key im Frontend. Kein Webhook. Nur direkte Supabase-Datenbankoperationen.
- **Floating-Button „Feedback an Eddy"** in der App-Shell (unten rechts, fixiert). Nicht auf Druckseiten.

### Changelog

- **Statisch gepflegt** in `lib/changelog.ts` — kein Datenbank-Eintrag nötig.
- Neue Einträge oben einfügen (neueste zuerst).
- Auf der Feedback-Seite als „Update-Info"-Abschnitt sichtbar.

### SQL-Migrationen

- `supabase/migrations/20260526_add_employee_fields.sql` — manuell im Supabase SQL-Editor ausführen.
- `supabase/migrations/20260526_create_feedback_table.sql` — manuell im Supabase SQL-Editor ausführen.

## Auftragsoberfläche (Muster) — Imposition A4 quer (2026-11-17)

- **Neuer `document_type`:** `oberflaeche`. Ein Dokument = ein Inhalt, `labelCount` identische Kopien (Integer ≥ 1, Pflicht). `form_data` nach `OberflaecheFormData`.
- **Label:** exakt A5 hochkant (148 × 210 mm), Komponente `components/print/OberflaecheLabel.tsx`. Lange Texte über `FitText`, Rahmen `overflow: hidden`. Nur 100 % Schwarz, Hairlines, scharfe Ecken (wie Palette).
- **Imposition:** Ausgabe immer auf A4 quer (297 × 210 mm), je Blatt zwei A5-Labels nebeneinander, 100 % Größe, keine Skalierung. Gerade Anzahl: alle Blätter voll. Ungerade Anzahl: letztes Blatt nur links. 1 → 1 Blatt, 3 → 2 Blätter, 5 → 3 Blätter.
- **Warum kein globales `@page`:** Das globale `@page { size: A4 landscape }` in `styles/print.css` gilt ohnehin für alle Vorlagen; die neue Vorlage nutzt eigene Klassen (`.imposition-sheet`, `.imposition-slot`) ohne Padding. `.print-sheet` (Palette/Laufzettel) bleibt unverändert.
- **Schnittmarken:** je 1 cm lang, 1 pt breit, oben und unten auf der Mittellinie (148,5 mm) jedes Blatts, **4 mm vom Papierrand nach innen versetzt**, weil Drucker meist ~4 mm Rand nicht bedrucken.
- **Datenbank:** `documents_document_type_check` war ein Check-Constraint (`laufzettel`, `palette`). Migration `supabase/migrations/20261117_documents_add_oberflaeche.sql` muss manuell im SQL-Editor ausgeführt werden. Ohne sie schlägt das Speichern fehl (verständliche Fehlermeldung).
- **Zählung je Kommission:** `getDocumentCountsByCommission` zählt `oberflaeche` getrennt (vorher wäre alles Nicht-Palette als Laufzettel gezählt worden).
- **Zuordnung zur App „Druckvorlagen Büro/Personal“ (Kachel 03, App-Key `personal`):** Die Auftragsoberfläche gehört nicht zur Werkstatt. Eigene Routen `/personal` (Startseite), `/personal/oberflaeche` (Kommission wählen), `/personal/oberflaeche/[nr]/neu` und `…/[nr]/[id]/bearbeiten`, Druck unter `/print-personal/oberflaeche/document/[id]` mit eigenem Layout und Zugriffsschutz `requireAppAccess("personal")`. Aus Werkstatt-Dashboard, Dokumenttyp-Auswahl und Vorlagenliste ist sie entfernt. Die Kommissionsseite zeigt die Dokumente weiter und verlinkt in die Personal-Routen.


## Auftragsoberfläche: Archiv, Kopieren, Sammeldruck (Version 1.20.0, 2026-12-14)

- **Archiv je Kommission:** `/personal/oberflaeche/[nr]` listet alle `oberflaeche`-Dokumente der Kommission (neueste zuerst) mit Mini-Vorschau (dieselbe `OberflaecheLabel`-Komponente, verkleinert) und Druckhistorie aus `document_prints`. Die Kommissionsauswahl führt dorthin (`CommissionSelect` mit `formSuffix=""`), nicht mehr direkt ins Formular.
- **Kopieren = neues Dokument:** `…/[nr]/neu?von=<id>` füllt das Formular mit dem Inhalt des Originals; Datum leer, Mitarbeiter = angemeldete Person. Gespeichert wird immer ein neues Dokument, das Original bleibt unverändert. Kein serverseitiges „Duplizieren“ ohne Formular, weil eine Kopie fast immer angepasst wird (z. B. andere Position).
- **Sammeldruck ohne neue Tabelle:** Die Auswahl lebt nur im Browser und geht als URL an `/print-personal/oberflaeche/auswahl?l=<id>:<anzahl>,…`. Die Labels laufen fortlaufend über die Blätter (2 je A4 quer, Imposition wie bisher), auch über Dokumentgrenzen hinweg; ungerade Summe → letztes Blatt nur links. Reihenfolge = Reihenfolge im Archiv. Anzahl je Auswahl 1–200, Vorgabe = gespeicherte `labelCount`. Jeder Druck wird je Dokument in `document_prints` protokolliert. Keine Migration.
- **„Nur speichern“:** zweiter Knopf im Formular, legt das Label ins Archiv statt sofort zu drucken (für „später gemeinsam drucken“).
- **`OberflaecheSheets`** nimmt jetzt eine Label-Liste (`labels`) statt eines Dokuments; `labelsForDocument()` erzeugt die Liste für den Einzeldruck.

## Navigation, Layout und Modulstruktur (Version 0.3.0)

- **Ein Rahmen für alle Seiten:** `components/shell/AppShell.tsx` im Layout der Route Group `app/(app)`. Zeile 1 überall gleich: Logo (→ `/`), App-Wechsler, Breadcrumb, Feedback-Icon, Avatar-Menü (Mein Konto, Passwort ändern, Admin nur CEO/Admin, Design, App installieren, Abmelden). Zeile 2: Tabs der aktuellen App, mobil (< 768 px) als Tab-Leiste unten. Keine Suche, bis es eine globale Suche gibt.
- **Benutzerdaten serverseitig:** Name, Kürzel, Rolle und freigeschaltete Apps lädt das Layout über `getCurrentUserContext()` und übergibt sie als Props. Das Self-Provisioning des Mitarbeiter-Eintrags steckt dort ebenfalls (`lib/auth/provision.ts`).
- **Eine Quelle:** `lib/apps.ts` (App-Register) liefert Startseite, Wechsler und Tabs (`href`, `group`, `icon`, `nav`). Admin-Tabs: `ADMIN_NAV`. `AppKey`s sind unverändert (`employees.app_access`, RLS `has_app_access`).
- **Alles liegt in der Schlutte:** keine externen Kacheln mehr. `warenbestand` hat die interne Route `/warenbestand` (Umzugshinweis mit Weiterleitung auf die bisherige App, bis der Warenbestand portiert ist).
- **Routen:** `/` Startseite (vorher `/start`), `/werkstatt/...` (Dashboard, Kommissionen, Archiv, Dokument erstellen), `/admin/...` (Mitarbeiter, Zugänge, Feedback-Eingang; Layout mit `hasAdminRights`), `/feedback` bleibt das Formular für alle. `/personal`, `/auslagen`, `/bestellliste`, `/pandacad`, `/gerda`, `/print/*` unverändert; `/print/*` ohne Shell. `/vorlagen` entfernt.
- **Redirects:** alte URLs leiten per 301 in `next.config.ts` (`redirects()`) um: `/start`, `/kommissionen/*`, `/archiv/*`, `/dokument-erstellen/*`, `/mitarbeiter/*`, `/mitarbeiter/zugaenge`, `/vorlagen`.
- **Zugriff:** `requireAppAccess(key)` in jedem App-Layout (neu auch Werkstatt und Warenbestand); RLS unverändert. `/` verlangt nur Anmeldung, keine App-Freischaltung.
- **Gerda:** läuft im Rahmen; Gerdas eigene Ansichts-Tabs (Personen) bleiben als zweite Leiste unter der Shell, Logo und „Zurück zum Intranet“ entfallen. Gerda-CSS ist auf `.gerda-root` begrenzt.


## Schlutte als Handy-App (Version 0.4.0)

- **Eine App, ein Manifest:** `public/schlutte.webmanifest` mit `start_url: "/"`, `id` bleibt `"/start"` (sonst gilt es auf Android als neue App). `auslagen.webmanifest` und die Beleg-Icons sind entfernt; Auslagen ist Teil der Schlutte.
- **Icons:** eigenes g-Zeichen aus dem Schlutte-Logo auf dunklem Grund (`public/icons/schlutte-{180,192,512,maskable-512}.png`), Quelle als SVG in `docs/icon-entwurf/`.
- **Einrichtung gerätespezifisch** (`lib/install.ts`, `components/install/*`): iOS Safari, iOS anderer Browser (Hinweis „In Safari öffnen“), Android (`beforeinstallprompt`, sonst ⋮-Anleitung), Desktop (QR-Code). Das Sheet liegt einmal in der `AppShell` und wird per Ereignis geöffnet, weil das Avatar-Menü bei Klick außerhalb schließt. Am Desktop ist es eine zentrierte Karte statt eines Popovers im Menü.
- **Öffentlich:** `/app` (in `proxy.ts` freigegeben, ohne Shell); der QR-Code zeigt auf `<APP_URL>/app`. App-URL aus `NEXT_PUBLIC_APP_URL`, Fallback aktuelle Origin.
- **Hinweis-Streifen:** nur Handy, nicht installiert, nicht auf `/login` und `/print*`; nach „×“ 30 Tage Ruhe (`localStorage`).
- **Kein Service Worker, kein Offline-Modus:** iOS braucht keinen für den Home-Bildschirm; Daten müssen aktuell sein.
- **Mobil-Layout:** `styles/mobile.css` (unter 768 px) überschreibt Inline-Maße gezielt per `!important`; Hilfsklassen `m-page`, `m-hero`, `m-grid-1`, `m-krow`. Gerda-Anpassungen nur in `gerda.css` unter `.gerda-root`.
- **Gerda-HTTP-500:** `localStorage` im `useState`-Initialisierer von `TaskBoard` lief beim Server-Rendering; jetzt erst nach dem Mount.



## Modul Abnahme: Abnahmeprotokoll und Regiebericht (Version 1.1.0, 2026-11-20)

- **Neue App `abnahme`** (Gruppe „Werkstatt und Lager“, Route `/abnahme`, `requireAppAccess("abnahme")`, RLS über `has_app_access('abnahme')`). Migration `20261120_abnahme.sql` wird manuell im SQL-Editor ausgeführt. Bestehende Mitarbeiter bekommen den Zugang nicht automatisch.
- **Live-Schema statt `schema.sql`:** `commissions` hat live `commission_number`, `customer_name`, `project_name` (die Schema-Datei mit `nr`/`client` ist veraltet). Die Abnahme speichert `commission_id` (FK) plus kopiert `kommission_nr`/`kunde` ins Protokoll; Kunde bleibt editierbar (Profacto schneidet ab).
- **Neue Libraries:** `pdfjs-dist` (einzige Möglichkeit, Text mit Position und Schrift aus dem PDF zu lesen; nur auf der Import-Seite per dynamischem Import) und `idb` (dünner IndexedDB-Wrapper). Kein Resend-SDK (ein `fetch`), kein Workbox (Service Worker ca. 100 Zeilen), keine Signatur-Library (eigenes Canvas).
- **Offline nur für `/abnahme`:** Service Worker `public/sw-abnahme.js` mit Scope `/abnahme/`; alles andere bleibt online-only (Entscheidung „Kein Service Worker“ aus Version 0.4.0 gilt für den Rest weiter). Eine einzige Client-Seite `/abnahme/begehung` bedient Begehung **und** Regiebericht (Navigation per URL-Hash, Daten aus IndexedDB); sie enthält keine nutzerbezogenen Props, damit der Cache keine fremden Daten ausliefert.
- **Sync statt Konfliktauflösung:** ein Dokument ist nur auf einem Gerät „ausgecheckt“ (RPC `abnahme_checkout`), Client-UUIDs, Upsert, `rev`-Prüfung. Abgeschlossene Dokumente sind per Trigger gesperrt; Änderungen nur über einen Nachtrag (neue Version, alte bleibt erhalten).
- **PDF im Browser** (pdf-lib), damit es offline entsteht; Schlussunterschriften und Statuswechsel werden erst nach dem Hochladen von PDF und Bildern gesetzt.
- **Mail zentral** in `lib/mail/send.ts` (Resend, Env `RESEND_API_KEY`, `MAIL_FROM`, `MAIL_COPY_TO`); `lib/urlaub/notify.ts` kann sie wiederverwenden (noch nicht verdrahtet). Offline ausgelöster Versand wird vorgemerkt und nach dem Sync verschickt; automatischer Versand ist idempotent über einen Schlüssel je Dokumentversion.
- **Parser-Fixture nur lokal:** Die Beispiel-PDF (Kundendaten) liegt in `lib/abnahme/parser/__fixtures__/` und steht in `.gitignore`; ohne Datei werden diese Tests übersprungen.
- Details und Betrieb: `docs/ABNAHME.md`.

## Abnahme-Redesign „Dokument“ (Version 1.1.1, 2026-11-20)

- **Seitenleiste statt Tab-Zeile** nur für Apps mit `sideNav: true` in `lib/apps.ts` (bisher nur Abnahme). `SubNav` blendet dort ab 768 px die Tab-Zeile aus; mobil bleibt die Tab-Leiste unten. In `/abnahme/begehung` und unter 1100 px ist die Leiste schmal (nur Nummern).
- **Logos:** App = g-Signet mit Kreis (`public/brand/grabner-g.svg`, aus `GD/001_Grabner Logo/cleanes logo/cleanes_g_kreis_in_black.ai`). Offizielle PDFs = Grabner-Design-Logo als Vektorpfade (`lib/abnahme/pdf/logo.ts`, Quelle `public/brand/grabner-logo.svg`), kein PNG-Rendering mehr nötig.
- **IBM Plex Mono nicht im PDF:** Die Mono-TTFs in `public/fonts` lassen sich mit `@pdf-lib/fontkit` nicht einbetten („Trying to access beyond buffer length“, Fehler erst bei `save()`). Zahlen im PDF daher in Plex Sans; `Fonts.mono` zeigt auf Regular.
- **PDF-Farben** aus `tokens.css` (`lib/abnahme/pdf/common.ts`): Mangel = Ochsenblut `#8C3A2E`, Akzent = Messing, Haarlinien = Sand.
- Entwurf: Design-Canvas „Schlutte Abnahme – Redesign“ (Zeile „Final“). Backup der vorherigen Dateien: `../Backup/abnahme-redesign-2026-11-20/`.
- **Löschen (Abnahme):** über Server Action mit Service-Role-Client, weil der DB-Trigger das Löschen abgeschlossener Protokolle für normale Nutzer sperrt; die Berechtigung prüft die Action (abgeschlossen = nur CEO/Admin). Nachträge werden mit gelöscht (`parent_id` ist `restrict`). Dateien bleiben erhalten, solange ein verbleibendes Protokoll darauf verweist (Nachträge zeigen auf Bilder der Vorversion). Der Sync legt ein serverseitig gelöschtes Protokoll nicht neu an (HTTP 410).
- **Navigation der Abnahme** ist ab 768 px ein-/ausblendbar (localStorage `abnahme-nav-aus`).

## Abnahme: manuell anlegen, ohne Kommission, Protokoll-Vorlagen (Version 1.2.0, 2026-11-25)

- **Migration `20261125_abnahme_manuell.sql`** (manuell ausführen): `abnahme_protokolle.kommission_nr` nullable (Check: nicht leer, und ohne Nummer keine `commission_id`), neue Spalte `quelle` (`profacto`/`manuell`/`vorlage`, Bestand = `profacto`), neue Tabelle `abnahme_protokoll_vorlagen` mit RLS wie `abnahme_vorlagen`. Der Regiebericht bleibt bei Pflicht-Kommission.
- **„Ohne Kommission“ = leerer String im Modell, `NULL` in der DB** (`mapping.ts` bildet beides ab). Dadurch bleiben Typen und IndexedDB-Altbestand gültig; Anzeige über `kommissionAnzeige()`, Dateiname `Abnahme_ohne-Kommission_…`.
- **Eine Server-Action `legeProtokollAn`** für Import und manuell (Modus bestehend/neu/ohne). Der Server prüft mit derselben Funktion wie der Browser (`validiereNeuesProtokoll`), schlägt „bestehend“ selbst nach und legt „neu“ erst beim Speichern an (Nummer muss frei sein).
- **`quelle` setzt nur der Server** (beim Anlegen); der Sync verwirft sie, damit ein älteres Tablet-Dokument ohne dieses Feld sie nicht auf `profacto` zurücksetzt.
- **Nachträgliche Kommissions-Zuordnung** nur online, nicht abgeschlossen und nicht ausgecheckt (sonst überschriebe der nächste Tablet-Sync sie).
- **Protokoll-Vorlagen als `jsonb`** (immer als Ganzes geladen, nie inhaltlich abgefragt, wie `abnahme_vorlagen.punkte`). Verweis auf die Möbeltyp-Vorlage per ID ohne Fremdschlüssel; beim Einfügen fehlende/inaktive Vorlagen → Hinweis, Position ohne diese Prüfpunkte. Einfügen führt Räume gleichen Namens zusammen, vergibt neue IDs und hängt Positionen an.
- **Entwurf des manuellen Editors in localStorage** (reiner Text, Schlüssel je Mitarbeiter), nicht IndexedDB: keine Blobs, einfacher; die IndexedDB bleibt der Begehung vorbehalten.
- **`StrukturEditor`** (Räume/Positionen/Prüfpunkte) ist gemeinsam für Import und manuellen Editor; im Import lassen sich Prüfpunkte dadurch jetzt auch umbenennen und löschen.
- Keine neuen Libraries. Nicht gebaut (Optionen): Anlegen offline auf dem Tablet, Regiebericht mit derselben Auswahl inkl. „ohne Kommission“.

## Abnahme: Abgleich statt Auschecken, Mitarbeiter wählbar (Version 1.3.0, 2026-11-26)

- **Kein Checkout mehr für Abnahmeprotokolle.** Mehrere Geräte und das Büro dürfen parallel arbeiten; der Server prüft beim Sync die Version (`rev`) und gibt bei Abweichung seinen Stand zurück (HTTP 409 mit `konflikt`), statt zu überschreiben. Der Regiebericht behält den Checkout (eigener Aufwand für einen Abgleich seiner Zeilen).
- **Drei-Wege-Abgleich im Browser** (`lib/abnahme/abgleich.ts`, rein und getestet): Das Gerät speichert beim Laden/Sync den letzten gemeinsamen Stand (`basis`, IndexedDB-Feld, kein Schema-Bump). Unterschiede zwischen Tablet- und Server-Stand werden je Eintrag (Kopffeld, Raum, Position, Prüfpunkt, Mangel, Foto, Unterschrift) aufgelistet und der Herkunft zugeordnet; der Nutzer wählt je Eintrag eine Seite (hinzufügen/ersetzen/löschen ergibt sich daraus). Ohne Basis (ältere Kopie) gilt jeder Unterschied als Konflikt. Bezüge werden bereinigt (Mangel ohne Position entfällt usw.).
- **Beide Stände archivieren:** Tabelle `abnahme_staende` (Migration `20261126_abnahme_abgleich.sql`) bekommt Tablet- und Server-Stand vor dem Abgleich als `jsonb`, geschrieben vom Sync-Endpunkt zusammen mit dem Ergebnis; Anzeige und JSON-Download auf der Protokollseite.
- **Serverseitige Änderungen erhöhen `rev`** (Kommission zuordnen, Mitarbeiter ändern), damit ein Tablet sie beim nächsten Sync im Abgleich sieht.
- **Bereits abgeschlossene Tablet-Stände** (PDF schon erzeugt) werden nur als Ganzes übernommen.
- **Restrisiko:** Zwischen Versionsprüfung und Schreiben im Sync-Endpunkt liegt kein atomarer Schritt; bei exakt gleichzeitigem Sync zweier Geräte gewinnt das spätere (der frühere Stand liegt dann nur im Archiv, wenn vorher abgeglichen wurde).

## Abnahme: überall kein Checkout, Regiebericht löschen (Version 1.4.0, 2026-11-26)

- **Auch der Regiebericht ohne Checkout**, mit demselben Abgleich (`lib/abnahme/regie-abgleich.ts`: Kopffelder, Arbeitszeilen je ID, Kundenunterschrift) und eigenem Archiv `abnahme_regie_staende` (Migration `20261127_abnahme_regie_abgleich.sql`). Der Dialog ist für beide Dokumenttypen derselbe.
- **Checkout-Reste entfernt:** Route `/api/abnahme/freigeben`, Aktion „Gerät freigeben“ und die Schreibzugriffe auf `checkout_*` im Sync. Die SQL-Funktionen `abnahme_checkout`/`abnahme_release` und die Spalten bleiben (additiv, keine Datenänderung), sind aber ungenutzt.
- **Regiebericht löschen** über Server Action mit Service-Role-Client (der Trigger sperrt das Löschen abgeschlossener Berichte für normale Nutzer); Berechtigung wie beim Protokoll: nicht abgeschlossen = jeder mit Zugang, abgeschlossen = nur CEO/Admin. Sync legt einen serverseitig gelöschten Bericht nicht neu an (HTTP 410, bestand schon).

## Abnahme: Objektfotos, Raum in der Begehung bearbeiten (Version 1.5.0, 2026-11-26)

- **Objektfotos als eigene Tabelle** `abnahme_objektfotos` (Foto an der Position, nicht an einem Mangel; Migration `20261128_abnahme_objektfotos.sql`, gesperrt nach Abschluss über denselben Trigger wie die übrigen Kindtabellen). `ProtokollDoc.objektFotos` ist optional, damit lokale Dokumente aus früheren Versionen weiter gelesen werden. Bilder laufen über denselben Blob-/Upload-Weg wie Mangelfotos (Pfad `…/fotos/<id>.jpg`).
- **Foto bei i. O. ist optional** (Hinweis an der Position, kein Hindernis beim Abschluss). Falls es Pflicht werden soll, wäre das eine zusätzliche Bedingung in `kannAbschliessen`.
- **Raum löschen in der Begehung** nimmt Positionen (auch ausgeblendete), Mängel, Fotos, Objektfotos und Unterschriften mit; der Sync löscht die Zeilen serverseitig, im Abgleich erscheint es als „löschen“.
- **Klassenname `abn-weg` doppelt belegt** (Auswahlkarten „Neues Protokoll“ und Entfernen-Symbol): Karten heißen jetzt `abn-weg-karte`.


## Abnahme: Online-Link, Foto-Originale, HTML-Mail (Version 1.7.0, 2026-11-27)

- **Token auf dem Gerät erzeugt** (`lib/abnahme/public-token.ts`, 24 Zufallsbytes = 192 Bit, base64url, 32 Zeichen): das PDF entsteht offline und braucht den Link sofort. Der Server prüft Format (`^[A-Za-z0-9_-]{32,64}$`, auch als CHECK in der Datenbank) und Eindeutigkeit (HTTP 409 bei Dublette). Jede Version (Nachtrag) bekommt einen eigenen Token (`erzeugeNachtrag` setzt ihn zurück); die Seite zeigt nur diese Version.
- **Basis-URL als Umgebungsvariable** `NEXT_PUBLIC_PUBLIC_BASE_URL` (Standard `https://intern.grabner.design`, bis 1.15.1 `https://schlutte.vercel.app`; nie localhost), damit später eine eigene Domain mit Weiterleitung möglich ist. Die URL wird beim Erzeugen ins PDF/den QR geschrieben; ein späterer Domainwechsel braucht daher eine Weiterleitung der alten Domain (oder „PDF neu erzeugen“).
- **Sperr-Trigger: Ausnahme nur für `public_*`** (zusätzlich zu `pdf_path`, Adressen, technischen Feldern). Die Foto-Tabellen bleiben gesperrt: die Pfade der nach dem Abschluss hochgeladenen Originale trägt `/api/abnahme/original` per Service-Role ein (fester Pfad, Zugriffsprüfung, Datei muss im Storage liegen, ändert nur `path_original`). Der Sync schreibt `path_original`/`path_thumb` nie mit `null` über einen vorhandenen Wert.
- **Foto-Varianten:** `path` (1600 px) bleibt für PDF und Begehung und ist überall der Fallback (alte Fotos wie Wagener); `path_thumb` (600 px) für das Raster, `path_original` (JPEG unverändert, sonst JPEG in voller Auflösung, max. ~16 MP wegen iOS-Canvas) für die Lightbox. Originale laden erst nach Daten/PDF/Varianten, einzeln und abbruchsicher; lokal werden sie nach dem Upload freigegeben. „Vom Gerät entfernen“ ist gesperrt, solange Originale offen sind. Schätzung: 12-MP-Foto ca. 2,5–4 MB, 1600 px ca. 0,3–0,5 MB, Vorschau ca. 60 KB.
- **Öffentliche Seite** `/p/<token>`: serverseitig, Service-Role, nur über den Token (`public_aktiv`, Status abgeschlossen); unbekannt/deaktiviert/ungültig = dieselbe neutrale 404. Bilder über Signed URLs (1 h, bei jedem Aufruf neu), Bucket bleibt privat. `noindex`, `Referrer-Policy: no-referrer`, `no-store`, kein Session-Zugriff im Proxy, kein Tracking. Datenmodell der Seite (`public-view.ts`) enthält keine Mitarbeiter-IDs, E-Mail-Adressen oder Speicherpfade.
- **Rate-Limit nur best effort:** 30 ungültige Aufrufe je IP und 10 Minuten im Instanzspeicher (keine neue Infrastruktur). Auf Vercel gilt er je Instanz; der eigentliche Schutz ist der 192-Bit-Token. Zusätzlich empfohlen: Vercel-Firewall-Regel „Rate Limit“ auf `/p/*`.
- **Lightbox: PhotoSwipe 5** (MIT, ca. 20 KB gzip, nur auf der öffentlichen Seite per dynamischem Import) statt Eigenbau: Pinch, Doppeltipp, Mausrad, Verschieben, Wischen, Pfeiltasten, Esc und Zähler sind erprobt, auf iOS-Touch ist das sonst fehleranfällig. Zwei Galerien (Mängelfotos, Objektfotos) mit eigenem Zähler. Vor dem Laden der Lightbox öffnet ein Tipp das Bild direkt (Progressive Enhancement).
- **Schrift:** Die Seite nutzt die Tokens aus `tokens.css` (IBM Plex Sans), wie der Rest der Schlutte; Dunkelmodus folgt der Systemeinstellung des Geräts.
- **QR im PDF:** `qrcode` (statisch im Chunk des PDF-Generators, damit es mit der Begehungs-Shell offline verfügbar ist), PNG 28 mm, Ruhezone ≥ 8 pt, Link als Klartext und Link-Annotation. Kein Kurzlink in der Fußzeile.
- **PDF neu erzeugen** (CEO/Admin): im Browser aus dem Serverstand mit dem vorhandenen Generator; neues PDF unter neuem Namen (`abnahme-<Zeitstempel>.pdf`), `pdf_path` wird ersetzt, das alte PDF bleibt liegen und steht in `abnahme_pdf_historie`.
- **Mail:** `MAIL_REDIRECT_TO` leitet alle Mails um (kein BCC, Betreff `[TEST → Empfänger]`, Vermerk im Versandprotokoll). Automatischer Versand (`abschluss:…`), der einmal „nicht konfiguriert“ scheiterte, wird nie automatisch nachgeholt (Server verwirft, Tablet entfernt die Vormerkung); „Erneut senden“ (`manuell:…`/ohne Schlüssel) bleibt möglich. Die Kontaktzeile kommt aus `MAIL_CONTACT`. Logo als PNG (`public/brand/grabner-logo-mail.png`), weil SVG in Outlook/Gmail nicht zuverlässig geht.


## Abnahme: Raum-Sprung, Etagen, „fehlt“, PDF-Vorschau, Dunkelmodus, eine Unterschrift (Version 1.8.0, 2026-11-30)

- **Raum-Sprung:** Ursache war ein veralteter Wisch-Startpunkt (kein Reset bei `pointercancel`, Abbruch in `onPointerDown` ohne Reset). Fix: Reset vor jedem Early-Return, `pointercancel`/`pointerleave`, Abgleich der `pointerId`, kein Wischen bei offenem Dialog. Zweite Ursache: Adressierung über den Index. Jetzt `#raum-<raumId>`; alte Index-Hashes werden gelesen und umgeschrieben. Auswertung in `lib/abnahme/ansicht.ts`, getestet.
- **Etagen:** reine Funktion `raeumeNachEtage` (Etage getrimmt, Groß-/Kleinschreibung zusammengeführt, Reihenfolge = erstes Vorkommen nach `sort`, ohne Etage am Ende). „Nächster Raum“ und Wischen folgen dieser Reihenfolge (`raumReihenfolge`). Nur Begehung; PDF/Online/Editor behalten die Dokumentreihenfolge.
- **Status „fehlt“:** Rangfolge in `positionStatus`: **fehlt > Mangel > offen > nicht prüfbar > i. O.** („fehlt“ ist die stärkere Aussage). „fehlt“ nutzt denselben Datensatz wie ein Mangel (`abnahme_maengel`: Bemerkung, Frist, Fotos), die Art ergibt sich aus dem Status der Position/des Prüfpunkts (`mangelArt`), keine neue Tabelle/Spalte. Weil die Datenbank einen nicht-leeren Mangeltext verlangt (`length(btrim(text)) > 0`), wird bei „fehlt“ ohne Bemerkung der Text „Fehlt“ bzw. „Missing“ gespeichert; die UI blendet diesen Standardtext aus. „fehlt“ blockiert den Abschluss nicht und zählt als geprüft. Migration weitet nur die CHECK-Constraints von `abnahme_positionen.status` und `abnahme_pruefpunkte.status`; Trigger, RLS und Funktionen prüfen den Positionsstatus nicht (geprüft). Rollback wandelt „fehlt“ zurück in „mangel“.
- **PDF-Vorschau:** pdf.js Legacy-Build (ältere iPads), Worker lokal in `public/pdfjs/` statt aus `node_modules`-Hash-URL, damit der Service Worker ihn zuverlässig vorhalten kann; Test prüft Version und Bytes gegen `node_modules`. Seiten werden lazy gerendert (Pixel-Budget 16 MP gegen Safari-Speichergrenzen). Auf `/p/` liefert `/pdf?inline=1` die Bytes über dieselbe Origin (kein CORS zum Storage nötig); die Token-Prüfung bleibt unverändert davor.
- **Eine Unterschrift:** Raum-/Positions-Unterschriften werden nicht mehr erzeugt, angezeigt oder verlangt. Daten und `bezug`-Werte (`raum`, `position`) bleiben lesbar (Typ, DB-CHECK, Abgleich unverändert). Abgeschlossene Protokolle und ihre PDFs werden nicht neu erzeugt.
- **Dunkelmodus:** System-Dunkel wirkt nur auf `.aus`-Seiten (`:root:has(.aus)`); der Header-Schalter setzt deshalb immer explizit `data-theme="light|dark"`. Platzhalter (stone-500: nur 3:1) nutzen `--fg-muted`. „fehlt“-Flächen: hell `#F6D9D3` (Text 14,5:1), dunkel `#5A2A24` (Text 11,1:1); gefüllte Knöpfe/Chips hell `#A52A1F`/Weiß 7,1:1, dunkel `#F2A99C`/Tinte 10,1:1.

### Lessons (Selbstverbesserungsloop)

- **Archiv (1.11.0):** ZIP im Browser statt auf dem Server (Vercel-Funktionen begrenzen Antwortgrößen; Costantini hat ~54 MB nur im PDF). Löschen ist ein eigener, bestätigter Schritt und technisch an ein protokolliertes ZIP gebunden – „löschen nach Archivieren“ nie automatisch, weil unwiderruflich. Reihenfolge beim Löschen: erst DB-Pfad zurücksetzen, dann Dateien (so zeigt der Kundenlink nie auf eine fehlende Datei; ein Abbruch dazwischen lässt sich wiederholen). Es gibt keine Wiederherstellung: das ZIP ist die Sicherung.
- **Vorlagen entfernt (1.10.4):** Nur Oberfläche und Anlege-Weg; Tabellen `abnahme_vorlagen`/`abnahme_protokoll_vorlagen`, `vorlageId` im Dokument und die Auslieferung in `/api/abnahme/laden` bleiben, damit ältere Tablet-Stände weiter laden/syncen und keine Daten verloren gehen. Die gespeicherten Möbeltyp-Texte speisen nur noch die Prüfpunkt-Vorschläge. „Intern“ als Standard der Mängelliste wird beim Lesen abgeleitet (kein Schreiben in bestehende Zeilen).
- **Begehung UX (1.10.3):** Regiebericht-Menü per Query (`/abnahme/begehung?neu=regie`) statt eigener Seite: Der Service Worker cacht die Shell nur unter dem Pfad `/abnahme/begehung` (Query egal), die Offline-Cache-Struktur bleibt unverändert; eine eigene Seite hätte einen weiteren Cache-Eintrag und ein Update des Worker-Caches verlangt. Tab-Aktivierung deshalb query-bewusst (`isNavItemActive(item, pathname, search)`, `useSearchParams` hinter `Suspense`). „Alle i. O.“ speichert keinen Snapshot im Dokument, sondern nur die betroffenen Refs im Speicher; Rückgängig setzt nur Punkte zurück, die noch „i. O.“ sind, damit spätere Eingaben nicht überschrieben werden. „Zur Begehung“ erst nach erfolgreichem Offline-Speichern, sonst wäre die Begehung auf einem Gerät ohne Daten leer.
- **Dateigrößen (1.10.2):** Die RLS-Policies von `storage.objects` erlauben dem Client keine Auflistung der Größen; eine rein lesende `security definer`-Funktion `abnahme_dateigroessen(uuid[])` liefert nur Name/Größe/Datum der Objekte der übergebenen Dokumente und prüft `has_app_access('abnahme')`. Eine Abfrage je Seite statt je Datei. Keine Änderung an Bestandsdaten; Rollback = Funktion droppen.
- **Sync: Pfade verloren (02.12.2026, Costantini):** Der Storage-Pfad eines Bildes stand nur in der lokalen Map `gesetzt` des laufenden Syncs, `markiereHochgeladen` lief aber sofort nach dem Upload. Scheiterte der Sync danach (PDF 413, 409, Netz), galt das Bild als „hochgeladen“, sein Pfad wurde nie eingetragen, und `docToRows` lässt Fotos/Unterschriften ohne Pfad weg (77 Fotos + 2 Unterschriften fehlten in den Tabellen, die Dateien lagen im Storage). **Fix:** Pfade sind deterministisch (`lib/abnahme/pfade.ts`), der Sync leitet bei jedem Lauf für alle bereits hochgeladenen Blobs ohne Pfad im Dokument den Pfad ab (`leitePfadeAb`). Gewählt statt „Pfad direkt nach dem Upload ins lokale Dokument schreiben“: braucht keinen zusätzlichen Schreibzugriff auf das Dokument mitten im Sync (Konflikt mit parallelen Eingaben, editSeq) und repariert auch schon hängende Tablets beim nächsten Sync ohne Datenmigration. Regel: Zustand, der einen Teilfortschritt beschreibt (hochgeladen), nie getrennt vom Ergebnis (Pfad) halten. Die Server-Route warnt jetzt (Feld `warnungen`, abwärtskompatibel).
- **Reparatur nie ohne Dry-Run:** `scripts/abnahme-reparatur-pfade.sql` listet nur; abgeschlossene Protokolle sperren Kind-Tabellen per Trigger (`abnahme_guard_kinder`).
- **iPad-Tastatur (Abnahme 1.9.0):** Ursachen waren (a) `position: fixed` + `100vh` in Modals (Tastatur verdeckt/verschiebt), (b) Neurender des ganzen Dokuments plus IndexedDB-Schreiben bei jedem Tastendruck, (c) fehlende Autokorrektur-Attribute. Regeln: Freitext-Felder immer über `EntprelltInput/-Textarea` (lokaler State, Flush bei Pause/Blur/Unmount), Komponenten mit Eingabefeldern nie innerhalb anderer Komponenten definieren (Remount → Fokusverlust), Modals mit `dvh` und `--abn-vvh/--abn-vvt` aus `visualViewport`, Schrift ≥ 16 px. Die kleine schwebende iPad-Tastatur lässt sich per Code nicht erzwingen/verhindern.
- **Mail-PDF:** Das Versand-PDF ist eine eigene Datei (`pdf_mail_path`, `abnahme-mail.pdf`), nie das interne PDF. Stufen in `lib/abnahme/mail-pdf.ts`; über 10 MB geht die Mail ohne Anhang nur mit Online-Link raus (Vermerk im Versandprotokoll).
- **Neue Dokumentfelder + alte Geräte:** Ein alter Tablet-Stand kennt neue Felder nicht; der Sync-Endpunkt schreibt neue Tabellen (z. B. `kundenwuensche`) nur, wenn das Feld im Dokument definiert ist, sonst würden Daten gelöscht.
- **Begriffe:** „Nachtrag“ = neue Protokollversion (`parent_id`); die Kundenwünsche heißen im Code `Kundenwunsch`; die 2. Abnahme ist ein neues Protokoll mit `folge_von`.
- **BSD-`sed -i` auf macOS** braucht `-i ''`; Mehrzeiliges oder Backtick-Code lieber per Edit/Python ändern (zwei Patches schlugen deshalb fehl, einer unbemerkt zwischen mehreren Befehlen → Ergebnis immer prüfen).
- **ESLint lintet `public/`**: eine minifizierte Worker-Datei erzeugte ~1700 Meldungen. Fremddateien in `public/` sofort in `globalIgnores` aufnehmen.
- **CSS-Kaskade:** In `public.css` überschrieb eine nach dem Dunkel-Block stehende Basisdeklaration `--pub-danger` (Oxblut auf Graphit: 2,3:1). Basiswerte immer vor die `prefers-color-scheme`-Blöcke setzen; Kontraste mit einem kleinen Skript rechnen statt schätzen.
- **Headless-Chromium:** `--blink-settings=preferredColorScheme=1` greift nicht; System-Dunkel nur mit der Emulation des Browser-Panes prüfen. Screenshots einer Seite mit asynchroner IndexedDB-Befüllung waren beim ersten Lauf leer (Wiederholung nötig).
- **zsh:** `grep --include=*.ts` ohne Anführungszeichen scheitert an der Glob-Expansion.
- **Wegwerf-Testgerüst** für Ansichten hinter dem Login nur unter einem Pfad, der den Auth-Proxy umgeht (`/p/…`), und danach wieder löschen.

## Begehung kompakt (1.11.1)

- **Version:** Der Auftrag nannte 1.10.5; `origin/main` stand beim Start schon auf 1.11.0, daher 1.11.1 (Reihenfolge im Changelog bleibt lückenlos).
- **Prüfpunkt-Zeilen 48 px statt 56 px:** Die Status-Gruppe in den schmalen Prüfpunkt-Zeilen (`is-klein`) ist 48 × 48 px (Touchfläche ≥ 44 px), die Position-Zeile hat die geforderten 56 px.
- **„nicht prüfbar“ aktiv:** gedämpfte Fläche (`--fg-muted`) statt reinem Sand, damit der Kontrast in Light und Dark ≥ 4,5:1 bleibt. Messing als Text nutzt `--abn-messing-text` (Light #7A5C2E, 5,5:1), da `--gd-brass` auf Paper nur ~3,3:1 hat.
- **Mangel-Block-Fläche:** `--surface-cream` (Light: Creme, Dark: `--gd-charcoal`) statt fest `--gd-charcoal`, damit Light gleichwertig bleibt.
- **Fußleiste:** In einem Grid-Container funktioniert `position: sticky` nicht (Grid-Bereich = Element), deshalb ist `.abn-raum-seite` ein Block mit Abständen statt Grid. `.abn-begehung` bekommt `minmax(0, 1fr)`, sonst weitete der nowrap-Fortschritt die Seite auf Handys auf 428 px.
- **Alte CSS-Klassen** (`abn-pos-karte`, `abn-pager`, `abn-bulk`, …) bleiben vorerst im Stylesheet stehen (ungenutzt); Aufräumen als eigener Schritt.
- **Nicht umgesetzt/offen:** Der Screenshot der Design-Vorlage fehlt, weil der Browser nicht bei claude.ai angemeldet war; Umsetzung nach den Maßen des Auftrags. Die Prüfung lief gegen einen temporären, nicht eingecheckten Prüfstand (Seite mit Testdaten in IndexedDB), nicht gegen die echte Begehung hinter dem Login.
- **Lernpunkt:** Turbopack lehnt ein per Symlink eingebundenes `node_modules` ab (zweiter Dev-Server für den „Vorher“-Stand brauchte eine echte Kopie `cp -cR`). Port 3031 war bereits belegt, deshalb 3041.


## 2026-12-02 – NEWS-Präsentationen (1.11.4)

- Kurze Präsentationen für Mitarbeiter liegen als **reine Daten** in `lib/news/praesentationen.ts` (Folienarten: titel, karten, zeilen, schritte, bild) und werden nativ mit `components/news/PraesentationViewer.tsx` angezeigt (Vollbild, Pfeile, Tastatur, Wischen, Light/Dark). Kein eingebettetes Claude-Deck: das ist privat und für Mitarbeiter ohne Zugang nicht erreichbar.
- Verknüpfung über das optionale Feld `praesentation` im Changelog-Eintrag. NEWS-Panel und Release-Popup zeigen dann „Präsentation ansehen“. Bilder unter `public/news/`; ein Test prüft ids, Bildpfade und Changelog-Verweise.
- Inhalt bewusst ohne interne Details (Kundennamen, Migrationen), weil alle Mitarbeiter NEWS sehen.
- `APP_VERSION` lag bei 1.11.0, obwohl der Changelog schon 1.11.3 führte; jetzt 1.11.4, damit das Popup erscheint. Ein Test prüft künftig, dass `APP_VERSION` dem obersten Changelog-Eintrag entspricht.

## Abnahme 1.12.0 (03.12.2026)

Auftrag: `docs/PROMPT_Abnahme_1_12.md`. Umsetzung in fünf Blöcken (A–E), je ein PR. Block A braucht keine Migration (Version 1.11.6, eigenständig mergebar); B–E bauen aufeinander auf (gestapelte PRs) und hängen an `supabase/migrations/20261203_abnahme_1120.sql`.

### Block A · Grundlagen
- **Vor-/Nachname:** Keine neue Spalte. `employees.name` bleibt „Vorname Nachname“; das Admin-Formular hat zwei Pflichtfelder und setzt sie zusammen (`lib/mitarbeiter-name.ts`, getestet). Beim Bearbeiten wird am **letzten** Leerzeichen geteilt (Doppel-Vornamen bleiben zusammen). Die Liste zeigt „Nachname fehlt“/„E-Mail fehlt“ nur bei aktiven Mitarbeitern; eine technische Login-Adresse (Anmeldung per Name) zählt als „E-Mail fehlt“. Daten werden nicht per SQL gesetzt. Die Abnahme liest überall `employees.name` (geprüft: Auswahl, Abschluss, PDF, Ablage-Filter); Kürzel werden nur für die Kommissions-Anlage (`owner`) verwendet.
- **Regiebericht ausblenden:** `lib/abnahme/regie-aktiv.ts` → `REGIE_AKTIV = false`. Ausgeblendet: Menüpunkt (lib/apps.ts), Karte „Neuer Regiebericht“ und Regie-Einträge in „Für Baustelle laden“ (LokaleListe), Typ „Regiebericht“ im Ablage-Filter (außer die URL enthält schon `typ=regie`). Bestehende Regieberichte: Ablage, `/abnahme/regie/ansicht/<id>`, Sync und bereits geladene Geräte-Kopien bleiben unverändert. **Wieder einschalten:** Konstante auf `true` setzen, sonst nichts (keine Migration; die Tests in `lib/apps.test.ts` prüfen beide Zustände).
- **Kalender:** `lib/feiertage/` berechnet DE (alle 16 Länder, nur landesweite Feiertage) und CH (1. August + Kantonstabelle `CH_KANTONSTAGE` mit Quellenangabe, unsichere Regeln in `CH_UNSICHER`). Die Urlaubs-App bleibt unverändert; ein Test sichert, dass BW identisch zu `lib/urlaub/feiertage.ts` ist. Panel `components/shell/KalenderPanel.tsx` (Drawer rechts, Esc/Klick daneben, unter 600 px Vollbild), Auswahl je Gerät in `localStorage` (`schlutte-kalender-feiertage`, try/catch). Feiertagsrot eigene Variable (`--kal-rot`), weil Oxblut auf Graphit zu wenig Kontrast hat.

### Block B · Begehung
- **Prüfpunkt-Tags:** Feste Reihenfolge Optik, Funktion, LED-Beleuchtung (EN Appearance, Function, LED lighting), danach die häufigsten Texte aller Protokolle. Gezählt wird serverseitig (`/api/abnahme/pruefpunkte-haeufig`, Top 60, `lib/data/abnahme-pruefpunkte.ts` seitenweise bis 20 000 Zeilen) – ohne neue Tabelle oder View, damit keine Migration nötig ist. Offline: `laden` liefert die Liste mit, `syncAlle` frischt sie höchstens stündlich auf (IndexedDB-`meta`). Texte des offenen Protokolls fließen lokal mit ein.
- **Duplizieren:** Im ⋯-Menü der Position. Neue Position direkt darunter, nächste freie Nummer, Artikel „manuell“, Prüfpunkte mit neuen IDs und Status „offen“; Mängel, Fotos und Bemerkung werden bewusst **nicht** kopiert (sie gehören zum Original). Danach öffnet der Bearbeiten-Dialog.
- **Fotos je Prüfpunkt:** `abnahme_objektfotos.pruefpunkt_id` (nullable, `on delete set null`). Leer = Foto an der Position wie bisher. `docToRows` schreibt die Spalte nur, wenn das Feld im Dokument definiert ist; die Sync-Route übernimmt den Serverwert, wenn ein älteres Gerät das Feld nicht kennt. Im Abgleich gilt `undefined` = `null` (kein Scheinkonflikt); fehlt der Prüfpunkt im zusammengeführten Stand, bleibt das Foto an der Position. PDF und `/p/` zeigen Prüfpunkt-Fotos direkt unter dem Punkt (Bildunterschrift „Pos · Prüfpunkt · Foto n“), Positionsfotos weiter darunter.
- **Mehrere Mängel je Prüfpunkt:** Das Datenmodell erlaubte sie schon; neu sind „+ weiterer Mangel“, Bearbeiten per Mangel-ID und `maengelVon()`. Nummerierung bleibt global (M1, M2 …) in PDF und `/p/`; im Begehungs-Text „Mangel n“ je Punkt.
- **Schlüssel der Mängelliste:** Bestehende Zeilen in `abnahme_behebung` haben `punkt_key = "pos|pp"`. Damit ihr Stand (behoben, Notiz) erhalten bleibt, behält der **erste** Mangel eines Punkts diesen Schlüssel; jeder weitere bekommt `"pos|pp|mangelId"`. Alte Schlüssel lösen auf den ersten Mangel auf (`zerlegePunktKey`, `mangelIdFuer`). Keine Datenmigration nötig, `unique(protokoll_id, punkt_key)` bleibt gültig.

### Block C · Abschluss
- **Teilnehmer:** Rolle (Kunde, Bauherr, Projektleiter, Architekt, Sonstige) und optionale, geprüfte E-Mail im bestehenden JSON `teilnehmer` – keine Spalte, alte Einträge (freie Rollen wie „Monteur“, ohne E-Mail) bleiben gültig und wählbar. Der Kunde wird nur vorbefüllt, solange **noch kein** Teilnehmer eingetragen ist; so kommt ein bewusst entfernter Kunde beim nächsten Öffnen nicht zurück. Teilnehmer-E-Mails erscheinen weder im PDF noch auf `/p/`.
- **Weitere Mitarbeiter:** Eigene Liste `weitere_mitarbeiter` (jsonb, `{employee_id, name}`), nicht mehr als „Monteur“ unter den Teilnehmern. Sie unterschreiben nicht und stehen im PDF/auf `/p/`. Die E-Mail-Adressen kommen beim Abschluss aus der offline geladenen Mitarbeiterliste (`laden` liefert seit 1.12.0 `email`, technische Login-Adressen als `null`); Listen von vor 1.12.0 haben kein `email` → „keine E-Mail hinterlegt“, bis die Baustelle neu geladen wird.
- **Empfänger:** `empfaengerListe()` (lib/abnahme/abschluss-daten.ts) = Teilnehmer + durchführender und weitere Mitarbeiter + Altfeld `kunde_email` (im Abschluss jetzt „Weitere E-Mail-Empfänger“) + optional info@grabner.design (`kopie_info`, Standard aus). Dubletten ohne Groß-/Kleinschreibung entfallen. Die Liste steht sichtbar vor dem Abschluss. Versand-Schlüssel unverändert (`abschluss:<id>:v<version>:<adresse>`), ein Mail je Adresse, `MAIL_REDIRECT_TO` greift wie bisher im Versand. „Erneut senden“ auf der Protokollseite schlägt dieselbe Liste vor. Neu: Der durchführende Mitarbeiter bekommt das Protokoll automatisch, sofern seine E-Mail hinterlegt ist.
- **Grabnerordner:** wie Pflegeanleitung (Spalte, Doc, Mapping, Abgleich, PDF, `/p/`, EN „Grabner folder handed over“). Bei **Altdaten** zeigen PDF und `/p/` die Zeile nur, wenn sie „ja“ wäre (`zeigeGrabnerordner`): ein nachträglich erzeugtes PDF soll kein „Nein“ zu einer Frage zeigen, die damals niemand gestellt hat. Merkmal neuer Abschlüsse ist `abnahme_art`, das seit 1.12.0 beim Abschluss immer gesetzt wird.
- **Teilabnahme:** `abnahme_art` (`abnahme` | `teilabnahme`, nullable, Check-Constraint; null = Altdaten = Abnahme). Vor dem Abschluss ergibt sich die Art aus `abnahmeArtVon()` (offene Punkte → Teilabnahme vorausgewählt, Abnahme wählbar; ohne offene Punkte nur Abnahme), beim Abschluss wird sie festgeschrieben. Titel in PDF, Mail-Betreff, Ablage (Titel + Chip), Protokollseite und `/p/`. Nachtrag und 2. Abnahme setzen die Art zurück (wird beim neuen Abschluss neu bestimmt) – die 2. Abnahme kann so ebenfalls Teilabnahme sein.
- **Abgleich:** Abnehmer, Pflegeanleitung, Grabnerordner, weitere Mitarbeiter, Art und Kopie-Haken sind jetzt Kopf-Einträge. Vorher übernahm der Abgleich `abnehmerName`/`pflegeanleitung` stillschweigend vom Server – eine lokale Änderung konnte so verloren gehen.
- **Rückwärtskompatibel:** `docToRows` sendet die neuen Spalten nur, wenn das Dokument das Feld kennt (Upsert lässt fehlende Spalten unberührt). Die Ablage liest `select("*")`, damit sie vor der Migration nicht leer bleibt.

### Block D · Mängelliste
- **Ansicht:** Text bricht um (auch im Druck), je Zeile Spalten „Vorher“ (Mangel-Fotos der Abnahme, über `mangelIdFuer`) und „Nachher“ als Miniaturen (Thumb-Variante, max. 3 + „+n“, `miniaturen()`). Klick auf die Zeile klappt sie auf: Position, volle Bemerkung, Frist, Verantwortlich, „Behoben … von …“ und alle Fotos groß; Lightbox wie auf `/p/` (PhotoSwipe, eigene Hülle `BehebungGalerie`, je Zeile und Spalte eine Galerie). Signed URLs gelten 1 h (`ladeBehebungAnsicht`). Druck: alle Fotos je Zeile, Vorher/Nachher nebeneinander, `break-inside: avoid` je Zeile; Knöpfe und Speichern-Knopf sind ausgeblendet.
- **„Behoben“ nur mit Nachweis:** Abhaken öffnet einen Dialog mit Nachher-Foto (Pflicht, Kamera, mehrere) und „Behoben von“ (Pflicht, Vorauswahl = angemeldeter Mitarbeiter). Nur online, weil die Fotos sofort hochgeladen werden; offline ist der Knopf gesperrt mit Hinweis. `aendereBehebungAction` setzt „behoben“ nicht mehr (nur noch zurücknehmen), damit kein Weg am Nachweis vorbeiführt. `behebeMitFotosAction` prüft Pflichtangaben, Foto-IDs und dass jeder Pfad unter `protokoll/<id>/behebung/<foto>` liegt.
- **Tabelle `abnahme_behebung_fotos`:** eigene Tabelle (Varianten wie Begehungsfotos: `.jpg` 1600 px, `.thumb.jpg`, `.orig.jpg`), RLS wie die übrigen Abnahme-Tabellen, **ohne** Sperr-Trigger – die Mängelliste wird gerade nach dem Abschluss bearbeitet; das abgeschlossene Protokoll und sein PDF bleiben unberührt. Ablage unter dem Protokoll-Ordner, deshalb erscheinen die Nachher-Fotos ohne weitere Änderung im ZIP (Vorschauen `.thumb.jpg` lässt `bauePlan` wie bisher weg) und in der Dateiübersicht als eigene Zeile „Nachher-Fotos (Mängelliste)“. „Originale löschen“ betrifft weiter nur `/fotos/`; Nachher-Originale bleiben.
- **Zurücknehmen = verworfen, nicht gelöscht:** Nach Bestätigung wird der Punkt wieder offen; die Nachher-Fotos bekommen `verworfen_at` und werden nicht mehr angezeigt, bleiben aber in Tabelle und Speicher (auch im ZIP). Gewählt, weil ein versehentliches Zurücknehmen sonst den einzigen Nachweis vernichtet und ein Löschen im Speicher nicht rückgängig zu machen ist; der Preis ist etwas Speicher. Ein erneutes „behoben“ verlangt neue Fotos.
- **Speichern-Knopf:** Jede Änderung (Zuordnung, Firma, behoben inkl. Foto-Upload, zurücknehmen) läuft über `useSpeicherSchlange`: sofort senden, bei Fehler stehen lassen; gleicher Schlüssel (Punkt + Feld) = neuere Änderung ersetzt die ältere, Aufträge je Schlüssel laufen nacheinander. Zustände aus `speicherZustand()` (getestet): „Alles gespeichert“ / „n Änderungen nicht gespeichert – Speichern“ / „Speichert …“ / „Fehler – erneut versuchen“. „Gespeichert“ erst nach Antwort des Servers; Uploads mit `upsert`, Foto-Zeilen mit `ignoreDuplicates`, daher ist jeder Wiederholversuch idempotent. Solange etwas offen ist, warnt `beforeunload`. Anders als bisher wird bei einem Fehler nicht mehr zurückgesetzt – die Änderung bleibt sichtbar und wartet auf „Speichern“.
- **Vor der Migration:** Fehlt die Tabelle, bleibt die Liste nutzbar (ohne Nachher-Fotos); das Abhaken ist mit Hinweis gesperrt.

### Block E · PDF neu erzeugen
- **Ein Knopf statt zwei:** „PDF mit Foto-Link neu erzeugen“ und das geforderte „PDF neu erzeugen“ machen dasselbe – Serverstand laden, Online-Link sicherstellen, mit dem aktuellen Generator neu rendern, alte Datei in den Verlauf. Deshalb zusammengelegt: Karte „Online-Link und PDF“, Knopf „PDF neu erzeugen“ (CEO/Admin, nur abgeschlossene Protokolle). Neu ist, dass die **Mail-Fassung** mit entsteht (dieselben Bilder, stufenweise verkleinert wie beim Abschluss); scheitert nur sie, bleibt die bisherige Mail-Fassung aktuell und die Meldung sagt das.
- **Nichts automatisch:** Ein Protokoll nach dem anderen, nur nach Bestätigung (Text nennt: Inhalt und Unterschriften unverändert, aktuelles Layout, bisherige PDFs unter „Ältere Fassungen“, nichts wird versendet; ggf. wird ein Online-Link angelegt). Kein Sammel-Neuaufbau, kein Versand. Der Inhalt kommt aus dem gespeicherten Stand; die Art (Abnahme/Teilabnahme) bleibt die beim Abschluss festgeschriebene, Altdaten bekommen keine Grabnerordner-Zeile (Block C) – Test „PDF 1.12 neu erzeugt“.
- **Verlauf:** `abnahme_pdf_historie.art` (`intern` | `mail`, Standard `intern` = alle bisherigen Einträge). Je ersetzter Datei eine Zeile, die Dateien bleiben im Speicher (und im ZIP). Anzeige „Ältere Fassungen“ auf der Protokollseite und in der Dateiübersicht mit „Interne Fassung“ / „Mail-Fassung“. Ohne Migration verhält sich die Aktion wie bisher (nur interne Fassung, Mail-Fassung unverändert). Pfade prüft der Server (`istNeuerPdfPfad`: `protokoll/<id>/abnahme-<zeit>.pdf` bzw. `abnahme-mail-<zeit>.pdf`).
- **Sperr-Trigger korrigiert:** Live (gelesen am 03.12.2026) war die Fassung aus `20261201_abnahme_190` aktiv; sie hatte die Ausnahmen für `public_*` aus `20261129_abnahme_fotolink` verloren. Folge: Link deaktivieren/neu erzeugen und das Anlegen eines Links beim PDF-Neuaufbau scheiterten bei abgeschlossenen Protokollen. Die Migration 1.12.0 setzt die Vereinigung beider Listen; gesperrt bleiben alle Inhaltsspalten (geprüft mit PGlite: `public_*`, `pdf_path`, `pdf_mail_path` änderbar; `kunde`, `grabnerordner` gesperrt). Der Rückbau setzt den Trigger bewusst nicht auf die fehlerhafte Fassung zurück.

### Lessons 1.12.0
- **Roter Test auf `main`:** `praesentationen.test.ts` verlangte, dass die aktuelle Version die Präsentation trägt – mit 1.11.5 im Changelog und `APP_VERSION` 1.11.4 schlug er auf `origin/main` schon vor Beginn fehl. Der Test prüft jetzt die eigentliche Regel (`APP_VERSION` = oberster Eintrag; Präsentation, falls angegeben, existiert) und hält die 1.11.4-Präsentation fest. Regel: vor dem Umsetzen einmal `npm test` auf dem Ausgangsstand laufen lassen, um fremde rote Tests von eigenen zu trennen.
- **`.next/types` veraltet:** Nach einem Zweigwechsel meldete `tsc` fehlende Seiten aus einem anderen Zweig (`versand`, `vorlagen`) über `.next/types/validator.ts`. Generierte Typen dürfen gelöscht werden (`rm -rf .next/types .next/dev/types`), danach ist `tsc` sauber.
- **Verschachtelte Listen im CSS:** `.pub-pp li` hätte auch die Foto-Kacheln im Prüfpunkt getroffen (Flex, Trennlinie). Bei Listen, in die später Listen kommen können, den Kind-Kombinator (`> li`) verwenden.
- **Playwright ohne Projekt-Abhängigkeit:** Für Screenshots `playwright-core` im Scratchpad installieren und das vorhandene Chromium aus `~/Library/Caches/ms-playwright` per `executablePath` nutzen; die passende Browser-Revision der installierten Version fehlte.
- **Neuer Code vor einer bestehenden Funktion:** Beim Einfügen von `behebeMitFotosAction` direkt vor `legeZweiteAbnahmeAn` landete deren JSDoc über dem neuen Typ. Neuen Code vor dem Doc-Kommentar der Nachbarfunktion einfügen, nicht direkt vor `export`.
- **`create or replace function` in einer späteren Migration überschreibt still:** 1.9.0 schrieb den Sperr-Trigger aus der 1.6-Vorlage neu und verlor so die 1.7-Ausnahmen. Vor jeder Neudefinition einer Funktion die letzte Fassung über alle Migrationen suchen (`grep -n "function public.<name>" supabase/migrations/*.sql`) und, wenn möglich, die Live-Definition lesen (`pg_get_functiondef`).

## 2026-12-03 – Abnahme: Nachträge in PDF und Online-Link, neuer Mailtext (1.13.0)

- **Kundenwünsche sind die Nachträge** (Befund): keine zweite Tabelle, sondern `abnahme_kundenwuensche` erweitert (`nt_nr`, `ursprung_id`, Fotos-Tabelle). Bisherige Nummern („W1“ im PDF, „N1“ in der Liste) waren nur berechnet und änderten sich beim Löschen.
- **NT-Vergabe serverseitig mit Register** statt `max()+1` auf der Kindertabelle: gelöschte Nummern dürfen nie wiederkommen, und die Nummer gilt je Kommission über 1./2. Abnahme und Teilabnahmen. Register nur über `security definer`-Funktion beschreibbar (RLS nur lesend), Advisory-Lock je Schlüssel gegen parallele Syncs.
- **Offline vorläufig, Abschluss gewinnt:** Ein unterschriebenes PDF darf seine Nummer nicht nachträglich ändern, deshalb behält der Abschluss-Sync die Gerätenummer (`p_erzwingen`) und markiert eine Doppelung als Konflikt. Bewusster Kompromiss gegenüber einer Nummernreservierung vorab, die offline nicht geht.
- **Whitelist statt Blacklist** für alles, was Kunden sehen (`nachtraegeFuerKunde`); ein Test serialisiert das Modell und sucht nach internen Feldern.
- **Abgleich kennt Nachträge** (vorher gewann still der Server). Gruppe „Nachtrag“, Server-Nummer schlägt vorläufige.
- **Mail:** zentrale Vorlage mit Tests; Reply-To pro Mitarbeiter. `employees` hat keine Telefonspalte → auf Wunsch pauschal die Zentrale (+49 (0) 76 26 / 977 21–0) statt Mitarbeitertelefon. /p/ hat keinen Originale-Download → Variante ohne „herunterladen“ (Schalter `ORIGINALE_DOWNLOAD`).
- **Migration lokal geprüft** mit PGlite: idempotent, Altdaten nur offene Protokolle, zwei Geräte mit vorläufiger NT3 → 3 und 4, Erzwingen behält, Kette ohne Kommission, Rollback.

### Lessons

- **ReleasePopup-SSR:** `createPortal(…, document.body)` im Render brach das Server-Rendering („document is not defined“, Seite 500), sichtbar erst durch die Versionserhöhung. Browser-only-Zustand über `useSyncExternalStore(…, () => true, () => false)` statt direktem `document`-Zugriff.
- **Ausgabepfade relativ zum cwd prüfen:** Screenshots landeten eine Ebene zu hoch (`../../Claude outputs`). Pfade vor dem Schreiben mit `realpath` bestätigen.
- **Grenzfall dokumentieren:** Wird einem Protokoll ohne Kommission später eine zugewiesen, wechselt der Schlüssel von `p:` zu `k:`; Doppelungen sind dann möglich (selten, im Register sichtbar).

## 2026-12-03 – Update-Mails an alle Mitarbeiter (1.14.0)

Auftrag: `docs/PROMPT_Update_Mails.md`. Seite `/admin/updates` (Admin-Navigation „Update-Mails“, Avatar-Menü), nur CEO/Admin: Layout, Seite, jede Server Action (`darfUpdatesSenden` = `hasAdminRights`) und RLS der neuen Tabellen. Kein automatischer Versand.

- **Mailtext im Changelog:** `ChangelogEntry.mail?: string[]` – je Punkt ein Satz „was neu“ plus „warum“, ohne Technikbegriffe. `mail: []` = bewusst kein Mailpunkt (nur Büro/Admin/Technik, z. B. 1.11.0 Archiv, 1.14.0 diese Seite). Quelle je Version: `mail` → `highlights` („Titel: Text“) → „ohne Mailtext“ (markiert, nie still die `changes`). Ein Test prüft ab 1.11.0: jede Version hat `mail`, max. 5 Punkte, keine Begriffe wie Sync/Migration/Server/Cache/Version/Popup/RLS/Bug. **Regel:** Jeder neue Changelog-Eintrag mit Wirkung für Mitarbeiter bekommt `mail`-Punkte in diesem Ton; reine Admin-/Technik-Einträge `mail: []`.
- **Vorbefüllung** (`lib/updates/entwurf.ts`): alle Versionen nach der höchsten bereits (mit mind. einer erfolgreichen Mail) versendeten. **Erster Versand:** nur die Versionen des jüngsten Changelog-Datums, sonst stünde der ganze Verlauf seit 1.11.0 in einer Mail. Auswahl ab 1.11.0, Punkte neueste Version zuerst, gleicher Text (Leerzeichen/Groß-/Kleinschreibung egal) nur einmal. Haken ändern füllt die Punkte neu, solange sie nicht von Hand geändert wurden; sonst bietet die Seite „neu füllen“ an.
- **Gliederung nach Bereich (1.14.1):** Mailpunkte im Changelog als `{ bereich, text }` (Typ `MailPunkt`); reine Strings = „Allgemein“. `punkteFuer` gruppiert nach Bereich (Reihenfolge des ersten Auftretens, „Allgemein“ zuletzt) und schreibt je Bereich eine Zeile `# Bereich`; nur „Allgemein“ = keine Überschrift. Die Zeilen bleiben ein `string[]` (Textfeld, gespeicherter Inhalt, „Erneut senden“ unverändert, keine Migration); `gliedere` macht daraus Abschnitte für Text und HTML (`abschnitte` in `lib/mail/layout.ts`). Überschriften erscheinen in Text, HTML und Verlauf (`update_mailings.text`) genau wie eingegeben – keine Großschreibung per Code oder CSS, sonst würde aus „# iPad-Tipps“ „IPAD-TIPPS“. Abwählen einer Version entfernt ihre Punkte; Bereiche ohne Punkte bekommen keine Überschrift. Empfängerauswahl im Dialog: einzeln und „Alle auswählen/abwählen“.
- **Empfänger** (`lib/updates/empfaenger.ts`): aktiv + gültige Adresse; technische Login-Adressen (Anmeldung per Name) zählen als „nur Login-Adresse“. **Geteilte Adressen** über dieselbe Regel wie beim Sperren/Löschen von Logins: `emailGeteiltMit` (`lib/auth/email-geteilt.ts`), die `emailSharedWithOthers` jetzt ebenfalls nutzt (dort weiter mit `ilike` vorgefiltert). Für Update-Mails zählen nur aktive Mitarbeiter (`onlyActive = true`): die Adresse eines Ausgeschiedenen sperrt den Nachfolger nicht. Folge: Zwei aktive Mitarbeiter mit derselben Adresse in anderer Schreibweise sind „geteilte Adresse“ (beide raus), nicht „einmal senden“ – die Normalisierung dient zusätzlich als Dubletten-Sicherung.
- **Mail** (`lib/updates/mail.ts`, Layout `lib/mail/layout.ts` um `punkte` und `gruss` erweitert): Betreff „Schlutte – was ist neu (TT.MM.JJJJ)“ (Datum Europe/Berlin), Anrede „Hallo Vorname,“ (Vorname = alles vor dem letzten Leerzeichen, sonst „Hallo,“), Knopf auf `<NEXT_PUBLIC_PUBLIC_BASE_URL>/feedback#update-info` (Liste „Was ist neu“, Anker neu). Absender `MAIL_FROM_UPDATES` (kein Rückfall auf `MAIL_FROM`), Reply-To = Admin/CEO, sonst info@grabner.design. `MAIL_REDIRECT_TO` greift je Mail, `MAIL_COPY_TO` nicht.
- **Versand** (`lib/mail/send.ts`: `from`, `idempotencyKey`, `sendeMailBatch`, `teileInBloecke`; Kern `lib/updates/versand.ts`): je Empfänger eine eigene Mail, Blöcke à 100 an `/emails/batch`. **Resend kennt den Idempotency-Key nur je Aufruf** (Doku 12/2026: max. 256 Zeichen, 24 h, gleicher Schlüssel + anderer Inhalt = 409). Deshalb: Empfänger-Schlüssel `update/<versand>/<mitarbeiter>`, Block-Schlüssel = Versand + Versuch + Hash der Empfänger-Schlüssel des Blocks. Die Versand-ID erzeugt der Bestätigungsdialog (ein Doppelklick/Neuladen trifft dieselbe ID → DB weist ab). Scheitert ein Block als Ganzes, bekommt jeder Empfänger des Blocks den Fehler. Fortschritt über `mitFortschritt` (1.12.1, eine Server Action, daher kriechend statt echter Prozente).
- **Doppelversand-Schutz in der DB:** partieller Unique-Index `update_mailings_ein_laufender` (höchstens ein Versand `laeuft`). Hängt ein Versand länger als 15 Minuten (Funktion abgebrochen), schließt der nächste Versand ihn aus den gespeicherten Empfängern ab. „Erneut senden“ nur an `fehler`-Zeilen, `ok` wird nie überschrieben und nie erneut beliefert; Versuch + 1 (neuer Block-Schlüssel), Inhalt aus `inhalt` (jsonb) des Versands, aktuelle Adresse/Regeln gelten (sonst bleibt „fehler“ mit Grund).
- **Migration** `20261206_update_mailings.sql` (manuell, idempotent, rein additiv; mit PGlite geprüft: zweimal ausführbar, zweiter laufender Versand → 23505, Unique je Empfänger, Status-Check, RLS: Mitarbeiter sieht 0 Zeilen und darf nicht schreiben, CEO sieht alles; Rollback). Zusätzlich zur Vorgabe: `inhalt`, `aktualisiert_am`, `versuch`. Rollback im Backup `../Backup/update-mails-2026-12-03/`.
- **Domain:** `grabner.design` hat den Resend-DKIM-Eintrag (`resend._domainkey`) und die Rücklauf-Subdomain `send.grabner.design`; der Status „verified“ selbst ist nur im Resend-Dashboard sichtbar (lokal kein API-Key).

### Lessons
- **`dig` mit Typ im selben Argument** (`dig +short "TXT name"`) liefert still nichts – fast als „DNS-Eintrag fehlt“ gemeldet. Typ und Name als getrennte Argumente übergeben und ein leeres Ergebnis gegenprüfen.
- **`getEmployees()` verschluckt Fehler** (gibt `[]` zurück). Für eine Empfängerliste wäre das „0 Empfänger“ statt einer Fehlermeldung; die Update-Mails lesen die Mitarbeiter deshalb eigens und werfen bei Fehlern.
- **Annahme im Auftrag geprüft:** „Idempotency-Key je Empfänger“ geht beim Batch-Endpunkt nicht wörtlich (Schlüssel je Aufruf); erst die Doku lesen, dann die Schlüssel-Form festlegen.
- **Nicht gemergt = nicht live (1.14.1):** Der Zweig `update-mails-bereiche` wurde gepusht, aber nicht gemergt; der Bericht sagte das nicht klar, Eddy ging davon aus, dass es live ist. **Regel:** Jeder Abschlussbericht nennt ausdrücklich den Merge- und Deploy-Status (Zweig, PR-Nummer, gemergt ja/nein, Produktions-Deploy grün ja/nein). Ohne Merge steht im Bericht „nicht live“.

## 2026-12-07 – Eigene Domain intern.grabner.design (1.15.2)

- **Neue Adresse:** `https://intern.grabner.design` (CNAME `intern` auf Vercel, DNS der Zone grabner.design verwaltet die IT). `STANDARD_BASIS_URL` zeigt darauf; maßgeblich ist weiter `NEXT_PUBLIC_PUBLIC_BASE_URL` in Vercel (wird beim Build eingebacken, Änderung braucht ein neues Deployment).
- **Alte Adresse bleibt aktiv, ohne Zwangsweiterleitung:** Verschickte PDFs, QR-Codes und Mail-Links zeigen auf `schlutte.vercel.app/p/…`. Offline-Daten der Abnahme (IndexedDB) und der Service Worker hängen am Origin: Eine sofortige Weiterleitung würde nicht synchronisierte Protokolle auf Tablets unerreichbar machen. Erst alle Geräte abgleichen und die App von der neuen Adresse neu auf den Home-Bildschirm legen, danach kann `schlutte.vercel.app` (außer `/p/…`) auf die neue Domain weiterleiten.
- **Supabase Auth:** Site URL auf die neue Domain, Redirect URLs für beide Domains (`/passwort-neu`). „Passwort vergessen“ und Einladungen nehmen den Host der aktuellen Anfrage.

## 2026-12-07 – Abnahme: Import aus Profacto-Auftragsbestätigung, Kulanz (1.16.0)

Auftrag: `docs/PROMPT_Abnahme_AB_Import.md`.

- **Format-Erkennung statt Auswahl:** Seite 1 mit fettem Dokumenttitel aus `DOKUMENTE_IM_AB_LAYOUT` („Auftragsbestätigung“) und Tabellenkopf „Pos.“ + „Bezeichnung“ → AB-Parser; sonst unverändert der Positionslisten-Parser (`profacto.ts` fachlich unangetastet, alle alten Tests grün). Ein Profacto-Angebot im selben Layout ist ein weiterer Eintrag in der Liste. `ParsedList.format` und `kopf` sind optional.
- **Spalten aus dem Tabellenkopf** je Seite, keine festen x-Werte: Pos.-Nr. ist rechtsbündig (x ≈ 93, Kopf „Pos.“ bei 71/73), Anz. und ME kommen als **ein** Textstück („1 Std.“), Briefkopf reicht bis y ≈ 410, Folgeseiten haben den Kopf bei y ≈ 223. Alles ab „Einzelpreis“ (− 6 pt) wird verworfen, ebenso Zeilen nur aus Betrag/„€“.
- **Titelfortsetzung vs. Raum:** fette Zeile höchstens 14 pt unter der vorherigen Zeile derselben Seite und Position noch ohne Langtext = Titelfortsetzung, sonst Raum. Am Seitenanfang gibt es keine Vorzeile → fette Zeile ist ein Raum.
- **pdf.js-Artefakt:** „W andverkleidung“ (Unterschneidung des großen W) wird im AB-Parser zu „Wandverkleidung“ zusammengefügt (`fugeWZusammen`, nur „W“ + Leerzeichen + Kleinbuchstabe). Schreibfehler der AB („Reperatur“, „eleoxiert“) bleiben.
- **Kulanz als Positionsmerkmal** (Spalte `kulanz boolean not null default false`), nicht als Status oder Mangelart: Sie beschreibt die kaufmännische Grundlage, nicht das Prüfergebnis. Darstellung gedeckt in Messing (Text `#7A5C2E`, 5,5:1; dunkel Messing hell), nie rot.
- **Keine Preise:** weder Einzel-/Gesamtpreis noch Summen werden gelesen oder gespeichert; AB-Nr./-Datum/Sachbearbeiter nur als Info im Import (nicht in `bemerkung`).
- **Mapping:** `kulanz` wird nur gesendet, wenn das Dokument das Feld kennt (Muster `grabnerordner`), dann aber **für alle Positionen**: supabase-js füllt beim Upsert eines Arrays fehlende Schlüssel einzelner Zeilen mit NULL (Spalte ist `not null`). Ein älteres Gerät ohne Feld sendet die Spalte gar nicht. Abgleich normalisiert „fehlt“ zu `false` (kein Scheinunterschied).
- **Migration** rein additiv; ein konstanter Default schreibt keine Zeilen um und löst keine Zeilen-Trigger aus; der zeilenweise Sperr-Trigger `abnahme_guard_kinder` sperrt die neue Spalte bei abgeschlossenen Protokollen automatisch mit. **Reihenfolge:** erst Migration, dann Deploy – sonst scheitert jeder Import/Sync mit Kulanz-Feld an der fehlenden Spalte.
- **Testbarkeit:** `ImportWizard` nimmt optional `findeKommission` (Standard: Server Action), damit die Prüfansicht ohne Anmeldung gerendert werden kann (Screenshots).

### Lessons
- **Server Action im Wegwerf-Gerüst:** Ein Aufruf von `requireAppAccess` aus einer Server Action ohne Anmeldung leitet sofort nach `/login` um (kein abfangbarer Fehler im Client). Für Ansichtstests die Abhängigkeit als Prop injizieren statt die Action aufzurufen.
- **Playwright-Chromium heißt inzwischen „Google Chrome for Testing.app“** (Revision 1254), nicht mehr `Chromium.app`; Pfad vor dem Start per `find` bestätigen.
- **Skripte im Scratchpad mit `npm init -y`** sind CommonJS: TypeScript mit `import` als `.mts` ablegen.
- **Service Worker im Dev-Browser** lieferte für `/abnahme/import` die Offline-Seite, obwohl die Seite per `fetch` mit 200 kam – Seitenprüfungen im angemeldeten Browser-Fenster nicht als Fehler der Änderung werten, sondern mit `fetch` gegenprüfen.

## 2026-12-07 – Abnahme: Protokoll zuweisen + Benachrichtigung (1.17.0)

Auftrag: `docs/PROMPT_Abnahme_Zuweisung.md`.

- **Kern ohne Framework:** `lib/abnahme/zuweisung.ts` (`weiseZu`, `sendeErneut`, `mailEntscheidung`) bekommt Datenbank, Versand und Konfiguration als Abhängigkeiten (`lib/data/abnahme-zuweisung.ts` verdrahtet Supabase/Resend). So sind alle Fälle (selbst, ohne E-Mail, ohne Zugriff, nicht konfiguriert, Mailfehler, Tabelle fehlt, abgeschlossen, erneut senden) ohne Next/Supabase getestet.
- **Reihenfolge der Prüfungen:** selbst → keine E-Mail → kein Zugriff → Tabelle fehlt → nicht konfiguriert → senden. Jeder Ausgang schreibt eine Zeile in `abnahme_zuweisungen` (außer vor der Migration). „nicht konfiguriert“ ist `mail_status = 'fehler'` mit Grund (kein eigener Status, die Vorgabe nennt vier Werte).
- **Zusätzliche Spalte `erneut`** (nicht in der Vorgabe): „zugewiesen von/am“ kommt aus der letzten Zeile mit `erneut = false`, der Mail-Status aus der letzten Zeile überhaupt. Ohne die Spalte hätte „erneut senden“ das Zuweisungsdatum überschrieben.
- **Speichern nur auf dem gelesenen Stand** (`update … where rev = <gelesen>`): Die alte Aktion schrieb ohne diese Bedingung; eine parallele Änderung (Sync eines Tablets zwischen Lesen und Schreiben) wäre sonst verloren gegangen.
- **Zugriff des Empfängers** über `resolveAppAccess(app_access, hasAdminRights(rolle))` – dieselbe Regel wie `appAccessOf`/`requireAppAccess`, nichts Neues.
- **Basis-URL:** Der Auftrag nennt `appBaseUrl()` aus `lib/install.ts`. Die Datei ist `"use client"` und liefert auf dem Server ohne `NEXT_PUBLIC_APP_URL` (lokal und vermutlich in Vercel nicht gesetzt) einen leeren String → kaputter Link. Neu `lib/app-url.ts` (ohne `"use client"`): `NEXT_PUBLIC_APP_URL` → `NEXT_PUBLIC_PUBLIC_BASE_URL` → `STANDARD_BASIS_URL`. `install.ts` bleibt unverändert (QR-Code nutzt weiter die aktuelle Origin als Rückfall).
- **Login-Weiterleitung** bestand schon (`proxy.ts` → `?next=`, `safeNextPath`, `LoginForm`); jetzt mit Test (Protokoll-Ziel, Open-Redirect-Versuche).
- **Sync/Abgleich – Befund und Lösung:** Normalfall war schon richtig (Zuweisung erhöht `rev` → 409 → Abgleich, „vom Server“ vorausgewählt). Drei Lücken: (1) Kopie ohne Basis → jeder Unterschied „Konflikt“, Vorauswahl Gerät → alte Kopie setzte die Zuweisung mit einem Klick zurück; jetzt ist für `kopf:mitarbeiter` ohne Basis der Server vorausgewählt (`Aenderung.ohneBasis`), mit Basis und Änderung auf beiden Seiten bleibt das Gerät (bewusst geändert). (2) Sync ohne `baseRev` übersprang die Versionsprüfung ganz → jetzt Abgleich. (3) `mitarbeiterId ?? ctx.employee?.id` machte bei leerem Gerätefeld still den Synchronisierenden zum Mitarbeiter → `mitarbeiterFuerSync`: Gerät → Server (mit Name) → Angemeldeter. Bewusst unverändert: ein auf dem Gerät abgeschlossener Stand wird als Ganzes übernommen (PDF und Unterschrift sind daraus entstanden).
- **Migration** `20261208_abnahme_zuweisung.sql`: rein additiv, idempotent, mit PGlite geprüft (zweimal ausführbar, Checks, `on delete cascade`/`set null`, RLS, Rollback); am 07.12.2026 über die Supabase-Anbindung eingespielt. Prüfsumme der 6 abgeschlossenen Protokolle vor/nach identisch. Rollback: `../Backup/abnahme-zuweisung-2026-12-07/rollback/`.

### Lessons
- **`"use client"`-Module nicht für Server-Logik nutzen,** auch wenn die Funktion rein aussieht: Aufrufe aus einer Server Action liefern dort nur eine Client-Referenz bzw. ohne `window` einen leeren Wert. Gemeinsame Helfer in ein Modul ohne Direktive legen.
- **Fremder Dev-Server im selben Ordner:** Ein anderer Chat hatte `npm run dev` (Port 3030) im Ordner laufen; der Zweigwechsel hier ändert, was dieser Server ausliefert. Vor `git switch` laufende Server im Ordner prüfen (`lsof -iTCP -sTCP:LISTEN`) und den anderen Chat informieren; Screenshots liefen über Playwright gegen diesen Server statt über einen zweiten (`.next`-Sperre).


## 2026-12-07 – Abnahme: Regiebericht wieder eingeblendet, Übernahme aus der Mängelliste, behobene Mängel grün (1.18.0)

- **Regiebericht wieder an:** `REGIE_AKTIV = true` in `lib/abnahme/regie-aktiv.ts`. Der Schalter bleibt; `false` blendet Menüpunkt, „Neuer Regiebericht“, Ablage-Filter, Regie-Einträge in „Für Baustelle laden“ **und** den neuen Einstieg in der Mängelliste wieder aus (Regie-Editor bestehender Berichte bleibt). `lib/apps.test.ts` prüft jetzt den eingeschalteten Zustand ohne `skip`.
- **Verknüpfung Regie-Zeile ↔ Mangel:** neue Spalte `abnahme_regie_zeilen.behebung_id` (`on delete set null`, Index), Migration `20261209_abnahme_regie_behebung.sql` rein additiv, kein Backfill. `RegieZeile.behebungId` (null = frei erfasste Zeile). Lokale Dokumente von vor 1.18.0 werden beim Lesen aus IndexedDB normalisiert (`db.ts`), Zeilen aus der Datenbank ohne Spalte ergeben `null`. Der Abgleich zählt `behebungId` mit.
- **Migration vor dem Deploy:** `regieToRows` schreibt `behebung_id` immer (auch `null`), damit der Server eine Verknüpfung auch wieder lösen kann. Ohne Spalte scheitert deshalb jeder Regie-Sync – Migration zwingend vor dem Deploy einspielen. Am 07.12.2026 über die Supabase-Anbindung eingespielt (Spalte, `on delete set null`, Index geprüft; Bestand vorher/nachher gleich: 0 Regieberichte, 6 abgeschlossene Protokolle, 70 Mängellisten-Zeilen).
- **Zwei Einstiege, eine Logik:** Mängelliste → „Regiebericht aus Auswahl erstellen“ legt den Bericht wie bisher lokal an (`legeRegieLokalAn` mit Mängeln und angemeldetem Mitarbeiter), synchronisiert sofort und öffnet `/abnahme/begehung?id=…`. Regie-Editor → „Aus Mängelliste übernehmen“ lädt `/api/abnahme/regie-maengel?nr=…`. Beide nutzen `zeileAusMangel`/`haengeMaengelAn` (`lib/abnahme/regie-logic.ts`): Text `Raum · Titel · Bemerkung`, Datum = Tag von „behoben“, sonst heute; Stunden, Maße, km leer.
- **Welche Punkte:** alle abgeschlossenen Protokolle mit derselben `kommission_nr` (nicht `commission_id`, damit auch Protokolle ohne Kommissions-Verknüpfung erscheinen), inkl. 2. Abnahme, alle Arten und Zuordnungen, ohne Vorauswahl. Fehlt die Mängelliste eines Protokolls noch (nie geöffnet), legt die Route sie zuerst mit `erzeugeBehebungsListe` an – so hat jeder Punkt eine `abnahme_behebung.id`. Protokolle ohne Kommissionsnummer: Knopf gesperrt mit Hinweis.
- **Doppelschutz:** In der App, nicht per Unique-Index: Der Editor sperrt Punkte aus anderen Berichten (mit Link „in Regiebericht vom …“) und Punkte, die lokal schon im Bericht stehen; steht ein Punkt laut Server im eigenen Bericht, die Zeile wurde lokal aber gelöscht, ist er wieder frei. Der Sync (`regie-sync.ts`) entfernt die Verknüpfung, wenn der Mangel schon in einem anderen Bericht steht oder nicht mehr existiert, behält Zeile und Text und meldet es dem Gerät (`entknuepft` → Hinweis). Ein Unique-Index hätte Offline-Arbeit mit einem Datenbankfehler blockiert (Zeile auf Gerät A offline gelöscht, auf Gerät B übernommen).
- **Nur online:** Die Mängelliste liegt auf dem Server; beide Knöpfe sind offline gesperrt („Nur mit Internet“). Der übrige Regie-Editor bleibt offline-fähig.
- **Behobene Mängel grün:** `.abn-beh-punkt.is-behoben` ohne Durchstreichen und Abblenden; hellgrüner Grund als neue Variable `--abn-gruen-hell` (hell #E4EED9, dunkel #2C3524; eine Mischung aus `--abn-ok` wirkte grau), grüner Rand links (inset-Schatten, kein Layoutsprung), Haken vor dem Titel, „Behoben … von …“ in Grün. Kontrast AA (hell ≈ 5,5:1, dunkel ≈ 5,8:1). Druck mit `print-color-adjust: exact`; Auswahl und Regie-Leiste sind im Druck ausgeblendet. Reihenfolge und Zähler unverändert.
- **Fund im Funktionscheck – ungültige Mitarbeiter-ID:** Ein Regiebericht mit einer Mitarbeiter-ID, die keine UUID ist (hier aus alten Testdaten im Gerätespeicher, `meta.me = "emp1"`), scheiterte bei jedem Sync mit einem Datenbankfehler und hing fest. Jetzt nimmt der Sync dann den Angemeldeten (`regieMitarbeiterId`), der Name bleibt.
- **Fund im Funktionscheck – Dezimalpunkt:** Die Regie-Ansicht zeigte Stunden als „1.5“; jetzt „1,5“ wie Editor und PDF.
- **Unverändert:** Abnahme-PDF, `/p/[token]`, Regie-PDF (druckt nur den Text), Regeln für „behoben“, bestehende Protokolle und Regieberichte.

## 2026-12-14 – Visitenkarten, Phase 1 (1.21.0)

Auftrag: digitale Visitenkarten je Brand (höllental, Grabner Design, grabner projects). Details: `docs/VISITENKARTEN.md`.

- **Nur CEO/Admin:** App `visitenkarten` mit neuem Flag `adminOnly` in `lib/apps.ts`. Solche Apps fehlen in „Zugänge“ und im Mitarbeiter-Formular (`GRANTABLE_APPS`), `parseAppKeys` lässt sie weg, `resolveAppAccess` gibt sie nur CEO/Admin. RLS: `app_role() in ('ceo','admin')`.
- **Tabellennamen** `visitenkarten_*` statt `cards`, weil `credit_cards`/`card_*` (Auslagen) schon existieren.
- **Öffentlich nur über eine Funktion** (`visitenkarte_public`), nicht über die Tabellen. Zählen nur mit Service-Role aus der Server-Route.
- **410 über `proxy.ts`:** Next-Seiten können keinen Status 410 setzen; der Proxy fragt für `/k/<slug>` die öffentliche Funktion ab und liefert bei inaktiven Karten reines HTML im Brand.
- **Aufruf zählt der Browser**, nicht der Server: Linkvorschauen (WhatsApp, iMessage) laden die Seite, führen aber kein JavaScript aus.
- **Slug fest per Trigger**; Ausnahme nur über `visitenkarte_slug_aendern()` (setzt eine Transaktionsvariable).
- **Schriften nach CI:** höllental = PP Neue Montreal, Grabner Design / grabner projects = IBM Plex. PP Neue Montreal ist lizenziert und das Repo öffentlich → die Dateien (Book, Medium als WOFF) liegen im privaten Bucket `visitenkarten/schriften/`, nicht im Repo. Ausgeliefert über `/k/schrift/<datei>` (feste Liste, ohne CORS, `Cross-Origin-Resource-Policy: same-origin`) und serverseitig fürs Wallpaper (Fallback Plex, falls der Speicher nicht antwortet).
- **Migration** über die Supabase-Verbindung eingespielt (14.12.2026), vorher mit PGlite geprüft.

## 2026-12-15 – Visitenkarten, Wallpaper B2.3 (1.22.0)

- **B2.3 „Lack vollflächig“ statt BF2:** Lacktextur randlos, kein Schleier. Grafiken und `finishes.json` aus dem Paket „hoellental-wallpaper-grafiken“ liegen unter `public/visitenkarten/hoellental/` (ohne Vorschau-Renderings und ohne Schrift).
- **Schrift Book 400** für Name und Overline (Eddy, 15.12.): Light gibt es im Design-System nicht; die Referenz-Renderings zeigen Thin als Notlösung.
- **Keine URL auf dem Wallpaper** (Eddy): unten steht nur die Kurzadresse des Brands.
- **Hintergrund-Bibliothek statt eigenem Bild je Karte** (Eddy): nur CEO/Admin laden hoch, alle Karten können wählen. Die bisherigen eigenen Hintergründe wurden per Migration übernommen; `wallpaper_bg_path` blieb bis nach dem Live-Gang stehen (der alte Code las sie) und ist seit 1.22.1 entfernt (`20261216_visitenkarten_bg_path_weg.sql`, bricht ab, falls ein Pfad nicht in der Bibliothek steht).
- **Immer freistehender QR-Code, immer bester Kontrast** (Eddy): keine helle Fläche, kein Schalter. Finish → Farben aus `finishes.json`; Bild → gemessen (mittlere Leuchtdichte im Bereich hinter Text und Code), fast schwarz oder weiß je nach höherem Kontrast. Die weißen (invertierten) Codes liest BarcodeDetector direkt.
- **Android 1440 × 3200** proportional zur Breite (Faktor 1,116); die zusätzliche Höhe bleibt unten frei.
- **`sharp` als direkte Abhängigkeit** (vorher nur über Next): Zuschnitt der Bibliotheksbilder auf die Gerätegröße und Helligkeitsmessung.

## 2026-12-15 – Onboarding Grabner Design (1.23.0)

- **Freischaltung je Mitarbeiter** (Eddy, 15.12.): Häkchen „Onboarding freigeschaltet“ (`employees.onboarding_aktiv`, Standard aus) in der Mitarbeiterverwaltung. Nur mit Häkchen gibt es Pflicht, Sperre, Konto-Seite und Neuerungen-Popup; ohne Häkchen ändert sich für den Mitarbeiter nichts. Vorerst nur CEO/Admin und Tester. Freischalten dürfen nur CEO/Admin (Trigger). Deshalb auch keine Update-Mail und kein „Was ist neu“ für alle in 1.23.0.
- **Pflicht nur für Rolle mitarbeiter mit Häkchen**, einmal je Person (Zeile `abschluss` in `onboarding_bestaetigungen`); CEO/Admin ausgenommen, sehen aber alles unter `/konto/onboarding` (alle Bereiche).
- **Sperre im `(app)`-Layout**, `/willkommen` liegt in eigener Gruppe `(onboarding)` ohne Shell. `proxy.ts`, `/api`, `/print*`, `/p/`, `/k/`, `/app`, Login- und Passwort-Routen liegen außerhalb von `(app)` und sind nicht betroffen (Test `lib/onboarding/routen.test.ts`).
- **Fail-open:** Fehlt die Tabelle (Migration noch nicht ausgeführt) oder klemmt die Abfrage, wird niemand gesperrt; die Mitarbeiterliste zeigt dann „Migration fehlt“.
- **Version setzt immer der Server** (`REGELN_VERSION` in `lib/onboarding/regeln.ts`); RLS erlaubt nur Einfügen eigener Zeilen, kein Update/Delete. Kein Backfill: Bestehende Mitarbeiter gehen einmal durch.
- **Regeländerung:** `REGELN_VERSION` erhöhen + Eintrag in `REGELN_NEUERUNGEN` → Popup „Neuerungen in den Regeln“ mit „Gesehen“ (Vorrang vor „Was ist neu“), keine erneute Sperre.
- **Inhalte nur aus den Leitfäden** (Grabner Design, Verpackung/Palette), gekürzt und in Du-Form; Freigabe und Entscheidungen in `docs/ONBOARDING_FOLIEN.md`. Vergleichsangebote „ab 1.500 €“ auch im Strategischen Einkauf (Quelle: 3.500 €, Eddy). Keine Personennamen, nur Rollen; ausgeschiedene Personen entfallen. Leitfaden-Kapitel 13 vorerst weggelassen. Keine Sicherheitsunterweisung, nur der Hinweis auf der Bestätigungsfolie.
- **Intro „Grabner Spirit“** als Port des Prototyps (Canvas, keine neue Library); Partikelzahl nach Bildschirm und Kernen, halbiert bei < 50 fps; bei „Bewegung reduzieren“ statisches Bild. Salbei-Töne als `--gd-sage`/`--gd-sage-deep` in `tokens.css`.
- **Zwischenstand** im Gerät (`localStorage`, Schlüssel je Mitarbeiter), nur Komfort; maßgeblich sind die Bestätigungen in der Datenbank. Nach bestätigten Regeln startet `/willkommen` direkt bei der Schlutte-Einführung.
- Anleitung zum Pflegen: `docs/ONBOARDING.md`.

## 2026-12-17 – Abnahme: Fotos auch aus Galerie/Ordner (1.26.1)

Gemeldet von Tobi (Android-Tablet): In der Begehung ging nur „Foto aufnehmen“, keine Galerie. Ursache: alle Foto-Felder der Abnahme hatten `capture="environment"` – Android/Chrome öffnet damit sofort die Kamera, ohne Auswahl.

- **Ein Baustein für alle Foto-Stellen:** `components/abnahme/begehung/useFotoEingabe.tsx` (Kamera-Ansicht, Kamera-Fallback mit `capture`, „Aus Ordner wählen“ ohne `capture`) mit den Attributen aus `lib/abnahme/foto-eingabe.ts`. Genutzt von `MangelDialog`, `FotoKnopf` (Protokollansicht), `FotoAuswahl` (Nachträge) und `BehebungListe` (dort ohne eigene Kameraansicht, wie bisher). Die Verarbeitung (1600 px, Vorschau, Original, IndexedDB, Sync bzw. Upload in der Behebung) bleibt beim Aufrufer und ist für beide Wege dieselbe.
- **FotoKnopf:** schmaler Ordner-Knopf (44 px) direkt an der Kamera (52/48 px) statt Auswahl „Kamera / Ordner“ beim Tippen – die Kamera bleibt der häufige Weg mit einem Tipp.
- **Nicht lesbare Fotos:** `erzeugeFotoVarianten` versucht nach `createImageBitmap` noch `<img>`; scheitert beides, kommt `FotoLesenFehler` mit verständlichem Text (HEIC, zu groß, kein Foto). Mehrfachauswahl wird je Datei verarbeitet: ein kaputtes Foto hält die anderen nicht auf.
- Test `lib/abnahme/foto-eingabe.test.ts`: Ordner-Feld ohne `capture`, Kamera-Fallback mit `capture="environment"`, keine Abnahme-Komponente setzt `capture` selbst.

### Lessons 1.26.1

- **`capture` erzwingt auf Android die Kamera.** Foto-Eingaben immer mit zusätzlicher Ordnerauswahl (zweites Feld ohne `capture`); nie ein Feld für beides. Foto-Eingaben deshalb immer auch auf Android (Chrome) prüfen, nicht nur auf dem iPad.
- **Screenshots ohne Playwright-Paket:** Der Chromium aus `~/Library/Caches/ms-playwright` lässt sich über CDP mit Node-Bordmitteln (`fetch` + `WebSocket`) steuern. `--screenshot` mit `--virtual-time-budget` blieb leer, weil IndexedDB unter virtueller Zeit nicht auflöst.

## 2026-12-17 – Abnahme: Name aus den Kopfdaten bei der Unterschrift, Datum anpassbar (1.26.3)

- **Name:** Vorschlag beim Unterschreiben = Name aus den Kopfdaten (Protokoll: „Kunde / Abnehmer“, Rückfall „Kunde“; Regie: Auftraggeber `name`), nicht mehr ein früherer Unterzeichner. PDF (Protokoll und Regie) druckt den Namen unter der Linie auch ohne Unterschrift (Protokoll: „Name · fehlt“).
- **Abnahme-Datum ohne neue Spalte:** Viele Stellen lesen `abgeschlossen_at` als „das Datum“ (Listen, Mail, Dateinamen, Archiv, /p/). Statt einer neuen Spalte liegt das angepasste Datum bis zum Abschluss nur im Gerätedokument (`abnahmeAm`, nicht synchronisiert, im Abgleich vom Gerät übernommen) und wird beim Abschließen zu `abgeschlossenAt`. So stimmt es überall ohne Migration. Nach dem Abschluss bleibt das Protokoll gesperrt (Datum dann nur über Nachtrag).
- **Unterschriften:** `setzeUnterschriftZeit` ändert nur `zeitpunkt` (Spalte gibt es, Sync wie bisher). Regie: `anerkanntAt` bis zum Abschluss im Gerätedokument (Server speichert Entwürfe weiter mit `anerkannt_at = null`), beim Abschluss übernommen.
- **„Behoben am“:** Server-Aktionen prüfen das Datum (`datumPlausibel`: ab 2020, höchstens ein Tag in der Zukunft); nachträgliche Änderung nur bei behobenen Punkten. Date-Felder speichern 12:00 Ortszeit bzw. behalten die alte Uhrzeit, damit der Tag in keiner Zeitzone kippt (`lib/abnahme/datum-eingabe.ts`).

### Lessons 1.26.3

- **„Datum“ hat in der Abnahme eine Quelle:** Vor einer neuen Datumsspalte prüfen, wer `abgeschlossen_at` liest – den bestehenden Zeitstempel zu setzen ist oft die kleinere und vollständigere Änderung.
- **Beim Prüfen im Browser keine IndexedDB „ins Blaue“ öffnen:** `indexedDB.open(name)` legt eine leere Datenbank an, wenn der Name falsch ist (die App nutzt `schlutte-abnahme`). Erst `indexedDB.databases()` lesen.

### Lessons 1.23.0

- **Keine docx-Werkzeuge auf dem Rechner** (pandoc, mammoth fehlen): Word-Text mit einem kleinen Python-Skript (zipfile + XML, nur Standardbibliothek) auslesen, nicht nachinstallieren.
- **ugrep bricht bei komplexen Regex ab** („complexity limit“): solche Suchen in Python machen.
- **Fokus beim Folienwechsel** nur auf die neue Überschrift setzen, wenn er sonst verloren ginge – sonst springt er beim Klick auf „Weiter“ weg und Tastaturnutzer verlieren den Knopf.
- **preview_start startet im Hauptordner:** In einem Worktree liest `preview_start` die `.claude/launch.json` von `schlutte_develop` und startet den Server dort – die Vorschau zeigte also den alten Stand (404 auf neue Routen). Im Worktree `npx next dev --port <frei>` im Hintergrund starten und per URL öffnen; vorher mit `lsof -p <pid> -d cwd` prüfen, aus welchem Ordner ein Server läuft.
- **Neue Tabellenspalte → Breite prüfen:** Die Mitarbeiterliste lief mit der Spalte „Onboarding“ seitlich über (bei 1280 px); Seite auf 1280 px verbreitert, Chips dürfen umbrechen. Auf Tablet scrollt die Tabelle weiterhin seitlich (war schon vorher so).

## 2026-12-18 – Abnahme → Gerda (Mängel als Teilaufgaben) + Gerda-Wochen-Mail (1.27.0)

Erste Verknüpfung zweier Module. Details: `docs/ABNAHME.md` („Mängel in die Gerda“), `docs/GERDA.md`.

- **Schreiben in Gerda serverseitig** über eine Datenbank-Funktion `abnahme_gerda_uebertragen()` (security definer, nur Service-Rolle): Abnahme-Nutzer haben nicht unbedingt Gerda-Zugriff (Gerda-RLS). Eine Transaktion mit `pg_advisory_xact_lock` je Protokoll + Unique auf `behebung_id` → Doppelklick und paralleles Übertragen legen nichts doppelt an. Das Mapping (Texte, Fristen) bleibt in TypeScript (`lib/gerda/uebertragung.ts`, getestet); die Funktion prüft nur, dass jeder Punkt zum Protokoll gehört.
- **Abgleich als Trigger** auf `abnahme_behebung.behoben_at` statt in den Server Actions: jeder Weg (Behoben mit Foto, Zurücknehmen, künftige Wege) zieht Gerda mit, ohne die Abnahme-Actions anzufassen. Der Trigger fängt eigene Fehler ab, damit „behoben“ nie an Gerda scheitert. Gerda zeigt die Änderung über ihre vorhandene Live-Aktualisierung.
- **Gerda-Person als FK mit `on update cascade`**, weil Gerda Personen per Primärschlüssel umbenennt (`renamePerson`); geprüft als Mitarbeiter mit Gerda-Zugriff (RLS): Zuordnung folgt.
- **Zeitplan:** Slot = volle UTC-Stunde (Berlin hat immer ganze Stunden Abstand). Zeitumstellung: ausgefallene 02:00 wird um 03:00 nachgeholt, doppelte 02:00 nur einmal. Getestet über alle Stunden einer Woche und beide Umstellungstage 2026.
- **Doppelversand:** Reservieren vor dem Senden (Unique `(employee_id, slot)` nur für `plan`), zusätzlich Idempotency-Key an Resend. Dafür Status `laeuft` zusätzlich zur Vorgabe. Eigene Tabelle `gerda_mail_laeufe` (nicht in der Vorgabe) für den Startseiten-Hinweis: zählt nur Läufe mit Empfängern, sonst würde jeder leere Stundenlauf den Hinweis nach einer Stunde löschen.
- **Cron-Route ohne Anmeldung:** `proxy.ts` hätte `/api/gerda/wochenmail` auf `/login` umgeleitet; genau dieser Pfad ist ausgenommen, die Route prüft `CRON_SECRET` selbst (SHA-256 + `timingSafeEqual`, mind. 16 Zeichen, sonst nie). GET (Vercel Cron) und POST (pg_net).
- **Auslöser: Supabase `pg_cron` + `pg_net` (Eddy, 18.12.2026):** Zuerst „kein Auslöser, erst mit Resend checken“, dann Freigabe „über Supabase“. Gewählt statt Vercel-Cron, weil stündlich dort nur mit Pro geht; jede Stunde ist nötig, weil jeder Tag und Stunde selbst wählt (die meisten Läufe finden niemanden). Resend-„geplant senden“ verworfen: Inhalt wäre beim Planen eingefroren. Geheimnis im Vault, nicht in der Migration. Ohne `CRON_SECRET` in Vercel antwortet die Route 401 – der Job ist dann harmlos.
- **Mail-Layout:** `baueMailHtml` um `bloeckeHtml` erweitert (vom Aufrufer escaped), statt das Layout für verschachtelte Listen umzubauen.
- **Migration** `20261218_abnahme_gerda.sql` rein additiv; vor/nach md5 der abgeschlossenen Protokolle, der Mängelliste und von `gerda_tasks` identisch. Prüfungen direkt in der Datenbank in einem Block, der am Ende absichtlich abbricht (nichts bleibt stehen): Übertragen, zweiter Klick, fremder Punkt, Abgleich hin/zurück, Hauptstatus, gelöschte Teil-/Hauptaufgabe, Unique Gerda-Person und Plan-Slot, RLS als Mitarbeiter (eigene/fremde Einstellung, Historie unsichtbar, Funktion verweigert), Umbenennen.

### Lessons
- **Pfad ohne Anmeldung zuerst im Proxy prüfen:** Eine Route, die extern aufgerufen wird (Cron, Webhook), landet sonst still auf `/login` (302 statt 401) – der Aufrufer meldet keinen Fehler.
- **Datenbank-Tests ohne Rückstände:** `do $$ … raise exception 'ERGEBNIS: %', out; $$` rollt alles zurück und liefert das Ergebnis in der Fehlermeldung; `set local role authenticated` + `request.jwt.claims` prüft RLS als echter Mitarbeiter.
- **Auftrag vs. Bestand:** Der Auftrag nannte drei abgeschlossene Protokolle, tatsächlich sind es acht – Fingerabdruck immer über alle nehmen, nicht über die genannten.

## 2026-12-18 – Abnahme: Datum auf dem PDF wählbar (1.27.1)

- **Datumsfeld neben „PDF (neu) erzeugen“** (nur CEO/Admin), vorbelegt mit dem Abschlussdatum, `max` = heute. Ein geändertes Datum steht im neuen PDF und wird `abgeschlossen_at` (Listen, Online-Link, Dateiname); die Uhrzeit bleibt, das Datum der Unterschriften bleibt. Keine Migration.
- **Schreiben über Service-Role:** Der Sperr-Trigger `abnahme_guard_protokoll` lässt bei abgeschlossenen Protokollen für angemeldete Nutzer nur PDF-, Adress-, Link- und Checkout-Felder zu, nicht `abgeschlossen_at` (live geprüft am 18.12.2026). Statt den Trigger aufzuweichen, schreibt `pdfNeuErsetztAction` mit Datum Pfade und Datum in einem Update über den Service-Role-Client (Berechtigung vorher über `nurFinance`, nur diese ID, nur Status „abgeschlossen“) – wie beim Löschen und bei den Foto-Originalen. Ohne Datum unverändert mit dem Nutzer-Client.

### Lessons
- **Auftrag sagt „keine Migration“ ≠ geht ohne:** Jede neue Schreibstelle an abgeschlossenen Protokollen gegen die Ausnahmeliste des Sperr-Triggers prüfen. Die erste Fassung hätte erst nach Upload und Verlaufseintrag mit „Das Abnahmeprotokoll ist abgeschlossen“ abgebrochen.

## 2026-12-18 – Abnahme: ein Datum je Protokoll (1.27.2)

- **Eddy:** „Es darf nur das Datum verwendet werden, was ich jetzt eintragen will“ – beim Abschluss und beim „PDF neu erzeugen“. Bisher standen unter den Unterschriften deren eigene Zeitpunkte, die vom Abnahme-Datum abweichen konnten.
- **Beim Anzeigen, nicht in den Daten:** `unterschriftDatum(doc, u)` = Abschlussdatum → eingetragenes Abnahme-Datum → (nur im Entwurf) Unterschriftszeitpunkt. Genutzt im PDF und auf der Online-Link-Seite. Der echte Zeitpunkt bleibt gespeichert (Nachweis, wann wirklich unterschrieben wurde) – und es muss nichts an gesperrten Zeilen abgeschlossener Protokolle geschrieben werden. Keine Migration.
- **Zeitfelder je Unterschrift entfallen** auf der Abschluss-Seite (aus 1.26.3): Sie hätten auf dem PDF keine Wirkung mehr. Es gibt nur noch „Datum / Uhrzeit der Abnahme“.
- **Bestand:** Vorhandene PDFs bleiben, wie sie sind. Die neue Regel greift beim nächsten Abschluss oder „PDF neu erzeugen“; der Online-Link zeigt sie sofort.

## Wochenplanung, Schritt 1 (1.28.0)

- **Planungsrolle getrennt von CEO/Admin.** `plan_rolle()` gibt nur die Rolle aus `plan_rollen` zurück, nie wegen Adminrechten. Ein Admin ohne Planungsrolle ändert keinen Plan und sieht keine Qualifikationen. Ausnahmen (entschieden 23.12.2026): Rollen und Arbeitszeiten ändern nur CEO/Admin.
- **Vertretung gilt immer**, nicht nur bei Abwesenheit der Leitung (entschieden 23.12.2026).
- **Arbeitszeit als ganzer Satz ab Datum.** Eigener Satz vor Standard, fehlender Wochentag = frei. Auswertung nur über `lib/wochenplanung/arbeitszeit.ts`.
- **Kataloge werden nicht gelöscht**, sondern deaktiviert. Personen in der Planung lassen sich in der Mitarbeiterverwaltung nur deaktivieren.
- **Kommissionen, Dokumente, Bestellliste:** RLS je App-Freischaltung. Personal sieht nur Dokumente der Art `oberflaeche`, Abnahme liest und legt Kommissionen an, ändert sie aber nicht.
- Regeln prüfen: `node scripts/rls-test.mjs`. Details: `docs/WOCHENPLANUNG.md`.
