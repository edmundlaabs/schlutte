# Prompt: Update-Mails – Bereiche/Überschriften live bringen (1.14.1)

Stand 03.12.2026. Basis: `origin/update-mails-bereiche` (Commit 8ebb719, ein Commit auf `origin/main` 30862fc).

## Ausgangslage

- Live auf `main` (PR #97, 1.14.0): Versionen per Haken an-/abwählbar, Empfänger einzeln abwählbar. Migration `20261206_update_mailings.sql` ist in Supabase ausgeführt.
- Nur auf Zweig `update-mails-bereiche`, **nicht gemergt**: Mailpunkte nach Bereich gegliedert mit Überschriften („Allgemein“ zuletzt), `# Bereich` im Textfeld bearbeitbar, „Alle auswählen / Alle abwählen“ im Bestätigungsdialog, Mailpunkte ab 1.11.1 auf Bereiche umgestellt.
- Geprüft: `tsc` grün, 239 Tests grün, Lint 0 Fehler. `next build` noch nicht gelaufen.

## Vorbereitung (zwingend)

1. Lies CLAUDE.md/AGENTS.md und DECISIONS.md inkl. Lessons.
2. Nicht committete Änderungen nicht verwerfen: erst sichern, melden, was gesichert wurde. `graphify-out/` (untracked) nicht anfassen und nicht committen.
3. Diesen Prompt nach `docs/PROMPT_Update_Mails_Bereiche_Merge.md` legen.
4. `git fetch origin`, Zweig `update-mails-bereiche` auschecken, prüfen, ob er noch direkt auf `origin/main` aufsetzt. Falls `main` weitergelaufen ist: auf `origin/main` rebasen, Konflikte melden.

## Aufgaben

1. **Version 1.14.1** (`package.json` und `lib/changelog.ts`). Changelog-Eintrag: Gliederung nach Bereichen, Alle an/ab im Empfängerdialog. Das ist eine reine Admin-Änderung, deshalb **kein** `mail`-Punkt (Regel aus AGENTS.md).
2. **Funktion prüfen:**
   - Vorbefüllung fasst weiter alle Versionen seit dem letzten Versand zusammen; Abwählen einer Version entfernt ihre Punkte, Überschriften ohne Punkte entfallen.
   - Einzelabwahl und „Alle an/ab“ arbeiten zusammen (Zähler stimmt, „An alle senden“ bei 0 Empfängern gesperrt).
   - Text- und HTML-Mail zeigen die Überschriften; Mail ohne Bereichsangabe landet unter „Allgemein“.
   - Bearbeitete `# Bereich`-Überschriften landen exakt so in der gesendeten Mail und im Verlauf (`update_mailings.text`).
3. **Checks:** `npm test`, `npm run lint`, `npx tsc --noEmit` **und `npm run build`** grün.
4. **Screenshots** (Desktop und iPad 820×1180, Light/Dark): Admin-Seite mit gegliedertem Entwurf, Bestätigungsdialog mit „Alle abwählen“, Mail-Vorschau mit Überschriften. Nach `../Claude outputs/update-mails-bereiche/`.
5. **Ausliefern:** Commit, Push, PR gegen `main` öffnen. Vercel-Preview-Build abwarten und Status prüfen (`gh pr checks` bzw. Vercel-Status am PR). Erst bei grünem Preview-Build mergen. Danach Produktions-Deploy prüfen und den Status im Bericht nennen.
6. Falls die Vercel-CLI verfügbar ist: prüfen, ob `MAIL_FROM_UPDATES` in Production gesetzt ist, und im Bericht nennen. Werte nicht ausgeben.

## Lesson (in DECISIONS.md eintragen)

- Fehler: Der Zweig `update-mails-bereiche` wurde gepusht, aber nicht gemergt. Der Bericht hat das nicht klar gesagt, Eddy ging davon aus, dass es live ist.
- Regel: Jeder Abschlussbericht nennt ausdrücklich den **Merge- und Deploy-Status** (Zweig, PR-Nummer, gemergt ja/nein, Produktions-Deploy grün ja/nein). Ohne Merge heißt es im Bericht „nicht live“.

## Bericht am Ende

- PR-Nummer, gemergt ja/nein, Vercel-Produktions-Deploy grün ja/nein.
- Ergebnis der Checks inkl. `npm run build`.
- Screenshots.
- Status `MAIL_FROM_UPDATES` (gesetzt ja/nein).
- lib/changelog.ts, DECISIONS.md und AGENTS.md fortgeschrieben.
