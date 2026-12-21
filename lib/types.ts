// Domain types for the Lymar Espace back-office.
// These mirror the future Supabase tables: keep them serialisable (ISO strings, no Date objects).

export type VisitType = "procedure" | "correction" | "entretien" | "soin" | "consultation";

export type PrestationCategory =
  | "sourcils"
  | "levres"
  | "yeux"
  | "taches"
  | "trico"
  | "correctrice"
  | "areole"
  | "soins"
  | "consultation";

export type Source = "planity" | "manuel";

export interface Client {
  id: string;
  firstName: string;
  lastName: string;
  email: string | null;
  phone: string | null; // "+33 6 12 34 56 78"
  birthDate: string | null; // ISO date (yyyy-MM-dd)
  notes: string;
  marketingConsent: boolean;
  consentDate: string | null;
  source: Source;
  createdAt: string;
  deletedAt: string | null; // soft delete
}

export interface Prestation {
  id: string;
  category: PrestationCategory;
  name: string;
  durationMin: number;
  priceMin: number; // € — for a range 120–150: min = 120, max = 150
  priceMax: number | null;
  zone: string | null; // links procedure, correction and renewal together
  visitType: VisitType; // default visit type for this service
  includesCorrection: boolean; // "+ 1ère retouche"
  correctionDelayDays: number | null;
  renewalDelayDays: number | null;
  needsConfirmation: boolean; // delays not yet validated by Anastasiia → "À confirmer"
  active: boolean;
}

export interface Visit {
  id: string;
  clientId: string;
  prestationId: string;
  date: string; // ISO date (yyyy-MM-dd)
  type: VisitType;
  price: number;
  notes: string; // pigment, technique…
  source: Source;
}

/** personnalise = an automatic e-mail she created herself (CustomTemplate), tied to a service or zone. */
export type ReminderType = "merci_avis" | "correction_manquee" | "renouvellement" | "anniversaire" | "personnalise";
/** `contacte`: no e-mail, Anastasiia called or texted the client herself. */
export type ReminderStatus = "prevu" | "a_valider" | "envoye" | "deja_reserve" | "contacte" | "ignore";

/** Why a reminder cannot be e-mailed (rule 6). */
export type ReminderBlock = "no_email" | "no_consent";

export interface Reminder {
  /** Deterministic key (type + anchor) so manual statuses survive recomputation. */
  id: string;
  clientId: string;
  visitId: string | null;
  type: ReminderType;
  dueDate: string; // ISO date
  status: ReminderStatus;
  /** Zone key the reminder belongs to (null for birthdays). */
  zone: string | null;
  prestationId: string | null;
  block: ReminderBlock | null;
  /** personnalise only: the CustomTemplate it comes from, and its name for display. */
  templateId?: string;
  customName?: string;
}

/** Reminder types tied to a visit, whose text can be personalised per service or zone. */
export type VariantType = "merci_avis" | "correction_manquee" | "renouvellement";

/** Text of a built-in reminder e-mail for one zone (all its services) or one service. */
export interface TemplateVariant {
  id: string;
  type: VariantType;
  zone: string | null;
  prestationId: string | null;
  subject: string;
  body: string;
}

/** Automatic e-mail she adds herself: sent N days after a visit for a service (or every service of a zone). */
export interface CustomTemplate {
  id: string;
  name: string; // shown in her lists, never to the client
  zone: string | null; // every service of this zone…
  prestationId: string | null; // …or this single service
  delayDays: number; // after the visit date
  subject: string;
  body: string; // same variables as the built-in templates
  active: boolean;
  createdAt: string; // ISO datetime — only visits from that day on trigger it
}

export interface EmailTemplate {
  type: ReminderType;
  subject: string;
  body: string; // variables: {prenom} {prestation} {date_seance} {lien_avis} {lien_rdv}
  active: boolean;
  autoSend: boolean; // true = sent automatically, false = manual validation
}

export interface EmailLog {
  id: string;
  clientId: string;
  reminderType: ReminderType;
  sentAt: string; // ISO datetime
  subject: string;
  status: "envoye" | "erreur";
}

export interface Settings {
  googleReviewUrl: string;
  bookingUrl: string; // Planity
  senderName: string;
}

/** Manual status stored per reminder id (rule 7). */
export interface StoredReminderStatus {
  status: Extract<ReminderStatus, "envoye" | "deja_reserve" | "contacte" | "ignore">;
  updatedAt: string;
}

/** Who receives a campaign. Always only clients with an e-mail and marketing consent. */
export interface CampaignAudience {
  zone: string | null; // had a visit on this zone (ZONE_LABELS key); null = any
  sinceMonths: number | null; // last visit within N months; null = any
}

export type CampaignStatus = "brouillon" | "en_cours" | "envoyee";

/** A one-off e-mail she writes herself (e.g. Black Friday), sent to a filtered list of clients. */
export interface Campaign {
  id: string;
  subject: string;
  body: string;
  audience: CampaignAudience;
  status: CampaignStatus;
  createdAt: string; // ISO datetime
  launchedAt: string | null;
  finishedAt: string | null;
  total: number; // recipients fixed at launch
  sent: number;
  failed: number;
}
