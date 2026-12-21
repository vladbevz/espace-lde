import { NextResponse } from "next/server";
import { Resend } from "resend";
import { currentStaff } from "@/lib/supabase/server";
import { composeEmail, SAMPLE_VARS } from "@/lib/emails";
import { toHtml, toText } from "@/lib/email/dispatch";
import { toSettings, toTemplate, type SettingsRow, type TemplateRow } from "@/lib/data/supabase-mapping";
import { APP_URL, REPLY_TO, SENDER } from "@/lib/email/send-reminders";

// Sends one template — a built-in one by type, or a text being written ({subject, body}) — filled with
// sample values, to the signed-in user's own address only.
export async function POST(request: Request) {
  const staff = await currentStaff();
  if (!staff?.user.email) return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  const body = (await request.json().catch(() => null)) as { type?: unknown; subject?: unknown; body?: unknown; prestation?: unknown } | null;
  const type = typeof body?.type === "string" ? body.type : "";
  const draft =
    typeof body?.subject === "string" && typeof body?.body === "string" && body.subject.trim() && body.body.trim()
      ? { subject: body.subject, body: body.body }
      : null;

  const [{ data: t }, { data: s }] = await Promise.all([
    draft ? Promise.resolve({ data: null }) : staff.supabase.from("email_templates").select("*").eq("type", type).maybeSingle(),
    staff.supabase.from("settings").select("*").eq("id", 1).maybeSingle(),
  ]);
  const template = draft ?? (t ? toTemplate(t as TemplateRow) : null);
  if (!template || !s) return NextResponse.json({ error: "Ajoutez un objet et un message." }, { status: 400 });

  const vars = SAMPLE_VARS(toSettings(s as SettingsRow));
  if (typeof body?.prestation === "string" && body.prestation.trim()) vars.prestation = body.prestation.trim();
  const email = composeEmail(template, vars);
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
