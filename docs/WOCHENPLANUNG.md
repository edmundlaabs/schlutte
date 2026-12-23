# Wochenplanung (/wochenplanung)

Stand: Schritt 1 (Grundlage), Version 1.28.0.

## Zugriff

Voraussetzung ist immer die App-Freischaltung „Wochenplanung“ (CEO/Admin haben sie automatisch). Die Planungsrolle kommt dazu.

| Bereich | Lesen | Ändern |
|---|---|---|
| Rollen | alle mit Freischaltung | CEO/Admin |
| Arbeitszeiten | Standard alle; je Person die eigene, sonst Leitung, Vertretung, AV, GF, CEO/Admin | CEO/Admin |
| Personen, Arbeitsgänge, Kostenstellen, Maschinen und Fahrzeuge | alle mit Freischaltung | Leitung |
| Qualifikationen und Stufen | Leitung, Vertretung, AV, GF | Leitung |

Entschieden wird in der Datenbank (RLS). `lib/wochenplanung/rechte.ts` steuert nur die Anzeige und muss dazu passen.

## Einrichten (Reihenfolge)

1. Geprüfte Sicherung der Datenbank nach `../Backup/`.
2. Schlutte ab 1.28.0 live. Ältere Stände zeigen bei gesperrtem Zugriff Beispielkommissionen.
3. `supabase/migrations/20261223_kommissionen_rls.sql` ausführen, Werkstatt, Vorlagen, Bestellliste und Abnahme prüfen.
4. `supabase/migrations/20261223_wochenplanung_grundlage.sql` ausführen.
5. `../Wochenplanung/stammdaten_einspielen.sql` ausführen (personenbezogen, liegt nicht im Repo).
6. „Wochenplanung“ in der Mitarbeiterverwaltung freischalten.

Rückgängig-Skripte: `../Backup/wochenplanung-1-2026-12-23/rollback/`.

## Prüfen

- `node scripts/rls-test.mjs`: Zugriffsregeln gegen eine Wegwerf-Datenbank in Docker, nie gegen die echte.
- `lib/wochenplanung/grundlage.test.ts`: Arbeitszeiten und Rechte.
