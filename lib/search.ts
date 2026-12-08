import { normalize } from "./import/planity";
import type { Client } from "./types";

/** Accent-insensitive search on name, phone and e-mail. */
export function clientMatches(client: Client, query: string): boolean {
  const q = normalize(query);
  if (!q) return true;
  const digits = query.replace(/\D/g, "");
  const name = normalize(`${client.firstName} ${client.lastName}`);
  const reversed = normalize(`${client.lastName} ${client.firstName}`);
  if (name.includes(q) || reversed.includes(q)) return true;
  if (client.email && normalize(client.email).includes(q)) return true;
  if (digits.length >= 3 && client.phone) {
    const phone = client.phone.replace(/\D/g, "");
    const local = phone.replace(/^33/, "0");
    return phone.includes(digits) || local.includes(digits);
  }
  return false;
}
