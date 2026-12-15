import "server-only";
import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { ImageResponse } from "next/og";
import sharp from "sharp";
import { ladeHausschrift } from "@/lib/data/visitenkarten-schrift";
import { BRANDS, type BrandKey } from "./brands";
import { finish as ladeFinish, type FinishKey, type Geraet } from "./finishes";
import {
  DUNKEL,
  MESSBEREICH,
  besteFarbe,
  kurzadresse,
  logoEinfaerben,
  luminanz,
  masse,
  nameGroesse,
  wallpaperQr,
} from "./wallpaper-layout";

/**
 * Erzeugt das QR-Wallpaper B2.3 „Lack vollflächig“ als PNG (Satori/Resvg über next/og, Bildvorbereitung mit sharp).
 * Hintergrund: Lacktextur des Finishes (höllental), ein Bild aus der Bibliothek oder die Grundfarbe des Brands.
 * QR-Code immer freistehend, Farbe immer mit dem besten Kontrast:
 * Finish → Farben fest aus finishes.json; Bibliotheksbild → gemessen im Bereich hinter Text und Code.
 * Schrift: höllental PP Neue Montreal Book 400 (aus dem privaten Speicher), sonst IBM Plex Sans 400.
 */

export type WallpaperHintergrund =
  | { art: "finish"; finish: FinishKey }
  | { art: "bild"; bytes: Uint8Array }
  | { art: "brand" };

export type WallpaperDaten = {
  brand: BrandKey;
  slug: string;
  vorname: string;
  nachname: string;
  position: string | null;
  hintergrund: WallpaperHintergrund;
  geraet: Geraet;
};

const PUBLIC = (pfad: string) => join(process.cwd(), "public", pfad.replace(/^\//, ""));

let plexCache: Promise<ArrayBuffer> | null = null;
function plex(): Promise<ArrayBuffer> {
  plexCache ??= readFile(PUBLIC("/fonts/IBMPlexSans-Regular.ttf"))
    .then((buf) => buf.buffer.slice(buf.byteOffset, buf.byteOffset + buf.byteLength) as ArrayBuffer)
    .catch((e) => {
      plexCache = null;
      throw e;
    });
  return plexCache;
}

function datenUri(typ: string, bytes: Uint8Array | Buffer): string {
  return `data:${typ};base64,${Buffer.from(bytes).toString("base64")}`;
}

/** Mittlere relative Leuchtdichte (WCAG) eines Bildausschnitts. */
async function mittlereLuminanz(bild: Buffer, bereich: { left: number; top: number; width: number; height: number }): Promise<number> {
  const { data, info } = await sharp(bild).extract(bereich).resize(96, 96, { fit: "fill" }).removeAlpha().raw().toBuffer({ resolveWithObject: true });
  let summe = 0;
  const n = info.width * info.height;
  for (let i = 0; i < data.length; i += info.channels) {
    const hex = `#${[data[i], data[i + 1], data[i + 2]].map((c) => c.toString(16).padStart(2, "0")).join("")}`;
    summe += luminanz(hex);
  }
  return summe / n;
}

type Aufbereitet = { bg: string | null; grund: string; text: string; text2: string; logoSvg: string | null };

async function bereiteVor(d: WallpaperDaten, m: ReturnType<typeof masse>): Promise<Aufbereitet> {
  const b = BRANDS[d.brand];
  const brandLogo = async (farbe: string) => {
    if (d.brand === "hoellental") {
      return readFile(PUBLIC(farbe === DUNKEL ? "/visitenkarten/hoellental/logos/hoellental_logo_schwarz.svg" : "/visitenkarten/hoellental/logos/hoellental_logo_weiss.svg"), "utf8");
    }
    return b.logo.aufDunkel ? logoEinfaerben(await readFile(PUBLIC(b.logo.aufDunkel), "utf8"), farbe) : null;
  };

  if (d.hintergrund.art === "finish") {
    const f = ladeFinish(d.hintergrund.finish);
    const [bild, logoSvg] = await Promise.all([readFile(PUBLIC(f.textur[d.geraet])), readFile(PUBLIC(f.logo), "utf8")]);
    return { bg: datenUri("image/jpeg", bild), grund: f.hex, text: f.text, text2: f.text2, logoSvg };
  }

  if (d.hintergrund.art === "bild") {
    const bild = await sharp(d.hintergrund.bytes)
      .rotate()
      .resize(Math.round(m.breite), Math.round(m.hoehe), { fit: "cover", position: "centre" })
      .jpeg({ quality: 90 })
      .toBuffer();
    const L = await mittlereLuminanz(bild, {
      left: Math.round(MESSBEREICH.links * m.faktor),
      top: Math.round(MESSBEREICH.oben * m.faktor),
      width: Math.round(MESSBEREICH.breite * m.faktor),
      height: Math.round(MESSBEREICH.hoehe * m.faktor),
    });
    const farbe = besteFarbe(L);
    return { bg: datenUri("image/jpeg", bild), grund: farbe === DUNKEL ? "#FFFFFF" : "#000000", text: farbe, text2: farbe, logoSvg: await brandLogo(farbe) };
  }

  // Brand ohne eigene Gestaltung (Platzhalter bis zu den Brand-Unterlagen): Grundfarbe des Brands.
  const farbe = besteFarbe(luminanz(b.farben.grund));
  return { bg: null, grund: b.farben.grund, text: farbe, text2: farbe, logoSvg: await brandLogo(farbe) };
}

export async function wallpaperBild(d: WallpaperDaten, opt: { headers?: Record<string, string> } = {}) {
  const b = BRANDS[d.brand];
  const m = masse(d.geraet);
  const v = await bereiteVor(d, m);
  const qr = wallpaperQr(d.slug, v.text, m.qrGroesse, m.rand);

  // höllental: Hausschrift; fehlt sie (Speicher nicht erreichbar), greift Plex, damit das Wallpaper trotzdem entsteht.
  const montreal = d.brand === "hoellental" ? await ladeHausschrift("PPNeueMontreal-Book.woff").catch(() => null) : null;
  const fonts = [
    { name: "Plex", data: await plex(), weight: 400 as const, style: "normal" as const },
    ...(montreal ? [{ name: "PP Neue Montreal", data: montreal, weight: 400 as const, style: "normal" as const }] : []),
  ];
  const familie = montreal ? "PP Neue Montreal" : "Plex";

  const nameSchrift = nameGroesse(d.vorname, d.nachname) * m.faktor;
  const nameOben = d.position ? m.overlineOben + m.overline * m.overlineZeile + m.nameAbstand : m.overlineOben;
  const logoBreite = Math.round(m.logoHoehe * b.logo.format);
  const adresse = kurzadresse(b);

  return new ImageResponse(
    (
      <div style={{ width: m.breite, height: m.hoehe, display: "flex", position: "relative", background: v.grund, fontFamily: familie, fontWeight: 400 }}>
        {v.bg && (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={v.bg} alt="" width={m.breite} height={m.hoehe} style={{ position: "absolute", top: 0, left: 0, width: m.breite, height: m.hoehe }} />
        )}
        {v.logoSvg ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img
            src={datenUri("image/svg+xml", Buffer.from(v.logoSvg))}
            alt=""
            width={logoBreite}
            height={Math.round(m.logoHoehe)}
            style={{ position: "absolute", top: m.logoOben, left: m.rand }}
          />
        ) : (
          <div style={{ position: "absolute", top: m.logoOben, left: m.rand, fontSize: m.logoHoehe, lineHeight: 1, color: v.text }}>{b.logo.wortmarke}</div>
        )}
        {d.position && (
          <div
            style={{
              position: "absolute",
              top: m.overlineOben,
              left: m.rand,
              width: m.breite - 2 * m.rand,
              fontSize: m.overline,
              lineHeight: m.overlineZeile,
              letterSpacing: m.overlineSperrung,
              textTransform: "uppercase",
              color: v.text2,
            }}
          >
            {d.position}
          </div>
        )}
        <div
          style={{
            position: "absolute",
            top: nameOben,
            left: m.rand,
            width: m.breite - 2 * m.rand,
            display: "flex",
            flexDirection: "column",
            fontSize: nameSchrift,
            lineHeight: m.nameZeile,
            color: v.text,
          }}
        >
          <span>{d.vorname}</span>
          <span>{d.nachname}</span>
        </div>
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img
          src={datenUri("image/svg+xml", Buffer.from(qr.svg))}
          alt=""
          width={Math.round(m.qrGroesse)}
          height={Math.round(m.qrGroesse)}
          style={{ position: "absolute", top: m.qrOben, left: qr.links }}
        />
        {adresse && (
          <div style={{ position: "absolute", top: m.adresseOben, left: m.rand, fontSize: m.adresse, lineHeight: 1.2, color: v.text2 }}>{adresse}</div>
        )}
      </div>
    ),
    { width: m.breite, height: m.hoehe, fonts, headers: opt.headers }
  );
}
