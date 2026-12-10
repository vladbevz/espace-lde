"use client";

import * as React from "react";
import { Check, ChevronRight } from "lucide-react";
import { toast } from "sonner";
import { Switch } from "@/components/ui/switch";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog";
import { Field, Loading, PageHeader, Tag } from "@/components/common";
import { repository } from "@/lib/data";
import { useRepoQuery } from "@/hooks/use-repository";
import { CATEGORY_LABELS, CATEGORY_ORDER } from "@/lib/data/seed-prestations";
import type { Prestation } from "@/lib/types";
import { cn } from "@/lib/utils";

// Delays are stored in days; Anastasiia thinks in weeks (retouche) and months (entretien).
const DAYS_PER_MONTH = 30.4375;
const toWeeks = (d: number | null) => (d == null ? null : Math.round(d / 7));
const toMonths = (d: number | null) => (d == null ? null : Math.round(d / DAYS_PER_MONTH));

function delays(p: Prestation) {
  const parts: string[] = [];
  if (p.includesCorrection) parts.push(p.correctionDelayDays != null ? `retouche à ${toWeeks(p.correctionDelayDays)} sem.` : "pas de rappel de retouche");
  parts.push(p.renewalDelayDays != null ? `rappel à ${toMonths(p.renewalDelayDays)} mois` : "pas de rappel d'entretien");
  return parts.join(" · ");
}

export function Prestations() {
  const prestations = useRepoQuery((r) => r.listPrestations());
  const [editing, setEditing] = React.useState<Prestation | null>(null);
  if (!prestations) return <Loading />;

  const toConfirm = prestations.filter((p) => p.needsConfirmation);

  return (
    <>
      <PageHeader eyebrow="Catalogue" title="Prestations" description="Touchez une prestation pour régler le moment où partent ses rappels." />

      {toConfirm.length > 0 && (
        <div className="mb-6 flex flex-col gap-3 border border-amber-300 bg-amber-50/40 p-4 text-sm text-amber-900 sm:flex-row sm:items-center sm:justify-between">
          <p>
            {toConfirm.length} prestation{toConfirm.length > 1 ? "s ont" : " a"} des délais estimés <Tag tone="amber">À confirmer</Tag>. Vérifiez-les,
            ou confirmez-les tous d&apos;un coup.
          </p>
          <Button
            variant="outline"
            size="sm"
            className="shrink-0"
            onClick={async () => {
              await Promise.all(toConfirm.map((p) => repository.updatePrestation(p.id, { needsConfirmation: false })));
              toast.success("Tous les délais sont confirmés");
            }}
          >
            <Check />
            Tout confirmer
          </Button>
        </div>
      )}

      <div className="grid gap-8 lg:grid-cols-2 lg:gap-x-10">
        {CATEGORY_ORDER.map((cat) => {
          const list = prestations.filter((p) => p.category === cat);
          if (!list.length) return null;
          return (
            <section key={cat}>
              <h2 className="mb-1 font-heading text-xl text-black">{CATEGORY_LABELS[cat]}</h2>
              <ul className="divide-y divide-zinc-100 border-y border-zinc-100">
                {list.map((p) => (
                  <li key={p.id}>
                    <button type="button" onClick={() => setEditing(p)} className={cn("flex w-full items-center gap-3 py-3 text-left hover:bg-zinc-50", !p.active && "opacity-50")}>
                      <div className="min-w-0 flex-1">
                        <p className="text-sm text-black">{p.name}</p>
                        <p className="mt-0.5 text-xs text-zinc-500">{delays(p)}</p>
                        {(p.needsConfirmation || !p.active) && (
                          <div className="mt-1 flex gap-1.5">
                            {p.needsConfirmation && <Tag tone="amber">À confirmer</Tag>}
                            {!p.active && <Tag>Masquée</Tag>}
                          </div>
                        )}
                      </div>
                      <ChevronRight className="size-4 shrink-0 text-zinc-400" />
                    </button>
                  </li>
                ))}
              </ul>
            </section>
          );
        })}
      </div>

      <Dialog open={!!editing} onOpenChange={(o) => !o && setEditing(null)}>
        <DialogContent className="max-h-[92dvh] overflow-y-auto p-5 sm:max-w-md sm:p-6">
          {editing && <PrestationForm key={editing.id} prestation={editing} onDone={() => setEditing(null)} />}
        </DialogContent>
      </Dialog>
    </>
  );
}

const num = (s: string) => (s.trim() === "" ? null : Math.max(0, Math.round(Number(s))));

function PrestationForm({ prestation: p, onDone }: { prestation: Prestation; onDone: () => void }) {
  const [priceMin, setPriceMin] = React.useState(String(p.priceMin));
  const [priceMax, setPriceMax] = React.useState(p.priceMax != null ? String(p.priceMax) : "");
  const [weeks, setWeeks] = React.useState(String(toWeeks(p.correctionDelayDays) ?? ""));
  const [months, setMonths] = React.useState(String(toMonths(p.renewalDelayDays) ?? ""));
  const [active, setActive] = React.useState(p.active);
  const [showPrice, setShowPrice] = React.useState(false);
  const valid = num(priceMin) != null && !Number.isNaN(num(priceMin));

  async function save() {
    const patch: Partial<Prestation> = { active, needsConfirmation: false };
    patch.priceMin = num(priceMin) ?? p.priceMin;
    const max = num(priceMax);
    patch.priceMax = max != null && max > patch.priceMin ? max : null;
    // Only convert back the delays she changed, so untouched values keep their exact day count
    if (p.includesCorrection && weeks !== String(toWeeks(p.correctionDelayDays) ?? "")) {
      const w = num(weeks);
      patch.correctionDelayDays = w == null ? null : w * 7;
    }
    if (months !== String(toMonths(p.renewalDelayDays) ?? "")) {
      const m = num(months);
      patch.renewalDelayDays = m == null ? null : Math.round(m * DAYS_PER_MONTH);
    }
    await repository.updatePrestation(p.id, patch);
    toast.success("Prestation enregistrée");
    onDone();
  }

  return (
    <form
      className="grid gap-4"
      onSubmit={(e) => {
        e.preventDefault();
        if (valid) void save();
      }}
    >
      <div>
        <DialogTitle className="pr-8 font-heading text-2xl font-normal">{p.name}</DialogTitle>
        <DialogDescription className="mt-1">Les rappels déjà calculés suivront les nouveaux délais.</DialogDescription>
      </div>
      {p.includesCorrection && (
        <Field label="Retouche à faire après (semaines)" htmlFor="pf-weeks" hint="Si la retouche n'est pas faite 3 semaines après ce délai, la cliente reçoit un rappel. Vide = pas de rappel.">
          <Input id="pf-weeks" type="number" inputMode="numeric" min={0} value={weeks} onChange={(e) => setWeeks(e.target.value)} />
        </Field>
      )}
      <Field label="Rappel d'entretien après (mois)" htmlFor="pf-months" hint="Compté depuis la dernière séance sur la zone. Vide = pas de rappel.">
        <Input id="pf-months" type="number" inputMode="numeric" min={0} value={months} onChange={(e) => setMonths(e.target.value)} />
      </Field>
      {showPrice ? (
        <div className="grid grid-cols-2 gap-3 border-t border-zinc-100 pt-4">
          <Field label="Tarif habituel (€)" htmlFor="pf-min" hint="Pour les statistiques">
            <Input id="pf-min" type="number" inputMode="numeric" min={0} step={5} value={priceMin} onChange={(e) => setPriceMin(e.target.value)} />
          </Field>
          <Field label="Jusqu'à (€)" htmlFor="pf-max" hint="Si le prix varie">
            <Input id="pf-max" type="number" inputMode="numeric" min={0} step={5} placeholder="—" value={priceMax} onChange={(e) => setPriceMax(e.target.value)} />
          </Field>
        </div>
      ) : (
        <button type="button" onClick={() => setShowPrice(true)} className="justify-self-start text-sm text-zinc-500 underline hover:text-black">
          Modifier le tarif
        </button>
      )}
      <label className="flex cursor-pointer items-center justify-between gap-3 border-t border-zinc-100 pt-4 text-sm text-black">
        <span>
          Proposée dans « Nouvelle visite »
          <span className="block text-xs text-zinc-500">Désactivez si vous ne faites plus cette prestation.</span>
        </span>
        <Switch checked={active} onCheckedChange={setActive} />
      </label>
      <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
        <Button type="button" variant="secondary" onClick={onDone}>
          Annuler
        </Button>
        <Button type="submit" disabled={!valid}>
          Enregistrer
        </Button>
      </div>
    </form>
  );
}
