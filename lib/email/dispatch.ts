import { composeEmail, reminderVars, templateFor } from "../emails";
import { computeReminders } from "../reminders";
import type { AppData } from "../data/initial-data";
import type { Reminder } from "../types";

// Decides which reminder e-mails leave today. Pure (today injected) so it is tested like the reminder rules.

/** off: nothing is sent. test: everything goes to EMAIL_TEST_TO. live: real clients. */
export type EmailMode = "off" | "test" | "live";

export function emailMode(value: string | undefined): EmailMode {
  return value === "live" || value === "test" ? value : "off";
}

export interface PlannedEmail {
  reminder: Reminder;
  to: string;
  subject: string;
  body: string;
}

export interface DispatchPlan {
  send: PlannedEmail[];
  /** Due today but left for tomorrow because of the daily cap. */
  deferred: number;
}

/** Resend's free plan allows 100 e-mails a day; keep a margin for the contact form and tests. */
export const DAILY_LIMIT = 80;

/**
 * Due, open, e-mailable reminders whose template sends automatically.
 * `onlyIds` restricts the plan (manual "send now"); otherwise every due reminder is considered.
 */
export function planDispatch(data: AppData, today: string, opts: { onlyIds?: string[]; limit?: number } = {}): DispatchPlan {
  const reminders = computeReminders(data.clients, data.visits, data.prestations, today, {
    templates: data.templates,
    stored: data.reminderStatuses,
    customTemplates: data.customTemplates,
  });
  const clients = new Map(data.clients.map((c) => [c.id, c]));
  const visits = new Map(data.visits.map((v) => [v.id, v]));
  const prestations = new Map(data.prestations.map((p) => [p.id, p]));
  const template = (r: Reminder) => templateFor(r, data.templates, data.customTemplates, data.templateVariants);
  const only = opts.onlyIds ? new Set(opts.onlyIds) : null;
  const limit = opts.limit ?? DAILY_LIMIT;

  const due = reminders
    .filter((r) => (only ? only.has(r.id) : r.dueDate <= today))
    .filter((r) => r.status === "prevu" && !r.block)
    .filter((r) => {
      const t = template(r);
      return t && t.active && (only || t.autoSend);
    })
    // Oldest first, so a backlog drains in order
    .sort((a, b) => a.dueDate.localeCompare(b.dueDate) || a.id.localeCompare(b.id));

  const send: PlannedEmail[] = [];
  for (const r of due.slice(0, limit)) {
    const client = clients.get(r.clientId);
    const tpl = template(r);
    if (!client?.email || !tpl) continue;
    const visit = r.visitId ? (visits.get(r.visitId) ?? null) : null;
    const prestation = r.prestationId ? (prestations.get(r.prestationId) ?? null) : null;
    const { subject, body } = composeEmail(tpl, reminderVars(r, client, visit, prestation, data.settings));
    send.push({ reminder: r, to: client.email, subject, body });
  }
  return { send, deferred: Math.max(0, due.length - limit) };
}

const escapeHtml = (s: string) =>
  s.replaceAll("&", "&amp;").replaceAll("<", "&lt;").replaceAll(">", "&gt;").replaceAll('"', "&quot;");

/**
 * Plain-text template → simple, brand-styled HTML (links clickable, line breaks kept).
 * `unsubscribeUrl` null = service e-mail (password reset) without the unsubscribe line.
 */
export function toHtml(body: string, unsubscribeUrl: string | null): string {
  const text = escapeHtml(body)
    .replace(/https?:\/\/[^\s<]+/g, (url) => `<a href="${url}" style="color:#000">${url}</a>`)
    .replace(/\n/g, "<br>");
  return `<!doctype html><html lang="fr"><body style="margin:0;background:#fff">
<div style="max-width:560px;margin:0 auto;padding:32px 24px;font-family:Georgia,'Times New Roman',serif;color:#111;font-size:16px;line-height:1.6">
<p style="text-align:center;letter-spacing:6px;font-size:20px;margin:0 0 4px">LYMAR</p>
<p style="text-align:center;letter-spacing:3px;font-size:10px;color:#71717a;margin:0 0 32px;font-family:Arial,sans-serif">DERMO ESTHETIC</p>
<div>${text}</div>
<p style="margin-top:40px;font-size:12px;color:#71717a;font-family:Arial,sans-serif">Lymar Dermo Esthetic · Saint-Georges-de-Didonne${
    unsubscribeUrl ? `<br>
Vous ne souhaitez plus recevoir ces e-mails ? <a href="${unsubscribeUrl}" style="color:#71717a">Se désinscrire</a>` : ""
  }</p>
</div></body></html>`;
}

export function toText(body: string, unsubscribeUrl: string): string {
  return `${body}\n\n—\nLymar Dermo Esthetic · Saint-Georges-de-Didonne\nSe désinscrire : ${unsubscribeUrl}`;
}
