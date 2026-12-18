# Modul Gerda (`/gerda`)

Aufgabenliste der Werkstatt/des Büros. Seit dem Umzug (17.11.2026) liegt Gerda in Supabase (`gerda_tasks`, `gerda_persons`, `gerda_customers`, `gerda_feedback`; Migration `20261117_gerda_tables.sql`), Zugriff über den App-Haken „Gerda“ (`has_app_access('gerda')`, CEO/Admin immer). Die App selbst liegt unter `app/(app)/gerda/_gerda/` und liest/schreibt direkt per Supabase-Client mit Live-Aktualisierung.

## Datenmodell (Kurz)

- `gerda_tasks`: `id` Text (UUID), `person` = Name der Gerda-Person als Text, `kunde`, `kommissions_nummer`, `priorisierung` 1–3, `bezeichnung`, `aufgabe`, `deadline`/`eingetragen_am` als Text `YYYY-MM-DD` (leer = keine Frist), `created_at` ISO-Text, `erledigt`, `sort_order`, `parent_id` (Teilaufgabe; Hauptaufgaben haben `null` oder `''`).
- `gerda_persons`: nur Vornamen (Primärschlüssel `name`). Umbenennen in Gerda ändert den Schlüssel und die `person` aller Aufgaben.
- `gerda_customers`: Kundenliste; Gerda legt den Kunden beim Speichern einer Aufgabe an.

## Mitarbeiter ↔ Gerda-Person (ab 1.27.0)

`employees.gerda_person` (FK auf `gerda_persons.name`, `on update cascade`, `on delete set null`, eindeutig). Der Admin ordnet einmal zu: *Admin → Mitarbeiter → Bearbeiten → Gerda-Person* oder *Admin → Gerda-Mails → Einstellungen*. Vorschlag per Vorname (gleich oder Anfang: „Tobi“ → „Tobias“), gilt erst mit „Zuordnen“. „Eddy“ ↔ „Edmund“ erkennt die Vorbelegung nicht – von Hand zuordnen. Umbenennen in Gerda zieht die Zuordnung mit (geprüft).

## Abnahme → Gerda (ab 1.27.0)

Details in `docs/ABNAHME.md` („Mängel in die Gerda“). Kurz: Knopf „In Gerda übertragen“ auf Mängelliste und Protokollseite; eine Hauptaufgabe je Protokoll, je offenem, intern verantwortetem Punkt eine Teilaufgabe beim durchführenden Mitarbeiter; „behoben“ hakt ab (Datenbank-Trigger), nie umgekehrt.

## Wochen-Mail (ab 1.27.0)

Jeder Mitarbeiter mit Gerda-Person, Gerda-Zugriff und E-Mail bekommt seine offenen Aufgaben per Mail.

- **Inhalt** (`lib/gerda/wochenmail.ts`): Betreff „Deine offenen Aufgaben – KW n“, „Hallo {Vorname},“ (ohne Vorname „Hallo,“), Anzahl und Überfällige, Block „Überfällig“ oben (rot), danach Gruppen „Kunde · Kommission Nr.“ (ohne Kunde „Ohne Kunde“ am Ende), Teilaufgaben eingerückt unter ihrer Hauptaufgabe, „(bis TT.MM.JJJJ)“ nur mit Frist, Priorität 1 dezent markiert, Knopf „Gerda öffnen“ (`<Basis>/gerda`, Basis aus `lib/app-url.ts`; nicht angemeldet → Login → zurück auf `/gerda`). Alle Texte escaped. Offene Teilaufgaben einer erledigten Hauptaufgabe stehen unter deren Titel; die Hauptaufgabe zählt dann nicht mit.
- **Zeitplan** (`lib/gerda/zeitplan.ts`, Tabelle `gerda_mail_einstellungen`): An/Aus, mehrere Wochentage (ISO 1–7), volle Stunde, Europe/Berlin. Fehlt die Zeile, gilt **Sonntag 11:00, an**. Einstellbar unter *Mein Konto → Wochenübersicht Gerda* (nur mit Gerda-Zugriff und Gerda-Person) und von CEO/Admin für alle.
- **Lauf** `GET|POST /api/gerda/wochenmail` mit `Authorization: Bearer <CRON_SECRET>` (oder `x-cron-secret`), konstantzeitig geprüft, ohne Geheimnis 401 (`proxy.ts` lässt genau diesen Pfad ohne Anmeldung durch). Der Lauf nimmt die aktuelle volle Stunde (Slot) und verschickt an alle, deren Einstellung passt. Sommerzeit: fällt 02:00 aus, kommt die 2-Uhr-Mail um 03:00; im Herbst zählt nur das erste 02:00. Verpasste Läufe werden nicht nachgeholt.
- **Doppelversand-Schutz:** zuerst eine Zeile `(employee_id, slot, 'plan')` reservieren (Unique-Index), nur wer sie bekommt, sendet; Idempotency-Key `gerda/<Mitarbeiter>/<Slot>` an Resend. „Jetzt senden“ (Key `gerda/manuell/<Zeile>`) und „Erneut senden“ (gleicher Inhalt, aktuelle Adresse, Key `gerda/erneut/<Zeile>`) sind eigene Zeilen.
- **Status** je Zeile: gesendet, Fehler, keine E-Mail, leer – nicht gesendet (keine offenen Aufgaben), nicht konfiguriert (`MAIL_FROM_UPDATES`/`RESEND_API_KEY` fehlt), läuft (reserviert). Inhalt (Betreff, Text, HTML) wird immer gespeichert, auch bei „leer“ und Fehlern.
- **Admin** `/admin/gerda-mails`: Historie (Filter, Vorschau, Erneut senden), Einstellungen aller Mitarbeiter inkl. Gerda-Person und Warnungen (keine E-Mail / kein Zugriff / keine Person), „Jetzt senden“. Startseite: Hinweis bei Fehlern im letzten Lauf mit Empfängern (`gerda_mail_laeufe`), bis „Zur Kenntnis genommen“ oder ein späterer fehlerfreier Lauf.
- **Rechte:** Historie und Läufe nur CEO/Admin lesbar, niemand schreibt direkt (Service-Rolle in Route/Actions); Einstellungen: eigene Zeile oder CEO/Admin (RLS + Server Action).
- **Absender** `MAIL_FROM_UPDATES` (kein Rückfall). Testen nur mit `MAIL_REDIRECT_TO`.

### Auslöser einschalten (nach Freigabe)

**Stand 18.12.2026: Supabase `pg_cron` + `pg_net` ist eingerichtet** (Job `gerda-wochenmail`, jede volle Stunde, Migration `20261218_gerda_cron.sql`). Das Geheimnis liegt im Vault als `gerda_cron_secret`. Der Job ruft die Route mit `x-cron-secret` auf; solange `CRON_SECRET` in Vercel fehlt oder abweicht, antwortet sie 401 und es passiert nichts. Antworten prüfen: `select status_code, content from net._http_response order by id desc limit 5;`

Scharf wird der Versand erst, wenn in Vercel (Production) gesetzt sind: `CRON_SECRET` (gleicher Wert wie im Vault), `RESEND_API_KEY`, `MAIL_FROM_UPDATES` – danach neu deployen. Zum Testen `MAIL_REDIRECT_TO` setzen.

Alternative (nicht gewählt):

- **Vercel Pro:** in `vercel.json` ergänzen und deployen (Vercel schickt `Authorization: Bearer $CRON_SECRET` selbst):
  ```json
  "crons": [{ "path": "/api/gerda/wochenmail", "schedule": "0 * * * *" }]
  ```
- **Supabase (gewählt), zum Nachbauen:**
  ```sql
  select vault.create_secret('<CRON_SECRET>', 'gerda_cron_secret');
  select cron.schedule('gerda-wochenmail', '0 * * * *', $$
    select net.http_post(
      url := 'https://intern.grabner.design/api/gerda/wochenmail',
      headers := jsonb_build_object('x-cron-secret', (select decrypted_secret from vault.decrypted_secrets where name = 'gerda_cron_secret')),
      timeout_milliseconds := 30000);
  $$);
  ```
  Abschalten: `select cron.unschedule('gerda-wochenmail');`
- Danach im Changelog einen Eintrag mit `news`/`mail` zur Wochen-Mail ergänzen (1.27.0 erwähnt sie bewusst noch nicht).

## Migration

`supabase/migrations/20261218_abnahme_gerda.sql` (rein additiv, idempotent; am 18.12.2026 eingespielt). Rollback: `../Backup/abnahme-gerda-2026-12-18/rollback/20261218_abnahme_gerda_rollback.sql` (lässt in Gerda angelegte Aufgaben stehen).
