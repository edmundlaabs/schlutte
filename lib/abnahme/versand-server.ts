import { createClient } from "@/lib/supabase/server";
import { protokollTitel } from "./abschluss-daten";
import { interneKopie, istEmail, mailKonfiguriert, sendeMail } from "@/lib/mail/send";
import { abnahmeDateiname, regieDateiname } from "@/lib/abnahme/filename";
import { formatDatum } from "@/lib/abnahme/i18n";
import { baueMailHtml, hinweisKeineAntwort, mailKontakt } from "@/lib/mail/layout";
import { MAIL_MAX_BYTES } from "@/lib/abnahme/mail-pdf";
import { publicUrl, istPublicToken, STANDARD_BASIS_URL } from "@/lib/abnahme/public-token";

export type VersandErgebnis = { ok: true; schonGesendet?: boolean } | { ok: false; error: string; nichtKonfiguriert?: boolean; verworfen?: boolean };

/**
 * Verschickt das abgelegte PDF eines Dokuments per Mail und protokolliert den Versand
 * (wer, wann, an wen, Ergebnis). Mit `schluessel` idempotent (automatischer Versand nach dem Sync).
 */
export async function versendeDokument(args: {
  typ: "abnahme" | "regie";
  id: string;
  an: string;
  kopie?: string;
  schluessel?: string;
  ausgeloestVon: string | null;
}): Promise<VersandErgebnis> {
  const supabase = await createClient();
  const an = args.an.trim();
  if (!istEmail(an)) return { ok: false, error: "Bitte eine gültige E-Mail-Adresse angeben." };
  const kopie = (args.kopie ?? "").trim();
  if (kopie && !istEmail(kopie)) return { ok: false, error: "Die Kopie-Adresse ist ungültig." };

  const tabelle = args.typ === "abnahme" ? "abnahme_protokolle" : "abnahme_regieberichte";
  const { data: d, error } = await supabase.from(tabelle).select("*").eq("id", args.id).maybeSingle();
  if (error || !d) return { ok: false, error: "Dokument nicht gefunden." };
  if (!d.pdf_path) return { ok: false, error: "Das PDF ist noch nicht synchronisiert." };
  // Abnahmeprotokolle gehen nur in der komprimierten Fassung raus (nie das unkomprimierte Fotos-PDF). Regieberichte haben keine Fotos.
  const mailPfad: string | null = args.typ === "abnahme" ? (d.pdf_mail_path ?? null) : d.pdf_path;
  if (!mailPfad) return { ok: false, error: "Das Mail-PDF fehlt noch (wird beim Abschluss erzeugt). Bitte im Protokoll „PDF neu erzeugen“ ausführen und synchronisieren." };

  if (args.schluessel) {
    const vorhanden = await supabase.from("abnahme_versand").select("id,status,fehler").eq("schluessel", args.schluessel).maybeSingle();
    if (vorhanden.data?.status === "gesendet") return { ok: true, schonGesendet: true };
    // Automatischer Versand (Schlüssel „abschluss:…“), der schon einmal an fehlender Konfiguration scheiterte, wird NIE
    // automatisch nachgeholt (sonst ginge die Mail beim Einrichten von Resend ungewollt an den Kunden). Nur „Erneut senden“.
    if (args.schluessel.startsWith("abschluss:") && vorhanden.data?.status === "fehler" && /nicht konfiguriert/i.test(vorhanden.data.fehler ?? "")) {
      return { ok: false, error: "Automatischer Versand wurde nicht nachgeholt (war nicht konfiguriert). Bitte „Erneut senden“ verwenden.", verworfen: true };
    }
  }

  const bcc = Array.from(new Set([...(kopie ? [kopie] : []), ...interneKopie()]));
  // Versandprotokoll: zuerst „vorgemerkt“, dann Ergebnis eintragen.
  let versandId: string | null = null;
  if (args.schluessel) {
    const ex = await supabase.from("abnahme_versand").select("id").eq("schluessel", args.schluessel).maybeSingle();
    versandId = ex.data?.id ?? null;
  }
  if (!versandId) {
    const ins = await supabase
      .from("abnahme_versand")
      .insert({ dokument_typ: args.typ, dokument_id: args.id, an, kopie: bcc.join(", ") || null, status: "vorgemerkt", schluessel: args.schluessel ?? null, ausgeloest_von: args.ausgeloestVon })
      .select("id")
      .single();
    if (ins.error) return { ok: false, error: `Versandprotokoll: ${ins.error.message}` };
    versandId = ins.data.id;
  }
  const abschluss = async (status: "gesendet" | "fehler", fehler?: string) => {
    await supabase
      .from("abnahme_versand")
      .update({ status, fehler: fehler ?? null, gesendet_at: status === "gesendet" ? new Date().toISOString() : null })
      .eq("id", versandId!);
  };

  if (!mailKonfiguriert()) {
    const msg = "Mailversand ist nicht konfiguriert (RESEND_API_KEY / MAIL_FROM).";
    await abschluss("fehler", msg);
    return { ok: false, error: msg, nichtKonfiguriert: true };
  }

  const dl = await supabase.storage.from("abnahme").download(mailPfad);
  if (dl.error || !dl.data) {
    await abschluss("fehler", "PDF konnte nicht gelesen werden.");
    return { ok: false, error: "PDF konnte nicht gelesen werden." };
  }
  const bytes = new Uint8Array(await dl.data.arrayBuffer());
  const sprache = d.sprache === "en" ? "en" : "de";
  const datum = args.typ === "abnahme" ? (d.abgeschlossen_at ?? d.created_at) : d.datum;
  const dateiname = args.typ === "abnahme" ? abnahmeDateiname(d.kommission_nr, d.kunde, String(datum).slice(0, 10)) : regieDateiname(d.kommission_nr, d.kunde, String(datum).slice(0, 10));
  // 1.12.0: Teilabnahme im Betreff („Teilabnahme“ / „Partial acceptance“); Spalte fehlt vor der Migration → Abnahmeprotokoll.
  const art = args.typ === "abnahme" ? protokollTitel(d.abnahme_art === "teilabnahme" ? "teilabnahme" : "abnahme", sprache) : (sprache === "en" ? "Time sheet" : "Regiebericht");
  const nr = String(d.kommission_nr ?? "").trim(); // leer = Protokoll ohne Kommission
  const subject = nr
    ? `${art} – ${sprache === "en" ? "Commission" : "Kommission"} ${nr} – ${d.kunde}`
    : `${art} – ${d.kunde}`;
  const bezug = (en: boolean) =>
    nr ? `${en ? " for commission " : " zur Kommission "}${nr}${d.projekt ? ` (${d.projekt})` : ""}` : d.projekt ? `${en ? " for " : " zum Projekt "}${d.projekt}` : "";
  // Online-Link nur für Abnahmeprotokolle mit aktivem Link; der Regiebericht hat keine Fotos und keinen Link.
  const link = args.typ === "abnahme" && d.public_aktiv !== false && istPublicToken(d.public_token) ? publicUrl(d.public_token) : null;
  const en = sprache === "en";
  const kontakt = mailKontakt(sprache);
  const datumText = formatDatum(String(datum), sprache);
  const absaetze = en
    ? [`please find attached the ${art.toLowerCase()}${bezug(true)} dated ${datumText} as a PDF.`]
    : [`anbei erhalten Sie das Dokument „${art}“${bezug(false)} vom ${datumText} als PDF im Anhang.`];
  const anrede = en ? `Dear ${d.kunde},` : "Guten Tag,";
  const text = [
    anrede,
    "",
    ...absaetze,
    ...(link ? ["", `${en ? "View record and photos online" : "Protokoll und Fotos online ansehen"}:`, link] : []),
    "",
    en ? "Kind regards" : "Mit freundlichen Grüßen",
    "Grabner Design GmbH",
    "Tüchlinger Weg 1, 79400 Kandern",
    "",
    hinweisKeineAntwort(sprache, kontakt),
  ].join("\n");
  const html = baueMailHtml({ sprache, anrede, absaetze, link, kontakt, basisUrl: process.env.NEXT_PUBLIC_PUBLIC_BASE_URL?.trim() || STANDARD_BASIS_URL });

  // Über 10 MB (auch nach allen Verkleinerungsstufen): ohne Anhang, nur mit Online-Link; im Versandprotokoll vermerkt.
  const zuGross = bytes.length > MAIL_MAX_BYTES;
  if (zuGross && !link) {
    await abschluss("fehler", "Mail-PDF über 10 MB und kein Online-Link aktiv.");
    return { ok: false, error: "Das Mail-PDF ist größer als 10 MB und es gibt keinen aktiven Online-Link." };
  }
  const res = await sendeMail({ to: an, bcc, subject, text, html, attachments: zuGross ? [] : [{ filename: dateiname, content: bytes }] });
  if (!res.ok) {
    await abschluss("fehler", res.error);
    return { ok: false, error: res.error };
  }
  await abschluss("gesendet", [res.umgeleitetAn ? `umgeleitet an ${res.umgeleitetAn}` : "", zuGross ? "ohne Anhang (PDF über 10 MB), nur Online-Link" : ""].filter(Boolean).join("; ") || undefined);
  return { ok: true };
}
