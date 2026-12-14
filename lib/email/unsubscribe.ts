import { createHmac, timingSafeEqual } from "node:crypto";

// Signed one-click unsubscribe links: the token proves the link came from one of our e-mails,
// so nobody can unsubscribe a client by guessing ids. Server-only (node:crypto).

const secret = () => {
  const s = process.env.UNSUBSCRIBE_SECRET;
  if (!s) throw new Error("UNSUBSCRIBE_SECRET manquant");
  return s;
};

export function unsubscribeToken(clientId: string, key = secret()): string {
  return createHmac("sha256", key).update(`unsubscribe:${clientId}`).digest("base64url").slice(0, 32);
}

export function verifyUnsubscribeToken(clientId: string, token: string, key = secret()): boolean {
  const expected = Buffer.from(unsubscribeToken(clientId, key));
  const given = Buffer.from(token);
  return expected.length === given.length && timingSafeEqual(expected, given);
}

const query = (clientId: string) => `c=${encodeURIComponent(clientId)}&t=${unsubscribeToken(clientId)}`;

/** Link in the e-mail footer: opens a page with a confirm button (mail scanners only follow GET links). */
export function unsubscribeUrl(baseUrl: string, clientId: string): string {
  return `${baseUrl}/desinscription?${query(clientId)}`;
}

/** RFC 8058 one-click target for the List-Unsubscribe header (POST only). */
export function oneClickUnsubscribeUrl(baseUrl: string, clientId: string): string {
  return `${baseUrl}/api/unsubscribe?${query(clientId)}`;
}
