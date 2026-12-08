"use client";

import * as React from "react";
import Link from "next/link";
import { subMonths, parseISO } from "date-fns";
import { Bar, BarChart, CartesianGrid, XAxis, YAxis } from "recharts";
import { ChartContainer, ChartTooltip, ChartTooltipContent, type ChartConfig } from "@/components/ui/chart";
import { Loading, PageHeader, Section, SectionTitle } from "@/components/common";
import { Kpi } from "@/components/views/dashboard";
import { useRepoQuery, useToday } from "@/hooks/use-repository";
import { toISODate } from "@/lib/reminders";
import { inactiveClients, monthlyStats, topPrestations } from "@/lib/stats";
import { formatDate, formatEuro, fullName } from "@/lib/format";

// Brand palette: black bars, warm beige hover.
const INK = "#0A0A0A";

const caConfig = { ca: { label: "CA", color: INK } } satisfies ChartConfig;

const euroTick = (v: number) => (v >= 1000 ? `${String(Math.round(v / 100) / 10).replace(".", ",")} k€` : `${v} €`);

export function Statistics() {
  const today = useToday();
  const visits = useRepoQuery((r) => r.listVisits());
  const prestations = useRepoQuery((r) => r.listPrestations());
  const clients = useRepoQuery((r) => r.listClients());

  const stats = React.useMemo(() => {
    if (!visits || !prestations || !clients) return null;
    const since = toISODate(subMonths(parseISO(today), 12));
    const months = monthlyStats(visits, today);
    const ca12 = months.reduce((s, m) => s + m.ca, 0);
    const paid = visits.filter((v) => v.date >= since && v.date <= today && v.price > 0);
    return {
      months,
      ca12,
      basket: paid.length ? Math.round(ca12 / paid.length) : 0,
      visits12: visits.filter((v) => v.date >= since && v.date <= today).length,
      top: topPrestations(visits, prestations, since),
      inactives: inactiveClients(clients, visits, today),
    };
  }, [visits, prestations, clients, today]);

  if (!stats) return <Loading />;
  const topMax = Math.max(1, ...stats.top.map((t) => t.ca));

  return (
    <>
      <PageHeader eyebrow="12 derniers mois" title="Statistiques" />

      <div className="grid grid-cols-2 gap-2 md:grid-cols-4 md:gap-3">
        <Kpi label="CA 12 mois" value={formatEuro(stats.ca12)} />
        <Kpi label="Panier moyen" value={formatEuro(stats.basket)} hint="hors retouches offertes" />
        <Kpi label="Visites" value={stats.visits12} hint="retouches comprises" />
        <Kpi label="Inactives > 12 mois" value={stats.inactives.length} hint="liste en bas de page" />
      </div>

      <div className="mt-6 grid grid-cols-[minmax(0,1fr)] gap-6 lg:grid-cols-2">
        <Section className="lg:col-span-2">
          <SectionTitle>CA par mois</SectionTitle>
          <ChartContainer config={caConfig} className="aspect-auto h-64 w-full">
            <BarChart data={stats.months} margin={{ left: 4, right: 4, top: 8 }}>
              <CartesianGrid vertical={false} stroke="#f4f4f5" />
              <XAxis dataKey="label" tickLine={false} axisLine={false} tickMargin={8} interval="preserveStartEnd" />
              <YAxis tickLine={false} axisLine={false} width={60} tickFormatter={euroTick} />
              <ChartTooltip cursor={{ fill: "#F0E8D4", opacity: 0.6 }} content={<ChartTooltipContent formatter={(v) => formatEuro(Number(v))} />} />
              <Bar dataKey="ca" fill="var(--color-ca)" maxBarSize={36} />
            </BarChart>
          </ChartContainer>
          <DataTable
            headers={["Mois", "CA"]}
            rows={stats.months.map((m) => [m.label, formatEuro(m.ca)])}
          />
        </Section>

        <Section>
          <SectionTitle>Top prestations</SectionTitle>
          <ol className="space-y-3">
            {stats.top.map((t, i) => (
              <li key={t.name}>
                <div className="flex items-baseline justify-between gap-3 text-sm">
                  <span className="min-w-0 truncate text-black">
                    <span className="mr-2 text-zinc-400 tabular-nums">{i + 1}.</span>
                    {t.name}
                  </span>
                  <span className="shrink-0 tabular-nums">{formatEuro(t.ca)}</span>
                </div>
                <div className="mt-1 flex items-center gap-2">
                  <div className="h-1.5 flex-1 bg-zinc-100">
                    <div className="h-full bg-black" style={{ width: `${(t.ca / topMax) * 100}%` }} />
                  </div>
                  <span className="w-16 text-right text-[11px] text-zinc-500">{t.count} visite{t.count > 1 ? "s" : ""}</span>
                </div>
              </li>
            ))}
          </ol>
        </Section>

        <Section>
          <SectionTitle>Pas venues depuis plus d&apos;un an</SectionTitle>
          {stats.inactives.length === 0 ? (
            <p className="text-sm text-zinc-500">Aucune.</p>
          ) : (
            <ul className="divide-y divide-zinc-100 border-y border-zinc-100">
              {stats.inactives.map(({ client, lastVisit, total }) => (
                <li key={client.id} className="flex items-baseline justify-between gap-3 py-2.5">
                  <Link href={`/clients/${client.id}`} className="truncate text-sm text-black hover:underline">
                    {fullName(client)}
                  </Link>
                  <span className="shrink-0 text-xs text-zinc-500 tabular-nums">
                    {formatDate(lastVisit.date)} · {formatEuro(total)}
                  </span>
                </li>
              ))}
            </ul>
          )}
        </Section>
      </div>
    </>
  );
}

function DataTable({ headers, rows }: { headers: string[]; rows: (string | number)[][] }) {
  return (
    <details className="mt-3 text-sm">
      <summary className="label-caps cursor-pointer select-none hover:text-black">Voir les données</summary>
      <div className="mt-2 overflow-x-auto">
        <table className="w-full min-w-[420px]">
          <thead>
            <tr className="border-b border-zinc-200 text-left">
              {headers.map((h, i) => (
                <th key={h} className={`label-caps py-1.5 font-normal ${i ? "text-right" : ""}`}>
                  {h}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {rows.map((r) => (
              <tr key={String(r[0])} className="border-b border-zinc-100">
                {r.map((c, i) => (
                  <td key={i} className={`py-1.5 tabular-nums ${i ? "text-right" : ""}`}>
                    {c}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </details>
  );
}
