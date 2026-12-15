"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { requireAdmin } from "@/lib/auth/admin-guard";
import {
  aendereSlug,
  entferneDatei,
  ladeKarte,
  legeKarteAn,
  legeHintergrundAn,
  loescheHintergrund,
  setzeAktiv,
  setzeFoto,
  setzeWallpaper,
  speichereInhaber,
  speichereKarte,
  type KartenFelder,
  type NeuerInhaber,
} from "@/lib/data/visitenkarten";
import { isBrandKey } from "@/lib/visitenkarten/brands";
import { isFinishKey } from "@/lib/visitenkarten/finishes";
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

/** Nach dem Hochladen im Browser: Fotopfad speichern und die alte Datei löschen. */
export async function fotoAction(id: string, pfad: string | null): Promise<FormState> {
  try {
    await requireAdmin();
    const k = await ladeKarte(id);
    if (!k) return { fehler: "Karte nicht gefunden." };
    if (pfad && !pfad.startsWith(`fotos/${id}/`)) return { fehler: "Ungültiger Dateipfad." };
    const alt = k.karte.fotoPfad;
    await setzeFoto(id, pfad);
    if (alt && alt !== pfad) await entferneDatei(alt).catch(() => {});
  } catch (e) {
    return { fehler: e instanceof Error ? e.message : "Bild konnte nicht gespeichert werden." };
  }
  revalidatePath(`/visitenkarten/karte/${id}`);
  return { ok: "Foto gespeichert." };
}

const UUID = /^[0-9a-f-]{36}$/i;

/** Wallpaper-Hintergrund wählen: ein Finish (höllental, löst ein Bibliotheksbild ab) oder ein Bild aus der Bibliothek. */
export async function wallpaperAction(id: string, wahl: { finish: string } | { hintergrundId: string } | { brand: true }): Promise<FormState> {
  try {
    await requireAdmin();
    const k = await ladeKarte(id);
    if (!k) return { fehler: "Karte nicht gefunden." };
    if ("finish" in wahl) {
      if (k.karte.brand !== "hoellental") return { fehler: "Finishes gibt es nur bei höllental." };
      if (!isFinishKey(wahl.finish)) return { fehler: "Unbekanntes Finish." };
      await setzeWallpaper(id, { finish: wahl.finish, hintergrundId: null });
    } else if ("hintergrundId" in wahl) {
      if (!UUID.test(wahl.hintergrundId)) return { fehler: "Unbekannter Hintergrund." };
      await setzeWallpaper(id, { hintergrundId: wahl.hintergrundId });
    } else {
      await setzeWallpaper(id, { hintergrundId: null });
    }
  } catch (e) {
    return { fehler: e instanceof Error ? e.message : "Wallpaper konnte nicht gespeichert werden." };
  }
  revalidatePath(`/visitenkarten/karte/${id}`);
  return { ok: "Wallpaper gespeichert." };
}

/** Nach dem Hochladen im Browser: Bild in die Bibliothek aufnehmen und für die Karte wählen. */
export async function hintergrundAction(karteId: string, name: string, pfad: string): Promise<FormState> {
  try {
    const admin = await requireAdmin();
    if (!/^hintergruende\/[0-9a-f-]{36}\.jpg$/i.test(pfad)) return { fehler: "Ungültiger Dateipfad." };
    const titel = name.trim().replace(/\s+/g, " ").slice(0, 80) || "Hintergrund";
    const hid = await legeHintergrundAn(titel, pfad, admin.id ?? null);
    await setzeWallpaper(karteId, { hintergrundId: hid });
  } catch (e) {
    return { fehler: e instanceof Error ? e.message : "Hintergrund konnte nicht gespeichert werden." };
  }
  revalidatePath(`/visitenkarten/karte/${karteId}`);
  return { ok: "Hintergrund in die Bibliothek aufgenommen und gewählt." };
}

export async function hintergrundLoeschenAction(karteId: string, hintergrundId: string): Promise<FormState> {
  try {
    await requireAdmin();
    if (!UUID.test(hintergrundId)) return { fehler: "Unbekannter Hintergrund." };
    await loescheHintergrund(hintergrundId);
  } catch (e) {
    return { fehler: e instanceof Error ? e.message : "Hintergrund konnte nicht gelöscht werden." };
  }
  revalidatePath(`/visitenkarten/karte/${karteId}`);
  return { ok: "Hintergrund gelöscht." };
}
