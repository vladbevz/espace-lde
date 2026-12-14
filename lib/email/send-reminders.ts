import { Resend } from "resend";
import type { SupabaseClient } from "@supabase/supabase-js";
import { loadAppData } from "../data/supabase-mapping";
import { isDemoId } from "../data/demo-data";
import { DAILY_LIMIT, emailMode, planDispatch, toHtml, toText, type EmailMode } from "./dispatch";
import { remainingToday } from "./quota";
import { oneClickUnsubscribeUrl, unsubscribeUrl } from "./unsubscribe";

// Server-only: sends the reminder e-mails that are due and records them (email_logs + status "envoye").
// Used by the daily cron and by the manual "send now" route.

export const SENDER = "Lymar Dermo Esthetic <rappels@lymardermoesthetic.fr>";
export const REPLY_TO = "anastasiia.lymar@gmail.com";
export const APP_URL = process.env.APP_URL ?? "https://espace.lymardermoesthetic.fr";

export interface SendReport {
  mode: EmailMode;
  planned: number;
  sent: number;
  failed: number;
  deferred: number;
  errors: string[];
}

const pause = (ms: number) => new Promise((r) => setTimeout(r, ms));

/** Today in Paris (the job runs on UTC servers). */
export const parisToday = () => new Intl.DateTimeFormat("en-CA", { timeZone: "Europe/Paris" }).format(new Date());

export async function sendDueReminders(
  admin: SupabaseClient,
  today: string,
  opts: { onlyIds?: string[] } = {},
): Promise<SendReport> {
  const mode = emailMode(process.env.EMAIL_MODE);
  const testTo = process.env.EMAIL_TEST_TO;
  const data = await loadAppData(admin);

  // Test mode only ever touches the fictional "demo-" clients, and every e-mail goes to EMAIL_TEST_TO:
  // real clients can neither receive a test nor have their reminder marked as sent by one.
  const scoped =
    mode === "test" ? { ...data, clients: data.clients.filter((c) => isDemoId(c.id)) } : data;
  // Reminders go first in the shared daily quota; campaigns use what is left
  const limit = mode === "off" ? DAILY_LIMIT : Math.min(DAILY_LIMIT, await remainingToday(admin));
  const plan = planDispatch(scoped, today, { onlyIds: opts.onlyIds, limit });
  const report: SendReport = { mode, planned: plan.send.length, sent: 0, failed: 0, deferred: plan.deferred, errors: [] };
  if (mode === "off" || plan.send.length === 0) return report;
  if (mode === "test" && !testTo) throw new Error("EMAIL_TEST_TO manquant en mode test");

  const resend = new Resend(process.env.RESEND_API_KEY);
  for (const [i, mail] of plan.send.entries()) {
    if (i > 0) await pause(600); // Resend allows ~2 requests per second
    const unsub = unsubscribeUrl(APP_URL, mail.reminder.clientId);
    const to = mode === "test" ? testTo! : mail.to;
    const subject = mode === "test" ? `[TEST → ${mail.to}] ${mail.subject}` : mail.subject;
    const { data: sent, error } = await resend.emails.send(
      {
        from: SENDER,
        to,
        replyTo: REPLY_TO,
        subject,
        html: toHtml(mail.body, unsub),
        text: toText(mail.body, unsub),
        headers: {
          "List-Unsubscribe": `<${oneClickUnsubscribeUrl(APP_URL, mail.reminder.clientId)}>`,
          "List-Unsubscribe-Post": "List-Unsubscribe=One-Click",
        },
      },
      // Same reminder never leaves twice, even if the job is retried within 24 h
      { idempotencyKey: `${mode}:${mail.reminder.id}` },
    );

    const { error: logError } = await admin.from("email_logs").insert({
      client_id: mail.reminder.clientId,
      reminder_id: mail.reminder.id,
      reminder_type: mail.reminder.type,
      subject: mail.subject,
      status: error ? "erreur" : "envoye",
      error: error ? `${error.name}: ${error.message}` : null,
      provider_id: sent?.id ?? null,
    });
    if (error) {
      report.failed += 1;
      report.errors.push(`${mail.reminder.id}: ${error.message}`);
      continue;
    }
    report.sent += 1;
    await admin
      .from("reminder_statuses")
      .upsert({ reminder_id: mail.reminder.id, status: "envoye", updated_at: new Date().toISOString() });
    if (logError) report.errors.push(`log ${mail.reminder.id}: ${logError.message}`);
  }
  return report;
}
