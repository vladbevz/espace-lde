"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import { Check, Search, UserPlus, X } from "lucide-react";
import { toast } from "sonner";
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Checkbox } from "@/components/ui/checkbox";
import { Field, NativeSelect, Tag } from "@/components/common";
import { repository } from "@/lib/data";
import { useRepoQuery, useToday } from "@/hooks/use-repository";
import { suggestVisit } from "@/lib/reminders";
import { clientMatches } from "@/lib/search";
import { normalize } from "@/lib/import/planity";
import { CATEGORY_LABELS, CATEGORY_ORDER } from "@/lib/data/seed-prestations";
import { REMINDER_TYPE_LABELS } from "@/lib/data/seed-templates";
import { formatDate, formatEuro, formatPriceRange, fullName, VISIT_TYPE_LABELS } from "@/lib/format";
import type { Client, Prestation, VisitType } from "@/lib/types";
import { cn } from "@/lib/utils";

interface NewVisitContextValue {
  openNewVisit: (opts?: { clientId?: string }) => void;
}

const NewVisitContext = React.createContext<NewVisitContextValue>({ openNewVisit: () => {} });
export const useNewVisit = () => React.useContext(NewVisitContext);

export function NewVisitProvider({ children }: { children: React.ReactNode }) {
  const [state, setState] = React.useState<{ open: boolean; clientId?: string; key: number }>({ open: false, key: 0 });
  const openNewVisit = React.useCallback(
    (opts?: { clientId?: string }) => setState((s) => ({ open: true, clientId: opts?.clientId, key: s.key + 1 })),
    [],
  );
  const value = React.useMemo(() => ({ openNewVisit }), [openNewVisit]);

  return (
    <NewVisitContext.Provider value={value}>
      {children}
      <Dialog open={state.open} onOpenChange={(open) => setState((s) => ({ ...s, open }))}>
        <DialogContent
          showCloseButton={false}
          className="top-0 left-0 flex h-dvh max-h-dvh w-full max-w-none translate-x-0 translate-y-0 flex-col gap-0 p-0 ring-0 sm:top-1/2 sm:left-1/2 sm:h-auto sm:max-h-[88vh] sm:max-w-xl sm:-translate-x-1/2 sm:-translate-y-1/2 sm:border sm:border-zinc-200"
        >
          {state.open && (
            <NewVisitForm key={state.key} initialClientId={state.clientId} onDone={() => setState((s) => ({ ...s, open: false }))} />
          )}
        </DialogContent>
      </Dialog>
    </NewVisitContext.Provider>
  );
}

function NewVisitForm({ initialClientId, onDone }: { initialClientId?: string; onDone: () => void }) {
  const router = useRouter();
  const today = useToday();
  const clients = useRepoQuery((r) => r.listClients());
  const prestations = useRepoQuery((r) => r.listPrestations());
  const visits = useRepoQuery((r) => r.listVisits());

  const [clientId, setClientId] = React.useState<string | null>(initialClientId ?? null);
  const [prestationId, setPrestationId] = React.useState<string | null>(null);
  const [date, setDate] = React.useState(today);
  const [overrides, setOverrides] = React.useState<{ type?: VisitType; price?: number }>({});
  const [notes, setNotes] = React.useState("");
  const [saving, setSaving] = React.useState(false);

  const client = clients?.find((c) => c.id === clientId) ?? null;
  const prestation = prestations?.find((p) => p.id === prestationId) ?? null;

  const suggestion = React.useMemo(
    () => (client && prestation && visits && prestations ? suggestVisit(client.id, prestation, date, visits, prestations) : null),
    [client, prestation, date, visits, prestations],
  );
  const type = overrides.type ?? suggestion?.type ?? "procedure";
  const price = overrides.price ?? (type === "correction" ? 0 : (suggestion?.price ?? 0));
  const effectivePrestationId = type === "correction" && suggestion?.correctionOf ? suggestion.prestationId : prestationId;

  async function save() {
    if (!client || !effectivePrestationId) return;
    setSaving(true);
    try {
      const { newReminders } = await repository.addVisit({
        clientId: client.id,
        prestationId: effectivePrestationId,
        date,
        type,
        price,
        notes,
      });
      const lines = newReminders
        .filter((r) => r.type !== "anniversaire")
        .map((r) => `Rappel ${REMINDER_TYPE_LABELS[r.type].toLowerCase()} prévu le ${formatDate(r.dueDate)}`);
      toast.success(`Visite enregistrée — ${fullName(client)}`, {
        description: <span className="whitespace-pre-line">{lines.length ? lines.join("\n") : "Aucun nouveau rappel."}</span>,
        action: { label: "Fiche", onClick: () => router.push(`/clients/${client.id}`) },
        duration: 6000,
      });
      onDone();
    } finally {
      setSaving(false);
    }
  }

  return (
    <>
      <div className="flex items-center justify-between border-b border-zinc-100 px-4 py-3 sm:px-6">
        <div>
          <DialogTitle className="font-heading text-2xl font-normal">Nouvelle visite</DialogTitle>
          <DialogDescription className="sr-only">Ajouter une visite en quelques secondes</DialogDescription>
        </div>
        <Button variant="ghost" size="icon" onClick={onDone} aria-label="Fermer">
          <X />
        </Button>
      </div>

      <div className="flex-1 overflow-y-auto px-4 py-4 sm:px-6">
        {/* 1 — Client */}
        <StepLabel n={1} done={!!client}>
          Cliente
        </StepLabel>
        {client ? (
          <SelectedChip onClear={() => setClientId(null)}>
            <span className="font-medium">{fullName(client)}</span>
            {client.phone && <span className="text-zinc-500">{client.phone}</span>}
          </SelectedChip>
        ) : (
          <ClientPicker clients={clients ?? []} onPick={setClientId} />
        )}

        {/* 2 — Prestation */}
        {client && (
          <>
            <StepLabel n={2} done={!!prestation} className="mt-6">
              Prestation
            </StepLabel>
            {prestation ? (
              <SelectedChip
                onClear={() => {
                  setPrestationId(null);
                  setOverrides({});
                }}
              >
                <span className="font-medium">{prestation.name}</span>
                <span className="text-zinc-500">{CATEGORY_LABELS[prestation.category]}</span>
              </SelectedChip>
            ) : (
              <PrestationPicker
                prestations={(prestations ?? []).filter((p) => p.active)}
                onPick={(id) => {
                  setPrestationId(id);
                  setOverrides({});
                }}
              />
            )}
          </>
        )}

        {/* 3 — Details (prefilled) */}
        {client && prestation && (
          <div className="mt-6 grid grid-cols-2 gap-4">
            {suggestion?.correctionOf && type === "correction" && (
              <p className="col-span-2 border border-warm bg-warm/60 px-3 py-2 text-sm text-zinc-700">
                Retouche incluse de la procédure du {formatDate(suggestion.correctionOf.date)} — offerte.
              </p>
            )}
            <Field label="Date" htmlFor="nv-date">
              <Input id="nv-date" type="date" value={date} onChange={(e) => setDate(e.target.value || today)} />
            </Field>
            <Field label="Type">
              <NativeSelect value={type} onChange={(e) => setOverrides((o) => ({ ...o, type: e.target.value as VisitType }))}>
                {(Object.keys(VISIT_TYPE_LABELS) as VisitType[]).map((t) => (
                  <option key={t} value={t}>
                    {VISIT_TYPE_LABELS[t]}
                  </option>
                ))}
              </NativeSelect>
            </Field>
            <Field
              label="Prix (€)"
              htmlFor="nv-price"
              hint={type !== "correction" ? `Tarif : ${formatPriceRange(prestation.priceMin, prestation.priceMax)}` : undefined}
            >
              <Input
                id="nv-price"
                type="number"
                inputMode="numeric"
                min={0}
                step={5}
                value={price}
                onChange={(e) => setOverrides((o) => ({ ...o, price: Number(e.target.value) }))}
              />
            </Field>
            <Field label="Notes" htmlFor="nv-notes" className="col-span-2">
              <Input id="nv-notes" placeholder="Pigment, technique…" value={notes} onChange={(e) => setNotes(e.target.value)} />
            </Field>
          </div>
        )}
      </div>

      <div className="pb-safe border-t border-zinc-100 bg-white px-4 py-3 sm:px-6">
        <Button className="h-12 w-full" disabled={!client || !prestation || saving} onClick={save}>
          <Check />
          Enregistrer{client && prestation ? ` · ${formatEuro(price)}` : ""}
        </Button>
      </div>
    </>
  );
}

function StepLabel({ n, done, children, className }: { n: number; done: boolean; children: React.ReactNode; className?: string }) {
  return (
    <p className={cn("label-caps mb-2 flex items-center gap-2", className)}>
      <span
        className={cn(
          "inline-flex size-5 items-center justify-center border text-[10px]",
          done ? "border-black bg-black text-white" : "border-zinc-300 text-zinc-500",
        )}
      >
        {done ? <Check className="size-3" /> : n}
      </span>
      {children}
    </p>
  );
}

function SelectedChip({ children, onClear }: { children: React.ReactNode; onClear: () => void }) {
  return (
    <div className="flex items-center justify-between gap-3 border border-black px-3 py-2.5 text-sm">
      <div className="flex min-w-0 flex-col">{children}</div>
      <Button variant="link" onClick={onClear} className="shrink-0 text-xs text-zinc-500">
        Changer
      </Button>
    </div>
  );
}

function ClientPicker({ clients, onPick }: { clients: Client[]; onPick: (id: string) => void }) {
  const [query, setQuery] = React.useState("");
  const [creating, setCreating] = React.useState(false);

  const results = React.useMemo(() => {
    if (!query.trim()) {
      // Most recent clients first when nothing is typed
      return [...clients].sort((a, b) => b.createdAt.localeCompare(a.createdAt)).slice(0, 6);
    }
    return clients.filter((c) => clientMatches(c, query)).slice(0, 8);
  }, [clients, query]);

  if (creating) {
    return <InlineClientForm initialQuery={query} onCancel={() => setCreating(false)} onCreated={onPick} />;
  }

  return (
    <div>
      <div className="relative">
        <Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-zinc-400" />
        <Input
          autoFocus
          placeholder="Nom, téléphone ou e-mail"
          className="h-12 pl-9"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
        />
      </div>
      <ul className="mt-2 divide-y divide-zinc-100 border border-zinc-100">
        {results.map((c) => (
          <li key={c.id}>
            <button
              type="button"
              onClick={() => onPick(c.id)}
              className="flex w-full items-center justify-between gap-3 px-3 py-3 text-left hover:bg-zinc-50 active:bg-warm"
            >
              <span className="truncate text-sm text-black">{fullName(c)}</span>
              <span className="shrink-0 text-xs text-zinc-500">{c.phone ?? c.email ?? ""}</span>
            </button>
          </li>
        ))}
        {results.length === 0 && <li className="px-3 py-3 text-sm text-zinc-500">Aucune cliente trouvée.</li>}
      </ul>
      <Button variant="outline" className="mt-2 w-full" onClick={() => setCreating(true)}>
        <UserPlus />
        Nouvelle cliente{query.trim() ? ` « ${query.trim()} »` : ""}
      </Button>
    </div>
  );
}

function InlineClientForm({
  initialQuery,
  onCancel,
  onCreated,
}: {
  initialQuery: string;
  onCancel: () => void;
  onCreated: (id: string) => void;
}) {
  const looksLikePhone = /\d{3,}/.test(initialQuery);
  const [first, ...rest] = looksLikePhone ? [""] : initialQuery.trim().split(/\s+/);
  const [form, setForm] = React.useState({
    firstName: first ?? "",
    lastName: rest.join(" "),
    phone: looksLikePhone ? initialQuery : "",
    email: "",
    birthDate: "",
    marketingConsent: true,
  });
  const [saving, setSaving] = React.useState(false);
  const valid = form.firstName.trim() && form.lastName.trim();

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (!valid) return;
    setSaving(true);
    const c = await repository.createClient({
      ...form,
      birthDate: form.birthDate || null,
      notes: "",
      email: form.email || null,
      phone: form.phone || null,
    });
    toast.success(`Cliente créée : ${fullName(c)}`);
    onCreated(c.id);
  }

  return (
    <form onSubmit={submit} className="grid grid-cols-2 gap-3 border border-zinc-200 p-3">
      <Field label="Prénom" htmlFor="nc-first">
        <Input id="nc-first" autoFocus value={form.firstName} onChange={(e) => setForm({ ...form, firstName: e.target.value })} />
      </Field>
      <Field label="Nom" htmlFor="nc-last">
        <Input id="nc-last" value={form.lastName} onChange={(e) => setForm({ ...form, lastName: e.target.value })} />
      </Field>
      <Field label="Téléphone" htmlFor="nc-phone">
        <Input id="nc-phone" type="tel" placeholder="+33 6 …" value={form.phone} onChange={(e) => setForm({ ...form, phone: e.target.value })} />
      </Field>
      <Field label="E-mail" htmlFor="nc-email">
        <Input id="nc-email" type="email" value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} />
      </Field>
      <Field label="Date de naissance (facultatif)" htmlFor="nc-birth" className="col-span-2">
        <Input id="nc-birth" type="date" value={form.birthDate} onChange={(e) => setForm({ ...form, birthDate: e.target.value })} />
      </Field>
      <label className="col-span-2 flex items-center gap-2 text-sm text-zinc-700">
        <Checkbox checked={form.marketingConsent} onCheckedChange={(v) => setForm({ ...form, marketingConsent: v === true })} />
        Accepte de recevoir des e-mails / SMS
      </label>
      <div className="col-span-2 flex gap-2">
        <Button type="button" variant="secondary" className="flex-1" onClick={onCancel}>
          Annuler
        </Button>
        <Button type="submit" className="flex-1" disabled={!valid || saving}>
          Créer
        </Button>
      </div>
    </form>
  );
}

function PrestationPicker({ prestations, onPick }: { prestations: Prestation[]; onPick: (id: string) => void }) {
  const [query, setQuery] = React.useState("");
  const q = normalize(query);
  const filtered = prestations.filter(
    (p) => !q || normalize(p.name).includes(q) || normalize(CATEGORY_LABELS[p.category]).includes(q),
  );

  return (
    <div>
      <div className="relative">
        <Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-zinc-400" />
        <Input placeholder="Rechercher une prestation" className="h-12 pl-9" value={query} onChange={(e) => setQuery(e.target.value)} />
      </div>
      <div className="mt-2 max-h-[48dvh] overflow-y-auto border border-zinc-100 sm:max-h-80">
        {CATEGORY_ORDER.map((cat) => {
          const items = filtered.filter((p) => p.category === cat);
          if (!items.length) return null;
          return (
            <div key={cat}>
              <p className="label-caps sticky top-0 z-10 border-b border-zinc-100 bg-zinc-50 px-3 py-1.5 text-[10px]">
                {CATEGORY_LABELS[cat]}
              </p>
              <ul className="divide-y divide-zinc-100">
                {items.map((p) => (
                  <li key={p.id}>
                    <button
                      type="button"
                      onClick={() => onPick(p.id)}
                      className="flex w-full items-center justify-between gap-3 px-3 py-3 text-left hover:bg-zinc-50 active:bg-warm"
                    >
                      <span className="text-sm text-black">{p.name}</span>
                      <span className="flex shrink-0 items-center gap-2">
                        {p.visitType === "entretien" && <Tag>Entretien</Tag>}
                        <span className="text-xs text-zinc-500">{formatPriceRange(p.priceMin, p.priceMax)}</span>
                      </span>
                    </button>
                  </li>
                ))}
              </ul>
            </div>
          );
        })}
        {filtered.length === 0 && <p className="px-3 py-3 text-sm text-zinc-500">Aucune prestation.</p>}
      </div>
    </div>
  );
}
