import { redirect } from "next/navigation";
import { appAccessOf } from "@/lib/auth/app-access";
import { firstNameOf } from "@/lib/auth/provision";
import { getCurrentUserContext } from "@/lib/auth/roles";
import { ladeBestaetigungen } from "@/lib/data/onboarding";
import { mussZumOnboarding, onboardingFuer, onboardingStatus, regelnBestaetigt } from "@/lib/onboarding";
import { WillkommenDurchlauf } from "./WillkommenDurchlauf";

export const dynamic = "force-dynamic";
export const metadata = { title: "Willkommen — Schlutte" };

/**
 * Pflicht-Onboarding bei der ersten Anmeldung. Liegt bewusst außerhalb der Gruppe (app):
 * ohne Shell und ohne die Sperre aus app/(app)/layout.tsx (sonst Redirect-Schleife).
 * Wer nicht (mehr) muss, landet auf der Startseite; wiederholen geht unter /konto/onboarding.
 */
export default async function WillkommenPage() {
  const ctx = await getCurrentUserContext();
  if (!ctx) redirect("/login?next=/willkommen");

  const { verfuegbar, liste } = await ladeBestaetigungen(ctx.employee?.id);
  const status = onboardingStatus({
    role: ctx.role,
    freigeschaltet: ctx.employee?.onboarding_aktiv === true,
    bestaetigungen: liste,
  });
  if (!mussZumOnboarding({ role: ctx.role, hatMitarbeiter: !!ctx.employee, verfuegbar, status })) redirect("/");

  const kapitel = onboardingFuer({
    bereiche: ctx.employee?.bereiche ?? [],
    apps: appAccessOf(ctx),
    themen: ctx.employee?.onboarding_themen,
  });
  const bestaetigt = regelnBestaetigt(liste);
  // Regeln schon bestätigt (z. B. Seite neu geladen): direkt bei Kapitel 3 weitermachen
  const startIndex = bestaetigt ? kapitel.slice(0, -1).reduce((n, k) => n + k.folien.length, 0) : 0;

  return (
    <WillkommenDurchlauf
      kapitel={kapitel}
      startIndex={startIndex}
      bereitsBestaetigt={bestaetigt}
      speicherSchluessel={`schlutte.onboarding.v1.${ctx.employee?.id ?? "ohne"}`}
      vorname={firstNameOf(ctx.employee?.name || ctx.email?.split("@")[0] || "")}
    />
  );
}
