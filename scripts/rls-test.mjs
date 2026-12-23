#!/usr/bin/env node
/**
 * Prüft die Zugriffsregeln (RLS) von Kommissionen, Bestellliste und Wochenplanung.
 *
 *   node scripts/rls-test.mjs
 *
 * Läuft ausschließlich gegen ein Wegwerf-Postgres in Docker (kein Netz, keine Zugangsdaten, erfundene Personen)
 * und fasst die echte Datenbank nie an. Der Container wird am Ende entfernt.
 */
import { spawnSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";

const root = fileURLToPath(new URL("..", import.meta.url));
const lies = (p) => readFileSync(`${root}/${p}`, "utf8");
const name = `schlutte-rls-test-${process.pid}`;

function docker(args, input) {
  const r = spawnSync("docker", args, { input, encoding: "utf8", maxBuffer: 32 * 1024 * 1024 });
  if (r.error) throw r.error;
  return r;
}
function psql(sql, { erlaubeFehler = false } = {}) {
  const r = docker(["exec", "-i", name, "psql", "-U", "postgres", "-h", "127.0.0.1", "-v", "ON_ERROR_STOP=1", "-qAtX"], sql);
  if (r.status !== 0 && !erlaubeFehler) throw new Error(r.stderr);
  return r;
}

/** Eine Funktion wörtlich aus einer Migration übernehmen (damit der echte Stand geprüft wird). */
function funktion(datei, fn) {
  const m = lies(datei).match(new RegExp(`create or replace function public\\.${fn}\\([\\s\\S]*?\\n\\$\\$;`));
  if (!m) throw new Error(`${fn} nicht in ${datei} gefunden`);
  return m[0];
}

const id = (n) => `00000000-0000-0000-0000-${String(n).padStart(12, "0")}`;
const LEUTE = {
  admin:       { n: 1, rolle: "admin", apps: [] },
  ceo_gf:      { n: 2, rolle: "ceo", apps: [], plan: "gf" },
  leitung:     { n: 3, apps: ["wochenplanung"], plan: "leitung" },
  vertretung:  { n: 4, apps: ["wochenplanung"], plan: "vertretung" },
  admin_av:    { n: 5, rolle: "admin", apps: [], plan: "av" },
  team:        { n: 6, apps: ["wochenplanung"], plan: "team" },
  werkstatt:   { n: 7, apps: ["werkstatt"] },
  personal:    { n: 8, apps: ["personal"] },
  abnahme:     { n: 9, apps: ["abnahme"] },
  bestell:     { n: 10, apps: ["bestellliste"] },
  ohne:        { n: 11, apps: [] },
  inaktiv:     { n: 12, apps: ["wochenplanung"], plan: "leitung", aktiv: false },
  leitung_ohne_app: { n: 13, apps: ["werkstatt"], plan: "leitung" },
  test:        { n: 14, apps: [], kuerzel: "XXX" },
  // Login-ID weicht von der Mitarbeiter-ID ab (Zuordnung über E-Mail, wie bei den meisten echten Konten)
  mail_werkstatt: { n: 15, apps: ["werkstatt"], login: 115 },
};

const AUFBAU = `
create role anon nologin; create role authenticated nologin;
create schema auth; grant usage on schema auth, public to anon, authenticated;
create function auth.jwt() returns jsonb language sql stable as $$ select coalesce(nullif(current_setting('request.jwt.claims', true), ''), '{}')::jsonb $$;
create function auth.uid() returns uuid language sql stable as $$ select (auth.jwt() ->> 'sub')::uuid $$;
create table public.employees (id uuid primary key, initials text, name text, email text, role text default 'mitarbeiter', is_admin boolean default false, is_active boolean default true, app_access text[] not null default '{}');
create table public.commissions (id uuid primary key default gen_random_uuid(), commission_number text unique, customer_name text, project_name text, notes text);
create table public.documents (id uuid primary key default gen_random_uuid(), commission_id uuid references public.commissions(id) on delete cascade, document_type text check (document_type in ('laufzettel','palette','oberflaeche')), title text);
create table public.document_prints (id uuid primary key default gen_random_uuid(), document_id uuid references public.documents(id) on delete cascade, print_label text);
create table public.order_batches (id uuid primary key default gen_random_uuid(), status text default 'bestellt');
create table public.orders (id uuid primary key default gen_random_uuid(), batch_id uuid references public.order_batches(id) on delete cascade, article text);
alter table public.commissions enable row level security; alter table public.documents enable row level security;
alter table public.document_prints enable row level security; alter table public.orders enable row level security; alter table public.order_batches enable row level security;
create policy "Allow authenticated users to manage commissions" on public.commissions for all to authenticated using (true) with check (true);
create policy "Allow authenticated users to manage documents" on public.documents for all to authenticated using (true) with check (true);
create policy "Allow authenticated users to manage document prints" on public.document_prints for all to authenticated using (true) with check (true);
create policy "auth all orders" on public.orders for all to authenticated using (true) with check (true);
create policy "auth all order_batches" on public.order_batches for all to authenticated using (true) with check (true);
-- Supabase-Standard: neue Tabellen und Funktionen stehen anon/authenticated offen
grant all on all tables in schema public to anon, authenticated;
alter default privileges in schema public grant all on tables to anon, authenticated;
alter default privileges in schema public grant execute on functions to anon, authenticated;
${funktion("supabase/migrations/20260925_auslagen.sql", "app_role")}
${funktion("supabase/migrations/20261117_gerda_tables.sql", "has_app_access")}
insert into public.employees (id, initials, name, email, role, is_admin, is_active, app_access) values
${Object.entries(LEUTE).map(([k, p]) => `('${id(p.n)}','${p.kuerzel ?? `P${p.n}`}','${k}','${k}@example.test','${p.rolle ?? "mitarbeiter"}',${p.rolle === "admin"},${p.aktiv !== false},'{${p.apps.join(",")}}')`).join(",\n")};
insert into public.commissions (id, commission_number, customer_name) values ('${id(201)}','990001','Kunde A'),('${id(202)}','990002','Kunde B');
insert into public.documents (id, commission_id, document_type, title) values ('${id(301)}','${id(201)}','laufzettel','L'),('${id(302)}','${id(201)}','palette','P'),('${id(303)}','${id(201)}','oberflaeche','O');
insert into public.document_prints (document_id, print_label) values ('${id(301)}','a'),('${id(302)}','b'),('${id(303)}','c');
insert into public.order_batches (id) values ('${id(401)}');
insert into public.orders (id, batch_id, article) values ('${id(501)}',null,'offen'),('${id(502)}','${id(401)}','Archiv');
`;

const PLANDATEN = `
insert into public.plan_rollen (employee_id, rolle) values ${Object.values(LEUTE).filter((p) => p.plan).map((p) => `('${id(p.n)}','${p.plan}')`).join(",")};
insert into public.plan_personen (employee_id, eingeplant) values ('${id(3)}',true),('${id(6)}',true);
insert into public.plan_arbeitszeiten (employee_id, gueltig_ab, wochentag, von, bis, pause_ab, pause_min) values
 (null,'2027-01-01',1,'07:30','17:00','12:00',60),(null,'2027-01-01',5,'07:30','14:00','12:00',30),
 ('${id(3)}','2027-01-01',1,'07:30','12:00',null,0),('${id(6)}','2027-01-01',1,'07:30','12:00',null,0);
insert into public.plan_kostenstellen (id, nummer) values ('${id(601)}','12');
insert into public.plan_qualifikationen (id, name) values ('${id(701)}','Q1');
insert into public.plan_qualifikation_stufen (employee_id, qualifikation_id, stufe) values ('${id(6)}','${id(701)}',3);
insert into public.plan_arbeitsgaenge (id, name, kostenstelle_id) values ('${id(801)}','A1','${id(601)}');
insert into public.plan_ressourcen (id, name, art, werk) values ('${id(901)}','M1','maschine',1);
`;

// ─── Prüfungen: [wer, SQL, erwartet] · Zahl = betroffene/sichtbare Zeilen · "nein" = Fehler durch Rechte oder Regel ───
const P = [];
const pruefe = (sql, erwartet) => { for (const [wer, soll] of Object.entries(erwartet)) for (const w of wer.split(" ")) P.push({ wer: w, sql, soll }); };

const ALTE = "werkstatt mail_werkstatt personal abnahme bestell ohne anon admin";
const D = (t) => `select * from public.${t}`;

// Kommissionen
pruefe(D("commissions"), { "werkstatt mail_werkstatt personal abnahme admin": 2, "bestell ohne team leitung": 0, anon: "nein" });
pruefe("insert into public.commissions (commission_number, customer_name) values ('990009','N') returning id", { "werkstatt abnahme admin": 1, "personal bestell ohne anon leitung": "nein" });
pruefe(`update public.commissions set customer_name = 'X' where id = '${id(201)}' returning id`, { "werkstatt admin": 1, "personal abnahme bestell ohne": 0, anon: "nein" });
pruefe(`delete from public.commissions where id = '${id(201)}' returning id`, { "werkstatt admin": 1, "personal abnahme bestell ohne": 0, anon: "nein" });
// Dokumente
pruefe(D("documents"), { "werkstatt admin": 3, personal: 1, "abnahme bestell ohne": 0, anon: "nein" });
for (const art of ["laufzettel", "palette"]) {
  pruefe(`insert into public.documents (commission_id, document_type) values ('${id(201)}','${art}') returning id`, { "werkstatt admin": 1, "personal abnahme bestell ohne anon": "nein" });
  pruefe(`update public.documents set title = 'X' where document_type = '${art}' returning id`, { "werkstatt admin": 1, "personal abnahme bestell ohne": 0 });
}
pruefe(`insert into public.documents (commission_id, document_type) values ('${id(201)}','oberflaeche') returning id`, { "personal admin": 1, "werkstatt abnahme bestell ohne anon": "nein" });
pruefe("update public.documents set title = 'X' where document_type = 'oberflaeche' returning id", { "personal admin": 1, "werkstatt abnahme ohne": 0 });
pruefe("update public.documents set document_type = 'palette' where document_type = 'oberflaeche'", { personal: "nein" });
pruefe("delete from public.documents returning id", { "werkstatt admin": 3, personal: 1, "abnahme bestell ohne": 0, anon: "nein" });
// Verbundabfragen der App (Druck: Dokument mit Kommission)
pruefe("select d.id, c.commission_number from public.documents d join public.commissions c on c.id = d.commission_id", { werkstatt: 3, personal: 1, "ohne abnahme": 0 });
// Drucke
pruefe(D("document_prints"), { "werkstatt admin": 3, personal: 1, "abnahme bestell ohne": 0, anon: "nein" });
pruefe(`insert into public.document_prints (document_id, print_label) values ('${id(303)}','n')`, { "werkstatt personal admin": 1, "abnahme bestell ohne anon": "nein" });
pruefe(`insert into public.document_prints (document_id, print_label) values ('${id(301)}','n')`, { werkstatt: 1, personal: "nein" });
pruefe("delete from public.document_prints", { "werkstatt admin": "nein" });
// Bestellliste
for (const t of ["orders", "order_batches"]) {
  const n = t === "orders" ? 2 : 1;
  pruefe(D(t), { "bestell admin": n, "werkstatt personal abnahme ohne": 0, anon: "nein" });
  pruefe(`insert into public.${t} default values returning id`, { "bestell admin": 1, "werkstatt personal abnahme ohne anon": "nein" });
}
pruefe(`update public.orders set batch_id = '${id(401)}' where batch_id is null returning id`, { "bestell admin": 1, "werkstatt ohne": 0 });
pruefe(`update public.order_batches set status = 'storniert' returning id`, { "bestell admin": 1, "werkstatt ohne": 0 });
pruefe(`delete from public.orders where id = '${id(501)}' returning id`, { "bestell admin": 1, "werkstatt ohne": 0 });
for (const t of ["commissions", "documents", "document_prints", "orders", "order_batches"]) pruefe(`truncate public.${t} cascade`, { [ALTE]: "nein" });

// Wochenplanung
const PLAN = "leitung vertretung admin_av ceo_gf";
const DRAUSSEN = "werkstatt ohne inaktiv leitung_ohne_app";
const schreibweg = {
  plan_personen: ["insert into public.plan_personen (employee_id) values ('" + id(4) + "')", "update public.plan_personen set eingeplant = false", 2],
  plan_kostenstellen: ["insert into public.plan_kostenstellen (nummer) values ('99')", "update public.plan_kostenstellen set aktiv = false", 1],
  plan_arbeitsgaenge: ["insert into public.plan_arbeitsgaenge (name) values ('N')", "update public.plan_arbeitsgaenge set aktiv = false", 1],
  plan_ressourcen: ["insert into public.plan_ressourcen (name, art) values ('N','fahrzeug')", "update public.plan_ressourcen set aktiv = false", 1],
  plan_qualifikationen: ["insert into public.plan_qualifikationen (name) values ('N')", "update public.plan_qualifikationen set aktiv = false", 1],
  plan_qualifikation_stufen: [`insert into public.plan_qualifikation_stufen values ('${id(3)}','${id(701)}',4)`, "update public.plan_qualifikation_stufen set stufe = 0", 1],
};
for (const [t, [ein, aend, n]] of Object.entries(schreibweg)) {
  const geheim = t.startsWith("plan_qualifikation");
  pruefe(D(t), geheim ? { [PLAN]: n, [`team admin ${DRAUSSEN}`]: 0, anon: "nein" } : { [`${PLAN} team admin`]: n, [DRAUSSEN]: 0, anon: "nein" });
  pruefe(ein, { leitung: 1, [`vertretung admin_av ceo_gf team admin ${DRAUSSEN} anon`]: "nein" });
  pruefe(aend, { leitung: n, [`vertretung admin_av ceo_gf team admin ${DRAUSSEN}`]: 0, anon: "nein" });
  pruefe(`delete from public.${t}`, { "leitung admin ceo_gf team": "nein" });
}
const rollen = Object.values(LEUTE).filter((p) => p.plan).length;
pruefe(D("plan_rollen"), { [`${PLAN} team admin`]: rollen, [DRAUSSEN]: 0, anon: "nein" });
pruefe(`insert into public.plan_rollen (employee_id, rolle) values ('${id(7)}','team')`, { "admin admin_av ceo_gf": 1, [`leitung vertretung team ${DRAUSSEN} anon`]: "nein" });
pruefe(`update public.plan_rollen set rolle = 'leitung' where employee_id = '${id(6)}'`, { "admin admin_av ceo_gf": 1, [`leitung vertretung team ${DRAUSSEN}`]: 0 });
pruefe(`delete from public.plan_rollen where employee_id = '${id(6)}'`, { "admin ceo_gf": 1, "leitung team": 0 });
// Arbeitszeiten: 2 Standard + 2 persönliche Zeilen
pruefe(D("plan_arbeitszeiten"), { [`${PLAN} admin`]: 4, team: 3, [DRAUSSEN]: 0, anon: "nein" });
pruefe("update public.plan_arbeitszeiten set bis = '13:00' where employee_id is not null", { "admin admin_av ceo_gf": 2, [`leitung vertretung team ${DRAUSSEN}`]: 0 });
pruefe("insert into public.plan_arbeitszeiten (gueltig_ab, wochentag, von, bis) values ('2028-01-01',1,'08:00','12:00')", { admin: 1, "leitung vertretung team": "nein" });
const satz = (p) => `select public.plan_arbeitszeit_speichern(${p}, '2027-01-01', '[{"wochentag":2,"von":"07:30","bis":"17:00","pause_ab":"12:00","pause_min":60}]')`;
pruefe(satz(`'${id(6)}'`), { "admin admin_av ceo_gf": 1, [`leitung vertretung team ${DRAUSSEN} anon`]: "nein" });
pruefe(satz("null"), { admin: 1, leitung: "nein" });
// Regeln in den Daten
pruefe(`insert into public.plan_personen (employee_id, eingeplant) values ('${id(14)}',true)`, { leitung: "nein" });
pruefe("insert into public.plan_arbeitszeiten (gueltig_ab, wochentag, von, bis) values ('2027-01-01',1,'08:00','12:00')", { admin: "nein" });
pruefe(`delete from public.employees where id = '${id(3)}'`, { postgres: "nein" });
pruefe("select 1 from public.plan_arbeitszeiten where employee_id is null and ((wochentag = 1 and netto_min = 510) or (wochentag = 5 and netto_min = 360))", { postgres: 2 });
// Kommission löschen nimmt Dokumente und Drucke mit
pruefe(`with x as (select public.pruefe_kaskade()) select * from x where pruefe_kaskade`, { postgres: 1 });

const KASKADE = `create function public.pruefe_kaskade() returns boolean language plpgsql as $$
begin
  set local role authenticated;
  perform set_config('request.jwt.claims', '{"sub":"${id(7)}","email":"werkstatt@example.test"}', true);
  delete from public.commissions where id = '${id(201)}';
  reset role;
  return not exists (select 1 from public.documents) and not exists (select 1 from public.document_prints);
end $$;`;

function pruefSql() {
  return P.map((p, i) => {
    const l = LEUTE[p.wer];
    const kopf = p.wer === "postgres" ? "" : p.wer === "anon" ? "set local role anon;" :
      `set local role authenticated; select set_config('request.jwt.claims', '${JSON.stringify({ sub: id(l.login ?? l.n), email: `${p.wer}@example.test` })}', true) \\g /dev/null`;
    return `begin; ${kopf}
do $pruef$ declare n int; begin
  begin execute $q$${p.sql}$q$; get diagnostics n = row_count; raise notice 'R|${i}|%', n;
  exception when others then raise notice 'R|${i}|nein|% %', sqlstate, sqlerrm; end;
end $pruef$; rollback;`;
  }).join("\n");
}

const A = lies("supabase/migrations/20261223_kommissionen_rls.sql");
const B = lies("supabase/migrations/20261223_wochenplanung_grundlage.sql");
const rueck = process.env.ROLLBACK_DIR ?? `${root}/../Backup/wochenplanung-1-2026-12-23/rollback`;
const rueckSql = (f) => readFileSync(`${rueck}/${f}`, "utf8");
const STAND = `select tablename||policyname||cmd||coalesce(qual,'')||coalesce(with_check,'') from pg_policies order by 1;
select table_name||grantee||privilege_type from information_schema.role_table_grants where table_schema='public' and grantee in ('anon','authenticated') order by 1;
select proname from pg_proc where pronamespace='public'::regnamespace order by 1;`;

let fehler = 0;
const ok = (bed, text) => { if (!bed) { fehler++; console.error(`FEHLER  ${text}`); } };

try {
  const r = docker(["run", "-d", "--rm", "--network", "none", "--name", name, "-e", "POSTGRES_HOST_AUTH_METHOD=trust", "--tmpfs", "/var/lib/postgresql/data", process.env.RLS_IMAGE ?? "postgres:17-alpine"]);
  if (r.status !== 0) throw new Error(`Docker: ${r.stderr}`);
  for (let i = 0; ; i++) {
    // -h 127.0.0.1: der Einrichtungsserver hört nur auf dem Socket, erst der fertige Server auf TCP.
    if (docker(["exec", name, "pg_isready", "-U", "postgres", "-h", "127.0.0.1", "-q"]).status === 0) break;
    if (i > 100) throw new Error("Postgres startet nicht");
    Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, 200);
  }

  psql(AUFBAU);
  const vorher = psql(STAND).stdout;
  psql(A); psql(A); psql(B); psql(B); // zweimal: mehrfach ausführbar
  // Rückgängig (leer) → exakt der alte Stand, danach erneut einspielen
  psql(rueckSql("20261223_wochenplanung_grundlage_rueckgaengig.sql"));
  psql(rueckSql("20261223_kommissionen_rls_rueckgaengig.sql"));
  ok(psql(STAND).stdout === vorher, "Rückgängig stellt nicht den alten Stand her");
  psql(A); psql(B); psql(PLANDATEN); psql(KASKADE);

  const aus = psql(pruefSql()).stderr;
  const erg = new Map([...aus.matchAll(/R\|(\d+)\|([^\n]*)/g)].map((m) => [Number(m[1]), m[2]]));
  P.forEach((p, i) => {
    const ist = erg.get(i) ?? "keine Antwort";
    ok(p.soll === "nein" ? ist.startsWith("nein|") : ist === String(p.soll), `${p.wer}: ${p.sql}\n        erwartet ${p.soll}, erhalten ${ist}`);
    // Ablehnung muss von Rechten, Regeln oder bewussten Sperren kommen, nicht von einem Tippfehler im Test.
    if (p.soll === "nein" && ist.startsWith("nein|")) ok(/^nein\|(42501|P0001|23503|23505) /.test(ist), `${p.wer}: ${p.sql}\n        falscher Fehlergrund: ${ist}`);
  });

  // Rückgängig mit Daten bricht ab, mit Bestätigung läuft es
  ok(psql(rueckSql("20261223_wochenplanung_grundlage_rueckgaengig.sql"), { erlaubeFehler: true }).status !== 0, "Rückgängig von B löscht Daten ohne Bestätigung");
  ok(psql("select count(*) from public.plan_rollen").stdout.trim() === String(rollen), "Daten nach abgebrochenem Rückgängig nicht vollständig");
  psql("set plan.rueckgaengig_bestaetigt = 'ja';\n" + rueckSql("20261223_wochenplanung_grundlage_rueckgaengig.sql"));
  ok(psql("select count(*) from pg_class where relname like 'plan\\_%'").stdout.trim() === "0", "Rückgängig von B lässt Reste stehen");
  // Eine unbekannte offene Regel muss Migration A stoppen
  psql(`create policy fremd on public.orders for select to authenticated using (true);`);
  ok(psql(A, { erlaubeFehler: true }).status !== 0, "Migration A übersieht eine fremde offene Regel");

  console.log(`${P.length} Zugriffsprüfungen, ${fehler} Fehler`);
} finally {
  docker(["rm", "-f", name]);
}
process.exit(fehler ? 1 : 0);
