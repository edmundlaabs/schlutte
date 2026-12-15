-- Visitenkarten (Phase 1): Karteninhaber, Karten je Brand, anonyme Zählung, privater Speicherbereich.
-- Pflege nur durch CEO/Admin (public.app_role()). Öffentlich nur über die Funktion visitenkarte_public(slug):
-- aktive Karten, freigegebene Felder; inaktive Karten nur mit Brand (Seite „nicht mehr aktiv“, 410).
-- Zählung: keine Besucherdaten (keine IP, kein User-Agent, keine Cookies). Schreiben nur über
-- visitenkarte_event() mit dem Service-Role-Key aus der Server-Route /k/[slug]/e bzw. /k/[slug]/vcard.
-- Idempotent und rein additiv. Rollback am Ende der Datei (auskommentiert).

-- ─── 1. Tabellen ─────────────────────────────────────────────────────────────

create table if not exists public.visitenkarten_inhaber (
  id               uuid primary key default gen_random_uuid(),
  first_name       text not null check (length(btrim(first_name)) > 0),
  last_name        text not null check (length(btrim(last_name)) > 0),
  is_external      boolean not null default false,
  -- Verknüpfung mit der Mitarbeiterliste (nur bei Mitarbeitern). Wird ein Mitarbeiter gelöscht, bleibt der Inhaber mit Namen.
  employee_id      uuid references public.employees(id) on delete set null,
  notes            text,
  -- Einwilligung zur Veröffentlichung von Foto und Kontaktdaten (Checkbox plus Datum). Pflicht bei Externen vor dem Aktivieren.
  einwilligung_am  timestamptz,
  einwilligung_von uuid references public.employees(id) on delete set null,
  created_at       timestamptz not null default now(),
  updated_at       timestamptz not null default now(),
  constraint visitenkarten_inhaber_extern_ohne_mitarbeiter check (not (is_external and employee_id is not null))
);

create unique index if not exists visitenkarten_inhaber_employee_uq
  on public.visitenkarten_inhaber (employee_id) where employee_id is not null;

create table if not exists public.visitenkarten (
  id                uuid primary key default gen_random_uuid(),
  holder_id         uuid not null references public.visitenkarten_inhaber(id) on delete restrict,
  brand             text not null check (brand in ('hoellental', 'grabner_design', 'grabner_projects')),
  slug              text not null check (slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$' and length(slug) <= 120),
  position          text,
  phone             text,
  mobile            text,
  email             text,
  website           text,
  -- [{ "typ": "instagram" | "linkedin" | "web" | …, "label": "…", "url": "https://…" }]
  links             jsonb not null default '[]'::jsonb check (jsonb_typeof(links) = 'array'),
  photo_path        text,
  wallpaper_bg_path text,
  is_active         boolean not null default true,
  created_at        timestamptz not null default now(),
  updated_at        timestamptz not null default now(),
  constraint visitenkarten_slug_uq unique (slug),
  constraint visitenkarten_holder_brand_uq unique (holder_id, brand)
);

create table if not exists public.visitenkarten_events (
  id         bigint generated always as identity primary key,
  card_id    uuid not null references public.visitenkarten(id) on delete cascade,
  type       text not null check (type in ('view', 'vcard_download', 'wallet_apple', 'wallet_google')),
  source     text not null check (source in ('qr', 'nfc', 'link')),
  created_at timestamptz not null default now()
);

create index if not exists visitenkarten_events_card_zeit on public.visitenkarten_events (card_id, created_at);
create index if not exists visitenkarten_events_zeit on public.visitenkarten_events (created_at);

-- ─── 2. Trigger ──────────────────────────────────────────────────────────────

create or replace function public.visitenkarten_touch()
returns trigger
language plpgsql
set search_path = public
as $$
begin
  new.updated_at := now();
  return new;
end;
$$;

drop trigger if exists visitenkarten_inhaber_touch on public.visitenkarten_inhaber;
create trigger visitenkarten_inhaber_touch before update on public.visitenkarten_inhaber
  for each row execute function public.visitenkarten_touch();

-- Karte: Slug bleibt fest (steht auf gedruckten QR-Codes und NFC-Karten). Änderung nur über
-- visitenkarte_slug_aendern() (setzt visitenkarten.slug_aendern für die laufende Transaktion).
-- Brand und Inhaber bleiben ebenfalls fest (der Slug enthält sie).
-- Aktivieren nur mit Einwilligung, wenn der Inhaber extern ist.
create or replace function public.visitenkarten_guard()
returns trigger
language plpgsql
set search_path = public
as $$
declare
  extern boolean;
  einw   timestamptz;
begin
  if tg_op = 'UPDATE' then
    if new.slug is distinct from old.slug
       and coalesce(current_setting('visitenkarten.slug_aendern', true), '') <> 'ja' then
      raise exception 'Die Adresse (Slug) einer Karte ist fest. Änderung nur über „Adresse ändern“.'
        using errcode = '42501';
    end if;
    if new.brand is distinct from old.brand or new.holder_id is distinct from old.holder_id then
      raise exception 'Brand und Karteninhaber einer Karte sind fest.' using errcode = '42501';
    end if;
    new.updated_at := now();
  end if;

  if new.is_active then
    select i.is_external, i.einwilligung_am into extern, einw
      from public.visitenkarten_inhaber i where i.id = new.holder_id;
    if coalesce(extern, false) and einw is null then
      raise exception 'Karten von Externen lassen sich erst mit dokumentierter Einwilligung aktivieren.'
        using errcode = '23514';
    end if;
  end if;
  return new;
end;
$$;

drop trigger if exists visitenkarten_guard on public.visitenkarten;
create trigger visitenkarten_guard before insert or update on public.visitenkarten
  for each row execute function public.visitenkarten_guard();

-- ─── 3. RLS: nur CEO/Admin ───────────────────────────────────────────────────

alter table public.visitenkarten_inhaber enable row level security;
alter table public.visitenkarten         enable row level security;
alter table public.visitenkarten_events  enable row level security;

drop policy if exists visitenkarten_inhaber_admin on public.visitenkarten_inhaber;
create policy visitenkarten_inhaber_admin on public.visitenkarten_inhaber for all to authenticated
  using ((select public.app_role()) in ('ceo', 'admin'))
  with check ((select public.app_role()) in ('ceo', 'admin'));

drop policy if exists visitenkarten_admin on public.visitenkarten;
create policy visitenkarten_admin on public.visitenkarten for all to authenticated
  using ((select public.app_role()) in ('ceo', 'admin'))
  with check ((select public.app_role()) in ('ceo', 'admin'));

-- Events: Admin darf lesen (für die Statistik), schreiben niemand direkt.
drop policy if exists visitenkarten_events_lesen on public.visitenkarten_events;
create policy visitenkarten_events_lesen on public.visitenkarten_events for select to authenticated
  using ((select public.app_role()) in ('ceo', 'admin'));

revoke all on public.visitenkarten_inhaber, public.visitenkarten, public.visitenkarten_events from anon;

-- ─── 4. Öffentliche Sicht (nur über diese Funktion) ─────────────────────────
-- Aktiv: freigegebene Felder. Inaktiv: nur Brand + aktiv=false. Unbekannt: null.
-- Kein photo_path (Foto liefert /k/[slug]/foto), keine Notizen, keine IDs von Mitarbeitern.

create or replace function public.visitenkarte_public(p_slug text)
returns jsonb
language sql
stable
security definer
set search_path = public
as $$
  select case
    when k.id is null then null
    when not k.is_active then jsonb_build_object('aktiv', false, 'brand', k.brand, 'slug', k.slug)
    else jsonb_build_object(
      'aktiv', true,
      'slug', k.slug,
      'brand', k.brand,
      'vorname', i.first_name,
      'nachname', i.last_name,
      'position', k.position,
      'telefon', k.phone,
      'mobil', k.mobile,
      'email', k.email,
      'website', k.website,
      'links', k.links,
      'hat_foto', k.photo_path is not null,
      'stand', k.updated_at
    )
  end
  from (select 1) d
  left join public.visitenkarten k on k.slug = lower(p_slug)
  left join public.visitenkarten_inhaber i on i.id = k.holder_id;
$$;

revoke all on function public.visitenkarte_public(text) from public;
grant execute on function public.visitenkarte_public(text) to anon, authenticated, service_role;

-- ─── 5. Zählung (nur Service-Role, aus der Server-Route) ─────────────────────
-- Einfache Bremse in der Datenbank: höchstens 120 Ereignisse je Karte und Minute, darüber wird still verworfen.

create or replace function public.visitenkarte_event(p_slug text, p_type text, p_source text)
returns boolean
language plpgsql
security definer
set search_path = public
as $$
declare
  kid uuid;
begin
  if p_type not in ('view', 'vcard_download', 'wallet_apple', 'wallet_google') then return false; end if;
  if p_source not in ('qr', 'nfc', 'link') then p_source := 'link'; end if;

  select id into kid from public.visitenkarten where slug = lower(p_slug) and is_active;
  if kid is null then return false; end if;

  if (select count(*) from public.visitenkarten_events
       where card_id = kid and created_at > now() - interval '1 minute') >= 120 then
    return false;
  end if;

  insert into public.visitenkarten_events (card_id, type, source) values (kid, p_type, p_source);
  return true;
end;
$$;

revoke all on function public.visitenkarte_event(text, text, text) from public, anon, authenticated;
grant execute on function public.visitenkarte_event(text, text, text) to service_role;

-- ─── 6. Adresse ändern (Admin, mit Warnung in der Oberfläche) ────────────────

create or replace function public.visitenkarte_slug_aendern(p_id uuid, p_slug text)
returns text
language plpgsql
security invoker
set search_path = public
as $$
begin
  if (select public.app_role()) not in ('ceo', 'admin') then
    raise exception 'Nur CEO und Administratoren dürfen die Adresse ändern.' using errcode = '42501';
  end if;
  perform set_config('visitenkarten.slug_aendern', 'ja', true);
  update public.visitenkarten set slug = lower(p_slug) where id = p_id;
  if not found then
    raise exception 'Karte nicht gefunden.' using errcode = 'P0002';
  end if;
  perform set_config('visitenkarten.slug_aendern', '', true);
  return lower(p_slug);
end;
$$;

revoke all on function public.visitenkarte_slug_aendern(uuid, text) from public, anon;
grant execute on function public.visitenkarte_slug_aendern(uuid, text) to authenticated;

-- ─── 7. Statistik (nur zusammengefasste Zahlen, Admin) ───────────────────────

create or replace function public.visitenkarten_statistik(p_von date, p_bis date)
returns table (card_id uuid, tag date, type text, source text, anzahl bigint)
language sql
stable
security invoker
set search_path = public
as $$
  select e.card_id, (e.created_at at time zone 'Europe/Berlin')::date as tag, e.type, e.source, count(*)
    from public.visitenkarten_events e
   where (e.created_at at time zone 'Europe/Berlin')::date between p_von and p_bis
   group by 1, 2, 3, 4;
$$;

revoke all on function public.visitenkarten_statistik(date, date) from public, anon;
grant execute on function public.visitenkarten_statistik(date, date) to authenticated;

-- ─── 8. Speicherbereich (privat): fotos/<karte>/<datei>, wallpaper/<karte>/<datei> ──

insert into storage.buckets (id, name, public)
values ('visitenkarten', 'visitenkarten', false)
on conflict (id) do nothing;

do $$
begin
  if not exists (select 1 from pg_policies where schemaname = 'storage' and tablename = 'objects'
                 and policyname = 'visitenkarten_objects_admin') then
    create policy visitenkarten_objects_admin on storage.objects for all to authenticated
      using (bucket_id = 'visitenkarten' and (select public.app_role()) in ('ceo', 'admin'))
      with check (bucket_id = 'visitenkarten' and (select public.app_role()) in ('ceo', 'admin'));
  end if;
end $$;

notify pgrst, 'reload schema';

-- ─── Rollback (bei Bedarf von Hand) ──────────────────────────────────────────
-- drop policy if exists visitenkarten_objects_admin on storage.objects;
-- drop function if exists public.visitenkarten_statistik(date, date);
-- drop function if exists public.visitenkarte_slug_aendern(uuid, text);
-- drop function if exists public.visitenkarte_event(text, text, text);
-- drop function if exists public.visitenkarte_public(text);
-- drop table if exists public.visitenkarten_events;
-- drop table if exists public.visitenkarten;
-- drop table if exists public.visitenkarten_inhaber;
-- drop function if exists public.visitenkarten_guard();
-- drop function if exists public.visitenkarten_touch();
-- (Bucket 'visitenkarten' erst leeren, dann im Dashboard löschen.)
