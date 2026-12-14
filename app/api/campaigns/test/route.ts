import { NextResponse } from "next/server";
import { Resend } from "resend";
import { currentStaff } from "@/lib/supabase/server";
import { renderCampaign } from "@/lib/campaigns";
import { toHtml, toText } from "@/lib/email/dispatch";
import { toSettings, type SettingsRow } from "@/lib/data/supabase-mapping";
import { APP_URL, REPLY_TO, SENDER } from "@/lib/email/send-reminders";

// Sends the campaign being written (not saved yet, possibly) to the signed-in user's own address only.
export async function POST(request: Request) {
  const staff = await currentStaff();
  if (!staff?.user.email) return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  const body = (await request.json().catch(() => null)) as { subject?: unknown; body?: unknown } | null;
  const subject = typeof body?.subject === "string" ? body.subject.trim() : "";
  const text = typeof body?.body === "string" ? body.body : "";
  if (!subject || !text.trim()) return NextResponse.json({ error: "Ajoutez un objet et un message." }, { status: 400 });

  const { data: s } = await staff.supabase.from("settings").select("*").eq("id", 1).maybeSingle();
  if (!s) return NextResponse.json({ error: "réglages introuvables" }, { status: 500 });
  const settings = toSettings(s as SettingsRow);
  const sample = { firstName: "Camille", lastName: "Exemple" };
  const unsub = `${APP_URL}/desinscription`;
  const filled = renderCampaign(text, sample, settings);
  const { error } = await new Resend(process.env.RESEND_API_KEY).emails.send({
    from: SENDER,
    to: staff.user.email,
    replyTo: REPLY_TO,
    subject: `[Test] ${renderCampaign(subject, sample, settings)}`,
    html: toHtml(filled, unsub),
    text: toText(filled, unsub),
  });
  if (error) return NextResponse.json({ error: error.message }, { status: 502 });
  return NextResponse.json({ to: staff.user.email });
}
