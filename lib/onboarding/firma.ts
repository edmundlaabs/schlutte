/**
 * lib/onboarding/firma.ts
 * Kapitel 1, Teil 1: Intro „Grabner Spirit“ und Philosophie (Leitfaden Kapitel 1).
 * Texte freigegeben am 15.12.2026 (docs/ONBOARDING_FOLIEN.md).
 */

import type { PhilosophieFolie, SpiritFolie } from "./typen.ts";

export const SPIRIT_FOLIE: SpiritFolie = {
  art: "spirit",
  eyebrow: "Willkommen bei Grabner Design",
  titel: "Grabner Spirit",
  werte: ["Spezialisten für Interior", "Innovation", "Team und Miteinander", "Generationen"],
};

export const PHILOSOPHIE_FOLIEN: PhilosophieFolie[] = [
  {
    art: "philosophie",
    kurz: "Interior",
    motiv: "interior",
    eyebrow: "Philosophie · 1 von 4",
    titel: "Spezialisten für Interior",
    lead:
      "Unser Anspruch: der Maßstab in Süddeutschland zu sein – bei Innovationen der neuesten Ausführungstechniken, bei der Mitarbeiterentwicklung, indem wir die Entfaltungsvielfalt maßgeblich inhouse anbieten, und bei innovativen Entwicklungskonzepten, die wir entwickeln und standardisieren.",
  },
  {
    art: "philosophie",
    kurz: "Innovation",
    motiv: "innovation",
    eyebrow: "Philosophie · 2 von 4",
    titel: "Innovation und Unternehmen 4.0",
    lead:
      "Bei den modernsten Techniken wie KI und Robotik, besser bekannt als Unternehmen 4.0, wollen wir eine führende Rolle in Europa einnehmen.",
  },
  {
    art: "philosophie",
    kurz: "Team",
    motiv: "team",
    eyebrow: "Philosophie · 3 von 4",
    titel: "Team und Miteinander",
    lead:
      "Das höhere soziale Ziel: Team und Miteinander so zu entwickeln und zu halten, dass der Spaß untereinander und die Freude an beeindruckenden Projekten den Ehrgeiz wecken, bei etwas Großem dabei zu sein. Die Entwicklung maßgeblich mitzugestalten und sie mit vielen tollen Momenten weiter und weiter voranzubringen.",
  },
  {
    art: "philosophie",
    kurz: "Generationen",
    motiv: "generationen",
    eyebrow: "Philosophie · 4 von 4",
    titel: "Generationen und Zukunftssicherheit",
    lead:
      "Mit dem wachsenden Generationsdenken soll das Unternehmen Zukunftssicherheit garantieren – für die jetzigen Mitarbeiter und für die nachfolgende Generation. Auch hier wollen wir Maßstäbe für andere Unternehmen setzen: bei Generationssicherheit und Weiterentwicklung.",
  },
];
