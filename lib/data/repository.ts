import type {
  Campaign,
  Client,
  CustomTemplate,
  TemplateVariant,
  EmailLog,
  EmailTemplate,
  Prestation,
  Reminder,
  ReminderType,
  Settings,
  Visit,
} from "../types";

// The single data-access contract used by every page and component.
// Today it is backed by zustand + localStorage (mock-repository.ts); stage 2 swaps it
// for a Supabase implementation without touching the UI.

export type ClientInput = Pick<
  Client,
  "firstName" | "lastName" | "email" | "phone" | "birthDate" | "notes" | "marketingConsent"
> & { source?: Client["source"] };

export type VisitInput = Pick<Visit, "clientId" | "prestationId" | "date" | "type" | "price" | "notes"> & {
  source?: Visit["source"];
};

export interface AddVisitResult {
  visit: Visit;
  /** Reminders that did not exist before this visit (shown in the confirmation toast). */
  newReminders: Reminder[];
}

export interface EmailPreview {
  to: string | null;
  subject: string;
  body: string;
}

export interface SendResult {
  sent: number;
  skipped: number;
}

export interface ExportBundle {
  clients: Client[];
  visits: Visit[];
  prestations: Prestation[];
  reminders: Reminder[];
  emailLogs: EmailLog[];
}

export type CustomTemplateInput = Omit<CustomTemplate, "id" | "createdAt">;

/** What she edits on a campaign before it leaves. */
export type CampaignDraft = Pick<Campaign, "subject" | "body" | "audience">;

export interface CampaignLaunchResult {
  total: number; // recipients
  sent: number; // sent right away
  pending: number; // leave with the next daily runs (daily e-mail quota)
  test: boolean; // test mode: only fictional clients, all to the test address
  warning?: string;
}

/** Manual status changes allowed from the UI. "prevu" reopens a handled reminder. */
export type ManualReminderStatus = "deja_reserve" | "contacte" | "ignore" | "prevu";

export interface Repository {
  /** Loads whatever the repository needs (local data today, session check with Supabase). */
  init(): Promise<void>;
  /** True once reads can be served. */
  isReady(): boolean;
  /** ISO date used as "today" for every computation. */
  today(): string;

  // Clients
  listClients(): Promise<Client[]>;
  getClient(id: string): Promise<Client | null>;
  createClient(input: ClientInput): Promise<Client>;
  updateClient(id: string, patch: Partial<ClientInput>): Promise<Client>;
  deleteClient(id: string): Promise<void>; // soft delete

  // Visits
  listVisits(filter?: { clientId?: string }): Promise<Visit[]>;
  addVisit(input: VisitInput): Promise<AddVisitResult>;
  /** Fixes a mistake; the id is kept, so stored reminder statuses stay attached. */
  updateVisit(id: string, patch: Partial<Omit<VisitInput, "clientId" | "source">>): Promise<Visit>;
  deleteVisit(id: string): Promise<void>;

  // Catalogue
  listPrestations(): Promise<Prestation[]>;
  updatePrestation(id: string, patch: Partial<Omit<Prestation, "id">>): Promise<Prestation>;

  // Reminders
  listReminders(filter?: { clientId?: string }): Promise<Reminder[]>;
  updateReminderStatus(ids: string[], status: ManualReminderStatus): Promise<void>;
  sendReminders(ids: string[]): Promise<SendResult>;
  previewReminder(id: string): Promise<EmailPreview | null>;

  // E-mails
  listTemplates(): Promise<EmailTemplate[]>;
  updateTemplate(type: ReminderType, patch: Partial<Omit<EmailTemplate, "type">>): Promise<EmailTemplate>;
  sendTestEmail(type: ReminderType): Promise<void>;
  listEmailLogs(filter?: { clientId?: string }): Promise<EmailLog[]>;
  /** Her own automatic e-mails, tied to a service or a zone. */
  listCustomTemplates(): Promise<CustomTemplate[]>;
  /** Creates (id = null) or updates one. */
  saveCustomTemplate(id: string | null, input: CustomTemplateInput): Promise<CustomTemplate>;
  deleteCustomTemplate(id: string): Promise<void>;
  /** Sends a text (filled with sample values, optionally for a given service name) to her own address. */
  sendCustomTestEmail(draft: Pick<CustomTemplateInput, "subject" | "body"> & { prestation?: string }): Promise<void>;
  /** Built-in e-mail texts per service or zone. */
  listTemplateVariants(): Promise<TemplateVariant[]>;
  /** Creates (id = null) or updates one; one text per type and target. */
  saveTemplateVariant(id: string | null, input: Omit<TemplateVariant, "id">): Promise<TemplateVariant>;
  deleteTemplateVariant(id: string): Promise<void>;

  // Campaigns (one-off e-mails she writes herself, e.g. Black Friday)
  listCampaigns(): Promise<Campaign[]>;
  /** Creates (id = null) or updates a draft. */
  saveCampaign(id: string | null, draft: CampaignDraft): Promise<Campaign>;
  /** Drafts only: a campaign that left stays in the list. */
  deleteCampaign(id: string): Promise<void>;
  launchCampaign(id: string): Promise<CampaignLaunchResult>;
  /** Sends the text being written to her own address. */
  sendCampaignTest(draft: Pick<CampaignDraft, "subject" | "body">): Promise<{ to: string }>;

  // Settings
  getSettings(): Promise<Settings>;
  updateSettings(patch: Partial<Settings>): Promise<Settings>;

  // Export (existing clients and visit history are loaded straight into the database, not from the UI)
  exportAll(): Promise<ExportBundle>;

  // Fictional test data (ids start with "demo-"); removing it never touches real entries.
  hasDemoData(): Promise<boolean>;
  addDemoData(): Promise<{ clients: number; visits: number }>;
  removeDemoData(): Promise<void>;

  /** Change notifications: hooks refetch when they fire. */
  subscribe(listener: () => void): () => void;
  /** Monotonic counter bumped on every change (snapshot for useSyncExternalStore). */
  version(): number;
}
