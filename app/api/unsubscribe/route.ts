import { NextResponse } from "next/server";
import { supabaseAdmin } from "@/lib/supabase/admin";
import { verifyUnsubscribeToken } from "@/lib/email/unsubscribe";

// Unsubscribe a client (marketing_consent = false). Two callers:
// - the confirm form on /desinscription (form POST → redirect back with ?ok=1),
// - mail clients' one-click button (RFC 8058: POST "List-Unsubscribe=One-Click", ids in the query).
export async function POST(request: Request) {
  const url = new URL(request.url);
  const form = await request.formData().catch(() => null);
  const c = (form?.get("c") as string | null) ?? url.searchParams.get("c") ?? "";
  const t = (form?.get("t") as string | null) ?? url.searchParams.get("t") ?? "";
  const fromPage = form?.get("from") === "page";

  if (!c || !t || !verifyUnsubscribeToken(c, t)) {
    return fromPage
      ? NextResponse.redirect(new URL("/desinscription?invalide=1", url), 303)
      : NextResponse.json({ error: "lien invalide" }, { status: 400 });
  }
  const { error } = await supabaseAdmin().from("clients").update({ marketing_consent: false }).eq("id", c);
  if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  return fromPage ? NextResponse.redirect(new URL("/desinscription?ok=1", url), 303) : NextResponse.json({ ok: true });
}
