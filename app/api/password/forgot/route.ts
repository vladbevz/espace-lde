import { NextResponse } from "next/server";
import { Resend } from "resend";
import { supabaseAdmin } from "@/lib/supabase/admin";
import { toHtml } from "@/lib/email/dispatch";
import { APP_URL, SENDER } from "@/lib/email/send-reminders";

// "Mot de passe oublié": e-mails a one-time link (valid ~1 h) to an account that has access to the app.
// Sent through Resend, so no SMTP set-up in Supabase is needed. The answer is the same whether or not
// the address exists, so the form cannot be used to find out who has an account.
export async function POST(request: Request) {
  const body = (await request.json().catch(() => null)) as { email?: unknown } | null;
  const email = typeof body?.email === "string" ? body.email.trim().toLowerCase() : "";
  if (!email.includes("@")) return NextResponse.json({ error: "Adresse e-mail invalide." }, { status: 400 });

  try {
    const admin = supabaseAdmin();
    const { data, error } = await admin.auth.admin.generateLink({ type: "recovery", email });
    if (error || !data.user) return NextResponse.json({ ok: true }); // unknown address: say nothing
    const { data: staff } = await admin.from("app_users").select("user_id").eq("user_id", data.user.id).maybeSingle();
    if (!staff) return NextResponse.json({ ok: true });

    const link = `${APP_URL}/mot-de-passe?token_hash=${encodeURIComponent(data.properties.hashed_token)}`;
    const text = `Bonjour,

Pour choisir un nouveau mot de passe pour votre espace pro, ouvrez ce lien (valable une heure) :
${link}

Si vous n'avez rien demandé, ignorez simplement cet e-mail : votre mot de passe ne change pas.`;
    const { error: sendError } = await new Resend(process.env.RESEND_API_KEY).emails.send({
      from: SENDER,
      to: email,
      subject: "Votre nouveau mot de passe — Espace Pro Lymar",
      html: toHtml(text, null),
      text,
    });
    if (sendError) return NextResponse.json({ error: "L'e-mail n'a pas pu partir. Réessayez dans un instant." }, { status: 502 });
    return NextResponse.json({ ok: true });
  } catch {
    return NextResponse.json({ error: "Service indisponible. Réessayez dans un instant." }, { status: 503 });
  }
}
