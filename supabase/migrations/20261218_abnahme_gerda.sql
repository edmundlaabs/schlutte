-- Abnahme → Gerda (Mängel als Teilaufgaben) + Wochen-Mail mit den offenen Gerda-Aufgaben (1.27.0).
--
-- 1. employees.gerda_person   – Zuordnung Mitarbeiter ↔ Gerda-Person (Admin, einmalig; eindeutig).
-- 2. abnahme_gerda_links      – je Punkt der Mängelliste höchstens eine Gerda-Teilaufgabe (unique behebung_id).
-- 3. gerda_mail_einstellungen – Zeitplan der Wochen-Mail je Mitarbeiter (fehlt die Zeile: Sonntag 11 Uhr, an).
-- 4. gerda_mail_versand       – Historie aller Wochen-Mails (Inhalt, Status); unique (employee_id, slot) bei 'plan'.
-- 5. gerda_mail_laeufe        – je stündlichem Lauf eine Zeile (Fehler-Hinweis auf der Startseite, Kenntnisnahme).
-- 6. abnahme_gerda_uebertragen() – Übertragung in EINER Transaktion mit Sperre je Protokoll (Doppelklick-sicher).
-- 7. Trigger auf abnahme_behebung.behoben_at – „behoben“ hakt die Gerda-Teilaufgabe ab, Zurücknehmen öffnet sie wieder,
--    die Hauptaufgabe folgt. Nur Abnahme → Gerda; ein Haken in Gerda ändert die Abnahme nicht.
--
-- Rein additiv, idempotent. Bestandsdaten (abgeschlossene Protokolle, Gerda-Aufgaben) bleiben unverändert.
-- Rollback: ../Backup/abnahme-gerda-2026-12-18/rollback/20261218_abnahme_gerda_rollback.sql

-- ─── 1. Mitarbeiter ↔ Gerda-Person ───────────────────────────────────────────
-- on update cascade: Gerda benennt Personen um (usePersons.renamePerson ändert den Primärschlüssel).
alter table public.employees
  add column if not exists gerda_person text null;
do $$
begin
  if not exists (select 1 from pg_constraint where conname = 'employees_gerda_person_fkey') then
    alter table public.employees
      add constraint employees_gerda_person_fkey foreign key (gerda_person)
      references public.gerda_persons(name) on update cascade on delete set null;
  end if;
end $$;
create unique index if not exists employees_gerda_person_uidx on public.employees (gerda_person) where gerda_person is not null;
comment on column public.employees.gerda_person is 'Seit 1.27.0: zugeordnete Gerda-Person (gerda_persons.name), vom Admin gesetzt.';

-- ─── 2. Verknüpfung Mängelliste ↔ Gerda ─────────────────────────────────────
create table if not exists public.abnahme_gerda_links (
  id              uuid primary key default gen_random_uuid(),
  behebung_id     uuid not null unique references public.abnahme_behebung(id) on delete cascade,
  protokoll_id    uuid not null references public.abnahme_protokolle(id) on delete cascade,
  gerda_task_id   text not null,            -- bewusst ohne FK: in Gerda gelöscht = Verknüpfung bleibt, Abgleich überspringt
  gerda_parent_id text,
  uebertragen_von uuid references public.employees(id) on delete set null,
  uebertragen_at  timestamptz not null default now()
);
create index if not exists abnahme_gerda_links_protokoll_idx on public.abnahme_gerda_links (protokoll_id);
create index if not exists abnahme_gerda_links_parent_idx on public.abnahme_gerda_links (gerda_parent_id);
alter table public.abnahme_gerda_links enable row level security;
drop policy if exists abnahme_gerda_links_access on public.abnahme_gerda_links;
create policy abnahme_gerda_links_access on public.abnahme_gerda_links for select to authenticated
  using ((select public.has_app_access('abnahme')));
-- Schreiben nur über abnahme_gerda_uebertragen() (Service-Rolle).
revoke all on public.abnahme_gerda_links from anon;
grant select on public.abnahme_gerda_links to authenticated;

-- ─── 3. Zeitplan der Wochen-Mail ────────────────────────────────────────────
create table if not exists public.gerda_mail_einstellungen (
  employee_id  uuid primary key references public.employees(id) on delete cascade,
  aktiv        boolean not null default true,
  wochentage   smallint[] not null default '{7}'
               check (cardinality(wochentage) between 1 and 7 and wochentage <@ array[1,2,3,4,5,6,7]::smallint[]),
  stunde       smallint not null default 11 check (stunde between 0 and 23),
  geaendert_von uuid references public.employees(id) on delete set null,
  updated_at   timestamptz not null default now()
);
alter table public.gerda_mail_einstellungen enable row level security;
drop policy if exists gerda_mail_einstellungen_lesen on public.gerda_mail_einstellungen;
create policy gerda_mail_einstellungen_lesen on public.gerda_mail_einstellungen for select to authenticated
  using (employee_id = (select auth.uid()) or (select public.app_role()) in ('ceo', 'admin'));
drop policy if exists gerda_mail_einstellungen_neu on public.gerda_mail_einstellungen;
create policy gerda_mail_einstellungen_neu on public.gerda_mail_einstellungen for insert to authenticated
  with check (employee_id = (select auth.uid()) or (select public.app_role()) in ('ceo', 'admin'));
drop policy if exists gerda_mail_einstellungen_aendern on public.gerda_mail_einstellungen;
create policy gerda_mail_einstellungen_aendern on public.gerda_mail_einstellungen for update to authenticated
  using (employee_id = (select auth.uid()) or (select public.app_role()) in ('ceo', 'admin'))
  with check (employee_id = (select auth.uid()) or (select public.app_role()) in ('ceo', 'admin'));
drop policy if exists gerda_mail_einstellungen_loeschen on public.gerda_mail_einstellungen;
create policy gerda_mail_einstellungen_loeschen on public.gerda_mail_einstellungen for delete to authenticated
  using ((select public.app_role()) in ('ceo', 'admin'));
revoke all on public.gerda_mail_einstellungen from anon;
grant select, insert, update, delete on public.gerda_mail_einstellungen to authenticated;

-- ─── 4. Historie der Wochen-Mails ───────────────────────────────────────────
create table if not exists public.gerda_mail_versand (
  id              uuid primary key default gen_random_uuid(),
  employee_id     uuid references public.employees(id) on delete set null,
  email           text,
  slot            timestamptz not null,                 -- geplanter Zeitpunkt (volle Stunde) bzw. Auslösezeit
  ausloeser       text not null check (ausloeser in ('plan', 'manuell', 'erneut')),
  ausgeloest_von  uuid references public.employees(id) on delete set null,
  erneut_von      uuid references public.gerda_mail_versand(id) on delete set null,
  betreff         text,
  text            text,
  html            text,
  anzahl_aufgaben integer not null default 0,
  -- 'laeuft' (zusätzlich zur Vorgabe): Zeile ist reserviert, Versand läuft – schützt bei parallelen Läufen.
  status          text not null check (status in ('laeuft', 'gesendet', 'fehler', 'keine_mail', 'leer', 'nicht_konfiguriert')),
  fehler          text,
  resend_id       text,
  umgeleitet_an   text,
  created_at      timestamptz not null default now(),
  aktualisiert_at timestamptz not null default now()
);
create unique index if not exists gerda_mail_versand_plan_uidx on public.gerda_mail_versand (employee_id, slot) where ausloeser = 'plan';
create index if not exists gerda_mail_versand_created_idx on public.gerda_mail_versand (created_at desc);
create index if not exists gerda_mail_versand_employee_idx on public.gerda_mail_versand (employee_id, created_at desc);
alter table public.gerda_mail_versand enable row level security;
drop policy if exists gerda_mail_versand_admin on public.gerda_mail_versand;
create policy gerda_mail_versand_admin on public.gerda_mail_versand for select to authenticated
  using ((select public.app_role()) in ('ceo', 'admin'));
-- Schreiben nur serverseitig (Service-Rolle: stündlicher Lauf, „Jetzt senden“, „Erneut senden“ nach Rechteprüfung).
revoke all on public.gerda_mail_versand from anon;
grant select on public.gerda_mail_versand to authenticated;

-- ─── 5. Läufe (Fehler-Hinweis) ──────────────────────────────────────────────
create table if not exists public.gerda_mail_laeufe (
  slot          timestamptz primary key,
  gestartet_at  timestamptz not null default now(),
  beendet_at    timestamptz,
  faellig       integer not null default 0,
  gesendet      integer not null default 0,
  fehler        integer not null default 0,
  kenntnis_von  uuid references public.employees(id) on delete set null,
  kenntnis_at   timestamptz
);
alter table public.gerda_mail_laeufe enable row level security;
drop policy if exists gerda_mail_laeufe_admin on public.gerda_mail_laeufe;
create policy gerda_mail_laeufe_admin on public.gerda_mail_laeufe for select to authenticated
  using ((select public.app_role()) in ('ceo', 'admin'));
revoke all on public.gerda_mail_laeufe from anon;
grant select on public.gerda_mail_laeufe to authenticated;

-- ─── 6. Hauptaufgabe nachziehen (Status, Frist) ─────────────────────────────
-- Erledigt, wenn alle noch vorhandenen übertragenen Teilaufgaben erledigt sind; sonst offen.
create or replace function public.abnahme_gerda_hauptstatus(p_parent text)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_alle    int;
  v_offen   int;
begin
  if p_parent is null then return; end if;
  select count(*), count(*) filter (where not t.erledigt)
    into v_alle, v_offen
    from public.abnahme_gerda_links l
    join public.gerda_tasks t on t.id = l.gerda_task_id
   where l.gerda_parent_id = p_parent;
  if v_alle = 0 then return; end if;
  update public.gerda_tasks
     set erledigt = (v_offen = 0)
   where id = p_parent and erledigt is distinct from (v_offen = 0);
end $$;
revoke all on function public.abnahme_gerda_hauptstatus(text) from public, anon, authenticated;

-- ─── 7. Abgleich behoben → Gerda (Trigger) ──────────────────────────────────
create or replace function public.abnahme_gerda_abgleich()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  l record;
begin
  if (old.behoben_at is null) = (new.behoben_at is null) then
    return new;
  end if;
  begin
    for l in select gerda_task_id, gerda_parent_id from public.abnahme_gerda_links where behebung_id = new.id loop
      -- In Gerda gelöscht: trifft 0 Zeilen, still übersprungen.
      update public.gerda_tasks set erledigt = (new.behoben_at is not null)
       where id = l.gerda_task_id and erledigt is distinct from (new.behoben_at is not null);
      perform public.abnahme_gerda_hauptstatus(l.gerda_parent_id);
    end loop;
  exception when others then
    -- „behoben“ in der Abnahme darf nie an Gerda scheitern.
    raise warning 'abnahme_gerda_abgleich: %', sqlerrm;
  end;
  return new;
end $$;
revoke all on function public.abnahme_gerda_abgleich() from public, anon, authenticated;

drop trigger if exists abnahme_behebung_gerda_abgleich on public.abnahme_behebung;
create trigger abnahme_behebung_gerda_abgleich
  after update of behoben_at on public.abnahme_behebung
  for each row execute function public.abnahme_gerda_abgleich();

-- ─── 8. Übertragung (eine Transaktion, Sperre je Protokoll) ─────────────────
-- p_haupt: { id, person, kommissions_nummer, kunde, bezeichnung, aufgabe, eingetragen_am, created_at }
-- p_teile: [{ behebung_id, id, person, kommissions_nummer, kunde, bezeichnung, aufgabe, deadline, sort_order,
--             eingetragen_am, created_at }]
-- Legt nur Teilaufgaben für noch nicht verknüpfte Punkte an. Gibt { neu, parent_id, haupt_neu } zurück.
create or replace function public.abnahme_gerda_uebertragen(p_protokoll uuid, p_von uuid, p_haupt jsonb, p_teile jsonb)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_parent   text;
  v_haupt_neu boolean := false;
  v_neu      int := 0;
  t          jsonb;
  v_frist    text;
begin
  perform pg_advisory_xact_lock(hashtextextended('abnahme_gerda:' || p_protokoll::text, 0));

  -- Bestehende Hauptaufgabe dieses Protokolls (sofern in Gerda noch vorhanden).
  select l.gerda_parent_id into v_parent
    from public.abnahme_gerda_links l
    join public.gerda_tasks g on g.id = l.gerda_parent_id
   where l.protokoll_id = p_protokoll
   order by l.uebertragen_at desc
   limit 1;

  -- Nur Punkte dieses Protokolls, die noch nicht verknüpft sind.
  if not exists (
    select 1 from jsonb_array_elements(coalesce(p_teile, '[]'::jsonb)) e
     where exists (select 1 from public.abnahme_behebung b where b.id = (e->>'behebung_id')::uuid and b.protokoll_id = p_protokoll)
       and not exists (select 1 from public.abnahme_gerda_links k where k.behebung_id = (e->>'behebung_id')::uuid)
  ) then
    return jsonb_build_object('neu', 0, 'parent_id', v_parent, 'haupt_neu', false);
  end if;

  if v_parent is null then
    v_parent := p_haupt->>'id';
    v_haupt_neu := true;
    insert into public.gerda_tasks (id, person, kommissions_nummer, kunde, priorisierung, bezeichnung, aufgabe,
                                    created_at, eingetragen_am, deadline, erledigt, sort_order, parent_id)
    values (v_parent, p_haupt->>'person', coalesce(p_haupt->>'kommissions_nummer', ''), coalesce(p_haupt->>'kunde', ''), 2,
            coalesce(p_haupt->>'bezeichnung', ''), coalesce(p_haupt->>'aufgabe', ''),
            p_haupt->>'created_at', p_haupt->>'eingetragen_am', '', false, null, null);
  end if;

  for t in select * from jsonb_array_elements(p_teile) loop
    if not exists (select 1 from public.abnahme_behebung b where b.id = (t->>'behebung_id')::uuid and b.protokoll_id = p_protokoll)
       or exists (select 1 from public.abnahme_gerda_links k where k.behebung_id = (t->>'behebung_id')::uuid) then
      continue;
    end if;
    insert into public.gerda_tasks (id, person, kommissions_nummer, kunde, priorisierung, bezeichnung, aufgabe,
                                    created_at, eingetragen_am, deadline, erledigt, sort_order, parent_id)
    values (t->>'id', t->>'person', coalesce(t->>'kommissions_nummer', ''), coalesce(t->>'kunde', ''), 2,
            coalesce(t->>'bezeichnung', ''), coalesce(t->>'aufgabe', ''),
            t->>'created_at', t->>'eingetragen_am', coalesce(t->>'deadline', ''), false,
            nullif(t->>'sort_order', '')::double precision, v_parent);
    insert into public.abnahme_gerda_links (behebung_id, protokoll_id, gerda_task_id, gerda_parent_id, uebertragen_von)
    values ((t->>'behebung_id')::uuid, p_protokoll, t->>'id', v_parent, p_von);
    v_neu := v_neu + 1;
  end loop;

  -- Frist der Hauptaufgabe = früheste Frist der übertragenen Teilaufgaben.
  select min(g.deadline) into v_frist
    from public.abnahme_gerda_links l join public.gerda_tasks g on g.id = l.gerda_task_id
   where l.gerda_parent_id = v_parent and coalesce(g.deadline, '') <> '';
  update public.gerda_tasks set deadline = coalesce(v_frist, '') where id = v_parent and coalesce(deadline, '') is distinct from coalesce(v_frist, '');
  perform public.abnahme_gerda_hauptstatus(v_parent);

  -- Kunde wie beim manuellen Anlegen in Gerda in die Kundenliste.
  if coalesce(trim(p_haupt->>'kunde'), '') <> '' then
    insert into public.gerda_customers (name) values (trim(p_haupt->>'kunde')) on conflict do nothing;
  end if;

  return jsonb_build_object('neu', v_neu, 'parent_id', v_parent, 'haupt_neu', v_haupt_neu);
end $$;
revoke all on function public.abnahme_gerda_uebertragen(uuid, uuid, jsonb, jsonb) from public, anon, authenticated;
grant execute on function public.abnahme_gerda_uebertragen(uuid, uuid, jsonb, jsonb) to service_role;

notify pgrst, 'reload schema';
