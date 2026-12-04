-- Migration: Bestellliste — Ablauf „bei Noah aufgeben → bestellt / storniert“.
-- Additiv und idempotent. Bestehende Stapel gelten als „bestellt“ (so war der alte Knopf gemeint).
--   status 'angefragt'  → liegt bei Noah („Wird bestellt“)
--   status 'bestellt'   → von Noah bestellt (Archiv)
--   status 'storniert'  → von Noah storniert (Archiv)

alter table public.order_batches
  add column if not exists status text not null default 'bestellt',
  add column if not exists done_at timestamptz,
  add column if not exists done_by_initials text,
  add column if not exists remark text;

do $$
begin
  if not exists (select 1 from pg_constraint where conname = 'order_batches_status_check') then
    alter table public.order_batches
      add constraint order_batches_status_check check (status in ('angefragt', 'bestellt', 'storniert'));
  end if;
end;
$$;

create index if not exists order_batches_status_idx on public.order_batches (status);
