"use client";

import { useState } from "react";
import { KontaktSeite, type KontaktDaten } from "@/components/visitenkarten/KontaktSeite";

type Ansicht = "kontakt" | "wallpaper" | "wallet" | "nfc";

const TABS: { key: Ansicht; label: string }[] = [
  { key: "kontakt", label: "Kontaktseite" },
  { key: "wallpaper", label: "Wallpaper" },
  { key: "wallet", label: "Wallet" },
  { key: "nfc", label: "NFC-Karte" },
];

const PLATZHALTER: Record<Exclude<Ansicht, "kontakt">, string> = {
  wallpaper: "Das QR-Wallpaper fürs Handy folgt in Phase 2.",
  wallet: "Wallet-Pässe folgen in Phase 3, sobald die Konten bei Apple und Google eingerichtet sind.",
  nfc: "Die NFC-Karte folgt, sobald der Entwurf D entschieden ist.",
};

/** Live-Vorschau rechts im Formular, mit Umschalter. */
export function Vorschau({ daten, fotoUrl }: { daten: KontaktDaten; fotoUrl: string | null }) {
  const [ansicht, setAnsicht] = useState<Ansicht>("kontakt");
  return (
    <aside className="vka-vorschau" aria-label="Vorschau">
      <div className="vka-tabs" role="group" aria-label="Vorschau wählen">
        {TABS.map((t) => (
          <button key={t.key} type="button" aria-pressed={ansicht === t.key} onClick={() => setAnsicht(t.key)}>
            {t.label}
          </button>
        ))}
      </div>
      {ansicht === "kontakt" ? (
        <div className="vka-telefon">
          <KontaktSeite daten={daten} fotoUrl={fotoUrl} vcardHref="#" vorschau />
        </div>
      ) : (
        <div className="vka-platzhalter">{PLATZHALTER[ansicht]}</div>
      )}
    </aside>
  );
}
