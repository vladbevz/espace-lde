import { NextResponse, type NextRequest } from "next/server";
import { createServerClient } from "@supabase/ssr";
import { SUPABASE_PUBLISHABLE_KEY, SUPABASE_URL, supabaseConfigured } from "@/lib/supabase/env";

// Auth guard: refreshes the Supabase session cookie and sends visitors without a session to /login.
// Data itself is protected by RLS (only app_users see anything); this guard only keeps the screens private.

/** Reachable without a session. */
const PUBLIC = ["/login", "/mot-de-passe", "/desinscription", "/api/unsubscribe", "/api/cron/", "/api/password/"];
const isPublic = (path: string) => PUBLIC.some((p) => (p.endsWith("/") ? path.startsWith(p) : path === p));

export async function proxy(request: NextRequest) {
  const { pathname } = request.nextUrl;

  // Checkout without .env.local: local development on the in-browser mock, nothing to guard.
  if (!supabaseConfigured) {
    return process.env.NODE_ENV === "production"
      ? new NextResponse("Configuration Supabase manquante", { status: 503 })
      : NextResponse.next();
  }

  let response = NextResponse.next({ request });
  const supabase = createServerClient(SUPABASE_URL, SUPABASE_PUBLISHABLE_KEY, {
    cookies: {
      getAll: () => request.cookies.getAll(),
      setAll: (list) => {
        for (const { name, value } of list) request.cookies.set(name, value);
        response = NextResponse.next({ request });
        for (const { name, value, options } of list) response.cookies.set(name, value, options);
      },
    },
  });
  // Verifies the token (and refreshes it when needed); do not put code between createServerClient and this call.
  const { data } = await supabase.auth.getClaims();
  const signedIn = Boolean(data?.claims?.sub);

  const withCookies = (res: NextResponse) => {
    for (const c of response.cookies.getAll()) res.cookies.set(c);
    return res;
  };

  if (pathname === "/login" && signedIn) return withCookies(NextResponse.redirect(new URL("/", request.url)));
  if (signedIn || isPublic(pathname)) return response;
  if (pathname.startsWith("/api/")) return withCookies(NextResponse.json({ error: "unauthorized" }, { status: 401 }));
  return withCookies(NextResponse.redirect(new URL("/login", request.url)));
}

export const config = {
  matcher: ["/((?!_next/static|_next/image|favicon.ico|manifest.webmanifest|fonts/|.*\\.(?:svg|png|jpg|ico|woff2?|otf)$).*)"],
};
