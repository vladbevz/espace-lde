import { differenceInCalendarDays, format, parseISO, subMonths } from "date-fns";
import { fr } from "date-fns/locale";
import { CATEGORY_LABELS, CATEGORY_ORDER, ZONE_LABELS } from "./data/seed-prestations";
import type { Client, Prestation, Visit } from "./types";

// Pure aggregations for /statistiques. Stage 2 can move them to SQL views.

export interface MonthPoint {
  month: string; // yyyy-MM
  label: string;
  ca: number;
  nouvelles: number;
  fideles: number;
}

/** Last `count` months (oldest first) with revenue and new vs returning clients. */
export function monthlyStats(visits: Visit[], today: string, count = 12): MonthPoint[] {
  const months: MonthPoint[] = [];
  for (let i = count - 1; i >= 0; i--) {
    const d = subMonths(parseISO(today), i);
    months.push({ month: format(d, "yyyy-MM"), label: format(d, "MMM yy", { locale: fr }), ca: 0, nouvelles: 0, fideles: 0 });
  }
  const byMonth = new Map(months.map((m) => [m.month, m]));

  const firstVisit = new Map<string, string>();
  for (const v of visits) {
    const f = firstVisit.get(v.clientId);
    if (!f || v.date < f) firstVisit.set(v.clientId, v.date);
  }

  const seen = new Map<string, Set<string>>(); // month → clients counted
  for (const v of visits) {
    if (v.date > today) continue;
    const m = byMonth.get(v.date.slice(0, 7));
    if (!m) continue;
    m.ca += v.price;
    const set = seen.get(m.month) ?? new Set<string>();
    if (!set.has(v.clientId)) {
      set.add(v.clientId);
      if (firstVisit.get(v.clientId)!.slice(0, 7) === m.month) m.nouvelles += 1;
      else m.fideles += 1;
    }
    seen.set(m.month, set);
  }
  return months;
}

export function visitsByCategory(visits: Visit[], prestations: Prestation[], sinceISO: string) {
  const byId = new Map(prestations.map((p) => [p.id, p]));
  const counts = new Map<string, number>();
  for (const v of visits) {
    if (v.date < sinceISO) continue;
    const p = byId.get(v.prestationId);
    if (p) counts.set(p.category, (counts.get(p.category) ?? 0) + 1);
  }
  return CATEGORY_ORDER.filter((c) => counts.has(c)).map((c) => ({ category: CATEGORY_LABELS[c], visites: counts.get(c)! }));
}

export function topPrestations(visits: Visit[], prestations: Prestation[], sinceISO: string, limit = 8) {
  const byId = new Map(prestations.map((p) => [p.id, p]));
  const agg = new Map<string, { name: string; count: number; ca: number }>();
  for (const v of visits) {
    if (v.date < sinceISO || v.type === "correction") continue;
    const p = byId.get(v.prestationId);
    if (!p) continue;
    const a = agg.get(p.id) ?? { name: p.name, count: 0, ca: 0 };
    a.count += 1;
    a.ca += v.price;
    agg.set(p.id, a);
  }
  return [...agg.values()].sort((a, b) => b.ca - a.ca || b.count - a.count).slice(0, limit);
}

/**
 * Share of permanent make-up zones (procedure + correction done > 13 months ago)
 * that came back for an entretien or a new session afterwards.
 */
export function returnRate(visits: Visit[], prestations: Prestation[], today: string) {
  const byId = new Map(prestations.map((p) => [p.id, p]));
  const pairs = new Map<string, Visit[]>();
  for (const v of visits) {
    const p = byId.get(v.prestationId);
    if (!p?.zone || p.renewalDelayDays == null || p.category === "soins") continue;
    const key = `${v.clientId}|${p.zone}`;
    pairs.set(key, [...(pairs.get(key) ?? []), v]);
  }

  let eligible = 0;
  let returned = 0;
  const byZone = new Map<string, { eligible: number; returned: number }>();
  for (const [key, vs] of pairs) {
    const sorted = [...vs].sort((a, b) => a.date.localeCompare(b.date));
    const firstCorrection = sorted.find((v) => v.type === "correction");
    if (!firstCorrection || differenceInCalendarDays(parseISO(today), parseISO(firstCorrection.date)) < 395) continue;
    const came = sorted.some((v) => v.date > firstCorrection.date && (v.type === "entretien" || v.type === "procedure"));
    const zone = key.split("|")[1];
    const z = byZone.get(zone) ?? { eligible: 0, returned: 0 };
    z.eligible += 1;
    eligible += 1;
    if (came) {
      z.returned += 1;
      returned += 1;
    }
    byZone.set(zone, z);
  }
  return {
    rate: eligible ? returned / eligible : 0,
    eligible,
    returned,
    zones: [...byZone.entries()].map(([zone, z]) => ({ zone: ZONE_LABELS[zone] ?? zone, rate: z.returned / z.eligible, ...z })),
  };
}

export function inactiveClients(clients: Client[], visits: Visit[], today: string, days = 365) {
  const last = new Map<string, Visit>();
  const totals = new Map<string, number>();
  for (const v of visits) {
    const l = last.get(v.clientId);
    if (!l || v.date > l.date) last.set(v.clientId, v);
    totals.set(v.clientId, (totals.get(v.clientId) ?? 0) + v.price);
  }
  return clients
    .filter((c) => !c.deletedAt)
    .map((c) => ({ client: c, lastVisit: last.get(c.id), total: totals.get(c.id) ?? 0 }))
    .filter(
      (x): x is typeof x & { lastVisit: Visit } =>
        !!x.lastVisit && differenceInCalendarDays(parseISO(today), parseISO(x.lastVisit.date)) > days,
    )
    .sort((a, b) => b.total - a.total);
}
