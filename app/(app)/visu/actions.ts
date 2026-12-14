"use server";

import { revalidatePath } from "next/cache";
import { requireAppAccess } from "@/lib/auth/app-access";
import {
  aendereProjekt, ansichtFuerSchreiben, benenneAnsicht, bestaetigeAnsicht, erzeugeUploadZiele, findeKommission,
  legeProjektAn, loescheAnsicht, projektFuerSchreiben, schreibeLog, type UploadZiel,
} from "@/lib/data/visu";
import { ladeEinstellungen } from "@/lib/data/visu-einstellungen";
import { ladeAllePresets } from "@/lib/data/visu-presets";
import { aktuelleFassungen, neuesteFassung } from "@/lib/visu/presets";
import { aktiveModelle } from "@/lib/visu/einstellungen";
import { istUuid, normalisiereKommission } from "@/lib/visu/pfade";

/** Server Actions der App Visu (Projekt, Upload, Ansichten). Jede prüft den App-Zugang selbst. */

export type Ergebnis<T = undefined> = { ok: true; daten: T; message?: string } | { ok: false; error: string; fieldErrors?: Record<string, string> };

const fehler = (e: unknown): { ok: false; error: string } => ({ ok: false, error: e instanceof Error ? e.message : "Unbekannter Fehler." });
const MAX_ANSICHTEN_JE_UPLOAD = 60;

export async function kommissionNachschlagenAction(nr: string): Promise<Ergebnis<{ kunde: string; projekt: string } | null>> {
  await requireAppAccess("visu");
  const k = normalisiereKommission(nr);
  if (!k.ok || !k.nr) return { ok: false, error: "Die Kommissionsnummer hat 6 Ziffern." };
  try {
    const treffer = await findeKommission(k.nr);
    return { ok: true, daten: treffer ? { kunde: treffer.kunde, projekt: treffer.projekt } : null };
  } catch (e) {
    return fehler(e);
  }
}

type ProjektEingabe = { titel: string; kommission_nr: string; notiz: string };

async function pruefeProjektEingabe(e: ProjektEingabe): Promise<{ ok: false; error: string; fieldErrors: Record<string, string> } | { ok: true; titel: string; nr: string | null; kunde: string | null; notiz: string | null }> {
  const f: Record<string, string> = {};
  const titel = String(e.titel ?? "").trim();
  if (!titel) f.titel = "Bitte einen Titel angeben.";
  else if (titel.length > 120) f.titel = "Höchstens 120 Zeichen.";
  const k = normalisiereKommission(e.kommission_nr);
  let kunde: string | null = null;
  if (!k.ok) f.kommission_nr = "Die Kommissionsnummer hat 6 Ziffern (oder leer lassen).";
  else if (k.nr) {
    const treffer = await findeKommission(k.nr);
    if (!treffer) f.kommission_nr = `Kommission ${k.nr} gibt es nicht.`;
    else kunde = treffer.kunde || null;
  }
  const notiz = String(e.notiz ?? "").trim().slice(0, 2000) || null;
  if (Object.keys(f).length) return { ok: false, error: "Bitte die markierten Felder prüfen.", fieldErrors: f };
  return { ok: true, titel, nr: k.ok ? k.nr : null, kunde, notiz };
}

/** Neues Projekt mit den Standard-Presets und -Modellen aus den Einstellungen. */
export async function projektAnlegenAction(e: ProjektEingabe): Promise<Ergebnis<{ id: string }>> {
  const ctx = await requireAppAccess("visu");
  try {
    const p = await pruefeProjektEingabe(e);
    if (!p.ok) return p;
    const [{ einstellungen }, { presets }] = await Promise.all([ladeEinstellungen(), ladeAllePresets()]);
    const aktiv = aktuelleFassungen(presets).filter((x) => x.aktiv);
    const waehle = (kat: "boden" | "wand" | "licht") => {
      const standard = neuesteFassung(presets, einstellungen.standard_presets[kat]);
      return (standard?.aktiv ? standard : aktiv.find((x) => x.kategorie === kat))?.id ?? null;
    };
    const aktiveKeys = new Set(aktiveModelle(einstellungen).map((m) => m.key));
    const projekt = await legeProjektAn({
      titel: p.titel, kommission_nr: p.nr, kunde: p.kunde, notiz: p.notiz,
      presets: { boden_id: waehle("boden"), wand_id: waehle("wand"), licht_id: waehle("licht") },
      modelle: einstellungen.standard_modelle.filter((k) => aktiveKeys.has(k)),
    }, ctx.employee?.id ?? null);
    revalidatePath("/visu");
    return { ok: true, daten: { id: projekt.id } };
  } catch (err) {
    return fehler(err);
  }
}

export async function projektAendernAction(id: string, e: ProjektEingabe): Promise<Ergebnis> {
  await requireAppAccess("visu");
  try {
    const projekt = await projektFuerSchreiben(id);
    if (!projekt) return { ok: false, error: "Dieses Projekt gibt es nicht mehr." };
    if (projekt.status === "archiviert") return { ok: false, error: "Archivierte Projekte lassen sich nicht ändern." };
    const p = await pruefeProjektEingabe(e);
    if (!p.ok) return p;
    await aendereProjekt(id, { titel: p.titel, kommission_nr: p.nr, kunde: p.kunde, notiz: p.notiz });
    revalidatePath(`/visu/projekt/${id}`);
    revalidatePath("/visu");
    return { ok: true, daten: undefined, message: "Gespeichert." };
  } catch (err) {
    return fehler(err);
  }
}

/** Signed Upload URLs für `anzahl` neue Ansichten. */
export async function uploadVorbereitenAction(projektId: string, anzahl: number): Promise<Ergebnis<UploadZiel[]>> {
  await requireAppAccess("visu");
  if (!Number.isInteger(anzahl) || anzahl < 1 || anzahl > MAX_ANSICHTEN_JE_UPLOAD) return { ok: false, error: `Höchstens ${MAX_ANSICHTEN_JE_UPLOAD} Ansichten auf einmal.` };
  try {
    const projekt = await projektFuerSchreiben(projektId);
    if (!projekt) return { ok: false, error: "Dieses Projekt gibt es nicht mehr." };
    if (projekt.status === "archiviert") return { ok: false, error: "Archivierte Projekte lassen sich nicht ändern." };
    return { ok: true, daten: await erzeugeUploadZiele(projekt.id, anzahl) };
  } catch (err) {
    return fehler(err);
  }
}

export type AnsichtMeta = { ansichtId: string; name: string; quelleDateiname: string | null; breite: number; hoehe: number };

/** Nach dem Upload: Ansicht anlegen (nur wenn das Original im Speicher liegt). */
export async function ansichtBestaetigenAction(projektId: string, a: AnsichtMeta): Promise<Ergebnis> {
  await requireAppAccess("visu");
  const name = String(a?.name ?? "").trim().slice(0, 120);
  if (!istUuid(a?.ansichtId) || !name) return { ok: false, error: "Ungültige Ansicht." };
  const breite = Math.round(Number(a.breite)), hoehe = Math.round(Number(a.hoehe));
  if (!(breite > 0 && hoehe > 0 && breite <= 30000 && hoehe <= 30000)) return { ok: false, error: "Ungültige Bildgröße." };
  try {
    const projekt = await projektFuerSchreiben(projektId);
    if (!projekt) return { ok: false, error: "Dieses Projekt gibt es nicht mehr." };
    await bestaetigeAnsicht(projekt.id, { ansichtId: a.ansichtId, name, quelleDateiname: a.quelleDateiname ? String(a.quelleDateiname).slice(0, 255) : null, breite, hoehe });
    revalidatePath(`/visu/projekt/${projekt.id}`);
    return { ok: true, daten: undefined };
  } catch (err) {
    return fehler(err);
  }
}

export async function ansichtUmbenennenAction(ansichtId: string, name: string): Promise<Ergebnis> {
  await requireAppAccess("visu");
  const neu = String(name ?? "").trim();
  if (!neu) return { ok: false, error: "Bitte einen Namen angeben." };
  if (neu.length > 120) return { ok: false, error: "Höchstens 120 Zeichen." };
  try {
    const a = await ansichtFuerSchreiben(ansichtId);
    if (!a) return { ok: false, error: "Diese Ansicht gibt es nicht mehr." };
    await benenneAnsicht(a, neu);
    revalidatePath(`/visu/projekt/${a.projekt_id}`);
    return { ok: true, daten: undefined };
  } catch (err) {
    return fehler(err);
  }
}

/** Ansicht samt Dateien löschen (protokolliert). Freigegebene Ansichten nur durch CEO/Admin. */
export async function ansichtLoeschenAction(ansichtId: string): Promise<Ergebnis> {
  const ctx = await requireAppAccess("visu");
  try {
    const a = await ansichtFuerSchreiben(ansichtId);
    if (!a) return { ok: true, daten: undefined };
    if (a.freigegebene_version_id && !ctx.isFinance) return { ok: false, error: "Diese Ansicht hat eine freigegebene Version. Löschen nur durch CEO/Admin." };
    const { dateien, bytes } = await loescheAnsicht(a);
    await schreibeLog({
      aktion: "geloescht", projektId: a.projekt_id, details: { ansicht_id: a.id, name: a.name },
      nutzerId: ctx.employee?.id ?? null, nutzerName: ctx.employee?.name || ctx.email || "unbekannt", anzahl: dateien, bytes,
    });
    revalidatePath(`/visu/projekt/${a.projekt_id}`);
    return { ok: true, daten: undefined };
  } catch (err) {
    return fehler(err);
  }
}
