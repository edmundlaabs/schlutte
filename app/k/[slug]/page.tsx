import { cache } from "react";
import { headers } from "next/headers";
import { notFound } from "next/navigation";
import type { Metadata, Viewport } from "next";
import "@/styles/visitenkarten.css";
import { ladeOeffentlicheKarte } from "@/lib/data/visitenkarten-public";
import { BRANDS } from "@/lib/visitenkarten/brands";
import { quelleAus } from "@/lib/visitenkarten/url";
import { KontaktSeite } from "@/components/visitenkarten/KontaktSeite";
import { Zaehler } from "@/components/visitenkarten/Zaehler";

export const dynamic = "force-dynamic";

const lade = cache(async (slug: string) => ladeOeffentlicheKarte(slug).catch(() => null));

type Props = { params: Promise<{ slug: string }>; searchParams: Promise<{ s?: string; vorschau?: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { slug } = await params;
  const k = await lade(slug);
  const basis: Metadata = {
    robots: { index: false, follow: false, nocache: true },
    referrer: "no-referrer",
    manifest: null,
    appleWebApp: { capable: false },
    icons: null,
  };
  if (!k || !k.aktiv) return { ...basis, title: "Visitenkarte" };
  return { ...basis, title: `${k.vorname} ${k.nachname} – ${BRANDS[k.brand].firma}` };
}

export async function generateViewport({ params }: Props): Promise<Viewport> {
  const { slug } = await params;
  const k = await lade(slug);
  const farbe = k ? BRANDS[k.brand].farben.grund : "#FFFFFF";
  return { width: "device-width", initialScale: 1, viewportFit: "cover", themeColor: farbe };
}

/** Öffentliche Kontaktseite. Inaktive Karten beantwortet proxy.ts vorher mit 410. */
export default async function KartenSeite({ params, searchParams }: Props) {
  const { slug } = await params;
  const k = await lade(slug);
  if (!k || !k.aktiv) notFound();

  const such = await searchParams;
  const quelle = quelleAus(such.s);
  // ?vorschau=1: Aufruf aus dem Admin, wird nicht gezählt.
  const zaehlen = such.vorschau !== "1";
  // User-Agent nur für die Wahl Apple Maps / Google Maps, wird nicht gespeichert.
  const ua = (await headers()).get("user-agent") ?? "";
  const plattform = /iPhone|iPad|Macintosh/.test(ua) ? "apple" : "andere";
  const b = BRANDS[k.brand];

  return (
    <>
      <style>{`html,body{background:${b.farben.grund}}`}</style>
      <KontaktSeite
        daten={k}
        fotoUrl={k.hatFoto ? `/k/${k.slug}/foto?v=${encodeURIComponent(k.stand)}` : null}
        vcardHref={`/k/${k.slug}/vcard${quelle === "link" ? "" : `?s=${quelle}`}`}
        plattform={plattform}
      />
      {zaehlen && <Zaehler slug={k.slug} quelle={quelle} />}
    </>
  );
}
