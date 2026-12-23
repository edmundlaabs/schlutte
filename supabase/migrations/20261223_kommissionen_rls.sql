-- ════════════════════════════════════════════════════════════════════════════
-- Kommissionen, Dokumente, Drucke und Bestellliste nach App-Zugriff absichern
-- ════════════════════════════════════════════════════════════════════════════
-- Die Freischaltung (employees.app_access) gilt damit auch in der Datenbank. CEO/Admin sind über has_app_access() immer dabei.
-- Ändert nur Regeln und Rechte, keine Daten. Mehrfach ausführbar.
--
-- VOR DEM AUSFÜHREN
--   1. Geprüfte Sicherung (Struktur und Daten) nach ../Backup/.
--   2. Schlutte ab 1.28.0 muss live sein. Ältere Stände zeigen ohne Zugriff Beispielkommissionen.
-- Rückgängig: ../Backup/wochenplanung-1-2026-12-23/rollback/20261223_kommissionen_rls_rueckgaengig.sql
--
--   Tabelle          Lesen                          Anlegen              Ändern      Löschen
--   commissions      werkstatt, personal, abnahme   werkstatt, abnahme   werkstatt   werkstatt
--   documents        werkstatt alle Arten; personal nur „oberflaeche“ (auch schreiben, löschen)
--                    werkstatt legt an/ändert laufzettel und palette, löscht alle Arten
--   document_prints  wer das Dokument lesen darf    ebenso               –           – (nur Kaskade)
--   orders           bestellliste                   bestellliste         bestellliste bestellliste
--   order_batches    bestellliste                   bestellliste         bestellliste –

begin;

-- ─── 1. Rechte auf Tabellenebene ─────────────────────────────────────────────
-- TRUNCATE umgeht RLS und wird von der App nie gebraucht.
revoke all on public.commissions, public.documents, public.document_prints,
              public.orders, public.order_batches from anon, authenticated;
grant select, insert, update, delete on public.commissions, public.documents, public.orders to authenticated;
grant select, insert on public.document_prints to authenticated;
grant select, insert, update on public.order_batches to authenticated;

alter table public.commissions     enable row level security;
alter table public.documents       enable row level security;
alter table public.document_prints enable row level security;
alter table public.orders          enable row level security;
alter table public.order_batches   enable row level security;

-- ─── 2. Bisherige Regeln ersetzen ──────────────────────────────────────────────
drop policy if exists "Allow authenticated users to manage commissions"     on public.commissions;
drop policy if exists "Allow authenticated users to manage documents"       on public.documents;
drop policy if exists "Allow authenticated users to manage document prints" on public.document_prints;
drop policy if exists "auth all orders"        on public.orders;
drop policy if exists "auth all order_batches" on public.order_batches;

-- ─── 3. commissions ──────────────────────────────────────────────────────────
drop policy if exists commissions_select on public.commissions;
create policy commissions_select on public.commissions for select to authenticated
  using ((select public.has_app_access('werkstatt'))
      or (select public.has_app_access('personal'))
      or (select public.has_app_access('abnahme')));

drop policy if exists commissions_insert on public.commissions;
create policy commissions_insert on public.commissions for insert to authenticated
  with check ((select public.has_app_access('werkstatt')) or (select public.has_app_access('abnahme')));

drop policy if exists commissions_update on public.commissions;
create policy commissions_update on public.commissions for update to authenticated
  using ((select public.has_app_access('werkstatt')))
  with check ((select public.has_app_access('werkstatt')));

drop policy if exists commissions_delete on public.commissions;
create policy commissions_delete on public.commissions for delete to authenticated
  using ((select public.has_app_access('werkstatt')));

-- ─── 4. documents ────────────────────────────────────────────────────────────
drop policy if exists documents_select on public.documents;
create policy documents_select on public.documents for select to authenticated
  using ((select public.has_app_access('werkstatt'))
      or (document_type = 'oberflaeche' and (select public.has_app_access('personal'))));

drop policy if exists documents_insert on public.documents;
create policy documents_insert on public.documents for insert to authenticated
  with check ((document_type in ('laufzettel', 'palette') and (select public.has_app_access('werkstatt')))
           or (document_type = 'oberflaeche' and (select public.has_app_access('personal'))));

drop policy if exists documents_update on public.documents;
create policy documents_update on public.documents for update to authenticated
  using ((document_type in ('laufzettel', 'palette') and (select public.has_app_access('werkstatt')))
      or (document_type = 'oberflaeche' and (select public.has_app_access('personal'))))
  with check ((document_type in ('laufzettel', 'palette') and (select public.has_app_access('werkstatt')))
           or (document_type = 'oberflaeche' and (select public.has_app_access('personal'))));

drop policy if exists documents_delete on public.documents;
create policy documents_delete on public.documents for delete to authenticated
  using ((select public.has_app_access('werkstatt'))
      or (document_type = 'oberflaeche' and (select public.has_app_access('personal'))));

-- ─── 5. document_prints ──────────────────────────────────────────────────────
-- Die Unterabfrage läuft mit den Regeln von documents: sichtbar ist ein Druck genau dann,
-- wenn das Dokument sichtbar ist.
drop policy if exists document_prints_select on public.document_prints;
create policy document_prints_select on public.document_prints for select to authenticated
  using (exists (select 1 from public.documents d where d.id = document_id));

drop policy if exists document_prints_insert on public.document_prints;
create policy document_prints_insert on public.document_prints for insert to authenticated
  with check (exists (select 1 from public.documents d where d.id = document_id));

-- ─── 6. Bestellliste ─────────────────────────────────────────────────────────
drop policy if exists orders_bestellliste on public.orders;
create policy orders_bestellliste on public.orders for all to authenticated
  using ((select public.has_app_access('bestellliste')))
  with check ((select public.has_app_access('bestellliste')));

drop policy if exists order_batches_bestellliste on public.order_batches;
create policy order_batches_bestellliste on public.order_batches for all to authenticated
  using ((select public.has_app_access('bestellliste')))
  with check ((select public.has_app_access('bestellliste')));

-- ─── 7. Selbstprüfung ────────────────────────────────────────────────────────
-- Permissive Regeln werden mit ODER verknüpft: eine übersehene offene Regel hebt alles auf.
do $$
declare
  fremd text;
begin
  select string_agg(tablename || ': ' || policyname, ', ') into fremd
    from pg_policies
   where schemaname = 'public'
     and tablename in ('commissions', 'documents', 'document_prints', 'orders', 'order_batches')
     and policyname not in ('commissions_select', 'commissions_insert', 'commissions_update', 'commissions_delete',
                            'documents_select', 'documents_insert', 'documents_update', 'documents_delete',
                            'document_prints_select', 'document_prints_insert',
                            'orders_bestellliste', 'order_batches_bestellliste');
  if fremd is not null then
    raise exception 'Unbekannte Regeln gefunden, nichts geändert: %', fremd;
  end if;
end;
$$;

commit;

notify pgrst, 'reload schema';
