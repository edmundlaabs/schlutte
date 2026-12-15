-- Onboarding (Version 1.23.0): Bereiche je Mitarbeiter und Nachweis der Bestätigungen.
-- Idempotent, im Supabase SQL-Editor ausführen – VOR dem Deploy des Zweigs „onboarding“.
-- Bestandsdaten bleiben unverändert, kein Backfill. Das Onboarding gilt nur für Mitarbeiter
-- mit Häkchen onboarding_aktiv (Standard: aus); CEO/Admin sehen es immer, ohne Pflicht. Rollback: ../Backup/onboarding-2026-12-15/.

-- ─── 1. Bereiche und Freischaltung je Mitarbeiter ────────────────────────────
alter table public.employees add column if not exists bereiche text[] not null default '{}';
alter table public.employees add column if not exists onboarding_aktiv boolean not null default false;

alter table public.employees drop constraint if exists employees_bereiche_check;
alter table public.employees add constraint employees_bereiche_check
  check (bereiche <@ array['buero', 'vertrieb', 'werkstatt', 'montage']::text[]);

-- Nur CEO/Admin dürfen Bereiche vergeben/ändern und das Onboarding freischalten. Die restriktive Update-Policy
-- schützt Updates bereits; der Trigger deckt zusätzlich das Self-Provisioning (INSERT
-- der eigenen Zeile) ab – gleiches Muster wie employees_guard_app_access.
create or replace function public.employees_guard_bereiche()
returns trigger
language plpgsql
set search_path = public
as $$
begin
  if current_user not in ('authenticated', 'anon') then
    return new;
  end if;

  if tg_op = 'INSERT' then
    if coalesce(cardinality(new.bereiche), 0) > 0
       and public.app_role() not in ('ceo', 'admin') then
      raise exception 'Nur CEO und Administratoren dürfen Bereiche vergeben.'
        using errcode = '42501';
    end if;
    if coalesce(new.onboarding_aktiv, false)
       and public.app_role() not in ('ceo', 'admin') then
      raise exception 'Nur CEO und Administratoren dürfen das Onboarding freischalten.'
        using errcode = '42501';
    end if;
  elsif new.onboarding_aktiv is distinct from old.onboarding_aktiv
        and public.app_role() not in ('ceo', 'admin') then
    raise exception 'Nur CEO und Administratoren dürfen das Onboarding freischalten.'
      using errcode = '42501';
  elsif new.bereiche is distinct from old.bereiche then
    if public.app_role() not in ('ceo', 'admin') then
      raise exception 'Nur CEO und Administratoren dürfen Bereiche ändern.'
        using errcode = '42501';
    end if;
  end if;

  return new;
end;
$$;

drop trigger if exists employees_guard_bereiche on public.employees;
create trigger employees_guard_bereiche
  before insert or update on public.employees
  for each row execute function public.employees_guard_bereiche();

-- ─── 2. Eigene Mitarbeiter-id (wie urlaub_my_employee_id) ────────────────────
-- Treffer per id = auth.uid() (bevorzugt) oder per E-Mail aus dem JWT – so klappt es
-- auch für Mitarbeiter, die der Admin angelegt hat (id ≠ auth.uid()).
create or replace function public.onboarding_my_employee_id()
returns uuid
language sql
stable
security definer
set search_path = public
as $$
  select e.id
    from public.employees e
   where e.id = auth.uid()
      or lower(e.email) = lower(auth.jwt() ->> 'email')
   order by (e.id = auth.uid()) desc
   limit 1;
$$;

revoke all on function public.onboarding_my_employee_id() from public;
revoke execute on function public.onboarding_my_employee_id() from anon;
grant execute on function public.onboarding_my_employee_id() to authenticated;

-- ─── 3. Bestätigungen (Nachweis, nur anfügen) ────────────────────────────────
create table if not exists public.onboarding_bestaetigungen (
  id uuid primary key default gen_random_uuid(),
  employee_id uuid not null references public.employees (id) on delete cascade,
  teil text not null check (teil in ('regeln', 'abschluss', 'neuerung')),
  -- Setzt immer der Server (REGELN_VERSION in lib/onboarding/regeln.ts), nie der Client.
  version text not null,
  bestaetigt_at timestamptz not null default now(),
  unique (employee_id, teil, version)
);

create index if not exists onboarding_bestaetigungen_employee_idx
  on public.onboarding_bestaetigungen (employee_id);

alter table public.onboarding_bestaetigungen enable row level security;

drop policy if exists onboarding_bestaetigungen_select on public.onboarding_bestaetigungen;
create policy onboarding_bestaetigungen_select on public.onboarding_bestaetigungen
  for select to authenticated
  using (
    employee_id = (select public.onboarding_my_employee_id())
    or (select public.app_role()) in ('ceo', 'admin')
  );

drop policy if exists onboarding_bestaetigungen_insert on public.onboarding_bestaetigungen;
create policy onboarding_bestaetigungen_insert on public.onboarding_bestaetigungen
  for insert to authenticated
  with check (employee_id = (select public.onboarding_my_employee_id()));

-- Kein Update, kein Delete: Die Zeilen sind ein Nachweis.
revoke all on public.onboarding_bestaetigungen from anon;
revoke update, delete, truncate on public.onboarding_bestaetigungen from authenticated;
grant select, insert on public.onboarding_bestaetigungen to authenticated;

notify pgrst, 'reload schema';

-- ─── Prüfung nach dem Ausführen (optional) ───────────────────────────────────
-- select column_name, data_type, column_default from information_schema.columns
--  where table_name = 'employees' and column_name = 'bereiche';
-- select polname, polcmd from pg_policy where polrelid = 'public.onboarding_bestaetigungen'::regclass;
