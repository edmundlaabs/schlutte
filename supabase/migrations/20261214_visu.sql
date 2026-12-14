-- Visu: Vectorworks-Renderings fotorealistisch aufbereiten (Version 1.20.0, App-Schlüssel "visu").
-- Idempotent (mehrfach ausführbar), rein additiv: keine bestehende Tabelle wird geändert.
-- Lesen: angemeldete Nutzer mit has_app_access('visu'). Schreiben: nur Server (Service-Role) über
-- Server Actions/API-Routen; die Berechtigung (Zugang, CEO/Admin für Presets/Einstellungen) prüft der Server.
--
-- Rollback (Daten gehen verloren, vorher ZIP-Export!):
--   drop table if exists public.visu_log, public.visu_versionen, public.visu_ansichten,
--     public.visu_projekte, public.visu_presets, public.visu_einstellungen cascade;
--   delete from storage.objects where bucket_id = 'visu';  -- bzw. im Dashboard leeren
--   delete from storage.buckets where id = 'visu';

-- ─── 1. Einstellungen (genau eine Zeile) ────────────────────────────────────
create table if not exists public.visu_einstellungen (
  id              smallint primary key default 1 check (id = 1),
  daten           jsonb not null default '{}'::jsonb,
  aktualisiert_von uuid references public.employees(id) on delete set null,
  aktualisiert_am timestamptz not null default now()
);

-- ─── 2. Presets (versioniert: Ändern = neue Zeile mit vorgaenger_id) ─────────
create table if not exists public.visu_presets (
  id            uuid primary key default gen_random_uuid(),
  kategorie     text not null,
  name          text not null,
  beschreibung  text not null default '',
  prompt_en     text not null,
  version       integer not null default 1 check (version >= 1),
  vorgaenger_id uuid references public.visu_presets(id) on delete restrict,
  aktiv         boolean not null default true,
  sortierung    integer not null default 0,
  created_by    uuid references public.employees(id) on delete set null,
  created_at    timestamptz not null default now()
);
alter table public.visu_presets drop constraint if exists visu_presets_kategorie_check;
alter table public.visu_presets add constraint visu_presets_kategorie_check
  check (kategorie in ('boden', 'wand', 'licht', 'basis', 'verschaerfung'));
create index if not exists visu_presets_kategorie_idx on public.visu_presets (kategorie, aktiv, sortierung);
-- Eine Nachfolgeversion je Preset (keine Verzweigung).
create unique index if not exists visu_presets_vorgaenger_uq on public.visu_presets (vorgaenger_id) where vorgaenger_id is not null;

-- ─── 3. Projekte ────────────────────────────────────────────────────────────
create table if not exists public.visu_projekte (
  id            uuid primary key default gen_random_uuid(),
  titel         text not null check (length(btrim(titel)) > 0),
  kommission_nr text check (kommission_nr is null or kommission_nr ~ '^[0-9]{6}$'),
  kunde         text,
  notiz         text,
  -- {boden_id, wand_id, licht_id}
  presets       jsonb not null default '{}'::jsonb,
  -- Schlüssel der Modelle aus visu_einstellungen.daten.modelle, die je Ansicht gerechnet werden
  modelle       jsonb not null default '[]'::jsonb,
  status        text not null default 'entwurf',
  created_by    uuid references public.employees(id) on delete set null,
  created_at    timestamptz not null default now(),
  updated_at    timestamptz not null default now(),
  archiviert_at timestamptz
);
alter table public.visu_projekte drop constraint if exists visu_projekte_status_check;
alter table public.visu_projekte add constraint visu_projekte_status_check
  check (status in ('entwurf', 'in_arbeit', 'fertig', 'archiviert'));
create index if not exists visu_projekte_updated_idx on public.visu_projekte (updated_at desc);
create index if not exists visu_projekte_nr_idx on public.visu_projekte (kommission_nr);

-- ─── 4. Ansichten ───────────────────────────────────────────────────────────
create table if not exists public.visu_ansichten (
  id                      uuid primary key default gen_random_uuid(),
  projekt_id              uuid not null references public.visu_projekte(id) on delete cascade,
  name                    text not null,
  sortierung              integer not null default 0,
  quelle_dateiname        text,
  original_path           text not null,
  bereinigt_path          text,
  breite                  integer check (breite is null or breite > 0),
  hoehe                   integer check (hoehe is null or hoehe > 0),
  hinweis_en              text,
  vorpruefung             jsonb,
  presets_override        jsonb,
  freigegebene_version_id uuid,
  created_at              timestamptz not null default now()
);
create index if not exists visu_ansichten_projekt_idx on public.visu_ansichten (projekt_id, sortierung);

-- ─── 5. Versionen (V1, V2 … je Ansicht, über alle Modelle fortlaufend) ──────
create table if not exists public.visu_versionen (
  id                  uuid primary key default gen_random_uuid(),
  ansicht_id          uuid not null references public.visu_ansichten(id) on delete cascade,
  nr                  integer not null check (nr >= 1),
  status              text not null default 'wartend',
  modell              text not null,
  parameter           jsonb not null default '{}'::jsonb,
  prompt              text not null,
  preset_snapshot     jsonb not null default '{}'::jsonb,
  eingabe_path        text,
  ergebnis_path       text,
  vorschau_path       text,
  provider_request_id text,
  kosten_usd          numeric(10, 4),
  qc_status           text,
  qc_kanten_score     numeric(6, 4),
  qc_befund           jsonb,
  auto_retry_von      uuid references public.visu_versionen(id) on delete set null,
  fehler              text,
  created_by          uuid references public.employees(id) on delete set null,
  created_at          timestamptz not null default now(),
  gestartet_at        timestamptz,
  fertig_at           timestamptz
);
alter table public.visu_versionen drop constraint if exists visu_versionen_status_check;
alter table public.visu_versionen add constraint visu_versionen_status_check
  check (status in ('wartend', 'laeuft', 'fertig', 'fehler', 'verworfen'));
alter table public.visu_versionen drop constraint if exists visu_versionen_qc_check;
alter table public.visu_versionen add constraint visu_versionen_qc_check
  check (qc_status is null or qc_status in ('ok', 'warnung', 'fehler'));
create unique index if not exists visu_versionen_nr_uq on public.visu_versionen (ansicht_id, nr);
create unique index if not exists visu_versionen_request_uq on public.visu_versionen (provider_request_id) where provider_request_id is not null;
create index if not exists visu_versionen_offen_idx on public.visu_versionen (status) where status in ('wartend', 'laeuft');

-- Freigabe zeigt auf eine Version (nach Anlage von visu_versionen).
alter table public.visu_ansichten drop constraint if exists visu_ansichten_freigabe_fk;
alter table public.visu_ansichten add constraint visu_ansichten_freigabe_fk
  foreign key (freigegebene_version_id) references public.visu_versionen(id) on delete set null;

-- Nächste Versionsnummer atomar vergeben (Advisory-Lock je Ansicht, parallele Batch-Aufträge).
create or replace function public.visu_naechste_nr(p_ansicht uuid)
returns integer
language plpgsql
security definer
set search_path = public
as $$
declare
  n integer;
begin
  perform pg_advisory_xact_lock(hashtext('visu_nr:' || p_ansicht::text));
  select coalesce(max(nr), 0) + 1 into n from public.visu_versionen where ansicht_id = p_ansicht;
  return n;
end;
$$;
revoke all on function public.visu_naechste_nr(uuid) from public, anon, authenticated;

-- ─── 6. Archiv-Log ──────────────────────────────────────────────────────────
create table if not exists public.visu_log (
  id          uuid primary key default gen_random_uuid(),
  aktion      text not null,
  projekt_id  uuid references public.visu_projekte(id) on delete set null,
  details     jsonb not null default '{}'::jsonb,
  nutzer_id   uuid references public.employees(id) on delete set null,
  nutzer_name text not null,
  anzahl      integer not null default 0,
  bytes       bigint not null default 0,
  created_at  timestamptz not null default now()
);
alter table public.visu_log drop constraint if exists visu_log_aktion_check;
alter table public.visu_log add constraint visu_log_aktion_check
  check (aktion in ('zip', 'geloescht', 'aufbewahrung'));
create index if not exists visu_log_created_idx on public.visu_log (created_at desc);

-- ─── 7. RLS: nur lesen mit App-Zugang, Schreiben nur Service-Role ───────────
do $$
declare
  t text;
begin
  foreach t in array array['visu_einstellungen', 'visu_presets', 'visu_projekte', 'visu_ansichten', 'visu_versionen', 'visu_log'] loop
    execute format('alter table public.%I enable row level security', t);
    execute format('drop policy if exists %I on public.%I', t || '_lesen', t);
    execute format('create policy %I on public.%I for select to authenticated using ((select public.has_app_access(''visu'')))', t || '_lesen', t);
  end loop;
end $$;

-- ─── 8. Storage: privater Bucket, Zugriff nur über Signed URLs ──────────────
-- Keine Policies für authenticated: Upload über Signed Upload URLs, Lesen über Signed URLs (beide vom Server erzeugt).
insert into storage.buckets (id, name, public, file_size_limit)
values ('visu', 'visu', false, 104857600)
on conflict (id) do nothing;

-- ─── 9. Startwerte ──────────────────────────────────────────────────────────
insert into public.visu_presets (kategorie, name, beschreibung, prompt_en, sortierung)
select v.kategorie, v.name, v.beschreibung, v.prompt_en, v.sortierung
from (values
  ('basis', 'Basis-Prompt', 'Fester Rahmen: nichts erfinden, alles außer drei Änderungen sperren.',
   E'Precise local edit of this image. Do not invent any new element, object, opening, room, picture, window or color.\nSTRICTLY PRESERVE everything exactly as in the input: every wall, ceiling, surface, panel, cabinet, wall cladding, slatted wood panel, door, door frame, window, bench, cushion, stool, table, shelf and the view outside – identical shape, edges, position, size, exact color, material and texture. Do not repaint, redesign, add, remove, move, crop or re-render anything. Camera, lens, perspective and framing identical.\n{ansicht_hinweis}\nONLY THREE CHANGES:\n1) Floor only: {boden_prompt} Same floor outline and plank direction as in the input.\n2) {wand_prompt}\n3) {licht_prompt}\nNo new objects, no new light sources.', 0),
  ('boden', 'Eiche geölt 20 cm klassisch', 'Eichenparkett geölt, Dielen 20 cm, Sortierung klassisch mit wenigen kleinen Ästen.',
   'replace the floor texture with oiled oak plank parquet, plank width 20 cm, classic grade with few small knots, matte natural oiled finish, warm natural oak tone, subtle grain variation, fine plank joints.', 0),
  ('wand', 'Matt, keine Spiegelung', 'Wände und Decke vollständig matt, Farbe unverändert.',
   'Walls and ceiling read as completely matte flat paint: no gloss, no reflections, no mirroring, no specular highlights – keep their exact color and tone.', 0),
  ('licht', 'Tageslicht weich', 'Weiches Tageslicht aus den Fenstern, gleiche Lichtrichtung, vorhandene LED-Streifen dezent.',
   'Make the lighting photorealistic: soft natural daylight from the windows, soft contact shadows, gentle ambient occlusion in corners, same light direction as in the input, without changing any surface color or material. Keep existing warm indirect LED strips subtle and only where already present.', 0),
  ('verschaerfung', 'Verschärfung Neuberechnung', 'Wird beim automatischen Neurechnen angehängt, mit den Befunden der Prüfung.',
   'The following must NOT appear: {qc_befunde}. Any wall that looks reflective in the input is a solid closed wall.', 0)
) as v(kategorie, name, beschreibung, prompt_en, sortierung)
where not exists (
  select 1 from public.visu_presets p where p.kategorie = v.kategorie and p.name = v.name and p.version = 1
);

-- Einstellungen: nur anlegen, wenn noch keine Zeile existiert (Werte setzt die App über /visu/einstellungen).
insert into public.visu_einstellungen (id, daten)
values (1, '{}'::jsonb)
on conflict (id) do nothing;
