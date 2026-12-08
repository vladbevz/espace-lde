import type {
  Client,
  EmailLog,
  EmailTemplate,
  Prestation,
  Reminder,
  ReminderType,
  Settings,
  Visit,
} from "../types";
import type { PlanityRow } from "../import/planity";
import type { ClientImportPlan, PlanityClientRow } from "../import/planity-clients";

export type { ClientImportPlan, ClientImportRow, ClientImportStatus, PlanityClientRow } from "../import/planity-clients";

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

export type ImportRowStatus = "nouvelle" | "existante" | "doublon" | "inconnue";

export interface ImportPreviewRow {
  row: PlanityRow;
  status: ImportRowStatus;
  clientId: string | null; // existing client when matched
  prestationId: string | null;
}

export interface ImportPreview {
  rows: ImportPreviewRow[];
  clientsFound: number;
  newClients: number;
  visits: number;
  duplicates: number;
  unknownPrestations: number;
}

export interface ImportResult {
  clientsCreated: number;
  visitsCreated: number;
  skipped: number;
}

export interface ClientImportResult {
  created: number;
  updated: number;
  skipped: number;
}

export interface ExportBundle {
  clients: Client[];
  visits: Visit[];
  prestations: Prestation[];
  reminders: Reminder[];
  emailLogs: EmailLog[];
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

  // Settings
  getSettings(): Promise<Settings>;
  updateSettings(patch: Partial<Settings>): Promise<Settings>;

  // Import / export
  /** Planity appointment export (one row per visit). */
  previewImport(rows: PlanityRow[]): Promise<ImportPreview>;
  importPlanity(rows: PlanityRow[]): Promise<ImportResult>;
  /** Planity client file (one row per client, no visits). */
  previewClientImport(rows: PlanityClientRow[]): Promise<ClientImportPlan>;
  importClients(rows: PlanityClientRow[]): Promise<ClientImportResult>;
  exportAll(): Promise<ExportBundle>;
  /** Erases every client, visit and sent e-mail; keeps nothing but the default catalogue and templates. */
  resetData(): Promise<void>;

  /** Change notifications: hooks refetch when they fire. */
  subscribe(listener: () => void): () => void;
  /** Monotonic counter bumped on every change (snapshot for useSyncExternalStore). */
  version(): number;
}
