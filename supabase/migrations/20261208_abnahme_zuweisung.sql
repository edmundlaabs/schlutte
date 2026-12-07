-- Abnahme 1.17.0: Protokoll einem Mitarbeiter zuweisen + Benachrichtigung per E-Mail.
--
-- Je Zuweisung (und je „Benachrichtigung erneut senden“) eine Zeile: an wen, von wem, Notiz, Ergebnis des Mailversands.
-- „zugewiesen von … am …“ auf der Protokollseite = letzte Zeile mit erneut = false; Mail-Status = letzte Zeile überhaupt.
-- abnahme_protokolle.mitarbeiter_id/_name bleiben die maßgebliche Zuweisung (wie bisher, rev wird hochgezählt).
-- Bewusst NICHT abnahme_versand (das ist das Kundenversand-Protokoll mit eigener Wiederholungslogik).
--
-- Rein additiv, idempotent, ändert keine Bestandsdaten (abgeschlossene Protokolle unberührt).
-- Ausführung: Supabase SQL-Editor bzw. Supabase-Anbindung, VOR dem Deploy von 1.17.0 (ohne Tabelle speichert die App
-- die Zuweisung trotzdem, verschickt aber keine Mail und meldet das).
-- Rollback: ../Backup/abnahme-zuweisung-2026-12-07/rollback/20261208_abnahme_zuweisung_rollback.sql

create table if not exists public.abnahme_zuweisungen (
  id              uuid primary key default gen_random_uuid(),
  protokoll_id    uuid not null references public.abnahme_protokolle(id) on delete cascade,
  an_employee_id  uuid references public.employees(id) on delete set null,
  an_email        text,                                  -- Adresse zum Zeitpunkt der Zuweisung (null = keine hinterlegt)
  von_employee_id uuid references public.employees(id) on delete set null,
  notiz           text check (notiz is null or char_length(notiz) <= 500),
  mail_status     text not null check (mail_status in ('gesendet', 'fehler', 'keine_mail', 'selbst')),
  fehler          text,                                  -- Grund bei 'fehler' bzw. Hinweis bei 'keine_mail'
  umgeleitet_an   text,                                  -- MAIL_REDIRECT_TO beim Versand (Testschutz)
  resend_id       text,
  erneut          boolean not null default false,        -- true = „Benachrichtigung erneut senden“, keine neue Zuweisung
  created_at      timestamptz not null default now()
);
create index if not exists abnahme_zuweisungen_protokoll_idx on public.abnahme_zuweisungen (protokoll_id, created_at desc);

alter table public.abnahme_zuweisungen enable row level security;
drop policy if exists abnahme_zuweisungen_access on public.abnahme_zuweisungen;
create policy abnahme_zuweisungen_access on public.abnahme_zuweisungen for all to authenticated
  using ((select public.has_app_access('abnahme')))
  with check ((select public.has_app_access('abnahme')));
grant select, insert, update, delete on public.abnahme_zuweisungen to authenticated;

comment on table public.abnahme_zuweisungen is 'Seit 1.17.0: Zuweisungen von Abnahmeprotokollen an Mitarbeiter samt Ergebnis der Benachrichtigungs-Mail.';

notify pgrst, 'reload schema';
