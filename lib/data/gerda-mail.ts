/**
 * Datenbank und Versand für die Gerda-Wochen-Mail (1.27.0). Schreibt mit der Service-Rolle (stündlicher Lauf ohne
 * Anmeldung; Historie ist per RLS nur für CEO/Admin lesbar und für niemanden direkt beschreibbar). Rechte prüft der
 * Aufrufer (Route mit CRON_SECRET bzw. Server Action mit hasAdminRights).
 */
import { createAdminClient } from "@/lib/supabase/admin";
import { appBasisUrl } from "@/lib/app-url";
import { resolveAppAccess } from "@/lib/apps";
import { hasAdminRights, resolveAppRole } from "@/lib/auth/app-role";
import { absenderUpdates, sendeMail } from "@/lib/mail/send";
import type { GerdaAufgabe } from "@/lib/gerda/wochenmail";
import { normalisiere } from "@/lib/gerda/zeitplan";
import { istFehlerStatus, type VersandDeps, type WochenEmpfaenger } from "@/lib/gerda/versand";

type Admin = ReturnType<typeof createAdminClient>;

export function gerdaMailDeps(admin: Admin = createAdminClient()): VersandDeps {
  return {
    ladeAufgaben: async (person) => {
      const r = await admin
        .from("gerda_tasks")
        .select("id, person, kommissions_nummer, kunde, priorisierung, bezeichnung, deadline, erledigt, sort_order, parent_id, created_at")
        .eq("person", person);
      if (r.error) throw new Error(`Gerda: ${r.error.message}`);
      const eigene = (r.data ?? []) as GerdaAufgabe[];
      // Hauptaufgaben offener Teilaufgaben nachladen, falls sie einer anderen Person gehören (Gruppierung/Titel).
      const ids = new Set(eigene.map((a) => a.id));
      const fehlend = [...new Set(eigene.map((a) => (a.parent_id ?? "").trim()).filter((p) => p && !ids.has(p)))];
      if (fehlend.length === 0) return eigene;
      const p = await admin.from("gerda_tasks").select("id, person, kommissions_nummer, kunde, priorisierung, bezeichnung, deadline, erledigt, sort_order, parent_id, created_at").in("id", fehlend);
      if (p.error) throw new Error(`Gerda: ${p.error.message}`);
      // Fremde Hauptaufgaben nur als Überschrift: als erledigt markiert, damit sie nicht mitgezählt werden.
      return [...eigene, ...((p.data ?? []) as GerdaAufgabe[]).map((a) => ({ ...a, erledigt: true }))];
    },
    reserviere: async (z) => {
      const r = await admin.from("gerda_mail_versand").insert(z).select("id").single();
      if (r.error) {
        if (r.error.code === "23505") return null;
        throw new Error(`Historie: ${r.error.message}`);
      }
      return { id: r.data.id as string };
    },
    aktualisiere: async (id, patch) => {
      const r = await admin.from("gerda_mail_versand").update({ ...patch, aktualisiert_at: new Date().toISOString() }).eq("id", id);
      if (r.error) throw new Error(`Historie: ${r.error.message}`);
    },
    sende: (m) => sendeMail({ to: m.to, subject: m.subject, text: m.text, html: m.html, from: m.from, idempotencyKey: m.idempotencyKey }),
    absender: absenderUpdates(),
    resendKonfiguriert: Boolean(process.env.RESEND_API_KEY),
    basisUrl: appBasisUrl(),
  };
}

/** Alle Mitarbeiter mit Einstellung, Gerda-Person und Gerda-Zugriff (wirft bei Fehlern – nie still „0 Empfänger“). */
export async function ladeWochenEmpfaenger(admin: Admin = createAdminClient()): Promise<WochenEmpfaenger[]> {
  const [e, s] = await Promise.all([
    admin.from("employees").select("id, name, email, is_active, role, is_admin, app_access, gerda_person").order("name"),
    admin.from("gerda_mail_einstellungen").select("employee_id, aktiv, wochentage, stunde"),
  ]);
  if (e.error) throw new Error(`Mitarbeiter: ${e.error.message}`);
  if (s.error) throw new Error(`Einstellungen: ${s.error.message}`);
  const einst = new Map((s.data ?? []).map((x) => [x.employee_id as string, x]));
  return (e.data ?? []).map((x) => {
    const rolle = resolveAppRole(x.role as string | null, x.is_admin as boolean | null);
    return {
      employeeId: x.id as string,
      name: (x.name as string) ?? "",
      email: (x.email as string | null) ?? null,
      aktiv: x.is_active !== false,
      gerdaPerson: (x.gerda_person as string | null) ?? null,
      gerdaZugriff: resolveAppAccess(x.app_access as string[] | null, hasAdminRights(rolle)).includes("gerda"),
      einstellung: normalisiere(einst.get(x.id as string) ?? null),
    };
  });
}

/** Lauf protokollieren (Zähler aus den Historienzeilen des Slots), für den Hinweis auf der Startseite. */
export async function schreibeLauf(slot: Date, faellig: number, admin: Admin = createAdminClient()): Promise<{ gesendet: number; fehler: number }> {
  const z = await admin.from("gerda_mail_versand").select("status").eq("slot", slot.toISOString()).eq("ausloeser", "plan");
  if (z.error) throw new Error(`Historie: ${z.error.message}`);
  const st = (z.data ?? []).map((x) => x.status as string);
  const gesendet = st.filter((x) => x === "gesendet").length;
  const fehler = st.filter(istFehlerStatus).length;
  const r = await admin.from("gerda_mail_laeufe").upsert(
    { slot: slot.toISOString(), beendet_at: new Date().toISOString(), faellig: Math.max(faellig, st.length), gesendet, fehler },
    { onConflict: "slot" }
  );
  if (r.error) throw new Error(`Lauf: ${r.error.message}`);
  return { gesendet, fehler };
}

export type LaufHinweis = { slot: string; fehler: number } | null;

/**
 * Hinweis für CEO/Admin: der letzte Lauf mit Empfängern hatte Fehler und ist noch nicht zur Kenntnis genommen.
 * Ein späterer fehlerfreier Lauf mit Empfängern blendet ihn aus. Fehlt die Tabelle, kein Hinweis.
 */
export async function ladeLaufHinweis(admin: Admin = createAdminClient()): Promise<LaufHinweis> {
  const r = await admin.from("gerda_mail_laeufe").select("slot, fehler, kenntnis_at").gt("faellig", 0).order("slot", { ascending: false }).limit(1);
  if (r.error || !r.data?.length) return null;
  const l = r.data[0];
  return Number(l.fehler) > 0 && !l.kenntnis_at ? { slot: l.slot as string, fehler: Number(l.fehler) } : null;
}
