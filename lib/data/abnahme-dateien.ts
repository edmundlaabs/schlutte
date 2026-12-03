import { createClient } from "@/lib/supabase/server";
import type { AblageEintrag } from "@/lib/data/abnahme";
import { formatDatum } from "@/lib/abnahme/i18n";
import { archivStatus, istOriginalFoto, type ArchivDok, type ArchivLog, type ArchivStatus } from "@/lib/abnahme/archiv";
import { historieTitel } from "@/lib/abnahme/pdf-neu";
import { fotoSumme, grossHinweis, sortiereGruppen, type DateiEintrag, type DateiGruppe } from "@/lib/abnahme/dateien";

export type KommissionsArchiv = ArchivStatus & { nr: string | null; id: string | null; originale: { anzahl: number; bytes: number } };
export type KommissionsDateien = { key: string; titel: string; gruppen: DateiGruppe[]; archiv: KommissionsArchiv };

/** Alle Dokumente (Protokolle, Regieberichte) einer Kommission bzw. ein Protokoll ohne Kommission, in Ablage-Form. */
export async function dokumenteFuerDateien(kommissionNr: string | null, protokollId: string): Promise<AblageEintrag[]> {
  const supabase = await createClient();
  const pq = supabase.from("abnahme_protokolle").select("id,kommission_nr,kunde,projekt,titel,status,version,mitarbeiter_name,abgeschlossen_at,created_at,pdf_path");
  const [p, r] = await Promise.all([
    kommissionNr ? pq.eq("kommission_nr", kommissionNr) : pq.eq("id", protokollId),
    kommissionNr
      ? supabase.from("abnahme_regieberichte").select("id,kommission_nr,kunde,status,mitarbeiter_name,datum,created_at,pdf_path").eq("kommission_nr", kommissionNr)
      : Promise.resolve({ data: [] as Record<string, unknown>[] }),
  ]);
  const out: AblageEintrag[] = [];
  for (const d of p.data ?? []) out.push({ typ: "abnahme", id: d.id, kommission_nr: d.kommission_nr, kunde: d.kunde, projekt: d.projekt, titel: d.titel, status: d.status, version: d.version, mitarbeiter_name: d.mitarbeiter_name, datum: d.abgeschlossen_at ?? d.created_at, pdf_path: d.pdf_path, offeneMaengel: 0 });
  for (const d of (r.data ?? []) as Record<string, string | null>[]) out.push({ typ: "regie", id: d.id as string, kommission_nr: d.kommission_nr, kunde: d.kunde as string, projekt: null, titel: null, status: d.status as string, version: 1, mitarbeiter_name: d.mitarbeiter_name, datum: (d.datum ?? d.created_at) as string, pdf_path: d.pdf_path, offeneMaengel: 0 });
  return out;
}

/**
 * Dateien je Kommission für die Ablage: Dokumente gruppiert nach Kommission (ohne Kommission je Protokoll eine eigene Gruppe).
 * Zwei Abfragen für die Zusatzpfade plus EINE Abfrage für alle Größen (RPC), nicht je Datei. Rein lesend.
 */
export async function ladeKommissionsDateien(eintraege: AblageEintrag[]): Promise<KommissionsDateien[]> {
  if (eintraege.length === 0) return [];
  const supabase = await createClient();
  const protIds = eintraege.filter((e) => e.typ === "abnahme").map((e) => e.id);
  const alleIds = eintraege.map((e) => e.id);
  const [zusatz, historie, nl, groessen, logRes] = await Promise.all([
    protIds.length ? supabase.from("abnahme_protokolle").select("id,pdf_mail_path,original_path,folge_von").in("id", protIds) : Promise.resolve({ data: [] }),
    protIds.length ? supabase.from("abnahme_pdf_historie").select("*").in("protokoll_id", protIds).order("ersetzt_at", { ascending: false }) : Promise.resolve({ data: [] }),
    protIds.length ? supabase.from("abnahme_nachtragslisten").select("protokoll_id,pdf_path,erzeugt_at").in("protokoll_id", protIds) : Promise.resolve({ data: [] }),
    supabase.rpc("abnahme_dateigroessen", { p_ids: alleIds }),
    supabase.from("abnahme_archiv_log").select("protokoll_ids,aktion,nutzer_name,created_at,dateien,bytes").overlaps("protokoll_ids", alleIds),
  ]);
  const logs = ((logRes.error ? [] : logRes.data) ?? []) as (ArchivLog & { protokoll_ids: string[] })[];
  const groesse = new Map<string, number>();
  const jeDok = new Map<string, { name: string; size: number }[]>();
  for (const g of (groessen.data ?? []) as { dok_id: string; name: string; size: number | string }[]) {
    const size = Number(g.size);
    groesse.set(g.name, size);
    (jeDok.get(g.dok_id) ?? jeDok.set(g.dok_id, []).get(g.dok_id)!).push({ name: g.name, size });
  }
  const z = new Map((zusatz.data ?? []).map((x) => [x.id as string, x]));
  const nlMap = new Map((nl.data ?? []).map((x) => [x.protokoll_id as string, x]));
  const dat = (s: string) => formatDatum(String(s).slice(0, 10), "de");
  const eintrag = (art: DateiEintrag["art"], label: string, datum: string, pfad: string | null, href: string): DateiEintrag => {
    const size = pfad ? (groesse.get(pfad) ?? null) : null;
    return { art, label, datum: dat(datum), size, href, ansehenHref: `${href}${href.includes("?") ? "&" : "?"}inline=1`, hinweis: grossHinweis(size, art) };
  };

  const gruppen = new Map<string, { titel: string; gruppen: DateiGruppe[] }>();
  for (const e of eintraege) {
    const key = e.kommission_nr ?? `ohne-${e.id}`;
    const titel = e.kommission_nr ? `Kommission ${e.kommission_nr} · ${e.kunde}` : `Ohne Kommission · ${e.kunde}`;
    const aktuell: DateiEintrag[] = [];
    const aelter: DateiEintrag[] = [];
    if (e.typ === "regie") {
      if (e.pdf_path) aktuell.push(eintrag("regie", "Regiebericht", e.datum, e.pdf_path, `/api/abnahme/pdf?typ=regie&id=${e.id}`));
    } else {
      const x = z.get(e.id);
      const fassung = e.version > 1 ? ` (Version ${e.version})` : "";
      if (e.pdf_path) aktuell.push(eintrag("intern", `Abnahmeprotokoll intern${fassung}`, e.datum, e.pdf_path, `/api/abnahme/pdf?typ=abnahme&id=${e.id}`));
      if (x?.pdf_mail_path) aktuell.push(eintrag("mail", "Mail-Fassung (komprimiert)", e.datum, x.pdf_mail_path as string, `/api/abnahme/pdf?typ=abnahme&id=${e.id}&art=mail`));
      if (x?.original_path) aktuell.push(eintrag("original", "Profacto-Original (Positionsliste)", e.datum, x.original_path as string, `/api/abnahme/pdf?typ=abnahme&id=${e.id}&art=original`));
      const n = nlMap.get(e.id);
      if (n) aktuell.push(eintrag("nachtragsliste", "Nachtragsliste", n.erzeugt_at as string, n.pdf_path as string, `/api/abnahme/nachtragsliste?id=${e.id}`));
      for (const h of (historie.data ?? []).filter((h) => h.protokoll_id === e.id)) {
        aelter.push(eintrag("historie", `${historieTitel(h.art as string | undefined)} (${h.grund})`, h.ersetzt_at as string, h.pdf_path as string, `/api/abnahme/pdf?typ=abnahme&id=${e.id}&art=historie&hid=${h.id}`));
      }
    }
    const g: DateiGruppe = {
      key: e.id,
      titel: e.typ === "regie" ? "Regiebericht" : `${(z.get(e.id)?.folge_von ?? null) ? "2. Abnahme" : "Abnahme"}${e.version > 1 ? ` · Version ${e.version}` : ""}${e.titel ? ` · ${e.titel}` : ""}`,
      datum: String(e.datum).slice(0, 10),
      status: e.status,
      link: e.typ === "abnahme" ? `/abnahme/protokoll/${e.id}` : `/abnahme/regie/ansicht/${e.id}`,
      aktuell, aelter,
      fotos: fotoSumme(jeDok.get(e.id) ?? []),
      nachher: fotoSumme(jeDok.get(e.id) ?? [], "behebung"),
    };
    (gruppen.get(key) ?? gruppen.set(key, { titel, gruppen: [] }).get(key)!).gruppen.push(g);
  }
  return [...gruppen.entries()].map(([key, v]) => {
    const meine = eintraege.filter((e) => (e.kommission_nr ?? `ohne-${e.id}`) === key);
    const dokumente: ArchivDok[] = meine.map((e) => ({ id: e.id, typ: e.typ, datum: String(e.datum), status: e.status }));
    const ids = new Set(dokumente.map((d) => d.id));
    const orig = meine.flatMap((e) => (jeDok.get(e.id) ?? []).filter((o) => istOriginalFoto(o.name)));
    const st = archivStatus(dokumente, logs.filter((l) => l.protokoll_ids.some((x) => ids.has(x))), orig.length);
    const nr = meine[0]?.kommission_nr ?? null;
    return {
      key, titel: v.titel, gruppen: sortiereGruppen(v.gruppen),
      archiv: { ...st, nr, id: nr ? null : meine[0]?.id ?? null, originale: { anzahl: orig.length, bytes: orig.reduce((n, o) => n + o.size, 0) } },
    };
  });
}
