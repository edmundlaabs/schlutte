import type { CSSProperties } from "react";
import { BRANDS, LOGO_LEISTE, routenLinks, websiteAnzeige, wirksameLinks, type BrandKey } from "@/lib/visitenkarten/brands";
import { linkVon, type KartenLink } from "@/lib/visitenkarten/links";
import { WALLET_AKTIV } from "@/lib/visitenkarten/wallet";

export type KontaktDaten = {
  brand: BrandKey;
  vorname: string;
  nachname: string;
  position: string | null;
  telefon: string | null;
  mobil: string | null;
  email: string | null;
  website: string | null;
  links: KartenLink[];
};

/** Höhen der Logo-Leiste in px, optisch aneinander angeglichen (Wortmarken unterschiedlicher Proportion). */
const LOGO_HOEHE: Record<BrandKey, number> = { hoellental: 15, grabner_design: 22, grabner_projects: 11 };

type Feld = { key: string; label: string; href: string; extern?: boolean };

/** Felder des 2 × 3-Rasters in fester Reihenfolge; Felder ohne Daten entfallen. */
export function rasterFelder(d: KontaktDaten, plattform: "apple" | "andere" = "andere"): Feld[] {
  const b = BRANDS[d.brand];
  const felder: Feld[] = [];
  const nummer = d.mobil || d.telefon;
  if (nummer) felder.push({ key: "anrufen", label: "Anrufen", href: `tel:${nummer.replace(/[^\d+]/g, "")}` });
  if (d.email) felder.push({ key: "email", label: "E-Mail", href: `mailto:${d.email}` });
  const route = routenLinks(b);
  if (route) felder.push({ key: "route", label: "Route", href: plattform === "apple" ? route.apple : route.google, extern: true });
  const web = d.website || b.website;
  if (web) felder.push({ key: "website", label: "Website", href: web, extern: true });
  const links = wirksameLinks(b, d.links);
  const ig = linkVon(links, "instagram");
  if (ig) felder.push({ key: "instagram", label: "Instagram", href: ig.url, extern: true });
  const li = linkVon(links, "linkedin");
  if (li) felder.push({ key: "linkedin", label: "LinkedIn", href: li.url, extern: true });
  return felder;
}

export function brandStil(key: BrandKey): CSSProperties {
  const b = BRANDS[key];
  return {
    "--vk-grund": b.farben.grund,
    "--vk-flaeche": b.farben.flaeche,
    "--vk-linie": b.farben.linie,
    "--vk-text2": b.farben.text2,
    "--vk-text": b.farben.text,
    "--vk-radius": `${b.radius}px`,
    "--vk-schrift": `${b.schrift.familie}, ${b.schrift.rueckfall}`,
    "--vk-klein": String(b.schrift.klein),
    "--vk-gross": String(b.schrift.gross),
  } as CSSProperties;
}

/**
 * Kontaktseite A3 (mobil zuerst, 390 px Referenz). Ohne Hooks: dient der öffentlichen Seite und der Live-Vorschau im Admin.
 * vorschau = Links sind nicht klickbar.
 */
export function KontaktSeite({
  daten,
  fotoUrl,
  vcardHref,
  plattform = "andere",
  vorschau = false,
}: {
  daten: KontaktDaten;
  fotoUrl: string | null;
  vcardHref: string;
  plattform?: "apple" | "andere";
  vorschau?: boolean;
}) {
  const b = BRANDS[daten.brand];
  const felder = rasterFelder(daten, plattform);
  const ort = [b.plz, b.ort].filter(Boolean).join(" ");
  const tab = vorschau ? -1 : undefined;
  const logo = b.dunkel ? b.logo.aufDunkel : b.logo.aufHell;
  // In der Admin-Vorschau kein zweites <main> auf der Seite.
  const Rahmen = vorschau ? "div" : "main";

  return (
    <div className={`vk${vorschau ? " vk-vorschau" : ""}`} style={brandStil(daten.brand)} data-brand={daten.brand}>
      <Rahmen className="vk-inhalt">
        <div className="vk-logo">
          {logo ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={logo} alt={b.name} height={20} width={Math.round(20 * b.logo.format)} />
          ) : (
            <span aria-label={b.name}>{b.logo.wortmarke}</span>
          )}
        </div>

        {fotoUrl && (
          // eslint-disable-next-line @next/next/no-img-element
          <img className="vk-foto" src={fotoUrl} alt="" width={96} height={96} />
        )}

        <h1 className="vk-name">
          <span>{daten.vorname}</span>
          <span>{daten.nachname}</span>
        </h1>
        {daten.position && <p className="vk-position">{daten.position}</p>}

        <a className="vk-speichern" href={vcardHref} tabIndex={tab} download>
          Kontakt speichern
        </a>

        {felder.length > 0 && (
          <nav className="vk-raster" aria-label="Kontakt">
            {felder.map((f) => (
              <a
                key={f.key}
                className="vk-feld"
                href={f.href}
                tabIndex={tab}
                {...(f.extern ? { target: "_blank", rel: "noopener noreferrer" } : {})}
              >
                <span>{f.label}</span>
                <svg width="12" height="12" viewBox="0 0 12 12" aria-hidden="true">
                  <path d="M3 9 9 3M4 3h5v5" fill="none" stroke="currentColor" strokeWidth="1" />
                </svg>
              </a>
            ))}
          </nav>
        )}

        <address className="vk-adresse">
          {b.firma}
          {b.strasse && (
            <>
              <br />
              {b.strasse}
            </>
          )}
          {ort && (
            <>
              <br />
              {ort}
            </>
          )}
          {(daten.website || b.website) && (
            <>
              <br />
              {websiteAnzeige((daten.website || b.website)!)}
            </>
          )}
        </address>

        <footer className="vk-logos" aria-label="Unsere Marken">
          {LOGO_LEISTE.map((k) => {
            const m = BRANDS[k];
            const datei = m.logo.aufDunkel;
            if (!datei) return null;
            const hoehe = LOGO_HOEHE[k];
            return (
              // eslint-disable-next-line @next/next/no-img-element
              <img key={k} src={datei} alt={m.name} height={hoehe} width={Math.round(hoehe * m.logo.format)} />
            );
          })}
        </footer>

        {WALLET_AKTIV && (
          <div className="vk-wallet">
            <a className="vk-wallet-btn" href="#" tabIndex={tab}>Zu Apple Wallet hinzufügen</a>
            <a className="vk-wallet-btn" href="#" tabIndex={tab}>Zu Google Wallet hinzufügen</a>
          </div>
        )}
      </Rahmen>
    </div>
  );
}

