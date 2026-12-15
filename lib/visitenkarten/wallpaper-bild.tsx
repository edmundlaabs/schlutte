import "server-only";
import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { ImageResponse } from "next/og";
import { ladeHausschrift } from "@/lib/data/visitenkarten-schrift";
import { BRANDS, websiteAnzeige, type BrandKey } from "./brands";
import {
  WALLPAPER as W,
  logoEinfaerben,
  nameGroesse,
  rgba,
  wallpaperFarben,
  wallpaperQr,
} from "./wallpaper-layout";

/**
 * Erzeugt das QR-Wallpaper BF2 als PNG (Satori/Resvg über next/og).
 * Schriften und Logos liegen unter /public und werden über outputFileTracingIncludes (next.config.ts) mitgeliefert.
 * Schrift nach CI: höllental PP Neue Montreal (aus dem privaten Supabase-Speicher), Grabner Design / grabner projects IBM Plex Sans.
 */

const SCHRIFTEN = { 300: "IBMPlexSans-Light.ttf", 400: "IBMPlexSans-Regular.ttf" } as const;

let schriftCache: Promise<{ name: string; data: ArrayBuffer; weight: 300 | 400; style: "normal" }[]> | null = null;

function schriften() {
  schriftCache ??= Promise.all(
    (Object.entries(SCHRIFTEN) as [string, string][]).map(async ([gewicht, datei]) => {
      const buf = await readFile(join(process.cwd(), "public", "fonts", datei));
      const data = buf.buffer.slice(buf.byteOffset, buf.byteOffset + buf.byteLength) as ArrayBuffer;
      return { name: "Plex", data, weight: Number(gewicht) as 300 | 400, style: "normal" as const };
    })
  ).catch((e) => {
    schriftCache = null;
    throw e;
  });
  return schriftCache;
}

async function logoDatenUri(pfad: string, farbe: string): Promise<string> {
  const svg = await readFile(join(process.cwd(), "public", pfad.replace(/^\//, "")), "utf8");
  return `data:image/svg+xml;base64,${Buffer.from(logoEinfaerben(svg, farbe)).toString("base64")}`;
}

export type WallpaperDaten = {
  brand: BrandKey;
  slug: string;
  vorname: string;
  nachname: string;
  position: string | null;
  /** Eigenes Hintergrundbild (JPEG/PNG) oder null → Standardbild des Brands bzw. Grundfarbe */
  hintergrund: { bytes: Uint8Array; typ: string } | null;
};

export async function wallpaperBild(d: WallpaperDaten, opt: { hell?: boolean; headers?: Record<string, string> } = {}) {
  const b = BRANDS[d.brand];
  const f = wallpaperFarben(b, opt.hell);
  const qr = wallpaperQr(d.slug, f.text);
  const qrUri = `data:image/svg+xml;base64,${Buffer.from(qr.svg).toString("base64")}`;
  const logo = b.logo.aufDunkel ? await logoDatenUri(b.logo.aufDunkel, f.text) : null;
  const plex = await schriften();
  // höllental: Hausschrift; fehlt sie (Speicher nicht erreichbar), greift Plex, damit das Wallpaper trotzdem entsteht.
  const montreal = d.brand === "hoellental" ? await ladeHausschrift("PPNeueMontreal-Book.woff").catch(() => null) : null;
  const fonts = montreal ? [...plex, { name: "PP Neue Montreal", data: montreal, weight: 400 as const, style: "normal" as const }] : plex;
  const familie = montreal ? "PP Neue Montreal" : "Plex";

  let bg: string | null = null;
  if (d.hintergrund) {
    bg = `data:${d.hintergrund.typ};base64,${Buffer.from(d.hintergrund.bytes).toString("base64")}`;
  } else if (b.wallpaper.standardHintergrund) {
    const datei = await readFile(join(process.cwd(), "public", b.wallpaper.standardHintergrund.replace(/^\//, "")));
    bg = `data:image/jpeg;base64,${datei.toString("base64")}`;
  }

  const groesse = nameGroesse(d.vorname, d.nachname);
  const gewicht = montreal ? 400 : b.schrift.gross <= 300 ? 300 : 400;
  const ort = [b.plz, b.ort].filter(Boolean).join(" ");
  const adresszeilen = [b.strasse, ort].filter((z): z is string => Boolean(z));
  const adresse = adresszeilen.length ? adresszeilen : b.website ? [websiteAnzeige(b.website)] : [];
  const logoBreite = Math.round(W.logoHoehe * b.logo.format);

  return new ImageResponse(
    (
      <div style={{ width: W.breite, height: W.hoehe, display: "flex", position: "relative", background: f.grund, fontFamily: familie }}>
        {bg && (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={bg} alt="" width={W.breite} height={W.hoehe} style={{ position: "absolute", top: 0, left: 0, width: W.breite, height: W.hoehe, objectFit: "cover" }} />
        )}
        <div
          style={{
            position: "absolute",
            top: W.schleierAb,
            left: 0,
            width: W.breite,
            height: W.hoehe - W.schleierAb,
            background: rgba(f.schleier, W.schleierDeckkraft),
          }}
        />
        <div style={{ position: "absolute", top: W.textOben, left: W.rand, width: W.breite - 2 * W.rand, display: "flex", flexDirection: "column" }}>
          {d.position && (
            <div style={{ fontSize: W.overline, lineHeight: 1, letterSpacing: "0.12em", textTransform: "uppercase", color: f.text2, fontWeight: 400 }}>
              {d.position}
            </div>
          )}
          <div
            style={{
              marginTop: d.position ? 40 : 0,
              display: "flex",
              flexDirection: "column",
              fontSize: groesse,
              lineHeight: 1,
              letterSpacing: "-0.02em",
              color: f.text,
              fontWeight: gewicht,
            }}
          >
            <span>{d.vorname}</span>
            <span>{d.nachname}</span>
          </div>
        </div>
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={qrUri} alt="" width={W.qrGroesse} height={W.qrGroesse} style={{ position: "absolute", top: W.qrOben, left: qr.links }} />
        <div
          style={{
            position: "absolute",
            top: W.fussOben,
            left: W.rand,
            width: W.breite - 2 * W.rand,
            display: "flex",
            alignItems: "flex-end",
            justifyContent: "space-between",
          }}
        >
          {logo ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={logo} alt="" width={logoBreite} height={W.logoHoehe} />
          ) : (
            <div style={{ fontSize: W.logoHoehe, color: f.text }}>{b.logo.wortmarke}</div>
          )}
          <div style={{ display: "flex", flexDirection: "column", alignItems: "flex-end", fontSize: W.adresse, lineHeight: 1.35, color: f.text2 }}>
            {adresse.map((z) => (
              <span key={z}>{z}</span>
            ))}
          </div>
        </div>
      </div>
    ),
    { width: W.breite, height: W.hoehe, fonts, headers: opt.headers }
  );
}
