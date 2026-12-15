"use client";

import { BRANDS, websiteAnzeige, type BrandKey } from "@/lib/visitenkarten/brands";
import { leseLinks, type KartenLink } from "@/lib/visitenkarten/links";

export type FelderState = {
  position: string;
  telefon: string;
  mobil: string;
  email: string;
  website: string;
  instagram: string;
  linkedin: string;
};

export function leseLinksAusState(f: FelderState): KartenLink[] {
  return leseLinks([
    { typ: "instagram", url: f.instagram },
    { typ: "linkedin", url: f.linkedin },
  ]);
}

/** Kontaktfelder einer Karte (gemeinsam für Anlegen und Bearbeiten). */
export function KartenFelder({
  werte,
  setze,
  deaktiviert = false,
  brand,
}: {
  werte: FelderState;
  setze: (f: FelderState) => void;
  deaktiviert?: boolean;
  brand: BrandKey | null;
}) {
  const feld = (key: keyof FelderState) => ({
    name: key === "instagram" || key === "linkedin" ? `link_${key}` : key,
    value: werte[key],
    onChange: (e: React.ChangeEvent<HTMLInputElement>) => setze({ ...werte, [key]: e.target.value }),
  });
  const b = brand ? BRANDS[brand] : null;
  const standardWeb = b?.website ?? null;
  const standard = (url: string | null | undefined, sonst: string) => (url ? `Standard: ${websiteAnzeige(url)}` : sonst);

  return (
    <fieldset className="vka-gruppe" disabled={deaktiviert}>
      <legend className="vka-legende">3 · Kontakt</legend>
      <label className="vka-feld">
        <span>Position</span>
        <input className="grb-input" {...feld("position")} placeholder="z. B. Projektleitung" maxLength={80} />
      </label>
      <div className="vka-zeile">
        <label className="vka-feld">
          <span>Telefon</span>
          <input className="grb-input" type="tel" {...feld("telefon")} placeholder="+49 7626 …" autoComplete="off" />
        </label>
        <label className="vka-feld">
          <span>Mobil</span>
          <input className="grb-input" type="tel" {...feld("mobil")} placeholder="+49 170 …" autoComplete="off" />
        </label>
      </div>
      <label className="vka-feld">
        <span>E-Mail</span>
        <input className="grb-input" type="email" {...feld("email")} autoComplete="off" />
      </label>
      <label className="vka-feld">
        <span>Website (optional)</span>
        <input
          className="grb-input"
          {...feld("website")}
          placeholder={standardWeb ? `Standard: ${websiteAnzeige(standardWeb)}` : "keine Standard-Website hinterlegt"}
          autoComplete="off"
        />
      </label>
      <div className="vka-zeile">
        <label className="vka-feld">
          <span>Instagram (optional)</span>
          <input className="grb-input" {...feld("instagram")} placeholder={standard(b?.instagram, "instagram.com/…")} autoComplete="off" />
        </label>
        <label className="vka-feld">
          <span>LinkedIn (optional)</span>
          <input className="grb-input" {...feld("linkedin")} placeholder={standard(b?.linkedin, "linkedin.com/in/…")} autoComplete="off" />
        </label>
      </div>
    </fieldset>
  );
}
