"use server";

import { behebenFehlt, istBehebungFotoPfad } from "@/lib/abnahme/behebung";
import { datumPlausibel } from "@/lib/abnahme/datum-eingabe";
import { revalidatePath } from "next/cache";
import { requireAppAccess } from "@/lib/auth/app-access";
import { createCommission } from "@/lib/data/commissions";
import { findKommission, insertProtokoll, ladeProtokollDoc, searchKommissionen, type KommissionTreffer } from "@/lib/data/abnahme";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { getActiveEmployees } from "@/lib/data/employees";
import { ermittleKette, loescheKette, loescheRegiebericht } from "@/lib/data/abnahme-loeschen";
import { versendeDokument } from "@/lib/abnahme/versand-server";
import { erzeugeNachtrag } from "@/lib/abnahme/nachtrag";
import type { ProtokollDoc, Quelle } from "@/lib/abnahme/types";
import type { KommissionModus, KundeKommission } from "@/lib/abnahme/kommission";
import { validiereNeuesProtokoll } from "@/lib/abnahme/validate";
import { zuQuelle } from "@/lib/abnahme/mapping";
import { parseEmails } from "@/lib/abnahme/emails";
import { wunschFotoPfade } from "@/lib/abnahme/kundenwunsch";
import { PDF_NEU_GRUND, historieZeilen, istNeuerPdfPfad } from "@/lib/abnahme/pdf-neu";
import { ladeBehebung } from "@/lib/data/abnahme-behebung";
import { erzeugeZweiteAbnahme } from "@/lib/abnahme/folge";
import { wunschFuerUebernahme } from "@/lib/abnahme/nachtraege";
import { sendeErneut, weiseZu, type ZuweisungErgebnis } from "@/lib/abnahme/zuweisung";
import { zuweisungDeps } from "@/lib/data/abnahme-zuweisung";
import { ladeGerdaVorschau, uebertrageInGerda, type GerdaVorschauAnsicht } from "@/lib/data/abnahme-gerda";

export type AbnahmeResult<T = undefined> = { ok: true; data: T } | { ok: false; error: string };

export async function findeKommissionAction(nr: string): Promise<KommissionTreffer | null> {
  await requireAppAccess("abnahme");
  return findKommission(nr);
}

/** Durchführender Mitarbeiter: der im Protokoll gewählte (muss ein aktiver Mitarbeiter sein), sonst der angemeldete. */
async function waehleMitarbeiter(
  doc: Pick<ProtokollDoc, "mitarbeiterId">,
  ich: { id?: string | null; name?: string | null } | null | undefined
): Promise<{ mitarbeiterId: string | null; mitarbeiterName: string }> {
  if (doc.mitarbeiterId && doc.mitarbeiterId !== ich?.id) {
    const e = (await getActiveEmployees()).find((x) => x.id === doc.mitarbeiterId && x.is_active !== false);
    if (e) return { mitarbeiterId: e.id as string, mitarbeiterName: e.name };
  }
  return { mitarbeiterId: ich?.id ?? null, mitarbeiterName: ich?.name ?? "" };
}

export async function sucheKommissionenAction(q: string): Promise<KommissionTreffer[]> {
  await requireAppAccess("abnahme");
  try {
    return await searchKommissionen(q);
  } catch (e) {
    console.error("Kommissionssuche:", e);
    return [];
  }
}

/**
 * Legt ein Protokoll an (Profacto-Import, manuell oder aus Vorlage).
 * Kommission: „bestehend“ (wird serverseitig nachgeschlagen), „neu“ (wird hier angelegt, Nummer muss frei sein)
 * oder „ohne“ (Kleinauftrag, keine Zeile in commissions). Kundenname ist immer Pflicht.
 */
export async function legeProtokollAn(
  doc: ProtokollDoc,
  optionen: { kommission: KommissionModus; quelle: Quelle }
): Promise<AbnahmeResult<{ id: string }>> {
  try {
    const ctx = await requireAppAccess("abnahme");
    const modus = optionen.kommission;
    const nr = modus === "ohne" ? "" : doc.kommissionNr.trim();
    const kunde = doc.kunde.trim();
    const kk: KundeKommission = { modus, commissionId: doc.commissionId, nr, kunde, projekt: doc.projekt };
    const probleme = validiereNeuesProtokoll(doc, kk, { struktur: optionen.quelle !== "manuell" });
    if (probleme.length) return { ok: false, error: probleme.join(" ") };

    let commissionId: string | null = null;
    if (modus === "bestehend") {
      const treffer = await findKommission(nr);
      if (!treffer) return { ok: false, error: `Kommission ${nr} existiert nicht (mehr). Bitte neu auswählen oder anlegen.` };
      commissionId = treffer.id;
    } else if (modus === "neu") {
      if (await findKommission(nr)) {
        return { ok: false, error: `Kommission ${nr} gibt es schon. Bitte aus der Suche auswählen.` };
      }
      const angelegt = await createCommission({
        no: nr,
        client: kunde,
        project: doc.projekt,
        owner: ctx.employee?.initials ?? undefined,
      });
      commissionId = (await findKommission(angelegt.no))?.id ?? null;
    }

    // Kunden-E-Mail aus der Kommission: noch leer → Adresse(n) des letzten Protokolls derselben Kommission übernehmen.
    let kundeEmail = doc.kundeEmail;
    if (!kundeEmail.trim() && nr) {
      const supabase = await createClient();
      const frueher = await supabase.from("abnahme_protokolle").select("kunde_email").eq("kommission_nr", nr).not("kunde_email", "is", null).order("created_at", { ascending: false }).limit(1).maybeSingle();
      kundeEmail = (frueher.data?.kunde_email as string | null) ?? "";
    }
    const sauber: ProtokollDoc = {
      ...doc,
      kundeEmail,
      commissionId,
      kommissionNr: nr,
      kunde,
      quelle: zuQuelle(optionen.quelle),
      status: "bereit",
      version: 1,
      parentId: null,
      ...(await waehleMitarbeiter(doc, ctx.employee)),
      maengel: [],
      fotos: [],
      unterschriften: [],
      abgeschlossenAt: null,
      pdfPath: null,
      rev: 0,
    };
    await insertProtokoll(sauber);
    revalidatePath("/abnahme");
    return { ok: true, data: { id: sauber.id } };
  } catch (e) {
    console.error("Abnahme anlegen:", e);
    return { ok: false, error: e instanceof Error ? e.message : "Unbekannter Fehler." };
  }
}

/**
 * Einem Protokoll ohne Kommission nachträglich eine Kommission zuordnen (bestehend oder neu anlegen).
 * Nur online, nur solange das Protokoll nicht abgeschlossen ist. Die Version (rev) wird erhöht: Ein Tablet mit
 * älterem Stand sieht die Änderung beim nächsten Sync im Abgleich. Kunde und Projekt des Protokolls bleiben.
 */
export async function ordneKommissionZu(
  id: string,
  auswahl: { modus: "bestehend" | "neu"; nr: string }
): Promise<AbnahmeResult<{ nr: string }>> {
  try {
    const ctx = await requireAppAccess("abnahme");
    const supabase = await createClient();
    const cur = await supabase
      .from("abnahme_protokolle")
      .select("id,status,kommission_nr,kunde,projekt,rev")
      .eq("id", id)
      .maybeSingle();
    if (cur.error || !cur.data) return { ok: false, error: "Protokoll nicht gefunden." };
    if (cur.data.status === "abgeschlossen") return { ok: false, error: "Abgeschlossene Protokolle lassen sich nicht mehr ändern. Nachtrag nutzen." };
    if (cur.data.kommission_nr) return { ok: false, error: "Das Protokoll hat bereits eine Kommission." };
    const nr = auswahl.nr.trim();
    if (!nr) return { ok: false, error: "Kommissionsnummer fehlt." };

    let commissionId: string | null = null;
    if (auswahl.modus === "bestehend") {
      const t = await findKommission(nr);
      if (!t) return { ok: false, error: `Kommission ${nr} existiert nicht.` };
      commissionId = t.id;
    } else {
      if (await findKommission(nr)) return { ok: false, error: `Kommission ${nr} gibt es schon. Bitte aus der Suche auswählen.` };
      const angelegt = await createCommission({
        no: nr,
        client: String(cur.data.kunde ?? ""),
        project: String(cur.data.projekt ?? ""),
        owner: ctx.employee?.initials ?? undefined,
      });
      commissionId = (await findKommission(angelegt.no))?.id ?? null;
    }
    const up = await supabase.from("abnahme_protokolle").update({ kommission_nr: nr, commission_id: commissionId, rev: Number(cur.data.rev ?? 0) + 1 }).eq("id", id);
    if (up.error) return { ok: false, error: up.error.message };
    revalidatePath(`/abnahme/protokoll/${id}`);
    revalidatePath("/abnahme");
    return { ok: true, data: { nr } };
  } catch (e) {
    console.error("Kommission zuordnen:", e);
    return { ok: false, error: e instanceof Error ? e.message : "Zuordnen fehlgeschlagen." };
  }
}

/** Durchführenden Mitarbeiter eines nicht abgeschlossenen Protokolls ändern (Detailseite, online). */
/**
 * 1.17.0: Protokoll einem Mitarbeiter zuweisen (nur nicht abgeschlossene). Erst speichern (rev + 1), dann Mail an den
 * neuen Mitarbeiter (Absender MAIL_FROM_UPDATES, Reply-To = wer zuweist). Keine Mail an sich selbst; der bisherige
 * Mitarbeiter wird nicht informiert. Ablauf und Regeln: lib/abnahme/zuweisung.ts.
 */
export async function weiseProtokollZuAction(id: string, employeeId: string, notiz: string): Promise<AbnahmeResult<ZuweisungErgebnis>> {
  try {
    const ctx = await requireAppAccess("abnahme");
    const r = await weiseZu({ protokollId: id, employeeId, notiz }, await zuweisungDeps(ctx));
    if (r.ok) revalidatePath(`/abnahme/protokoll/${id}`);
    return r;
  } catch (err) {
    return { ok: false, error: err instanceof Error ? err.message : "Zuweisen fehlgeschlagen." };
  }
}

/** 1.17.0: Benachrichtigung an den aktuell zugewiesenen Mitarbeiter erneut senden (mit der zuletzt gespeicherten Notiz). */
export async function sendeZuweisungErneutAction(id: string): Promise<AbnahmeResult<ZuweisungErgebnis>> {
  try {
    const ctx = await requireAppAccess("abnahme");
    const r = await sendeErneut(id, await zuweisungDeps(ctx));
    revalidatePath(`/abnahme/protokoll/${id}`);
    return r;
  } catch (err) {
    return { ok: false, error: err instanceof Error ? err.message : "Senden fehlgeschlagen." };
  }
}

/** Versand aus der Ablage am PC (das PDF liegt bereits im Storage). */
export async function sendeAction(typ: "abnahme" | "regie", id: string, an: string, kopie: string): Promise<AbnahmeResult> {
  try {
    const ctx = await requireAppAccess("abnahme");
    // Mehrere Empfänger (kommagetrennt): je Adresse ein Versand und ein Eintrag im Versandprotokoll.
    const adressen = parseEmails(an);
    if (adressen.length === 0) return { ok: false, error: "Bitte eine gültige E-Mail-Adresse angeben." };
    const fehler: string[] = [];
    for (const a of adressen) {
      const r = await versendeDokument({ typ, id, an: a, kopie, ausgeloestVon: ctx.employee?.id ?? null });
      if (!r.ok) fehler.push(`${a}: ${r.error}`);
    }
    revalidatePath(typ === "abnahme" ? `/abnahme/protokoll/${id}` : `/abnahme/regie/ansicht/${id}`);
    return fehler.length ? { ok: false, error: fehler.join(" · ") } : { ok: true, data: undefined };
  } catch (e) {
    return { ok: false, error: e instanceof Error ? e.message : "Versand fehlgeschlagen." };
  }
}

/**
 * Offene Mängel als erledigt markieren = Nachtrag: neue Version des Protokolls (die alte bleibt erhalten).
 * Der Nachtrag wird danach auf dem Tablet geladen, unterschrieben und abgeschlossen.
 */
export async function legeNachtragAn(id: string, erledigteMangelIds: string[]): Promise<AbnahmeResult<{ id: string }>> {
  try {
    await requireAppAccess("abnahme");
    const alt = await ladeProtokollDoc(id);
    if (!alt) return { ok: false, error: "Protokoll nicht gefunden." };
    if (alt.status !== "abgeschlossen") return { ok: false, error: "Nur abgeschlossene Protokolle erhalten einen Nachtrag." };
    if (erledigteMangelIds.length === 0) return { ok: false, error: "Bitte mindestens einen Mangel als erledigt wählen." };
    const supabase = await createClient();
    const kind = await supabase.from("abnahme_protokolle").select("id").eq("parent_id", id).neq("status", "abgeschlossen").maybeSingle();
    if (kind.data) return { ok: false, error: "Es gibt bereits einen offenen Nachtrag zu diesem Protokoll." };
    const neu = erzeugeNachtrag(alt, erledigteMangelIds, crypto.randomUUID());
    await insertProtokoll({ ...neu, mitarbeiterId: alt.mitarbeiterId });
    revalidatePath("/abnahme");
    return { ok: true, data: { id: neu.id } };
  } catch (e) {
    return { ok: false, error: e instanceof Error ? e.message : "Nachtrag fehlgeschlagen." };
  }
}

/**
 * Abnahmeprotokoll löschen (inkl. Nachträge, Original-PDF, Fotos, Unterschriften, PDF, Versandprotokoll).
 * Nicht abgeschlossene Protokolle (z. B. falscher Import) darf jeder mit Zugang löschen,
 * abgeschlossene (unterschriebene) nur CEO und Admin.
 */
export async function loescheProtokollAction(id: string): Promise<AbnahmeResult<{ geloescht: number }>> {
  try {
    const ctx = await requireAppAccess("abnahme");
    const supabase = await createClient();
    const sichtbar = await supabase.from("abnahme_protokolle").select("id").eq("id", id).maybeSingle();
    if (!sichtbar.data) return { ok: false, error: "Protokoll nicht gefunden." };
    const kette = await ermittleKette(id);
    if (kette.length === 0) return { ok: false, error: "Protokoll nicht gefunden." };
    if (kette.some((k) => k.status === "abgeschlossen") && !ctx.isFinance) {
      return { ok: false, error: "Abgeschlossene (unterschriebene) Protokolle dürfen nur CEO und Administratoren löschen." };
    }
    const r = await loescheKette(kette);
    console.info(`Abnahme: ${r.geloescht} Protokoll(e) gelöscht (Start ${id}) von ${ctx.employee?.id ?? ctx.userId}`);
    revalidatePath("/abnahme");
    return { ok: true, data: { geloescht: r.geloescht } };
  } catch (e) {
    console.error("Abnahme löschen:", e);
    return { ok: false, error: e instanceof Error ? e.message : "Löschen fehlgeschlagen." };
  }
}

/**
 * Regiebericht löschen (inkl. Zeilen, Unterschrift, PDF, Versandprotokoll, archivierte Stände).
 * Nicht abgeschlossene Berichte darf jeder mit Zugang löschen, abgeschlossene nur CEO und Admin.
 */
export async function loescheRegieAction(id: string): Promise<AbnahmeResult> {
  try {
    const ctx = await requireAppAccess("abnahme");
    const supabase = await createClient();
    const r = await supabase.from("abnahme_regieberichte").select("id,status").eq("id", id).maybeSingle();
    if (!r.data) return { ok: false, error: "Regiebericht nicht gefunden." };
    if (r.data.status === "abgeschlossen" && !ctx.isFinance) {
      return { ok: false, error: "Abgeschlossene Regieberichte dürfen nur CEO und Administratoren löschen." };
    }
    await loescheRegiebericht(id);
    console.info(`Abnahme: Regiebericht ${id} gelöscht von ${ctx.employee?.id ?? ctx.userId}`);
    revalidatePath("/abnahme");
    return { ok: true, data: undefined };
  } catch (e) {
    console.error("Regiebericht löschen:", e);
    return { ok: false, error: e instanceof Error ? e.message : "Löschen fehlgeschlagen." };
  }
}

export type ProtokollKopf = { kunde: string; projekt: string; titel: string; ort: string; sprache: "de" | "en"; kundeEmail: string; kopieEmail: string; bemerkung: string };
export type RegieKopf = { kunde: string; name: string; strasse: string; ort: string; telefon: string; datum: string; beschreibung: string; sprache: "de" | "en"; kundeEmail: string; kopieEmail: string };

const leer = (s: string): string | null => (s.trim() === "" ? null : s.trim());

/** Kopfdaten eines nicht abgeschlossenen Protokolls ändern (online). Erhöht die Version: Tablets gleichen beim nächsten Sync ab. */
export async function aendereProtokollKopf(id: string, k: ProtokollKopf): Promise<AbnahmeResult> {
  try {
    await requireAppAccess("abnahme");
    if (!k.kunde.trim()) return { ok: false, error: "Der Kundenname ist Pflicht." };
    const supabase = await createClient();
    const cur = await supabase.from("abnahme_protokolle").select("id,status,rev").eq("id", id).maybeSingle();
    if (cur.error || !cur.data) return { ok: false, error: "Protokoll nicht gefunden." };
    if (cur.data.status === "abgeschlossen") return { ok: false, error: "Abgeschlossene Protokolle lassen sich nicht mehr ändern. Nachtrag nutzen." };
    const up = await supabase.from("abnahme_protokolle").update({
      kunde: k.kunde.trim(), projekt: leer(k.projekt), titel: leer(k.titel), ort: leer(k.ort), sprache: k.sprache === "en" ? "en" : "de",
      kunde_email: leer(k.kundeEmail), kopie_email: leer(k.kopieEmail), bemerkung: leer(k.bemerkung), rev: Number(cur.data.rev ?? 0) + 1,
    }).eq("id", id);
    if (up.error) return { ok: false, error: up.error.message };
    revalidatePath(`/abnahme/protokoll/${id}`);
    revalidatePath("/abnahme");
    return { ok: true, data: undefined };
  } catch (e) {
    return { ok: false, error: e instanceof Error ? e.message : "Ändern fehlgeschlagen." };
  }
}

/** Kopfdaten eines nicht abgeschlossenen Regieberichts ändern (online). */
export async function aendereRegieKopf(id: string, k: RegieKopf): Promise<AbnahmeResult> {
  try {
    await requireAppAccess("abnahme");
    if (!k.kunde.trim()) return { ok: false, error: "Der Kundenname ist Pflicht." };
    if (!/^\d{4}-\d{2}-\d{2}$/.test(k.datum)) return { ok: false, error: "Bitte ein gültiges Datum angeben." };
    const supabase = await createClient();
    const cur = await supabase.from("abnahme_regieberichte").select("id,status,rev").eq("id", id).maybeSingle();
    if (cur.error || !cur.data) return { ok: false, error: "Regiebericht nicht gefunden." };
    if (cur.data.status === "abgeschlossen") return { ok: false, error: "Abgeschlossene Regieberichte lassen sich nicht mehr ändern." };
    const up = await supabase.from("abnahme_regieberichte").update({
      kunde: k.kunde.trim(), name: leer(k.name), strasse: leer(k.strasse), ort: leer(k.ort), telefon: leer(k.telefon), datum: k.datum,
      beschreibung: leer(k.beschreibung), sprache: k.sprache === "en" ? "en" : "de", kunde_email: leer(k.kundeEmail), kopie_email: leer(k.kopieEmail),
      rev: Number(cur.data.rev ?? 0) + 1,
    }).eq("id", id);
    if (up.error) return { ok: false, error: up.error.message };
    revalidatePath(`/abnahme/regie/ansicht/${id}`);
    revalidatePath("/abnahme");
    return { ok: true, data: undefined };
  } catch (e) {
    return { ok: false, error: e instanceof Error ? e.message : "Ändern fehlgeschlagen." };
  }
}

// ─── Online-Link (öffentlicher Foto-Link) und PDF neu erzeugen – nur CEO/Admin ───────────────────────────────────

import { createClient as createServerSupabase } from "@/lib/supabase/server";
import { erzeugePublicToken } from "@/lib/abnahme/public-token";

async function nurFinance(): Promise<{ ctx: Awaited<ReturnType<typeof requireAppAccess>> } | { fehler: string }> {
  const ctx = await requireAppAccess("abnahme");
  if (!ctx.isFinance) return { fehler: "Nur CEO und Administratoren dürfen den Online-Link verwalten." };
  return { ctx };
}

async function abgeschlossenesProtokoll(id: string) {
  const supabase = await createServerSupabase();
  const r = await supabase.from("abnahme_protokolle").select("id,status,public_token,public_aktiv,pdf_path,pdf_mail_path").eq("id", id).maybeSingle();
  if (r.error || !r.data) return { supabase, p: null as null };
  return { supabase, p: r.data };
}

/** Link ein- oder ausschalten (Token bleibt, die Seite zeigt bei „aus“ eine neutrale 404). */
export async function linkAktivSetzenAction(id: string, aktiv: boolean): Promise<AbnahmeResult> {
  try {
    const g = await nurFinance();
    if ("fehler" in g) return { ok: false, error: g.fehler };
    const { supabase, p } = await abgeschlossenesProtokoll(id);
    if (!p) return { ok: false, error: "Protokoll nicht gefunden." };
    if (p.status !== "abgeschlossen") return { ok: false, error: "Der Online-Link gilt nur für abgeschlossene Protokolle." };
    if (!p.public_token) return { ok: false, error: "Es gibt noch keinen Link. Bitte „PDF neu erzeugen“ verwenden." };
    const up = await supabase.from("abnahme_protokolle").update({ public_aktiv: aktiv, public_widerrufen_at: aktiv ? null : new Date().toISOString() }).eq("id", id);
    if (up.error) return { ok: false, error: up.error.message };
    revalidatePath(`/abnahme/protokoll/${id}`);
    return { ok: true, data: undefined };
  } catch (e) {
    return { ok: false, error: e instanceof Error ? e.message : "Ändern fehlgeschlagen." };
  }
}

/** Neuer Token: der alte Link (und der QR im alten PDF) wird ungültig. Danach „PDF neu erzeugen“. */
export async function neuerLinkAction(id: string): Promise<AbnahmeResult<{ token: string }>> {
  try {
    const g = await nurFinance();
    if ("fehler" in g) return { ok: false, error: g.fehler };
    const { supabase, p } = await abgeschlossenesProtokoll(id);
    if (!p) return { ok: false, error: "Protokoll nicht gefunden." };
    if (p.status !== "abgeschlossen") return { ok: false, error: "Der Online-Link gilt nur für abgeschlossene Protokolle." };
    for (let versuch = 0; versuch < 3; versuch++) {
      const token = erzeugePublicToken();
      const up = await supabase
        .from("abnahme_protokolle")
        .update({ public_token: token, public_aktiv: true, public_erstellt_at: new Date().toISOString(), public_widerrufen_at: null })
        .eq("id", id);
      if (!up.error) {
        revalidatePath(`/abnahme/protokoll/${id}`);
        return { ok: true, data: { token } };
      }
      if (!/duplicate|unique/i.test(up.error.message)) return { ok: false, error: up.error.message };
    }
    return { ok: false, error: "Kein eindeutiger Token gefunden. Bitte erneut versuchen." };
  } catch (e) {
    return { ok: false, error: e instanceof Error ? e.message : "Neuer Link fehlgeschlagen." };
  }
}

/** Schritt 1 von „PDF neu erzeugen“: Token sicherstellen, Serverstand und signierte Bild-URLs liefern. */
export async function bereitePdfNeuAction(id: string): Promise<AbnahmeResult<{ doc: ProtokollDoc; signed: Record<string, string> }>> {
  try {
    const g = await nurFinance();
    if ("fehler" in g) return { ok: false, error: g.fehler };
    const { supabase, p } = await abgeschlossenesProtokoll(id);
    if (!p) return { ok: false, error: "Protokoll nicht gefunden." };
    if (p.status !== "abgeschlossen") return { ok: false, error: "Nur für abgeschlossene Protokolle." };
    if (!p.public_token) {
      for (let versuch = 0; versuch < 3; versuch++) {
        const up = await supabase
          .from("abnahme_protokolle")
          .update({ public_token: erzeugePublicToken(), public_aktiv: true, public_erstellt_at: new Date().toISOString(), public_widerrufen_at: null })
          .eq("id", id);
        if (!up.error) break;
        if (!/duplicate|unique/i.test(up.error.message) || versuch === 2) return { ok: false, error: up.error.message };
      }
    }
    const doc = await ladeProtokollDoc(id);
    if (!doc) return { ok: false, error: "Protokoll konnte nicht gelesen werden." };
    const paths = [
      ...doc.fotos.map((f) => f.path), ...(doc.objektFotos ?? []).map((f) => f.path), ...wunschFotoPfade(doc), ...doc.unterschriften.map((u) => u.bildPath),
    ].filter((x): x is string => Boolean(x));
    const signed: Record<string, string> = {};
    if (paths.length) {
      const res = await supabase.storage.from("abnahme").createSignedUrls(paths, 900);
      for (const e of res.data ?? []) if (e.path && e.signedUrl) signed[e.path] = e.signedUrl;
    }
    return { ok: true, data: { doc, signed } };
  } catch (e) {
    return { ok: false, error: e instanceof Error ? e.message : "Vorbereitung fehlgeschlagen." };
  }
}

/**
 * Schritt 2 von „PDF neu erzeugen“ (1.12.0): Die neuen Fassungen liegen im Storage. `pdf_path` (und `pdf_mail_path`, falls
 * die Mail-Fassung entstand) werden ersetzt; die bisherigen Dateien bleiben liegen und werden in `abnahme_pdf_historie`
 * vermerkt (Art, Zeitpunkt, Grund, wer). Fehlt die Spalte `art` noch (Migration 1.12.0), wird wie bisher nur die interne
 * Fassung ersetzt und die Mail-Fassung bleibt unverändert.
 */
export async function pdfNeuErsetztAction(
  id: string,
  neu: { intern: string; mail: string | null },
  grund: string = PDF_NEU_GRUND,
  /** 1.27.1: neues Abschlussdatum (ISO), das schon im neuen PDF steht; null/leer = Datum bleibt. */
  datum?: string | null
): Promise<AbnahmeResult<{ mailErsetzt: boolean }>> {
  try {
    const g = await nurFinance();
    if ("fehler" in g) return { ok: false, error: g.fehler };
    if (datum && !datumPlausibel(datum)) return { ok: false, error: "Bitte ein gültiges Datum wählen (nicht in der Zukunft)." };
    if (datum) grund = `${grund} · Datum geändert`;
    if (!istNeuerPdfPfad(id, neu.intern, "intern") || (neu.mail !== null && !istNeuerPdfPfad(id, neu.mail, "mail"))) return { ok: false, error: "Ungültiger Pfad." };
    const { supabase, p } = await abgeschlossenesProtokoll(id);
    if (!p) return { ok: false, error: "Protokoll nicht gefunden." };
    if (p.status !== "abgeschlossen") return { ok: false, error: "Nur für abgeschlossene Protokolle." };
    const liste = await supabase.storage.from("abnahme").list(`protokoll/${id}`, { search: "abnahme-", limit: 1000 });
    const da = new Set((liste.data ?? []).map((f) => `protokoll/${id}/${f.name}`));
    if (liste.error || !da.has(neu.intern) || (neu.mail && !da.has(neu.mail))) return { ok: false, error: "Das neue PDF liegt nicht im Speicher." };

    const alt = { pdfPath: (p.pdf_path as string | null) ?? null, pdfMailPath: (p.pdf_mail_path as string | null) ?? null };
    const von = g.ctx.employee?.id ?? null;
    const text = grund.slice(0, 200) || PDF_NEU_GRUND;
    let mitArt = true;
    let zeilen = historieZeilen(alt, neu, true);
    if (zeilen.length) {
      const h = await supabase.from("abnahme_pdf_historie").insert(zeilen.map((z) => ({ protokoll_id: id, pdf_path: z.pdfPath, art: z.art, grund: text, ersetzt_von: von })));
      if (h.error && /\bart\b/.test(h.error.message)) {
        // Spalte `art` fehlt: Verhalten wie vor 1.12.0 (nur interne Fassung, ohne Art).
        mitArt = false;
        zeilen = historieZeilen(alt, neu, false);
        const h2 = zeilen.length ? await supabase.from("abnahme_pdf_historie").insert(zeilen.map((z) => ({ protokoll_id: id, pdf_path: z.pdfPath, grund: text, ersetzt_von: von }))) : { error: null };
        if (h2.error) return { ok: false, error: `Verlauf: ${h2.error.message}` };
      } else if (h.error) {
        return { ok: false, error: `Verlauf: ${h.error.message}` };
      }
    }
    const mailErsetzt = mitArt && neu.mail !== null;
    const felder = { pdf_path: neu.intern, ...(mailErsetzt ? { pdf_mail_path: neu.mail } : {}) };
    // Der Sperr-Trigger lässt `abgeschlossen_at` bei abgeschlossenen Protokollen für Nutzer nicht zu. Mit Datum deshalb
    // Service-Role (Berechtigung oben über nurFinance geprüft), Pfade und Datum in einem Schritt, nur dieses Protokoll.
    const up = datum
      ? await createAdminClient().from("abnahme_protokolle")
          .update({ ...felder, abgeschlossen_at: datum }).eq("id", id).eq("status", "abgeschlossen")
      : await supabase.from("abnahme_protokolle").update(felder).eq("id", id);
    if (up.error) return { ok: false, error: up.error.message };
    revalidatePath(`/abnahme/protokoll/${id}`);
    return { ok: true, data: { mailErsetzt } };
  } catch (e) {
    return { ok: false, error: e instanceof Error ? e.message : "Ersetzen fehlgeschlagen." };
  }
}

// ─── Behebungsliste und 2. Abnahme (ab 1.9.0) ────────────────────────────────

/** Ordnet einen Punkt der Behebungsliste zu (intern/extern, Firma) oder setzt „behoben“. Das Protokoll selbst bleibt gesperrt. */
export async function aendereBehebungAction(
  protokollId: string,
  punktKey: string,
  patch: { verantwortlich?: "intern" | "extern" | null; firma?: string; behoben?: boolean; behobenAt?: string }
): Promise<AbnahmeResult> {
  try {
    const ctx = await requireAppAccess("abnahme");
    const supabase = await createClient();
    if (patch.behobenAt !== undefined) {
      // 1.26.3: Datum „behoben“ nachträglich anpassen – nur bei Punkten, die schon behoben sind.
      if (!datumPlausibel(patch.behobenAt)) return { ok: false, error: "Bitte ein gültiges Datum wählen (nicht in der Zukunft)." };
      const r = await supabase.from("abnahme_behebung").update({ behoben_at: patch.behobenAt })
        .eq("protokoll_id", protokollId).eq("punkt_key", punktKey).not("behoben_at", "is", null).select("id");
      if (r.error) return { ok: false, error: r.error.message };
      if (!r.data?.length) return { ok: false, error: "Der Punkt ist nicht (mehr) als behoben markiert." };
      revalidatePath(`/abnahme/protokoll/${protokollId}/behebung`);
      return { ok: true, data: undefined };
    }
    const upd: Record<string, unknown> = {};
    if (patch.verantwortlich !== undefined) {
      const v = patch.verantwortlich === "intern" || patch.verantwortlich === "extern" ? patch.verantwortlich : null;
      upd.verantwortlich = v;
      if (v !== "extern") upd.firma = null; // Firma/Gewerk gibt es nur bei „extern“
    }
    if (patch.firma !== undefined && (patch.verantwortlich === undefined || patch.verantwortlich === "extern")) upd.firma = patch.firma.trim() || null;
    if (patch.behoben !== undefined) {
      // Seit 1.12.0: „behoben“ nur mit Nachher-Foto und Mitarbeiter (behebeMitFotosAction). Hier nur noch zurücknehmen.
      if (patch.behoben) return { ok: false, error: "Bitte „behoben“ über den Dialog mit Nachher-Foto setzen." };
      upd.behoben_at = null;
      upd.behoben_von = null;
    }
    void ctx;
    if (Object.keys(upd).length === 0) return { ok: true, data: undefined };
    const r = await supabase.from("abnahme_behebung").update(upd).eq("protokoll_id", protokollId).eq("punkt_key", punktKey).select("id");
    if (r.error) return { ok: false, error: r.error.message };
    if (patch.behoben === false) {
      // Nachher-Fotos bleiben gespeichert (Nachweis), gelten aber als verworfen und werden nicht mehr angezeigt.
      const ids = (r.data ?? []).map((x) => x.id as string);
      if (ids.length) {
        const v = await supabase.from("abnahme_behebung_fotos").update({ verworfen_at: new Date().toISOString() }).in("behebung_id", ids).is("verworfen_at", null);
        if (v.error && !/abnahme_behebung_fotos/.test(v.error.message)) return { ok: false, error: v.error.message };
      }
    }
    revalidatePath(`/abnahme/protokoll/${protokollId}/behebung`);
    revalidatePath("/abnahme");
    return { ok: true, data: undefined };
  } catch (e) {
    return { ok: false, error: e instanceof Error ? e.message : "Speichern fehlgeschlagen." };
  }
}

/** Nachher-Foto, wie es das Gerät nach dem Hochladen meldet. */
export type NachherFotoEingabe = { id: string; path: string; pathThumb: string | null; pathOriginal: string | null; breite: number; hoehe: number; aufgenommenAt: string };

/**
 * Setzt einen Punkt der Mängelliste auf „behoben“ – nur mit mindestens einem Nachher-Foto und „Behoben von“.
 * Idempotent: ein erneuter Versuch (Speichern-Knopf) legt dieselben Fotos nicht doppelt an.
 */
export async function behebeMitFotosAction(
  protokollId: string,
  punktKey: string,
  eingabe: { behobenVon: string; fotos: NachherFotoEingabe[]; behobenAt?: string }
): Promise<AbnahmeResult> {
  try {
    const ctx = await requireAppAccess("abnahme");
    const grund = behebenFehlt(eingabe);
    if (grund) return { ok: false, error: grund };
    // 1.26.3: Datum „behoben“ wählbar (Standard heute); nicht in der Zukunft.
    if (eingabe.behobenAt !== undefined && !datumPlausibel(eingabe.behobenAt)) return { ok: false, error: "Bitte ein gültiges Datum wählen (nicht in der Zukunft)." };
    for (const f of eingabe.fotos) {
      if (!/^[0-9a-f-]{36}$/i.test(f.id) || !f.path || ![f.path, f.pathThumb, f.pathOriginal].every((x) => istBehebungFotoPfad(protokollId, f.id, x))) {
        return { ok: false, error: "Ungültiger Speicherort eines Fotos." };
      }
    }
    const supabase = await createClient();
    const zeile = await supabase.from("abnahme_behebung").select("id").eq("protokoll_id", protokollId).eq("punkt_key", punktKey).maybeSingle();
    if (zeile.error || !zeile.data) return { ok: false, error: zeile.error?.message ?? "Punkt nicht gefunden." };
    const behebungId = zeile.data.id as string;
    const ins = await supabase.from("abnahme_behebung_fotos").upsert(
      eingabe.fotos.map((f) => ({
        id: f.id, behebung_id: behebungId, protokoll_id: protokollId, path: f.path, path_thumb: f.pathThumb, path_original: f.pathOriginal,
        breite: Math.round(f.breite) || null, hoehe: Math.round(f.hoehe) || null, aufgenommen_at: f.aufgenommenAt || new Date().toISOString(),
        created_by: ctx.employee?.id ?? null,
      })),
      { onConflict: "id", ignoreDuplicates: true }
    );
    if (ins.error) return { ok: false, error: /abnahme_behebung_fotos/.test(ins.error.message) ? "Nachher-Fotos können noch nicht gespeichert werden (Datenbank-Update 1.12.0 fehlt)." : ins.error.message };
    const r = await supabase.from("abnahme_behebung").update({ behoben_at: eingabe.behobenAt ?? new Date().toISOString(), behoben_von: eingabe.behobenVon }).eq("id", behebungId);
    if (r.error) return { ok: false, error: r.error.message };
    revalidatePath(`/abnahme/protokoll/${protokollId}/behebung`);
    revalidatePath("/abnahme");
    return { ok: true, data: undefined };
  } catch (e) {
    return { ok: false, error: e instanceof Error ? e.message : "Speichern fehlgeschlagen." };
  }
}

/**
 * 2. Abnahme anlegen: neues Protokoll nur mit den noch nicht behobenen Punkten (optional nur intern/extern), verknüpft
 * mit dem ursprünglichen Protokoll (`folge_von`). Das ursprüngliche Protokoll bleibt unverändert.
 */
export async function legeZweiteAbnahmeAn(id: string, filter: "alle" | "intern" | "extern" = "alle"): Promise<AbnahmeResult<{ id: string }>> {
  try {
    await requireAppAccess("abnahme");
    const alt = await ladeProtokollDoc(id);
    if (!alt) return { ok: false, error: "Protokoll nicht gefunden." };
    if (alt.status !== "abgeschlossen") return { ok: false, error: "Die 2. Abnahme gibt es nur zu abgeschlossenen Protokollen." };
    const liste = await ladeBehebung(alt);
    const punkte = liste.filter((p) => !p.behobenAt && (filter === "alle" || p.verantwortlich === filter));
    if (punkte.length === 0) return { ok: false, error: "Es gibt keine offenen Punkte für die 2. Abnahme." };
    const supabase = await createClient();
    const offen = await supabase.from("abnahme_protokolle").select("id").eq("folge_von", id).neq("status", "abgeschlossen").maybeSingle();
    if (offen.data) return { ok: false, error: "Es gibt bereits eine nicht abgeschlossene 2. Abnahme zu diesem Protokoll.", };
    const neu = erzeugeZweiteAbnahme(alt, punkte.map((p) => ({ positionId: p.positionId, pruefpunktId: p.pruefpunktId })), crypto.randomUUID());
    await insertProtokoll({ ...neu, mitarbeiterId: alt.mitarbeiterId });
    revalidatePath("/abnahme");
    return { ok: true, data: { id: neu.id } };
  } catch (e) {
    console.error("2. Abnahme:", e);
    return { ok: false, error: e instanceof Error ? e.message : "2. Abnahme fehlgeschlagen." };
  }
}

// ── Nachtragsliste (interne Stunden zu den Kundenwünschen) ──

/** Fügt einen Stundeneintrag (Mitarbeiter + Stunden) zu einem Nachtrag hinzu. Das Protokoll selbst bleibt unberührt. */
export async function speichereNachtragZeitAction(
  protokollId: string,
  wunschId: string,
  e: { employeeId: string | null; employeeName: string; stunden: number; datum: string; notiz: string }
): Promise<AbnahmeResult<{ id: string }>> {
  try {
    await requireAppAccess("abnahme");
    const name = e.employeeName.trim();
    if (!name) return { ok: false, error: "Bitte einen Mitarbeiter wählen." };
    if (!Number.isFinite(e.stunden) || e.stunden < 0 || e.stunden > 999) return { ok: false, error: "Ungültige Stunden." };
    const supabase = await createClient();
    const w = await supabase.from("abnahme_kundenwuensche").select("id").eq("id", wunschId).eq("protokoll_id", protokollId).maybeSingle();
    if (!w.data) return { ok: false, error: "Nachtrag nicht gefunden." };
    const r = await supabase
      .from("abnahme_nachtrag_zeiten")
      .insert({ wunsch_id: wunschId, protokoll_id: protokollId, employee_id: e.employeeId, employee_name: name, stunden: e.stunden, datum: /^\d{4}-\d{2}-\d{2}$/.test(e.datum) ? e.datum : null, notiz: e.notiz.trim() || null })
      .select("id")
      .single();
    if (r.error) return { ok: false, error: r.error.message };
    return { ok: true, data: { id: r.data.id as string } };
  } catch (err) {
    return { ok: false, error: err instanceof Error ? err.message : "Speichern fehlgeschlagen." };
  }
}

export async function loescheNachtragZeitAction(protokollId: string, zeitId: string): Promise<AbnahmeResult> {
  try {
    await requireAppAccess("abnahme");
    const supabase = await createClient();
    const r = await supabase.from("abnahme_nachtrag_zeiten").delete().eq("id", zeitId).eq("protokoll_id", protokollId);
    return r.error ? { ok: false, error: r.error.message } : { ok: true, data: undefined };
  } catch (err) {
    return { ok: false, error: err instanceof Error ? err.message : "Löschen fehlgeschlagen." };
  }
}

export async function setzeNachtragErledigtAction(protokollId: string, wunschId: string, erledigt: boolean): Promise<AbnahmeResult> {
  try {
    await requireAppAccess("abnahme");
    const supabase = await createClient();
    const w = await supabase.from("abnahme_kundenwuensche").select("id").eq("id", wunschId).eq("protokoll_id", protokollId).maybeSingle();
    if (!w.data) return { ok: false, error: "Nachtrag nicht gefunden." };
    const r = await supabase
      .from("abnahme_nachtrag_status")
      .upsert({ wunsch_id: wunschId, protokoll_id: protokollId, erledigt_at: erledigt ? new Date().toISOString() : null, updated_at: new Date().toISOString() }, { onConflict: "wunsch_id" });
    return r.error ? { ok: false, error: r.error.message } : { ok: true, data: undefined };
  } catch (err) {
    return { ok: false, error: err instanceof Error ? err.message : "Speichern fehlgeschlagen." };
  }
}

/**
 * Übernimmt die Nachträge als Kundenwünsche in eine noch offene 2. Abnahme (Text und Stelle, ohne Foto und ohne Stunden).
 * Erhöht die Revision der 2. Abnahme, damit ein Tablet mit älterem Stand beim Sync einen Konflikt meldet statt zu überschreiben.
 */
export async function uebernehmeNachtraegeAction(protokollId: string, zielId: string): Promise<AbnahmeResult<{ anzahl: number }>> {
  try {
    await requireAppAccess("abnahme");
    const quelle = await ladeProtokollDoc(protokollId);
    const ziel = await ladeProtokollDoc(zielId);
    if (!quelle || !ziel) return { ok: false, error: "Protokoll nicht gefunden." };
    if (ziel.folgeVon !== protokollId) return { ok: false, error: "Das Ziel ist keine 2. Abnahme zu diesem Protokoll." };
    if (ziel.status === "abgeschlossen") return { ok: false, error: "Die 2. Abnahme ist bereits abgeschlossen." };
    const vorhanden = new Set((ziel.kundenwuensche ?? []).map((w) => `${w.text}|${w.position}`));
    // 1.13.0: Die Übernahme ist derselbe Nachtrag → gleicher Ursprung und gleiche NT-Nummer (bleibt über die Abnahmen stabil).
    const neu = (quelle.kundenwuensche ?? [])
      .map((w) => ({ ...wunschFuerUebernahme(w, quelle.raeume.find((r) => r.id === w.raumId)?.name ?? null), nr: w.nr ?? null, ursprung: w.ursprungId || w.id }))
      .filter((w) => !vorhanden.has(`${w.text}|${w.position}`));
    if (neu.length === 0) return { ok: false, error: "Alle Nachträge sind in der 2. Abnahme bereits vorhanden." };
    const supabase = await createClient();
    const start = (ziel.kundenwuensche ?? []).length;
    const zeilen = neu.map((w, i) => ({ id: crypto.randomUUID(), protokoll_id: zielId, sort: start + i, text: w.text, raum_id: null, position_text: w.position || null }));
    let ins = await supabase.from("abnahme_kundenwuensche").insert(zeilen.map((z, i) => ({ ...z, nt_nr: neu[i].nr, ursprung_id: neu[i].ursprung })));
    // Vor der Migration 20261205 gibt es die Spalten nicht: wie bisher ohne Nummer übernehmen.
    if (ins.error && /nt_nr|ursprung_id|schema cache/i.test(ins.error.message)) ins = await supabase.from("abnahme_kundenwuensche").insert(zeilen);
    if (ins.error) return { ok: false, error: ins.error.message };
    await supabase.from("abnahme_protokolle").update({ rev: ziel.rev + 1 }).eq("id", zielId);
    revalidatePath(`/abnahme/protokoll/${zielId}`);
    return { ok: true, data: { anzahl: neu.length } };
  } catch (err) {
    console.error("Nachträge übernehmen:", err);
    return { ok: false, error: err instanceof Error ? err.message : "Übernahme fehlgeschlagen." };
  }
}

// ─── Abnahme → Gerda (1.27.0) ────────────────────────────────────────────────

/** Vorschau für den Dialog „In Gerda übertragen“ (aktueller Stand, z. B. nach dem Öffnen). */
export async function gerdaVorschauAction(protokollId: string): Promise<AbnahmeResult<GerdaVorschauAnsicht>> {
  try {
    await requireAppAccess("abnahme");
    const doc = await ladeProtokollDoc(protokollId);
    if (!doc) return { ok: false, error: "Protokoll nicht gefunden." };
    return { ok: true, data: await ladeGerdaVorschau(doc) };
  } catch (e) {
    return { ok: false, error: e instanceof Error ? e.message : "Vorschau fehlgeschlagen." };
  }
}

/**
 * Überträgt die offenen, intern verantworteten Punkte der Mängelliste nach Gerda (jeder mit Zugriff auf „Abnahme“).
 * Ein zweiter Aufruf hängt nur neue Punkte an dieselbe Hauptaufgabe; Doppelklick legt nichts doppelt an.
 */
export async function uebertrageInGerdaAction(protokollId: string): Promise<AbnahmeResult<{ neu: number; person: string }>> {
  try {
    const ctx = await requireAppAccess("abnahme");
    const doc = await ladeProtokollDoc(protokollId);
    if (!doc) return { ok: false, error: "Protokoll nicht gefunden." };
    const r = await uebertrageInGerda(doc, ctx.employee?.id ?? null);
    revalidatePath(`/abnahme/protokoll/${protokollId}`);
    revalidatePath(`/abnahme/protokoll/${protokollId}/behebung`);
    return { ok: true, data: r };
  } catch (e) {
    return { ok: false, error: e instanceof Error ? e.message : "Übertragung fehlgeschlagen." };
  }
}
