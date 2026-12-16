"use client";

import { OnboardingViewer } from "@/components/onboarding/OnboardingViewer";
import type { Kapitel } from "@/lib/onboarding/typen";
import { bestaetigeRegelnAction, schliesseOnboardingAbAction } from "../actions";

export function WillkommenDurchlauf({
  kapitel,
  startIndex,
  bereitsBestaetigt,
  speicherSchluessel,
  vorname,
}: {
  kapitel: Kapitel[];
  startIndex: number;
  bereitsBestaetigt: boolean;
  speicherSchluessel: string;
  vorname: string;
}) {
  return (
    <OnboardingViewer
      kapitel={kapitel}
      modus="pflicht"
      startIndex={startIndex}
      bereitsBestaetigt={bereitsBestaetigt}
      speicherSchluessel={speicherSchluessel}
      begruessung={vorname || undefined}
      onBestaetigen={() => bestaetigeRegelnAction()}
      onAbschluss={() => schliesseOnboardingAbAction()}
    />
  );
}
