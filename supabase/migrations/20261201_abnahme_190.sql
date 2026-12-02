-- Abnahme 1.9.0: Kundenwünsche (Nachtrag kundenseitig), Abschluss-Felder, Verantwortlich je Mangel, Behebungsliste,
-- 2. Abnahme (folge_von), komprimiertes Mail-PDF. Rein additiv und mehrfach ausführbar; bestehende Protokolle bleiben
-- unverändert (neue Spalten sind nullable oder haben Defaults). Rollback: ../Backup/abnahme-190-2026-12-02/rollback/.

-- ─── 1. Protokoll: neue Spalten ──────────────────────────────────────────────
alter table public.abnahme_protokolle add column if not exists abnehmer_name  text;
alter table public.abnahme_protokolle add column if not exists pflegeanleitung boolean not null default false;
alter table public.abnahme_protokolle add column if not exists folge_von      uuid references public.abnahme_protokolle(id) on delete set null;
alter table public.abnahme_protokolle add column if not exists pdf_mail_path  text;
create index if not exists abnahme_protokolle_folge_idx on public.abnahme_protokolle (folge_von);

-- Nach dem Abschluss darf zusätzlich das Mail-PDF abgelegt werden (wie pdf_path).
create or replace function public.abnahme_guard_protokoll()
returns trigger language plpgsql set search_path = public as $$
begin
  if current_user not in ('authenticated', 'anon') then
    return coalesce(new, old);
  end if;
  if tg_op = 'DELETE' then
    if old.status = 'abgeschlossen' then
      raise exception 'Abgeschlossene Abnahmeprotokolle können nicht gelöscht werden.' using errcode = '42501';
    end if;
    return old;
  end if;
  if tg_op = 'UPDATE' and old.status = 'abgeschlossen' then
    if (to_jsonb(new) - 'pdf_path' - 'pdf_mail_path' - 'kunde_email' - 'kopie_email' - 'updated_at' - 'checkout_device' - 'checkout_user' - 'checkout_at' - 'rev')
       is distinct from
       (to_jsonb(old) - 'pdf_path' - 'pdf_mail_path' - 'kunde_email' - 'kopie_email' - 'updated_at' - 'checkout_device' - 'checkout_user' - 'checkout_at' - 'rev') then
      raise exception 'Das Abnahmeprotokoll ist abgeschlossen. Änderungen nur über einen Nachtrag.' using errcode = '42501';
    end if;
  end if;
  return new;
end;
$$;

-- ─── 2. Mängel: Verantwortlich ───────────────────────────────────────────────
alter table public.abnahme_maengel add column if not exists verantwortlich text;
alter table public.abnahme_maengel add column if not exists verantwortlich_firma text;
alter table public.abnahme_maengel drop constraint if exists abnahme_maengel_verantwortlich_check;
alter table public.abnahme_maengel add constraint abnahme_maengel_verantwortlich_check
  check (verantwortlich is null or verantwortlich in ('intern', 'extern'));

-- ─── 3. Kundenwünsche (Nachtrag kundenseitig) ────────────────────────────────
-- Keine Mängel: eigene Tabelle, ein optionales Foto je Eintrag (Spalten foto_*).
create table if not exists public.abnahme_kundenwuensche (
  id                  uuid primary key default gen_random_uuid(),
  protokoll_id        uuid not null references public.abnahme_protokolle(id) on delete cascade,
  sort                integer not null default 0,
  text                text not null check (length(btrim(text)) > 0),
  raum_id             uuid references public.abnahme_raeume(id) on delete set null,
  position_text       text,
  foto_id             uuid,
  foto_path           text,
  foto_path_thumb     text,
  foto_breite         integer,
  foto_hoehe          integer,
  foto_aufgenommen_at timestamptz,
  created_at          timestamptz not null default now()
);
create index if not exists abnahme_kundenwuensche_protokoll_idx on public.abnahme_kundenwuensche (protokoll_id, sort);

drop trigger if exists abnahme_kundenwuensche_guard on public.abnahme_kundenwuensche;
create trigger abnahme_kundenwuensche_guard before insert or update or delete on public.abnahme_kundenwuensche
  for each row execute function public.abnahme_guard_kinder();

alter table public.abnahme_kundenwuensche enable row level security;
drop policy if exists abnahme_kundenwuensche_access on public.abnahme_kundenwuensche;
create policy abnahme_kundenwuensche_access on public.abnahme_kundenwuensche for all to authenticated
  using ((select public.has_app_access('abnahme')))
  with check ((select public.has_app_access('abnahme')));
grant select, insert, update, delete on public.abnahme_kundenwuensche to authenticated;

-- ─── 4. Behebungsliste (nach dem Abschluss) ──────────────────────────────────
-- Bewusst OHNE Sperr-Trigger: Das Protokoll bleibt gesperrt, die Liste wird danach abgehakt und zugeordnet.
-- Ein Eintrag je Punkt (punkt_key = Position|Prüfpunkt), als Momentaufnahme mit Titel/Raum/Text.
create table if not exists public.abnahme_behebung (
  id             uuid primary key default gen_random_uuid(),
  protokoll_id   uuid not null references public.abnahme_protokolle(id) on delete cascade,
  punkt_key      text not null,
  art            text not null check (art in ('mangel', 'fehlt', 'nicht_pruefbar')),
  raum           text,
  titel          text not null,
  bemerkung      text,
  frist          date,
  verantwortlich text check (verantwortlich is null or verantwortlich in ('intern', 'extern')),
  firma          text,
  behoben_at     timestamptz,
  behoben_von    uuid references public.employees(id) on delete set null,
  sort           integer not null default 0,
  created_at     timestamptz not null default now(),
  unique (protokoll_id, punkt_key)
);
create index if not exists abnahme_behebung_protokoll_idx on public.abnahme_behebung (protokoll_id, sort);

alter table public.abnahme_behebung enable row level security;
drop policy if exists abnahme_behebung_access on public.abnahme_behebung;
create policy abnahme_behebung_access on public.abnahme_behebung for all to authenticated
  using ((select public.has_app_access('abnahme')))
  with check ((select public.has_app_access('abnahme')));
grant select, insert, update, delete on public.abnahme_behebung to authenticated;

notify pgrst, 'reload schema';
