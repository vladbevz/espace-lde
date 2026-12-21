import type { SupabaseClient } from "@supabase/supabase-js";
import type {
  Campaign,
  CampaignAudience,
  Client,
  CustomTemplate,
  TemplateVariant,
  EmailLog,
  EmailTemplate,
  Prestation,
  ReminderType,
  Settings,
  StoredReminderStatus,
  Visit,
} from "../types";
import type { AppData } from "./initial-data";

// Database rows (snake_case, see supabase/migrations) <-> domain types (camelCase).
// Pure functions: shared by the browser repository and the server-side e-mail job.

export interface ClientRow {
  id: string;
  first_name: string;
  last_name: string;
  email: string | null;
  phone: string | null;
  birth_date: string | null;
  notes: string;
  marketing_consent: boolean;
  consent_date: string | null;
  source: Client["source"];
  created_at: string;
  deleted_at: string | null;
}

export interface VisitRow {
  id: string;
  client_id: string;
  prestation_id: string;
  date: string;
  type: Visit["type"];
  price: number | string; // numeric comes back as a string
  notes: string;
  source: Visit["source"];
}

export interface PrestationRow {
  id: string;
  category: Prestation["category"];
  name: string;
  duration_min: number;
  price_min: number;
  price_max: number | null;
  zone: string | null;
  visit_type: Prestation["visitType"];
  includes_correction: boolean;
  correction_delay_days: number | null;
  renewal_delay_days: number | null;
  needs_confirmation: boolean;
  active: boolean;
  sort_order: number;
}

export interface TemplateRow {
  type: ReminderType;
  subject: string;
  body: string;
  active: boolean;
  auto_send: boolean;
}

export interface SettingsRow {
  id: number;
  google_review_url: string;
  booking_url: string;
  sender_name: string;
}

export interface ReminderStatusRow {
  reminder_id: string;
  status: StoredReminderStatus["status"];
  updated_at: string;
}

export interface EmailLogRow {
  id: string;
  client_id: string;
  reminder_id: string;
  reminder_type: ReminderType;
  sent_at: string;
  subject: string;
  status: EmailLog["status"];
}

export const toClient = (r: ClientRow): Client => ({
  id: r.id,
  firstName: r.first_name,
  lastName: r.last_name,
  email: r.email,
  phone: r.phone,
  birthDate: r.birth_date,
  notes: r.notes,
  marketingConsent: r.marketing_consent,
  consentDate: r.consent_date,
  source: r.source,
  createdAt: r.created_at,
  deletedAt: r.deleted_at,
});

export function fromClient(c: Partial<Client>): Partial<ClientRow> {
  const row: Partial<ClientRow> = {};
  if (c.id !== undefined) row.id = c.id;
  if (c.firstName !== undefined) row.first_name = c.firstName;
  if (c.lastName !== undefined) row.last_name = c.lastName;
  if (c.email !== undefined) row.email = c.email;
  if (c.phone !== undefined) row.phone = c.phone;
  if (c.birthDate !== undefined) row.birth_date = c.birthDate;
  if (c.notes !== undefined) row.notes = c.notes;
  if (c.marketingConsent !== undefined) row.marketing_consent = c.marketingConsent;
  if (c.consentDate !== undefined) row.consent_date = c.consentDate;
  if (c.source !== undefined) row.source = c.source;
  if (c.createdAt !== undefined) row.created_at = c.createdAt;
  if (c.deletedAt !== undefined) row.deleted_at = c.deletedAt;
  return row;
}

export const toVisit = (r: VisitRow): Visit => ({
  id: r.id,
  clientId: r.client_id,
  prestationId: r.prestation_id,
  date: r.date,
  type: r.type,
  price: Number(r.price),
  notes: r.notes,
  source: r.source,
});

export function fromVisit(v: Partial<Visit>): Partial<VisitRow> {
  const row: Partial<VisitRow> = {};
  if (v.id !== undefined) row.id = v.id;
  if (v.clientId !== undefined) row.client_id = v.clientId;
  if (v.prestationId !== undefined) row.prestation_id = v.prestationId;
  if (v.date !== undefined) row.date = v.date;
  if (v.type !== undefined) row.type = v.type;
  if (v.price !== undefined) row.price = v.price;
  if (v.notes !== undefined) row.notes = v.notes;
  if (v.source !== undefined) row.source = v.source;
  return row;
}

export const toPrestation = (r: PrestationRow): Prestation => ({
  id: r.id,
  category: r.category,
  name: r.name,
  durationMin: r.duration_min,
  priceMin: r.price_min,
  priceMax: r.price_max,
  zone: r.zone,
  visitType: r.visit_type,
  includesCorrection: r.includes_correction,
  correctionDelayDays: r.correction_delay_days,
  renewalDelayDays: r.renewal_delay_days,
  needsConfirmation: r.needs_confirmation,
  active: r.active,
});

export function fromPrestation(p: Partial<Prestation>): Partial<PrestationRow> {
  const row: Partial<PrestationRow> = {};
  if (p.category !== undefined) row.category = p.category;
  if (p.name !== undefined) row.name = p.name;
  if (p.durationMin !== undefined) row.duration_min = p.durationMin;
  if (p.priceMin !== undefined) row.price_min = p.priceMin;
  if (p.priceMax !== undefined) row.price_max = p.priceMax;
  if (p.zone !== undefined) row.zone = p.zone;
  if (p.visitType !== undefined) row.visit_type = p.visitType;
  if (p.includesCorrection !== undefined) row.includes_correction = p.includesCorrection;
  if (p.correctionDelayDays !== undefined) row.correction_delay_days = p.correctionDelayDays;
  if (p.renewalDelayDays !== undefined) row.renewal_delay_days = p.renewalDelayDays;
  if (p.needsConfirmation !== undefined) row.needs_confirmation = p.needsConfirmation;
  if (p.active !== undefined) row.active = p.active;
  return row;
}

export const toTemplate = (r: TemplateRow): EmailTemplate => ({
  type: r.type,
  subject: r.subject,
  body: r.body,
  active: r.active,
  autoSend: r.auto_send,
});

export function fromTemplate(t: Partial<EmailTemplate>): Partial<TemplateRow> {
  const row: Partial<TemplateRow> = {};
  if (t.subject !== undefined) row.subject = t.subject;
  if (t.body !== undefined) row.body = t.body;
  if (t.active !== undefined) row.active = t.active;
  if (t.autoSend !== undefined) row.auto_send = t.autoSend;
  return row;
}

export const toSettings = (r: SettingsRow): Settings => ({
  googleReviewUrl: r.google_review_url,
  bookingUrl: r.booking_url,
  senderName: r.sender_name,
});

export function fromSettings(s: Partial<Settings>): Partial<SettingsRow> {
  const row: Partial<SettingsRow> = {};
  if (s.googleReviewUrl !== undefined) row.google_review_url = s.googleReviewUrl;
  if (s.bookingUrl !== undefined) row.booking_url = s.bookingUrl;
  if (s.senderName !== undefined) row.sender_name = s.senderName;
  return row;
}

export const toEmailLog = (r: EmailLogRow): EmailLog => ({
  id: r.id,
  clientId: r.client_id,
  reminderType: r.reminder_type,
  sentAt: r.sent_at,
  subject: r.subject,
  status: r.status,
});

export function toReminderStatuses(rows: ReminderStatusRow[]): Record<string, StoredReminderStatus> {
  return Object.fromEntries(rows.map((r) => [r.reminder_id, { status: r.status, updatedAt: r.updated_at }]));
}

const PAGE = 1000; // PostgREST returns at most 1000 rows per request

/** Reads a whole table page by page. */
async function selectAll<T>(supabase: SupabaseClient, table: string, order: string): Promise<T[]> {
  const out: T[] = [];
  for (let from = 0; ; from += PAGE) {
    const { data, error } = await supabase.from(table).select("*").order(order).range(from, from + PAGE - 1);
    if (error) throw new Error(`${table}: ${error.message}`);
    out.push(...(data as T[]));
    if (!data || data.length < PAGE) return out;
  }
}

export interface CampaignRow {
  id: string;
  subject: string;
  body: string;
  audience: Partial<CampaignAudience> | null;
  status: Campaign["status"];
  created_at: string;
  launched_at: string | null;
  finished_at: string | null;
  total: number;
  sent: number;
  failed: number;
}

export const toCampaign = (r: CampaignRow): Campaign => ({
  id: r.id,
  subject: r.subject,
  body: r.body,
  audience: { zone: r.audience?.zone ?? null, sinceMonths: r.audience?.sinceMonths ?? null },
  status: r.status,
  createdAt: r.created_at,
  launchedAt: r.launched_at,
  finishedAt: r.finished_at,
  total: r.total,
  sent: r.sent,
  failed: r.failed,
});

/** Only the fields she edits on a draft; counters and status are written by the server. */
export function fromCampaignDraft(c: Partial<Pick<Campaign, "subject" | "body" | "audience">>): Partial<CampaignRow> {
  const row: Partial<CampaignRow> = {};
  if (c.subject !== undefined) row.subject = c.subject;
  if (c.body !== undefined) row.body = c.body;
  if (c.audience !== undefined) row.audience = c.audience;
  return row;
}

export interface CustomTemplateRow {
  id: string;
  name: string;
  zone: string | null;
  prestation_id: string | null;
  delay_days: number;
  subject: string;
  body: string;
  active: boolean;
  created_at: string;
}

export const toCustomTemplate = (r: CustomTemplateRow): CustomTemplate => ({
  id: r.id,
  name: r.name,
  zone: r.zone,
  prestationId: r.prestation_id,
  delayDays: r.delay_days,
  subject: r.subject,
  body: r.body,
  active: r.active,
  createdAt: r.created_at,
});

export function fromCustomTemplate(t: Partial<Omit<CustomTemplate, "id" | "createdAt">>): Partial<CustomTemplateRow> {
  const row: Partial<CustomTemplateRow> = {};
  if (t.name !== undefined) row.name = t.name;
  if (t.zone !== undefined) row.zone = t.zone;
  if (t.prestationId !== undefined) row.prestation_id = t.prestationId;
  if (t.delayDays !== undefined) row.delay_days = t.delayDays;
  if (t.subject !== undefined) row.subject = t.subject;
  if (t.body !== undefined) row.body = t.body;
  if (t.active !== undefined) row.active = t.active;
  return row;
}

export interface TemplateVariantRow {
  id: string;
  type: TemplateVariant["type"];
  zone: string | null;
  prestation_id: string | null;
  subject: string;
  body: string;
}

export const toTemplateVariant = (r: TemplateVariantRow): TemplateVariant => ({
  id: r.id,
  type: r.type,
  zone: r.zone,
  prestationId: r.prestation_id,
  subject: r.subject,
  body: r.body,
});

export const fromTemplateVariant = (v: Omit<TemplateVariant, "id">): Omit<TemplateVariantRow, "id"> => ({
  type: v.type,
  zone: v.zone,
  prestation_id: v.prestationId,
  subject: v.subject,
  body: v.body,
});

/** Everything the app works on, in the same shape as the in-browser store. */
export async function loadAppData(supabase: SupabaseClient): Promise<AppData> {
  const [clients, visits, prestations, templates, settings, statuses, logs, campaigns, custom, variants] = await Promise.all([
    selectAll<ClientRow>(supabase, "clients", "id"),
    selectAll<VisitRow>(supabase, "visits", "id"),
    selectAll<PrestationRow>(supabase, "prestations", "sort_order"),
    selectAll<TemplateRow>(supabase, "email_templates", "type"),
    selectAll<SettingsRow>(supabase, "settings", "id"),
    selectAll<ReminderStatusRow>(supabase, "reminder_statuses", "reminder_id"),
    selectAll<EmailLogRow>(supabase, "email_logs", "sent_at"),
    selectAll<CampaignRow>(supabase, "campaigns", "created_at"),
    selectAll<CustomTemplateRow>(supabase, "custom_templates", "created_at"),
    selectAll<TemplateVariantRow>(supabase, "template_variants", "created_at"),
  ]);
  if (!settings[0]) throw new Error("settings: ligne manquante");
  return {
    clients: clients.map(toClient),
    visits: visits.map(toVisit),
    prestations: prestations.map(toPrestation),
    templates: templates.map(toTemplate),
    settings: toSettings(settings[0]),
    reminderStatuses: toReminderStatuses(statuses),
    emailLogs: logs.map(toEmailLog).reverse(), // newest first, like the browser store
    campaigns: campaigns.map(toCampaign).reverse(), // newest first
    customTemplates: custom.map(toCustomTemplate),
    templateVariants: variants.map(toTemplateVariant),
  };
}
