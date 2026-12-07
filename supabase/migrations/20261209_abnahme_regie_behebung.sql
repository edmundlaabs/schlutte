-- Abnahme 1.18.0: Regiebericht-Zeilen aus der Mängelliste übernehmen.
--
-- Eine Regie-Zeile kann auf einen Punkt der Mängelliste (abnahme_behebung) verweisen. Darüber zeigt die Mängelliste
-- „Regie: {Datum}“ und beide Auswahl-Dialoge sperren Punkte, die schon in einem Regiebericht stehen (Doppelschutz in
-- der App, bewusst ohne Unique-Index: eine offline gelöschte, noch nicht synchronisierte Zeile soll eine Übernahme
-- auf einem anderen Gerät nicht mit einem Datenbankfehler blockieren; der Sync entfernt doppelte Verknüpfungen).
--
-- Rein additiv, idempotent, kein Backfill: bestehende Regieberichte und Zeilen bleiben unverändert (behebung_id = null).
-- „on delete set null“: Wird ein Protokoll samt Mängelliste gelöscht, bleibt die Regie-Zeile (Text) erhalten. Die
-- Referenzaktion läuft mit den Rechten des Tabelleneigentümers, der Sperr-Trigger abnahme_regie_zeilen_guard greift
-- dabei nicht (er prüft nur authenticated/anon).
-- Ausführung: Supabase SQL-Editor bzw. Supabase-Anbindung, VOR dem Deploy von 1.18.0.
-- Rollback:
--   drop index if exists public.abnahme_regie_zeilen_behebung_idx;
--   alter table public.abnahme_regie_zeilen drop column if exists behebung_id;

alter table public.abnahme_regie_zeilen
  add column if not exists behebung_id uuid null references public.abnahme_behebung(id) on delete set null;

create index if not exists abnahme_regie_zeilen_behebung_idx on public.abnahme_regie_zeilen (behebung_id);
