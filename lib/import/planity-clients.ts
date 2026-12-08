import type { Client } from "../types";
import { FEMALE_FIRST_NAMES, MALE_FIRST_NAMES } from "./first-names";
import { normalize, splitCsv, toISO } from "./planity";

// Planity "fichier client" export: one row per client, the whole name in a single "Nom" column,
// no visit history. Columns: Nom, Téléphone, Email, Commentaires, address fields, Genre,
// Anniversaire, Année de naissance, Crée le, Supprimé le.

export type ClientRowWarning =
  | "sans_contact" // neither e-mail nor phone
  | "email_corrige" // obvious domain typo fixed (orange.fr, hotmail.fr…)
  | "email_salon" // the salon's own address used as a placeholder: removed
  | "email_invalide" // not an e-mail address: removed
  | "sans_prenom"; // only a last name could be read (e.g. "Mme Dupont")

export interface PlanityClientRow {
  line: number;
  rawName: string;
  firstName: string;
  lastName: string;
  email: string | null;
  emailOriginal: string | null;
  phone: string | null;
  notes: string;
  createdAt: string | null; // ISO yyyy-MM-dd
  deletedAt: string | null; // ISO yyyy-MM-dd, deleted in Planity
  /** Not a person (e.g. "Carte cadeau", "consult"). */
  junk: boolean;
  warnings: ClientRowWarning[];
}

const COLUMNS = {
  name: ["nom", "nom complet", "client", "cliente"],
  phone: ["telephone", "tel", "portable", "mobile"],
  email: ["email", "e mail", "mail", "adresse email"],
  notes: ["commentaires", "commentaire", "notes", "note"],
  createdAt: ["cree le", "creee le", "date de creation"],
  deletedAt: ["supprime le", "supprimee le", "date de suppression"],
} as const;

/** Client export = has a deletion/creation column and no appointment columns. */
export function isPlanityClientExport(text: string): boolean {
  const header = splitCsv(text)[0]?.map(normalize) ?? [];
  const has = (aliases: readonly string[]) => header.some((h) => aliases.includes(h));
  return has(COLUMNS.name) && (has(COLUMNS.deletedAt) || has(COLUMNS.createdAt)) && !header.includes("prestation");
}

// ---------- names

const TITLES = new Set(["mme", "mlle", "madame", "mademoiselle", "mr", "m", "monsieur", "mrs", "ms"]);
const JUNK_WORDS = new Set(["consult", "consultation", "carte", "cadeau", "test", "voyage", "rdv", "bon", "inconnu", "inconnue"]);
const PARTICLES = new Set(["de", "du", "des", "la", "le", "van", "von", "da", "di", "dos"]);

/** 2 = female first name, 1 = male first name, 0 = unknown. Compound names score as their weakest part. */
function firstNameScore(token: string): number {
  const parts = normalize(token).split(" ").join("-").split("-").filter(Boolean);
  if (!parts.length) return 0;
  return Math.min(...parts.map((p) => (FEMALE_FIRST_NAMES.has(p) ? 2 : MALE_FIRST_NAMES.has(p) ? 1 : 0)));
}

const isUpper = (t: string) => t.length > 1 && t === t.toUpperCase() && t !== t.toLowerCase();

/** "DUPONT" / "dupont" → "Dupont", "marie-claire" → "Marie-Claire". Mixed case is kept as typed. */
export function tidyCase(token: string): string {
  if (token !== token.toUpperCase() && token !== token.toLowerCase()) return token;
  return token.toLowerCase().replace(/(^|[\s'’-])(\p{L})/gu, (_, sep: string, ch: string) => sep + ch.toUpperCase());
}

export interface SplitName {
  firstName: string;
  lastName: string;
  junk: boolean;
}

/**
 * Splits a single free-text name into first and last name. Order in Planity varies
 * ("Marie Dupont" / "Dupont Marie" / "DUPONT Marie"), so it relies on, in order:
 * a title ("Mme Dupont" → last name only), an all-caps surname, a list of common first names,
 * the e-mail address ("marie.dupont@…"), and finally "Prénom Nom", the most common order.
 */
export function splitName(raw: string, email?: string | null): SplitName {
  let tokens = raw.replace(/\s+/g, " ").trim().split(" ").filter(Boolean);
  const norm = tokens.map((t) => normalize(t));
  const letters = normalize(raw).replace(/[^a-z]/g, "");
  // Too short to be a name ("j", "si") or a booking note ("Carte cadeau", "consult")
  if (letters.length < 3 || norm.some((t) => JUNK_WORDS.has(t))) return { firstName: "", lastName: tidyCase(raw.trim()), junk: true };

  let titled = false;
  while (tokens.length > 1 && TITLES.has(normalize(tokens[0]))) {
    tokens = tokens.slice(1);
    titled = true;
  }
  if (TITLES.has(normalize(tokens[0]))) return { firstName: "", lastName: "", junk: true };
  const join = (ts: string[]) => ts.map(tidyCase).join(" ");
  if (titled) return { firstName: "", lastName: join(tokens), junk: false };

  if (tokens.length === 1) {
    return firstNameScore(tokens[0]) > 0
      ? { firstName: join(tokens), lastName: "", junk: false }
      : { firstName: "", lastName: join(tokens), junk: false };
  }

  // Surname written in capitals: "DUPONT Marie", "Marie DUPONT"
  const caps = tokens.map(isUpper);
  if (caps.some(Boolean) && !caps.every(Boolean)) {
    return {
      firstName: join(tokens.filter((_, i) => !caps[i])),
      lastName: join(tokens.filter((_, i) => caps[i])),
      junk: false,
    };
  }

  const scores = tokens.map(firstNameScore);
  const head = scores[0];
  const tail = scores[scores.length - 1];
  let reversed = tail > head;
  if (tail === head && email) {
    // Addresses usually start with the first name: "Dupont Marie" + "marie.dupont@…" → reversed
    const local = normalize(email.split("@")[0]).replace(/ /g, "");
    const first = normalize(tokens[0]).replace(/ /g, "");
    const last = normalize(tokens[tokens.length - 1]).replace(/ /g, "");
    if (last.length > 1 && local.startsWith(last) && !local.startsWith(first)) reversed = true;
  }

  if (!reversed) {
    // Leading run of first names ("Anne Marie Dupont"), keeping at least one token for the surname
    let n = 1;
    // "Anne Marie Lefort": extend with names at least as likely as the first one ("Anne Martin Lefort" stops)
    while (n < tokens.length - 1 && scores[n] >= Math.max(head, 1) && !PARTICLES.has(normalize(tokens[n]))) n++;
    return { firstName: join(tokens.slice(0, n)), lastName: join(tokens.slice(n)), junk: false };
  }
  let n = tokens.length - 1;
  while (n > 1 && scores[n - 1] >= tail) n--;
  return { firstName: join(tokens.slice(n)), lastName: join(tokens.slice(0, n)), junk: false };
}

// ---------- contacts

const KNOWN_DOMAINS = [
  "gmail.com", "hotmail.fr", "hotmail.com", "orange.fr", "yahoo.fr", "yahoo.com", "icloud.com", "live.fr",
  "laposte.net", "outlook.fr", "outlook.com", "wanadoo.fr", "sfr.fr", "free.fr", "msn.com", "me.com", "ymail.com",
  "aol.com", "neuf.fr", "bbox.fr", "club-internet.fr", "proton.me", "protonmail.com", "gmx.fr", "live.com", "mac.com",
];

function distance(a: string, b: string): number {
  const dp = Array.from({ length: b.length + 1 }, (_, j) => j);
  for (let i = 1; i <= a.length; i++) {
    let prev = dp[0];
    dp[0] = i;
    for (let j = 1; j <= b.length; j++) {
      const tmp = dp[j];
      dp[j] = Math.min(dp[j] + 1, dp[j - 1] + 1, prev + (a[i - 1] === b[j - 1] ? 0 : 1));
      prev = tmp;
    }
  }
  return dp[b.length];
}

/** Fixes one-letter typos in common mail domains ("oranfe.fr" → "orange.fr"). */
export function fixEmailDomain(email: string): string {
  const at = email.lastIndexOf("@");
  const domain = email.slice(at + 1);
  if (KNOWN_DOMAINS.includes(domain) || domain.length < 6) return email;
  const close = KNOWN_DOMAINS.filter((d) => distance(d, domain) === 1);
  return close.length === 1 ? `${email.slice(0, at + 1)}${close[0]}` : email;
}

interface CleanEmail {
  email: string | null;
  warnings: ClientRowWarning[];
}

export function cleanEmail(raw: string, salonEmails: string[] = []): CleanEmail {
  const e = raw.trim().toLowerCase().replace(/\s+/g, "");
  if (!e) return { email: null, warnings: [] };
  if (!/^[^@]+@[^@]+\.[a-z]{2,}$/.test(e)) return { email: null, warnings: ["email_invalide"] };
  // The salon's own address typed in when a client had none
  if (salonEmails.includes(e) || /lymar/.test(e.split("@")[0])) return { email: null, warnings: ["email_salon"] };
  const fixed = fixEmailDomain(e);
  return { email: fixed, warnings: fixed !== e ? ["email_corrige"] : [] };
}

/** "+33612345678" / "06 12 34 56 78" → "+33 6 12 34 56 78". Other formats are kept as typed. */
export function formatPhone(raw: string): string | null {
  const t = raw.trim();
  if (!t) return null;
  const digits = t.replace(/[^\d+]/g, "");
  const national = digits.startsWith("+33") ? digits.slice(3) : digits.startsWith("0033") ? digits.slice(4) : digits.startsWith("0") ? digits.slice(1) : null;
  if (national && /^\d{9}$/.test(national)) return `+33 ${national[0]} ${national.slice(1).match(/\d{2}/g)!.join(" ")}`;
  return t;
}

export const phoneKey = (p: string | null) => {
  if (!p) return null;
  const d = p.replace(/\D/g, "").replace(/^0033/, "0").replace(/^33(?=\d{9}$)/, "0");
  return d.length >= 6 ? d : null;
};

// ---------- parsing

export interface ClientParseResult {
  rows: PlanityClientRow[];
  errors: string[];
}

export function parsePlanityClients(text: string, options: { salonEmails?: string[] } = {}): ClientParseResult {
  const table = splitCsv(text);
  if (table.length === 0) return { rows: [], errors: ["Fichier vide."] };
  const header = table[0].map(normalize);
  const col = Object.fromEntries(
    Object.entries(COLUMNS).map(([k, aliases]) => [k, header.findIndex((h) => (aliases as readonly string[]).includes(h))]),
  ) as Record<keyof typeof COLUMNS, number>;
  if (col.name < 0) return { rows: [], errors: ["Colonne « Nom » introuvable."] };

  const salon = (options.salonEmails ?? []).map((e) => e.trim().toLowerCase());
  const rows: PlanityClientRow[] = [];
  table.slice(1).forEach((cells, i) => {
    const get = (k: keyof typeof COLUMNS) => (col[k] >= 0 ? (cells[col[k]] ?? "").trim() : "");
    const rawName = get("name");
    const rawEmail = get("email");
    if (!rawName && !rawEmail && !get("phone")) return;
    const { email, warnings } = cleanEmail(rawEmail, salon);
    const name = splitName(rawName, email);
    const phone = formatPhone(get("phone"));
    if (!email && !phone) warnings.push("sans_contact");
    if (!name.junk && !name.firstName) warnings.push("sans_prenom");
    rows.push({
      line: i + 2,
      rawName,
      firstName: name.firstName,
      lastName: name.lastName,
      email,
      emailOriginal: rawEmail || null,
      phone,
      notes: get("notes"),
      createdAt: toISO(get("createdAt")),
      deletedAt: toISO(get("deletedAt")),
      junk: name.junk,
      warnings,
    });
  });
  return { rows, errors: [] };
}

// ---------- import plan (pure: the repository only applies it)

export type ClientImportStatus =
  | "nouvelle" // will be created
  | "existante" // already in the app (only missing e-mail / phone / notes are filled in)
  | "fusionnee" // same person as an earlier row of the file
  | "supprimee" // deleted in Planity
  | "ignoree"; // not a person

export interface ClientImportRow {
  row: PlanityClientRow;
  status: ClientImportStatus;
  /** Existing app client, or the file line this row was merged into. */
  existingId: string | null;
  mergedIntoLine: number | null;
}

export type ClientDraft = Pick<Client, "firstName" | "lastName" | "email" | "phone" | "notes"> & { createdAt: string | null };

export interface ClientImportPlan {
  rows: ClientImportRow[];
  create: ClientDraft[];
  update: { id: string; patch: Partial<Pick<Client, "email" | "phone" | "notes">> }[];
  counts: Record<ClientImportStatus, number>;
}

const nameTokens = (first: string, last: string) => new Set(normalize(`${first} ${last}`).split(" ").filter((t) => t.length > 1));
const sameSet = (a: Set<string>, b: Set<string>) => a.size > 0 && a.size === b.size && [...a].every((t) => b.has(t));
const subset = (a: Set<string>, b: Set<string>) => a.size > 0 && [...a].every((t) => b.has(t));

interface Person {
  tokens: Set<string>;
  email: string | null;
  phone: string | null;
}

/**
 * Same person when the name words are identical in any order ("Dupont Marie" = "Marie Dupont"),
 * or when they share an e-mail / phone and one name contains the other ("Mme Dupont" ⊂ "Marie Dupont").
 * A shared contact alone is not enough: families often share an address or a phone.
 */
function samePerson(a: Person, b: Person): boolean {
  if (sameSet(a.tokens, b.tokens)) return true;
  const contact = (!!a.email && a.email === b.email) || (!!a.phone && phoneKey(a.phone) === phoneKey(b.phone));
  return contact && (subset(a.tokens, b.tokens) || subset(b.tokens, a.tokens));
}

export function planClientImport(rows: PlanityClientRow[], existing: Client[]): ClientImportPlan {
  const alive = existing.filter((c) => !c.deletedAt);
  const known = alive.map((c) => ({ c, p: { tokens: nameTokens(c.firstName, c.lastName), email: c.email?.toLowerCase() ?? null, phone: c.phone } }));
  const drafts: { line: number; p: Person; d: ClientDraft }[] = [];
  const updates = new Map<string, ClientImportPlan["update"][number]["patch"]>();
  const out: ClientImportRow[] = [];

  for (const row of rows) {
    const base = { row, existingId: null, mergedIntoLine: null };
    if (row.deletedAt) {
      out.push({ ...base, status: "supprimee" });
      continue;
    }
    if (row.junk) {
      out.push({ ...base, status: "ignoree" });
      continue;
    }
    const p: Person = { tokens: nameTokens(row.firstName, row.lastName), email: row.email, phone: row.phone };

    const match = known.find((k) => samePerson(k.p, p));
    if (match) {
      const patch = updates.get(match.c.id) ?? {};
      if (!match.c.email && !patch.email && row.email) patch.email = row.email;
      if (!match.c.phone && !patch.phone && row.phone) patch.phone = row.phone;
      if (!match.c.notes && !patch.notes && row.notes) patch.notes = row.notes;
      if (Object.keys(patch).length) updates.set(match.c.id, patch);
      out.push({ ...base, status: "existante", existingId: match.c.id });
      continue;
    }

    const twin = drafts.find((x) => samePerson(x.p, p));
    if (twin) {
      // Keep the most complete record: missing contacts, longer name, earliest creation date
      const d = twin.d;
      d.email ??= row.email;
      d.phone ??= row.phone;
      if (row.notes && !d.notes.includes(row.notes)) d.notes = d.notes ? `${d.notes}\n${row.notes}` : row.notes;
      if (!d.firstName && row.firstName) {
        d.firstName = row.firstName;
        d.lastName = row.lastName;
      }
      if (row.createdAt && (!d.createdAt || row.createdAt < d.createdAt)) d.createdAt = row.createdAt;
      twin.p = { tokens: new Set([...twin.p.tokens, ...p.tokens]), email: d.email, phone: d.phone };
      out.push({ ...base, status: "fusionnee", mergedIntoLine: twin.line });
      continue;
    }

    drafts.push({
      line: row.line,
      p,
      d: { firstName: row.firstName, lastName: row.lastName, email: row.email, phone: row.phone, notes: row.notes, createdAt: row.createdAt },
    });
    out.push({ ...base, status: "nouvelle" });
  }

  const counts = { nouvelle: 0, existante: 0, fusionnee: 0, supprimee: 0, ignoree: 0 };
  for (const r of out) counts[r.status] += 1;
  return { rows: out, create: drafts.map((x) => x.d), update: [...updates].map(([id, patch]) => ({ id, patch })), counts };
}
