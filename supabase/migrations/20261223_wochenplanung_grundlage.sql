-- ════════════════════════════════════════════════════════════════════════════
-- Modul Wochenplanung (/wochenplanung), Schritt 1: Grundlage
-- ════════════════════════════════════════════════════════════════════════════
-- NUR ADDITIV: neue Tabellen und Funktionen mit Präfix plan_. Bestehendes bleibt unverändert.
-- Mehrfach ausführbar. Enthält keine Personendaten; Stammdaten kommen aus einer eigenen Datei außerhalb des Repos.
--
-- VOR DEM AUSFÜHREN: geprüfte Sicherung nach ../Backup/.
-- Rückgängig: ../Backup/wochenplanung-1-2026-12-23/rollback/20261223_wochenplanung_grundlage_rueckgaengig.sql
--
-- WER DARF WAS (App-Zugriff „wochenplanung“ ist immer Voraussetzung)
--   Rollen, Arbeitszeiten ändern    nur CEO/Admin
--   alles Übrige ändern             nur Planungsrolle „leitung“
--   Qualifikationen lesen           leitung, vertretung, av, gf (nicht team, nicht Admin ohne Planungsrolle)
--   Arbeitszeiten je Person lesen   eigene; sonst leitung, vertretung, av, gf, CEO/Admin
--   Übriges lesen                   alle mit App-Zugriff

begin;

-- ─── 1. Tabellen ─────────────────────────────────────────────────────────────
-- on delete restrict: Wer in der Planung steht, wird deaktiviert, nicht gelöscht.

create table if not exists public.plan_rollen (
  employee_id    uuid primary key references public.employees(id) on delete restrict,
  rolle          text not null check (rolle in ('leitung', 'vertretung', 'av', 'gf', 'team')),
  geaendert_von  uuid references public.employees(id) on delete set null,
  geaendert_am   timestamptz not null default now()
);

create table if not exists public.plan_personen (
  employee_id            uuid primary key references public.employees(id) on delete restrict,
  eingeplant             boolean not null default false,
  produktion_nur_notfall boolean not null default false,
  quelle                 text not null default 'schlutte',
  externe_id             text,
  geaendert_von          uuid references public.employees(id) on delete set null,
  geaendert_am           timestamptz not null default now(),
  unique (quelle, externe_id)
);

-- Ein Satz = alle Zeilen mit gleicher Person und gleichem gueltig_ab. Fehlt ein Wochentag im Satz, ist er frei.
-- employee_id leer = Standard für alle ohne eigenen Satz.
create table if not exists public.plan_arbeitszeiten (
  id             uuid primary key default gen_random_uuid(),
  employee_id    uuid references public.employees(id) on delete restrict,
  gueltig_ab     date not null,
  wochentag      smallint not null check (wochentag between 1 and 7),   -- 1 = Montag
  von            time not null,
  bis            time not null,
  pause_ab       time,
  pause_min      smallint not null default 0 check (pause_min >= 0),
  netto_min      integer generated always as ((extract(epoch from (bis - von)) / 60)::integer - pause_min) stored,
  geaendert_von  uuid references public.employees(id) on delete set null,
  geaendert_am   timestamptz not null default now(),
  constraint plan_arbeitszeiten_zeitraum check (bis > von),
  constraint plan_arbeitszeiten_netto check ((extract(epoch from (bis - von)) / 60)::integer > pause_min),
  constraint plan_arbeitszeiten_pause check (
    (pause_min = 0 and pause_ab is null)
    or (pause_min > 0 and pause_ab is not null and pause_ab >= von
        and extract(epoch from (bis - pause_ab)) / 60 >= pause_min)
  ),
  constraint plan_arbeitszeiten_eindeutig unique nulls not distinct (employee_id, gueltig_ab, wochentag)
);

create table if not exists public.plan_kostenstellen (
  id             uuid primary key default gen_random_uuid(),
  nummer         text not null unique check (nummer ~ '^[0-9]+$'),       -- unverändert aus Profacto
  bezeichnung    text,
  aktiv          boolean not null default true,
  quelle         text not null default 'profacto',
  externe_id     text,
  geaendert_von  uuid references public.employees(id) on delete set null,
  geaendert_am   timestamptz not null default now(),
  unique (quelle, externe_id)
);

create table if not exists public.plan_qualifikationen (
  id             uuid primary key default gen_random_uuid(),
  name           text not null unique check (btrim(name) <> ''),
  sortierung     integer not null default 0,
  aktiv          boolean not null default true,
  quelle         text not null default 'schlutte',
  externe_id     text,
  geaendert_von  uuid references public.employees(id) on delete set null,
  geaendert_am   timestamptz not null default now(),
  unique (quelle, externe_id)
);

create table if not exists public.plan_qualifikation_stufen (
  employee_id       uuid not null references public.employees(id) on delete restrict,
  qualifikation_id  uuid not null references public.plan_qualifikationen(id) on delete restrict,
  stufe             smallint not null check (stufe between 0 and 4),
  geaendert_von     uuid references public.employees(id) on delete set null,
  geaendert_am      timestamptz not null default now(),
  primary key (employee_id, qualifikation_id)
);

create table if not exists public.plan_arbeitsgaenge (
  id                       uuid primary key default gen_random_uuid(),
  name                     text not null unique check (btrim(name) <> ''),
  kostenstelle_id          uuid references public.plan_kostenstellen(id) on delete restrict,
  zuordnung_bestaetigt     boolean not null default false,
  qualifikation_id         uuid references public.plan_qualifikationen(id) on delete restrict,
  qualifikation_komplex_id uuid references public.plan_qualifikationen(id) on delete restrict,
  sortierung               integer not null default 0,
  aktiv                    boolean not null default true,
  quelle                   text not null default 'schlutte',
  externe_id               text,
  geaendert_von            uuid references public.employees(id) on delete set null,
  geaendert_am             timestamptz not null default now(),
  unique (quelle, externe_id)
);

create table if not exists public.plan_ressourcen (
  id             uuid primary key default gen_random_uuid(),
  name           text not null unique check (btrim(name) <> ''),
  art            text not null check (art in ('maschine', 'fahrzeug')),
  werk           smallint check (werk in (1, 2)),
  aktiv          boolean not null default true,
  quelle         text not null default 'schlutte',
  externe_id     text,
  geaendert_von  uuid references public.employees(id) on delete set null,
  geaendert_am   timestamptz not null default now(),
  unique (quelle, externe_id)
);

-- ─── 2. Hilfsfunktionen für die Regeln ───────────────────────────────────────

-- Aktiver Mitarbeiter zum Login (id = auth.uid() oder E-Mail aus dem JWT), sonst leer.
create or replace function public.plan_my_employee_id()
returns uuid
language sql
stable
security definer
set search_path = public
as $$
  select e.id
    from public.employees e
   where (e.id = auth.uid() or lower(e.email) = lower(auth.jwt() ->> 'email'))
     and coalesce(e.is_active, true)
   order by (e.id = auth.uid()) desc nulls last
   limit 1;
$$;

-- Aktiv und App „wochenplanung“ freigeschaltet (CEO/Admin immer).
create or replace function public.plan_zugriff()
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select public.plan_my_employee_id() is not null
     and coalesce(public.has_app_access('wochenplanung'), false);
$$;

-- Planungsrolle, unabhängig von CEO/Admin. Leer ohne Rolle, ohne Zugriff oder wenn inaktiv.
create or replace function public.plan_rolle()
returns text
language sql
stable
security definer
set search_path = public
as $$
  select r.rolle
    from public.plan_rollen r
   where r.employee_id = public.plan_my_employee_id()
     and public.plan_zugriff();
$$;

create or replace function public.plan_ist_admin()
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select public.plan_zugriff() and coalesce(public.app_role() in ('ceo', 'admin'), false);
$$;

-- ─── 3. Trigger ──────────────────────────────────────────────────────────────

create or replace function public.plan_stempel()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  new.geaendert_am  := now();
  new.geaendert_von := public.plan_my_employee_id();   -- SQL-Editor: leer
  return new;
end;
$$;

do $$
declare
  t text;
begin
  foreach t in array array['plan_rollen', 'plan_personen', 'plan_arbeitszeiten', 'plan_kostenstellen',
                           'plan_qualifikationen', 'plan_qualifikation_stufen', 'plan_arbeitsgaenge', 'plan_ressourcen']
  loop
    execute format('drop trigger if exists %I on public.%I', t || '_stempel', t);
    execute format('create trigger %I before insert or update on public.%I for each row execute function public.plan_stempel()', t || '_stempel', t);
  end loop;
end;
$$;

-- Das Testkonto (Kürzel XXX) darf nie eingeplant werden.
create or replace function public.plan_personen_guard()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if new.eingeplant and exists (select 1 from public.employees e where e.id = new.employee_id and upper(e.initials) = 'XXX') then
    raise exception 'Das Testkonto kann nicht eingeplant werden.';
  end if;
  return new;
end;
$$;

drop trigger if exists plan_personen_guard on public.plan_personen;
create trigger plan_personen_guard
  before insert or update on public.plan_personen
  for each row execute function public.plan_personen_guard();

-- ─── 4. Row Level Security ───────────────────────────────────────────────────

revoke all on public.plan_rollen, public.plan_personen, public.plan_arbeitszeiten, public.plan_kostenstellen,
              public.plan_qualifikationen, public.plan_qualifikation_stufen, public.plan_arbeitsgaenge,
              public.plan_ressourcen from anon, authenticated;

alter table public.plan_rollen               enable row level security;
alter table public.plan_personen             enable row level security;
alter table public.plan_arbeitszeiten        enable row level security;
alter table public.plan_kostenstellen        enable row level security;
alter table public.plan_qualifikationen      enable row level security;
alter table public.plan_qualifikation_stufen enable row level security;
alter table public.plan_arbeitsgaenge        enable row level security;
alter table public.plan_ressourcen           enable row level security;

-- Rollen: alle mit Zugriff lesen, nur CEO/Admin vergibt.
grant select, insert, update, delete on public.plan_rollen to authenticated;
drop policy if exists plan_rollen_select on public.plan_rollen;
create policy plan_rollen_select on public.plan_rollen for select to authenticated
  using ((select public.plan_zugriff()));
drop policy if exists plan_rollen_admin on public.plan_rollen;
create policy plan_rollen_admin on public.plan_rollen for all to authenticated
  using ((select public.plan_ist_admin())) with check ((select public.plan_ist_admin()));

-- Arbeitszeiten: nur CEO/Admin ändert.
grant select, insert, update, delete on public.plan_arbeitszeiten to authenticated;
drop policy if exists plan_arbeitszeiten_select on public.plan_arbeitszeiten;
create policy plan_arbeitszeiten_select on public.plan_arbeitszeiten for select to authenticated
  using ((select public.plan_zugriff())
     and (employee_id is null
          or employee_id = (select public.plan_my_employee_id())
          or (select public.plan_rolle()) in ('leitung', 'vertretung', 'av', 'gf')
          or (select public.plan_ist_admin())));
drop policy if exists plan_arbeitszeiten_admin on public.plan_arbeitszeiten;
create policy plan_arbeitszeiten_admin on public.plan_arbeitszeiten for all to authenticated
  using ((select public.plan_ist_admin())) with check ((select public.plan_ist_admin()));

-- Personen, Kostenstellen, Arbeitsgänge, Maschinen/Fahrzeuge: alle lesen, nur die Leitung ändert, niemand löscht.
do $$
declare
  t text;
begin
  foreach t in array array['plan_personen', 'plan_kostenstellen', 'plan_arbeitsgaenge', 'plan_ressourcen']
  loop
    execute format('grant select, insert, update on public.%I to authenticated', t);
    execute format('drop policy if exists %I on public.%I', t || '_select', t);
    execute format('create policy %I on public.%I for select to authenticated using ((select public.plan_zugriff()))', t || '_select', t);
    execute format('drop policy if exists %I on public.%I', t || '_insert', t);
    execute format('create policy %I on public.%I for insert to authenticated with check ((select public.plan_rolle()) = ''leitung'')', t || '_insert', t);
    execute format('drop policy if exists %I on public.%I', t || '_update', t);
    execute format('create policy %I on public.%I for update to authenticated using ((select public.plan_rolle()) = ''leitung'') with check ((select public.plan_rolle()) = ''leitung'')', t || '_update', t);
  end loop;

  -- Qualifikationen: nur Planungsrollen außer team lesen, nur die Leitung ändert, niemand löscht.
  foreach t in array array['plan_qualifikationen', 'plan_qualifikation_stufen']
  loop
    execute format('grant select, insert, update on public.%I to authenticated', t);
    execute format('drop policy if exists %I on public.%I', t || '_select', t);
    execute format('create policy %I on public.%I for select to authenticated using ((select public.plan_rolle()) in (''leitung'', ''vertretung'', ''av'', ''gf''))', t || '_select', t);
    execute format('drop policy if exists %I on public.%I', t || '_insert', t);
    execute format('create policy %I on public.%I for insert to authenticated with check ((select public.plan_rolle()) = ''leitung'')', t || '_insert', t);
    execute format('drop policy if exists %I on public.%I', t || '_update', t);
    execute format('create policy %I on public.%I for update to authenticated using ((select public.plan_rolle()) = ''leitung'') with check ((select public.plan_rolle()) = ''leitung'')', t || '_update', t);
  end loop;
end;
$$;

-- ─── 5. Arbeitszeit-Satz in einem Zug speichern ──────────────────────────────
-- Ersetzt alle Wochentage einer Person zu einem Datum. security invoker: es gelten die Regeln oben.
-- p_tage: [{"wochentag":1,"von":"07:30","bis":"17:00","pause_ab":"12:00","pause_min":60}, …]
create or replace function public.plan_arbeitszeit_speichern(p_employee_id uuid, p_gueltig_ab date, p_tage jsonb)
returns void
language plpgsql
security invoker
set search_path = public
as $$
begin
  if not public.plan_ist_admin() then
    raise exception 'Arbeitszeiten ändern nur CEO und Administratoren.' using errcode = '42501';
  end if;
  if coalesce(jsonb_array_length(p_tage), 0) = 0 then
    raise exception 'Bitte mindestens einen Arbeitstag angeben.';
  end if;
  delete from public.plan_arbeitszeiten
   where employee_id is not distinct from p_employee_id and gueltig_ab = p_gueltig_ab;
  insert into public.plan_arbeitszeiten (employee_id, gueltig_ab, wochentag, von, bis, pause_ab, pause_min)
  select p_employee_id, p_gueltig_ab, x.wochentag, x.von, x.bis, x.pause_ab, coalesce(x.pause_min, 0)
    from jsonb_to_recordset(p_tage) as x(wochentag smallint, von time, bis time, pause_ab time, pause_min smallint);
end;
$$;

-- ─── 6. Ausführungsrechte ────────────────────────────────────────────────────
revoke all on function public.plan_my_employee_id(), public.plan_zugriff(), public.plan_rolle(), public.plan_ist_admin(),
                       public.plan_arbeitszeit_speichern(uuid, date, jsonb),
                       public.plan_stempel(), public.plan_personen_guard() from public, anon, authenticated;
grant execute on function public.plan_my_employee_id(), public.plan_zugriff(), public.plan_rolle(), public.plan_ist_admin(),
                          public.plan_arbeitszeit_speichern(uuid, date, jsonb) to authenticated;

commit;

notify pgrst, 'reload schema';
