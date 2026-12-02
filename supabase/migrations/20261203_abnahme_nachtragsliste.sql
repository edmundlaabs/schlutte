-- Abnahme 1.10.0: Nachtragsliste (interne Stundenerfassung zu den Kundenwünschen). Rein additiv, mehrfach ausführbar.
-- Bewusst OHNE Sperr-Trigger: Das Protokoll bleibt gesperrt, die Liste wird danach bearbeitet (wie abnahme_behebung).
-- Rollback: ../Backup/abnahme-nachtragsliste-2026-12-03/rollback/20261203_abnahme_nachtragsliste_rollback.sql

-- Erledigt-Stand je Nachtrag (Kundenwunsch)
create table if not exists public.abnahme_nachtrag_status (
  wunsch_id    uuid primary key references public.abnahme_kundenwuensche(id) on delete cascade,
  protokoll_id uuid not null references public.abnahme_protokolle(id) on delete cascade,
  erledigt_at  timestamptz,
  updated_at   timestamptz not null default now()
);
create index if not exists abnahme_nachtrag_status_protokoll_idx on public.abnahme_nachtrag_status (protokoll_id);

-- Arbeitsstunden je Nachtrag und Mitarbeiter (mehrere Mitarbeiter und mehrere Einträge je Nachtrag möglich)
create table if not exists public.abnahme_nachtrag_zeiten (
  id            uuid primary key default gen_random_uuid(),
  wunsch_id     uuid not null references public.abnahme_kundenwuensche(id) on delete cascade,
  protokoll_id  uuid not null references public.abnahme_protokolle(id) on delete cascade,
  employee_id   uuid references public.employees(id) on delete set null,
  employee_name text not null check (length(btrim(employee_name)) > 0),
  stunden       numeric(6,2) not null check (stunden >= 0 and stunden <= 999),
  datum         date,
  notiz         text,
  created_at    timestamptz not null default now()
);
create index if not exists abnahme_nachtrag_zeiten_protokoll_idx on public.abnahme_nachtrag_zeiten (protokoll_id, wunsch_id);

-- Zuletzt erzeugte Nachtragsliste (PDF) je Protokoll
create table if not exists public.abnahme_nachtragslisten (
  protokoll_id uuid primary key references public.abnahme_protokolle(id) on delete cascade,
  pdf_path     text not null,
  erzeugt_at   timestamptz not null default now(),
  erzeugt_von  uuid references public.employees(id) on delete set null
);

alter table public.abnahme_nachtrag_status enable row level security;
alter table public.abnahme_nachtrag_zeiten enable row level security;
alter table public.abnahme_nachtragslisten enable row level security;
drop policy if exists abnahme_nachtrag_status_access on public.abnahme_nachtrag_status;
drop policy if exists abnahme_nachtrag_zeiten_access on public.abnahme_nachtrag_zeiten;
drop policy if exists abnahme_nachtragslisten_access on public.abnahme_nachtragslisten;
create policy abnahme_nachtrag_status_access on public.abnahme_nachtrag_status for all to authenticated
  using ((select public.has_app_access('abnahme'))) with check ((select public.has_app_access('abnahme')));
create policy abnahme_nachtrag_zeiten_access on public.abnahme_nachtrag_zeiten for all to authenticated
  using ((select public.has_app_access('abnahme'))) with check ((select public.has_app_access('abnahme')));
create policy abnahme_nachtragslisten_access on public.abnahme_nachtragslisten for all to authenticated
  using ((select public.has_app_access('abnahme'))) with check ((select public.has_app_access('abnahme')));
grant select, insert, update, delete on public.abnahme_nachtrag_status, public.abnahme_nachtrag_zeiten, public.abnahme_nachtragslisten to authenticated;

notify pgrst, 'reload schema';
