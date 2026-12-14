import { addDays, differenceInCalendarDays, format, getDaysInMonth, parseISO } from "date-fns";
import type {
  Client,
  CustomTemplate,
  EmailTemplate,
  Prestation,
  Reminder,
  ReminderBlock,
  ReminderType,
  StoredReminderStatus,
  Visit,
  VisitType,
} from "./types";

// Pure reminder engine. No I/O, no Date.now(): `today` is always injected so the
// same code can run in the UI, in tests and later in a Supabase cron job.

/** Extra days after the planned correction before we consider it missed (rule 2). */
export const CORRECTION_GRACE_DAYS = 21;

/**
 * After how many days past due a reminder is considered stale and no longer listed
 * (unless it was already handled). Renewals never go stale: a lapsed client gets the
 * renewal e-mail once (its id is anchored on the last visit, so it is never repeated).
 */
export const DEFAULT_STALE_DAYS: Record<ReminderType, number> = {
  merci_avis: 14,
  correction_manquee: 120,
  renouvellement: Number.POSITIVE_INFINITY,
  anniversaire: 7,
  personnalise: 7, // aftercare-type messages make no sense weeks late
};

/** Days before due date during which a manual-validation reminder becomes "à valider". */
export const VALIDATION_WINDOW_DAYS = 7;

const VISIT_TYPE_ORDER: Record<VisitType, number> = {
  consultation: 0,
  procedure: 1,
  correction: 2,
  entretien: 3,
  soin: 4,
};

export type ReminderTemplateConfig = Pick<EmailTemplate, "type" | "active" | "autoSend">;

export interface ComputeOptions {
  templates?: ReminderTemplateConfig[];
  stored?: Record<string, StoredReminderStatus>;
  customTemplates?: CustomTemplate[];
  staleDays?: Partial<Record<ReminderType, number>>;
}

export const toISODate = (d: Date): string => format(d, "yyyy-MM-dd");

const daysBetween = (fromISO: string, toISO: string) =>
  differenceInCalendarDays(parseISO(toISO), parseISO(fromISO));

const plusDays = (iso: string, days: number) => toISODate(addDays(parseISO(iso), days));

/** Key that ties procedure, correction and renewal together. Services without a zone are their own key. */
export function zoneKeyOf(prestation: Pick<Prestation, "id" | "zone">): string {
  return prestation.zone ?? `p:${prestation.id}`;
}

export function reminderBlock(client: Pick<Client, "email" | "marketingConsent">): ReminderBlock | null {
  if (!client.email) return "no_email";
  if (!client.marketingConsent) return "no_consent";
  return null;
}

export function sortVisitsChronologically<T extends Pick<Visit, "date" | "type">>(visits: T[]): T[] {
  return [...visits].sort(
    (a, b) => a.date.localeCompare(b.date) || VISIT_TYPE_ORDER[a.type] - VISIT_TYPE_ORDER[b.type],
  );
}

/** Next birthday occurrence, keeping one that is up to `graceDays` in the past. */
export function nextBirthday(birthDate: string, today: string, graceDays = 7): string {
  const birth = parseISO(birthDate);
  const t = parseISO(today);
  for (const year of [t.getFullYear() - 1, t.getFullYear(), t.getFullYear() + 1]) {
    const occurrence = birthdayIn(birth, year);
    if (differenceInCalendarDays(occurrence, t) >= -graceDays) return toISODate(occurrence);
  }
  return toISODate(birthdayIn(birth, t.getFullYear() + 1));
}

/** Birthday in a given year; 29 Feb falls back to 28 Feb on non-leap years. */
function birthdayIn(birth: Date, year: number): Date {
  const month = birth.getMonth();
  const day = Math.min(birth.getDate(), getDaysInMonth(new Date(year, month, 1)));
  return new Date(year, month, day);
}

/**
 * Computes every reminder that should exist today.
 *
 * Rules:
 * 1. merci_avis — the day after a `correction` visit.
 * 2. correction_manquee — a `procedure` that includes a correction is still the latest visit
 *    of its zone `correctionDelayDays + 21` days later.
 * 3. renouvellement — latest visit of a zone + `renewalDelayDays`.
 * 4. Any newer visit in the zone moves the anchor, so the old reminder disappears (ids are anchor-based).
 * 5. anniversaire — only with a birth date and marketing consent.
 * 6. No e-mail / no consent → `block` is set, the reminder cannot be sent.
 * 7. Manual statuses (`envoye`, `deja_reserve`, `contacte`, `ignore`) from `options.stored` are kept.
 * 8. personnalise — each active custom template, `delayDays` after every visit (not a consultation) of its
 *    service or zone, for visits dated on/after the day the template was created (old history never triggers it).
 */
export function computeReminders(
  clients: Client[],
  visits: Visit[],
  prestations: Prestation[],
  today: string,
  options: ComputeOptions = {},
): Reminder[] {
  const prestationById = new Map(prestations.map((p) => [p.id, p]));
  const templateByType = new Map((options.templates ?? []).map((t) => [t.type, t]));
  const isActive = (type: ReminderType) => templateByType.get(type)?.active ?? true;
  const stale = { ...DEFAULT_STALE_DAYS, ...options.staleDays };
  const stored = options.stored ?? {};
  const customTemplates = (options.customTemplates ?? []).filter((t) => t.active);

  const visitsByClient = new Map<string, Visit[]>();
  for (const v of visits) {
    const list = visitsByClient.get(v.clientId);
    if (list) list.push(v);
    else visitsByClient.set(v.clientId, [v]);
  }

  const out: Reminder[] = [];

  const push = (r: Omit<Reminder, "status">) => {
    const manual = stored[r.id];
    const overdueBy = daysBetween(r.dueDate, today);
    if (!manual && overdueBy > stale[r.type]) return;

    let status: Reminder["status"] = "prevu";
    if (manual) status = manual.status;
    else {
      const autoSend = templateByType.get(r.type)?.autoSend ?? true;
      if (!autoSend && daysBetween(today, r.dueDate) <= VALIDATION_WINDOW_DAYS) status = "a_valider";
    }
    out.push({ ...r, status });
  };

  for (const client of clients) {
    if (client.deletedAt) continue;
    const block = reminderBlock(client);
    const clientVisits = sortVisitsChronologically(visitsByClient.get(client.id) ?? []);

    // Rule 1 — thank-you + review request after each correction.
    if (isActive("merci_avis")) {
      for (const v of clientVisits) {
        if (v.type !== "correction") continue;
        push({
          id: `merci_avis:${v.id}`,
          clientId: client.id,
          visitId: v.id,
          type: "merci_avis",
          dueDate: plusDays(v.date, 1),
          zone: zoneOfVisit(v, prestationById),
          prestationId: v.prestationId,
          block,
        });
      }
    }

    // Rules 2–4 — work per zone on the latest visit only.
    const latestByZone = new Map<string, Visit>();
    for (const v of clientVisits) {
      const zone = zoneOfVisit(v, prestationById);
      if (zone) latestByZone.set(zone, v); // chronological order → last write wins
    }

    for (const [zone, last] of latestByZone) {
      const prestation = prestationById.get(last.prestationId);
      if (!prestation) continue;

      if (
        isActive("correction_manquee") &&
        last.type === "procedure" &&
        prestation.includesCorrection &&
        prestation.correctionDelayDays != null
      ) {
        push({
          id: `correction_manquee:${last.id}`,
          clientId: client.id,
          visitId: last.id,
          type: "correction_manquee",
          dueDate: plusDays(last.date, prestation.correctionDelayDays + CORRECTION_GRACE_DAYS),
          zone,
          prestationId: prestation.id,
          block,
        });
      }

      if (isActive("renouvellement") && prestation.renewalDelayDays != null) {
        push({
          id: `renouvellement:${last.id}`,
          clientId: client.id,
          visitId: last.id,
          type: "renouvellement",
          dueDate: plusDays(last.date, prestation.renewalDelayDays),
          zone,
          prestationId: prestation.id,
          block,
        });
      }
    }

    // Rule 8 — her own automatic e-mails.
    for (const t of customTemplates) {
      const from = t.createdAt.slice(0, 10);
      for (const v of clientVisits) {
        if (v.type === "consultation" || v.date < from || !matchesCustom(t, v, prestationById)) continue;
        push({
          id: `personnalise:${t.id}:${v.id}`,
          clientId: client.id,
          visitId: v.id,
          type: "personnalise",
          dueDate: plusDays(v.date, t.delayDays),
          zone: zoneOfVisit(v, prestationById),
          prestationId: v.prestationId,
          block,
          templateId: t.id,
          customName: t.name,
        });
      }
    }

    // Rule 5 — birthday, opt-in only.
    if (isActive("anniversaire") && client.birthDate && client.marketingConsent) {
      const due = nextBirthday(client.birthDate, today, stale.anniversaire);
      push({
        id: `anniversaire:${client.id}:${due.slice(0, 4)}`,
        clientId: client.id,
        visitId: null,
        type: "anniversaire",
        dueDate: due,
        zone: null,
        prestationId: null,
        block,
      });
    }
  }

  return out.sort((a, b) => a.dueDate.localeCompare(b.dueDate) || a.id.localeCompare(b.id));
}

export function matchesCustom(
  t: Pick<CustomTemplate, "zone" | "prestationId">,
  v: Pick<Visit, "prestationId">,
  prestationById: Map<string, Prestation>,
): boolean {
  if (t.prestationId) return v.prestationId === t.prestationId;
  return !!t.zone && prestationById.get(v.prestationId)?.zone === t.zone;
}

function zoneOfVisit(v: Visit, prestationById: Map<string, Prestation>): string | null {
  const p = prestationById.get(v.prestationId);
  return p ? zoneKeyOf(p) : null;
}

// ---------------------------------------------------------------------------
// Buckets used by the dashboard and the "Rappels" tabs

export type ReminderBucket = "en_retard" | "semaine" | "a_venir" | "traite";

export const isOpen = (r: Pick<Reminder, "status">) => r.status === "prevu" || r.status === "a_valider";

export function reminderBucket(r: Pick<Reminder, "status" | "dueDate">, today: string): ReminderBucket {
  if (!isOpen(r)) return "traite";
  const inDays = daysBetween(today, r.dueDate);
  if (inDays < 0) return "en_retard";
  if (inDays <= 7) return "semaine";
  return "a_venir";
}

/**
 * What the Rappels screen does with a reminder. E-mails leave automatically, so Anastasiia only acts on:
 * - `a_contacter`: due within a week but the client has no e-mail → call or text her yourself;
 * - `prochain`: e-mail that will leave on its own (she can still cancel it: "déjà réservé");
 * - `traite`: sent, cancelled or contacted.
 * Clients who refused messages (`no_consent`) and no-e-mail reminders further away return `null` (not shown).
 */
export type ReminderGroup = "a_contacter" | "prochain" | "traite";

export const CONTACT_WINDOW_DAYS = 7;

export function reminderGroup(r: Pick<Reminder, "status" | "dueDate" | "block">, today: string): ReminderGroup | null {
  if (!isOpen(r)) return "traite";
  if (!r.block) return "prochain";
  if (r.block === "no_email" && daysBetween(today, r.dueDate) <= CONTACT_WINDOW_DAYS) return "a_contacter";
  return null;
}

/** Reminders present in `after` but not in `before` (used for the toast after adding a visit). */
export function newReminders(before: Reminder[], after: Reminder[]): Reminder[] {
  const known = new Set(before.map((r) => r.id));
  return after.filter((r) => !known.has(r.id));
}

// ---------------------------------------------------------------------------
// Visit type suggestion for the "Nouvelle visite" form

/** How long after the procedure we still consider a same-zone visit to be its correction. */
export const CORRECTION_MATCH_EXTRA_DAYS = 120;

export interface VisitSuggestion {
  type: VisitType;
  price: number;
  prestationId: string;
  /** Set when the suggestion is a free correction of an earlier procedure. */
  correctionOf: Visit | null;
}

export function defaultPrice(p: Pick<Prestation, "priceMin">): number {
  return p.priceMin;
}

export function suggestVisit(
  clientId: string,
  prestation: Prestation,
  date: string,
  visits: Visit[],
  prestations: Prestation[],
): VisitSuggestion {
  const base: VisitSuggestion = {
    type: prestation.visitType,
    price: defaultPrice(prestation),
    prestationId: prestation.id,
    correctionOf: null,
  };
  if (prestation.visitType !== "procedure" || !prestation.includesCorrection) return base;

  const prestationById = new Map(prestations.map((p) => [p.id, p]));
  const zone = zoneKeyOf(prestation);
  const sameZone = sortVisitsChronologically(
    visits.filter((v) => v.clientId === clientId && v.date <= date && zoneOfVisit(v, prestationById) === zone),
  );
  const last = sameZone.at(-1);
  if (!last || last.type !== "procedure") return base;

  const lastPrestation = prestationById.get(last.prestationId);
  if (!lastPrestation?.includesCorrection) return base;

  const window = (lastPrestation.correctionDelayDays ?? 42) + CORRECTION_MATCH_EXTRA_DAYS;
  if (daysBetween(last.date, date) > window) return base;

  return { type: "correction", price: 0, prestationId: last.prestationId, correctionOf: last };
}
