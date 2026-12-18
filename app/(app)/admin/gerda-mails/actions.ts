"use server";

import { revalidatePath } from "next/cache";
import { requireAdmin } from "@/lib/auth/admin-guard";
import { createAdminClient } from "@/lib/supabase/admin";
import { createClient } from "@/lib/supabase/server";
import { gerdaMailDeps, ladeWochenEmpfaenger } from "@/lib/data/gerda-mail";
import { sendeErneut, versendeAn, STATUS_TEXT, type VersandStatus } from "@/lib/gerda/versand";

type Ergebnis<T = undefined> = { ok: true; data: T } | { ok: false; error: string };
const fehler = (e: unknown) => ({ ok: false as const, error: e instanceof Error ? e.message : "Fehlgeschlagen." });

/** Inhalt einer Mail (HTML/Text) für die Vorschau – nur CEO/Admin. */
export async function ladeGerdaMailInhaltAction(id: string): Promise<Ergebnis<{ betreff: string; html: string; text: string }>> {
  try {
    await requireAdmin();
    const supabase = await createClient();
    const r = await supabase.from("gerda_mail_versand").select("betreff, html, text").eq("id", id).maybeSingle();
    if (r.error) return { ok: false, error: r.error.message };
    if (!r.data) return { ok: false, error: "Nicht gefunden." };
    return { ok: true, data: { betreff: (r.data.betreff as string) ?? "", html: (r.data.html as string) ?? "", text: (r.data.text as string) ?? "" } };
  } catch (e) {
    return fehler(e);
  }
}

/** „Jetzt senden“: aktueller Stand der Gerda an einen Mitarbeiter (unabhängig vom Zeitplan). */
export async function jetztSendenAction(employeeId: string): Promise<Ergebnis<{ status: VersandStatus; text: string }>> {
  try {
    const ich = await requireAdmin();
    const admin = createAdminClient();
    const e = (await ladeWochenEmpfaenger(admin)).find((x) => x.employeeId === employeeId);
    if (!e) return { ok: false, error: "Mitarbeiter nicht gefunden." };
    if (!e.gerdaPerson) return { ok: false, error: "Keiner Gerda-Person zugeordnet." };
    const jetzt = new Date();
    const r = await versendeAn(e, { ausloeser: "manuell", slot: jetzt, jetzt, vonId: ich.id ?? null, deps: gerdaMailDeps(admin) });
    revalidatePath("/admin/gerda-mails");
    if (!r) return { ok: false, error: "Versand konnte nicht angelegt werden." };
    return { ok: true, data: { status: r.status, text: STATUS_TEXT[r.status] } };
  } catch (e) {
    return fehler(e);
  }
}

/** „Erneut senden“: gleicher Inhalt wie die gewählte Zeile, an die aktuelle Adresse. */
export async function erneutSendenAction(versandId: string): Promise<Ergebnis<{ status: VersandStatus; text: string }>> {
  try {
    const ich = await requireAdmin();
    const admin = createAdminClient();
    const alt = await admin.from("gerda_mail_versand").select("id, employee_id, betreff, text, html, anzahl_aufgaben").eq("id", versandId).maybeSingle();
    if (alt.error || !alt.data) return { ok: false, error: alt.error?.message ?? "Nicht gefunden." };
    const ma = alt.data.employee_id ? await admin.from("employees").select("email").eq("id", alt.data.employee_id).maybeSingle() : null;
    const r = await sendeErneut(
      { id: alt.data.id as string, employee_id: alt.data.employee_id as string | null, betreff: alt.data.betreff as string | null, text: alt.data.text as string | null, html: alt.data.html as string | null, anzahl_aufgaben: Number(alt.data.anzahl_aufgaben ?? 0) },
      { email: (ma?.data?.email as string | null) ?? null },
      { jetzt: new Date(), vonId: ich.id ?? null, deps: gerdaMailDeps(admin) }
    );
    revalidatePath("/admin/gerda-mails");
    return { ok: true, data: { status: r.status, text: STATUS_TEXT[r.status] } };
  } catch (e) {
    return fehler(e);
  }
}

/** Gerda-Person eines Mitarbeiters setzen oder lösen (null). Eine Gerda-Person gehört höchstens einem Mitarbeiter. */
export async function setzeGerdaPersonAction(employeeId: string, person: string | null): Promise<Ergebnis> {
  try {
    await requireAdmin();
    const supabase = await createClient();
    const wert = person?.trim() || null;
    if (wert) {
      const p = await supabase.from("gerda_persons").select("name").eq("name", wert).maybeSingle();
      if (p.error) return { ok: false, error: p.error.message };
      if (!p.data) return { ok: false, error: `Gerda-Person „${wert}“ gibt es nicht (mehr).` };
    }
    const r = await supabase.from("employees").update({ gerda_person: wert }).eq("id", employeeId).select("id");
    if (r.error) {
      if (r.error.code === "23505") return { ok: false, error: `„${wert}“ ist schon einem anderen Mitarbeiter zugeordnet.` };
      return { ok: false, error: r.error.message };
    }
    if (!r.data?.length) return { ok: false, error: "Mitarbeiter nicht gefunden oder keine Berechtigung." };
    revalidatePath("/admin/gerda-mails");
    revalidatePath(`/admin/mitarbeiter/${employeeId}/bearbeiten`);
    revalidatePath("/konto");
    return { ok: true, data: undefined };
  } catch (e) {
    return fehler(e);
  }
}

/** Fehler-Hinweis auf der Startseite zur Kenntnis nehmen. */
export async function kenntnisGenommenAction(slot: string): Promise<Ergebnis> {
  try {
    const ich = await requireAdmin();
    const admin = createAdminClient();
    const r = await admin.from("gerda_mail_laeufe").update({ kenntnis_at: new Date().toISOString(), kenntnis_von: ich.id ?? null }).eq("slot", slot);
    if (r.error) return { ok: false, error: r.error.message };
    revalidatePath("/");
    return { ok: true, data: undefined };
  } catch (e) {
    return fehler(e);
  }
}
