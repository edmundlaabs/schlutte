-- Update-Mails an alle Mitarbeiter (Version 1.14.0, /admin/updates).
-- Manuell im Supabase SQL-Editor ausführen. Idempotent (mehrfach ausführbar), rein additiv: keine bestehende Tabelle wird geändert.
-- Rollback: ../Backup/update-mails-2026-12-03/rollback_20261206_update_mailings.sql

-- ─── 1. Versände ────────────────────────────────────────────────────────────
create table if not exists public.update_mailings (
  id            uuid primary key default gen_random_uuid(),
  versionen     text[] not null default '{}',
  betreff       text not null,
  -- tatsächlich gesendeter Inhalt (Textfassung, Anrede als {Vorname})
  text          text not null,
  -- Einzelteile für „Erneut senden“ (Einleitung, Punkte, Absendername), damit genau derselbe Inhalt rausgeht
  inhalt        jsonb not null default '{}'::jsonb,
  gesendet_von  uuid references public.employees(id) on delete set null,
  erstellt_am   timestamptz not null default now(),
  aktualisiert_am timestamptz not null default now(),
  status        text not null default 'laeuft',
  anzahl_ok     integer not null default 0,
  anzahl_fehler integer not null default 0,
  -- Zähler für „Erneut senden“ (Teil des Idempotency-Keys je Batch)
  versuch       integer not null default 1
);

alter table public.update_mailings drop constraint if exists update_mailings_status_check;
alter table public.update_mailings add constraint update_mailings_status_check
  check (status in ('laeuft', 'fertig', 'teilweise'));

-- Doppelversand-Schutz: höchstens EIN Versand im Status „läuft“.
create unique index if not exists update_mailings_ein_laufender
  on public.update_mailings ((true)) where status = 'laeuft';

create index if not exists update_mailings_erstellt_idx on public.update_mailings (erstellt_am desc);

-- ─── 2. Empfänger je Versand ───────────────────────────────────────────────
create table if not exists public.update_mailing_empfaenger (
  id          uuid primary key default gen_random_uuid(),
  mailing_id  uuid not null references public.update_mailings(id) on delete cascade,
  employee_id uuid not null references public.employees(id) on delete cascade,
  email       text not null,
  status      text not null,
  resend_id   text,
  fehler      text,
  gesendet_am timestamptz,
  constraint update_mailing_empfaenger_unique unique (mailing_id, employee_id)
);

alter table public.update_mailing_empfaenger drop constraint if exists update_mailing_empfaenger_status_check;
alter table public.update_mailing_empfaenger add constraint update_mailing_empfaenger_status_check
  check (status in ('ok', 'fehler'));

-- ─── 3. RLS: lesen und schreiben nur CEO/Admin ─────────────────────────────
alter table public.update_mailings enable row level security;
alter table public.update_mailing_empfaenger enable row level security;

drop policy if exists update_mailings_admin on public.update_mailings;
create policy update_mailings_admin on public.update_mailings
  for all to authenticated
  using ((select public.app_role()) in ('ceo', 'admin'))
  with check ((select public.app_role()) in ('ceo', 'admin'));

drop policy if exists update_mailing_empfaenger_admin on public.update_mailing_empfaenger;
create policy update_mailing_empfaenger_admin on public.update_mailing_empfaenger
  for all to authenticated
  using ((select public.app_role()) in ('ceo', 'admin'))
  with check ((select public.app_role()) in ('ceo', 'admin'));

revoke all on public.update_mailings, public.update_mailing_empfaenger from anon;
grant select, insert, update, delete on public.update_mailings, public.update_mailing_empfaenger to authenticated;

notify pgrst, 'reload schema';
