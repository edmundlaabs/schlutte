-- Abnahme 1.11.0: Archiv-Protokoll (wer hat wann ein Gesamtpaket heruntergeladen / Originalbilder gelöscht). Rein additiv, mehrfach ausführbar.
-- Schreiben nur über die API (Service-Role); Lesen für alle mit Abnahme-Freigabe. Keine Änderung an Bestandsdaten.
-- Rollback: drop table if exists public.abnahme_archiv_log;
create table if not exists public.abnahme_archiv_log (
  id            uuid primary key default gen_random_uuid(),
  kommission_nr text,
  protokoll_ids uuid[] not null,
  aktion        text not null check (aktion in ('zip', 'originale_geloescht')),
  nutzer_id     uuid,
  nutzer_name   text not null,
  dateien       integer not null default 0,
  bytes         bigint not null default 0,
  created_at    timestamptz not null default now()
);
create index if not exists abnahme_archiv_log_ids_idx on public.abnahme_archiv_log using gin (protokoll_ids);
create index if not exists abnahme_archiv_log_nr_idx on public.abnahme_archiv_log (kommission_nr, created_at desc);
alter table public.abnahme_archiv_log enable row level security;
drop policy if exists abnahme_archiv_log_lesen on public.abnahme_archiv_log;
create policy abnahme_archiv_log_lesen on public.abnahme_archiv_log for select to authenticated
  using ((select public.has_app_access('abnahme')));
