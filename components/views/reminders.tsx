"use client";

import * as React from "react";
import { Button } from "@/components/ui/button";
import { Loading, PageHeader, SectionTitle } from "@/components/common";
import { ReminderList, useReminderLookups } from "@/components/reminders/reminder-list";
import { useRepoQuery, useToday } from "@/hooks/use-repository";
import { reminderGroup } from "@/lib/reminders";
import type { Reminder } from "@/lib/types";

const SOON_DAYS = 30;
const HISTORY_PAGE = 20;

const plusDays = (iso: string, days: number) => {
  const d = new Date(`${iso}T12:00:00Z`);
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
};

export function Reminders() {
  const today = useToday();
  const lookups = useReminderLookups();
  const reminders = useRepoQuery((r) => r.listReminders());
  const [showLater, setShowLater] = React.useState(false);
  const [historyLimit, setHistoryLimit] = React.useState(HISTORY_PAGE);

  if (!lookups || !reminders || !today) return <Loading />;

  const by = (g: ReturnType<typeof reminderGroup>) => reminders.filter((r) => reminderGroup(r, today) === g);
  const asc = (a: Reminder, b: Reminder) => a.dueDate.localeCompare(b.dueDate);
  const toContact = by("a_contacter").sort(asc);
  const next = by("prochain").sort(asc);
  const horizon = plusDays(today, SOON_DAYS);
  const soon = next.filter((r) => r.dueDate <= horizon);
  const later = next.filter((r) => r.dueDate > horizon);
  const done = by("traite").sort((a, b) => b.dueDate.localeCompare(a.dueDate));

  return (
    <>
      <PageHeader
        eyebrow="Relances clientes"
        title="Rappels"
        description="Les e-mails partent tout seuls à la date prévue. Vous n'avez rien à faire, sauf appeler les clientes sans e-mail. (Version de test : aucun e-mail réel n'est envoyé.)"
      />

      <div className="grid grid-cols-[minmax(0,1fr)] gap-10">
        {toContact.length > 0 && (
          <section>
            <SectionTitle>À contacter vous-même ({toContact.length})</SectionTitle>
            <p className="-mt-2 mb-3 text-xs text-zinc-500">Pas d&apos;adresse e-mail : appelez ou écrivez-leur, puis appuyez sur « Fait ».</p>
            <ReminderList reminders={toContact} lookups={lookups} />
          </section>
        )}

        <section>
          <SectionTitle>Prochains e-mails ({next.length})</SectionTitle>
          <p className="-mt-2 mb-3 text-xs text-zinc-500">
            Ils partiront automatiquement. Si la cliente a déjà pris rendez-vous, appuyez sur « Déjà réservé ».
          </p>
          <ReminderList reminders={showLater ? next : soon} lookups={lookups} empty="Aucun e-mail prévu dans les 30 prochains jours." />
          {!showLater && later.length > 0 && (
            <div className="mt-3 text-center">
              <Button variant="secondary" size="sm" onClick={() => setShowLater(true)}>
                Voir les suivants ({later.length})
              </Button>
            </div>
          )}
        </section>

        <section>
          <SectionTitle>Déjà envoyés ({done.length})</SectionTitle>
          <ReminderList reminders={done.slice(0, historyLimit)} lookups={lookups} empty="Rien pour l'instant." />
          {done.length > historyLimit && (
            <div className="mt-3 text-center">
              <Button variant="secondary" size="sm" onClick={() => setHistoryLimit((n) => n + HISTORY_PAGE * 2)}>
                Afficher plus
              </Button>
            </div>
          )}
        </section>
      </div>
    </>
  );
}
