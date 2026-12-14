import { NextResponse } from "next/server";
import { Resend } from "resend";
import { currentStaff } from "@/lib/supabase/server";
import { composeEmail, SAMPLE_VARS } from "@/lib/emails";
import { toHtml, toText } from "@/lib/email/dispatch";
import { toSettings, toTemplate, type SettingsRow, type TemplateRow } from "@/lib/data/supabase-mapping";
import { APP_URL, REPLY_TO, SENDER } from "@/lib/email/send-reminders";

// Sends one template, filled with sample values, to the signed-in user's own address.
export async function POST(request: Request) {
  const staff = await currentStaff();
  if (!staff?.user.email) return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  const body = (await request.json().catch(() => null)) as { type?: unknown } | null;
  const type = typeof body?.type === "string" ? body.type : "";

  const [{ data: t }, { data: s }] = await Promise.all([
    staff.supabase.from("email_templates").select("*").eq("type", type).maybeSingle(),
    staff.supabase.from("settings").select("*").eq("id", 1).maybeSingle(),
  ]);
  if (!t || !s) return NextResponse.json({ error: "modèle introuvable" }, { status: 404 });

  const email = composeEmail(toTemplate(t as TemplateRow), SAMPLE_VARS(toSettings(s as SettingsRow)));
  const sample = `${APP_URL}/desinscription`;
  const { error } = await new Resend(process.env.RESEND_API_KEY).emails.send({
    from: SENDER,
    to: staff.user.email,
    replyTo: REPLY_TO,
    subject: `[Test] ${email.subject}`,
    html: toHtml(email.body, sample),
    text: toText(email.body, sample),
  });
  if (error) return NextResponse.json({ error: error.message }, { status: 502 });
  return NextResponse.json({ to: staff.user.email });
}
