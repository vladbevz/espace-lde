"use client";

import * as React from "react";
import Link from "next/link";
import { CalendarCheck, Check, Phone, RotateCcw } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog";
import { EmailFrame } from "@/components/emails/email-frame";
import { EmptyState, Tag } from "@/components/common";
import { repository, type EmailPreview, type ManualReminderStatus } from "@/lib/data";
import { useRepoQuery, useToday } from "@/hooks/use-repository";
import { reminderGroup } from "@/lib/reminders";
import { ZONE_LABELS } from "@/lib/data/seed-prestations";
import { REMINDER_TYPE_LABELS } from "@/lib/data/seed-templates";
import { formatDate, fullName, relativeDays, REMINDER_STATUS_LABELS } from "@/lib/format";
import type { Client, Prestation, Reminder } from "@/lib/types";
import { cn } from "@/lib/utils";

// E-mails leave automatically: a reminder row only shows what will happen and offers at most
// one action ("déjà réservé" to cancel an e-mail, "fait" after calling a client without e-mail).
// Tapping a row opens the e-mail preview.

export interface ReminderLookups {
  clients: Map<string, Client>;
  prestations: Map<string, Prestation>;
}

/** Loads the lookups a reminder list needs. */
export function useReminderLookups(): ReminderLookups | undefined {
  const clients = useRepoQuery((r) => r.listClients());
  const prestations = useRepoQuery((r) => r.listPrestations());
  return React.useMemo(
    () =>
      clients && prestations
        ? { clients: new Map(clients.map((c) => [c.id, c])), prestations: new Map(prestations.map((p) => [p.id, p])) }
        : undefined,
    [clients, prestations],
  );
}

export function reminderSubject(r: Reminder, lookups: ReminderLookups) {
  const p = r.prestationId ? lookups.prestations.get(r.prestationId) : undefined;
  if (r.type === "anniversaire") return "";
  if (r.zone && ZONE_LABELS[r.zone]) return `${ZONE_LABELS[r.zone]} · ${p?.name ?? ""}`;
  return p?.name ?? "";
}

/** "Part aujourd'hui", "Part le 11/12/2026 · dans 3 j", "À appeler · prévu le …" */
export function reminderWhen(r: Reminder, today: string): string {
  const group = reminderGroup(r, today);
  if (group === "prochain") return r.dueDate <= today ? "Part aujourd'hui" : `Part le ${formatDate(r.dueDate)} · ${relativeDays(r.dueDate, today)}`;
  if (group === "a_contacter") return r.dueDate <= today ? `À appeler · prévu le ${formatDate(r.dueDate)}` : `À appeler ${relativeDays(r.dueDate, today)}`;
  return formatDate(r.dueDate);
}

const STATUS_TOAST: Record<ManualReminderStatus, string> = {
  deja_reserve: "E-mail annulé : déjà réservé",
  contacte: "Noté comme contactée",
  ignore: "Rappel ignoré",
  prevu: "Rappel rétabli",
};

export async function setStatusWithToast(ids: string[], status: ManualReminderStatus) {
  await repository.updateReminderStatus(ids, status);
  toast(STATUS_TOAST[status], {
    action: status !== "prevu" ? { label: "Annuler", onClick: () => repository.updateReminderStatus(ids, "prevu") } : undefined,
  });
}

export function ReminderList({
  reminders,
  lookups,
  showClient = true,
  actions = true,
  empty = "Aucun rappel.",
}: {
  reminders: Reminder[];
  lookups: ReminderLookups;
  showClient?: boolean;
  /** false: rows only open the preview (client card). */
  actions?: boolean;
  empty?: string;
}) {
  const today = useToday();
  const [preview, setPreview] = React.useState<Reminder | null>(null);

  if (reminders.length === 0) return <EmptyState title={empty} />;

  return (
    <>
      <ul className="divide-y divide-zinc-100 border-y border-zinc-100">
        {reminders.map((r) => {
          const client = lookups.clients.get(r.clientId);
          const subject = reminderSubject(r, lookups);
          return (
            <li key={r.id} className="flex items-center gap-3 py-3">
              <button type="button" onClick={() => setPreview(r)} className="min-w-0 flex-1 text-left">
                {showClient && client && <p className="truncate text-sm font-medium text-black">{fullName(client)}</p>}
                <p className={cn("truncate text-xs text-zinc-500", !showClient && "text-sm text-black")}>
                  {REMINDER_TYPE_LABELS[r.type]}
                  {subject && <span className="text-zinc-500"> · {subject}</span>}
                </p>
                <p className="mt-0.5 text-xs text-zinc-600 tabular-nums">{reminderWhen(r, today)}</p>
              </button>
              {actions && <ReminderAction reminder={r} client={client} />}
            </li>
          );
        })}
      </ul>
      <ReminderPreviewDialog reminder={preview} onClose={() => setPreview(null)} />
    </>
  );
}

const telHref = (phone: string) => `tel:${phone.replace(/\s/g, "")}`;

function ReminderAction({ reminder: r, client }: { reminder: Reminder; client?: Client }) {
  const today = useToday();
  const group = reminderGroup(r, today);
  if (group === "prochain") {
    return (
      <Button size="sm" variant="secondary" className="shrink-0" onClick={() => setStatusWithToast([r.id], "deja_reserve")}>
        <CalendarCheck />
        Déjà réservé
      </Button>
    );
  }
  if (group === "a_contacter") {
    return (
      <div className="flex shrink-0 gap-1.5">
        {client?.phone && (
          <Button size="sm" variant="outline" render={<a href={telHref(client.phone)} />} nativeButton={false} aria-label="Appeler">
            <Phone />
          </Button>
        )}
        <Button size="sm" onClick={() => setStatusWithToast([r.id], "contacte")}>
          <Check />
          Fait
        </Button>
      </div>
    );
  }
  if (group === "traite") {
    return (
      <div className="flex shrink-0 flex-col items-end gap-1">
        <Tag tone={r.status === "envoye" ? "green" : "grey"}>{REMINDER_STATUS_LABELS[r.status]}</Tag>
        {r.status !== "envoye" && (
          <button type="button" className="text-[11px] text-zinc-500 underline hover:text-black" onClick={() => setStatusWithToast([r.id], "prevu")}>
            Annuler
          </button>
        )}
      </div>
    );
  }
  return null;
}

export function ReminderPreviewDialog({ reminder, onClose }: { reminder: Reminder | null; onClose: () => void }) {
  const today = useToday();
  const [email, setEmail] = React.useState<EmailPreview | null>(null);
  const settings = useRepoQuery((r) => r.getSettings());
  const clients = useRepoQuery((r) => r.listClients());
  const client = reminder ? clients?.find((c) => c.id === reminder.clientId) : undefined;
  const group = reminder ? reminderGroup(reminder, today) : null;

  React.useEffect(() => {
    let alive = true;
    if (reminder) repository.previewReminder(reminder.id).then((e) => alive && setEmail(e));
    return () => {
      alive = false;
    };
  }, [reminder]);

  const act = async (status: ManualReminderStatus) => {
    if (!reminder) return;
    await setStatusWithToast([reminder.id], status);
    onClose();
  };

  return (
    <Dialog open={!!reminder} onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="max-h-[92dvh] gap-0 overflow-y-auto p-0 sm:max-w-2xl">
        <div className="border-b border-zinc-100 px-5 py-4 pr-12">
          <DialogTitle className="font-heading text-2xl font-normal">{reminder ? REMINDER_TYPE_LABELS[reminder.type] : ""}</DialogTitle>
          <DialogDescription>
            {client ? fullName(client) : ""}
            {reminder && today ? ` · ${reminderWhen(reminder, today)}` : ""}
          </DialogDescription>
          {group === "a_contacter" && (
            <p className="mt-3 border border-amber-300 bg-amber-50/40 px-3 py-2 text-xs text-amber-900">
              Pas d&apos;adresse e-mail : ce message ne peut pas partir. Appelez ou écrivez-lui, puis appuyez sur « Fait ».
            </p>
          )}
        </div>
        {email && <EmailFrame {...email} senderName={settings?.senderName} className="border-0" />}
        <div className="flex flex-col-reverse gap-2 border-t border-zinc-100 p-4 sm:flex-row sm:justify-end">
          {client && (
            <Button variant="secondary" render={<Link href={`/clients/${client.id}`} onClick={onClose} />} nativeButton={false}>
              Voir la fiche
            </Button>
          )}
          {group === "prochain" && (
            <Button variant="outline" onClick={() => act("deja_reserve")}>
              <CalendarCheck />
              Déjà réservé, ne pas envoyer
            </Button>
          )}
          {group === "a_contacter" && (
            <>
              {client?.phone && (
                <Button variant="outline" render={<a href={telHref(client.phone)} />} nativeButton={false}>
                  <Phone />
                  {client.phone}
                </Button>
              )}
              <Button onClick={() => act("contacte")}>
                <Check />
                Fait
              </Button>
            </>
          )}
          {group === "traite" && reminder?.status !== "envoye" && (
            <Button variant="outline" onClick={() => act("prevu")}>
              <RotateCcw />
              Rétablir
            </Button>
          )}
        </div>
      </DialogContent>
    </Dialog>
  );
}
