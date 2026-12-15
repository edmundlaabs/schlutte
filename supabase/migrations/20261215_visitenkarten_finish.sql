-- Visitenkarten 1.22.0: QR-Wallpaper B2.3 „Lack vollflächig“.
-- 1. Je Karte ein Finish (höllental: dust, sand, earth, chocolate, plant, ocean, shadow; Standard shadow).
-- 2. Hintergrund-Bibliothek: Bilder lädt nur CEO/Admin hoch, jede Karte (jeder Brand) kann sie wählen.
--    Ist ein Bibliotheksbild gewählt, ersetzt es das Finish.
-- Idempotent und rein additiv: wallpaper_bg_path bleibt bestehen, bis der neue Stand live ist
-- (der alte Code liest die Spalte noch). Rollback am Ende der Datei (auskommentiert).

-- ─── 1. Bibliothek ───────────────────────────────────────────────────────────

create table if not exists public.visitenkarten_hintergruende (
  id          uuid primary key default gen_random_uuid(),
  name        text not null check (length(btrim(name)) > 0 and length(name) <= 80),
  -- Pfad im privaten Speicherbereich 'visitenkarten', z. B. hintergruende/<uuid>.jpg
  pfad        text not null unique check (length(pfad) > 0),
  erstellt_von uuid references public.employees(id) on delete set null,
  created_at  timestamptz not null default now()
);

alter table public.visitenkarten_hintergruende enable row level security;

drop policy if exists visitenkarten_hintergruende_admin on public.visitenkarten_hintergruende;
create policy visitenkarten_hintergruende_admin on public.visitenkarten_hintergruende for all to authenticated
  using ((select public.app_role()) in ('ceo', 'admin'))
  with check ((select public.app_role()) in ('ceo', 'admin'));

revoke all on public.visitenkarten_hintergruende from anon;

-- ─── 2. Karte: Finish und gewähltes Bibliotheksbild ──────────────────────────

alter table public.visitenkarten
  add column if not exists wallpaper_finish text not null default 'shadow';

do $$
begin
  if not exists (select 1 from pg_constraint where conname = 'visitenkarten_wallpaper_finish_check') then
    alter table public.visitenkarten add constraint visitenkarten_wallpaper_finish_check
      check (wallpaper_finish in ('dust', 'sand', 'earth', 'chocolate', 'plant', 'ocean', 'shadow'));
  end if;
end $$;

alter table public.visitenkarten
  add column if not exists wallpaper_hintergrund_id uuid
    references public.visitenkarten_hintergruende(id) on delete set null;

create index if not exists visitenkarten_hintergrund_idx
  on public.visitenkarten (wallpaper_hintergrund_id) where wallpaper_hintergrund_id is not null;

-- ─── 3. Übernahme: bisherige eigene Hintergründe in die Bibliothek ───────────

insert into public.visitenkarten_hintergruende (name, pfad)
select 'Hintergrund ' || i.first_name || ' ' || i.last_name, k.wallpaper_bg_path
  from public.visitenkarten k
  join public.visitenkarten_inhaber i on i.id = k.holder_id
 where k.wallpaper_bg_path is not null
on conflict (pfad) do nothing;

update public.visitenkarten k
   set wallpaper_hintergrund_id = h.id
  from public.visitenkarten_hintergruende h
 where h.pfad = k.wallpaper_bg_path
   and k.wallpaper_hintergrund_id is null;

notify pgrst, 'reload schema';

-- ─── Rollback (bei Bedarf von Hand) ──────────────────────────────────────────
-- alter table public.visitenkarten drop column if exists wallpaper_hintergrund_id;
-- alter table public.visitenkarten drop constraint if exists visitenkarten_wallpaper_finish_check;
-- alter table public.visitenkarten drop column if exists wallpaper_finish;
-- drop table if exists public.visitenkarten_hintergruende;
-- Später (nach dem Live-Gang von 1.22.0): alter table public.visitenkarten drop column wallpaper_bg_path;
