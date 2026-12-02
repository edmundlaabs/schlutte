-- Reparatur fehlender Foto-/Unterschriftszeilen (Dry-Run). NUR LESEND – schreibt nichts.
-- Hintergrund: Sync-Fehler 02.12.2026 (Pfade gingen bei abgebrochenem Sync verloren, siehe DECISIONS.md „Lessons“).
-- Aufruf: in der Supabase-SQL-Konsole, :protokoll durch die Protokoll-ID ersetzen. Ausführung des Reparaturblocks (unten, auskommentiert)
-- nur nach ausdrücklicher Freigabe von Eddy. Abgeschlossene Protokolle sperren Kind-Tabellen per Trigger
-- (abnahme_guard_kinder): der Block muss dann in EINER Transaktion mit `set local role postgres`/Service-Rolle laufen
-- (der Trigger lässt current_user nicht in ('authenticated','anon') durch) und bumpt weder rev noch status.

-- 1. Fotos (Mangel- und Objektfotos) des letzten Tablet-Stands, die im Storage liegen, aber keine Zeile haben
with st as (
  select doc from abnahme_staende where protokoll_id = ':protokoll' and art = 'tablet' order by created_at desc limit 1
), tf as (
  select f->>'id' id, f->>'mangelId' mangel_id, (f->>'breite')::int breite, (f->>'hoehe')::int hoehe, f->>'aufgenommenAt' aufgenommen_at
  from st, jsonb_array_elements(st.doc->'fotos') f
)
select tf.id, tf.mangel_id,
  'protokoll/:protokoll/fotos/' || tf.id || '.jpg' as pfad,
  'protokoll/:protokoll/fotos/' || tf.id || '.thumb.jpg' as pfad_thumb,
  exists (select 1 from storage.objects o where o.bucket_id = 'abnahme' and o.name = 'protokoll/:protokoll/fotos/' || tf.id || '.jpg') as datei_da,
  exists (select 1 from abnahme_maengel m where m.id::text = tf.mangel_id) as mangel_da,
  exists (select 1 from abnahme_fotos x where x.id::text = tf.id) as zeile_da
from tf order by tf.id;

-- 2. Unterschriften des letzten Tablet-Stands ohne Zeile
with st as (
  select doc from abnahme_staende where protokoll_id = ':protokoll' and art = 'tablet' order by created_at desc limit 1
)
select u->>'id' id, u->>'bezug' bezug, u->>'name' name, u->>'rolle' rolle, u->>'zeitpunkt' zeitpunkt,
  'protokoll/:protokoll/unterschriften/' || (u->>'id') || '.png' as pfad,
  exists (select 1 from storage.objects o where o.bucket_id = 'abnahme' and o.name = 'protokoll/:protokoll/unterschriften/' || (u->>'id') || '.png') as datei_da,
  exists (select 1 from abnahme_unterschriften x where x.id::text = u->>'id') as zeile_da
from st, jsonb_array_elements(st.doc->'unterschriften') u;

-- 3. Storage-Dateien ohne Zeile und ohne Eintrag im Tablet-Stand (nicht rekonstruierbar, z. B. gelöschte Fotos)
-- (Auswertung: Dateien unter protokoll/:protokoll/fotos/*.jpg, deren ID weder in abnahme_fotos/abnahme_objektfotos/abnahme_kundenwuensche
--  noch im Tablet-Stand vorkommt.)

/* ── REPARATURBLOCK (NICHT AUSFÜHREN ohne Freigabe) ───────────────────────────
begin;
  -- Fotos
  insert into abnahme_fotos (id, protokoll_id, mangel_id, path, path_thumb, breite, hoehe, aufgenommen_at)
  select tf.id::uuid, ':protokoll'::uuid, tf.mangel_id::uuid,
         'protokoll/:protokoll/fotos/' || tf.id || '.jpg', 'protokoll/:protokoll/fotos/' || tf.id || '.thumb.jpg',
         tf.breite, tf.hoehe, tf.aufgenommen_at::timestamptz
  from (...Abfrage 1 mit datei_da und mangel_da und not zeile_da...) tf
  on conflict (id) do nothing;
  -- Unterschriften analog (Abfrage 2)
commit;
─────────────────────────────────────────────────────────────────────────────── */
