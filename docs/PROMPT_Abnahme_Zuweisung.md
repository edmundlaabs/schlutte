# Auftrag: Abnahme – Protokoll einem Mitarbeiter zuweisen + Benachrichtigung per E-Mail

Arbeitsverzeichnis: `schlutte_develop` (Next.js 16 + Supabase). Modul `/abnahme` besteht.
Ziel: Ein vorbereitetes Abnahmeprotokoll wird einem Mitarbeiter zugewiesen. Er bekommt eine Mail mit Link und kann direkt mit der Abnahme starten, prüfen oder ergänzen.

## Vorher lesen
`CLAUDE.md`, `AGENTS.md` (Next.js 16: Doku in `node_modules/next/dist/docs/`), `DECISIONS.md`, `docs/ABNAHME.md`, `docs/PROMPT_Update_Mails.md`, dann:
- `app/(app)/abnahme/actions.ts` → `aendereMitarbeiterAction` (Basis, wird erweitert)
- `components/abnahme/MitarbeiterAendern.tsx` (wird zu „Zuweisen“)
- `app/(app)/abnahme/protokoll/[id]/page.tsx` (Zeile „Mitarbeiter“)
- `lib/mail/send.ts` (Resend, `MAIL_FROM_UPDATES`, `MAIL_REDIRECT_TO`), `lib/mail/layout.ts` (`baueMailHtml`)
- `app/(app)/admin/updates/actions.ts` (wie Update-Mails Absender und Empfänger auflösen)
- `lib/install.ts` (Basis-URL über `NEXT_PUBLIC_APP_URL`)
- `proxy.ts` (Login-Weiterleitung zurück auf die Zielseite)

## Vorgaben (entschieden)
1. **Ort:** nur auf der Protokoll-Detailseite. „Mitarbeiter ändern“ wird zu **„Zuweisen“**. Nur für nicht abgeschlossene Protokolle (wie heute).
2. **Absender:** `MAIL_FROM_UPDATES` (Schlutte-Absender wie die Update-Mails). Kein Rückfall auf `MAIL_FROM`.
3. **Reply-To:** E-Mail der Person, die zuweist. Ohne E-Mail: kein Reply-To.
4. **Optionale Notiz** beim Zuweisen (Freitext, max. 500 Zeichen), erscheint in der Mail.
5. **Keine Mail an sich selbst:** Weist sich jemand selbst zu, wird nur gespeichert.
6. **Bisheriger Mitarbeiter** wird bei Neuzuweisung **nicht** informiert.
7. **„Benachrichtigung erneut senden“**: Knopf auf der Detailseite, schickt die Mail an den aktuell zugewiesenen Mitarbeiter erneut (mit der zuletzt gespeicherten Notiz). Nicht sichtbar, wenn man selbst zugewiesen ist.
8. Mail geht bei jeder Zuweisung an eine andere Person automatisch raus, kein Abwahl-Haken.

## Mailinhalt
Zentrale Stelle (Template + Text, z. B. `lib/abnahme/zuweisung-mail.ts`), HTML über `baueMailHtml`, Textfassung als Fallback. Ton (du/Sie, Grußformel, Footer) wie die bestehenden Update-Mails an Mitarbeiter, nichts Neues erfinden.

**Betreff:** `Abnahmeprotokoll vorbereitet – {Kunde}, {Projekt}`
- Ohne Projekt: `– {Kunde}, Kommission {Nr.}`; ohne beides: nur `– {Kunde}`.
- `[TEST → …]`-Präfix bei `MAIL_REDIRECT_TO` bleibt (kommt aus `send.ts`).

**Text:**
> Hallo {Vorname},
>
> {Name Zuweisender} hat dir ein Abnahmeprotokoll zugewiesen.
>
> **Abnahmeprotokoll vorbereitet:**
> Kunde: {Kunde}
> Projekt: {Projekt}
> Kommission: {Nr.}
> Notiz: {Notiz}
>
> [Abnahmeprotokoll öffnen]
>
> Oder diesen Link kopieren: {Link}

Regeln:
- Zeilen Projekt, Kommission, Notiz nur, wenn befüllt. Keine Platzhalter wie „—“.
- Anrede mit Vorname aus `employees`; fehlt er: „Hallo,“.
- Link = `{NEXT_PUBLIC_APP_URL}/abnahme/protokoll/{id}` (Basis über die vorhandene Funktion in `lib/install.ts`, nicht hart codiert – Domain zieht auf `intern.grabner.design` um).
- Link muss nach dem Login wieder auf das Protokoll führen. In `proxy.ts` prüfen, sonst ergänzen (nur relative Ziele zulassen, kein Open Redirect). Test.
- Kunden- und Projektnamen im HTML escapen.

## Ablauf in der App
- Auswahl: aktive Mitarbeiter. Mitarbeiter **ohne E-Mail** in der Liste mit „(keine E-Mail)“; Zuweisen trotzdem möglich, Hinweis „Gespeichert, keine Mail – keine E-Mail hinterlegt“.
- Mitarbeiter **ohne Zugriff auf die App „abnahme“**: in der Liste markieren und beim Zuweisen Hinweis „hat keinen Zugriff auf Abnahme – Link funktioniert für ihn nicht“. Zuweisung nicht blockieren, Mail trotzdem nicht schicken. Rechteprüfung über die vorhandene Berechtigungslogik (`requireAppAccess` bzw. deren Datenquelle), nicht neu bauen.
- `MAIL_FROM_UPDATES` fehlt oder Resend nicht konfiguriert: Zuweisung wird gespeichert, Meldung „Gespeichert, Mail nicht verschickt: nicht konfiguriert“. Kein stiller Fehler.
- Erst speichern, dann Mail. Schlägt die Mail fehl, bleibt die Zuweisung bestehen, Fehler wird angezeigt und protokolliert.
- Auf der Detailseite unter „Mitarbeiter“: „zugewiesen von {Name} am {Datum}“ und Status der letzten Benachrichtigung (gesendet / Fehler / keine Mail).

## Daten
- Neue Tabelle `abnahme_zuweisungen` (Migration `2026xxxx_abnahme_zuweisung.sql`):
  `id, protokoll_id (FK, on delete cascade), an_employee_id, an_email, von_employee_id, notiz, mail_status ('gesendet','fehler','keine_mail','selbst'), fehler, umgeleitet_an, resend_id, created_at`.
  RLS wie die übrigen `abnahme_*`-Tabellen.
- `abnahme_versand` **nicht** verwenden (ist das Kundenversand-Protokoll, Wiederholungslogik und Anzeige hängen daran).
- `abnahme_protokolle`: `mitarbeiter_id` / `mitarbeiter_name` wie bisher setzen, `rev` hochzählen. Keine weiteren Spalten nötig, „zugewiesen von/am“ kommt aus der letzten Zeile in `abnahme_zuweisungen`.
- Altdaten bleiben unverändert. Abgeschlossene Protokolle (Costantini, Wagener, Stadt Kandern) werden nicht angefasst.
- Ablauf ist immer: **Erstellen → Protokoll prüfen/ergänzen → Abnahme/Begehung starten.** Es gibt kein Aus-/Einchecken, Zuweisen hängt an nichts dergleichen.
- Zuweisen ist eine Online-Aktion auf der Detailseite. Einzige Prüfung: Liegt auf einem Gerät noch eine ältere lokale Kopie (vor der Zuweisung offline gespeichert), darf deren Sync den neuen Mitarbeiter nicht stillschweigend zurücksetzen. Der Abgleich (`lib/abnahme/abgleich.ts`, Kopffeld „mitarbeiter“) und `app/api/abnahme/sync/route.ts` (Zeile mit `mitarbeiterId ?? ctx.employee?.id`) prüfen: Die Zuweisung vom Server muss gewinnen, solange auf dem Gerät der Mitarbeiter nicht bewusst geändert wurde. Test.

## Sicherheit beim Testen
- Nur mit gesetztem `MAIL_REDIRECT_TO` testen. Vorher fragen, welche Adresse.
- Keine Mail an echte Mitarbeiter, bevor ich freigebe.

## Tests
- Mail-Text: Betreff-Varianten (mit/ohne Projekt, ohne Kommission), fehlender Vorname, Notiz leer/befüllt, Escaping.
- Action: Selbstzuweisung → keine Mail; ohne E-Mail → `keine_mail`; ohne App-Zugriff → keine Mail + Hinweis; nicht konfiguriert → Zuweisung gespeichert; abgeschlossenes Protokoll → Fehler.
- „Erneut senden“: nimmt aktuellen Mitarbeiter und letzte Notiz.
- Login-Weiterleitung auf `/abnahme/protokoll/{id}`.

## Bericht am Ende
- Was gebaut, Migration, Reihenfolge der Ausführung.
- Befund Sync/Abgleich beim Mitarbeiter und Lösung.
- Screenshots: Zuweisen-Dialog, Detailseite mit Status, Mail (HTML).
- `docs/ABNAHME.md`, `lib/changelog.ts` (nächste Version) und `DECISIONS.md` fortgeschrieben.
