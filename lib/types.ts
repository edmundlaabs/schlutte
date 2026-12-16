import type { AppRole } from "@/lib/auth/app-role";
import type { AppKey } from "@/lib/apps";
import type { Bereich } from "@/lib/onboarding/typen";

export type CommissionStatus = "in-progress" | "ready" | "shipped" | "archived";

/** Einheitliches Anzeige-Item für die Intranet-Kacheln (Events / Geburtstage). */
export type UpcomingItem = {
  id: string;
  /** Angezeigter Text: Event-Titel bzw. Name. */
  text: string;
  /** Rohdatum yyyy-mm-dd (für das Bearbeiten-Formular). */
  dateISO: string;
  /** Formatiertes Datum: "06.07.2026" (Event) bzw. "15.03." (Geburtstag). */
  dateLabel: string;
  /** "heute" | "morgen" | "in X Tagen". */
  daysLabel: string;
  daysUntil: number;
};

export type Commission = {
  no: string;
  client: string;
  project: string;
  status: CommissionStatus;
  updated: string;
  owner: string;
  docs: number;
  /** Anzahl Laufzettel-Dokumente dieser Kommission. */
  laufzettelCount?: number;
  /** Anzahl Paletten-Dokumente dieser Kommission. */
  paletteCount?: number;
  /** Anzahl Auftragsoberfläche-Dokumente dieser Kommission. */
  oberflaecheCount?: number;
  note?: string;
};

export type CreateCommissionInput = {
  no: string;
  client: string;
  project?: string;
  owner?: string;
  note?: string;
};

export type Employee = {
  id?: string;
  initials?: string;
  kuerzel: string; // UI compatibility
  name: string;
  email?: string;
  role: string;    // UI compatibility (Anzeige-Label, z. B. "CEO")
  /** Effektive App-Rolle (employees.role, Fallback aus is_admin). */
  app_role?: AppRole;
  is_admin?: boolean;
  is_active?: boolean;
  /**
   * Vergebene App-Freischaltungen (employees.app_access). undefined = Spalte
   * fehlt noch (Migration 20261116_app_access.sql) → gilt als "alle Apps".
   * Effektiver Zugriff: resolveAppAccess() in lib/apps.ts.
   */
  app_access?: AppKey[];
  /** Arbeitsbereiche fürs Onboarding (employees.bereiche). undefined = Spalte fehlt noch. */
  bereiche?: Bereich[];
  /** Onboarding für diesen Mitarbeiter freigeschaltet (employees.onboarding_aktiv). undefined = Spalte fehlt noch. */
  onboarding_aktiv?: boolean;
  /** Onboarding-Themen ab Kapitel 2 (employees.onboarding_themen). null = automatisch, undefined = Spalte fehlt noch. */
  onboarding_themen?: string[] | null;
  created_at?: string;
  updated_at?: string;
};

export type CreateEmployeeInput = {
  initials: string;
  name: string;
  email?: string;
  /** Hat Vorrang vor is_admin; gespeichert wird is_admin = (role === "admin"). */
  role?: AppRole;
  is_admin?: boolean;
  is_active?: boolean;
  /** Freigeschaltete Apps; undefined = nicht ändern. */
  app_access?: AppKey[];
  /** Arbeitsbereiche; undefined = nicht ändern. Nur CEO/Admin (DB-Trigger). */
  bereiche?: Bereich[];
  /** Onboarding freischalten; undefined = nicht ändern. Nur CEO/Admin (DB-Trigger). */
  onboarding_aktiv?: boolean;
  /** Eigene Onboarding-Themen; null = automatisch, undefined = nicht ändern. Nur CEO/Admin (DB-Trigger). */
  onboarding_themen?: string[] | null;
};

export type UpdateEmployeeInput = Partial<CreateEmployeeInput>;


export type RecentDoc = {
  type: string;
  kommission: string;
  client: string;
  stamp: string;
  by: string;
};

export type Palette = {
  idx: number;
  total: number;
  /** Objektbezeichnung → "Objektbezeichnung". */
  objectName?: string;
  /** Bauteil / Bezeichnung — mehrzeilig (ein Eintrag pro Zeile). */
  content: string;
  /** Gewicht (Freitext, leer = ausblenden). */
  weight: string;
  /** Maße als formatierter String "L: … × B: … × H: … mm" (leer = ausblenden). */
  dim: string;
  positions: string[];
  shippingNote?: string;
  /** Packstück-Nummerierung ("X von Y") auf dem Etikett ausblenden. */
  hidePackageCount?: boolean;
};

export type LaufzettelFormData = {
  area?: string;          // legacy
  componentName?: string; // legacy
  material?: string;      // legacy
  surface?: string;       // legacy
  categories?: string[];  // legacy ("Bauteil-Komponenten")
  // Overrides (leer = Wert aus der Kommission verwenden)
  client?: string;
  project?: string;
  note?: string;
  employeeInitials: string;
  stations?: string[];    // ausgewählte Stationen für die Werkstatt-Checkliste
};

/** Pro-Packstück-Daten. Jeder Zettel „X von N" kann eigene Werte haben. */
export type PalettePackage = {
  objectName?: string;
  content?: string;
  lengthMm?: string;
  widthMm?: string;
  heightMm?: string;
  weight?: string;
  shippingNote?: string;
};

export type PaletteFormData = {
  // Shared
  packageCount: number;
  /** Packstück-Nummerierung auf dem Etikett ausblenden. */
  hidePackageCount?: boolean;
  employeeInitials: string;
  positionNumber?: string;
  // Legacy / Default-Werte (wenn packages fehlen oder ein Feld leer ist).
  objectName?: string;
  content?: string;
  lengthMm?: string;
  widthMm?: string;
  heightMm?: string;
  dimensions?: string;
  weight?: string;
  shippingNote?: string;
  /** Individuelle Werte pro Packstück (Index 0 = „1 von N"). */
  packages?: PalettePackage[];
};


export type Material = {
  pos: string;
  desc: string;
  qty: string;
  dim: string;
};

/** Auftragsoberfläche (Muster): ein Dokument, `labelCount` identische A5-Kopien. */
export type OberflaecheFormData = {
  customer: string;
  commissionNo: string;
  position: string;
  woodType: string;
  oiled: boolean;
  stained: boolean;
  lacquered: boolean;
  /** Je genau 3 Einträge (1.–3. Ölung). */
  oilSteps: string[];
  /** Je genau 3 Einträge (Farbton 1–3). */
  stainSteps: string[];
  /** Je genau 3 Einträge (1.–3. Lackschicht). */
  lacquerSteps: string[];
  /** Freitext, mehrzeilig, max. 3 Zeilen. */
  preparation: string;
  /** Optional, wird sonst handschriftlich ergänzt. */
  date?: string;
  /** Anzahl identischer Labels (Integer, min. 1). */
  labelCount: number;
  employeeInitials: string;
};

export type OberflaechePrintData = {
  formData: OberflaecheFormData;
  commissionNo: string;
};

export type DocumentKind = "laufzettel" | "palette" | "oberflaeche";

export type CommissionDocument = {
  id: string;
  kommission: string;
  kind: DocumentKind;
  label: string;
  client: string;
  stamp: string;
  by: string;
  formData?: LaufzettelFormData | PaletteFormData | OberflaecheFormData;
};

export type LaufzettelPrintData = {
  commission: Commission;
  materials: Material[];
  stations: string[];
  printedBy: string;
  printedAt: string;
  formData?: LaufzettelFormData;
};

export type PalettePrintPage = {
  commission: Commission;
  palette: Palette;
  printedBy: string;
  printedAt: string;
};

export type Document = {
  id: string;
  commission_id: string;
  document_type: "laufzettel" | "palette" | "oberflaeche";
  title: string;
  form_data: LaufzettelFormData | PaletteFormData | OberflaecheFormData;
  created_by_initials: string;
  created_at: string;
  updated_at: string;
};

export type DocumentPrint = {
  id: string;
  document_id: string;
  print_label: string;
  pdf_url?: string;
  created_by_initials: string;
  created_at: string;
};

// ---- Bestellliste / Orders ----

export const ORDER_SUPPLIERS = [
  "Ostermann",
  "OPO Oeschger",
  "Contorion",
  "Würth",
  "Häfele",
  "Schachermayer",
  "Sonstiges",
] as const;

export type OrderSupplier = (typeof ORDER_SUPPLIERS)[number];

export type Order = {
  id: string;
  supplier: string;
  customSupplier?: string;
  article?: string;
  articleNumber?: string;
  quantity: number;
  note?: string;
  employeeInitials: string;
  urgent: boolean;
  deliverBy?: string;
  createdAt: string;
};

export type CreateOrderInput = {
  supplier: string;
  customSupplier?: string;
  article?: string;
  articleNumber?: string;
  quantity: number;
  note?: string;
  employeeInitials: string;
  urgent?: boolean;
  deliverBy?: string;
};

/** angefragt = liegt bei Noah („Wird bestellt“), bestellt/storniert = erledigt (Archiv). */
export type OrderBatchStatus = "angefragt" | "bestellt" | "storniert";

export type OrderBatch = {
  id: string;
  placedAt: string;
  placedByInitials?: string;
  status: OrderBatchStatus;
  doneAt?: string;
  doneByInitials?: string;
  /** Bemerkung von Noah zur Bestellung oder Stornierung (geht per Mail an die Mitarbeiter). */
  remark?: string;
  orders: Order[];
};

export const STATUS_LABEL: Record<CommissionStatus, string> = {
  "in-progress": "in Arbeit",
  ready: "fertig",
  shipped: "versendet",
  archived: "archiviert",
};

export const STATUS_CLASS: Record<CommissionStatus, string> = {
  "in-progress": "is-progress",
  ready: "is-done",
  shipped: "is-shipped",
  archived: "is-archive",
};

// ---- Feedback ----

export type FeedbackStatus = "offen" | "beantwortet" | "erledigt";

export type FeedbackEntry = {
  id: string;
  message: string;
  category?: string;
  status: FeedbackStatus;
  response_text?: string;
  response_by_initials?: string;
  response_at?: string;
  created_by_user_id?: string;
  created_by_email?: string;
  created_by_initials?: string;
  current_path?: string;
  created_at: string;
  updated_at: string;
};

export type CreateFeedbackInput = {
  message: string;
  category?: string;
  current_path?: string;
};

export type UpdateFeedbackInput = {
  status?: FeedbackStatus;
  response_text?: string;
  response_by_initials?: string;
};
