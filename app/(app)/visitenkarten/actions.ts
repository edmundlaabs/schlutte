"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { requireAdmin } from "@/lib/auth/admin-guard";
import {
  aendereSlug,
  entferneDatei,
  ladeKarte,
  legeKarteAn,
  setzeAktiv,
  setzeBild,
  speichereInhaber,
  speichereKarte,
  type KartenFelder,
  type NeuerInhaber,
} from "@/lib/data/visitenkarten";
import { isBrandKey } from "@/lib/visitenkarten/brands";
import { LINK_TYPEN, normalisiereUrl, type KartenLink } from "@/lib/visitenkarten/links";

export type FormState = { fehler?: string; ok?: string } | null;

function text(fd: FormData, name: string): string | null {
  const v = fd.get(name);
  if (typeof v !== "string") return null;
  const t = v.trim().replace(/\s+/g, " ");
  return t ? t : null;
}

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

/** Kartenfelder aus dem Formular; wirft mit verständlicher Meldung bei ungültigen Eingaben. */
function leseFelder(fd: FormData): KartenFelder {
  const email = text(fd, "email");
  if (email && !EMAIL.test(email)) throw new Error("Die E-Mail-Adresse ist ungültig.");
  const websiteRoh = text(fd, "website");
  const website = websiteRoh ? normalisiereUrl(websiteRoh) : null;
  if (websiteRoh && !website) throw new Error("Die Website-Adresse ist ungültig.");
  const links: KartenLink[] = [];
  for (const t of LINK_TYPEN) {
    const roh = text(fd, `link_${t.typ}`);
    if (!roh) continue;
    const url = normalisiereUrl(roh);
    if (!url) throw new Error(`Der ${t.label}-Link ist ungültig.`);
    links.push({ typ: t.typ, label: t.label, url });
  }
  for (const [feld, label] of [["telefon", "Telefon"], ["mobil", "Mobil"]] as const) {
    const n = text(fd, feld);
    if (n && !/^\+?[\d\s/()-]{5,}$/.test(n)) throw new Error(`${label}: nur Ziffern, Leerzeichen, +, /, ( ) und -.`);
  }
  return {
    position: text(fd, "position"),
    telefon: text(fd, "telefon"),
    mobil: text(fd, "mobil"),
    email,
    website,
    links,
  };
}

export async function neueKarteAction(_prev: FormState, fd: FormData): Promise<FormState> {
  let id: string;
  try {
    const admin = await requireAdmin();
    const brand = fd.get("brand");
    if (!isBrandKey(brand)) return { fehler: "Bitte einen Brand wählen." };
    const wahl = String(fd.get("inhaber") ?? "");
    const einwilligung = fd.get("einwilligung") === "on";
    let inhaber: NeuerInhaber;
    if (wahl.startsWith("i:")) {
      inhaber = { art: "vorhanden", inhaberId: wahl.slice(2) };
    } else {
      const vorname = text(fd, "vorname");
      const nachname = text(fd, "nachname");
      if (!vorname || !nachname) return { fehler: "Bitte Vor- und Nachname angeben." };
      if (wahl.startsWith("m:")) {
        inhaber = { art: "mitarbeiter", mitarbeiterId: wahl.slice(2), vorname, nachname, einwilligung, einwilligungVon: admin.id ?? null };
      } else if (wahl === "extern") {
        inhaber = { art: "extern", vorname, nachname, einwilligung, einwilligungVon: admin.id ?? null };
      } else {
        return { fehler: "Bitte einen Karteninhaber wählen." };
      }
    }
    id = await legeKarteAn(inhaber, brand, leseFelder(fd));
  } catch (e) {
    return { fehler: e instanceof Error ? e.message : "Karte konnte nicht angelegt werden." };
  }
  revalidatePath("/visitenkarten");
  redirect(`/visitenkarten/karte/${id}?neu=1`);
}

export async function speichereKarteAction(id: string, _prev: FormState, fd: FormData): Promise<FormState> {
  try {
    const admin = await requireAdmin();
    const k = await ladeKarte(id);
    if (!k) return { fehler: "Karte nicht gefunden." };
    const vorname = text(fd, "vorname");
    const nachname = text(fd, "nachname");
    if (!vorname || !nachname) return { fehler: "Bitte Vor- und Nachname angeben." };
    const felder = leseFelder(fd);
    await speichereInhaber(k.inhaber.id, {
      vorname,
      nachname,
      notizen: typeof fd.get("notizen") === "string" ? String(fd.get("notizen")).trim() || null : null,
      einwilligung: fd.get("einwilligung") === "on",
      einwilligungVon: admin.id ?? null,
    });
    await speichereKarte(id, felder);
  } catch (e) {
    return { fehler: e instanceof Error ? e.message : "Karte konnte nicht gespeichert werden." };
  }
  revalidatePath("/visitenkarten");
  revalidatePath(`/visitenkarten/karte/${id}`);
  return { ok: "Gespeichert." };
}

export async function aktivAction(id: string, aktiv: boolean): Promise<FormState> {
  try {
    await requireAdmin();
    await setzeAktiv(id, aktiv);
  } catch (e) {
    return { fehler: e instanceof Error ? e.message : "Fehler beim Speichern." };
  }
  revalidatePath("/visitenkarten");
  revalidatePath(`/visitenkarten/karte/${id}`);
  return { ok: aktiv ? "Karte ist aktiv." : "Karte ist deaktiviert." };
}

export async function slugAction(id: string, neu: string): Promise<FormState> {
  try {
    await requireAdmin();
    await aendereSlug(id, neu.trim().toLowerCase());
  } catch (e) {
    return { fehler: e instanceof Error ? e.message : "Adresse konnte nicht geändert werden." };
  }
  revalidatePath("/visitenkarten");
  revalidatePath(`/visitenkarten/karte/${id}`);
  return { ok: "Adresse geändert." };
}

/** Nach dem Hochladen im Browser: Pfad speichern und die alte Datei löschen. */
export async function bildAction(id: string, art: "foto" | "wallpaper", pfad: string | null): Promise<FormState> {
  try {
    await requireAdmin();
    const k = await ladeKarte(id);
    if (!k) return { fehler: "Karte nicht gefunden." };
    const ordner = art === "foto" ? "fotos" : "wallpaper";
    if (pfad && !pfad.startsWith(`${ordner}/${id}/`)) return { fehler: "Ungültiger Dateipfad." };
    const alt = art === "foto" ? k.karte.fotoPfad : k.karte.wallpaperPfad;
    await setzeBild(id, art, pfad);
    if (alt && alt !== pfad) await entferneDatei(alt).catch(() => {});
  } catch (e) {
    return { fehler: e instanceof Error ? e.message : "Bild konnte nicht gespeichert werden." };
  }
  revalidatePath(`/visitenkarten/karte/${id}`);
  return { ok: "Bild gespeichert." };
}
