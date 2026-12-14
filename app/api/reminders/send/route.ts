import { NextResponse } from "next/server";
import { currentStaff } from "@/lib/supabase/server";
import { supabaseAdmin } from "@/lib/supabase/admin";
import { parisToday, sendDueReminders } from "@/lib/email/send-reminders";

// "Send now" for chosen reminders (same rules as the daily job). Signed-in staff only.
export const maxDuration = 300;

export async function POST(request: Request) {
  if (!(await currentStaff())) return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  const body = (await request.json().catch(() => null)) as { ids?: unknown } | null;
  const ids = Array.isArray(body?.ids) ? body.ids.filter((x): x is string => typeof x === "string") : [];
  if (ids.length === 0) return NextResponse.json({ error: "ids manquants" }, { status: 400 });
  try {
    return NextResponse.json(await sendDueReminders(supabaseAdmin(), parisToday(), { onlyIds: ids }));
  } catch (e) {
    return NextResponse.json({ error: e instanceof Error ? e.message : String(e) }, { status: 500 });
  }
}
