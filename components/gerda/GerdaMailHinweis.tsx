"use client";

import { useState, useTransition } from "react";
import Link from "next/link";
import { kenntnisGenommenAction } from "@/app/(app)/admin/gerda-mails/actions";

/** Startseite (CEO/Admin): Im letzten Lauf der Gerda-Wochen-Mail gab es Fehler – bis zur Kenntnisnahme. */
export function GerdaMailHinweis({ slot, fehler }: { slot: string; fehler: number }) {
  const [weg, setWeg] = useState(false);
  const [pending, starte] = useTransition();
  if (weg) return null;
  return (
    <p className="gmh" role="alert">
      <span>Gerda-Wochen-Mail: im letzten Lauf {fehler === 1 ? "1 Fehler" : `${fehler} Fehler`}.</span>
      <Link href="/admin/gerda-mails?status=fehler">Historie ansehen</Link>
      <button type="button" disabled={pending} onClick={() => starte(async () => { const r = await kenntnisGenommenAction(slot); if (r.ok) setWeg(true); })}>
        Zur Kenntnis genommen
      </button>
    </p>
  );
}
