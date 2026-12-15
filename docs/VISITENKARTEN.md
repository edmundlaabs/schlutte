# Visitenkarten

Digitale Visitenkarten je Brand: öffentliche Kontaktseite, vCard, QR-Code, Statistik. Pflege nur durch CEO/Admin.

## Stand

| Phase | Inhalt | Stand |
|---|---|---|
| 1 | Datenmodell, Zugriffsregeln, Übersicht, Anlegen/Bearbeiten (inkl. Externe), Kontaktseite A3, vCard, QR-Export, Zählung, Statistik | umgesetzt (1.21.0) |
| 2 | QR-Wallpaper B2.3 „Lack vollflächig“ mit Finish-Auswahl und Hintergrund-Bibliothek, iPhone und Android | umgesetzt (1.22.0; BF2 in 1.21.0) |
| 3 | Wallet-Pässe (Apple, Google) – Schnittstelle `lib/visitenkarten/wallet.ts`, Schalter `NEXT_PUBLIC_VISITENKARTEN_WALLET=1` | zurückgestellt, ausgeblendet |
| 4 | NFC-Karte (eigene Phase) – Schalter `NFC_AKTIV` in `lib/visitenkarten/url.ts` | eingeblendet: NFC-Adresse, Zählung, Statistik; Druck-PDF offen (Entwurf D) |

## Adressen

- Kontaktseite: `https://intern.grabner.design/k/<slug>` (öffentlich, ohne Login, `noindex`, kein Referrer).
- QR-Code: `…/k/<slug>?s=qr`, NFC-Karte: `…/k/<slug>?s=nfc`, ohne Parameter = Link. Die Seite entfernt den Parameter nach dem Zählen aus der Adresszeile.
- `?vorschau=1` (Knopf „Kontaktseite öffnen“ im Admin) zählt nicht.
- Slug = `vorname-nachname-brand` (Umlaute umgeschrieben, Akzente entfernt, sonst `-`), Dubletten `-2`, `-3` …; wird nur beim Anlegen erzeugt. Ein Trigger verhindert Änderungen; Ausnahme ist `visitenkarte_slug_aendern()` (Admin, mit Warnung).
- Inaktive Karte: `proxy.ts` liefert eine neutrale Seite im Brand mit Status 410 (eine Next-Seite kann keinen 410 setzen).

## Datenbank (`supabase/migrations/20261214_visitenkarten.sql`)

- `visitenkarten_inhaber`: Vor-/Nachname, `is_external`, `employee_id` (→ `employees.id`, eindeutig), Notizen, `einwilligung_am`/`einwilligung_von`.
- `visitenkarten`: je Inhaber höchstens eine Karte je Brand (`brand` als Text mit Check), `slug` eindeutig, Kontaktfelder, `links` (jsonb), Bildpfade, `is_active`. Brand und Inhaber sind nach dem Anlegen fest. Externe nur mit Einwilligung aktiv (Trigger).
- `visitenkarten_events`: nur `card_id`, `type`, `source`, `created_at`. Keine IP, kein User-Agent, keine Cookies.
- Zugriffsregeln: Tabellen nur für `app_role() in ('ceo','admin')`; anon hat keine Tabellenrechte.
- `visitenkarte_public(slug)`: einziger öffentlicher Lesezugriff – aktive Karte mit freigegebenen Feldern, inaktive nur mit Brand.
- `visitenkarte_event(slug, type, source)`: nur Service-Role (Server-Routen `/k/[slug]/e` und `/k/[slug]/vcard`), höchstens 120 Ereignisse je Karte und Minute.
- `visitenkarten_statistik(von, bis)`: Summen je Karte, Tag, Art, Herkunft.
- Speicherbereich `visitenkarten` (privat): `fotos/<karte>/…`, `wallpaper/<karte>/…`. Das Foto liefert `/k/[slug]/foto` nur für aktive Karten aus.

## Wallpaper (B2.3 „Lack vollflächig“)

- `GET /visitenkarten/karte/<id>/wallpaper` (nur Admin): PNG. `?geraet=iphone` (1290 × 2796, Standard) oder `android` (1440 × 3200), `?inline=1` = Anzeige statt Download (Vorschau). Eigenes Wallpaper: `GET /visitenkarte/<brand>/wallpaper?geraet=…`.
- Erzeugung mit `next/og` (Satori/Resvg) in `lib/visitenkarten/wallpaper-bild.tsx`, Bildvorbereitung und Helligkeitsmessung mit `sharp`; Maße in `wallpaper-layout.ts` (Basis 1290 × 2796, Android proportional zur Breite).
- Aufbau (1290 × 2796): Logo x 96 / y 830 (48 hoch); Position als Overline y 1000 (48 px, Versalien, +12 px); Name 28 px darunter, zweizeilig 140 px (lange Namen kleiner); QR 640 px inkl. 4 Module Ruhezone, Module bündig bei x 96, oben y 1440, freistehend ohne Fläche; Kurzadresse y 2120 (26 px, ohne URL). Freie Zonen oben 0–640, unten ab 2380.
- Schrift: höllental PP Neue Montreal Book 400 für alles (Light gibt es nicht), sonst IBM Plex Sans 400.
- Hintergrund, in dieser Reihenfolge: gewähltes Bild aus der Bibliothek → höllental-Finish (`wallpaper_finish`, Standard `shadow`) → Grundfarbe des Brands (Platzhalter für Grabner Design / grabner projects).
- Finishes: `public/visitenkarten/hoellental/finishes.json` (aus dem Paket „hoellental-wallpaper-grafiken“) mit Texturen je Gerät und Logos; gelesen über `lib/visitenkarten/finishes.ts`. Schrift-, QR- und Logofarbe fest aus der Datei (weiß auf Chocolate, Plant, Ocean, Shadow; #080808 auf Dust, Sand, Earth). Ein Test prüft, dass das jeweils die Farbe mit dem besseren Kontrast ist (mind. 4,5 : 1).
- Bibliothek (`visitenkarten_hintergruende`, Dateien unter `hintergruende/<uuid>.jpg` im privaten Speicher): nur CEO/Admin laden hoch und löschen; jede Karte jedes Brands kann ein Bild wählen. Gelöschte Bilder → Karten fallen auf Finish bzw. Brand-Farbe zurück. Bei Bildern misst die App die mittlere Helligkeit im Bereich hinter Logo, Text und Code und nimmt fast schwarz oder weiß – was mehr Kontrast hat.
- Geprüft: alle sieben Finishes, iPhone und Android, helle und dunkle Bibliotheksbilder, alle Brands maschinell gelesen (BarcodeDetector), auch die weißen (invertierten) Codes. Kameratest iPhone/Android steht aus.

## Eigene Karte im Kopfbereich

- Button „Visitenkarte“ links neben News, nur wenn der angemeldete Mitarbeiter (über `employee_id`) mindestens eine aktive Karte hat.
- Panel wie der Kalender: großer QR-Code (schwarz auf weiß), bei mehreren Karten Reiter je Brand; die zuletzt gewählte merkt sich das Gerät.
- Daten: `lib/data/visitenkarten-eigene.ts` liest per Service-Role nur die eigenen aktiven Karten (Mitarbeiter haben per RLS keinen Tabellenzugriff). Eigenes Wallpaper: `GET /visitenkarte/<brand>/wallpaper`.

## Zählung

- Aufruf: zählt der Browser nach dem Laden (`components/visitenkarten/Zaehler.tsx` → `POST /k/[slug]/e`). Linkvorschauen und Crawler führen kein JavaScript aus; zusätzlich Bot-Filter über den User-Agent (nur im Speicher) und eine Bremse je Gerät-Adresse und Karte (10 je 10 Minuten, nur im Speicher der Serverinstanz).
- Gespeicherter Kontakt: beim Abruf von `/k/[slug]/vcard`, gleiche Filter. Downloads im Admin zählen nicht.

## Brands (`lib/visitenkarten/brands.ts`)

Konfiguration im Code. Fest je Brand: Website, Instagram, LinkedIn (Standard der Karte, je Karte überschreibbar), Logo (weiß, `public/visitenkarten/*.svg`). Unten auf jeder Karte steht die Leiste mit allen drei Logos (`LOGO_LEISTE`). Fehlende Unterlagen sind mit `TODO: Brand-Unterlagen fehlen` markiert und erscheinen im Admin als Hinweis:

- Schriften (CI): höllental PP Neue Montreal, Grabner Design und grabner projects IBM Plex. PP Neue Montreal liegt nicht im Repo, sondern im privaten Bucket unter `schriften/` (Book, Medium); `lib/data/visitenkarten-schrift.ts`, Route `/k/schrift/<datei>`.
- Grabner Design: Schrift und Farben fehlen; wegen der weißen Logos vorerst dunkler Grund wie höllental.
- grabner projects: Ort Basel (Schweiz) eingetragen; Firmierung, Straße/PLZ, Farben fehlen; kein Instagram/LinkedIn. Ohne Adresse entfällt das Feld „Route“. Das Logo ist aus der senkrechten Vorlage 90° im Uhrzeigersinn gedreht.

## Tests

`node --test lib/visitenkarten/visitenkarten.test.ts`: Slug (Umlaute, Dubletten, Stabilität), vCard-Inhalt und Faltung, Bot-Filter, Bremse, Statistik, Prüfungen der Migration (keine Besucherdaten, öffentliche Felder).
Die Zugriffsregeln wurden vor dem Einspielen mit PGlite geprüft (Admin, Mitarbeiter, anon, Service-Role; zwei Läufe der Migration).
