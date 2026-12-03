-- Abnahme 1.12.0. Rein additiv und idempotent (mehrfach ausführbar), ändert keine Bestandsdaten.
-- Ausführung von Hand im Supabase SQL-Editor. Rückbau: ../Backup/abnahme-1-12-2026-12-03/rollback/20261203_abnahme_1120_rollback.sql
-- Abgeschlossene Protokolle bleiben gesperrt: neue Spalten werden nur vor dem Abschluss geschrieben,
-- die Sperr-Trigger (abnahme_guard_protokoll / abnahme_guard_kinder) bleiben unverändert.

-- ── Block B: Fotos je Prüfpunkt ──
-- Objektfotos können an einem Prüfpunkt hängen (leer = an der Position wie bisher). Wird der Prüfpunkt gelöscht,
-- bleibt das Foto an der Position (on delete set null). Bestehende Fotos bleiben unverändert (null).
alter table public.abnahme_objektfotos
  add column if not exists pruefpunkt_id uuid references public.abnahme_pruefpunkte(id) on delete set null;
create index if not exists abnahme_objektfotos_pruefpunkt_idx on public.abnahme_objektfotos (pruefpunkt_id);

notify pgrst, 'reload schema';
