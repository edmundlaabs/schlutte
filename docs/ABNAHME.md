# Modul Abnahme (`/abnahme`)

Abnahmeprotokoll und Regiebericht für die Baustelle: Tablet-Begehung auch ohne Internet, Unterschriften, PDF, Ablage, Versand.

## Einrichtung (einmalig)

1. **Migration** `supabase/migrations/20261120_abnahme.sql` im Supabase SQL-Editor ausführen (vorher Backup nach `../Backup/…`). Sie legt die Tabellen `abnahme_*`, RLS, Sperr-Trigger, die Checkout-Funktionen, den privaten Storage-Bucket `abnahme` und die Startvorlagen an. Danach (ab 1.3.0) `20261126_abnahme_abgleich.sql` (Archiv der Protokoll-Stände für den Abgleich) und (ab 1.4.0) `20261127_abnahme_regie_abgleich.sql` (dasselbe für Regieberichte), (ab 1.5.0) `20261128_abnahme_objektfotos.sql` (Fotos vom Objekt auch bei i. O.), (ab 1.7.0) `20261129_abnahme_fotolink.sql` (Online-Link, Foto-Varianten, PDF-Historie), (ab 1.17.0) `20261208_abnahme_zuweisung.sql` (Zuweisungen und deren Mails; am 07.12.2026 eingespielt), (ab 1.18.0) `20261209_abnahme_regie_behebung.sql` (Regie-Zeile ↔ Mangel; am 07.12.2026 eingespielt), (ab 1.8.0) `20261130_abnahme_status_fehlt.sql` (Status „fehlt“; im Supabase SQL-Editor nach `20261129_…` ausführen, vorher Backup; Rollback: `../Backup/abnahme-anpassungen-2026-11-30/rollback/20261130_abnahme_status_fehlt_rollback.sql`). Zuvor (ab 1.2.0) `20261125_abnahme_manuell.sql`: Protokolle ohne Kommission, Herkunft `quelle`, Protokoll-Vorlagen (zwei Startvorlagen).
2. **Zugang**: unter *Admin → Zugänge* den Haken „Abnahme“ pro Mitarbeiter setzen (CEO/Admin haben immer Zugriff). Bestehende Mitarbeiter bekommen ihn nicht automatisch.
3. **Mailversand (Resend)**: Schritt-für-Schritt-Anleitung im Abschnitt „Resend einrichten (ab 1.7.0)“ weiter unten. Nur als Umgebungsvariablen (nie im Code):
   | Variable | Bedeutung |
   |---|---|
   | `RESEND_API_KEY` | API-Key von resend.com |
   | `MAIL_FROM` | Absender, z. B. `Grabner Design <abnahme@deine-domain.de>` (Domain bei Resend verifiziert) |
   | `MAIL_FROM_UPDATES` | Absender der Update-Mails an die Mitarbeiter (`/admin/updates`) und (ab 1.17.0) der Zuweisungs-Mails, z. B. `Schlutte <schlutte@grabner.design>`. Fehlt er, gehen keine Update-/Zuweisungs-Mails raus |
   | `MAIL_COPY_TO` | optional: interne Kopie (BCC), mehrere durch Komma (derzeit nicht gewünscht: leer lassen) |
   | `MAIL_REDIRECT_TO` | Testschutz: gesetzt = alle Mails gehen nur an diese Adresse (kein BCC), Betreff `[TEST → Empfänger]` |
   | `MAIL_CONTACT` | seit 1.13.0 ungenutzt (Kontakt und Reply-To kommen vom durchführenden Mitarbeiter, sonst info@grabner.design) |
   | `NEXT_PUBLIC_PUBLIC_BASE_URL` | Basis des Online-Links, z. B. `https://intern.grabner.design` |
   Ohne Konfiguration wird nichts verschickt; der Versand steht dann als „Fehler: nicht konfiguriert“ im Versandprotokoll und bleibt bei Offline-Vormerkungen erhalten.
4. Tablets: Schlutte auf den **Home-Bildschirm** legen (iPad Safari → Teilen → „Zum Home-Bildschirm“; Android Chrome → App installieren). Nur so behält iOS die lokalen Daten länger als 7 Tage.

## Import: Positionsliste und Auftragsbestätigung (ab 1.16.0)

`/abnahme/import` liest zwei Profacto-Dokumente; das Format wird automatisch erkannt (`erkenneFormat` in `lib/abnahme/parser/pdf-text.ts`) und im Import als „Erkannt: Auftragsbestätigung <AB-Nr.>“ bzw. „Positionsliste“ angezeigt.

- **Einfache Positionsliste**: unverändert (`parser/profacto.ts`, Räume = nummerierte Zeilen ohne Menge, `Z_`/Mehr-/Minderpreis/Krankosten ausgeblendet).
- **Auftragsbestätigung** (`parser/profacto-ab.ts`): erkannt an fettem „Auftragsbestätigung“ auf Seite 1 plus Tabellenkopf mit „Pos.“ und „Bezeichnung“. Spalten werden je Seite aus dem Tabellenkopf gelesen (Pos. rechtsbündig, Anz./ME, Bezeichnung, ab Einzelpreis wird alles verworfen). Kopf: Kommission = Zahl nach „Projekt-Nr.“, Projekt = fette Zeile darunter, Kunde = erste Zeile des Adressblocks, Ort aus der PLZ-Zeile, Abnehmer-Vorschlag aus der Anrede („Hallo Max,“). Räume = fette Zeilen ohne Pos./Anz. (Etage wie „2. OG“ wird abgespalten), Titel bis zu zweizeilig fett, Langtext normal. „Aufwand auf Nachweis“, reine Beträge, Zwischensummen, Überträge, AGB-Zeile und alles ab „Gesamtbetrag Netto“ (Zahlungsbedingungen, Widerruf) werden ignoriert. Alle AB-Positionen sind abnahmerelevant, ohne Prüfpunkte (werden als Ganzes abgenommen).
- **Preise und Summen** landen nirgends im Protokoll. AB-Nr., AB-Datum und Sachbearbeiter stehen nur als Info im Import und werden nicht gespeichert.
- Bei gefundener Kommission gilt weiter der Kundenname aus der Schlutte.
- Ein weiteres Dokument im selben Layout (z. B. Profacto-Angebot) wird in `DOKUMENTE_IM_AB_LAYOUT` ergänzt.

## Zuweisen + Benachrichtigung (ab 1.17.0)

Auf der Protokoll-Detailseite (nur nicht abgeschlossene Protokolle) heißt „Mitarbeiter ändern“ jetzt **„Zuweisen“**. Ablauf bleibt: Erstellen → Protokoll prüfen/ergänzen → Abnahme/Begehung starten; Zuweisen ist eine Online-Aktion ohne Aus-/Einchecken.

- **Auswahl:** aktive Mitarbeiter; markiert „(keine E-Mail)“ und „(kein Zugriff auf Abnahme)“ (Rechte wie `requireAppAccess`: CEO/Admin immer, sonst Haken „Abnahme“). Optional eine **Notiz** (max. 500 Zeichen), die in der Mail steht.
- **Speichern zuerst:** `mitarbeiter_id`/`_name`, `rev + 1` (nur auf dem gelesenen Stand; bei paralleler Änderung Meldung „bitte neu laden“). Danach die Mail; scheitert sie, bleibt die Zuweisung.
- **Mail** an den neuen Mitarbeiter (`lib/abnahme/zuweisung-mail.ts`): Absender `MAIL_FROM_UPDATES` (kein Rückfall auf `MAIL_FROM`), Reply-To = E-Mail der Person, die zuweist (ohne gültige Adresse kein Reply-To und kein „antworten“-Satz). Betreff „Abnahmeprotokoll vorbereitet – Kunde, Projekt“ (ohne Projekt „Kommission Nr.“, ohne beides nur Kunde). Link `<Basis>/abnahme/protokoll/<id>`; Basis aus `lib/app-url.ts`: `NEXT_PUBLIC_APP_URL` → `NEXT_PUBLIC_PUBLIC_BASE_URL` → `https://intern.grabner.design`. Nicht angemeldet führt der Link über `/login?next=…` nach dem Login zurück aufs Protokoll (nur relative Ziele).
- **Keine Mail** bei Selbstzuweisung, ohne E-Mail („Gespeichert, keine Mail – keine E-Mail hinterlegt“) und ohne Zugriff auf Abnahme (Hinweis „Link funktioniert für ihn nicht“). Fehlt `MAIL_FROM_UPDATES`/`RESEND_API_KEY`: „Gespeichert, Mail nicht verschickt: nicht konfiguriert“. Der bisherige Mitarbeiter wird nicht informiert.
- **Anzeige:** unter „Mitarbeiter“ „zugewiesen von … am …“ und Status der letzten Benachrichtigung (gesendet / Fehler / keine Mail). **„Benachrichtigung erneut senden“** schickt die Mail an den aktuell Zugewiesenen mit der zuletzt gespeicherten Notiz (nicht sichtbar, wenn man selbst zugewiesen ist).
- **Daten:** Tabelle `abnahme_zuweisungen` (Migration `20261208_abnahme_zuweisung.sql`, eine Zeile je Zuweisung bzw. erneutem Senden, `erneut = true`); `abnahme_versand` (Kundenversand) bleibt unberührt.
- **Abgleich/Sync:** Die Zuweisung erhöht `rev`, ein Gerät mit älterem Stand muss abgleichen; die Server-Zuweisung ist vorausgewählt, solange der Mitarbeiter auf dem Gerät nicht selbst geändert wurde (auch bei Kopien ohne gemeinsamen Stand). Ein Sync ohne Versionsangabe führt zum Abgleich statt zu überschreiben; fehlt der Mitarbeiter im Gerätestand, bleibt der vom Server.
- **Testen** nur mit gesetztem `MAIL_REDIRECT_TO` (Betreff `[TEST → …]`, Vermerk „umgeleitet an …“ auf der Seite).

## Mängel in die Gerda (ab 1.27.0)

Auf der Mängelliste (Karte „Gerda“) und auf der Protokollseite (Karte „Mängelliste nach Abschluss“) steht **„In Gerda übertragen“** – für alle mit Zugriff auf „Abnahme“, nur bei abgeschlossenen Protokollen.

- **Vorschau-Dialog:** Gerda-Person (des durchführenden Mitarbeiters), Anzahl, Liste der Punkte (Raum – Titel, Art, Frist), aufklappbar die nicht übertragenen (extern verantwortet / bereits behoben).
- **Umfang:** Punkte der Arten Mangel, Fehlt, Nicht prüfbar aus `abnahme_behebung`; nicht `verantwortlich = 'extern'`, nicht behoben. Ohne Zuordnung gilt Mangel/Fehlt als intern (wie in der Anzeige).
- **Hauptaufgabe:** „Mängel Abnahme {TT.MM.JJJJ}{ – Titel}“ (Datum = Abnahme-Datum), Aufgabe = Projekt + Link `<Basis>/abnahme/protokoll/<id>/behebung`, Kunde/Kommission aus dem Protokoll, Frist = früheste Frist der Teilaufgaben, Priorität 2. Kunde wird in `gerda_customers` angelegt (wie beim manuellen Anlegen in Gerda).
- **Teilaufgaben:** „{Raum} – {Titel}“, Aufgabe „Mangel: Bemerkung“ / „Fehlt“ / „Nicht prüfbar“, Frist des Punkts, Priorität 2, Reihenfolge der Mängelliste.
- **Person:** alles an den durchführenden Mitarbeiter (`abnahme_protokolle.mitarbeiter_id`) über dessen Gerda-Person (`employees.gerda_person`, siehe `docs/GERDA.md`).
- **Blockiert mit Meldung:** nicht abgeschlossen, kein durchführender Mitarbeiter, keine Gerda-Person zugeordnet, keine übertragbaren Punkte / alles schon in Gerda.
- **Später neue Punkte:** der Knopf heißt dann „x neue Punkte zu Gerda hinzufügen“ und hängt nur diese an dieselbe Hauptaufgabe (wurde die Hauptaufgabe in Gerda gelöscht, entsteht eine neue). Kein Doppelanlegen: `abnahme_gerda_links.behebung_id` ist eindeutig, die Übertragung läuft in `abnahme_gerda_uebertragen()` in einer Transaktion mit Sperre je Protokoll (Service-Rolle, weil Gerda-RLS den Gerda-Zugriff verlangt).
- **Abgleich nur Abnahme → Gerda** (Trigger `abnahme_behebung_gerda_abgleich` auf `behoben_at`): „behoben“ hakt die Teilaufgabe ab, Zurücknehmen öffnet sie wieder; Datum ändern ändert nichts. Hauptaufgabe erledigt, wenn alle noch vorhandenen übertragenen Teilaufgaben erledigt sind, sonst offen. In Gerda gelöschte Teilaufgabe: Verknüpfung bleibt, Abgleich überspringt sie still, der Knopf bietet sie nicht erneut an. Ein Fehler im Abgleich blockiert „behoben“ nie (Warnung im Log). Ein Haken in Gerda ändert die Mängelliste nicht – dort bleibt das Nachher-Foto Pflicht.
- Code: `lib/gerda/uebertragung.ts` (rein, Test), `lib/data/abnahme-gerda.ts`, `components/abnahme/GerdaUebertragen.tsx`, Actions `gerdaVorschauAction`/`uebertrageInGerdaAction`. Migration `20261218_abnahme_gerda.sql`.

## Kulanz (ab 1.16.0)

Positionsmerkmal `kulanz` (Spalte `abnahme_positionen.kulanz`, Migration `20261207_abnahme_kulanz.sql`, vor dem Deploy im SQL-Editor ausführen; Rollback im Backup `../Backup/abnahme-ab-import-2026-12-07/rollback/`).

- **Aus der AB**: eine eigene Zeile „Kulanz“ unter einer Position (oder „Kulanz“ im Titel) setzt das Merkmal; die Zeile verschwindet aus dem Langtext.
- **Bearbeiten**: Schalter im Import/Editor (Badge „Kulanz“) und im Positions-Dialog der Begehung („Auf Kulanz ausgeführt“).
- **Anzeige**: Begehung „· Kulanz“ in Messing am Titel; PDF „· Kulanz“ / „· Goodwill“ hinter dem Positionstitel und in der Gesamtübersicht „Auf Kulanz ausgeführt: Pos. 2, 3, 6“ (nur wenn es Kulanz-Positionen gibt); Online-Protokoll `/p/` genauso. Versand-Mail unverändert.
- Abgeschlossene Protokolle und ihre PDFs bleiben unverändert (alle bestehenden Positionen `false`).

## Neues Protokoll (ab 1.2.0)

`/abnahme/neu` bietet zwei Wege: **Aus Profacto-PDF** (`/abnahme/import`) und **Manuell / aus Vorlage** (`/abnahme/neu/manuell`). Anlegen braucht Internet; danach optional gleich offline auf dem Gerät speichern.

- **Kunde und Kommission** (gemeinsame Komponente `KundeKommissionAuswahl`, in Import und Editor): *Bestehende suchen* (Typeahead über Kommissionsnummer, Kunde, Projekt; Auswahl übernimmt Nummer, Kunde, Projekt; Kunde bleibt editierbar), *Neu anlegen* (6 Ziffern, Duplikatprüfung; die Kommission entsteht erst beim Speichern des Protokolls) oder *Ohne Kommission* (Kleinauftrag, nur Kunde Pflicht, keine Zeile in `commissions`). Im Import wird die Nummer aus der PDF gesucht (gefunden = bestehend, sonst „neu“ vorbelegt).
- **Manueller Editor**: Kopf (Kunde/Kommission, Ort, Bezeichnung, Sprache, Kunden-E-Mail), Räume (anlegen, umbenennen, Etage, Material, Reihenfolge, löschen), Positionen je Raum (Nr. fortlaufend und änderbar, Titel Pflicht, Menge, Einheit, Beschreibung, Möbeltyp-Vorlage → Prüfpunkte), Prüfpunkte umbenennen/löschen/ergänzen, Positionen zwischen Räumen verschieben. Eingaben werden bis zum Anlegen in localStorage zwischengespeichert (Banner „Entwurf wiederherstellen“, „Verwerfen“).
- **Protokoll-Vorlagen** (`/abnahme/vorlagen?bereich=protokoll`, CEO/Admin): komplette Sets aus Räumen, Positionen (mit Möbeltyp-Verweis und/oder eigenen Prüfpunkten). Im Editor „Aus Vorlage einfügen“ (mehrfach möglich, gleichnamige Räume werden zusammengeführt, neue IDs, Status offen; fehlt/inaktiv die Möbeltyp-Vorlage: Hinweis). „Als Vorlage speichern“ übernimmt nur die Struktur.
- **Ohne Kommission** durchgängig: Anzeige „ohne Kommission“, Ablage-Filter „Nur ohne Kommission“, PDF-Kopf und -Fuß, Dateiname `Abnahme_ohne-Kommission_<Kunde-kurz>_<JJJJ-MM-TT>.pdf`, Versand-Text ohne Kommissionsteil, Sync (nur Kunde Pflicht). Eine Kommission lässt sich auf der Protokollseite nachträglich zuordnen (nicht abgeschlossen, nicht ausgecheckt).
- Herkunft `quelle` (`profacto` / `manuell` / `vorlage`) steht am Protokoll und auf der Detailseite. Ohne Original-PDF entfällt „Original-Positionsliste“; der PDF-Anhang „nicht Gegenstand der Abnahme“ erscheint nur bei ausgeblendeten Positionen.

## Ablauf

1. **Import (Werkstatt, online)** `/abnahme/import`: Profacto-PDF „Einfache Positionsliste“ oder (ab 1.16.0) Auftragsbestätigung wählen. Das PDF wird im Browser gelesen (pdf.js). Prüfansicht: Kommission und Kunde (Pflicht; Kunde editierbar, Profacto schneidet ab), Projekt, Ort, Sprache, Räume/Positionen verschieben (Auswahl → „Verschieben nach …“), Räume umbenennen/neu/Etage, ausgeblendete Positionen einblenden und aufnehmen, Prüfpunkt-Vorlage je Position. Kommission wird über die Nummer mit `commissions` verknüpft; fehlt sie, wird sie auf Wunsch angelegt. Original-PDF wird im Storage abgelegt. Eigene Positionen lassen sich schon hier je Raum hinzufügen. Nach dem Anlegen wird das Protokoll standardmäßig **automatisch auf diesem Gerät offline gespeichert** (ausgecheckt, Daten und App-Shell im Cache); abwählbar, wenn ein anderes Tablet die Begehung macht.
2. **Für Baustelle laden** `/abnahme/begehung` (Tablet, online): Protokoll wird für dieses Gerät ausgecheckt und komplett in IndexedDB gespeichert.
3. **Begehung (offline möglich)**: Übersicht mit Fortschritt je Raum → eine Seite je Raum (Weiterklicken oder nach links/rechts wischen; ab 1.8.0 **nach Etagen gegliedert**, die Reihenfolge folgt den Etagen). Pro Position/Prüfpunkt i. O. / Mangel / **fehlt** / nicht prüfbar. Mangel: Bemerkung Pflicht, Fotos (Kamera oder ab 1.26.1 „Aus Ordner wählen“ – Galerie/Dateien, mehrere auf einmal; lokal auf max. 1600 px komprimiert), optional Frist. „fehlt“ (ab 1.8.0): Bemerkung, Fotos und Frist optional; zählt als geprüft, ist aber ein offener Punkt wie ein Mangel (rote Karte, rot im PDF/Online-Link, im Nachtrag als erledigt wählbar). „Alle Positionen im Raum i. O.“ mit einem Tipp; mehrere Positionen auswählen und gemeinsam setzen. Freie Bemerkungen je Raum und gesamt. **Eigene Positionen und Prüfpunkte** lassen sich jederzeit nachträglich hinzufügen (auch offline): „+ Eigene Position hinzufügen“ im Raum (mit Vorlage und/oder freien Prüfpunkten), „Prüfpunkt hinzufügen“ an jeder Position; selbst angelegte Positionen (Nr. N1, N2 …) und alle Prüfpunkte sind wieder entfernbar. **Positionen verwalten**: an jeder Position (auch aus dem Import) „Position bearbeiten“ (Nr., Titel, Menge, Einheit, Beschreibung), „Position löschen“ (mit Mängeln, Fotos, Unterschriften; mit Rückfrage) und ↑ Hoch / ↓ Runter für die Reihenfolge im Raum. Die Reihenfolge wird beim Abgleich nicht als eigener Unterschied geführt (bei Abweichung gilt die Reihenfolge dieses Geräts).
4. **Abschluss**: Teilnehmer, Ort, Datum/Uhrzeit (ab 1.26.3 bis zum Abschluss änderbar; wird beim Abschließen zum Abschluss-Zeitpunkt, also überall dasselbe Datum; ohne Änderung der Zeitpunkt des Abschlusses), Zeitpunkt der Unterschriften neben dem Bild änderbar, **genau zwei Unterschriften** (ab 1.8.0; keine Raum- und Mangel-Unterschriften mehr): Kunde / Abnehmer (Name editierbar; beim Unterschreiben vorbelegt mit „Kunde / Abnehmer“ aus den Kopfdaten, im PDF steht der Name auch ohne Unterschrift unter der Linie) und durchführender Hauptmitarbeiter, beide Pflicht. Das PDF wird lokal erzeugt, danach ist das Protokoll gesperrt. Kunden-E-Mail angegeben → automatischer Versand nach dem Sync.
5. **Sync und Abgleich (ab 1.3.0, kein Auschecken mehr bei Protokollen)**: Mehrere Geräte und das Büro dürfen dasselbe Protokoll bearbeiten. Jedes Gerät merkt sich den letzten gemeinsamen Stand (`basis`) und die Server-Version (`rev`). Beim Sync prüft der Server die Version: stimmt sie, wird gespeichert wie bisher. Weicht sie ab (z. B. anderes Tablet oder Büro hat zwischenzeitlich geändert, auch Mitarbeiter-/Kommissionswechsel auf der Protokollseite), wird nichts überschrieben; das Protokoll zeigt „Abgleich nötig“ und den Knopf **Abgleichen**. Der Dialog listet alle Unterschiede (Kopf, Räume, Positionen, Prüfpunkte, Mängel, Fotos, Unterschriften) und wer geändert hat (dieses Gerät / Server / beide = Konflikt). Je Eintrag wählst du „Dieses Gerät“ oder „Server“; angezeigt wird, ob dabei hinzugefügt, ersetzt oder gelöscht wird. Änderungen an verschiedenen Stellen sind vorausgewählt, bei Konflikten gilt vorab der Stand dieses Geräts. Danach werden **beide Stände archiviert** (Tabelle `abnahme_staende`, auf der Protokollseite „Frühere Stände“, JSON-Download) und das Ergebnis gespeichert. Ein auf dem Gerät schon abgeschlossenes Protokoll lässt sich nur als Ganzes übernehmen (das PDF ist aus diesem Stand entstanden). Dasselbe gilt für den **Regiebericht** (ab 1.4.0): kein Checkout, Abgleich von Kopf, Arbeitszeilen und Kundenunterschrift, Archiv in `abnahme_regie_staende`.
5a. **Sync**: automatisch, sobald Internet da ist (Ereignis „online“, App sichtbar, alle 30 s). Status je Protokoll: „lokal gespeichert“ / „synchronisiert“ / „Sync-Fehler“.
6. **Ablage** `/abnahme` (PC/Tablet): Suche und Filter (Kommission, Kunde, Typ, Status, Mitarbeiter, Datum), offene Mängel markiert, PDF-Download, Versand/Erneut senden, Versandprotokoll.
6aa. **Bearbeiten (ab 1.6.0)**: Auf der Protokoll- bzw. Regiebericht-Seite lädt „Bearbeiten“ den Stand auf das aktuelle Gerät (nichts wird überschrieben, wenn schon eine lokale Kopie existiert) und öffnet die Begehung/Bearbeitung – Räume, Positionen, Prüfpunkte, Mängel bzw. Zeilen. „Kopfdaten ändern“ bearbeitet die Kopffelder online (erhöht die Version, Tablets gleichen beim Sync ab). Löschen geht auch direkt in der Ablage.
6a. **Regiebericht löschen** (ab 1.4.0): auf der Regiebericht-Seite „Regiebericht löschen“ (Zeilen, Kundenunterschrift, PDF, Versandprotokoll, archivierte Stände); nicht abgeschlossene darf jeder mit Zugang löschen, abgeschlossene nur CEO/Admin; Tablets melden beim nächsten Sync „gelöscht“.
6b. **Löschen**: auf der Protokoll-Seite „Protokoll löschen“ (entfernt Räume, Positionen, Mängel, Fotos, Unterschriften, Original-PDF, erzeugtes PDF, Versandprotokoll und alle Nachträge). Nicht abgeschlossene Protokolle (z. B. falscher Import) darf jeder mit Zugang löschen, abgeschlossene nur CEO/Admin. Im Import gibt es „Import verwerfen“ (vor dem Anlegen). Eine ausgecheckte Kopie auf dem Tablet meldet beim nächsten Sync „gelöscht“ und lässt sich über „Lokal verwerfen“ entfernen; sie wird nicht neu angelegt.
7. **Nachtrag**: im Protokoll offene Mängel als erledigt wählen → neue Version (die alte bleibt unverändert). Der Nachtrag wird wieder auf dem Tablet geladen, unterschrieben und abgeschlossen.
8. **Regiebericht**: `/abnahme/begehung` → „Neuer Regiebericht“ (Kommission und Kunde Pflicht, Kopf vorbefüllt aus Kommission/letztem Dokument). Zeilen mit Datum, Beschreibung, Menge, Länge, Breite, Stärke, km, Stunden je Rolle (Meister, Monteur, Lehrling, Helfer; 0,5er-Schritte), Summen, „anerkannt, den …“ (ab 1.26.3 bis zum Abschluss wählbar) + Kundenunterschrift (Name vorbelegt mit dem Auftraggeber aus dem Kopf, im PDF unter der Linie auch ohne Unterschrift). Gleiche Technik: offline, Sync, PDF (A4 quer, DE/EN), Ablage, Versand.

## Version 1.8.0 (2026-11-30): Raum-Sprung, Etagen, „fehlt“, PDF-Vorschau, Dunkelmodus, eine Unterschrift

- **Raum-Sprung behoben**: Ursache war der Wisch-Startpunkt (`pointerdown`) in `RaumSeite`, der bei Touch-Scrollen (`pointercancel`) stehen blieb und beim nächsten Tipp (z. B. „+ Eigene Position hinzufügen“) gegen den neuen Tipp gerechnet wurde (|dx| > 90 → Raumwechsel). Zusätzlich adressiert die Ansicht Räume jetzt über die **Raum-ID** (`#raum-<id>`, alte `#raum-<index>`-Adressen werden weiter gelesen und umgeschrieben). Nach „Position hinzufügen“ bleibt die Ansicht im Raum und scrollt zur neuen Position. Logik: `lib/abnahme/ansicht.ts` (+ Test).
- **Etagen** (nur Begehung): Übersicht und Raum-Tabs nach Etage gruppiert (`raeumeNachEtage` in `logic.ts`), Fortschritt je Etage, „Ohne Etage“ am Ende. PDF, Online-Link, Editor unverändert.
- **Status „fehlt“** (vierter Status, nur für Positionen und Prüfpunkte): rote Fläche, eigenes Symbol, Chip; „Alle i. O.“ und Mehrfachauswahl überschreiben ihn nicht. PDF: eigene Spalte in der Gesamtübersicht, rot markiert, in der Mängelliste als „M<n> · fehlt“. Online-Link: eigene Spalte, rote Fläche. Auf Englisch „missing“.
- **PDF-Vorschau auf der Seite** (`components/abnahme/PdfVorschau.tsx`, pdf.js Legacy-Build, Worker lokal unter `/pdfjs/`, vom Service Worker vorgehalten): im Abschluss der Begehung (Vorschau und „PDF ansehen“) und auf `/p/<token>` („PDF ansehen“, lädt nur das ohnehin verlinkte PDF über `/p/<token>/pdf?inline=1`, gleiche Token-Prüfung/Rate-Limit). Zoom per Pinch oder +/−, Seitenzähler, Download. Beim Öffnen der Begehung wird die Vorschau einmal online vorgeladen (Cache für offline). **pdf.js aktualisieren:** `cp node_modules/pdfjs-dist/legacy/build/pdf.worker.min.mjs public/pdfjs/` und `public/pdfjs/VERSION.txt` anpassen (ein Test prüft die Übereinstimmung).
- **Dunkelmodus**: Platzhalter, deaktivierte Felder, Datumsfelder, Checkboxen, Dialoge und Unterschriftsfeld (weiß, mit sichtbarem Rahmen) angepasst; hart codierte Farben durch Tokens ersetzt; `/p/`-Seite: Rot im Dunkelmodus korrigiert; Licht-Schalter im Header setzt jetzt `data-theme="light"` (zuvor Attribut entfernt → unter System-Dunkel blieb es dunkel).
- **Eine Unterschrift am Schluss**: Raum- und Mangel-Unterschriften entfallen in UI, Pflichtprüfung, PDF und Online-Ansicht. Alte Daten bleiben unverändert (nicht angezeigt, nicht verlangt, Abgleich funktioniert weiter).

PDF-Dateinamen: `Abnahme_<Kommission>_<Kunde-kurz>_<JJJJ-MM-TT>.pdf`, `Regiebericht_<Kommission>_<Kunde-kurz>_<JJJJ-MM-TT>.pdf`.

**Begehung (ab 1.5.0)**: Statusknöpfe mit Symbolen (Haken, Hammer, X). Jede Position hat „Foto vom Objekt“ (Kamera, ab 1.26.1 daneben ein Ordner-Knopf für Galerie/Dateien; auch je Prüfpunkt; mehrere Fotos, lokal komprimiert, im Sync hochgeladen) – gedacht auch für i. O.; das Foto ist optional, die Position zeigt bei i. O. ohne Foto einen Hinweis. Im PDF stehen die Objektfotos unter den Prüfpunkten der Position. Räume lassen sich in der Begehung hinzufügen, umbenennen (Name, Etage) und löschen (in der Übersicht und im Raum) (samt Positionen, Mängeln, Fotos, Unterschriften; mit Rückfrage, auch offline).

**Durchführender Mitarbeiter**: wählbar im manuellen Editor, im Abschluss der Begehung (auch offline, aus der geladenen Mitarbeiterliste) und auf der Protokollseite über „Zuweisen“ (online, solange nicht abgeschlossen; ab 1.17.0 mit Mail, siehe oben).

**Navigation**: die Seitenleiste lässt sich ab 768 px über ‹ aus- und mit ☰ wieder einblenden (merkt sich das Gerät). **Prüfpunkt-Vorlagen** (CEO/Admin): `/abnahme/vorlagen`, je Möbeltyp eigene Punkte „Deutsch | English“; im Import und in der Begehung lassen sich zusätzlich eigene Prüfpunkte je Position ergänzen.

## Technik

- **Parser** `lib/abnahme/parser/`: `pdf-text.ts` liest Textstücke mit Position und Schrift (pdfjs-dist), `profacto.ts` ordnet sie. Regeln: Seitenkopf ignorieren (Grundlinie < 95 pt); Kopf Seite 1 dreispaltig (Kommission x < 80, Projekt x < 260, Kunde x ≥ 260); Positionszeile = Ganzzahl bei x < 80; Menge x ≈ 95, Einheit x ≈ 146; Titel = fette Textstücke bzw. alles hinter dem „/“; Folgezeilen = Langtext (auch über Seitenumbruch). Ohne Menge = Raum. Ausgeblendet: Artikel `Z_…`, „Mehrpreis“, „Minderpreis“, „Krankosten“. Doppelte/fehlende Nr. werden nicht abgewiesen, sondern gewarnt. Test mit der Beispiel-PDF: `lib/abnahme/parser/profacto.test.ts` (liegt bewusst nur lokal in `__fixtures__/`, in `.gitignore`; ohne Datei werden die Tests übersprungen).
- **Dokumentmodell** `lib/abnahme/types.ts`, DB-Abbildung `mapping.ts`, Fachlogik `logic.ts` (rein, getestet).
- **Offline**: `public/sw-abnahme.js` (Scope `/abnahme/`, Header `Service-Worker-Allowed` in `next.config.ts`). Cache der Begehungs-Shell `/abnahme/begehung` (network-first, 3 s), `_next/static`, Schriften, Logo cache-first. Alles andere unberührt, die übrige Schlutte bleibt online-only. Alle Begehungs- und Regie-Ansichten laufen in dieser einen Client-Seite (Navigation per URL-Hash), damit offline kein Next-Routing nötig ist. Daten in IndexedDB (`schlutte-abnahme`: `docs`, `blobs`, `meta`), jede Eingabe wird sofort geschrieben. Die Shell-Seite enthält keine nutzerbezogenen Daten.
- **Sync** `lib/abnahme/offline/sync.ts` + `/api/abnahme/sync`: erst Fotos/Unterschriften/PDF in den Storage, dann ein JSON-Upsert (Reihenfolge Protokoll → Kinder → bei Abschluss zuletzt der Statuswechsel). Client-UUIDs machen es idempotent. Konflikte: Protokolle und Regieberichte werden nicht mehr ausgecheckt; Versionsprüfung über `rev` plus Abgleich (`lib/abnahme/abgleich.ts`, `regie-abgleich.ts`, Dialog `AbgleichDialog`). Die Checkout-Funktionen in der Datenbank (`abnahme_checkout`/`abnahme_release`) bleiben bestehen, werden aber nicht mehr aufgerufen.
- **PDF** `lib/abnahme/pdf/` (pdf-lib, Plex Sans, Farben aus tokens.css): läuft im Browser, also auch offline. Inhalt: Kopf, Gesamtübersicht, je Raum Materialangaben + Positionen + Prüfpunkte + Status + Langtexte, Mängelliste mit Fotos, Unterschriften, Schluss, Anhang „nicht Gegenstand der Abnahme“, Fuß „Seite x von y“. DE/EN über `lib/abnahme/i18n.ts`. Layout „Dokument“ (seit 1.1.1): offizielles Grabner-Design-Logo als Vektor (`pdf/logo.ts`), nummerierte Abschnitte links mit Messing-Unterstrich, Inhalt rechts; Mängel (M1, M2 …) in Ochsenblut mit Fotos an der Position und groß in der Mängelliste (Fotos M1.1, M1.2 …).
- **Mail** `lib/mail/send.ts` (Resend per `fetch`), Versandlogik `lib/abnahme/versand-server.ts`. Offline ausgelöst = Vormerkung in IndexedDB, nach dem Sync verschickt.

## iPad / Android: Speicher und Grenzen

- iOS Safari löscht Website-Daten nach 7 Tagen ohne Nutzung, **nicht** bei installierter Home-Bildschirm-App. Die Begehungsliste zeigt Speicherbelegung und ob dauerhafter Speicher bestätigt ist (`navigator.storage.persist()`).
- Eine Begehung braucht grob 20–30 MB (Fotos ≈ 0,3–0,5 MB). Ungesyncte Daten gehen verloren, wenn die Browserdaten gelöscht werden: deshalb Statusanzeige „lokal gespeichert“ und Sync-Knopf.
- iOS kennt kein Background Sync: der Sync läuft, wenn die App offen ist.
- Abgelaufene Anmeldung: Die Begehung bleibt nutzbar; der Sync verlangt eine gültige Sitzung („Bitte erneut anmelden“), danach geht es weiter.
- Ein Tablet-Wechsel mitten im Protokoll: erst „Vom Gerät entfernen“ (synchronisiert und gibt frei) oder Admin-Freigabe.
- Beim Abmelden bleiben lokale Daten und der Shell-Cache auf dem Gerät. Tablets nur für Mitarbeiter verwenden.

## Tests

`npm test` (Parser, Fachlogik inkl. Status „fehlt“ und Etagen, Ansicht/Hash-Auflösung, pdf.js-Worker-Version, Dateinamen, PDF-Vollständigkeit, Nachtrag, Regiebericht, Token, Foto-Fallback, Mail-Umleitung und -HTML, Trigger-Ausnahme, QR im PDF, Online-Seite). Die Parser- und PDF-Tests gegen die echte Profacto-Datei laufen nur, wenn `lib/abnahme/parser/__fixtures__/Ang0--1731724496.pdf` vorhanden ist.

## Resend einrichten (ab 1.7.0)

> **Stand 27.11.2026: Resend ist noch nicht eingerichtet.** Mails werden noch **nicht automatisch an Kunden gesendet**. Beim Abschluss mit Kunden-E-Mail steht der Versand als „Fehler: nicht konfiguriert“ im Versandprotokoll; er wird später **nicht** automatisch nachgeholt (nur per „Erneut senden“). Das PDF und der Online-Link sind davon unabhängig und funktionieren (Link z. B. aus der Protokollseite kopieren und selbst weitergeben). Offen: Domain bei Resend verifizieren (noch keine DNS-Einträge für `grabner.design`) oder eine andere Domain/Subdomain verwenden; bis dahin nur der Resend-Testabsender `onboarding@resend.dev`, der ausschließlich an die Adresse des Resend-Kontos liefert.

Stand: Resend-Account und API-Key vorhanden, Domain noch nicht verifiziert. **Solange getestet wird, `MAIL_REDIRECT_TO` setzen** – dann geht keine Mail an einen Kunden.

1. **Domain bei Resend:** resend.com → *Domains* → *Add Domain* → `grabner.design`, Region **EU** (Irland). Resend zeigt DNS-Einträge: DKIM (TXT `resend._domainkey`), SPF/MX für die Send-Subdomain (`send`), optional DMARC (TXT `_dmarc`, z. B. `v=DMARC1; p=none;`). Alle beim DNS-Anbieter von `grabner.design` eintragen, in Resend *Verify DNS Records*, warten bis **Verified**.
2. **Vercel:** Project → Settings → Environment Variables, jeweils **Production und Preview**:
   - `RESEND_API_KEY` = API-Key
   - `MAIL_FROM` = `Grabner Design <noreply@grabner.design>`
   - `MAIL_REDIRECT_TO` = eigene Testadresse (**solange getestet wird**)
   - (`MAIL_CONTACT` wird seit 1.13.0 nicht mehr gebraucht)
   - `NEXT_PUBLIC_PUBLIC_BASE_URL` = `https://intern.grabner.design`
   - **Kein** `MAIL_COPY_TO` (keine interne Kopie).
   Danach **Redeploy** (Variablen gelten erst für neue Deployments; `NEXT_PUBLIC_…` wird beim Build eingebettet).
3. **Livegang:** nur `MAIL_REDIRECT_TO` löschen und neu deployen.
4. **Sicherheit:** Fehlgeschlagene automatische Versände („nicht konfiguriert“) werden nie automatisch nachgeholt – weder vom Server noch von einem Tablet. Nur „Senden / Erneut senden“ verschickt dann noch. Das Versandprotokoll zeigt Umleitungen („umgeleitet an …“).
5. Empfohlen: Vercel → Firewall → Rate-Limit-Regel auf `/p/*` (die App begrenzt Fehlversuche nur je Serverinstanz).

## Online-Protokoll (ab 1.7.0)

- **Link:** `${NEXT_PUBLIC_PUBLIC_BASE_URL}/p/<token>`; der Token (192 Bit) entsteht beim Abschluss auf dem Gerät, jede Version hat einen eigenen. Die Seite braucht keine Anmeldung, zeigt das komplette Protokoll (Mängel zuerst), Fotos mit Lightbox (Zoom, Wischen, Zähler) und den PDF-Download. Unbekannte, deaktivierte oder nicht abgeschlossene Links zeigen dieselbe 404 „Link ungültig oder deaktiviert“.
- **PDF:** Seite 1 enthält QR-Code (28 mm) und Link; die Mängelliste verweist auf „Fotos in voller Auflösung“. Das PDF entsteht offline mit QR.
- **Büro** (Protokollseite, Karte „Online-Link und PDF“): kopieren, öffnen, QR anzeigen, Status. CEO/Admin: *Link deaktivieren/aktivieren*, *Neuen Link erzeugen* (der alte Link und der QR im alten PDF werden ungültig; danach direkt *PDF neu erzeugen*), *PDF neu erzeugen* (seit 1.12.0 interne und Mail-Fassung; auch für Protokolle von vor 1.7: Token wird angelegt; Inhalt und Unterschriften unverändert; die bisherigen PDFs bleiben unter „Ältere Fassungen“).
- **Fotos (neue):** Original (volle Auflösung), 1600 px (PDF/Begehung), 600 px (Vorschau). Originale laden nach dem Sync einzeln im Hintergrund hoch („Originale: 12 / 18“, App offen lassen); „Vom Gerät entfernen“ ist bis dahin gesperrt. Warnung bei knappem Speicher (< 400 MB frei oder > 85 % belegt). Alte Fotos haben nur die 1600-px-Datei und werden überall als Fallback genutzt.
- **Lokal prüfen:** `npm run dev`, dann `/p/DEMO_FIXTURE_DEMO_FIXTURE_DEMO__` (nur im Entwicklungsmodus, Demo-Daten ohne Datenbank).

## Version 1.9.0 (Dezember 2026)

- **Eingabe/iPad:** `EingabeSchutz` (Attribute, visualViewport), `EntprelltFeld`, `.abn-modal` mit dvh.
- **Offen-Liste** (`#offen`), **Mangel löschen** (`loescheMangel`), **Kundenwünsche** (`#wuensche`, Tabelle `abnahme_kundenwuensche`, eigener PDF-Abschnitt, nicht in der Mängelstatistik).
- **Abschluss:** Abnehmer-Name, Pflegeanleitung, mehrere E-Mails (kommagetrennt in `kunde_email`, ein Versand je Adresse).
- **Behebungsliste:** `abnahme_behebung`, Seite `/abnahme/protokoll/[id]/behebung`, Verantwortlich intern/extern; **2. Abnahme** (`erzeugeZweiteAbnahme`, `folge_von`).
- **Mail-PDF:** komprimierte Fassung beim Abschluss (`pdfmail:<id>` → `pdf_mail_path`); Versand nutzt nur diese.
- Nicht enthalten: Online-Ansicht (/p/…) und Protokollabgleich kennen Kundenwünsche noch nicht (Folgeaufgabe).
- Migration: `supabase/migrations/20261201_abnahme_190.sql` (Rollback unter `Backup/abnahme-190-2026-12-02/`).

## „Aktualisieren“ (1.9.1)

Knopf unter der Abnahme-Navigation (`AktualisierenKnopf`): Ablage = `router.refresh()` (Server-Komponente, Filter in der URL bleiben), Begehung = Event `abnahme-sync`. Erreichbarkeitsprüfung über `/api/abnahme/liste` (liefert jetzt `rev`; bei geöffnetem Protokoll mit neuerer Server-Revision nur ein Hinweis, nie Überschreiben). Automatisch bei `visibilitychange`/`focus`, höchstens einmal pro Minute und nicht während der Eingabe. „Neue Protokolle“ über `lib/abnahme/ablage-stand.ts` (Ablage meldet ihre IDs per `AblageStand`).

## Nachtragsliste (1.10.0)

Seite `/abnahme/protokoll/[id]/nachtraege` (Knopf „Nachträge öffnen“ bei der Mängelliste). Nachträge = Kundenwünsche des Protokolls. Interne Stunden je Nachtrag und Mitarbeiter (`abnahme_nachtrag_zeiten`), Erledigt-Stand (`abnahme_nachtrag_status`), ohne Sperr-Trigger (bleibt nach dem Abschluss bearbeitbar). PDF wird im Browser erzeugt (`lib/abnahme/pdf/nachtragsliste.ts`), über `/api/abnahme/nachtragsliste` unter `protokoll/<id>/nachtragsliste.pdf` abgelegt (`abnahme_nachtragslisten`) und auf der Kommissionsseite verlinkt (`KommissionAbnahme`). „In 2. Abnahme übernehmen“ legt Text und Stelle als Kundenwünsche an (ohne Fotos und Stunden) und erhöht dessen `rev`. Stunden erscheinen nie im Kundenprotokoll. Rollback: `Backup/abnahme-nachtragsliste-2026-12-03/`.

## Sync-Pfade (1.10.1)

`lib/abnahme/pfade.ts`: deterministische Pfade (`pfadFuer`), Ableitung fehlender Pfade bei jedem Sync (`leitePfadeAb`), Warnung (`pfadWarnungen`, auch in der Sync-Antwort als `warnungen`), Meldung bei 413 (`uploadFehlerText`). Reparaturskript (nur lesend): `scripts/abnahme-reparatur-pfade.sql`.

## Version 1.18.0 (07.12.2026): Regiebericht wieder da, Übernahme aus der Mängelliste

- **Regiebericht eingeblendet** (`REGIE_AKTIV = true`): Menüpunkt, „Neuer Regiebericht“ in der Begehung, Ablage-Filter, „Für Baustelle laden“.
- **Aus der Mängelliste:** je Punkt „für Regiebericht“ ankreuzen (getrennt vom „behoben“-Haken), unten „Regiebericht aus Auswahl erstellen“ → neuer Bericht für die Kommission des Protokolls, Kopf vorbelegt, gewählte Mängel als Zeilen, öffnet im Regie-Editor.
- **Im Regie-Editor:** „Aus Mängelliste übernehmen“ → alle Mängellisten-Punkte der Kommission (alle abgeschlossenen Protokolle inkl. 2. Abnahme, nach Protokoll und Raum), ankreuzen → Zeilen hinten angehängt.
- **Zeile aus Mangel:** Text `Raum · Pos.-Nr. Titel – Prüfpunkt · Bemerkung`, Datum = behoben, sonst heute; Stunden, Menge, Maße, km trägt der Monteur ein; Text frei editierbar.
- **Ein Mangel = ein Regiebericht:** verknüpfte Punkte zeigen „Regie: {Datum}“ (Mängelliste) bzw. „in Regiebericht vom {Datum}“ (Dialog) mit Link und sind gesperrt. Zeile im Editor löschen gibt den Punkt wieder frei.
- **Nur online** (Übernahme); der übrige Regie-Editor bleibt offline-fähig.
- **Behobene Mängel** sind grün hinterlegt mit Haken statt durchgestrichen, auch im Druck.
- Migration `20261209_abnahme_regie_behebung.sql` (Spalte `abnahme_regie_zeilen.behebung_id`) **vor** dem Deploy einspielen. Code: `lib/abnahme/regie-logic.ts` (`zeileAusMangel`, `haengeMaengelAn`), `lib/abnahme/regie-maengel.ts`, `lib/data/abnahme-behebung.ts` (`ladeMaengelFuerRegie`, `regieVerweise`), `/api/abnahme/regie-maengel`, `components/abnahme/begehung/MaengelAuswahlDialog.tsx`.

## Version 1.13.0 (03.12.2026): Nachträge in PDF und Online-Link, neuer Mailtext

**Reihenfolge:** zuerst `supabase/migrations/20261205_abnahme_nachtraege_nt.sql` im Supabase SQL-Editor ausführen (idempotent, vorher Backup), dann deployen. Rückbau: `Backup/abnahme-nachtraege-2026-12-03/rollback/20261205_abnahme_nachtraege_nt_rollback.sql`. Ohne Migration läuft die App weiter (Sync lässt die neuen Spalten weg, Fotos-Tabelle wird übersprungen, Warnung im Log), nur ohne feste NT-Nummern und Mehrfachfotos.

- **Kundenwünsche = Nachträge.** Eine Tabelle (`abnahme_kundenwuensche`); Stunden (`abnahme_nachtrag_zeiten`) und Erledigt (`abnahme_nachtrag_status`) bleiben intern. In der Begehung heißt der Reiter „Nachträge (n)“.
- **NT-Nummern:** `nt_nr` + `ursprung_id` je Kundenwunsch, Register `abnahme_nt_nummern` (Schlüssel `k:<Kommission>` bzw. ohne Kommission `p:<Wurzelprotokoll>` über `parent_id`/`folge_von`). Vergabe nur über `abnahme_nt_vergeben` (security definer, Advisory-Lock je Schlüssel). Nie umnummeriert, gelöschte Nummern nie wiederverwendet, Übernahme in die 2. Abnahme behält Ursprung und Nummer.
- **Offline:** Das Gerät vergibt eine vorläufige Nummer (`ntHoechste` vom letzten Laden/Sync + 1, Anzeige „vorläufig“). Beim Sync behält der Server sie, wenn frei, sonst nächste freie. Beim Abschluss-Sync bleibt die Gerätenummer immer (das PDF ist schon unterschrieben); eine mögliche Doppelung wird als Konflikt im Register vermerkt. Grenzfall: nur wenn zwei Geräte gleichzeitig offline Nachträge derselben Kommission anlegen und eines davon offline abschließt.
- **Altdaten:** Die Migration nummeriert nur nicht abgeschlossene Protokolle (nach Anlagedatum). Abgeschlossene Protokolle und ihre PDFs bleiben unverändert (kein Neuerzeugen, kein Versand).
- **Fotos:** mehrere je Nachtrag (Kamera und/oder Datei), Tabelle `abnahme_kundenwunsch_fotos` (Original, 1600 px, Vorschau wie Mängelfotos, Pfade über `pfadFuer`), in Dateiübersicht und ZIP. Das alte Einzelfoto (`foto_path`) bleibt lesbar und wird als erstes Foto gezeigt.
- **PDF (Mail und intern) und /p/:** Abschnitt „Nachträge“/„Additional work“ nur wenn vorhanden. Whitelist `lib/abnahme/nachtraege-kunde.ts`: NT-Nummer, Beschreibung, Raum/Position, Fotos. Stunden, Erledigt, Mitarbeiter usw. erreichen weder HTML noch JSON (Test). PDF mit Vorschaubildern, /p/ mit Lightbox in voller Auflösung.
- **Interne Nachtragsliste:** unverändert, zeigt jetzt die NT-Nummer statt „N1…“ (weiter nur das erste Foto).
- **Mail (`lib/abnahme/mail-text.ts`):** Betreff „Ihr (Teil-)Abnahmeprotokoll – <Projekt | Kommission | Kunde>, <Datum>“, Anrede mit Kundenname (Teilnehmer mit Rolle Kunde, sonst Kunde des Protokolls, sonst „Guten Tag,“), Kontakt und Reply-To vom durchführenden Mitarbeiter (`employees.email`, sonst info@grabner.design). Telefon pauschal die Zentrale: +49 (0) 76 26 / 977 21–0 (`TELEFON_GRABNER`). „und herunterladen“ erst, wenn /p/ einen Originale-Download bietet (`ORIGINALE_DOWNLOAD`). Gleicher Text für alle Empfänger. `MAIL_CONTACT` wird nicht mehr genutzt.

## Version 1.12.0 (03.12.2026)
Voraussetzung: `supabase/migrations/20261203_abnahme_1120.sql` einmal im Supabase SQL-Editor ausführen (idempotent). Rückbau: `Backup/abnahme-1-12-2026-12-03/rollback/20261203_abnahme_1120_rollback.sql`. Bestehende abgeschlossene Protokolle und ihre PDFs werden dabei nicht verändert.

- **Mitarbeiter (Block A):** Vorname und Nachname getrennt im Admin-Formular (gespeichert weiter als `employees.name`), Hinweise „Nachname fehlt“/„E-Mail fehlt“. Regiebericht ausgeblendet (`REGIE_AKTIV`; seit 1.18.0 wieder eingeblendet). Kalender mit Feiertagen DE/CH im Header.
- **Begehung (Block B):** Fotos je Prüfpunkt (`abnahme_objektfotos.pruefpunkt_id`), mehrere Mängel je Prüfpunkt, Position duplizieren (⋯-Menü), Vorschläge aus häufigen Prüfpunkten. Offline wie bisher.
- **Abschluss (Block C):** Teilnehmer mit Rolle und optionaler E-Mail, weitere Mitarbeiter, Grabnerordner, Abnahme/Teilabnahme (`abnahme_art`, beim Abschluss festgeschrieben), Empfängerliste vor dem Abschluss inkl. optionaler Kopie an info@grabner.design.
- **Mängelliste (Block D):** Vorher-/Nachher-Fotos, aufklappbare Zeilen mit Lightbox, Druck mit Fotos. „Behoben“ nur online mit Nachher-Foto und Mitarbeiter, „Behoben am“ wählbar und nachträglich änderbar (ab 1.26.3) (Tabelle `abnahme_behebung_fotos`, Dateien unter `protokoll/<id>/behebung/`, auch im ZIP und in der Dateiübersicht). Zurücknehmen verwirft die Fotos, löscht sie nicht. Speichern-Knopf unten rechts.
- **PDF neu erzeugen (Block E):** Karte „Online-Link und PDF“, CEO/Admin, einzeln mit Bestätigung: interne und Mail-Fassung aus dem gespeicherten Stand mit aktuellem Layout. Alte Dateien bleiben unter „Ältere Fassungen“ (`abnahme_pdf_historie.art`). Die Migration korrigiert außerdem den Sperr-Trigger (Link-Verwaltung bei abgeschlossenen Protokollen).

## Begehung kompakt (1.11.1)

Reine Oberflächenänderung der Raum-Seite (Design-Variante „1 · Kompakte Liste“). Keine Migration, kein Eingriff in `ProtokollDoc`, `lib/abnahme/offline/*`, Abgleich, Mapping, Sync, `abschluss.ts`; geändert sind nur `components/abnahme/begehung/Protokollansicht.tsx` und `styles/abnahme.css`.

- **Zeile statt Karte:** `PositionZeile` (ersetzt `PositionKarte`): Checkbox · Nr. · Titel mit Unterzeile (Menge · Foto-Hinweis · „n Prüfpunkte“) · Kamera 52 px · `StatusKnoepfe kompakt` (4 × 56 px, nur Symbol, `aria-label`/`title`/`aria-pressed`) · ⋯. Tipp auf den Titel klappt den Langtext auf. Prüfpunkte, Objektfotos und Mangel-/fehlt-Block stehen eingerückt darunter, Miniaturen 56 px.
- **⋯-Menü der Position:** bearbeiten · Prüfpunkt hinzufügen (öffnet das Inline-Feld mit Tag-Vorschlägen) · nach oben/unten · löschen. Der Dauer-Link „+ Prüfpunkt“ und der Block „Foto vom Objekt“ entfallen.
- **Fußleiste (sticky):** „Rest i. O. (n)“ (= bisherige Aktion „Alle Positionen im Raum i. O.“, mit Rückgängig 6 s direkt darüber) und „Nächster offener Punkt →“/„Zum Abschluss →“ (`naechsterOffenerPunkt`, unverändert). Bei Mehrfachauswahl „n gewählt: i. O. · nicht prüfbar · Auswahl aufheben“, bei gesperrten Protokollen nur Navigation. `abn-pager` ist entfernt; `scroll-margin-bottom` an der Zeile berücksichtigt die Fußleiste.
- **Listenende:** „+ Position“ und „+ Bemerkung zum Raum“ (Textfeld erscheint bei vorhandener Bemerkung oder nach Tipp), darunter „← Zurück/Übersicht“ und „Nächster Raum →“.
- **Kopf/Reiter:** Kunde 22 px, darüber „Kommission · Titel“; `SyncBadge` als Punkt + Text (Logik unverändert); Reiter als Text mit 2-px-Messing-Unterstrich, horizontal scrollbar. Gilt für alle Reiter; Übersicht, Offen-Liste, Kundenwünsche und Abschluss sind inhaltlich unverändert.
- **Unter 600 px:** Status-Gruppe in einer zweiten Zeile (4 Spalten), Kamera und ⋯ bleiben oben rechts.
- **Prüfung (Playwright, Testprotokoll `a0000000-0000-4000-8000-000000000001`, lokale Testdaten):** 820×1180 und 834×1194, Rail und ohne Seitenleiste, Light und Dark: fünf Positionen ohne Mängel ohne Scrollen (vorher 2306 px Seitenhöhe); Kontraste der aktiven Status-Knöpfe 6,6–10,1:1; Tab-Reihenfolge Checkbox → (Titel) → Kamera → Status → ⋯. Screenshots: `Claude outputs/begehung-kompakt/`.

## Archiv: ZIP und Originalbilder (1.11.0)

- **ZIP:** je Kommission in der Dateiübersicht „Gesamtpaket als ZIP“. `GET /api/abnahme/archiv?nr=|id=` liefert die Dateiliste mit kurzlebigen Links (ohne Vorschaubilder, mit Originalen, max. 1 GB); der Browser packt mit fflate (nur ablegen, keine Neukompression) und lädt herunter. Erst danach schreibt `POST /api/abnahme/archiv` das Protokoll (`abnahme_archiv_log`: Nutzer, Zeit, Dateianzahl, Bytes); die Dateianzahl muss zur Liste passen.
- **Originale löschen:** `POST /api/abnahme/archiv/originale`, nur Büro/Admin, nur wenn alle Abnahmen abgeschlossen sind und ein ZIP protokolliert ist, nach Rückfrage im Browser. Zuerst `path_original` → NULL (Service-Role, Sperr-Trigger gelten nur für Nutzer), dann `*.orig.jpg` aus dem Storage; danach Eintrag im Protokoll. Der Online-Link (`/p/`) fällt über `pfadOriginal()` auf das 1600-px-Foto zurück, bleibt also vollständig.
- Nicht gelöscht werden: Fotos (1600 px), Vorschaubilder, PDFs, Mail-Fassung, Unterschriften.

## Ablage-Knöpfe, ohne Vorlagen, TagCloud (1.10.4)

- Ablage: Statuschip → Abnahmeprotokoll, „offene Mängel“ → Mängelliste (`/abnahme/protokoll/<id>/behebung`, erst nach Abschluss, sonst das Protokoll).
- „Vorlagen“ (Menü, `/abnahme/vorlagen`, Editoren, Protokoll-Vorlagen einfügen/speichern, Möbeltyp-Auswahl) sind entfernt. Datenbanktabellen, `vorlageId` und die Auslieferung der Möbeltyp-Daten an Tablets bleiben unverändert (ältere Geräte, keine Migration); Profacto-Import schlägt keine Prüfpunkte mehr vor.
- Manuell anlegen: nur Kunde/Kommission/Kopf (`validiereNeuesProtokoll(..., { struktur: false })` bei Quelle „manuell“), Struktur danach in der Begehung.
- TagCloud: `pruefpunktVorschlaege` (häufige Prüfpunkte des Protokolls, danach lokale Möbeltyp-Texte) als Tags bei „+ Prüfpunkt“ und im Positionsdialog.
- Mängelliste: Mangel/fehlt ohne Zuordnung gelten als „intern“ (nur Anzeige, bestehende Zeilen werden nicht verändert); extern mit Textfeld Gewerk/Firma.

## Begehung UX (1.10.3)

Reine Oberflächenänderung, keine Migration, keine Änderung an `ProtokollDoc`, `db.ts`, Sync, Abgleich, Mapping oder PDF.

- **Karte:** `KartenMenue` („⋯“: bearbeiten, hoch, runter, löschen), `+ Prüfpunkt` inline (Enter/Escape), × fragt nur nach, wenn der Prüfpunkt schon Status/Mangel hat. Status-Chip nur bei Positionen mit Prüfpunkten.
- **Raum:** Raum-⋯, Balken „x von y geprüft“ (`FortschrittZeile`, Mangel/fehlt nur > 0, rot), Material zugeklappt, „Alle Positionen i. O.“ mit „Rückgängig“ (6 s, nur Punkte, die jetzt noch i. O. sind).
- **Pager:** `naechsterOffenerPunkt(doc, raumId, positionId?)` in `lib/abnahme/logic.ts` (rein lesend, umlaufend); „Weiter zum nächsten offenen Punkt →“ nutzt `scrollZiel`.
- **Abschluss:** Karte „Mängel und offene Punkte“ aus `doc.maengel` (gleiche Quelle wie die PDF-Mängelliste), Abschlussgründe oben.
- **Navigation:** Menüpunkt Regiebericht → `/abnahme/begehung?neu=regie` (`isNavItemActive` kennt Query und `nichtBei`); „Zur Begehung“ nur bei `offline === "ok"`; Ablage mit „Neues Protokoll“ (`/abnahme/neu`).

## Dateiübersicht (1.10.2)

`DateienUebersicht` (Ablage unter der Liste, Protokollseite): je Kommission zugeklappt „Dateien (n · xx MB)“, darin je Abnahme die aktuelle Fassung (intern, Mail-Fassung `?art=mail`, Profacto-Original, Nachtragsliste, Regiebericht), „Ältere Fassungen (n)“ aus `abnahme_pdf_historie`, Fotos nur als Summe. Größen aus `abnahme_dateigroessen` (rein lesend, eine Abfrage je Seite). Logik: `lib/abnahme/dateien.ts`. Kein Löschen.
