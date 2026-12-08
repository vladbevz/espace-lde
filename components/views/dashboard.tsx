"use client";

import Link from "next/link";
import { ArrowRight, FileUp, Mail, Plus } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Loading, PageHeader, Section, SectionTitle } from "@/components/common";
import { ReminderList, useReminderLookups } from "@/components/reminders/reminder-list";
import { useNewVisit } from "@/components/visits/new-visit-dialog";
import { useRepoQuery, useToday } from "@/hooks/use-repository";
import { reminderGroup } from "@/lib/reminders";
import { formatDate, formatDateLong, formatEuro, fullName } from "@/lib/format";
import { cn } from "@/lib/utils";

export function Kpi({ label, value, hint, href, alert }: { label: string; value: string | number; hint?: string; href?: string; alert?: boolean }) {
  const body = (
    <div className={cn("flex h-full flex-col justify-between gap-3 bg-warm p-4 md:p-5", href && "transition-colors hover:bg-[#ebe0c6]")}>
      <p className="label-caps text-[10px] text-zinc-600">{label}</p>
      <div>
        <p className={cn("font-heading text-3xl leading-none md:text-4xl", alert ? "text-red-700" : "text-black")}>{value}</p>
        {hint && <p className="mt-1.5 text-xs text-zinc-600">{hint}</p>}
      </div>
    </div>
  );
  return href ? <Link href={href}>{body}</Link> : body;
}

export function Dashboard() {
  const today = useToday();
  const { openNewVisit } = useNewVisit();
  const lookups = useReminderLookups();
  const reminders = useRepoQuery((r) => r.listReminders());
  const visits = useRepoQuery((r) => r.listVisits());

  if (!lookups || !reminders || !visits || !today) return <Loading />;

  const toContact = reminders.filter((r) => reminderGroup(r, today) === "a_contacter").sort((a, b) => a.dueDate.localeCompare(b.dueDate));
  const weekEnd = new Date(`${today}T12:00:00Z`);
  weekEnd.setUTCDate(weekEnd.getUTCDate() + 7);
  const weekEndISO = weekEnd.toISOString().slice(0, 10);
  const emailsThisWeek = reminders.filter((r) => reminderGroup(r, today) === "prochain" && r.dueDate <= weekEndISO).length;
  const recent = [...visits]
    .filter((v) => v.date <= today)
    .sort((a, b) => b.date.localeCompare(a.date) || b.id.localeCompare(a.id))
    .slice(0, 5);

  return (
    <>
      <PageHeader eyebrow={formatDateLong(today)} title="Bonjour Anastasiia" />

      <Button size="lg" className="mb-6 h-14 w-full text-sm md:max-w-sm" onClick={() => openNewVisit()}>
        <Plus />
        Nouvelle visite
      </Button>

      {lookups.clients.size === 0 && (
        <div className="mb-6 flex flex-col gap-4 bg-warm p-5 sm:flex-row sm:items-center sm:justify-between md:p-6">
          <div>
            <p className="font-heading text-2xl text-black">Commencez par vos clientes</p>
            <p className="mt-1 max-w-xl text-sm text-zinc-700">
              Importez le fichier clients exporté depuis Planity, puis enregistrez chaque visite avec « + Visite » :
              les rappels se calculent tout seuls.
            </p>
          </div>
          <Button render={<Link href="/import" />} nativeButton={false} className="shrink-0">
            <FileUp />
            Importer depuis Planity
          </Button>
        </div>
      )}

      <div className="grid grid-cols-[minmax(0,1fr)] gap-8 lg:grid-cols-[minmax(0,1fr)_340px] lg:gap-6">
        <div className="grid h-fit grid-cols-[minmax(0,1fr)] gap-8 lg:gap-6">
          {toContact.length > 0 && (
            <Section className="border-0 p-0 md:border md:p-6">
              <SectionTitle>À contacter ({toContact.length})</SectionTitle>
              <p className="-mt-2 mb-3 text-xs text-zinc-500">Clientes sans e-mail : appelez-les, puis appuyez sur « Fait ».</p>
              <ReminderList reminders={toContact} lookups={lookups} />
            </Section>
          )}

          <Link href="/rappels" className="flex items-center gap-3 border border-zinc-200 p-4 transition-colors hover:border-black md:p-5">
            <Mail className="size-5 shrink-0 text-zinc-500" strokeWidth={1.5} />
            <span className="flex-1 text-sm text-black">
              {emailsThisWeek === 0
                ? "Aucun e-mail prévu cette semaine"
                : `${emailsThisWeek} e-mail${emailsThisWeek > 1 ? "s partent" : " part"} automatiquement cette semaine`}
            </span>
            <ArrowRight className="size-4 shrink-0 text-zinc-500" />
          </Link>
        </div>

        <Section className="h-fit border-0 p-0 md:border md:p-6">
          <SectionTitle>Dernières visites</SectionTitle>
          {recent.length === 0 ? (
            <p className="text-sm text-zinc-500">Aucune visite enregistrée.</p>
          ) : (
            <ul className="divide-y divide-zinc-100 border-y border-zinc-100">
              {recent.map((v) => {
                const c = lookups.clients.get(v.clientId);
                const p = lookups.prestations.get(v.prestationId);
                return (
                  <li key={v.id} className="py-3">
                    <div className="flex items-baseline justify-between gap-2">
                      {c ? (
                        <Link href={`/clients/${c.id}`} className="min-w-0 truncate text-sm font-medium text-black hover:underline">
                          {fullName(c)}
                        </Link>
                      ) : (
                        <span className="text-sm text-zinc-400">Cliente supprimée</span>
                      )}
                      <span className="shrink-0 text-xs text-zinc-500 tabular-nums">{formatDate(v.date)}</span>
                    </div>
                    <div className="mt-1 flex items-baseline justify-between gap-2">
                      <span className="min-w-0 truncate text-xs text-zinc-500">{p?.name}</span>
                      <span className="shrink-0 text-xs text-black tabular-nums">{v.price ? formatEuro(v.price) : "offerte"}</span>
                    </div>
                  </li>
                );
              })}
            </ul>
          )}
        </Section>
      </div>
    </>
  );
}
