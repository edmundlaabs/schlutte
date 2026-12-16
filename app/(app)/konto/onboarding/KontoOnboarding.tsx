"use client";

import { useState } from "react";
import { OnboardingViewer, type ViewerKapitel } from "@/components/onboarding/OnboardingViewer";
import type { Abschnitt, Kapitel } from "@/lib/onboarding/typen";
import "@/styles/onboarding.css";

/** Kapitelliste im Konto: jeden Abschnitt einzeln oder alles am Stück ansehen (ohne Bestätigung). */
export function KontoOnboarding({ abschnitte, komplett, vorname }: { abschnitte: Abschnitt[]; komplett: Kapitel[]; vorname?: string }) {
  const [offen, setOffen] = useState<{ titel: string; kapitel: ViewerKapitel[]; willkommen?: boolean } | null>(null);

  return (
    <>
      <ul className="ob-konto-liste">
        <li>
          <button type="button" className="ob-konto-eintrag" onClick={() => setOffen({ titel: "Onboarding", kapitel: komplett, willkommen: true })}>
            <span>
              <span className="ob-konto-titel">Alles am Stück</span>
              <span className="ob-konto-beschreibung">Das komplette Onboarding von Anfang bis Ende</span>
            </span>
            <span className="ob-konto-pfeil" aria-hidden="true">→</span>
          </button>
        </li>
        {abschnitte.map((a) => (
          <li key={a.id}>
            <button
              type="button"
              className="ob-konto-eintrag"
              onClick={() => setOffen({ titel: a.titel, kapitel: [{ titel: a.titel, folien: a.folien }] })}
            >
              <span>
                <span className="ob-konto-titel">{a.titel}</span>
                <span className="ob-konto-beschreibung">
                  {a.beschreibung} · {a.folien.length} {a.folien.length === 1 ? "Folie" : "Folien"}
                </span>
              </span>
              <span className="ob-konto-pfeil" aria-hidden="true">→</span>
            </button>
          </li>
        ))}
      </ul>
      {offen && (
        <OnboardingViewer
          kapitel={offen.kapitel}
          modus="ansehen"
          titel={offen.titel}
          begruessung={offen.willkommen ? vorname || undefined : undefined}
          onSchliessen={() => setOffen(null)}
        />
      )}
    </>
  );
}
