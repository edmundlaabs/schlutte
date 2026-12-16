-- Onboarding (Version 1.25.0): Themen je Mitarbeiter ab Kapitel 2.
-- Rein additiv und idempotent, kein Backfill. NULL = automatisch (Themen der Bereiche plus freigeschaltete Apps),
-- also ändert sich für niemanden etwas, bis CEO/Admin eine eigene Auswahl speichert.
-- Gültige IDs prüft die App (lib/onboarding/index.ts, parseThemen); die Datenbank hält nur die Liste.
-- Rollback: drop trigger employees_guard_onboarding_themen; drop function public.employees_guard_onboarding_themen();
--           alter table public.employees drop column onboarding_themen;

alter table public.employees add column if not exists onboarding_themen text[];

comment on column public.employees.onboarding_themen is
  'Onboarding-Themen ab Kapitel 2 (z. B. maschinen, kfz, app.abnahme). NULL = automatisch nach Bereichen und Apps.';

-- Nur CEO/Admin dürfen die Auswahl setzen oder ändern (gleiches Muster wie employees_guard_bereiche:
-- die restriktive Update-Policy schützt Updates schon, der Trigger deckt zusätzlich das Self-Provisioning ab).
create or replace function public.employees_guard_onboarding_themen()
returns trigger
language plpgsql
set search_path = public
as $$
begin
  if current_user not in ('authenticated', 'anon') then
    return new;
  end if;

  if tg_op = 'INSERT' then
    if new.onboarding_themen is not null and public.app_role() not in ('ceo', 'admin') then
      raise exception 'Nur CEO und Administratoren dürfen Onboarding-Themen vergeben.'
        using errcode = '42501';
    end if;
  elsif new.onboarding_themen is distinct from old.onboarding_themen
        and public.app_role() not in ('ceo', 'admin') then
    raise exception 'Nur CEO und Administratoren dürfen Onboarding-Themen ändern.'
      using errcode = '42501';
  end if;

  return new;
end;
$$;

drop trigger if exists employees_guard_onboarding_themen on public.employees;
create trigger employees_guard_onboarding_themen
  before insert or update on public.employees
  for each row execute function public.employees_guard_onboarding_themen();
