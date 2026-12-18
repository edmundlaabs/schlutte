/**
 * Inhalt der Gerda-Wochen-Mail (1.27.0): alle offenen Aufgaben einer Person, Überfälliges oben, gruppiert nach
 * Kunde/Kommission, Teilaufgaben unter ihrer Hauptaufgabe. Rein, getestet in wochenmail.test.ts.
 *
 *   Betreff: Deine offenen Aufgaben – KW {n}
 *   Hallo {Vorname},
 *   hier sind deine offenen Aufgaben in der Gerda ({Anzahl}, davon {x} überfällig).
 *   Überfällig
 *   • {Kunde} · Kommission {Nr.} – {Bezeichnung} (bis {Datum})
 *       – {Teilaufgabe} (bis {Datum})
 *   {Kunde} · Kommission {Nr.}
 *   • {Bezeichnung} (bis {Datum})
 *   [Gerda öffnen]
 */
import { baueMailHtml, esc } from "../mail/layout.ts";
import { anrede } from "../updates/mail.ts";

export type GerdaAufgabe = {
  id: string;
  person: string;
  kommissions_nummer: string | null;
  kunde: string | null;
  priorisierung: number | null;
  bezeichnung: string | null;
  aufgabe?: string | null;
  deadline: string | null;
  erledigt: boolean | null;
  sort_order?: number | null;
  parent_id: string | null;
  created_at?: string | null;
};

export type Eintrag = { id: string; titel: string; frist: string | null; prio1: boolean; ueberfaellig: boolean; teile: Eintrag[] };
export type Gruppe = { titel: string; eintraege: Eintrag[] };
export type Uebersicht = { anzahl: number; ueberfaellig: number; ueberfaelligBlock: Eintrag[]; gruppen: Gruppe[] };

export const LINK_LABEL = "Gerda öffnen";
export const FUSSNOTE = "Diese Übersicht kommt automatisch aus der Schlutte. Wann sie kommt, stellst du unter „Mein Konto“ ein.";

const frist = (d: string | null | undefined): string | null => (/^\d{4}-\d{2}-\d{2}/.test(d ?? "") ? (d as string).slice(0, 10) : null);
const tt = (iso: string) => `${iso.slice(8, 10)}.${iso.slice(5, 7)}.${iso.slice(0, 4)}`;

export function gruppenTitel(a: Pick<GerdaAufgabe, "kunde" | "kommissions_nummer">): string {
  const kunde = (a.kunde ?? "").trim();
  const nr = (a.kommissions_nummer ?? "").trim();
  if (kunde && nr) return `${kunde} · Kommission ${nr}`;
  if (nr) return `Kommission ${nr}`;
  return kunde || "Ohne Kunde";
}

const vergleiche = (a: Eintrag, b: Eintrag) =>
  (a.frist ?? "9999") .localeCompare(b.frist ?? "9999") || Number(b.prio1) - Number(a.prio1) || a.titel.localeCompare(b.titel, "de");

/**
 * Baut die Übersicht. `heute` = YYYY-MM-DD (Europe/Berlin); überfällig = Frist vor heute (wie in Gerda).
 * Offene Teilaufgaben einer erledigten oder gelöschten Hauptaufgabe stehen unter der Hauptaufgabe bzw. für sich.
 */
export function baueUebersicht(aufgaben: readonly GerdaAufgabe[], heute: string): Uebersicht {
  const offen = aufgaben.filter((a) => !a.erledigt);
  const alle = new Map(aufgaben.map((a) => [a.id, a]));
  const eintrag = (a: GerdaAufgabe): Eintrag => {
    const f = frist(a.deadline);
    return { id: a.id, titel: (a.bezeichnung ?? "").trim() || "(ohne Bezeichnung)", frist: f, prio1: a.priorisierung === 1, ueberfaellig: Boolean(f && f < heute), teile: [] };
  };
  // Hauptaufgaben (auch erledigte, wenn sie offene Teilaufgaben haben) mit ihren offenen Teilaufgaben.
  type Knoten = { haupt: GerdaAufgabe; offen: boolean; teile: GerdaAufgabe[] };
  const knoten = new Map<string, Knoten>();
  for (const a of offen) {
    const p = (a.parent_id ?? "").trim();
    const parent = p ? alle.get(p) : undefined;
    if (parent && !(parent.parent_id ?? "").trim()) {
      const k = knoten.get(parent.id) ?? { haupt: parent, offen: !parent.erledigt, teile: [] };
      k.teile.push(a);
      knoten.set(parent.id, k);
    } else {
      const k = knoten.get(a.id) ?? { haupt: a, offen: true, teile: [] };
      k.offen = true;
      knoten.set(a.id, k);
    }
  }
  const sortTeile = (t: GerdaAufgabe[]) => [...t].sort((x, y) => (x.sort_order ?? 1e9) - (y.sort_order ?? 1e9)).map(eintrag);

  const ueberBlock: Eintrag[] = [];
  const gruppen = new Map<string, Eintrag[]>();
  let anzahl = 0;
  let ueberfaellig = 0;
  for (const k of knoten.values()) {
    const haupt = eintrag(k.haupt);
    const teile = sortTeile(k.teile);
    anzahl += (k.offen ? 1 : 0) + teile.length;
    ueberfaellig += (k.offen && haupt.ueberfaellig ? 1 : 0) + teile.filter((t) => t.ueberfaellig).length;
    const hauptUeber = k.offen && haupt.ueberfaellig;
    const ueberTeile = teile.filter((t) => t.ueberfaellig);
    const restTeile = teile.filter((t) => !t.ueberfaellig);
    const gtitel = gruppenTitel(k.haupt);
    if (hauptUeber || ueberTeile.length) {
      ueberBlock.push({ ...haupt, titel: `${gtitel} – ${haupt.titel}`, ueberfaellig: hauptUeber, teile: ueberTeile });
    }
    if ((!hauptUeber && k.offen) || restTeile.length) {
      const liste = gruppen.get(gtitel) ?? [];
      liste.push({ ...haupt, ueberfaellig: hauptUeber, frist: k.offen ? haupt.frist : null, teile: restTeile });
      gruppen.set(gtitel, liste);
    }
  }
  ueberBlock.sort(vergleiche);
  return {
    anzahl,
    ueberfaellig,
    ueberfaelligBlock: ueberBlock,
    gruppen: [...gruppen.entries()]
      .map(([titel, eintraege]) => ({ titel, eintraege: eintraege.sort(vergleiche) }))
      .sort((a, b) => (a.titel === "Ohne Kunde" ? 1 : b.titel === "Ohne Kunde" ? -1 : a.titel.localeCompare(b.titel, "de"))),
  };
}

const zusatz = (e: Eintrag, mitUeber: boolean) =>
  `${e.frist ? ` (bis ${tt(e.frist)})` : ""}${mitUeber && e.ueberfaellig ? " – überfällig" : ""}${e.prio1 ? " · Priorität 1" : ""}`;

export function gerdaLink(basisUrl: string): string {
  return `${basisUrl.trim().replace(/\/+$/, "")}/gerda`;
}

export function betreff(kw: number): string {
  return `Deine offenen Aufgaben – KW ${kw}`;
}

export function einleitung(u: Pick<Uebersicht, "anzahl" | "ueberfaellig">): string {
  const n = u.anzahl === 1 ? "1" : String(u.anzahl);
  return `hier sind deine offenen Aufgaben in der Gerda (${n}${u.ueberfaellig ? `, davon ${u.ueberfaellig} überfällig` : ""}).`;
}

const INK = "#0E0E0D";
const MUTED = "#5C5852";
const BRASS = "#A6824A";
const OX = "#8E2A1E";
const FONT = "'IBM Plex Sans','Helvetica Neue',Helvetica,Arial,sans-serif";

function eintragHtml(e: Eintrag, ueberMarkieren: boolean): string {
  const fristHtml = e.frist
    ? ` <span style="color:${e.ueberfaellig ? OX : MUTED};white-space:nowrap;">(bis ${esc(tt(e.frist))})</span>`
    : "";
  const ueber = ueberMarkieren && e.ueberfaellig ? ` <span style="color:${OX};font-size:12px;">überfällig</span>` : "";
  const prio = e.prio1 ? ` <span style="color:${BRASS};font-size:12px;white-space:nowrap;">Priorität 1</span>` : "";
  const teile = e.teile.length
    ? `<table role="presentation" cellpadding="0" cellspacing="0" border="0" style="margin:6px 0 0 0;">${e.teile
        .map(
          (t) =>
            `<tr><td valign="top" style="padding:0 8px 4px 0;font-family:${FONT};font-size:14px;line-height:1.5;color:${MUTED};">–</td><td valign="top" style="padding:0 0 4px 0;font-family:${FONT};font-size:14px;line-height:1.5;color:${INK};">${esc(t.titel)}${
              t.frist ? ` <span style="color:${t.ueberfaellig ? OX : MUTED};white-space:nowrap;">(bis ${esc(tt(t.frist))})</span>` : ""
            }${t.prio1 ? ` <span style="color:${BRASS};font-size:12px;">Priorität 1</span>` : ""}</td></tr>`
        )
        .join("")}</table>`
    : "";
  return `<tr><td valign="top" style="padding:0 10px 10px 0;font-family:${FONT};font-size:15px;line-height:1.5;color:${e.ueberfaellig ? OX : BRASS};">&bull;</td><td valign="top" style="padding:0 0 10px 0;font-family:${FONT};font-size:15px;line-height:1.5;color:${INK};">${esc(e.titel)}${fristHtml}${ueber}${prio}${teile}</td></tr>`;
}

function blockHtml(titel: string, eintraege: Eintrag[], opt: { rot?: boolean; ueberMarkieren: boolean }): string {
  return `<p style="margin:8px 0 10px 0;font-family:${FONT};font-size:15px;line-height:1.4;font-weight:600;color:${opt.rot ? OX : INK};">${esc(titel)}</p><table role="presentation" cellpadding="0" cellspacing="0" border="0" style="margin:0 0 18px 0;">${eintraege
    .map((e) => eintragHtml(e, opt.ueberMarkieren))
    .join("")}</table>`;
}

function eintragText(e: Eintrag, ueberMarkieren: boolean): string[] {
  return [`• ${e.titel}${zusatz(e, ueberMarkieren)}`, ...e.teile.map((t) => `    – ${t.titel}${zusatz(t, false)}`)];
}

export type WochenMail = { subject: string; text: string; html: string; anzahl: number; ueberfaellig: number };

export function baueWochenMail(u: Uebersicht, opt: { vorname?: string | null; basisUrl: string; kw: number }): WochenMail {
  const hallo = anrede(opt.vorname);
  const link = gerdaLink(opt.basisUrl);
  const intro = einleitung(u);
  const text = [
    hallo,
    "",
    intro,
    ...(u.ueberfaelligBlock.length ? ["", "Überfällig", ...u.ueberfaelligBlock.flatMap((e) => eintragText(e, false))] : []),
    ...u.gruppen.flatMap((g) => ["", g.titel, ...g.eintraege.flatMap((e) => eintragText(e, true))]),
    "",
    `${LINK_LABEL}: ${link}`,
    "",
    "--",
    FUSSNOTE,
  ].join("\n");
  const bloecke =
    (u.ueberfaelligBlock.length ? blockHtml("Überfällig", u.ueberfaelligBlock, { rot: true, ueberMarkieren: false }) : "") +
    u.gruppen.map((g) => blockHtml(g.titel, g.eintraege, { ueberMarkieren: true })).join("");
  const html = baueMailHtml({
    sprache: "de",
    anrede: hallo,
    absaetze: [intro],
    bloeckeHtml: bloecke,
    link,
    linkLabel: LINK_LABEL,
    fussnote: FUSSNOTE,
    firma: ["Grabner Design GmbH"],
    basisUrl: opt.basisUrl,
  });
  return { subject: betreff(opt.kw), text, html, anzahl: u.anzahl, ueberfaellig: u.ueberfaellig };
}
