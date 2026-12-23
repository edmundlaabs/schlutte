"use server";

import { revalidatePath } from "next/cache";
import * as db from "@/lib/data/wochenplanung";
import { pruefeTage, WOCHENTAGE } from "@/lib/wochenplanung/arbeitszeit";
import { verlange } from "@/lib/wochenplanung/auth";
import { PlanFehler } from "@/lib/wochenplanung/fehler";
import { darfArbeitszeitenAendern, darfEinstellungenAendern, darfRollenVergeben } from "@/lib/wochenplanung/rechte";
import { istPlanungsrolle } from "@/lib/wochenplanung/typen";

type Result = { ok: true; message?: string } | { ok: false; error: string };

const NUR_LEITUNG = "Das ändert nur die Leitung.";
const NUR_ADMIN = "Das ändern nur CEO und Administratoren.";
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

async function run(fn: () => Promise<string>): Promise<Result> {
  try {
    const message = await fn();
    revalidatePath("/wochenplanung", "layout");
    return { ok: true, message };
  } catch (e) {
    if (e instanceof PlanFehler) return { ok: false, error: e.message };
    console.error("Wochenplanung:", e);
    return { ok: false, error: "Speichern hat nicht geklappt. Bitte erneut versuchen." };
  }
}

const text = (fd: FormData, k: string) => String(fd.get(k) ?? "").trim();
function pflicht(fd: FormData, k: string, name: string): string {
  const v = text(fd, k);
  if (!v) throw new PlanFehler(`Bitte ${name} angeben.`);
  if (v.length > 120) throw new PlanFehler(`${name} ist zu lang.`);
  return v;
}
/** Leer = null, sonst gültige ID. */
function idOderNull(fd: FormData, k: string): string | null {
  const v = text(fd, k);
  if (v && !UUID.test(v)) throw new PlanFehler("Ungültige Auswahl.");
  return v || null;
}
function id(fd: FormData, k: string): string {
  const v = idOderNull(fd, k);
  if (!v) throw new PlanFehler("Ungültige Auswahl.");
  return v;
}
function datum(fd: FormData, k: string): string {
  const v = text(fd, k);
  const d = new Date(`${v}T00:00:00Z`);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(v) || Number.isNaN(d.getTime()) || d.toISOString().slice(0, 10) !== v) {
    throw new PlanFehler("Bitte ein gültiges Datum angeben.");
  }
  return v;
}

export async function rolleSpeichern(fd: FormData): Promise<Result> {
  return run(async () => {
    await verlange(darfRollenVergeben, NUR_ADMIN);
    const rolle = text(fd, "rolle");
    if (rolle && !istPlanungsrolle(rolle)) throw new PlanFehler("Ungültige Rolle.");
    await db.speichereRolle(id(fd, "employeeId"), istPlanungsrolle(rolle) ? rolle : null);
    return "Rolle gespeichert.";
  });
}

export async function personSpeichern(fd: FormData): Promise<Result> {
  return run(async () => {
    await verlange(darfEinstellungenAendern, NUR_LEITUNG);
    await db.speicherePerson(id(fd, "employeeId"), fd.get("eingeplant") === "on", fd.get("nurNotfall") === "on");
    return "Gespeichert.";
  });
}

export async function arbeitszeitSpeichern(fd: FormData): Promise<Result> {
  return run(async () => {
    await verlange(darfArbeitszeitenAendern, NUR_ADMIN);
    const geprueft = pruefeTage(WOCHENTAGE.map((_, i) => {
      const t = i + 1;
      return { wochentag: t, von: text(fd, `von${t}`), bis: text(fd, `bis${t}`), pauseAb: text(fd, `pauseAb${t}`), pauseMin: text(fd, `pauseMin${t}`) };
    }));
    if ("fehler" in geprueft) throw new PlanFehler(geprueft.fehler);
    await db.speichereArbeitszeit(idOderNull(fd, "employeeId"), datum(fd, "gueltigAb"), geprueft.tage);
    return "Arbeitszeit gespeichert.";
  });
}

export async function arbeitszeitLoeschen(employeeId: string | null, gueltigAb: string): Promise<Result> {
  return run(async () => {
    await verlange(darfArbeitszeitenAendern, NUR_ADMIN);
    const fd = new FormData();
    fd.set("e", employeeId ?? "");
    fd.set("d", String(gueltigAb));
    await db.loescheArbeitszeit(idOderNull(fd, "e"), datum(fd, "d"));
    return "Arbeitszeit gelöscht.";
  });
}

export async function kostenstelleSpeichern(fd: FormData): Promise<Result> {
  return run(async () => {
    await verlange(darfEinstellungenAendern, NUR_LEITUNG);
    const nummer = pflicht(fd, "nummer", "Nummer");
    if (!/^\d+$/.test(nummer)) throw new PlanFehler("Die Nummer besteht nur aus Ziffern, wie in Profacto.");
    await db.speichereEintrag("plan_kostenstellen", idOderNull(fd, "id"), {
      nummer, bezeichnung: text(fd, "bezeichnung") || null, aktiv: fd.get("aktiv") === "on",
    });
    return "Kostenstelle gespeichert.";
  });
}

export async function arbeitsgangSpeichern(fd: FormData): Promise<Result> {
  return run(async () => {
    await verlange(darfEinstellungenAendern, NUR_LEITUNG);
    await db.speichereEintrag("plan_arbeitsgaenge", idOderNull(fd, "id"), {
      name: pflicht(fd, "name", "Name"),
      kostenstelle_id: idOderNull(fd, "kostenstelleId"),
      zuordnung_bestaetigt: fd.get("bestaetigt") === "on",
      qualifikation_id: idOderNull(fd, "qualifikationId"),
      qualifikation_komplex_id: idOderNull(fd, "qualifikationKomplexId"),
      aktiv: fd.get("aktiv") === "on",
    });
    return "Arbeitsgang gespeichert.";
  });
}

export async function ressourceSpeichern(fd: FormData): Promise<Result> {
  return run(async () => {
    await verlange(darfEinstellungenAendern, NUR_LEITUNG);
    const art = text(fd, "art");
    const werk = text(fd, "werk");
    if (!["maschine", "fahrzeug"].includes(art) || !["", "1", "2"].includes(werk)) throw new PlanFehler("Ungültige Auswahl.");
    await db.speichereEintrag("plan_ressourcen", idOderNull(fd, "id"), {
      name: pflicht(fd, "name", "Name"), art, werk: werk ? Number(werk) : null, aktiv: fd.get("aktiv") === "on",
    });
    return "Gespeichert.";
  });
}

export async function qualifikationSpeichern(fd: FormData): Promise<Result> {
  return run(async () => {
    await verlange(darfEinstellungenAendern, NUR_LEITUNG);
    await db.speichereEintrag("plan_qualifikationen", idOderNull(fd, "id"), {
      name: pflicht(fd, "name", "Name"), aktiv: fd.get("aktiv") === "on",
    });
    return "Qualifikation gespeichert.";
  });
}

export async function stufeSpeichern(employeeId: string, qualifikationId: string, stufe: number): Promise<Result> {
  return run(async () => {
    await verlange(darfEinstellungenAendern, NUR_LEITUNG);
    if (!UUID.test(employeeId) || !UUID.test(qualifikationId) || !Number.isInteger(stufe) || stufe < 0 || stufe > 4) {
      throw new PlanFehler("Ungültige Auswahl.");
    }
    await db.speichereStufe(employeeId, qualifikationId, stufe);
    return "Gespeichert.";
  });
}
