-- Abnahme 1.16.0: Positionsmerkmal „Kulanz“ (aus der Profacto-Auftragsbestätigung oder von Hand gesetzt).
--
-- Rein additiv, mehrfach ausführbar. Ausführung: Supabase SQL-Editor, vor dem Deploy von 1.16.0 (die App sendet
-- die Spalte, sobald ein Dokument das Feld kennt). Vorher Backup (siehe ../Backup/abnahme-ab-import-2026-12-07/).
-- Rollback: ../Backup/abnahme-ab-import-2026-12-07/rollback/20261207_abnahme_kulanz_rollback.sql
--
-- Geprüft:
-- * Bestehende Zeilen bekommen false; „add column … default false“ (konstanter Default) schreibt keine Zeilen um und
--   löst keine Zeilen-Trigger aus. Abgeschlossene Protokolle und ihre PDFs bleiben
--   unverändert.
-- * Sperr-Trigger abnahme_positionen_guard (public.abnahme_guard_kinder, before insert/update/delete for each row) prüft
--   nur protokolle.status = 'abgeschlossen' und gilt für die ganze Zeile – die neue Spalte ist damit genauso gesperrt.
-- * RLS-Policies von abnahme_positionen sind zeilenbasiert und gelten unverändert für die neue Spalte.

alter table public.abnahme_positionen add column if not exists kulanz boolean not null default false;

comment on column public.abnahme_positionen.kulanz is 'Seit 1.16.0: Position wird auf Kulanz ausgeführt (Kennzeichnung in Begehung, PDF und Online-Protokoll).';
