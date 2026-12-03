-- Abnahme 1.13.0: Nachträge (= Kundenwünsche) mit fester NT-Nummer und mehreren Fotos. Mehrfach ausführbar.
-- Rollback: ../Backup/abnahme-nachtraege-2026-12-03/rollback/20261205_abnahme_nachtraege_nt_rollback.sql
--
-- NT-Nummer: je Kommission (kommission_nr) fortlaufend, ohne Kommission je Protokoll-Kette (Nachtrags-Versionen und
-- 2. Abnahme zählen zum ursprünglichen Protokoll). Eine Nummer gehört einem „Ursprung“ (der zuerst angelegte
-- Kundenwunsch; Übernahmen in die 2. Abnahme tragen denselben Ursprung) und wird nie neu vergeben, auch nicht nach
-- dem Löschen. Vergabe nur serverseitig über abnahme_nt_vergeben (Sperre je Schlüssel); offline zeigt das Gerät eine
-- vorläufige Nummer, die der Server übernimmt, wenn sie frei ist.
-- Abgeschlossene Protokolle werden NICHT angefasst (keine Nummern für Altdaten dort, Sperr-Trigger unverändert).

-- ─── 1. Spalten am Kundenwunsch ───────────────────────────────────────────────
alter table public.abnahme_kundenwuensche add column if not exists nt_nr integer;
alter table public.abnahme_kundenwuensche add column if not exists ursprung_id uuid;
do $$
begin
  if not exists (select 1 from pg_constraint where conname = 'abnahme_kundenwuensche_nt_nr_check') then
    alter table public.abnahme_kundenwuensche add constraint abnahme_kundenwuensche_nt_nr_check check (nt_nr is null or nt_nr > 0);
  end if;
end $$;

-- ─── 2. Nummernregister (vergebene Nummern bleiben belegt) ───────────────────
create table if not exists public.abnahme_nt_nummern (
  ursprung_id  uuid primary key,
  schluessel   text not null check (length(schluessel) > 2),
  nr           integer not null check (nr > 0),
  protokoll_id uuid references public.abnahme_protokolle(id) on delete set null,
  created_at   timestamptz not null default now()
);
create index if not exists abnahme_nt_nummern_schluessel_idx on public.abnahme_nt_nummern (schluessel, nr);
alter table public.abnahme_nt_nummern enable row level security;
drop policy if exists abnahme_nt_nummern_lesen on public.abnahme_nt_nummern;
create policy abnahme_nt_nummern_lesen on public.abnahme_nt_nummern for select to authenticated
  using ((select public.has_app_access('abnahme')));
-- Schreiben nur über die Funktionen unten (security definer), nie direkt.
revoke insert, update, delete on public.abnahme_nt_nummern from authenticated, anon;
grant select on public.abnahme_nt_nummern to authenticated;

-- ─── 3. Fotos je Nachtrag (mehrere, Varianten wie Begehungsfotos) ────────────
create table if not exists public.abnahme_kundenwunsch_fotos (
  id             uuid primary key,
  protokoll_id   uuid not null references public.abnahme_protokolle(id) on delete cascade,
  wunsch_id      uuid not null references public.abnahme_kundenwuensche(id) on delete cascade,
  sort           integer not null default 0,
  path           text not null,
  path_original  text,
  path_thumb     text,
  breite         integer,
  hoehe          integer,
  aufgenommen_at timestamptz,
  created_at     timestamptz not null default now()
);
create index if not exists abnahme_kundenwunsch_fotos_protokoll_idx on public.abnahme_kundenwunsch_fotos (protokoll_id, wunsch_id, sort);
drop trigger if exists abnahme_kundenwunsch_fotos_guard on public.abnahme_kundenwunsch_fotos;
create trigger abnahme_kundenwunsch_fotos_guard before insert or update or delete on public.abnahme_kundenwunsch_fotos
  for each row execute function public.abnahme_guard_kinder();
alter table public.abnahme_kundenwunsch_fotos enable row level security;
drop policy if exists abnahme_kundenwunsch_fotos_access on public.abnahme_kundenwunsch_fotos;
create policy abnahme_kundenwunsch_fotos_access on public.abnahme_kundenwunsch_fotos for all to authenticated
  using ((select public.has_app_access('abnahme')))
  with check ((select public.has_app_access('abnahme')));
grant select, insert, update, delete on public.abnahme_kundenwunsch_fotos to authenticated;

-- ─── 4. Funktionen ───────────────────────────────────────────────────────────
-- Zählschlüssel: „k:<Kommission>“, ohne Kommission „p:<erstes Protokoll der Kette>“.
create or replace function public.abnahme_nt_schluessel(p_protokoll uuid)
returns text language plpgsql stable set search_path = public as $$
declare
  nr  text;
  cur uuid := p_protokoll;
  nxt uuid;
  i   integer := 0;
begin
  select nullif(btrim(kommission_nr), '') into nr from public.abnahme_protokolle where id = p_protokoll;
  if nr is not null then
    return 'k:' || nr;
  end if;
  loop
    select coalesce(parent_id, folge_von) into nxt from public.abnahme_protokolle where id = cur;
    exit when nxt is null or i > 50;
    cur := nxt;
    i := i + 1;
  end loop;
  return 'p:' || cur::text;
end;
$$;

-- Eine Nummer festlegen (intern, ohne Zugriffsprüfung; Aufrufer hält die Sperre).
create or replace function public.abnahme_nt_eins(p_schluessel text, p_ursprung uuid, p_wunsch integer, p_erzwingen boolean, p_protokoll uuid, out nr integer, out konflikt boolean)
language plpgsql set search_path = public as $$
declare
  reg    integer;
  belegt boolean;
begin
  konflikt := false;
  select n.nr into reg from public.abnahme_nt_nummern n where n.ursprung_id = p_ursprung;
  if reg is not null then
    nr := reg;
    -- Abschluss: Das PDF ist schon unterschrieben, die Nummer des Geräts bleibt im Protokoll stehen.
    if p_erzwingen and p_wunsch is not null and p_wunsch <> reg then
      nr := p_wunsch;
      konflikt := true;
    end if;
    return;
  end if;
  if p_wunsch is not null and p_wunsch > 0 then
    select exists (select 1 from public.abnahme_nt_nummern n where n.schluessel = p_schluessel and n.nr = p_wunsch) into belegt;
    if not belegt or p_erzwingen then
      nr := p_wunsch;
      konflikt := belegt;
    end if;
  end if;
  if nr is null then
    select coalesce(max(n.nr), 0) + 1 into nr from public.abnahme_nt_nummern n where n.schluessel = p_schluessel;
  end if;
  insert into public.abnahme_nt_nummern (ursprung_id, schluessel, nr, protokoll_id) values (p_ursprung, p_schluessel, nr, p_protokoll);
end;
$$;
revoke all on function public.abnahme_nt_eins(text, uuid, integer, boolean, uuid) from public, anon, authenticated;

-- Vergabe beim Sync: p_eintraege = [{ "ursprung": uuid, "nr": int|null }, …] in Anzeigereihenfolge.
-- Ergebnis: [{ "ursprung", "nr", "konflikt" }, …]. p_erzwingen = Abschluss-Sync (Gerätenummer bleibt).
create or replace function public.abnahme_nt_vergeben(p_protokoll uuid, p_eintraege jsonb, p_erzwingen boolean default false)
returns jsonb language plpgsql security definer set search_path = public as $$
declare
  s   text;
  e   jsonb;
  r   record;
  erg jsonb := '[]'::jsonb;
begin
  if not public.has_app_access('abnahme') then
    raise exception 'Kein Zugriff auf die Abnahme.' using errcode = '42501';
  end if;
  if not exists (select 1 from public.abnahme_protokolle where id = p_protokoll) then
    raise exception 'Protokoll nicht gefunden.' using errcode = 'P0002';
  end if;
  s := public.abnahme_nt_schluessel(p_protokoll);
  perform pg_advisory_xact_lock(hashtext('abnahme_nt:' || s));
  for e in select * from jsonb_array_elements(coalesce(p_eintraege, '[]'::jsonb)) loop
    select * into r from public.abnahme_nt_eins(s, (e->>'ursprung')::uuid, nullif(e->>'nr', '')::integer, coalesce(p_erzwingen, false), p_protokoll);
    erg := erg || jsonb_build_object('ursprung', e->>'ursprung', 'nr', r.nr, 'konflikt', r.konflikt);
  end loop;
  return erg;
end;
$$;
revoke all on function public.abnahme_nt_vergeben(uuid, jsonb, boolean) from public, anon;
grant execute on function public.abnahme_nt_vergeben(uuid, jsonb, boolean) to authenticated;

-- Höchste vergebene Nummer des Zählschlüssels (Grundlage für vorläufige Nummern offline).
create or replace function public.abnahme_nt_hoechste(p_protokoll uuid)
returns integer language plpgsql stable security definer set search_path = public as $$
begin
  if not public.has_app_access('abnahme') then
    raise exception 'Kein Zugriff auf die Abnahme.' using errcode = '42501';
  end if;
  return coalesce((select max(nr) from public.abnahme_nt_nummern where schluessel = public.abnahme_nt_schluessel(p_protokoll)), 0);
end;
$$;
revoke all on function public.abnahme_nt_hoechste(uuid) from public, anon;
grant execute on function public.abnahme_nt_hoechste(uuid) to authenticated;

-- ─── 5. Altdaten: nur nicht abgeschlossene Protokolle, nach Anlagedatum ──────
do $$
declare
  w record;
  r record;
begin
  for w in
    select k.id, k.protokoll_id, coalesce(k.ursprung_id, k.id) as ursprung
    from public.abnahme_kundenwuensche k
    join public.abnahme_protokolle p on p.id = k.protokoll_id
    where p.status <> 'abgeschlossen' and k.nt_nr is null
    order by k.created_at, k.sort, k.id
  loop
    select * into r from public.abnahme_nt_eins(public.abnahme_nt_schluessel(w.protokoll_id), w.ursprung, null, false, w.protokoll_id);
    update public.abnahme_kundenwuensche set nt_nr = r.nr, ursprung_id = w.ursprung where id = w.id;
  end loop;
end $$;

notify pgrst, 'reload schema';
