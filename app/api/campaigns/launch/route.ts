import { NextResponse } from "next/server";
import { currentStaff } from "@/lib/supabase/server";
import { supabaseAdmin } from "@/lib/supabase/admin";
import { launchCampaign } from "@/lib/email/send-campaigns";
import { parisToday } from "@/lib/email/send-reminders";

// Launches a draft campaign: fixes the recipients, then sends what today's quota allows. Signed-in staff only.
export const maxDuration = 300;

export async function POST(request: Request) {
  if (!(await currentStaff())) return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  const body = (await request.json().catch(() => null)) as { id?: unknown } | null;
  const id = typeof body?.id === "string" ? body.id : "";
  if (!id) return NextResponse.json({ error: "id manquant" }, { status: 400 });
  try {
    return NextResponse.json(await launchCampaign(supabaseAdmin(), id, parisToday()));
  } catch (e) {
    return NextResponse.json({ error: e instanceof Error ? e.message : String(e) }, { status: 400 });
  }
}
