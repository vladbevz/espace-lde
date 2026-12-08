"use client";

import * as React from "react";
import Link from "next/link";
import { ChevronLeft, ChevronRight, Search, SlidersHorizontal, UserPlus } from "lucide-react";
import { differenceInCalendarDays, parseISO } from "date-fns";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Checkbox } from "@/components/ui/checkbox";
import { EmptyState, Loading, NativeSelect, PageHeader, Tag } from "@/components/common";
import { useRepoQuery, useToday } from "@/hooks/use-repository";
import { clientMatches } from "@/lib/search";
import { zoneKeyOf } from "@/lib/reminders";
import { ZONE_LABELS } from "@/lib/data/seed-prestations";
import { formatDate, formatEuro, fullName } from "@/lib/format";
import type { Client, Prestation, Visit } from "@/lib/types";

const PAGE_SIZE = 20;

type SortKey = "nom" | "derniere" | "ca" | "recent";

interface Row {
  client: Client;
  lastVisit: string | null;
  visits: number;
  total: number;
  zones: Set<string>;
  prestationIds: Set<string>;
}

function buildRows(clients: Client[], visits: Visit[], prestations: Prestation[]): Row[] {
  const byId = new Map(prestations.map((p) => [p.id, p]));
  const rows = new Map<string, Row>(
    clients.map((c) => [c.id, { client: c, lastVisit: null, visits: 0, total: 0, zones: new Set(), prestationIds: new Set() }]),
  );
  for (const v of visits) {
    const row = rows.get(v.clientId);
    if (!row) continue;
    row.visits += 1;
    row.total += v.price;
    if (!row.lastVisit || v.date > row.lastVisit) row.lastVisit = v.date;
    const p = byId.get(v.prestationId);
    if (p) {
      row.zones.add(zoneKeyOf(p));
      row.prestationIds.add(p.id);
    }
  }
  return [...rows.values()];
}

export function ClientsList() {
  const today = useToday();
  const clients = useRepoQuery((r) => r.listClients());
  const visits = useRepoQuery((r) => r.listVisits());
  const prestations = useRepoQuery((r) => r.listPrestations());

  const [query, setQuery] = React.useState("");
  const [scope, setScope] = React.useState(""); // "zone:sourcils" | "presta:id"
  const [inactive, setInactive] = React.useState(false);
  const [noEmail, setNoEmail] = React.useState(false);
  const [noConsent, setNoConsent] = React.useState(false);
  const [sort, setSort] = React.useState<SortKey>("nom");
  const [page, setPage] = React.useState(0);
  const [filtersOpen, setFiltersOpen] = React.useState(false);

  const rows = React.useMemo(
    () => (clients && visits && prestations ? buildRows(clients, visits, prestations) : []),
    [clients, visits, prestations],
  );

  const filtered = React.useMemo(() => {
    const out = rows.filter((r) => {
      if (!clientMatches(r.client, query)) return false;
      if (scope.startsWith("zone:") && !r.zones.has(scope.slice(5))) return false;
      if (inactive && (!r.lastVisit || differenceInCalendarDays(parseISO(today), parseISO(r.lastVisit)) <= 365)) return false;
      if (noEmail && r.client.email) return false;
      if (noConsent && r.client.marketingConsent) return false;
      return true;
    });
    const cmp: Record<SortKey, (a: Row, b: Row) => number> = {
      // Some imported clients only have a first name: sort them by it
      nom: (a, b) =>
        (a.client.lastName || a.client.firstName).localeCompare(b.client.lastName || b.client.firstName, "fr") ||
        a.client.firstName.localeCompare(b.client.firstName, "fr"),
      derniere: (a, b) => (b.lastVisit ?? "").localeCompare(a.lastVisit ?? ""),
      ca: (a, b) => b.total - a.total,
      recent: (a, b) => b.client.createdAt.localeCompare(a.client.createdAt),
    };
    return out.sort(cmp[sort]);
  }, [rows, query, scope, inactive, noEmail, noConsent, sort, today]);

  if (!clients || !visits || !prestations) return <Loading />;

  const pages = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE));
  const current = Math.min(page, pages - 1);
  const visible = filtered.slice(current * PAGE_SIZE, (current + 1) * PAGE_SIZE);
  const reset = <T,>(set: (v: T) => void) => (v: T) => {
    set(v);
    setPage(0);
  };
  const activeFilters = [scope !== "", inactive, noEmail, noConsent, sort !== "nom"].filter(Boolean).length;
  const zones = [...new Set(prestations.map((p) => p.zone).filter((z): z is string => !!z))];

  return (
    <>
      <PageHeader
        eyebrow={`${clients.length} clientes`}
        title="Clientes"
        actions={
          <Button render={<Link href="/clients/nouveau" />} nativeButton={false}>
            <UserPlus />
            Nouvelle cliente
          </Button>
        }
      />

      <div className="mb-4 flex gap-2">
        <div className="relative flex-1">
          <Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-zinc-400" />
          <Input
            placeholder="Nom, téléphone ou e-mail"
            className="pl-9"
            value={query}
            onChange={(e) => reset(setQuery)(e.target.value)}
          />
        </div>
        <Button variant={filtersOpen || activeFilters ? "default" : "outline"} className="h-10 shrink-0" onClick={() => setFiltersOpen((o) => !o)}>
          <SlidersHorizontal />
          Filtres{activeFilters ? ` (${activeFilters})` : ""}
        </Button>
      </div>

      {filtersOpen && (
        <div className="mb-5 grid gap-3 border border-zinc-200 p-4 md:grid-cols-2">
          <NativeSelect value={scope} onChange={(e) => reset(setScope)(e.target.value)} aria-label="Zone">
            <option value="">Toutes les zones</option>
            {zones.map((z) => (
              <option key={z} value={`zone:${z}`}>
                {ZONE_LABELS[z] ?? z}
              </option>
            ))}
          </NativeSelect>
          <NativeSelect value={sort} onChange={(e) => setSort(e.target.value as SortKey)} aria-label="Trier">
            <option value="nom">Trier par nom</option>
            <option value="derniere">Trier par dernière visite</option>
            <option value="ca">Trier par CA total</option>
            <option value="recent">Ajoutées récemment</option>
          </NativeSelect>
          <div className="flex flex-wrap gap-x-5 gap-y-2 text-sm text-zinc-700 md:col-span-2">
            <FilterCheck checked={inactive} onChange={reset(setInactive)}>
              Pas venue depuis plus d&apos;un an
            </FilterCheck>
            <FilterCheck checked={noEmail} onChange={reset(setNoEmail)}>
              Sans e-mail
            </FilterCheck>
            <FilterCheck checked={noConsent} onChange={reset(setNoConsent)}>
              Refuse les e-mails
            </FilterCheck>
          </div>
          {activeFilters > 0 && (
            <button
              type="button"
              className="justify-self-start text-xs uppercase tracking-widest text-zinc-500 underline hover:text-black"
              onClick={() => {
                setScope("");
                setInactive(false);
                setNoEmail(false);
                setNoConsent(false);
                setSort("nom");
                setPage(0);
              }}
            >
              Tout effacer
            </button>
          )}
        </div>
      )}

      {visible.length === 0 ? (
        <EmptyState title="Aucune cliente">Modifiez la recherche ou les filtres.</EmptyState>
      ) : (
        <>
          {/* Mobile: cards */}
          <ul className="divide-y divide-zinc-100 border-y border-zinc-100 md:hidden">
            {visible.map((r) => (
              <li key={r.client.id}>
                <Link href={`/clients/${r.client.id}`} className="block py-3 active:bg-warm/50">
                  <div className="flex items-baseline justify-between gap-2">
                    <span className="text-sm font-medium text-black">{fullName(r.client)}</span>
                    <span className="text-xs text-zinc-500 tabular-nums">{r.lastVisit ? formatDate(r.lastVisit) : "—"}</span>
                  </div>
                  <div className="mt-1 flex items-center justify-between gap-2 text-xs text-zinc-500">
                    <span className="truncate">{r.client.phone ?? r.client.email ?? "Aucun contact"}</span>
                    <ZoneTags zones={r.zones} />
                  </div>
                </Link>
              </li>
            ))}
          </ul>

          {/* Desktop: table */}
          <table className="hidden w-full text-sm md:table">
            <thead>
              <tr className="border-b border-zinc-200 text-left">
                {["Cliente", "Contact", "Zones", "Dernière visite", "Visites", "CA total"].map((h, i) => (
                  <th key={h} className={`label-caps py-2 pr-3 font-normal ${i >= 4 ? "text-right" : ""}`}>
                    {h}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {visible.map((r) => (
                <tr key={r.client.id} className="border-b border-zinc-100 hover:bg-zinc-50">
                  <td className="py-2.5 pr-3">
                    <Link href={`/clients/${r.client.id}`} className="font-medium text-black hover:underline">
                      {r.client.lastName} {r.client.firstName}
                    </Link>
                    <span className="ml-2 inline-flex gap-1 align-middle">
                      {!r.client.email && <Tag tone="red">Sans e-mail</Tag>}
                      {r.client.email && !r.client.marketingConsent && <Tag tone="amber">Sans consent.</Tag>}
                    </span>
                  </td>
                  <td className="py-2.5 pr-3 text-xs text-zinc-500">
                    <div>{r.client.phone ?? "—"}</div>
                    <div className="max-w-[220px] truncate">{r.client.email ?? ""}</div>
                  </td>
                  <td className="py-2.5 pr-3">
                    <ZoneTags zones={r.zones} />
                  </td>
                  <td className="py-2.5 pr-3 text-zinc-600 tabular-nums">{r.lastVisit ? formatDate(r.lastVisit) : "—"}</td>
                  <td className="py-2.5 pr-3 text-right tabular-nums">{r.visits}</td>
                  <td className="py-2.5 text-right tabular-nums">{formatEuro(r.total)}</td>
                </tr>
              ))}
            </tbody>
          </table>

          <div className="mt-5 flex items-center justify-between">
            <p className="text-xs text-zinc-500">
              {filtered.length} résultat{filtered.length > 1 ? "s" : ""} · page {current + 1}/{pages}
            </p>
            <div className="flex gap-1">
              <Button variant="secondary" size="icon" disabled={current === 0} onClick={() => setPage(current - 1)} aria-label="Page précédente">
                <ChevronLeft />
              </Button>
              <Button variant="secondary" size="icon" disabled={current >= pages - 1} onClick={() => setPage(current + 1)} aria-label="Page suivante">
                <ChevronRight />
              </Button>
            </div>
          </div>
        </>
      )}
    </>
  );
}

function FilterCheck({ checked, onChange, children }: { checked: boolean; onChange: (v: boolean) => void; children: React.ReactNode }) {
  return (
    <label className="flex cursor-pointer items-center gap-2">
      <Checkbox checked={checked} onCheckedChange={(v) => onChange(v === true)} />
      {children}
    </label>
  );
}

function ZoneTags({ zones }: { zones: Set<string> }) {
  const named = [...zones].filter((z) => ZONE_LABELS[z]);
  return (
    <span className="flex flex-wrap justify-end gap-1 md:justify-start">
      {named.slice(0, 3).map((z) => (
        <Tag key={z}>{ZONE_LABELS[z]}</Tag>
      ))}
    </span>
  );
}
