import Link from "next/link";
import { notFound } from "next/navigation";
import { bildUrl, ladeHintergruende, ladeKarte } from "@/lib/data/visitenkarten";
import { BRANDS } from "@/lib/visitenkarten/brands";
import { KarteBearbeiten } from "@/components/visitenkarten/KarteBearbeiten";

export const dynamic = "force-dynamic";

/** F – Karte bearbeiten. */
export default async function KarteSeite({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ neu?: string }>;
}) {
  const { id } = await params;
  if (!/^[0-9a-f-]{36}$/i.test(id)) notFound();
  const r = await ladeKarte(id);
  if (!r) notFound();
  const { karte: k, inhaber: i } = r;
  const [fotoUrl, hintergruende] = await Promise.all([bildUrl(k.fotoPfad), ladeHintergruende()]);
  const bibliothek = await Promise.all(hintergruende.map(async (h) => ({ id: h.id, name: h.name, url: await bildUrl(h.pfad) })));

  return (
    <div className="m-page vka-seite">
      <Link href="/visitenkarten" className="vka-zurueck">
        ← Visitenkarten
      </Link>
      <div className="m-hero vka-kopf" style={{ marginTop: 14 }}>
        <div>
          <span className="grb-eyebrow">
            {BRANDS[k.brand].name}
            {i.extern ? " · Extern" : ""}
          </span>
          <h1 className="grb-h-h1 vka-titel">
            {i.vorname} {i.nachname}
          </h1>
          <p className="vka-lede">/k/{k.slug}</p>
        </div>
        {i.karten.length > 1 && (
          <div className="m-btnrow vka-knoepfe">
            {i.karten
              .filter((x) => x.id !== k.id)
              .map((x) => (
                <Link key={x.id} href={`/visitenkarten/karte/${x.id}`} className="grb-btn grb-btn-quiet">
                  {BRANDS[x.brand].name}
                </Link>
              ))}
          </div>
        )}
      </div>
      <KarteBearbeiten
        key={`${k.id}-${k.geaendert}`}
        neu={(await searchParams).neu === "1"}
        d={{
          id: k.id,
          slug: k.slug,
          brand: k.brand,
          aktiv: k.aktiv,
          position: k.position,
          telefon: k.telefon,
          mobil: k.mobil,
          email: k.email,
          website: k.website,
          links: k.links,
          fotoUrl,
          wallpaperFinish: k.wallpaperFinish,
          wallpaperHintergrundId: k.wallpaperHintergrundId,
          bibliothek,
          stand: k.geaendert,
          inhaber: {
            vorname: i.vorname,
            nachname: i.nachname,
            extern: i.extern,
            notizen: i.notizen,
            einwilligungAm: i.einwilligungAm,
            andereKarten: i.karten.filter((x) => x.id !== k.id).map((x) => ({ id: x.id, brand: x.brand, aktiv: x.aktiv })),
          },
        }}
      />
    </div>
  );
}
