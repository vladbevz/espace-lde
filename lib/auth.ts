// Stage 1 authentication: one account whose credentials live in environment variables
// (AUTH_EMAIL, AUTH_PASSWORD, AUTH_SECRET). The session cookie holds an HMAC of the e-mail,
// so it cannot be forged without AUTH_SECRET. Stage 2 replaces this with Supabase Auth.
// Server-only (node:crypto): used by proxy.ts and the /api/login route.
import { createHmac, timingSafeEqual } from "node:crypto";

export const SESSION_COOKIE = "lymar_session";
export const SESSION_MAX_AGE = 60 * 60 * 24 * 30; // 30 days

type AuthConfig = { email: string; password: string; secret: string };

// Local development only: lets `npm run dev` work without a .env.local. Never used in production.
const DEV_CONFIG: AuthConfig = { email: "test@local", password: "test", secret: "dev-only-secret" };

export function authConfig(): AuthConfig | null {
  const { AUTH_EMAIL, AUTH_PASSWORD, AUTH_SECRET } = process.env;
  if (AUTH_EMAIL && AUTH_PASSWORD && AUTH_SECRET) {
    return { email: AUTH_EMAIL.trim().toLowerCase(), password: AUTH_PASSWORD, secret: AUTH_SECRET };
  }
  // Fail closed in production when the variables are missing.
  return process.env.NODE_ENV === "production" ? null : DEV_CONFIG;
}

function safeEqual(a: string, b: string): boolean {
  const ba = Buffer.from(a);
  const bb = Buffer.from(b);
  return ba.length === bb.length && timingSafeEqual(ba, bb);
}

export function checkCredentials(email: string, password: string): boolean {
  const config = authConfig();
  if (!config) return false;
  // Evaluate both so timing does not reveal which one is wrong.
  const okEmail = safeEqual(email.trim().toLowerCase(), config.email);
  const okPassword = safeEqual(password, config.password);
  return okEmail && okPassword;
}

export function sessionToken(): string | null {
  const config = authConfig();
  if (!config) return null;
  return createHmac("sha256", config.secret).update(`session:${config.email}`).digest("hex");
}

export function isValidSession(token: string | undefined): boolean {
  const expected = sessionToken();
  return Boolean(token && expected && safeEqual(token, expected));
}
