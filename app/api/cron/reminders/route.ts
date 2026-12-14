import { NextResponse } from "next/server";
import { supabaseAdmin } from "@/lib/supabase/admin";
import { parisToday, sendDueReminders } from "@/lib/email/send-reminders";
import { sendPendingCampaigns } from "@/lib/email/send-campaigns";

// Daily job (vercel.json → crons): reminders first, then campaign e-mails within what is left of the quota.
// Vercel calls it with "Authorization: Bearer $CRON_SECRET".
export const maxDuration = 300;

export async function GET(request: Request) {
  const secret = process.env.CRON_SECRET;
  if (!secret || request.headers.get("authorization") !== `Bearer ${secret}`) {
    return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  }
  try {
    const admin = supabaseAdmin();
    const reminders = await sendDueReminders(admin, parisToday());
    const campaigns = await sendPendingCampaigns(admin).catch((e: unknown) => (e instanceof Error ? e.message : String(e)));
    return NextResponse.json({ reminders, campaigns });
  } catch (e) {
    return NextResponse.json({ error: e instanceof Error ? e.message : String(e) }, { status: 500 });
  }
}
