import { SEED_PRESTATIONS } from "./seed-prestations";
import { DEFAULT_SETTINGS, DEFAULT_TEMPLATES } from "./seed-templates";
import type { Campaign, Client, CustomTemplate, TemplateVariant, EmailLog, EmailTemplate, Prestation, Settings, StoredReminderStatus, Visit } from "../types";

// Everything the browser stores. The app starts with no clients: the real list comes from
// the Planity import (Paramètres → Import), so no personal data ever ships in the code.

export interface AppData {
  clients: Client[];
  visits: Visit[];
  prestations: Prestation[];
  templates: EmailTemplate[];
  emailLogs: EmailLog[];
  settings: Settings;
  reminderStatuses: Record<string, StoredReminderStatus>;
  /** Optional: browser data saved before campaigns existed has none. */
  campaigns?: Campaign[];
  /** Her own automatic e-mails (optional for the same reason). */
  customTemplates?: CustomTemplate[];
  /** Built-in e-mail texts per service or zone (optional for the same reason). */
  templateVariants?: TemplateVariant[];
}

/** Empty workspace: service catalogue, e-mail templates and settings only. */
export function initialData(): AppData {
  return {
    clients: [],
    visits: [],
    prestations: structuredClone(SEED_PRESTATIONS),
    templates: structuredClone(DEFAULT_TEMPLATES),
    emailLogs: [],
    settings: structuredClone(DEFAULT_SETTINGS),
    reminderStatuses: {},
    campaigns: [],
    customTemplates: [],
    templateVariants: [],
  };
}
