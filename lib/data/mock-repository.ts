import { computeReminders, newReminders, suggestVisit, toISODate } from "../reminders";
import { composeEmail, reminderVars, SAMPLE_VARS } from "../emails";
import { matchPrestation, normalize, type PlanityRow } from "../import/planity";
import { planClientImport, phoneKey } from "../import/planity-clients";
import type { Client, EmailLog, Reminder, Visit } from "../types";
import { useDemoStore } from "./demo-store";
import { initialData, type AppData } from "./initial-data";
import type {
  ClientInput,
  ImportPreview,
  ImportPreviewRow,
  Repository,
  VisitInput,
} from "./repository";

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

const sameKey = (a: string | null, b: string | null) => !!a && !!b && normalize(a) === normalize(b);

function findClient(clients: Client[], row: PlanityRow): Client | undefined {
  return clients.find(
    (c) =>
      !c.deletedAt &&
      ((row.email && sameKey(c.email, row.email)) ||
        (row.phone && phoneKey(c.phone) === phoneKey(row.phone)) ||
        (sameKey(c.firstName, row.firstName) && sameKey(c.lastName, row.lastName))),
  );
}

function buildImportPreview(d: AppData, rows: PlanityRow[]): ImportPreview {
  const seenVisits = new Set(d.visits.map((v) => `${v.clientId}|${v.date}|${v.prestationId}`));
  const newClientKeys = new Map<string, string>(); // name key → pseudo id
  const out: ImportPreviewRow[] = [];

  for (const row of rows) {
    const prestation = matchPrestation(row.prestation, d.prestations);
    const existing = findClient(d.clients, row);
    const nameKey = `${normalize(row.firstName)}|${normalize(row.lastName)}`;
    const clientId = existing?.id ?? newClientKeys.get(nameKey) ?? `new:${nameKey}`;
    const visitKey = `${clientId}|${row.date}|${prestation?.id}`;

    let status: ImportPreviewRow["status"];
    if (!prestation) status = "inconnue";
    else if (seenVisits.has(visitKey)) status = "doublon";
    else status = existing ? "existante" : "nouvelle";

    if (!existing) newClientKeys.set(nameKey, clientId);
    if (prestation) seenVisits.add(visitKey);
    out.push({ row, status, clientId: existing?.id ?? null, prestationId: prestation?.id ?? null });
  }

  const importable = out.filter((r) => r.status === "nouvelle" || r.status === "existante");
  return {
    rows: out,
    clientsFound: new Set(out.map((r) => r.clientId ?? `${normalize(r.row.firstName)}|${normalize(r.row.lastName)}`)).size,
    newClients: newClientKeys.size,
    visits: importable.length,
    duplicates: out.filter((r) => r.status === "doublon").length,
    unknownPrestations: out.filter((r) => r.status === "inconnue").length,
  };
}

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
    const template = d.templates.find((t) => t.type === r.type);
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
    // Mock: nothing leaves the browser. Stage 2 will call Resend here.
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

  // ---------------- Settings
  async getSettings() {
    return data().settings;
  },
  async updateSettings(patch) {
    mutate((d) => ({ ...d, settings: { ...d.settings, ...patch } }));
    return data().settings;
  },

  // ---------------- Import / export
  async previewImport(rows) {
    return buildImportPreview(data(), rows);
  },
  async importPlanity(rows) {
    const d = data();
    const preview = buildImportPreview(d, rows);
    const created = new Map<string, Client>();
    const clients: Client[] = [];
    const visits: Visit[] = [];

    const importable = preview.rows
      .filter((r) => r.status === "nouvelle" || r.status === "existante")
      .sort((a, b) => a.row.date.localeCompare(b.row.date));

    for (const r of importable) {
      const prestation = d.prestations.find((p) => p.id === r.prestationId)!;
      let clientId = r.clientId;
      if (!clientId) {
        const key = `${normalize(r.row.firstName)}|${normalize(r.row.lastName)}`;
        let c = created.get(key);
        if (!c) {
          c = {
            id: uid("cli"),
            firstName: r.row.firstName,
            lastName: r.row.lastName,
            email: r.row.email,
            phone: r.row.phone,
            birthDate: null,
            notes: "",
            // Existing customers, analogous services (CNIL "soft opt-in"): every e-mail
            // carries an unsubscribe link, which turns consent off.
            marketingConsent: true,
            consentDate: today(),
            source: "planity",
            createdAt: now(),
            deletedAt: null,
          };
          created.set(key, c);
          clients.push(c);
        }
        clientId = c.id;
      }
      // Same rule as manual entry: a same-zone visit after an uncorrected procedure is its correction.
      const s = suggestVisit(clientId, prestation, r.row.date, [...d.visits, ...visits], d.prestations);
      visits.push({
        id: uid("vis"),
        clientId,
        prestationId: s.prestationId,
        date: r.row.date,
        type: s.type,
        price: s.type === "correction" ? 0 : (r.row.price ?? s.price),
        notes: "",
        source: "planity",
      });
    }

    mutate((x) => ({ ...x, clients: [...x.clients, ...clients], visits: [...x.visits, ...visits] }));
    return { clientsCreated: clients.length, visitsCreated: visits.length, skipped: preview.rows.length - visits.length };
  },
  async previewClientImport(rows) {
    return planClientImport(rows, data().clients);
  },
  async importClients(rows) {
    const plan = planClientImport(rows, data().clients);
    const created: Client[] = plan.create.map((c) => ({
      id: uid("cli"),
      ...c,
      birthDate: null,
      // Existing customers, analogous services (CNIL "soft opt-in"): every e-mail
      // carries an unsubscribe link, which turns consent off.
      marketingConsent: true,
      consentDate: today(),
      source: "planity",
      createdAt: c.createdAt ? `${c.createdAt}T12:00:00.000Z` : now(),
      deletedAt: null,
    }));
    const patches = new Map(plan.update.map((u) => [u.id, u.patch]));
    mutate((d) => ({
      ...d,
      clients: [...d.clients.map((c) => (patches.has(c.id) ? { ...c, ...patches.get(c.id) } : c)), ...created],
    }));
    return { created: created.length, updated: patches.size, skipped: plan.rows.length - plan.counts.nouvelle - plan.counts.existante };
  },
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
  async resetData() {
    cache = null;
    useDemoStore.getState().setData(initialData(), today());
  },

  subscribe(listener) {
    listeners.add(listener);
    return () => listeners.delete(listener);
  },
  version: () => version,
};
