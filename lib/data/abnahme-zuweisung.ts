import "server-only";
import { createClient } from "@/lib/supabase/server";
import type { UserContext } from "@/lib/auth/roles";
import { hasAdminRights } from "@/lib/auth/app-role";
import { isSyntheticLoginEmail } from "@/lib/auth/login-email";
import { resolveAppAccess } from "@/lib/apps";
import { getActiveEmployees, getEmployees } from "@/lib/data/employees";
import { absenderUpdates, istEmail, sendeMail } from "@/lib/mail/send";
import { appBasisUrl, protokollLink } from "@/lib/app-url";
import { zuweisungAnzeige, type MailStatus, type ZielMitarbeiter, type ZuweisungAnzeige, type ZuweisungDeps } from "@/lib/abnahme/zuweisung";
import type { Employee } from "@/lib/types";

/** Gültige, nicht-technische Adresse oder null. */
export function echteEmail(email: string | null | undefined): string | null {
  const e = (email ?? "").trim();
  return e && istEmail(e) && !isSyntheticLoginEmail(e) ? e : null;
}

/** Mitarbeiter → Ziel der Zuweisung. Zugriff auf „abnahme“ nach derselben Regel wie requireAppAccess (appAccessOf). */
export function zielVon(e: Employee): ZielMitarbeiter {
  const admin = hasAdminRights(e.app_role);
  return {
    id: e.id as string,
    name: e.name,
    email: echteEmail(e.email),
    abnahmeZugriff: resolveAppAccess(e.app_access, admin).includes("abnahme"),
  };
}

/** Aktive Mitarbeiter als Auswahl für „Zuweisen“. */
export async function zuweisungsZiele(): Promise<ZielMitarbeiter[]> {
  const alle = await getActiveEmployees().catch(() => [] as Employee[]);
  return alle.filter((e) => e.id && e.is_active !== false).map(zielVon);
}

const fehltTabelle = (m: string) => /abnahme_zuweisungen|does not exist|schema cache/i.test(m);

/** Abhängigkeiten des Zuweisungs-Kerns mit Supabase und Resend. */
export async function zuweisungDeps(ctx: UserContext): Promise<ZuweisungDeps> {
  const supabase = await createClient();
  const basisUrl = appBasisUrl();
  return {
    async ladeProtokoll(id) {
      const r = await supabase.from("abnahme_protokolle").select("id,status,rev,kunde,projekt,kommission_nr,mitarbeiter_id").eq("id", id).maybeSingle();
      if (r.error || !r.data) return null;
      const d = r.data as Record<string, unknown>;
      return {
        id: d.id as string, status: String(d.status ?? ""), rev: Number(d.rev ?? 0), kunde: String(d.kunde ?? ""),
        projekt: (d.projekt as string | null) ?? null, kommissionNr: (d.kommission_nr as string | null) ?? null,
        mitarbeiterId: (d.mitarbeiter_id as string | null) ?? null,
      };
    },
    async ladeMitarbeiter(id) {
      const e = (await getActiveEmployees()).find((x) => x.id === id && x.is_active !== false);
      return e ? zielVon(e) : null;
    },
    async speichereZuweisung(p, m) {
      // Nur auf dem gelesenen Stand schreiben (rev), sonst ginge eine parallele Änderung verloren.
      const up = await supabase
        .from("abnahme_protokolle")
        .update({ mitarbeiter_id: m.id, mitarbeiter_name: m.name, rev: p.rev + 1 })
        .eq("id", p.id)
        .eq("rev", p.rev)
        .select("id");
      if (up.error) return up.error.message;
      if (!up.data?.length) return "Das Protokoll wurde gerade geändert. Bitte Seite neu laden und erneut zuweisen.";
      return null;
    },
    async tabelleBereit() {
      const r = await supabase.from("abnahme_zuweisungen").select("id", { head: true, count: "exact" }).limit(1);
      if (r.error && fehltTabelle(r.error.message)) return false;
      return !r.error;
    },
    async letzteNotiz(protokollId) {
      const r = await supabase.from("abnahme_zuweisungen").select("notiz").eq("protokoll_id", protokollId).order("created_at", { ascending: false }).limit(1);
      return (r.data?.[0]?.notiz as string | null | undefined) ?? null;
    },
    async protokolliere(z) {
      const r = await supabase.from("abnahme_zuweisungen").insert(z);
      return r.error ? r.error.message : null;
    },
    sende: sendeMail,
    absender: absenderUpdates(),
    resendKonfiguriert: Boolean(process.env.RESEND_API_KEY),
    von: { id: ctx.employee?.id ?? null, name: ctx.employee?.name?.trim() || null, email: echteEmail(ctx.employee?.email ?? ctx.email) },
    link: (id) => protokollLink(id, basisUrl),
    basisUrl,
  };
}

/** Für die Detailseite: letzte Zuweisung und Mail-Status (null = keine Zeilen oder Tabelle fehlt). */
export async function ladeZuweisungAnzeige(protokollId: string): Promise<ZuweisungAnzeige | null> {
  const supabase = await createClient();
  const r = await supabase
    .from("abnahme_zuweisungen")
    .select("von_employee_id,mail_status,fehler,umgeleitet_an,erneut,created_at")
    .eq("protokoll_id", protokollId)
    .order("created_at", { ascending: false })
    .limit(20);
  if (r.error || !r.data?.length) return null;
  const zeilen = r.data as { von_employee_id: string | null; mail_status: MailStatus; fehler: string | null; umgeleitet_an: string | null; erneut: boolean; created_at: string }[];
  // Alle (auch ausgeschiedene) Mitarbeiter, damit „zugewiesen von“ den Namen behält.
  const alle = await getEmployees().catch(() => [] as Employee[]);
  const namen = new Map(alle.filter((e) => e.id).map((e) => [e.id as string, e.name]));
  return zuweisungAnzeige(zeilen, namen);
}
