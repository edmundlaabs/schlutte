-- Abnahme 1.10.2: Dateigrößen für die Dateiübersicht der Ablage. REIN LESEND (keine Tabelle, keine Daten, keine Änderung an Bestandsobjekten).
-- Liefert nur Name, Größe und Datum der Storage-Objekte der übergebenen Protokolle/Regieberichte. Zugriff nur mit Abnahme-Freigabe
-- (gleiche Prüfung wie die RLS-Policies), nie für andere Buckets/Pfade.
-- Rollback: drop function if exists public.abnahme_dateigroessen(uuid[]);
create or replace function public.abnahme_dateigroessen(p_ids uuid[])
returns table (dok_id uuid, name text, size bigint, created_at timestamptz)
language sql
stable
security definer
set search_path = public, storage
as $$
  select i.id as dok_id, o.name, coalesce((o.metadata->>'size')::bigint, 0) as size, o.created_at
  from unnest(p_ids) as i(id)
  join storage.objects o
    on o.bucket_id = 'abnahme'
   and (o.name like 'protokoll/' || i.id::text || '/%' or o.name like 'regie/' || i.id::text || '/%')
  where public.has_app_access('abnahme');
$$;
revoke all on function public.abnahme_dateigroessen(uuid[]) from public, anon;
grant execute on function public.abnahme_dateigroessen(uuid[]) to authenticated;
