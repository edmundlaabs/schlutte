import { redirect } from "next/navigation";
import { appAccessOf } from "@/lib/auth/app-access";
import { hasAdminRights } from "@/lib/auth/app-role";
import { firstNameOf } from "@/lib/auth/provision";
import { getCurrentUserContext } from "@/lib/auth/roles";
import { ladeBestaetigungen } from "@/lib/data/onboarding";
import { hatOnboarding, kontoAbschnitte, onboardingFuer, REGELN_NEUERUNGEN, REGELN_VERSION } from "@/lib/onboarding";
import { BEREICH_KEYS, BEREICH_TITEL } from "@/lib/onboarding/typen";
import { formatDate } from "@/lib/utils";
import { KontoOnboarding } from "./KontoOnboarding";

export const dynamic = "force-dynamic";
export const metadata = { title: "Onboarding & Regeln — Schlutte" };

const TEIL_LABEL = { regeln: "Regeln bestätigt", abschluss: "Onboarding abgeschlossen", neuerung: "Neuerungen gesehen" } as const;

/** Alles aus dem Onboarding jederzeit wieder ansehen; eigene Bestätigungen und Neuerungen. */
export default async function KontoOnboardingPage() {
  const ctx = await getCurrentUserContext();
  if (!ctx) redirect("/login");
  // Nur CEO/Admin und freigeschaltete Mitarbeiter (Häkchen in der Mitarbeiterverwaltung).
  if (!hatOnboarding(ctx.role, ctx.employee?.onboarding_aktiv)) redirect("/konto");
  const admin = hasAdminRights(ctx.role);
  const bereiche = ctx.employee?.bereiche ?? [];
  const apps = appAccessOf(ctx);
  const { verfuegbar, liste } = await ladeBestaetigungen(ctx.employee?.id);

  const themen = ctx.employee?.onboarding_themen;
  const abschnitte = kontoAbschnitte({ bereiche, apps, themen, alleBereiche: admin });
  // Admin/CEO: alles am Stück mit allen Bereichen; sonst die eigene Auswahl
  const komplett = onboardingFuer({ bereiche: admin ? [...BEREICH_KEYS] : bereiche, apps, themen: admin ? null : themen, pflicht: false });
  const bestaetigungen = [...liste]
    .reverse()
    .map((b) => ({ label: TEIL_LABEL[b.teil], version: b.version, datum: formatDate(b.bestaetigt_at) }));

  return (
    <div style={{ padding: "40px 24px 80px", maxWidth: 720, margin: "0 auto", width: "100%" }}>
      <div style={{ paddingBottom: 18, borderBottom: "1px solid var(--fg)", marginBottom: 28 }}>
        <span className="grb-eyebrow">Schlutte · Konto</span>
        <h1 className="grb-h-h1" style={{ marginTop: 6, fontSize: 36, letterSpacing: "-0.02em" }}>Onboarding &amp; Regeln</h1>
        <p style={{ margin: "10px 0 0", color: "var(--fg-muted)", fontSize: 15 }}>
          Alles aus dem Onboarding zum erneuten Ansehen. Stand der Regeln: {REGELN_VERSION}.
          {admin
            ? " Als CEO/Admin siehst du alle Bereiche."
            : bereiche.length > 0
              ? ` Deine Bereiche: ${bereiche.map((b) => BEREICH_TITEL[b]).join(", ")}.`
              : " Dir ist noch kein Bereich zugeordnet."}
        </p>
      </div>

      <KontoOnboarding abschnitte={abschnitte} komplett={komplett} vorname={firstNameOf(ctx.employee?.name || ctx.email?.split("@")[0] || "")} />

      <h2 className="grb-eyebrow" style={{ margin: "40px 0 10px" }}>Meine Bestätigungen</h2>
      {!verfuegbar ? (
        <p style={{ color: "var(--fg-subtle)", fontSize: 14.5 }}>Bestätigungen sind noch nicht verfügbar.</p>
      ) : bestaetigungen.length === 0 ? (
        <p style={{ color: "var(--fg-subtle)", fontSize: 14.5 }}>
          {admin ? "Als CEO/Admin bist du vom Pflicht-Onboarding ausgenommen." : "Noch keine Bestätigung."}
        </p>
      ) : (
        <table className="ob-tabelle">
          <thead>
            <tr>
              <th scope="col">Was</th>
              <th scope="col">Version</th>
              <th scope="col">Datum</th>
            </tr>
          </thead>
          <tbody>
            {bestaetigungen.map((b, i) => (
              <tr key={i}>
                <td>{b.label}</td>
                <td style={{ fontFamily: "var(--font-mono)" }}>{b.version}</td>
                <td>{b.datum}</td>
              </tr>
            ))}
          </tbody>
        </table>
      )}

      <h2 className="grb-eyebrow" style={{ margin: "40px 0 10px" }}>Neuerungen der Regeln</h2>
      {REGELN_NEUERUNGEN.length === 0 ? (
        <p style={{ color: "var(--fg-subtle)", fontSize: 14.5 }}>Bisher keine Neuerungen.</p>
      ) : (
        REGELN_NEUERUNGEN.map((n) => (
          <section key={n.version} style={{ marginBottom: 20 }}>
            <h3 style={{ margin: "0 0 6px", fontSize: 15, fontWeight: 500 }}>
              {n.datum} · Version {n.version}
            </h3>
            <ul className="ob-neu-liste">
              {n.punkte.map((p) => (
                <li key={p}>{p}</li>
              ))}
            </ul>
          </section>
        ))
      )}
    </div>
  );
}
