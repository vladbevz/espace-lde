import { createHash } from "node:crypto";
import { Resend } from "resend";
import type { SupabaseClient } from "@supabase/supabase-js";
import { campaignAudience, campaignReady, renderCampaign } from "../campaigns";
import { isDemoId } from "../data/demo-data";
import { loadAppData, toCampaign, toClient, toSettings, type CampaignRow, type ClientRow, type SettingsRow } from "../data/supabase-mapping";
import { emailMode, toHtml, toText, type EmailMode } from "./dispatch";
import { remainingToday } from "./quota";
import { APP_URL, REPLY_TO, SENDER } from "./send-reminders";
import { oneClickUnsubscribeUrl, unsubscribeUrl } from "./unsubscribe";

// Server-only. A campaign's recipients are fixed at launch; e-mails then leave in batches of 100
// within the daily quota, the rest with the next daily run (cron). Nothing is ever sent twice:
// each recipient row moves from "en_attente" to "envoye"/"erreur" once.

/** In test mode a campaign e-mails at most this many (fictional) clients, all to EMAIL_TEST_TO. */
export const TEST_CAMPAIGN_MAX = 3;
const BATCH = 100; // Resend batch API maximum

export interface LaunchReport {
  mode: EmailMode;
  total: number;
  sent: number;
  pending: number;
  /** Set when the first sending failed: the e-mails wait for the next daily run. */
  warning?: string;
}

export async function launchCampaign(admin: SupabaseClient, id: string, today: string): Promise<LaunchReport> {
  const mode = emailMode(process.env.EMAIL_MODE);
  if (mode === "off") throw new Error("L'envoi d'e-mails est désactivé (EMAIL_MODE=off).");

  const { data: row, error } = await admin.from("campaigns").select("*").eq("id", id).maybeSingle();
  if (error) throw new Error(error.message);
  if (!row) throw new Error("Campagne introuvable.");
  const campaign = toCampaign(row as CampaignRow);
  if (campaign.status !== "brouillon") throw new Error("Cette campagne est déjà partie.");
  if (!campaignReady(campaign)) throw new Error("Ajoutez un objet et un message.");

  const data = await loadAppData(admin);
  // Test mode only ever picks the fictional "demo-" clients
  const clients = mode === "test" ? data.clients.filter((c) => isDemoId(c.id)) : data.clients;
  const audience = campaignAudience(clients, data.visits, data.prestations, campaign.audience, today);
  if (audience.length === 0) throw new Error("Aucune cliente ne correspond à ces critères.");

  // Claim the draft first: a double tap cannot launch it twice
  const { data: claimed, error: claimError } = await admin
    .from("campaigns")
    .update({ status: "en_cours", launched_at: new Date().toISOString(), total: audience.length })
    .eq("id", id)
    .eq("status", "brouillon")
    .select("id");
  if (claimError) throw new Error(claimError.message);
  if (!claimed?.length) throw new Error("Cette campagne est déjà partie.");

  const rows = audience.map((c, i) =>
    mode === "test" && i >= TEST_CAMPAIGN_MAX
      ? { campaign_id: id, client_id: c.id, status: "ignore", error: "mode test : non envoyé" }
      : { campaign_id: id, client_id: c.id, status: "en_attente" },
  );
  for (let i = 0; i < rows.length; i += 500) {
    const { error: insertError } = await admin.from("campaign_recipients").insert(rows.slice(i, i + 500));
    if (insertError) throw new Error(insertError.message);
  }

  let warning: string | undefined;
  const sent = await sendPendingCampaigns(admin, id).catch((e: unknown) => {
    warning = e instanceof Error ? e.message : String(e);
    return 0;
  });
  const { count } = await admin
    .from("campaign_recipients")
    .select("client_id", { count: "exact", head: true })
    .eq("campaign_id", id)
    .eq("status", "en_attente");
  return { mode, total: audience.length, sent, pending: count ?? 0, warning };
}

/** Sends waiting campaign e-mails within today's quota, oldest campaign first. Returns how many left. */
export async function sendPendingCampaigns(admin: SupabaseClient, onlyId?: string): Promise<number> {
  const mode = emailMode(process.env.EMAIL_MODE);
  if (mode === "off") return 0;
  const testTo = process.env.EMAIL_TEST_TO;
  if (mode === "test" && !testTo) throw new Error("EMAIL_TEST_TO manquant en mode test");

  let query = admin.from("campaigns").select("*").eq("status", "en_cours").order("launched_at");
  if (onlyId) query = query.eq("id", onlyId);
  const { data: campaigns, error } = await query;
  if (error) throw new Error(error.message);
  if (!campaigns?.length) return 0;

  const { data: settingsRow } = await admin.from("settings").select("*").eq("id", 1).single();
  const settings = toSettings(settingsRow as SettingsRow);
  const resend = new Resend(process.env.RESEND_API_KEY);
  let remaining = await remainingToday(admin);
  let total = 0;
  const errors: string[] = [];

  for (const raw of campaigns as CampaignRow[]) {
    const campaign = toCampaign(raw);
    while (remaining > 0) {
      const { data: pending, error: pendingError } = await admin
        .from("campaign_recipients")
        .select("client_id")
        .eq("campaign_id", campaign.id)
        .eq("status", "en_attente")
        .order("client_id")
        .limit(Math.min(BATCH, remaining));
      if (pendingError) throw new Error(pendingError.message);
      if (!pending?.length) break;

      const ids = pending.map((p) => p.client_id as string);
      const { data: clientRows, error: clientError } = await admin.from("clients").select("*").in("id", ids);
      if (clientError) throw new Error(clientError.message);
      const byId = new Map((clientRows as ClientRow[]).map((r) => [r.id, toClient(r)]));

      // Unsubscribed or removed since the launch: never e-mailed
      const now = new Date().toISOString();
      const skipped = ids.filter((cid) => {
        const c = byId.get(cid);
        return !c || c.deletedAt || !c.email || !c.marketingConsent;
      });
      const targets = ids.filter((cid) => !skipped.includes(cid)).map((cid) => byId.get(cid)!);
      const updates: Record<string, unknown>[] = skipped.map((cid) => ({
        campaign_id: campaign.id, client_id: cid, status: "ignore", error: "désinscrite ou sans e-mail",
      }));

      if (targets.length) {
        const payload = targets.map((c) => {
          const subject = renderCampaign(campaign.subject, c, settings);
          const body = renderCampaign(campaign.body, c, settings);
          const unsub = unsubscribeUrl(APP_URL, c.id);
          return {
            from: SENDER,
            to: mode === "test" ? testTo! : c.email!,
            replyTo: REPLY_TO,
            subject: mode === "test" ? `[TEST → ${c.email}] ${subject}` : subject,
            html: toHtml(body, unsub),
            text: toText(body, unsub),
            headers: {
              "List-Unsubscribe": `<${oneClickUnsubscribeUrl(APP_URL, c.id)}>`,
              "List-Unsubscribe-Post": "List-Unsubscribe=One-Click",
            },
          };
        });
        // Same batch retried within 24 h is not sent again. "permissive": one bad address does not stop the others.
        const key = createHash("sha256").update(`${mode}:${campaign.id}:${targets.map((c) => c.id).join(",")}`).digest("hex");
        const { data: sent, error: sendError } = await resend.batch.send(payload, {
          idempotencyKey: `campagne:${key}`,
          batchValidation: "permissive",
        });
        if (sendError) {
          // Provider down, quota or key problem: these clients stay "en_attente" for the next run
          if (updates.length) await upsertRecipients(admin, updates);
          errors.push(`${campaign.id}: ${sendError.name}: ${sendError.message}`);
          break;
        }
        const failed = new Map((sent?.errors ?? []).map((e) => [e.index, e.message]));
        const providerIds = [...(sent?.data ?? [])]; // ids of the accepted e-mails, in order
        targets.forEach((c, i) =>
          updates.push(
            failed.has(i)
              ? { campaign_id: campaign.id, client_id: c.id, status: "erreur", error: failed.get(i) }
              : { campaign_id: campaign.id, client_id: c.id, status: "envoye", sent_at: now, provider_id: providerIds.shift()?.id ?? null },
          ),
        );
        const accepted = targets.length - failed.size;
        remaining -= accepted;
        total += accepted;
      }
      await upsertRecipients(admin, updates);
    }
    await refreshCounters(admin, campaign.id);
  }
  if (errors.length && total === 0) throw new Error(errors.join(" · "));
  return total;
}

async function upsertRecipients(admin: SupabaseClient, rows: Record<string, unknown>[]) {
  const { error } = await admin.from("campaign_recipients").upsert(rows);
  if (error) throw new Error(error.message);
}

/** Recomputes sent/failed and closes the campaign when nobody is waiting any more. */
async function refreshCounters(admin: SupabaseClient, id: string) {
  const count = async (status: string) => {
    const { count: n } = await admin
      .from("campaign_recipients")
      .select("client_id", { count: "exact", head: true })
      .eq("campaign_id", id)
      .eq("status", status);
    return n ?? 0;
  };
  const [sent, failed, pending] = await Promise.all([count("envoye"), count("erreur"), count("en_attente")]);
  await admin
    .from("campaigns")
    .update({ sent, failed, ...(pending === 0 ? { status: "envoyee", finished_at: new Date().toISOString() } : {}) })
    .eq("id", id);
}
