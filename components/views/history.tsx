"use client";

import * as React from "react";
import Link from "next/link";
import { Search } from "lucide-react";
import { Input } from "@/components/ui/input";
import { EmptyState, Loading, NativeSelect, PageHeader, Tag } from "@/components/common";
import { subDays, parseISO } from "date-fns";
import { SettingsTabs } from "@/components/layout/settings-tabs";
import { useRepoQuery, useToday } from "@/hooks/use-repository";
import { toISODate } from "@/lib/reminders";
import { clientMatches } from "@/lib/search";
import { REMINDER_TYPE_LABELS } from "@/lib/data/seed-templates";
import { formatDateTime, fullName } from "@/lib/format";
import type { ReminderType } from "@/lib/types";

export function History() {
  const today = useToday();
  const logs = useRepoQuery((r) => r.listEmailLogs());
  const clients = useRepoQuery((r) => r.listClients());
  const [query, setQuery] = React.useState("");
  const [type, setType] = React.useState<ReminderType | "">("");
  const [status, setStatus] = React.useState<"" | "envoye" | "erreur">("");
  const [period, setPeriod] = React.useState("60");

  const clientById = React.useMemo(() => new Map((clients ?? []).map((c) => [c.id, c])), [clients]);
  if (!logs || !clients) return <Loading />;

  const since = period ? toISODate(subDays(parseISO(today), Number(period))) : "";
  const filtered = logs.filter((l) => {
    const c = clientById.get(l.clientId);
    if (query && (!c || !clientMatches(c, query))) return false;
    if (type && l.reminderType !== type) return false;
    if (status && l.status !== status) return false;
    return l.sentAt.slice(0, 10) >= since;
  });
  const errors = filtered.filter((l) => l.status === "erreur").length;

  return (
    <>
      <PageHeader
        eyebrow="Paramètres"
        title="Historique des envois"
        description={`${filtered.length} e-mail${filtered.length > 1 ? "s" : ""}${errors ? ` · ${errors} en erreur` : ""}`}
      />
      <SettingsTabs current="/historique" />
      <div className="mb-5 grid gap-2 sm:grid-cols-2 lg:grid-cols-[1fr_200px_160px_160px]">
        <div className="relative">
          <Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-zinc-400" />
          <Input className="pl-9" placeholder="Cliente" value={query} onChange={(e) => setQuery(e.target.value)} />
        </div>
        <NativeSelect value={type} onChange={(e) => setType(e.target.value as ReminderType | "")} aria-label="Type">
          <option value="">Tous les types</option>
          {(Object.keys(REMINDER_TYPE_LABELS) as ReminderType[]).map((t) => (
            <option key={t} value={t}>
              {REMINDER_TYPE_LABELS[t]}
            </option>
          ))}
        </NativeSelect>
        <NativeSelect value={status} onChange={(e) => setStatus(e.target.value as typeof status)} aria-label="Statut">
          <option value="">Tous statuts</option>
          <option value="envoye">Envoyés</option>
          <option value="erreur">En erreur</option>
        </NativeSelect>
        <NativeSelect value={period} onChange={(e) => setPeriod(e.target.value)} aria-label="Période">
          <option value="7">7 derniers jours</option>
          <option value="30">30 derniers jours</option>
          <option value="60">60 derniers jours</option>
          <option value="">Tout</option>
        </NativeSelect>
      </div>

      {filtered.length === 0 ? (
        <EmptyState title="Aucun envoi" />
      ) : (
        <ul className="divide-y divide-zinc-100 border-y border-zinc-100">
          {filtered.map((l) => {
            const c = clientById.get(l.clientId);
            return (
              <li key={l.id} className="grid gap-1 py-3 md:grid-cols-[150px_200px_1fr_90px] md:items-center md:gap-4">
                <span className="text-xs text-zinc-500 tabular-nums">{formatDateTime(l.sentAt)}</span>
                {c ? (
                  <Link href={`/clients/${c.id}`} className="truncate text-sm font-medium text-black hover:underline">
                    {fullName(c)}
                  </Link>
                ) : (
                  <span className="text-sm text-zinc-400">Cliente supprimée</span>
                )}
                <div className="min-w-0">
                  <p className="truncate text-sm text-zinc-800">{l.subject}</p>
                  <p className="text-[11px] uppercase tracking-wider text-zinc-500">{REMINDER_TYPE_LABELS[l.reminderType]}</p>
                </div>
                <div className="md:text-right">
                  <Tag tone={l.status === "envoye" ? "green" : "red"}>{l.status === "envoye" ? "Envoyé" : "Erreur"}</Tag>
                </div>
              </li>
            );
          })}
        </ul>
      )}
    </>
  );
}
