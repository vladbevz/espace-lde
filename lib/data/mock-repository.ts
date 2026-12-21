import { computeReminders, newReminders, toISODate } from "../reminders";
import { composeEmail, reminderVars, SAMPLE_VARS, templateFor } from "../emails";
import type { Campaign, Client, CustomTemplate, EmailLog, Reminder, TemplateVariant, Visit } from "../types";
import { campaignAudience, campaignReady } from "../campaigns";
import { useDemoStore } from "./demo-store";
import { initialData, type AppData } from "./initial-data";
import { buildDemoData, isDemoId } from "./demo-data";
import type { ClientInput, Repository, VisitInput } from "./repository";

// Repository backed by zustand + localStorage. Async on purpose: the Supabase version
// will be async too, so the UI already handles promises.

const uid = (prefix: string) => `${prefix}-${crypto.randomUUID().slice(0, 8)}`;
const now = () => new Date().toISOString();
const today = () => toISODate(new Date());

function data(): AppData {
  const d = useDemoStore.getState().data;
  if (!d) throw new Error("Données non chargées");
  return d;
}

const mutate = (fn: (d: AppData) => AppData) => useDemoStore.getState().mutate(fn);

/** Creates the empty workspace the first time the app opens in this browser. */
export function ensureData() {
  const state = useDemoStore.getState();
  if (!state.data) state.setData(initialData(), today());
}

// --- reminders cache (recomputed only when data or the day changes) ---
let cache: { data: AppData; day: string; reminders: Reminder[] } | null = null;

function remindersFor(d: AppData): Reminder[] {
  const day = today();
  if (cache && cache.data === d && cache.day === day) return cache.reminders;
  const reminders = computeReminders(d.clients, d.visits, d.prestations, day, {
    templates: d.templates,
    stored: d.reminderStatuses,
    customTemplates: d.customTemplates,
  });
  cache = { data: d, day, reminders };
  return reminders;
}

// --- change notifications ---
let version = 0;
const listeners = new Set<() => void>();
useDemoStore.subscribe(() => {
  version += 1;
  listeners.forEach((l) => l());
});

export const mockRepository: Repository = {
  async init() {
    ensureData();
  },
  isReady: () => useDemoStore.getState().data !== null,
  today,

  // ---------------- Clients
  async listClients() {
    return data().clients.filter((c) => !c.deletedAt);
  },
  async getClient(id) {
    return data().clients.find((c) => c.id === id) ?? null;
  },
  async createClient(input: ClientInput) {
    const client: Client = {
      id: uid("cli"),
      firstName: input.firstName.trim(),
      lastName: input.lastName.trim(),
      email: input.email?.trim() || null,
      phone: input.phone?.trim() || null,
      birthDate: input.birthDate || null,
      notes: input.notes ?? "",
      marketingConsent: input.marketingConsent,
      consentDate: input.marketingConsent ? today() : null,
      source: input.source ?? "manuel",
      createdAt: now(),
      deletedAt: null,
    };
    mutate((d) => ({ ...d, clients: [...d.clients, client] }));
    return client;
  },
  async updateClient(id, patch) {
    let updated: Client | undefined;
    mutate((d) => ({
      ...d,
      clients: d.clients.map((c) => {
        if (c.id !== id) return c;
        const consentChanged = patch.marketingConsent !== undefined && patch.marketingConsent !== c.marketingConsent;
        updated = {
          ...c,
          ...patch,
          email: patch.email !== undefined ? patch.email?.trim() || null : c.email,
          phone: patch.phone !== undefined ? patch.phone?.trim() || null : c.phone,
          consentDate: consentChanged ? (patch.marketingConsent ? today() : null) : c.consentDate,
        };
        return updated;
      }),
    }));
    if (!updated) throw new Error("Cliente introuvable");
    return updated;
  },
  async deleteClient(id) {
    mutate((d) => ({ ...d, clients: d.clients.map((c) => (c.id === id ? { ...c, deletedAt: now() } : c)) }));
  },

  // ---------------- Visits
  async listVisits(filter) {
    const vs = data().visits;
    return filter?.clientId ? vs.filter((v) => v.clientId === filter.clientId) : vs;
  },
  async addVisit(input: VisitInput) {
    const before = remindersFor(data());
    const visit: Visit = { id: uid("vis"), source: "manuel", ...input };
    mutate((d) => ({ ...d, visits: [...d.visits, visit] }));
    const after = remindersFor(data());
    return { visit, newReminders: newReminders(before, after).filter((r) => r.clientId === input.clientId) };
  },
  async updateVisit(id, patch) {
    let updated: Visit | undefined;
    mutate((d) => ({
      ...d,
      visits: d.visits.map((v) => (v.id === id ? (updated = { ...v, ...patch }) : v)),
    }));
    if (!updated) throw new Error("Visite introuvable");
    return updated;
  },
  async deleteVisit(id) {
    mutate((d) => ({ ...d, visits: d.visits.filter((v) => v.id !== id) }));
  },

  // ---------------- Catalogue
  async listPrestations() {
    return data().prestations;
  },
  async updatePrestation(id, patch) {
    mutate((d) => ({ ...d, prestations: d.prestations.map((p) => (p.id === id ? { ...p, ...patch } : p)) }));
    return data().prestations.find((p) => p.id === id)!;
  },

  // ---------------- Reminders
  async listReminders(filter) {
    const rs = remindersFor(data());
    return filter?.clientId ? rs.filter((r) => r.clientId === filter.clientId) : rs;
  },
  async updateReminderStatus(ids, status) {
    mutate((d) => {
      const next = { ...d.reminderStatuses };
      for (const id of ids) {
        if (status === "prevu") delete next[id];
        else next[id] = { status, updatedAt: now() };
      }
      return { ...d, reminderStatuses: next };
    });
  },
  async sendReminders(ids) {
    const d = data();
    const byId = new Map(remindersFor(d).map((r) => [r.id, r]));
    const logs: EmailLog[] = [];
    const statuses = { ...d.reminderStatuses };
    let skipped = 0;
    for (const id of ids) {
      const r = byId.get(id);
      const preview = r ? await mockRepository.previewReminder(id) : null;
      if (!r || r.block || !preview || r.status === "envoye") {
        skipped += 1;
        continue;
      }
      statuses[id] = { status: "envoye", updatedAt: now() };
      logs.push({ id: uid("log"), clientId: r.clientId, reminderType: r.type, sentAt: now(), subject: preview.subject, status: "envoye" });
    }
    mutate((x) => ({ ...x, reminderStatuses: statuses, emailLogs: [...logs, ...x.emailLogs] }));
    return { sent: logs.length, skipped };
  },
  async previewReminder(id) {
    const d = data();
    const r = remindersFor(d).find((x) => x.id === id);
    if (!r) return null;
    const client = d.clients.find((c) => c.id === r.clientId);
    const template = templateFor(r, d.templates, d.customTemplates, d.templateVariants);
    if (!client || !template) return null;
    const visit = r.visitId ? (d.visits.find((v) => v.id === r.visitId) ?? null) : null;
    const prestation = r.prestationId ? (d.prestations.find((p) => p.id === r.prestationId) ?? null) : null;
    const email = composeEmail(template, reminderVars(r, client, visit, prestation, d.settings));
    return { to: client.email, ...email };
  },

  // ---------------- E-mails
  async listTemplates() {
    return data().templates;
  },
  async updateTemplate(type, patch) {
    mutate((d) => ({ ...d, templates: d.templates.map((t) => (t.type === type ? { ...t, ...patch } : t)) }));
    return data().templates.find((t) => t.type === type)!;
  },
  async sendTestEmail(type) {
    // Mock (local dev without Supabase): nothing leaves the browser.
    const d = data();
    const t = d.templates.find((x) => x.type === type);
    if (!t) throw new Error("Modèle introuvable");
    composeEmail(t, SAMPLE_VARS(d.settings));
    await new Promise((r) => setTimeout(r, 400));
  },
  async listEmailLogs(filter) {
    const logs = data().emailLogs;
    return filter?.clientId ? logs.filter((l) => l.clientId === filter.clientId) : logs;
  },

  async listCustomTemplates() {
    return data().customTemplates ?? [];
  },
  async saveCustomTemplate(id, input) {
    const existing = id ? (data().customTemplates ?? []).find((t) => t.id === id) : undefined;
    const saved: CustomTemplate = existing ? { ...existing, ...input } : { id: uid("tpl"), ...input, createdAt: now() };
    mutate((d) => {
      const list = d.customTemplates ?? [];
      return { ...d, customTemplates: existing ? list.map((t) => (t.id === id ? saved : t)) : [...list, saved] };
    });
    return saved;
  },
  async deleteCustomTemplate(id) {
    mutate((d) => ({ ...d, customTemplates: (d.customTemplates ?? []).filter((t) => t.id !== id) }));
  },
  async sendCustomTestEmail() {
    await new Promise((r) => setTimeout(r, 400));
  },

  async listTemplateVariants() {
    return data().templateVariants ?? [];
  },
  async saveTemplateVariant(id, input) {
    const saved: TemplateVariant = { id: id ?? uid("var"), ...input };
    mutate((d) => {
      const list = d.templateVariants ?? [];
      return { ...d, templateVariants: id ? list.map((v) => (v.id === id ? saved : v)) : [...list, saved] };
    });
    return saved;
  },
  async deleteTemplateVariant(id) {
    mutate((d) => ({ ...d, templateVariants: (d.templateVariants ?? []).filter((v) => v.id !== id) }));
  },

  // ---------------- Campaigns (mock: nothing leaves the browser)
  async listCampaigns() {
    return data().campaigns ?? [];
  },
  async saveCampaign(id, draft) {
    const existing = id ? (data().campaigns ?? []).find((c) => c.id === id) : undefined;
    if (id && existing?.status !== "brouillon") throw new Error("Cette campagne est déjà partie.");
    const saved: Campaign = existing
      ? { ...existing, ...draft }
      : { id: uid("camp"), ...draft, status: "brouillon", createdAt: now(), launchedAt: null, finishedAt: null, total: 0, sent: 0, failed: 0 };
    mutate((d) => {
      const list = d.campaigns ?? [];
      return { ...d, campaigns: existing ? list.map((c) => (c.id === id ? saved : c)) : [saved, ...list] };
    });
    return saved;
  },
  async deleteCampaign(id) {
    mutate((d) => ({ ...d, campaigns: (d.campaigns ?? []).filter((c) => c.id !== id || c.status !== "brouillon") }));
  },
  async launchCampaign(id) {
    const d = data();
    const c = (d.campaigns ?? []).find((x) => x.id === id);
    if (!c || c.status !== "brouillon") throw new Error("Cette campagne est déjà partie.");
    if (!campaignReady(c)) throw new Error("Ajoutez un objet et un message.");
    const total = campaignAudience(d.clients, d.visits, d.prestations, c.audience, today()).length;
    if (total === 0) throw new Error("Aucune cliente ne correspond à ces critères.");
    const at = now();
    mutate((x) => ({
      ...x,
      campaigns: (x.campaigns ?? []).map((k) =>
        k.id === id ? { ...k, status: "envoyee", launchedAt: at, finishedAt: at, total, sent: total, failed: 0 } : k,
      ),
    }));
    return { total, sent: total, pending: 0, test: true };
  },
  async sendCampaignTest() {
    await new Promise((r) => setTimeout(r, 400));
    return { to: "vous" };
  },

  // ---------------- Settings
  async getSettings() {
    return data().settings;
  },
  async updateSettings(patch) {
    mutate((d) => ({ ...d, settings: { ...d.settings, ...patch } }));
    return data().settings;
  },

  // ---------------- Export
  async exportAll() {
    const d = data();
    return {
      clients: d.clients,
      visits: d.visits,
      prestations: d.prestations,
      reminders: remindersFor(d),
      emailLogs: d.emailLogs,
    };
  },
  // ---------------- Test data
  async hasDemoData() {
    return data().clients.some((c) => isDemoId(c.id));
  },
  async addDemoData() {
    const demo = buildDemoData(today(), data().prestations);
    mutate((d) => ({
      ...d,
      // Replace any earlier test set, keep every real entry
      clients: [...d.clients.filter((c) => !isDemoId(c.id)), ...demo.clients],
      visits: [...d.visits.filter((v) => !isDemoId(v.id)), ...demo.visits],
    }));
    return { clients: demo.clients.length, visits: demo.visits.length };
  },
  async removeDemoData() {
    mutate((d) => {
      const demoVisits = new Set(d.visits.filter((v) => isDemoId(v.id) || isDemoId(v.clientId)).map((v) => v.id));
      return {
        ...d,
        clients: d.clients.filter((c) => !isDemoId(c.id)),
        visits: d.visits.filter((v) => !demoVisits.has(v.id)),
        emailLogs: d.emailLogs.filter((l) => !isDemoId(l.clientId)),
        // Reminder ids are "type:anchorId" (visit id, or client id for birthdays)
        reminderStatuses: Object.fromEntries(
          Object.entries(d.reminderStatuses).filter(([id]) => {
            const anchor = id.slice(id.indexOf(":") + 1);
            return !isDemoId(anchor) && !demoVisits.has(anchor);
          }),
        ),
      };
    });
  },

  subscribe(listener) {
    listeners.add(listener);
    return () => listeners.delete(listener);
  },
  version: () => version,
};
