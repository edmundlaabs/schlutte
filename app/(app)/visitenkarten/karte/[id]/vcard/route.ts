import { requireAdmin } from "@/lib/auth/admin-guard";
import { bildTyp } from "@/lib/data/visitenkarten-public";
import { ladeFotoAdmin, ladeKarte } from "@/lib/data/visitenkarten";
import { vcardAntwort } from "@/lib/visitenkarten/vcard-antwort";

export const dynamic = "force-dynamic";

/** vCard für den Admin (auch bei inaktiver Karte, wird nicht gezählt). */
export async function GET(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    await requireAdmin();
  } catch {
    return new Response("Keine Berechtigung", { status: 403 });
  }
  const { id } = await params;
  const r = await ladeKarte(id).catch(() => null);
  if (!r) return new Response("Nicht gefunden", { status: 404 });
  const { karte: k, inhaber: i } = r;
  const bytes = k.fotoPfad ? await ladeFotoAdmin(k.fotoPfad) : null;
  const foto = bytes ? { bytes, typ: bildTyp(bytes) ?? "" } : null;
  return vcardAntwort(
    {
      slug: k.slug,
      brand: k.brand,
      vorname: i.vorname,
      nachname: i.nachname,
      position: k.position,
      telefon: k.telefon,
      mobil: k.mobil,
      email: k.email,
      website: k.website,
      links: k.links,
    },
    foto
  );
}
