import "server-only";
import { createClient } from "@/lib/supabase/server";
import { BRAND_KEYS, isBrandKey, type BrandKey } from "@/lib/visitenkarten/brands";
import { STANDARD_FINISH, isFinishKey, type FinishKey } from "@/lib/visitenkarten/finishes";
import { leseLinks, type KartenLink } from "@/lib/visitenkarten/links";
import { basisSlug, freierSlug, istSlug } from "@/lib/visitenkarten/slug";
import type { EventTyp } from "@/lib/visitenkarten/zaehlung";
import type { Quelle } from "@/lib/visitenkarten/url";

/**
 * Datenschicht der Visitenkarten (Admin). Läuft mit der Sitzung des Nutzers; die RLS erlaubt nur CEO/Admin.
 * Fehler werden geworfen (keine stillen leeren Listen).
 */

export type Inhaber = {
  id: string;
  vorname: string;
  nachname: string;
  extern: boolean;
  mitarbeiterId: string | null;
  notizen: string | null;
  einwilligungAm: string | null;
};

export type Karte = {
  id: string;
  inhaberId: string;
  brand: BrandKey;
  slug: string;
  position: string | null;
  telefon: string | null;
  mobil: string | null;
  email: string | null;
  website: string | null;
  links: KartenLink[];
  fotoPfad: string | null;
  /** höllental-Finish des Wallpapers (Standard shadow) */
  wallpaperFinish: FinishKey;
  /** Gewähltes Bild aus der Hintergrund-Bibliothek; ersetzt das Finish */
  wallpaperHintergrundId: string | null;
  aktiv: boolean;
  erstellt: string;
  geaendert: string;
};

export type InhaberMitKarten = Inhaber & { karten: Karte[] };

const INHABER_SPALTEN = "id, first_name, last_name, is_external, employee_id, notes, einwilligung_am";
const KARTEN_SPALTEN =
  "id, holder_id, brand, slug, position, phone, mobile, email, website, links, photo_path, wallpaper_finish, wallpaper_hintergrund_id, is_active, created_at, updated_at";

type InhaberRow = {
  id: string;
  first_name: string;
  last_name: string;
  is_external: boolean;
  employee_id: string | null;
  notes: string | null;
  einwilligung_am: string | null;
};
type KartenRow = {
  id: string;
  holder_id: string;
  brand: string;
  slug: string;
  position: string | null;
  phone: string | null;
  mobile: string | null;
  email: string | null;
  website: string | null;
  links: unknown;
  photo_path: string | null;
  wallpaper_finish: string;
  wallpaper_hintergrund_id: string | null;
  is_active: boolean;
  created_at: string;
  updated_at: string;
};

function zuInhaber(r: InhaberRow): Inhaber {
  return {
    id: r.id,
    vorname: r.first_name,
    nachname: r.last_name,
    extern: r.is_external,
    mitarbeiterId: r.employee_id,
    notizen: r.notes,
    einwilligungAm: r.einwilligung_am,
  };
}

function zuKarte(r: KartenRow): Karte {
  return {
    id: r.id,
    inhaberId: r.holder_id,
    brand: isBrandKey(r.brand) ? r.brand : "grabner_design",
    slug: r.slug,
    position: r.position,
    telefon: r.phone,
    mobil: r.mobile,
    email: r.email,
    website: r.website,
    links: leseLinks(r.links),
    fotoPfad: r.photo_path,
    wallpaperFinish: isFinishKey(r.wallpaper_finish) ? r.wallpaper_finish : STANDARD_FINISH,
    wallpaperHintergrundId: r.wallpaper_hintergrund_id,
    aktiv: r.is_active,
    erstellt: r.created_at,
    geaendert: r.updated_at,
  };
}

/** Deutsche Fehlermeldung zu typischen Datenbankfehlern. */
export function meldung(error: { code?: string; message?: string } | null | undefined, fallback: string): string {
  if (!error) return fallback;
  if (error.code === "42501") return error.message?.includes("fest") || error.message?.includes("Nur") ? error.message : "Keine Berechtigung.";
  if (error.code === "23514" && error.message?.includes("Einwilligung")) return error.message;
  if (error.code === "23505" && error.message?.includes("holder_brand")) return "Diese Person hat für diesen Brand schon eine Karte.";
  if (error.code === "23505" && error.message?.includes("slug")) return "Diese Adresse ist schon vergeben.";
  if (error.code === "23505" && error.message?.includes("employee")) return "Für diesen Mitarbeiter gibt es schon einen Karteninhaber.";
  return `${fallback} (${error.message ?? "unbekannter Fehler"})`;
}

export async function ladeAlleInhaber(): Promise<InhaberMitKarten[]> {
  const supabase = await createClient();
  const [i, k] = await Promise.all([
    supabase.from("visitenkarten_inhaber").select(INHABER_SPALTEN).order("last_name").order("first_name"),
    supabase.from("visitenkarten").select(KARTEN_SPALTEN),
  ]);
  if (i.error) throw new Error(meldung(i.error, "Karteninhaber konnten nicht geladen werden."));
  if (k.error) throw new Error(meldung(k.error, "Karten konnten nicht geladen werden."));
  const karten = ((k.data as KartenRow[]) ?? []).map(zuKarte);
  return ((i.data as InhaberRow[]) ?? []).map((r) => {
    const inh = zuInhaber(r);
    return {
      ...inh,
      karten: karten
        .filter((c) => c.inhaberId === inh.id)
        .sort((a, b) => BRAND_KEYS.indexOf(a.brand) - BRAND_KEYS.indexOf(b.brand)),
    };
  });
}

export async function ladeKarte(id: string): Promise<{ karte: Karte; inhaber: InhaberMitKarten } | null> {
  const supabase = await createClient();
  const { data, error } = await supabase.from("visitenkarten").select(KARTEN_SPALTEN).eq("id", id).maybeSingle();
  if (error) throw new Error(meldung(error, "Karte konnte nicht geladen werden."));
  if (!data) return null;
  const karte = zuKarte(data as KartenRow);
  const [i, k] = await Promise.all([
    supabase.from("visitenkarten_inhaber").select(INHABER_SPALTEN).eq("id", karte.inhaberId).single(),
    supabase.from("visitenkarten").select(KARTEN_SPALTEN).eq("holder_id", karte.inhaberId),
  ]);
  if (i.error) throw new Error(meldung(i.error, "Karteninhaber konnte nicht geladen werden."));
  if (k.error) throw new Error(meldung(k.error, "Karten konnten nicht geladen werden."));
  return { karte, inhaber: { ...zuInhaber(i.data as InhaberRow), karten: ((k.data as KartenRow[]) ?? []).map(zuKarte) } };
}

/** Aktive Mitarbeiter für die Auswahl, mit vorhandenem Karteninhaber und dessen Brands. */
export async function ladeMitarbeiterAuswahl(): Promise<
  { id: string; name: string; inhaberId: string | null; inhaberName: { vorname: string; nachname: string } | null; brands: BrandKey[] }[]
> {
  const supabase = await createClient();
  const [m, alle] = await Promise.all([
    supabase.from("employees").select("id, name, is_active, pending_approval").eq("is_active", true).order("name"),
    ladeAlleInhaber(),
  ]);
  if (m.error) throw new Error(meldung(m.error, "Mitarbeiter konnten nicht geladen werden."));
  return ((m.data as { id: string; name: string | null; pending_approval: boolean | null }[]) ?? [])
    .filter((e) => e.name && !e.pending_approval)
    .map((e) => {
      const inh = alle.find((x) => x.mitarbeiterId === e.id);
      return {
        id: e.id,
        name: e.name!,
        inhaberId: inh?.id ?? null,
        inhaberName: inh ? { vorname: inh.vorname, nachname: inh.nachname } : null,
        brands: inh?.karten.map((c) => c.brand) ?? [],
      };
    });
}

export async function ladeExterneAuswahl(): Promise<{ id: string; name: string; vorname: string; nachname: string; brands: BrandKey[] }[]> {
  const alle = await ladeAlleInhaber();
  return alle
    .filter((i) => i.extern)
    .map((i) => ({ id: i.id, name: `${i.vorname} ${i.nachname}`, vorname: i.vorname, nachname: i.nachname, brands: i.karten.map((c) => c.brand) }));
}

export type KartenFelder = {
  position: string | null;
  telefon: string | null;
  mobil: string | null;
  email: string | null;
  website: string | null;
  links: KartenLink[];
};

function feldZeilen(f: KartenFelder) {
  return {
    position: f.position,
    phone: f.telefon,
    mobile: f.mobil,
    email: f.email,
    website: f.website,
    links: f.links,
  };
}

export type NeuerInhaber =
  | { art: "vorhanden"; inhaberId: string }
  | { art: "mitarbeiter"; mitarbeiterId: string; vorname: string; nachname: string; einwilligung: boolean; einwilligungVon: string | null }
  | { art: "extern"; vorname: string; nachname: string; einwilligung: boolean; einwilligungVon: string | null };

/** Legt (falls nötig) den Inhaber und die Karte an; der Slug wird hier einmalig erzeugt. */
export async function legeKarteAn(inhaber: NeuerInhaber, brand: BrandKey, felder: KartenFelder): Promise<string> {
  const supabase = await createClient();

  let inhaberId: string;
  let vorname: string;
  let nachname: string;
  let extern: boolean;
  let einwilligung: boolean;
  let neuAngelegt = false;
  if (inhaber.art === "vorhanden") {
    const { data, error } = await supabase.from("visitenkarten_inhaber").select(INHABER_SPALTEN).eq("id", inhaber.inhaberId).single();
    if (error || !data) throw new Error(meldung(error, "Karteninhaber nicht gefunden."));
    const i = zuInhaber(data as InhaberRow);
    inhaberId = i.id;
    vorname = i.vorname;
    nachname = i.nachname;
    extern = i.extern;
    einwilligung = Boolean(i.einwilligungAm);
  } else {
    vorname = inhaber.vorname.trim();
    nachname = inhaber.nachname.trim();
    extern = inhaber.art === "extern";
    einwilligung = inhaber.einwilligung;
    const { data, error } = await supabase
      .from("visitenkarten_inhaber")
      .insert({
        first_name: vorname,
        last_name: nachname,
        is_external: extern,
        employee_id: inhaber.art === "mitarbeiter" ? inhaber.mitarbeiterId : null,
        einwilligung_am: inhaber.einwilligung ? new Date().toISOString() : null,
        einwilligung_von: inhaber.einwilligung ? inhaber.einwilligungVon : null,
      })
      .select("id")
      .single();
    if (error || !data) throw new Error(meldung(error, "Karteninhaber konnte nicht angelegt werden."));
    inhaberId = (data as { id: string }).id;
    neuAngelegt = true;
  }

  // Schlägt das Anlegen der Karte fehl, den eben angelegten Inhaber wieder entfernen (keine Waisen).
  const aufraeumen = async () => {
    if (neuAngelegt) await supabase.from("visitenkarten_inhaber").delete().eq("id", inhaberId);
  };

  const basis = basisSlug(vorname, nachname, brand);
  if (!istSlug(basis)) {
    await aufraeumen();
    throw new Error("Aus dem Namen lässt sich keine Adresse bilden. Bitte Vor- und Nachname prüfen.");
  }

  // Freien Slug suchen; bei gleichzeitigem Anlegen (Unique-Fehler) erneut versuchen.
  for (let versuch = 0; versuch < 3; versuch++) {
    const { data: belegt, error: e1 } = await supabase.from("visitenkarten").select("slug").like("slug", `${basis}%`);
    if (e1) {
      await aufraeumen();
      throw new Error(meldung(e1, "Adresse konnte nicht geprüft werden."));
    }
    const vergeben = new Set(((belegt as { slug: string }[]) ?? []).map((x) => x.slug));
    const slug = freierSlug(basis, (s) => vergeben.has(s));
    const { data, error } = await supabase
      .from("visitenkarten")
      .insert({ holder_id: inhaberId, brand, slug, ...feldZeilen(felder), is_active: !extern || einwilligung })
      .select("id")
      .single();
    if (!error && data) return (data as { id: string }).id;
    if (error?.code === "23505" && error.message.includes("slug")) continue;
    await aufraeumen();
    throw new Error(meldung(error, "Karte konnte nicht angelegt werden."));
  }
  await aufraeumen();
  throw new Error("Adresse konnte nicht vergeben werden. Bitte erneut versuchen.");
}

export async function speichereKarte(id: string, felder: KartenFelder): Promise<void> {
  const supabase = await createClient();
  const { error } = await supabase.from("visitenkarten").update(feldZeilen(felder)).eq("id", id);
  if (error) throw new Error(meldung(error, "Karte konnte nicht gespeichert werden."));
}

export async function setzeFoto(id: string, pfad: string | null): Promise<void> {
  const supabase = await createClient();
  const { error } = await supabase.from("visitenkarten").update({ photo_path: pfad }).eq("id", id);
  if (error) throw new Error(meldung(error, "Bild konnte nicht gespeichert werden."));
}

/** Wallpaper-Hintergrund der Karte: Finish (höllental) und/oder Bild aus der Bibliothek (null = keins). */
export async function setzeWallpaper(id: string, w: { finish?: FinishKey; hintergrundId: string | null }): Promise<void> {
  const supabase = await createClient();
  const { error } = await supabase
    .from("visitenkarten")
    .update({ wallpaper_hintergrund_id: w.hintergrundId, ...(w.finish ? { wallpaper_finish: w.finish } : {}) })
    .eq("id", id);
  if (error) throw new Error(meldung(error, "Wallpaper konnte nicht gespeichert werden."));
}

// ─── Hintergrund-Bibliothek (nur CEO/Admin lädt hoch, alle Karten können wählen) ──

export type Hintergrund = { id: string; name: string; pfad: string; erstellt: string };

export async function ladeHintergruende(): Promise<Hintergrund[]> {
  const supabase = await createClient();
  const { data, error } = await supabase.from("visitenkarten_hintergruende").select("id, name, pfad, created_at").order("created_at", { ascending: false });
  if (error) throw new Error(meldung(error, "Hintergründe konnten nicht geladen werden."));
  return ((data ?? []) as { id: string; name: string; pfad: string; created_at: string }[]).map((r) => ({
    id: r.id,
    name: r.name,
    pfad: r.pfad,
    erstellt: r.created_at,
  }));
}

export async function legeHintergrundAn(name: string, pfad: string, von: string | null): Promise<string> {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("visitenkarten_hintergruende")
    .insert({ name, pfad, erstellt_von: von })
    .select("id")
    .single();
  if (error) throw new Error(meldung(error, "Hintergrund konnte nicht gespeichert werden."));
  return (data as { id: string }).id;
}

/** Löscht den Eintrag und die Datei; Karten mit diesem Bild fallen auf ihr Finish bzw. die Brand-Farbe zurück. */
export async function loescheHintergrund(id: string): Promise<void> {
  const supabase = await createClient();
  const { data, error } = await supabase.from("visitenkarten_hintergruende").delete().eq("id", id).select("pfad").maybeSingle();
  if (error) throw new Error(meldung(error, "Hintergrund konnte nicht gelöscht werden."));
  const pfad = (data as { pfad: string } | null)?.pfad;
  if (pfad) {
    // Die Datei nur löschen, wenn keine alte Karte sie noch als eigenen Hintergrund führt (Übernahme aus 1.21).
    const { count } = await supabase.from("visitenkarten").select("id", { count: "exact", head: true }).eq("wallpaper_bg_path", pfad);
    if (!count) await supabase.storage.from("visitenkarten").remove([pfad]);
  }
}

export async function entferneDatei(pfad: string): Promise<void> {
  const supabase = await createClient();
  await supabase.storage.from("visitenkarten").remove([pfad]);
}

export async function setzeAktiv(id: string, aktiv: boolean): Promise<void> {
  const supabase = await createClient();
  const { error } = await supabase.from("visitenkarten").update({ is_active: aktiv }).eq("id", id);
  if (error) throw new Error(meldung(error, aktiv ? "Karte konnte nicht aktiviert werden." : "Karte konnte nicht deaktiviert werden."));
}

export async function speichereInhaber(
  id: string,
  d: { vorname: string; nachname: string; notizen: string | null; einwilligung: boolean; einwilligungVon: string | null }
): Promise<void> {
  const supabase = await createClient();
  const { data: alt, error: e0 } = await supabase.from("visitenkarten_inhaber").select("einwilligung_am").eq("id", id).single();
  if (e0) throw new Error(meldung(e0, "Karteninhaber nicht gefunden."));
  const hatte = Boolean((alt as { einwilligung_am: string | null }).einwilligung_am);
  const { error } = await supabase
    .from("visitenkarten_inhaber")
    .update({
      first_name: d.vorname.trim(),
      last_name: d.nachname.trim(),
      notes: d.notizen,
      ...(d.einwilligung && !hatte ? { einwilligung_am: new Date().toISOString(), einwilligung_von: d.einwilligungVon } : {}),
      ...(!d.einwilligung && hatte ? { einwilligung_am: null, einwilligung_von: null } : {}),
    })
    .eq("id", id);
  if (error) throw new Error(meldung(error, "Karteninhaber konnte nicht gespeichert werden."));
  // Einwilligung zurückgenommen: Karten von Externen deaktivieren (die Datenbank ließe sie sonst aktiv).
  if (!d.einwilligung && hatte) {
    const { data: i } = await supabase.from("visitenkarten_inhaber").select("is_external").eq("id", id).single();
    if ((i as { is_external: boolean } | null)?.is_external) {
      await supabase.from("visitenkarten").update({ is_active: false }).eq("holder_id", id);
    }
  }
}

/** Adresse ändern (nur mit Warnung in der Oberfläche). Gedruckte QR-Codes und NFC-Karten zeigen danach ins Leere. */
export async function aendereSlug(id: string, neu: string): Promise<string> {
  if (!istSlug(neu)) throw new Error("Ungültige Adresse: nur Kleinbuchstaben, Ziffern und einzelne Bindestriche.");
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("visitenkarte_slug_aendern", { p_id: id, p_slug: neu });
  if (error) throw new Error(meldung(error, "Adresse konnte nicht geändert werden."));
  return data as string;
}

export type StatistikZeile = { kartenId: string; tag: string; typ: EventTyp; quelle: Quelle; anzahl: number };

export async function ladeStatistik(von: string, bis: string): Promise<StatistikZeile[]> {
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("visitenkarten_statistik", { p_von: von, p_bis: bis });
  if (error) throw new Error(meldung(error, "Statistik konnte nicht geladen werden."));
  return ((data as { card_id: string; tag: string; type: EventTyp; source: Quelle; anzahl: number | string }[]) ?? []).map((r) => ({
    kartenId: r.card_id,
    tag: r.tag,
    typ: r.type,
    quelle: r.source,
    anzahl: Number(r.anzahl),
  }));
}

/** Foto der Karte für die Admin-vCard (Sitzung des Admins, RLS des Speicherbereichs). */
export async function ladeFotoAdmin(pfad: string): Promise<Uint8Array | null> {
  const supabase = await createClient();
  const dl = await supabase.storage.from("visitenkarten").download(pfad);
  if (dl.error || !dl.data) return null;
  return new Uint8Array(await dl.data.arrayBuffer());
}

/** Signierte, kurzlebige Bild-URL für die Admin-Vorschau. */
export async function bildUrl(pfad: string | null): Promise<string | null> {
  if (!pfad) return null;
  const supabase = await createClient();
  const { data } = await supabase.storage.from("visitenkarten").createSignedUrl(pfad, 3600);
  return data?.signedUrl ?? null;
}
