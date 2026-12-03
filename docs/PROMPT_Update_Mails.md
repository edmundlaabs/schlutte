# Prompt: Update-Info per Mail an alle Mitarbeiter

Stand 03.12.2026. Basis: `origin/main`.

## Vorbereitung (zwingend)

1. Lies CLAUDE.md/AGENTS.md, DECISIONS.md inkl. Lessons, `lib/mail/send.ts`, `lib/mail/layout.ts`, `lib/changelog.ts`, `lib/data/release-notes.ts`, `lib/auth/admin-guard.ts`, `lib/auth/app-role.ts`, `lib/data/employees.ts`, `lib/data/auth-admin.ts` (`emailSharedWithOthers`).
2. Nicht committete Änderungen nicht verwerfen: erst sichern (Stash oder Sicherungs-Commit auf eigenem Zweig), melden, was gesichert wurde. Neuer Zweig von `origin/main`, z. B. `update-mails`.
3. Diesen Prompt nach `docs/PROMPT_Update_Mails.md` legen.
4. Erst planen, Plan kurz ausgeben (Dateien, Migration, Tests), dann umsetzen. Backup der betroffenen Dateien nach `../Backup/update-mails-<datum>/`.
5. `npm test`, `npm run lint`, `npx tsc --noEmit` grün. Playwright-Screenshots (Desktop und iPad 820×1180, Light/Dark) der Admin-Seite und der Mail-Vorschau nach `../Claude outputs/update-mails/`.

## Ziel

Admin oder CEO entscheidet, wann eine Update-Info rausgeht. Die Mail erklärt den Mitarbeitern (vor allem Schreinern) kurz, was sich geändert hat und warum. Kein automatischer Versand.

## Feste Regeln

- Senden dürfen nur Rollen `admin` und `ceo` (`hasAdminRights`), serverseitig geprüft (Server Action und RLS), nicht nur im UI ausgeblendet.
- Absender: `Schlutte <schlutte@grabner.design>` über neue Umgebungsvariable `MAIL_FROM_UPDATES`. Fehlt sie, wird nicht gesendet und die Seite sagt es ausdrücklich. Prüfen, ob die Domain `grabner.design` bei Resend verifiziert ist (bzw. dieselbe Domain wie `MAIL_FROM`), im Bericht nennen.
- Reply-To = E-Mail des auslösenden Admins/CEO, damit Rückfragen ankommen. Ohne E-Mail: info@grabner.design.
- `MAIL_REDIRECT_TO` (Testschutz) greift auch hier. `MAIL_COPY_TO` (interne Kopie der Abnahme-Mails) greift hier nicht.
- Migration idempotent, RLS wie bei den übrigen Admin-Tabellen, Rollback-SQL ins Backup. Ich führe sie im Supabase SQL-Editor aus.
- Fehler während der Umsetzung als Lesson in DECISIONS.md.

## 1 · Mailtext: kurz, sachlich, für Schreiner

### Neues Feld im Changelog

- `ChangelogEntry` bekommt optional `mail?: string[]`: je Punkt ein Satz, was neu ist, plus warum (Nutzen für die Arbeit). Kein Technikvokabular: keine Begriffe wie Sync, Migration, RLS, Popup, Server, Cache, Version, Bug-IDs.
  - Gut: „Abnahme: Fotos lassen sich jetzt direkt am Prüfpunkt machen. So ist klar, welches Foto zu welchem Mangel gehört.“
  - Schlecht: „Prüfpunkt-Fotos werden im ProtokollDoc gespeichert und beim Sync abgeglichen.“
- Reine Admin- oder Technik-Änderungen bekommen keinen Mailpunkt.
- Für die bestehenden Einträge ab 1.11.0 `mail` nachtragen (max. 3–5 Punkte je Version, Wichtiges zuerst). Mir die Texte im Bericht zur Abnahme zeigen.
- Regel in AGENTS.md/DECISIONS.md ergänzen: Jeder neue Changelog-Eintrag mit Wirkung für Mitarbeiter bekommt `mail`-Punkte in diesem Ton.

### Vorbefüllung

- Standard: alle Versionen seit dem letzten Versand zusammengefasst in einer Mail (es kommen oft mehrere Versionen am Tag). Versionen lassen sich per Haken ab- oder zuwählen.
- Quelle je Version: `mail` → sonst `highlights` (Titel + Text) → sonst nichts (Version wird als „ohne Mailtext“ markiert, nicht still die technische `changes`-Liste nehmen).
- Doppelte Punkte über mehrere Versionen hinweg nur einmal.
- Text ist vor dem Senden frei bearbeitbar (Betreff, Einleitung, Punkte).

### Aufbau der Mail

- Betreff: `Schlutte – was ist neu ({Datum})`
- Text:

  > Hallo {Vorname},
  > in der Schlutte hat sich Folgendes geändert:
  > • {Punkt} • {Punkt}
  > [In der Schlutte ansehen]
  > Fragen? Einfach auf diese Mail antworten. {Vorname Nachname des Absenders}

- Button-Link öffnet die Schlutte (NEWS / „Was ist neu“). Basis-URL wie beim Abnahme-Link, nichts hartkodieren.
- HTML über `lib/mail/layout.ts` (Grabner-Design-Branding), Textfassung als Fallback. Ohne Vorname: „Hallo,“.

## 2 · Empfänger

- Alle Mitarbeiter mit `is_active = true` und gültiger E-Mail (`istEmail`).
- Nur eigene Adressen: Adressen, die mehrere Mitarbeiter teilen, fallen raus (gleiche Logik wie `emailSharedWithOthers`, keine zweite Implementierung). Im Dialog als „ausgeschlossen: geteilte Adresse“ sichtbar.
- Jede Adresse nur einmal (Groß-/Kleinschreibung, Leerzeichen normalisieren).
- Im Bestätigungsdialog lassen sich einzelne Empfänger abwählen.
- Keine Abmeldemöglichkeit (Entscheidung Eddy).

## 3 · Admin-Seite `/admin/updates`

- Neue Kachel/Navigationseintrag im Admin-Bereich „Update-Mails“, sichtbar für admin und ceo.
- Oben: Entwurf (vorbefüllt wie oben) mit Versionen-Auswahl, Betreff, Text.
- Knöpfe in dieser Reihenfolge:
  1. Vorschau – zeigt die Mail im HTML-Layout.
  2. Testmail an mich – nur an die eigene Adresse, Betreff mit `[TEST]`.
  3. An alle senden – Bestätigungsdialog mit Empfängerliste (Anzahl, Namen, ausgeschlossene mit Grund), Absender, Betreff. Erst nach Bestätigung senden.
- Fortschritt beim Senden über die vorhandene Fortschrittsanzeige (1.12.1).
- Darunter: Verlauf der Versände (Datum, gesendet von, Versionen, Anzahl erfolgreich/fehlgeschlagen). Klick zeigt Empfänger mit Status und Fehlertext.
- „Erneut senden an Fehlgeschlagene“ je Versand. Nie an bereits erfolgreich Belieferte.

## 4 · Versand

- `lib/mail/send.ts` erweitern statt neu bauen: optional `from`, `replyTo`, `idempotencyKey`; neue Funktion für den Resend-Batch-Endpunkt (`/emails/batch`, Blöcke à max. 100). Aktuelle Limits von Resend in der Doku prüfen und im Bericht nennen.
- Jeder Empfänger bekommt eine eigene Mail (persönliche Anrede, keine sichtbaren fremden Adressen, kein Sammel-BCC).
- Idempotency-Key je Empfänger aus Versand-ID + Mitarbeiter-ID, damit Doppelklick oder Neuladen nichts doppelt verschickt.
- Doppelversand-Schutz zusätzlich in der DB (siehe Migration): ein Versand im Status „läuft“ sperrt weitere Versände.
- Fehler je Empfänger speichern, nie still verschlucken.

## 5 · Migration

- `update_mailings`: id, versionen (text[]), betreff, text (der tatsächlich gesendete Inhalt), gesendet_von (employee id), erstellt_am, status (`laeuft` / `fertig` / `teilweise`), anzahl_ok, anzahl_fehler.
- `update_mailing_empfaenger`: id, mailing_id, employee_id, email, status (`ok` / `fehler`), resend_id, fehler, gesendet_am. Unique (mailing_id, employee_id).
- RLS: lesen und schreiben nur `app_role() in ('ceo','admin')`.

## Tests

- Vorbefüllung: Zusammenfassung mehrerer Versionen, Quelle `mail` vor `highlights`, Version ohne Mailtext, Dubletten.
- Empfänger: inaktiv, ungültige Adresse, geteilte Adresse, doppelte Adresse in anderer Schreibweise.
- Rechte: Mitarbeiter ohne admin/ceo kann weder Seite noch Server Action nutzen.
- Batch-Aufteilung > 100, Idempotency-Key, „Erneut senden“ nur an Fehlgeschlagene.
- Testschutz `MAIL_REDIRECT_TO`.

## Bericht am Ende

- Was gebaut, welche Migration, Reihenfolge (Migration → Env `MAIL_FROM_UPDATES` in Vercel → Deploy).
- Status Domain-Verifizierung `grabner.design` bei Resend.
- Die nachgetragenen `mail`-Texte ab 1.11.0 zur Freigabe.
- Screenshots: Admin-Seite, Bestätigungsdialog, Mail-Vorschau.
- lib/changelog.ts, DECISIONS.md und AGENTS.md fortgeschrieben.
