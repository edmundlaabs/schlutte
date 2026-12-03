-- Abnahme 1.12.0. Rein additiv und idempotent (mehrfach ausführbar), ändert keine Bestandsdaten.
-- Ausführung von Hand im Supabase SQL-Editor. Rückbau: ../Backup/abnahme-1-12-2026-12-03/rollback/20261203_abnahme_1120_rollback.sql
-- Abgeschlossene Protokolle bleiben gesperrt: neue Spalten werden nur vor dem Abschluss geschrieben,
-- abnahme_guard_kinder bleibt unverändert; abnahme_guard_protokoll wird in Block E korrigiert (public_* wieder
-- ausgenommen, wie in 1.7 vorgesehen) – gesperrte Inhaltsspalten bleiben dieselben.

-- ── Block B: Fotos je Prüfpunkt ──
-- Objektfotos können an einem Prüfpunkt hängen (leer = an der Position wie bisher). Wird der Prüfpunkt gelöscht,
-- bleibt das Foto an der Position (on delete set null). Bestehende Fotos bleiben unverändert (null).
alter table public.abnahme_objektfotos
  add column if not exists pruefpunkt_id uuid references public.abnahme_pruefpunkte(id) on delete set null;
create index if not exists abnahme_objektfotos_pruefpunkt_idx on public.abnahme_objektfotos (pruefpunkt_id);

-- ── Block C: Abschluss ──
-- Teilnehmer-E-Mail und -Rolle liegen im bestehenden JSON `teilnehmer` (keine Spalte nötig).
-- Neue Spalten sind nullable/mit Default; Altdaten lesen sie als leer/false/„abnahme“. Die Sperre abgeschlossener
-- Protokolle (abnahme_guard_protokoll) vergleicht die ganze Zeile – die Spalten werden nur vor dem Abschluss gesetzt.
alter table public.abnahme_protokolle add column if not exists weitere_mitarbeiter jsonb not null default '[]'::jsonb;
alter table public.abnahme_protokolle add column if not exists grabnerordner boolean not null default false;
alter table public.abnahme_protokolle add column if not exists kopie_info boolean not null default false;
alter table public.abnahme_protokolle add column if not exists abnahme_art text;
do $$
begin
  if not exists (select 1 from pg_constraint where conname = 'abnahme_protokolle_abnahme_art_check') then
    alter table public.abnahme_protokolle
      add constraint abnahme_protokolle_abnahme_art_check check (abnahme_art is null or abnahme_art in ('abnahme', 'teilabnahme'));
  end if;
end $$;

-- ── Block D: Nachher-Fotos der Mängelliste ──
-- Bewusst OHNE Sperr-Trigger (wie abnahme_behebung): Die Mängelliste wird nach dem Abschluss bearbeitet; das Protokoll
-- selbst bleibt gesperrt. Rückgängig gemachte „behoben“-Haken löschen nichts: die Fotos bekommen `verworfen_at`.
-- Speicherort: protokoll/<protokoll_id>/behebung/<id>.jpg (+ .thumb.jpg, .orig.jpg) im privaten Bucket „abnahme“.
create table if not exists public.abnahme_behebung_fotos (
  id             uuid primary key default gen_random_uuid(),
  behebung_id    uuid not null references public.abnahme_behebung(id) on delete cascade,
  protokoll_id   uuid not null references public.abnahme_protokolle(id) on delete cascade,
  path           text not null,
  path_thumb     text,
  path_original  text,
  breite         integer,
  hoehe          integer,
  aufgenommen_at timestamptz not null default now(),
  verworfen_at   timestamptz,
  created_by     uuid references public.employees(id) on delete set null,
  created_at     timestamptz not null default now()
);
create index if not exists abnahme_behebung_fotos_behebung_idx on public.abnahme_behebung_fotos (behebung_id);
create index if not exists abnahme_behebung_fotos_protokoll_idx on public.abnahme_behebung_fotos (protokoll_id);

alter table public.abnahme_behebung_fotos enable row level security;
drop policy if exists abnahme_behebung_fotos_access on public.abnahme_behebung_fotos;
create policy abnahme_behebung_fotos_access on public.abnahme_behebung_fotos for all to authenticated
  using ((select public.has_app_access('abnahme')))
  with check ((select public.has_app_access('abnahme')));
grant select, insert, update, delete on public.abnahme_behebung_fotos to authenticated;

-- ── Block E: PDF neu erzeugen (interne und Mail-Fassung) ──
-- Verlauf merkt sich, welche Fassung ersetzt wurde. Bestehende Einträge waren immer die interne Fassung.
alter table public.abnahme_pdf_historie add column if not exists art text not null default 'intern';
do $$
begin
  if not exists (select 1 from pg_constraint where conname = 'abnahme_pdf_historie_art_check') then
    alter table public.abnahme_pdf_historie add constraint abnahme_pdf_historie_art_check check (art in ('intern', 'mail'));
  end if;
end $$;

-- Sperr-Trigger der Protokolle: KORREKTUR, keine Lockerung. 20261129_abnahme_fotolink nahm die Spalten public_* aus
-- (Link deaktivieren / neuen Link erzeugen), 20261201_abnahme_190 definierte die Funktion danach neu mit pdf_mail_path,
-- aber ohne public_*. Live ist seitdem die 1.9.0-Fassung aktiv: Link-Verwaltung und „PDF neu erzeugen“ ohne
-- vorhandenen Link scheitern bei abgeschlossenen Protokollen. Hier gilt die Vereinigung beider Ausnahmelisten;
-- alle Inhaltsspalten (auch die neuen aus Block C) bleiben nach dem Abschluss gesperrt.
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
    if (to_jsonb(new) - 'pdf_path' - 'pdf_mail_path' - 'kunde_email' - 'kopie_email' - 'updated_at' - 'checkout_device' - 'checkout_user' - 'checkout_at' - 'rev'
          - 'public_token' - 'public_aktiv' - 'public_erstellt_at' - 'public_widerrufen_at')
       is distinct from
       (to_jsonb(old) - 'pdf_path' - 'pdf_mail_path' - 'kunde_email' - 'kopie_email' - 'updated_at' - 'checkout_device' - 'checkout_user' - 'checkout_at' - 'rev'
          - 'public_token' - 'public_aktiv' - 'public_erstellt_at' - 'public_widerrufen_at') then
      raise exception 'Das Abnahmeprotokoll ist abgeschlossen. Änderungen nur über einen Nachtrag.' using errcode = '42501';
    end if;
  end if;
  return new;
end;
$$;

notify pgrst, 'reload schema';
