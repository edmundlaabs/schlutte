-- Abnahme 1.8.0: vierter Prüfstatus „fehlt“ (neben offen / io / mangel / nicht_pruefbar).
--
-- Betroffen: abnahme_positionen.status und abnahme_pruefpunkte.status (CHECK-Constraints aus 20261120_abnahme.sql).
-- Geprüft: Weder Trigger (Sperr-Trigger prüft nur protokolle.status = 'abgeschlossen'), RLS-Policies noch die
-- Checkout-Funktionen vergleichen den Positions-/Prüfpunkt-Status; abnahme_maengel hat keine Statusspalte
-- (ein „fehlt“-Eintrag ist ein Mangel-Datensatz mit Text „Fehlt“ bzw. der Bemerkung). abnahme_unterschriften.bezug
-- bleibt unverändert, damit alte Raum-/Positions-Unterschriften weiter lesbar sind (werden nur nicht mehr verlangt).
--
-- Ausführung: Supabase SQL-Editor, nach 20261129_abnahme_fotolink.sql. Vorher Backup (siehe ../Backup/…).
-- Mehrfach ausführbar. Rollback: 20261130_abnahme_status_fehlt_rollback.sql (Backup-Ordner).

do $$
declare
  c record;
begin
  -- Alle CHECK-Constraints auf den Status-Spalten finden (Namen sind vom System vergeben) und ersetzen.
  for c in
    select conrelid::regclass::text as tabelle, conname
    from pg_constraint
    where contype = 'c'
      and conrelid in ('public.abnahme_positionen'::regclass, 'public.abnahme_pruefpunkte'::regclass)
      and pg_get_constraintdef(oid) ilike '%nicht_pruefbar%'
  loop
    execute format('alter table %s drop constraint %I', c.tabelle, c.conname);
  end loop;
end $$;

alter table public.abnahme_positionen
  add constraint abnahme_positionen_status_check
  check (status in ('offen', 'io', 'mangel', 'fehlt', 'nicht_pruefbar'));

alter table public.abnahme_pruefpunkte
  add constraint abnahme_pruefpunkte_status_check
  check (status in ('offen', 'io', 'mangel', 'fehlt', 'nicht_pruefbar'));
