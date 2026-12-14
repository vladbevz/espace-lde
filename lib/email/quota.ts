import type { SupabaseClient } from "@supabase/supabase-js";

// One daily e-mail budget shared by reminders and campaigns. Resend's free plan allows 100 e-mails a day:
// set EMAIL_DAILY_LIMIT to the plan's figure when it changes (e.g. 2000 on a paid plan).

export const dailyLimit = () => Math.max(0, Number(process.env.EMAIL_DAILY_LIMIT) || 100);

/** Start of the current UTC day (Resend counts its daily quota in UTC). */
export const utcDayStart = (now = new Date()) =>
  new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate())).toISOString();

/** E-mails still allowed today, after the reminders and campaign e-mails already sent. */
export async function remainingToday(admin: SupabaseClient): Promise<number> {
  const since = utcDayStart();
  const [logs, recipients] = await Promise.all([
    admin.from("email_logs").select("id", { count: "exact", head: true }).eq("status", "envoye").gte("sent_at", since),
    admin.from("campaign_recipients").select("client_id", { count: "exact", head: true }).eq("status", "envoye").gte("sent_at", since),
  ]);
  if (logs.error) throw new Error(`quota: ${logs.error.message}`);
  if (recipients.error) throw new Error(`quota: ${recipients.error.message}`);
  return Math.max(0, dailyLimit() - (logs.count ?? 0) - (recipients.count ?? 0));
}
