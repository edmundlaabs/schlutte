-- Visitenkarten 1.22.1: alte Spalte wallpaper_bg_path entfernen.
-- Seit 1.22.0 (live 15.12.2026) wählt jede Karte ihren Hintergrund aus der Bibliothek (wallpaper_hintergrund_id);
-- die bisherigen eigenen Hintergründe hat 20261215_visitenkarten_finish übernommen. Der Code liest die Spalte nicht mehr.
-- Sicherung: bricht ab, falls ein Pfad noch nicht in der Bibliothek steht. Die Dateien im Speicher bleiben unberührt.

do $$
begin
  if exists (
    select 1 from public.visitenkarten k
     where k.wallpaper_bg_path is not null
       and not exists (select 1 from public.visitenkarten_hintergruende h where h.pfad = k.wallpaper_bg_path)
  ) then
    raise exception 'Abbruch: Mindestens ein Hintergrund (wallpaper_bg_path) steht noch nicht in der Bibliothek.';
  end if;
end $$;

alter table public.visitenkarten drop column if exists wallpaper_bg_path;

notify pgrst, 'reload schema';

-- ─── Rollback (bei Bedarf von Hand; Pfade aus der Bibliothek zurückschreiben) ─
-- alter table public.visitenkarten add column if not exists wallpaper_bg_path text;
-- update public.visitenkarten k set wallpaper_bg_path = h.pfad
--   from public.visitenkarten_hintergruende h where h.id = k.wallpaper_hintergrund_id;
