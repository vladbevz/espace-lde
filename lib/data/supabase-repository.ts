"use client";

import { computeReminders, newReminders, toISODate } from "../reminders";
import { composeEmail, reminderVars, templateFor } from "../emails";
import type { Client, Reminder, Visit } from "../types";
import { supabaseBrowser } from "../supabase/browser";
import type { AppData } from "./initial-data";
import { buildDemoData, DEMO_PREFIX, isDemoId } from "./demo-data";
import {
  fromCampaignDraft,
  fromClient,
  fromCustomTemplate,
  fromTemplateVariant,
  fromPrestation,
  fromSettings,
  fromTemplate,
  fromVisit,
  loadAppData,
  toCampaign,
  toCustomTemplate,
  toTemplateVariant,
  type CampaignRow,
  type CustomTemplateRow,
  type TemplateVariantRow,
} from "./supabase-mapping";
import type { CampaignLaunchResult, ClientInput, Repository, VisitInput } from "./repository";

// Repository backed by Supabase. The whole workspace (≈700 clients) is loaded once into memory, so
// screens and reminder computation work exactly as with the in-browser mock; every change is written
// to the database first, then applied locally. RLS limits all of it to app_users.

const db = () => supabaseBrowser();
const now = () => new Date().toISOString();
const today = () => toISODate(new Date());

let state: AppData | null = null;
let loading: Promise<void> | null = null;
let loadedAt = 0;

let version = 0;
const listeners = new Set<() => void>();
function set(next: AppData) {
  state = next;
  version += 1;
  listeners.forEach((l) => l());
}

function data(): AppData {
  if (!state) throw new Error("Données non chargées");
  return state;
}
const mutate = (fn: (d: AppData) => AppData) => set(fn(data()));

/** Throws a readable error when Supabase refuses a write. */
function check<T extends { error: { message: string } | null }>(res: T, what: string): T {
  if (res.error) throw new Error(`${what} : ${res.error.message}`);
  return res;
}

async function load() {
  set(await loadAppData(db()));
  loadedAt = Date.now();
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

/** Reload when she comes back to the tab: the phone and the computer may both have been used. */
function watchFocus() {
  if (typeof document === "undefined") return;
  document.addEventListener("visibilitychange", () => {
    if (document.visibilityState === "visible" && state && Date.now() - loadedAt > 60_000) void load().catch(() => {});
  });
}

async function postJson<T>(url: string, body: unknown): Promise<T> {
  const res = await fetch(url, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
  const json = (await res.json().catch(() => ({}))) as T & { error?: string };
  if (!res.ok) throw new Error(json.error ?? `Erreur ${res.status}`);
  return json;
}

export const supabaseRepository: Repository = {
  async init() {
    if (state) return;
    loading ??= load()
      .then(watchFocus)
      .catch((e) => {
        loading = null; // allow a retry
        throw e;
      });
    return loading;
  },
  isReady: () => state !== null,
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
      id: crypto.randomUUID(),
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
    check(await db().from("clients").insert(fromClient(client)), "Création de la fiche");
    mutate((d) => ({ ...d, clients: [...d.clients, client] }));
    return client;
  },
  async updateClient(id, patch) {
    const c = data().clients.find((x) => x.id === id);
    if (!c) throw new Error("Cliente introuvable");
    const consentChanged = patch.marketingConsent !== undefined && patch.marketingConsent !== c.marketingConsent;
    const updated: Client = {
      ...c,
      ...patch,
      email: patch.email !== undefined ? patch.email?.trim() || null : c.email,
      phone: patch.phone !== undefined ? patch.phone?.trim() || null : c.phone,
      consentDate: consentChanged ? (patch.marketingConsent ? today() : null) : c.consentDate,
    };
    const row = fromClient({ ...updated, id: undefined, createdAt: undefined }); // never rewrite the key or creation date
    check(await db().from("clients").update(row).eq("id", id), "Mise à jour de la fiche");
    mutate((d) => ({ ...d, clients: d.clients.map((x) => (x.id === id ? updated : x)) }));
    return updated;
  },
  async deleteClient(id) {
    const deletedAt = now();
    check(await db().from("clients").update({ deleted_at: deletedAt }).eq("id", id), "Suppression de la fiche");
    mutate((d) => ({ ...d, clients: d.clients.map((c) => (c.id === id ? { ...c, deletedAt } : c)) }));
  },

  // ---------------- Visits
  async listVisits(filter) {
    const vs = data().visits;
    return filter?.clientId ? vs.filter((v) => v.clientId === filter.clientId) : vs;
  },
  async addVisit(input: VisitInput) {
    const before = remindersFor(data());
    const visit: Visit = { id: crypto.randomUUID(), source: "manuel", ...input };
    check(await db().from("visits").insert(fromVisit(visit)), "Enregistrement de la visite");
    mutate((d) => ({ ...d, visits: [...d.visits, visit] }));
    const after = remindersFor(data());
    return { visit, newReminders: newReminders(before, after).filter((r) => r.clientId === input.clientId) };
  },
  async updateVisit(id, patch) {
    const v = data().visits.find((x) => x.id === id);
    if (!v) throw new Error("Visite introuvable");
    const updated: Visit = { ...v, ...patch };
    check(await db().from("visits").update(fromVisit(patch)).eq("id", id), "Modification de la visite");
    mutate((d) => ({ ...d, visits: d.visits.map((x) => (x.id === id ? updated : x)) }));
    return updated;
  },
  async deleteVisit(id) {
    check(await db().from("visits").delete().eq("id", id), "Suppression de la visite");
    mutate((d) => ({ ...d, visits: d.visits.filter((v) => v.id !== id) }));
  },

  // ---------------- Catalogue
  async listPrestations() {
    return data().prestations;
  },
  async updatePrestation(id, patch) {
    check(await db().from("prestations").update(fromPrestation(patch)).eq("id", id), "Mise à jour de la prestation");
    mutate((d) => ({ ...d, prestations: d.prestations.map((p) => (p.id === id ? { ...p, ...patch } : p)) }));
    return data().prestations.find((p) => p.id === id)!;
  },

  // ---------------- Reminders
  async listReminders(filter) {
    const rs = remindersFor(data());
    return filter?.clientId ? rs.filter((r) => r.clientId === filter.clientId) : rs;
  },
  async updateReminderStatus(ids, status) {
    if (status === "prevu") {
      check(await db().from("reminder_statuses").delete().in("reminder_id", ids), "Mise à jour du rappel");
    } else {
      const updatedAt = now();
      const rows = ids.map((reminder_id) => ({ reminder_id, status, updated_at: updatedAt }));
      check(await db().from("reminder_statuses").upsert(rows), "Mise à jour du rappel");
    }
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
    // Sent by the server (Resend key never reaches the browser), then reload what it recorded
    const report = await postJson<{ sent: number; failed: number; planned: number }>("/api/reminders/send", { ids });
    await load();
    return { sent: report.sent, skipped: ids.length - report.sent };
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
    check(await db().from("email_templates").update(fromTemplate(patch)).eq("type", type), "Mise à jour du modèle");
    mutate((d) => ({ ...d, templates: d.templates.map((t) => (t.type === type ? { ...t, ...patch } : t)) }));
    return data().templates.find((t) => t.type === type)!;
  },
  async sendTestEmail(type) {
    await postJson("/api/emails/test", { type });
  },
  async listEmailLogs(filter) {
    const logs = data().emailLogs;
    return filter?.clientId ? logs.filter((l) => l.clientId === filter.clientId) : logs;
  },

  async listCustomTemplates() {
    return data().customTemplates ?? [];
  },
  async saveCustomTemplate(id, input) {
    const row = fromCustomTemplate(input);
    const res = check(
      id
        ? await db().from("custom_templates").update(row).eq("id", id).select().single()
        : await db().from("custom_templates").insert(row).select().single(),
      "Enregistrement de l'e-mail",
    );
    const saved = toCustomTemplate(res.data as CustomTemplateRow);
    mutate((d) => {
      const list = d.customTemplates ?? [];
      return { ...d, customTemplates: id ? list.map((t) => (t.id === id ? saved : t)) : [...list, saved] };
    });
    return saved;
  },
  async deleteCustomTemplate(id) {
    check(await db().from("custom_templates").delete().eq("id", id), "Suppression de l'e-mail");
    mutate((d) => ({ ...d, customTemplates: (d.customTemplates ?? []).filter((t) => t.id !== id) }));
  },
  async sendCustomTestEmail(draft) {
    await postJson("/api/emails/test", draft);
  },

  async listTemplateVariants() {
    return data().templateVariants ?? [];
  },
  async saveTemplateVariant(id, input) {
    const row = fromTemplateVariant(input);
    const res = check(
      id
        ? await db().from("template_variants").update(row).eq("id", id).select().single()
        : await db().from("template_variants").insert(row).select().single(),
      "Enregistrement du texte",
    );
    const saved = toTemplateVariant(res.data as TemplateVariantRow);
    mutate((d) => {
      const list = d.templateVariants ?? [];
      return { ...d, templateVariants: id ? list.map((v) => (v.id === id ? saved : v)) : [...list, saved] };
    });
    return saved;
  },
  async deleteTemplateVariant(id) {
    check(await db().from("template_variants").delete().eq("id", id), "Suppression du texte");
    mutate((d) => ({ ...d, templateVariants: (d.templateVariants ?? []).filter((v) => v.id !== id) }));
  },

  // ---------------- Campaigns
  async listCampaigns() {
    return data().campaigns ?? [];
  },
  async saveCampaign(id, draft) {
    const row = fromCampaignDraft(draft);
    const res = check(
      id
        ? await db().from("campaigns").update(row).eq("id", id).eq("status", "brouillon").select().single()
        : await db().from("campaigns").insert(row).select().single(),
      "Enregistrement de la campagne",
    );
    const saved = toCampaign(res.data as CampaignRow);
    mutate((d) => {
      const list = d.campaigns ?? [];
      return { ...d, campaigns: id ? list.map((c) => (c.id === id ? saved : c)) : [saved, ...list] };
    });
    return saved;
  },
  async deleteCampaign(id) {
    check(await db().from("campaigns").delete().eq("id", id).eq("status", "brouillon"), "Suppression de la campagne");
    mutate((d) => ({ ...d, campaigns: (d.campaigns ?? []).filter((c) => c.id !== id) }));
  },
  async launchCampaign(id) {
    const report = await postJson<Omit<CampaignLaunchResult, "test"> & { mode: string }>("/api/campaigns/launch", { id });
    await load();
    return { total: report.total, sent: report.sent, pending: report.pending, test: report.mode === "test", warning: report.warning };
  },
  async sendCampaignTest(draft) {
    return postJson<{ to: string }>("/api/campaigns/test", draft);
  },

  // ---------------- Settings
  async getSettings() {
    return data().settings;
  },
  async updateSettings(patch) {
    check(await db().from("settings").update(fromSettings(patch)).eq("id", 1), "Mise à jour des paramètres");
    mutate((d) => ({ ...d, settings: { ...d.settings, ...patch } }));
    return data().settings;
  },

  // ---------------- Export
  async exportAll() {
    const d = data();
    return { clients: d.clients, visits: d.visits, prestations: d.prestations, reminders: remindersFor(d), emailLogs: d.emailLogs };
  },

  // ---------------- Test data (ids "demo-…"; real rows are never touched)
  async hasDemoData() {
    return data().clients.some((c) => isDemoId(c.id));
  },
  async addDemoData() {
    await supabaseRepository.removeDemoData();
    const demo = buildDemoData(today(), data().prestations);
    check(await db().from("clients").insert(demo.clients.map(fromClient)), "Données de test");
    check(await db().from("visits").insert(demo.visits.map(fromVisit)), "Données de test");
    await load();
    return { clients: demo.clients.length, visits: demo.visits.length };
  },
  async removeDemoData() {
    // Statuses are keyed "type:anchorId": anchor is a demo visit or a demo client (birthdays)
    check(await db().from("reminder_statuses").delete().like("reminder_id", `%:${DEMO_PREFIX}%`), "Données de test");
    // Visits and e-mail logs go with their client (on delete cascade)
    check(await db().from("clients").delete().like("id", `${DEMO_PREFIX}%`), "Données de test");
    await load();
  },

  subscribe(listener) {
    listeners.add(listener);
    return () => listeners.delete(listener);
  },
  version: () => version,
};
