import Link from "next/link";
import { isSyntheticLoginEmail } from "@/lib/auth/login-email";
import { redirect } from "next/navigation";
import { appAccessOf } from "@/lib/auth/app-access";
import { getCurrentUserContext, roleLabel } from "@/lib/auth/roles";
import { hatOnboarding } from "@/lib/onboarding";
import { APPS } from "@/lib/apps";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { naechsterVersand, normalisiere, slotText } from "@/lib/gerda/zeitplan";
import { WochenmailEinstellung } from "@/components/gerda/WochenmailEinstellung";
import "@/styles/gerda-mail.css";

export const metadata = { title: "Mein Konto — Schlutte" };

export default async function KontoPage() {
  const ctx = await getCurrentUserContext();
  if (!ctx) redirect("/login");
  const apps = appAccessOf(ctx);
  // 1.27.0: Wochenübersicht Gerda – nur mit Gerda-Zugriff; Einstellung nur mit zugeordneter Gerda-Person.
  const gerda = apps.includes("gerda") && ctx.employee?.id ? await ladeGerdaKonto(ctx.employee.id) : null;

  return (
    <div style={{ padding: "40px 24px 80px", maxWidth: 720, margin: "0 auto", width: "100%" }}>
      <div style={{ paddingBottom: 18, borderBottom: "1px solid var(--fg)", marginBottom: 32 }}>
        <span className="grb-eyebrow">Schlutte · Konto</span>
        <h1 className="grb-h-h1" style={{ marginTop: 6, fontSize: 36, letterSpacing: "-0.02em" }}>Mein Konto</h1>
      </div>
      <dl style={{ display: "grid", gridTemplateColumns: "minmax(110px, 30%) 1fr", margin: 0 }}>
        {[
          ["Name", ctx.employee?.name ?? "—"],
          ["Kürzel", ctx.employee?.initials ?? "—"],
          ["E-Mail", isSyntheticLoginEmail(ctx.email) ? "—" : (ctx.email ?? "—")],
          ["Rolle", roleLabel(ctx.role)],
          ["Apps", APPS.filter((a) => apps.includes(a.key)).map((a) => a.title).join(", ") || "Keine freigeschaltet"],
        ].map(([label, value]) => (
          <div key={label} style={{ display: "contents" }}>
            <dt className="grb-eyebrow" style={{ padding: "12px 0", borderBottom: "1px solid var(--hairline)" }}>{label}</dt>
            <dd style={{ margin: 0, padding: "12px 0", borderBottom: "1px solid var(--hairline)", fontSize: 15 }}>{value}</dd>
          </div>
        ))}
      </dl>
      <p style={{ marginTop: 28, display: "flex", flexWrap: "wrap", gap: "12px 28px" }}>
        <Link href="/passwort-neu" className="grb-btn-link">Passwort ändern</Link>
        {hatOnboarding(ctx.role, ctx.employee?.onboarding_aktiv) && (
          <Link href="/konto/onboarding" className="grb-btn-link">Onboarding &amp; Regeln</Link>
        )}
      </p>
      {gerda && (
        <section className="gwm-konto" aria-labelledby="gwm-titel">
          <span className="grb-eyebrow">Gerda</span>
          <h2 id="gwm-titel">Wochenübersicht Gerda</h2>
          {gerda.person ? (
            <>
              <p>Deine offenen Gerda-Aufgaben per Mail – überfällige oben. Ohne offene Aufgaben kommt keine Mail.</p>
              {!gerda.laeuft && <p>Der automatische Versand startet in Kürze; deine Einstellung gilt dann sofort.</p>}
              <WochenmailEinstellung employeeId={ctx.employee!.id!} start={gerda.einstellung} naechster={gerda.laeuft ? gerda.naechster : null} />
            </>
          ) : (
            <p>Noch keiner Gerda-Person zugeordnet – Admin fragen.</p>
          )}
        </section>
      )}
    </div>
  );
}

async function ladeGerdaKonto(employeeId: string) {
  try {
    const supabase = await createClient();
    const [e, s] = await Promise.all([
      supabase.from("employees").select("gerda_person").eq("id", employeeId).maybeSingle(),
      supabase.from("gerda_mail_einstellungen").select("aktiv, wochentage, stunde").eq("employee_id", employeeId).maybeSingle(),
    ]);
    if (e.error) return null; // vor der Migration: Abschnitt ausblenden
    const einstellung = normalisiere(s.error ? null : s.data);
    const n = naechsterVersand(einstellung, new Date());
    // Gab es schon einen stündlichen Lauf? (sonst ist der Auslöser noch nicht eingeschaltet)
    const lauf = await Promise.resolve()
      .then(() => createAdminClient().from("gerda_mail_laeufe").select("slot", { count: "exact", head: true }))
      .then((r) => (r.count ?? 0) > 0, () => false);
    return { person: (e.data?.gerda_person as string | null) ?? null, einstellung, naechster: n ? slotText(n) : null, laeuft: lauf };
  } catch {
    return null;
  }
}
