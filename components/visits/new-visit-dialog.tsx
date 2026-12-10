"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import { ArrowLeft, Check, ChevronRight, Search, Sparkles, UserPlus, Users, X } from "lucide-react";
import { toast } from "sonner";
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Field } from "@/components/common";
import { repository } from "@/lib/data";
import { useRepoQuery, useToday } from "@/hooks/use-repository";
import { suggestVisit } from "@/lib/reminders";
import { clientMatches } from "@/lib/search";
import { CATEGORY_LABELS, CATEGORY_ORDER } from "@/lib/data/seed-prestations";
import { REMINDER_TYPE_LABELS } from "@/lib/data/seed-templates";
import { formatDate, formatEuro, fullName } from "@/lib/format";
import type { Client, Prestation, PrestationCategory, Visit, VisitType } from "@/lib/types";
import { cn } from "@/lib/utils";

// "Nouvelle visite" is a step-by-step wizard built for the phone: every screen asks one
// question with big buttons, and each tap moves to the next choice.
//   Pour qui ? → (Cliente existante → recherche | Nouvelle cliente → fiche) → Zone → Prestation → Vérifier
// Shortcuts: opened from a client card it starts at "Zone"; a pending free retouche is offered first;
// a category with a single service skips the service list.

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
          className="top-0 left-0 flex h-dvh max-h-dvh w-full max-w-none translate-x-0 translate-y-0 flex-col gap-0 p-0 ring-0 sm:top-1/2 sm:left-1/2 sm:h-[min(720px,88vh)] sm:max-w-xl sm:-translate-x-1/2 sm:-translate-y-1/2 sm:border sm:border-zinc-200"
        >
          {state.open && (
            <VisitWizard key={state.key} initialClientId={state.clientId} onDone={() => setState((s) => ({ ...s, open: false }))} />
          )}
        </DialogContent>
      </Dialog>
    </NewVisitContext.Provider>
  );
}

type Step = "qui" | "recherche" | "nouvelle" | "zone" | "prestation" | "verifier";

const TITLES: Record<Step, string> = {
  qui: "Pour qui ?",
  recherche: "Quelle cliente ?",
  nouvelle: "Nouvelle cliente",
  zone: "Quelle zone ?",
  prestation: "Quelle prestation ?",
  verifier: "On enregistre ?",
};

const plusDays = (iso: string, days: number) => {
  const d = new Date(`${iso}T12:00:00Z`);
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
};

function VisitWizard({ initialClientId, onDone }: { initialClientId?: string; onDone: () => void }) {
  const router = useRouter();
  const today = useToday();
  const clients = useRepoQuery((r) => r.listClients());
  const prestations = useRepoQuery((r) => r.listPrestations());
  const visits = useRepoQuery((r) => r.listVisits());

  const [history, setHistory] = React.useState<Step[]>([initialClientId ? "zone" : "qui"]);
  const step = history.at(-1)!;
  const go = (next: Step) => setHistory((h) => [...h, next]);
  const back = () => setHistory((h) => (h.length > 1 ? h.slice(0, -1) : h));
  /** Jump back to an earlier step (tapping a choice in the summary). */
  const backTo = (target: Step) =>
    setHistory((h) => {
      const i = h.lastIndexOf(target);
      return i >= 0 ? h.slice(0, i + 1) : [...h, target];
    });

  const [clientId, setClientId] = React.useState<string | null>(initialClientId ?? null);
  const [category, setCategory] = React.useState<PrestationCategory | null>(null);
  const [prestationId, setPrestationId] = React.useState<string | null>(null);

  const client = clients?.find((c) => c.id === clientId) ?? null;
  const prestation = prestations?.find((p) => p.id === prestationId) ?? null;
  const active = React.useMemo(() => (prestations ?? []).filter((p) => p.active), [prestations]);

  const pickPrestation = (id: string) => {
    setPrestationId(id);
    go("verifier");
  };
  const pickCategory = (cat: PrestationCategory) => {
    setCategory(cat);
    const items = active.filter((p) => p.category === cat);
    // A single service in the zone: nothing to choose, go straight to the summary
    if (items.length === 1) pickPrestation(items[0].id);
    else go("prestation");
  };

  if (!clients || !prestations || !visits || !today) return null;

  return (
    <>
      <div className="flex items-center gap-2 border-b border-zinc-100 px-2 py-2 sm:px-4">
        <Button variant="ghost" size="icon" onClick={back} aria-label="Retour" className={cn("size-11", history.length < 2 && "invisible")}>
          <ArrowLeft />
        </Button>
        <div className="min-w-0 flex-1 text-center">
          <DialogTitle className="truncate font-heading text-2xl font-normal">{TITLES[step]}</DialogTitle>
          <DialogDescription className="sr-only">Nouvelle visite, étape par étape</DialogDescription>
        </div>
        <Button variant="ghost" size="icon" onClick={onDone} aria-label="Fermer" className="size-11">
          <X />
        </Button>
      </div>

      {client && step !== "verifier" && step !== "recherche" && step !== "nouvelle" && (
        <div className="flex items-center gap-2 border-b border-zinc-100 bg-zinc-50 px-4 py-2 text-xs text-zinc-600">
          <span className="truncate">
            <span className="text-black">{fullName(client)}</span>
            {step === "prestation" && category && <> · {CATEGORY_LABELS[category]}</>}
          </span>
        </div>
      )}

      <div key={step} className="flex min-h-0 flex-1 flex-col overflow-y-auto px-4 py-4 animate-in fade-in slide-in-from-right-4 duration-200 sm:px-6">
        {step === "qui" && (
          <div className="grid grid-cols-[minmax(0,1fr)] gap-3">
            <BigChoice icon={<Users />} title="Cliente existante" hint="Elle est déjà dans votre fichier" onClick={() => go("recherche")} />
            <BigChoice icon={<UserPlus />} title="Nouvelle cliente" hint="Première visite chez vous" onClick={() => go("nouvelle")} />
          </div>
        )}

        {step === "recherche" && (
          <ClientSearch
            clients={clients}
            visits={visits}
            onPick={(id) => {
              setClientId(id);
              go("zone");
            }}
            onCreate={() => go("nouvelle")}
          />
        )}

        {step === "nouvelle" && (
          <NewClientStep
            onCreated={(id) => {
              setClientId(id);
              go("zone");
            }}
          />
        )}

        {step === "zone" && client && (
          <ZoneStep client={client} prestations={prestations} active={active} visits={visits} today={today} onPickCategory={pickCategory} onPickPrestation={pickPrestation} />
        )}

        {step === "prestation" && category && (
          <ul className="grid grid-cols-[minmax(0,1fr)] gap-2">
            {active
              .filter((p) => p.category === category)
              .map((p) => (
                <li key={p.id}>
                  <ChoiceRow title={p.name} onClick={() => pickPrestation(p.id)} />
                </li>
              ))}
          </ul>
        )}

        {step === "verifier" && client && prestation && (
          <Summary
            client={client}
            prestation={prestation}
            prestations={prestations}
            visits={visits}
            today={today}
            onChangeClient={() => backTo(history.includes("recherche") ? "recherche" : "qui")}
            onChangePrestation={() => backTo("zone")}
            onSaved={(lines, name, id) => {
              toast.success(`Visite enregistrée — ${name}`, {
                description: <span className="whitespace-pre-line">{lines.length ? lines.join("\n") : "Aucun nouveau rappel."}</span>,
                action: { label: "Fiche", onClick: () => router.push(`/clients/${id}`) },
                duration: 6000,
              });
              onDone();
            }}
          />
        )}
      </div>
    </>
  );
}

// ---------------------------------------------------------------- building blocks

function BigChoice({ icon, title, hint, onClick }: { icon: React.ReactNode; title: string; hint?: string; onClick: () => void }) {
  return (
    <button
      type="button"
      onClick={onClick}
      className="flex min-h-24 w-full items-center gap-4 border border-zinc-200 px-5 py-5 text-left transition-colors hover:border-black active:bg-warm [&_svg]:size-6 [&_svg]:shrink-0 [&_svg]:text-zinc-500"
    >
      {icon}
      <span className="min-w-0 flex-1">
        <span className="block font-heading text-2xl text-black">{title}</span>
        {hint && <span className="mt-0.5 block text-sm text-zinc-500">{hint}</span>}
      </span>
      <ChevronRight className="!size-5" />
    </button>
  );
}

function ChoiceRow({ title, sub, right, onClick, className }: { title: string; sub?: string; right?: string; onClick: () => void; className?: string }) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={cn("flex min-h-14 w-full items-center gap-3 border border-zinc-200 px-4 py-3 text-left transition-colors hover:border-black active:bg-warm", className)}
    >
      <span className="min-w-0 flex-1">
        <span className="block text-[15px] text-black">{title}</span>
        {sub && <span className="mt-0.5 block truncate text-xs text-zinc-500">{sub}</span>}
      </span>
      {right && <span className="shrink-0 text-sm text-zinc-500 tabular-nums">{right}</span>}
      <ChevronRight className="size-4 shrink-0 text-zinc-400" />
    </button>
  );
}

export function Chips<T extends string | number>({
  options,
  value,
  onChange,
}: {
  options: { value: T; label: string }[];
  value: T;
  onChange: (v: T) => void;
}) {
  return (
    <div className="flex flex-wrap gap-2">
      {options.map((o) => (
        <button
          key={String(o.value)}
          type="button"
          onClick={() => onChange(o.value)}
          aria-pressed={o.value === value}
          className={cn(
            "h-11 min-w-16 border px-4 text-sm transition-colors",
            o.value === value ? "border-black bg-black text-white" : "border-zinc-200 text-black hover:border-black",
          )}
        >
          {o.label}
        </button>
      ))}
    </div>
  );
}

// ---------------------------------------------------------------- steps

function ClientSearch({
  clients,
  visits,
  onPick,
  onCreate,
}: {
  clients: Client[];
  visits: Visit[];
  onPick: (id: string) => void;
  onCreate: () => void;
}) {
  const [query, setQuery] = React.useState("");
  const lastVisit = React.useMemo(() => {
    const m = new Map<string, string>();
    for (const v of visits) if ((m.get(v.clientId) ?? "") < v.date) m.set(v.clientId, v.date);
    return m;
  }, [visits]);

  const results = React.useMemo(() => {
    if (!query.trim()) {
      // Nothing typed: the clients seen most recently (likely the one in front of her)
      return [...clients]
        .sort((a, b) => (lastVisit.get(b.id) ?? b.createdAt).localeCompare(lastVisit.get(a.id) ?? a.createdAt))
        .slice(0, 8);
    }
    return clients.filter((c) => clientMatches(c, query)).slice(0, 20);
  }, [clients, query, lastVisit]);

  return (
    <div className="flex flex-col gap-3">
      <div className="relative">
        <Search className="pointer-events-none absolute top-1/2 left-3 size-5 -translate-y-1/2 text-zinc-400" />
        <Input autoFocus placeholder="Tapez son nom ou son téléphone" className="h-14 pl-11 text-base" value={query} onChange={(e) => setQuery(e.target.value)} />
      </div>
      {!query.trim() && results.length > 0 && <p className="label-caps text-[10px]">Vues récemment</p>}
      <ul className="grid grid-cols-[minmax(0,1fr)] gap-2">
        {results.map((c) => (
          <li key={c.id}>
            <ChoiceRow
              title={fullName(c)}
              sub={[c.phone, lastVisit.get(c.id) ? `dernière visite ${formatDate(lastVisit.get(c.id)!)}` : null].filter(Boolean).join(" · ")}
              onClick={() => onPick(c.id)}
            />
          </li>
        ))}
      </ul>
      {query.trim() && results.length === 0 && <p className="py-2 text-center text-sm text-zinc-500">Aucune cliente trouvée.</p>}
      <Button variant="outline" className="h-12" onClick={onCreate}>
        <UserPlus />
        C&apos;est une nouvelle cliente
      </Button>
    </div>
  );
}

function NewClientStep({ onCreated }: { onCreated: (id: string) => void }) {
  const [form, setForm] = React.useState({ firstName: "", lastName: "", phone: "", email: "" });
  const [saving, setSaving] = React.useState(false);
  const emailInvalid = !!form.email && !/^\S+@\S+\.\S+$/.test(form.email);
  const valid = (form.firstName.trim() || form.lastName.trim()) && !emailInvalid;
  const set = (k: keyof typeof form) => (e: React.ChangeEvent<HTMLInputElement>) => setForm((f) => ({ ...f, [k]: e.target.value }));

  return (
    <form
      className="flex flex-1 flex-col gap-4"
      onSubmit={async (e) => {
        e.preventDefault();
        if (!valid || saving) return;
        setSaving(true);
        const c = await repository.createClient({
          firstName: form.firstName.trim(),
          lastName: form.lastName.trim(),
          phone: form.phone.trim() || null,
          email: form.email.trim() || null,
          birthDate: null,
          notes: "",
          marketingConsent: true,
        });
        onCreated(c.id);
      }}
    >
      <Field label="Prénom" htmlFor="nc-first">
        <Input id="nc-first" autoFocus autoComplete="off" className="h-12 text-base" value={form.firstName} onChange={set("firstName")} />
      </Field>
      <Field label="Nom" htmlFor="nc-last">
        <Input id="nc-last" autoComplete="off" className="h-12 text-base" value={form.lastName} onChange={set("lastName")} />
      </Field>
      <Field label="Téléphone" htmlFor="nc-phone">
        <Input id="nc-phone" type="tel" inputMode="tel" placeholder="06 …" className="h-12 text-base" value={form.phone} onChange={set("phone")} />
      </Field>
      <Field
        label="E-mail"
        htmlFor="nc-email"
        hint={emailInvalid ? <span className="text-red-700">Adresse invalide</span> : "Pour qu'elle reçoive les rappels automatiques."}
      >
        <Input id="nc-email" type="email" inputMode="email" autoCapitalize="none" className="h-12 text-base" value={form.email} onChange={set("email")} />
      </Field>
      <div className="mt-auto pt-2">
        <Button type="submit" className="h-14 w-full text-sm" disabled={!valid || saving}>
          Continuer
          <ChevronRight />
        </Button>
      </div>
    </form>
  );
}

function ZoneStep({
  client,
  prestations,
  active,
  visits,
  today,
  onPickCategory,
  onPickPrestation,
}: {
  client: Client;
  prestations: Prestation[];
  active: Prestation[];
  visits: Visit[];
  today: string;
  onPickCategory: (c: PrestationCategory) => void;
  onPickPrestation: (id: string) => void;
}) {
  // Free retouches she is probably here for: the last procedure of a zone, still within its window
  const pending = React.useMemo(() => {
    const own = visits.filter((v) => v.clientId === client.id && v.type === "procedure");
    const seen = new Set<string>();
    const out: { prestation: Prestation; date: string }[] = [];
    for (const v of [...own].sort((a, b) => b.date.localeCompare(a.date))) {
      const p = prestations.find((x) => x.id === v.prestationId);
      if (!p || seen.has(p.id)) continue;
      seen.add(p.id);
      const s = suggestVisit(client.id, p, today, visits, prestations);
      if (s.type === "correction" && s.correctionOf?.id === v.id) out.push({ prestation: p, date: v.date });
    }
    return out;
  }, [client.id, visits, prestations, today]);

  const categories = CATEGORY_ORDER.filter((c) => active.some((p) => p.category === c));

  return (
    <div className="flex flex-col gap-4">
      {pending.length > 0 && (
        <div className="grid grid-cols-[minmax(0,1fr)] gap-2">
          <p className="label-caps text-[10px]">Elle vient sûrement pour</p>
          {pending.map(({ prestation, date }) => (
            <button
              key={prestation.id}
              type="button"
              onClick={() => onPickPrestation(prestation.id)}
              className="flex min-h-16 w-full items-center gap-3 bg-warm px-4 py-3 text-left transition-colors hover:bg-[#ebe0c6] active:bg-[#e3d5b4]"
            >
              <Sparkles className="size-5 shrink-0 text-zinc-600" />
              <span className="min-w-0 flex-1">
                <span className="block text-[15px] text-black">Retouche · {prestation.name}</span>
                <span className="block text-xs text-zinc-600">Offerte · séance du {formatDate(date)}</span>
              </span>
              <ChevronRight className="size-4 shrink-0 text-zinc-500" />
            </button>
          ))}
          <p className="label-caps mt-2 text-[10px]">Ou autre chose</p>
        </div>
      )}
      <div className="grid grid-cols-2 gap-2">
        {categories.map((c) => (
          <button
            key={c}
            type="button"
            onClick={() => onPickCategory(c)}
            className="flex min-h-20 items-center justify-center border border-zinc-200 px-3 py-3 text-center text-[15px] text-black transition-colors hover:border-black active:bg-warm"
          >
            {CATEGORY_LABELS[c]}
          </button>
        ))}
      </div>
    </div>
  );
}

export function priceOptions(p: Prestation): number[] {
  if (!p.priceMax || p.priceMax <= p.priceMin) return [p.priceMin];
  const span = p.priceMax - p.priceMin;
  const step = span / 10 <= 4 ? 10 : Math.ceil(span / 4 / 10) * 10;
  const out: number[] = [];
  for (let v = p.priceMin; v < p.priceMax; v += step) out.push(v);
  out.push(p.priceMax);
  return out;
}

function Summary({
  client,
  prestation,
  prestations,
  visits,
  today,
  onChangeClient,
  onChangePrestation,
  onSaved,
}: {
  client: Client;
  prestation: Prestation;
  prestations: Prestation[];
  visits: Visit[];
  today: string;
  onChangeClient: () => void;
  onChangePrestation: () => void;
  onSaved: (reminderLines: string[], clientName: string, clientId: string) => void;
}) {
  const [date, setDate] = React.useState(today);
  const [otherDate, setOtherDate] = React.useState(false);
  const suggestion = React.useMemo(() => suggestVisit(client.id, prestation, date, visits, prestations), [client.id, prestation, date, visits, prestations]);
  const [typeChoice, setTypeChoice] = React.useState<VisitType | null>(null);
  const type = typeChoice ?? suggestion.type;
  const options = priceOptions(prestation);
  const [priceChoice, setPriceChoice] = React.useState<number | null>(null);
  const [customPrice, setCustomPrice] = React.useState(false);
  // Price stays out of sight (the client is often next to her): the usual price is used unless she opens it.
  const [showPrice, setShowPrice] = React.useState(false);
  // When a retouche was suggested but she picks "la séance", fall back to the normal price
  const basePrice = suggestion.type === "correction" ? suggestVisit(client.id, prestation, date, [], prestations).price : suggestion.price;
  const price = type === "correction" ? 0 : (priceChoice ?? basePrice);
  const [notes, setNotes] = React.useState("");
  const [showNotes, setShowNotes] = React.useState(false);
  const [saving, setSaving] = React.useState(false);
  const prestationId = type === "correction" && suggestion.correctionOf ? suggestion.prestationId : prestation.id;
  const yesterday = plusDays(today, -1);

  async function save() {
    setSaving(true);
    try {
      const { newReminders } = await repository.addVisit({ clientId: client.id, prestationId, date, type, price, notes });
      const lines = newReminders
        .filter((r) => r.type !== "anniversaire")
        .map((r) => `Rappel ${REMINDER_TYPE_LABELS[r.type].toLowerCase()} prévu le ${formatDate(r.dueDate)}`);
      onSaved(lines, fullName(client), client.id);
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="flex flex-1 flex-col gap-5">
      <div className="divide-y divide-zinc-100 border border-zinc-200">
        <SummaryRow label="Cliente" value={fullName(client)} onChange={onChangeClient} />
        <SummaryRow label="Prestation" value={prestation.name} onChange={onChangePrestation} />
      </div>

      {prestation.includesCorrection && (
        <div className="grid gap-2">
          <p className="label-caps text-[10px]">C&apos;est</p>
          <Chips
            value={type === "correction" ? "correction" : "procedure"}
            onChange={(v) => setTypeChoice(v)}
            options={[
              { value: "procedure", label: "La séance" },
              { value: "correction", label: "La retouche (offerte)" },
            ]}
          />
          {type === "correction" && suggestion.correctionOf && (
            <p className="text-xs text-zinc-500">Retouche de la séance du {formatDate(suggestion.correctionOf.date)}.</p>
          )}
        </div>
      )}

      <div className="grid gap-2">
        <p className="label-caps text-[10px]">Quand ?</p>
        <Chips
          value={otherDate ? "autre" : date === today ? "today" : date === yesterday ? "yesterday" : "autre"}
          onChange={(v) => {
            if (v === "today") {
              setDate(today);
              setOtherDate(false);
            } else if (v === "yesterday") {
              setDate(yesterday);
              setOtherDate(false);
            } else setOtherDate(true);
          }}
          options={[
            { value: "today", label: "Aujourd'hui" },
            { value: "yesterday", label: "Hier" },
            { value: "autre", label: otherDate && date !== today && date !== yesterday ? formatDate(date) : "Autre date" },
          ]}
        />
        {otherDate && <Input type="date" className="h-12 text-base" value={date} max={today} onChange={(e) => setDate(e.target.value || today)} />}
      </div>

      {type !== "correction" && showPrice && (
        <div className="grid gap-2">
          <p className="label-caps text-[10px]">Prix</p>
          <Chips
            value={customPrice ? -1 : price}
            onChange={(v) => {
              if (v === -1) setCustomPrice(true);
              else {
                setCustomPrice(false);
                setPriceChoice(v);
              }
            }}
            options={[...options.map((v) => ({ value: v, label: formatEuro(v) })), { value: -1, label: "Autre" }]}
          />
          {customPrice && (
            <Input
              type="number"
              inputMode="numeric"
              min={0}
              step={5}
              autoFocus
              className="h-12 text-base"
              value={price}
              onChange={(e) => setPriceChoice(Math.max(0, Number(e.target.value) || 0))}
            />
          )}
        </div>
      )}

      <div className="flex flex-wrap gap-x-5 gap-y-2">
        {!showNotes && (
          <button type="button" onClick={() => setShowNotes(true)} className="text-sm text-zinc-500 underline hover:text-black">
            + Ajouter une note
          </button>
        )}
        {type !== "correction" && !showPrice && (
          <button type="button" onClick={() => setShowPrice(true)} className="text-sm text-zinc-500 underline hover:text-black">
            Prix différent ?
          </button>
        )}
      </div>

      {showNotes && (
        <Field label="Note (pigment, technique…)" htmlFor="nv-notes">
          <Input id="nv-notes" autoFocus className="h-12 text-base" value={notes} onChange={(e) => setNotes(e.target.value)} />
        </Field>
      )}

      <div className="pb-safe mt-auto pt-2">
        <Button className="h-14 w-full text-sm" disabled={saving} onClick={save}>
          <Check />
          Enregistrer
        </Button>
      </div>
    </div>
  );
}

function SummaryRow({ label, value, onChange }: { label: string; value: string; onChange: () => void }) {
  return (
    <button type="button" onClick={onChange} className="flex w-full items-center gap-3 px-4 py-3 text-left hover:bg-zinc-50">
      <span className="min-w-0 flex-1">
        <span className="label-caps block text-[10px]">{label}</span>
        <span className="mt-0.5 block text-[15px] text-black">{value}</span>
      </span>
      <span className="shrink-0 text-xs text-zinc-500 underline">Changer</span>
    </button>
  );
}
