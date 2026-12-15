import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { basisSlug, freierSlug, istSlug, slugTeil, vcardDateiname } from "./slug.ts";
import { BRANDS, BRAND_KEYS, kurzAdresse, routenLinks, websiteAnzeige, wirksameLinks } from "./brands.ts";
import { baueVCard, falte, vcEscape } from "./vcard.ts";
import { kartenUrl, quelleAus } from "./url.ts";
import { erzeugeBremse, istBot } from "./zaehlung.ts";
import { leseLinks, normalisiereUrl } from "./links.ts";
import { qrInhalt } from "./qr.ts";
import { buendle, tage, werteAus } from "./statistik.ts";

// ── Slug ────────────────────────────────────────────────────────────────────

test("Slug: Beispiele aus dem Auftrag", () => {
  assert.equal(basisSlug("Max", "Mustermann", "hoellental"), "max-mustermann-hoellental");
  assert.equal(basisSlug("Max", "Mustermann", "grabner_design"), "max-mustermann-grabner-design");
  assert.equal(basisSlug("Max", "Mustermann", "grabner_projects"), "max-mustermann-grabner-projects");
});

test("Slug: Umlaute, ß, Großbuchstaben, Akzente", () => {
  assert.equal(slugTeil("Jörg"), "joerg");
  assert.equal(slugTeil("Ärger"), "aerger");
  assert.equal(slugTeil("ÜBEL"), "uebel");
  assert.equal(slugTeil("Weiß"), "weiss");
  assert.equal(slugTeil("René"), "rene");
  assert.equal(basisSlug("Hans-Jürgen", "Groß", "hoellental"), "hans-juergen-gross-hoellental");
});

test("Slug: Sonderzeichen werden zu -, ohne doppelte oder Rand-Bindestriche", () => {
  assert.equal(slugTeil("  Anna  Maria "), "anna-maria");
  assert.equal(slugTeil("O'Brien"), "o-brien");
  assert.equal(slugTeil("van der Berg (Extern)"), "van-der-berg-extern");
  assert.equal(slugTeil("A&B__C"), "a-b-c");
  assert.equal(slugTeil("!!!"), "");
  assert.equal(basisSlug("", "Mustermann", "hoellental"), "mustermann-hoellental");
  assert.ok(istSlug(basisSlug("Ü-ß ", "  é!", "grabner_design")));
});

test("Slug: Dubletten bekommen -2, -3 …", () => {
  const vergeben = new Set(["max-mustermann-hoellental", "max-mustermann-hoellental-2"]);
  assert.equal(freierSlug("max-mustermann-hoellental", (s) => vergeben.has(s)), "max-mustermann-hoellental-3");
  assert.equal(freierSlug("eva-extern-hoellental", (s) => vergeben.has(s)), "eva-extern-hoellental");
});

test("Slug: stabil – gleiche Eingabe, gleiches Ergebnis; Format wie in der Datenbank", () => {
  assert.equal(basisSlug("Jörg", "Weiß", "hoellental"), basisSlug("Jörg", "Weiß", "hoellental"));
  assert.ok(istSlug("max-mustermann-hoellental-2"));
  assert.equal(istSlug("Max-Mustermann"), false);
  assert.equal(istSlug("-max"), false);
  assert.equal(istSlug("max--m"), false);
  assert.equal(istSlug("max mustermann"), false);
});

test("Slug: Datenbank-Check passt zu istSlug", () => {
  const sql = readFileSync(new URL("../../supabase/migrations/20261214_visitenkarten.sql", import.meta.url), "utf8");
  assert.ok(sql.includes("slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$'"));
});

test("Slug: wird nach dem Anlegen nicht automatisch geändert (Trigger in der Migration)", () => {
  const sql = readFileSync(new URL("../../supabase/migrations/20261214_visitenkarten.sql", import.meta.url), "utf8");
  assert.ok(sql.includes("new.slug is distinct from old.slug"));
  assert.ok(sql.includes("visitenkarten.slug_aendern"));
});

test("vCard-Dateiname: vorname-nachname.vcf", () => {
  assert.equal(vcardDateiname("Max", "Mustermann"), "max-mustermann.vcf");
  assert.equal(vcardDateiname("Jörg", "Weiß"), "joerg-weiss.vcf");
  assert.equal(vcardDateiname("", "!!"), "kontakt.vcf");
});

// ── Brands ──────────────────────────────────────────────────────────────────

test("Brands: drei Brands, Slug-Teile eindeutig", () => {
  assert.deepEqual([...BRAND_KEYS], ["hoellental", "grabner_design", "grabner_projects"]);
  assert.equal(new Set(BRAND_KEYS.map((k) => BRANDS[k].slugTeil)).size, 3);
});

test("Brands: höllental-Daten aus dem Auftrag", () => {
  const h = BRANDS.hoellental;
  assert.equal(h.firma, "Studio höllental");
  assert.equal(kurzAdresse(h), "Tüchlinger Weg 1, 79400 Kandern");
  assert.equal(websiteAnzeige(h.website!), "hoellental.studio");
  assert.deepEqual(h.farben, { grund: "#080808", flaeche: "#222222", linie: "#606060", text2: "#D0D0D0", text: "#F0F0F0" });
  assert.equal(h.radius, 0);
});

test("Brands: grabner projects ohne Adresse → keine Route", () => {
  assert.equal(routenLinks(BRANDS.grabner_projects), null);
  const r = routenLinks(BRANDS.grabner_design)!;
  assert.match(r.apple, /^https:\/\/maps\.apple\.com\/\?q=/);
  assert.match(r.google, /^https:\/\/www\.google\.com\/maps\/search\/\?api=1&query=/);
});

// ── URL, QR ─────────────────────────────────────────────────────────────────

test("Adresse: QR mit ?s=qr, NFC mit ?s=nfc, Link ohne Parameter", () => {
  assert.equal(kartenUrl("max-mustermann-hoellental"), "https://intern.grabner.design/k/max-mustermann-hoellental");
  assert.equal(kartenUrl("a", "qr"), "https://intern.grabner.design/k/a?s=qr");
  assert.equal(kartenUrl("a", "nfc"), "https://intern.grabner.design/k/a?s=nfc");
  assert.equal(qrInhalt("a"), "https://intern.grabner.design/k/a?s=qr");
  assert.equal(quelleAus("qr"), "qr");
  assert.equal(quelleAus("nfc"), "nfc");
  assert.equal(quelleAus("xyz"), "link");
  assert.equal(quelleAus(undefined), "link");
});

// ── vCard ───────────────────────────────────────────────────────────────────

const VC = baueVCard({
  vorname: "Jörg",
  nachname: "Weiß",
  position: "Leitung Planung, Innenausbau",
  telefon: "+49 7626 123",
  mobil: "+49 170 1234567",
  email: "joerg@hoellental.studio",
  kartenUrl: "https://intern.grabner.design/k/joerg-weiss-hoellental",
  website: "https://hoellental.studio",
  links: [{ typ: "instagram", label: "Instagram", url: "https://instagram.com/hoellental" }],
  brand: BRANDS.hoellental,
  foto: { base64: "A".repeat(300), typ: "JPEG" },
});
const entfaltet = VC.replace(/\r\n /g, "");

test("vCard: Version 3.0, CRLF, Rahmen", () => {
  assert.ok(VC.startsWith("BEGIN:VCARD\r\nVERSION:3.0\r\n"));
  assert.ok(VC.endsWith("END:VCARD\r\n"));
  assert.ok(!/[^\r]\n/.test(VC), "nur CRLF");
});

test("vCard: Inhalt (Name, Firma aus Brand, Kontakte, Adresse, Kontaktseite als URL)", () => {
  assert.ok(entfaltet.includes("N;CHARSET=UTF-8:Weiß;Jörg;;;"));
  assert.ok(entfaltet.includes("FN;CHARSET=UTF-8:Jörg Weiß"));
  assert.ok(entfaltet.includes("ORG;CHARSET=UTF-8:Studio höllental"));
  assert.ok(entfaltet.includes("TITLE;CHARSET=UTF-8:Leitung Planung\\, Innenausbau"));
  assert.ok(entfaltet.includes("TEL;TYPE=WORK,VOICE:+49 7626 123"));
  assert.ok(entfaltet.includes("TEL;TYPE=CELL,VOICE:+49 170 1234567"));
  assert.ok(entfaltet.includes("EMAIL;TYPE=INTERNET,WORK:joerg@hoellental.studio"));
  assert.ok(entfaltet.includes("ADR;TYPE=WORK;CHARSET=UTF-8:;;Tüchlinger Weg 1;Kandern;;79400;Deutschland"));
  assert.ok(entfaltet.includes("\r\nURL:https://intern.grabner.design/k/joerg-weiss-hoellental\r\n"));
  assert.ok(entfaltet.includes("URL;TYPE=WORK:https://hoellental.studio"));
  assert.ok(entfaltet.includes("X-SOCIALPROFILE;TYPE=instagram:https://instagram.com/hoellental"));
  assert.ok(entfaltet.includes(`PHOTO;ENCODING=b;TYPE=JPEG:${"A".repeat(300)}`));
});

test("vCard: leere Felder entfallen", () => {
  const ohneAdresse = { ...BRANDS.grabner_projects, strasse: null, plz: null, ort: null, land: null };
  const v = baueVCard({ vorname: "A", nachname: "B", kartenUrl: "https://x.de/k/a", brand: ohneAdresse });
  assert.ok(!v.includes("TEL"));
  assert.ok(!v.includes("EMAIL"));
  assert.ok(!v.includes("ADR"));
  assert.ok(!v.includes("PHOTO"));
  assert.ok(!v.includes("TITLE"));
});

test("vCard: Zeilen höchstens 75 Bytes, Umlaute nicht zerteilt", () => {
  for (const z of VC.split("\r\n")) assert.ok(new TextEncoder().encode(z).length <= 75, z);
  const lang = falte("NOTE:" + "ö".repeat(100));
  assert.equal(lang.replace(/\r\n /g, ""), "NOTE:" + "ö".repeat(100));
});

test("vCard: Maskierung", () => {
  assert.equal(vcEscape("a,b;c\\d\ne"), "a\\,b\\;c\\\\d\\ne");
});

// ── Zählung ─────────────────────────────────────────────────────────────────

test("Bots: Crawler und Linkvorschauen werden nicht gezählt, normale Browser schon", () => {
  assert.equal(istBot("Mozilla/5.0 (compatible; Googlebot/2.1; +http://www.google.com/bot.html)"), true);
  assert.equal(istBot("WhatsApp/2.23.20.0 A"), true);
  assert.equal(istBot("facebookexternalhit/1.1"), true);
  assert.equal(istBot("curl/8.4.0"), true);
  assert.equal(istBot(""), true);
  assert.equal(istBot(null), true);
  assert.equal(istBot("Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.0 Mobile/15E148 Safari/604.1"), false);
  assert.equal(istBot("Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0 Mobile Safari/537.36"), false);
});

test("Bremse: höchstens n je Fenster und Schlüssel", () => {
  const b = erzeugeBremse(3, 1000);
  assert.deepEqual([1, 2, 3, 4].map(() => b.erlaubt("x", 0)), [true, true, true, false]);
  assert.equal(b.erlaubt("y", 0), true);
  assert.equal(b.erlaubt("x", 2000), true);
});

test("Zählung: Events-Tabelle ohne personenbezogene Spalten", () => {
  const sql = readFileSync(new URL("../../supabase/migrations/20261214_visitenkarten.sql", import.meta.url), "utf8");
  const block = sql.slice(sql.indexOf("create table if not exists public.visitenkarten_events"), sql.indexOf(");", sql.indexOf("create table if not exists public.visitenkarten_events")));
  for (const verboten of ["ip", "user_agent", "agent", "cookie", "referer", "referrer", "fingerprint", "session"]) {
    assert.ok(!new RegExp(`\\b${verboten}\\b`, "i").test(block), verboten);
  }
  assert.ok(sql.includes("grant execute on function public.visitenkarte_event(text, text, text) to service_role"));
  assert.ok(sql.includes("revoke all on function public.visitenkarte_event(text, text, text) from public, anon, authenticated"));
});

test("Öffentliche Sicht: keine internen Felder", () => {
  const sql = readFileSync(new URL("../../supabase/migrations/20261214_visitenkarten.sql", import.meta.url), "utf8");
  const start = sql.indexOf("create or replace function public.visitenkarte_public");
  const block = sql.slice(start, sql.indexOf("$$;", start));
  for (const intern of ["notes", "photo_path", "wallpaper_bg_path", "employee_id", "einwilligung", "holder_id'", "is_external"]) {
    assert.ok(!block.includes(`'${intern.replace("'", "")}'`), intern);
  }
  assert.ok(block.includes("when not k.is_active then jsonb_build_object('aktiv', false, 'brand', k.brand, 'slug', k.slug)"));
});

// ── Links ───────────────────────────────────────────────────────────────────

test("Links: nur gültige, bekannte Typen; https ergänzt", () => {
  assert.equal(normalisiereUrl("instagram.com/hoellental"), "https://instagram.com/hoellental");
  assert.equal(normalisiereUrl("javascript:alert(1)"), null);
  assert.equal(normalisiereUrl("   "), null);
  assert.equal(normalisiereUrl("localhost"), null);
  assert.deepEqual(
    leseLinks([{ typ: "instagram", url: "instagram.com/x" }, { typ: "tiktok", url: "https://t.de" }, { typ: "linkedin", url: "" }, null]),
    [{ typ: "instagram", label: "Instagram", url: "https://instagram.com/x" }]
  );
  assert.deepEqual(leseLinks("kaputt"), []);
});

// ── Statistik ───────────────────────────────────────────────────────────────


test("Statistik: Summen, Herkunft, Filter Brand und Extern, Verlauf mit Nulltagen", () => {
  const karten = [
    { id: "a", brand: "hoellental" as const, inhaberId: "i1", inhaber: "Max M", extern: false, slug: "a", aktiv: true },
    { id: "b", brand: "grabner_design" as const, inhaberId: "i1", inhaber: "Max M", extern: false, slug: "b", aktiv: true },
    { id: "c", brand: "hoellental" as const, inhaberId: "i2", inhaber: "Eva E", extern: true, slug: "c", aktiv: true },
  ];
  const zeilen = [
    { kartenId: "a", tag: "2026-12-01", typ: "view" as const, quelle: "qr" as const, anzahl: 5 },
    { kartenId: "a", tag: "2026-12-01", typ: "vcard_download" as const, quelle: "qr" as const, anzahl: 2 },
    { kartenId: "b", tag: "2026-12-03", typ: "view" as const, quelle: "nfc" as const, anzahl: 3 },
    { kartenId: "c", tag: "2026-12-03", typ: "view" as const, quelle: "link" as const, anzahl: 7 },
    { kartenId: "c", tag: "2026-11-01", typ: "view" as const, quelle: "link" as const, anzahl: 100 },
  ];
  const a = werteAus(zeilen, karten, "2026-12-01", "2026-12-03");
  assert.equal(a.gesamt.aufrufe, 15);
  assert.equal(a.gesamt.kontakte, 2);
  assert.deepEqual(a.gesamt.quelle, { qr: 5, nfc: 3, link: 7 });
  assert.deepEqual(a.verlauf.map((v) => v.aufrufe), [5, 0, 10]);
  assert.equal(a.jeKarte[0].id, "c");
  assert.equal(a.jeInhaber.find((i) => i.inhaberId === "i1")!.summen.aufrufe, 8);
  assert.equal(a.jeBrand.find((b) => b.brand === "hoellental")!.summen.aufrufe, 12);

  assert.equal(werteAus(zeilen, karten, "2026-12-01", "2026-12-03", { art: "extern" }).gesamt.aufrufe, 7);
  assert.equal(werteAus(zeilen, karten, "2026-12-01", "2026-12-03", { art: "mitarbeiter" }).gesamt.aufrufe, 8);
  assert.equal(werteAus(zeilen, karten, "2026-12-01", "2026-12-03", { brand: "grabner_design" }).gesamt.aufrufe, 3);
});

test("Statistik: Tage und Wochen", () => {
  assert.deepEqual(tage("2026-12-30", "2027-01-02"), ["2026-12-30", "2026-12-31", "2027-01-01", "2027-01-02"]);
  const v = tage("2026-12-01", "2026-12-10").map((tag) => ({ tag, aufrufe: 1, kontakte: 0 }));
  assert.deepEqual(buendle(v, 7).map((x) => x.aufrufe), [7, 3]);
});

test("Brand-Links: feste Profile als Standard, eigene Links haben Vorrang", () => {
  const h = BRANDS.hoellental;
  assert.deepEqual(
    wirksameLinks(h, []).map((l) => l.url),
    ["https://www.instagram.com/hoellental/", "https://www.linkedin.com/company/studio-h%C3%B6llental/"]
  );
  const eigen = wirksameLinks(h, [{ typ: "instagram", label: "Instagram", url: "https://instagram.com/person" }]);
  assert.equal(eigen[0].url, "https://instagram.com/person");
  assert.equal(eigen[1].typ, "linkedin");
  assert.deepEqual(wirksameLinks(BRANDS.grabner_projects, []), []);
  assert.equal(websiteAnzeige(BRANDS.grabner_projects.website!), "grabner-projects.ch");
  for (const k of BRAND_KEYS) {
    const datei = BRANDS[k].logo.aufDunkel!;
    const svg = readFileSync(new URL(`../../public${datei}`, import.meta.url), "utf8");
    assert.ok(!/#1d1d1b|fill="#000|rotate\(/i.test(svg), `${k}: Logo weiß und ungedreht`);
  }
});

test("Wallpaper B2.3: QR 640 px inkl. Ruhezone, Module bündig bei x = 96, freie Zonen", async () => {
  const { WALLPAPER, masse, wallpaperQr, nameGroesse, logoEinfaerben, kurzadresse, wallpaperDateiname } = await import("./wallpaper-layout.ts");
  const qr = wallpaperQr("max-mustermann-hoellental", "#FFFFFF");
  assert.equal(Math.round(qr.modulGroesse * (qr.module + 8)), WALLPAPER.qrGroesse);
  assert.equal(Math.round(qr.links + 4 * qr.modulGroesse), WALLPAPER.rand);
  assert.ok(!qr.svg.includes("<rect"), "freistehend: keine Fläche hinter dem Code");
  assert.ok(qr.svg.includes('fill="#FFFFFF"'));
  // Name (bis 140 px, zweizeilig) endet über dem QR-Code; Logo unter der freien Zone oben; Adresse über der freien Zone unten.
  const nameEnde = WALLPAPER.overlineOben + WALLPAPER.overline * WALLPAPER.overlineZeile + WALLPAPER.nameAbstand + 2 * WALLPAPER.name * WALLPAPER.nameZeile;
  assert.ok(nameEnde < WALLPAPER.qrOben, `Name endet bei ${nameEnde}`);
  assert.ok(WALLPAPER.logoOben > WALLPAPER.freiObenBis);
  assert.ok(WALLPAPER.qrOben + WALLPAPER.qrGroesse < WALLPAPER.adresseOben);
  assert.ok(WALLPAPER.adresseOben + WALLPAPER.adresse * 1.2 < WALLPAPER.freiUntenAb);
  // Android: proportional zur Breite, alles bleibt über der freien Zone unten.
  const a = masse("android");
  assert.equal(a.breite, 1440);
  assert.equal(a.hoehe, 3200);
  assert.ok(Math.abs(a.rand - 96 * (1440 / 1290)) < 1e-9);
  assert.ok(a.adresseOben + a.adresse * 1.2 < a.freiUntenAb && a.freiUntenAb < a.hoehe);
  const qa = wallpaperQr("max-mustermann-hoellental", "#080808", a.qrGroesse, a.rand);
  assert.ok(Math.abs(qa.links + 4 * qa.modulGroesse - a.rand) < 1e-9);
  assert.equal(masse("iphone").rand, 96);
  assert.equal(nameGroesse("Max", "Mustermann"), 140);
  assert.ok(nameGroesse("Maximiliane", "Schwarzenbach-Oberholzer") < 100);
  assert.equal(logoEinfaerben('<svg fill="#FFFFFF"><rect fill="#fff"/></svg>', "#080808"), '<svg fill="#080808"><rect fill="#080808"/></svg>');
  assert.equal(kurzadresse(BRANDS.hoellental), "Tüchlinger Weg 1, 79400 Kandern");
  assert.equal(kurzadresse(BRANDS.grabner_projects), "Basel");
  assert.equal(wallpaperDateiname("max-mustermann-hoellental", "android"), "wallpaper-max-mustermann-hoellental-android.png");
});

test("Wallpaper B2.3: Kontrast – immer die bessere von fast schwarz und weiß", async () => {
  const { besteFarbe, kontrast, luminanz, DUNKEL, HELL } = await import("./wallpaper-layout.ts");
  assert.equal(besteFarbe(luminanz("#FFFFFF")), DUNKEL);
  assert.equal(besteFarbe(luminanz("#000000")), HELL);
  assert.equal(besteFarbe(luminanz("#9E9D9D")), DUNKEL);
  assert.equal(besteFarbe(luminanz("#343331")), HELL);
  assert.ok(Math.abs(kontrast(luminanz("#FFFFFF"), luminanz("#000000")) - 21) < 1e-9);
});

test("Finishes: sieben aus finishes.json, Farben mit bestem Kontrast, Dateien vorhanden", async () => {
  const { FINISHES, FINISH_KEYS, STANDARD_FINISH, finish, isFinishKey } = await import("./finishes.ts");
  const { besteFarbe, kontrast, luminanz } = await import("./wallpaper-layout.ts");
  assert.deepEqual(FINISHES.map((f) => f.id), [...FINISH_KEYS]);
  assert.equal(STANDARD_FINISH, "shadow");
  assert.equal(finish("shadow").hex, "#343331");
  assert.ok(!isFinishKey("anthrazit"));
  for (const f of FINISHES) {
    // Schrift/QR laut finishes.json = die Farbe mit dem besseren Kontrast zur Lackfläche, mindestens 4,5 : 1.
    assert.equal(f.text.toUpperCase(), besteFarbe(luminanz(f.hex)), `${f.id}: Schriftfarbe`);
    assert.ok(kontrast(luminanz(f.hex), luminanz(f.text)) >= 4.5, `${f.id}: Kontrast`);
    assert.ok(f.logo.endsWith(f.text.toUpperCase() === "#FFFFFF" ? "weiss.svg" : "schwarz.svg"), `${f.id}: Logo`);
    for (const pfad of [f.textur.iphone, f.textur.android, f.logo]) {
      assert.ok(readFileSync(new URL(`../../public${pfad}`, import.meta.url)).length > 0, pfad);
    }
  }
  // Datenbank erlaubt genau diese Finishes.
  const sql = readFileSync(new URL("../../supabase/migrations/20261215_visitenkarten_finish.sql", import.meta.url), "utf8");
  assert.ok(sql.includes(`check (wallpaper_finish in (${FINISH_KEYS.map((k) => `'${k}'`).join(", ")}))`));
  assert.ok(sql.includes("default 'shadow'"));
});

test("Migration 1.22: Bibliothek nur CEO/Admin, nichts öffentlich", () => {
  const sql = readFileSync(new URL("../../supabase/migrations/20261215_visitenkarten_finish.sql", import.meta.url), "utf8");
  assert.ok(sql.includes("alter table public.visitenkarten_hintergruende enable row level security"));
  assert.ok(sql.includes("using ((select public.app_role()) in ('ceo', 'admin'))"));
  assert.ok(sql.includes("revoke all on public.visitenkarten_hintergruende from anon"));
  assert.ok(!/drop\s+column\s+wallpaper_bg_path/i.test(sql.split("-- ─── Rollback")[0]), "rein additiv");
  const alt = readFileSync(new URL("../../supabase/migrations/20261214_visitenkarten.sql", import.meta.url), "utf8");
  const oeffentlich = alt.slice(alt.indexOf("function public.visitenkarte_public"), alt.indexOf("function public.visitenkarte_event"));
  assert.ok(!/wallpaper/.test(oeffentlich), "öffentliche Funktion liefert keine Wallpaper-Felder");
});

test("grabner projects: Ort Basel ohne Straße – Adresse in vCard, aber keine Route", () => {
  const b = BRANDS.grabner_projects;
  assert.equal(kurzAdresse(b), "Basel");
  assert.equal(routenLinks(b), null);
  const v = baueVCard({ vorname: "A", nachname: "B", kartenUrl: "https://x.de/k/a", brand: b });
  assert.ok(v.includes("ADR;TYPE=WORK;CHARSET=UTF-8:;;;Basel;;;Schweiz"));
});

test("Migration 1.22.1: entfernt nur die alte Spalte wallpaper_bg_path, erst nach Prüfung der Übernahme", () => {
  const sql = readFileSync(new URL("../../supabase/migrations/20261216_visitenkarten_bg_path_weg.sql", import.meta.url), "utf8");
  const aktiv = sql.split("-- ─── Rollback")[0].replace(/--.*$/gm, "");
  assert.equal((aktiv.match(/\bdrop\b/gi) ?? []).length, 1, "genau ein drop");
  assert.ok(/alter table public\.visitenkarten drop column if exists wallpaper_bg_path/i.test(aktiv));
  assert.ok(aktiv.indexOf("raise exception") < aktiv.indexOf("drop column"), "Prüfung vor dem Löschen");
});
