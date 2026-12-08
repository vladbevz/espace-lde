import type { Prestation } from "../types";

// CSV parser for Planity appointment exports (one row per visit). Headers are matched loosely.
// The client-file export (one row per client, no visits) is handled in ./planity-clients.ts.

export interface PlanityRow {
  firstName: string;
  lastName: string;
  email: string | null;
  phone: string | null;
  date: string; // ISO yyyy-MM-dd
  prestation: string;
  price: number | null;
}

const HEADER_ALIASES: Record<keyof PlanityRow, string[]> = {
  firstName: ["prenom", "firstname", "first name"],
  lastName: ["nom", "lastname", "last name", "nom de famille"],
  email: ["email", "e-mail", "mail", "adresse email"],
  phone: ["telephone", "tel", "phone", "mobile", "portable"],
  date: ["date", "date du rendez-vous", "date rdv", "rendez-vous"],
  prestation: ["prestation", "service", "soin", "prestations"],
  price: ["prix", "montant", "tarif", "price"],
};

export const normalize = (s: string) =>
  s
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, " ")
    .trim();

/** Parses CSV text (";" or "," separated, quoted cells may contain separators and line breaks). */
export function splitCsv(text: string): string[][] {
  const src = text.replace(/^\uFEFF/, "");
  const firstLine = src.slice(0, src.search(/\r?\n|$/));
  const sep = (firstLine.match(/;/g)?.length ?? 0) >= (firstLine.match(/,/g)?.length ?? 0) ? ";" : ",";
  const rows: string[][] = [];
  let row: string[] = [];
  let cur = "";
  let quoted = false;
  for (let i = 0; i < src.length; i++) {
    const ch = src[i];
    if (quoted) {
      if (ch === '"' && src[i + 1] === '"') {
        cur += '"';
        i++;
      } else if (ch === '"') quoted = false;
      else cur += ch;
    } else if (ch === '"') quoted = true;
    else if (ch === sep) {
      row.push(cur.trim());
      cur = "";
    } else if (ch === "\n" || ch === "\r") {
      if (ch === "\r" && src[i + 1] === "\n") i++;
      row.push(cur.trim());
      if (row.some((c) => c !== "")) rows.push(row);
      row = [];
      cur = "";
    } else cur += ch;
  }
  row.push(cur.trim());
  if (row.some((c) => c !== "")) rows.push(row);
  return rows;
}

/** "07/12/2026", "7.12.2026", "2026-12-07…" → "2026-12-07"; anything else → null. */
export function toISO(raw: string): string | null {
  const fr = raw.trim().match(/^(\d{1,2})[/.-](\d{1,2})[/.-](\d{4})/);
  if (fr) return `${fr[3]}-${fr[2].padStart(2, "0")}-${fr[1].padStart(2, "0")}`;
  const iso = raw.trim().match(/^(\d{4})-(\d{2})-(\d{2})/);
  return iso ? iso[0] : null;
}

export interface ParseResult {
  rows: PlanityRow[];
  errors: string[];
}

export function parsePlanityCsv(text: string): ParseResult {
  const table = splitCsv(text);
  if (table.length === 0) return { rows: [], errors: ["Fichier vide."] };

  const header = table[0].map(normalize);
  const col = {} as Record<keyof PlanityRow, number>;
  for (const key of Object.keys(HEADER_ALIASES) as (keyof PlanityRow)[]) {
    col[key] = header.findIndex((h) => HEADER_ALIASES[key].map(normalize).includes(h));
  }

  const missing = (["firstName", "lastName", "date", "prestation"] as const).filter((k) => col[k] < 0);
  if (missing.length) {
    return { rows: [], errors: [`Colonnes introuvables : ${missing.join(", ")}.`] };
  }

  const rows: PlanityRow[] = [];
  const errors: string[] = [];
  table.slice(1).forEach((cells, i) => {
    const get = (k: keyof PlanityRow) => (col[k] >= 0 ? (cells[col[k]] ?? "") : "");
    const date = toISO(get("date"));
    if (!date) {
      errors.push(`Ligne ${i + 2} : date invalide « ${get("date")} ».`);
      return;
    }
    const priceRaw = get("price").replace(/[^\d,.]/g, "").replace(",", ".");
    rows.push({
      firstName: get("firstName"),
      lastName: get("lastName"),
      email: get("email") || null,
      phone: get("phone") || null,
      date,
      prestation: get("prestation"),
      price: priceRaw ? Math.round(Number(priceRaw)) : null,
    });
  });
  return { rows, errors };
}

export function matchPrestation(label: string, prestations: Prestation[]): Prestation | null {
  const n = normalize(label);
  if (!n) return null;
  return (
    prestations.find((p) => normalize(p.name) === n) ??
    prestations.find((p) => normalize(p.name).includes(n) || n.includes(normalize(p.name))) ??
    null
  );
}
