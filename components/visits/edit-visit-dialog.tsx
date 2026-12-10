"use client";

import * as React from "react";
import { Check, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Field, NativeSelect } from "@/components/common";
import { Chips } from "@/components/visits/new-visit-dialog";
import { repository } from "@/lib/data";
import { useRepoQuery, useToday } from "@/hooks/use-repository";
import { CATEGORY_LABELS, CATEGORY_ORDER } from "@/lib/data/seed-prestations";
import { formatDate, VISIT_TYPE_LABELS } from "@/lib/format";
import type { Prestation, Visit, VisitType } from "@/lib/types";

const TYPES: VisitType[] = ["procedure", "correction", "entretien", "soin", "consultation"];

/** Fix a visit entered by mistake: change any field, or delete it after a confirmation. */
export function EditVisitDialog({ visit, onClose }: { visit: Visit | null; onClose: () => void }) {
  return (
    <Dialog open={visit !== null} onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="max-h-[92dvh] overflow-y-auto p-5 sm:max-w-md sm:p-6">
        <DialogTitle className="font-heading text-2xl font-normal">Modifier la visite</DialogTitle>
        <DialogDescription className="sr-only">Date, prestation, type et note de la visite</DialogDescription>
        {visit && <EditVisitForm key={visit.id} visit={visit} onClose={onClose} />}
      </DialogContent>
    </Dialog>
  );
}

function EditVisitForm({ visit, onClose }: { visit: Visit; onClose: () => void }) {
  const today = useToday();
  const prestations = useRepoQuery((r) => r.listPrestations());
  const [date, setDate] = React.useState(visit.date);
  const [prestationId, setPrestationId] = React.useState(visit.prestationId);
  const [type, setType] = React.useState<VisitType>(visit.type);
  const [price, setPrice] = React.useState(visit.price);
  const [notes, setNotes] = React.useState(visit.notes);
  // Price stays hidden unless she asks for it (the client may be looking at the screen).
  const [showPrice, setShowPrice] = React.useState(false);
  const [confirmDelete, setConfirmDelete] = React.useState(false);
  const [saving, setSaving] = React.useState(false);

  if (!prestations) return null;
  const byId = new Map(prestations.map((p) => [p.id, p]));
  // Inactive services stay selectable only if this visit already uses one
  const options = prestations.filter((p) => p.active || p.id === visit.prestationId);
  const dirty =
    date !== visit.date || prestationId !== visit.prestationId || type !== visit.type || price !== visit.price || notes !== visit.notes;

  function changeType(t: VisitType) {
    setType(t);
    if (t === "correction") setPrice(0);
    else if (price === 0) setPrice(byId.get(prestationId)?.priceMin ?? 0);
  }

  async function save() {
    setSaving(true);
    try {
      await repository.updateVisit(visit.id, { date, prestationId, type, price, notes: notes.trim() });
      toast.success("Visite modifiée");
      onClose();
    } finally {
      setSaving(false);
    }
  }

  async function remove() {
    await repository.deleteVisit(visit.id);
    toast.success("Visite supprimée");
    onClose();
  }

  if (confirmDelete) {
    const p = byId.get(visit.prestationId);
    return (
      <div className="grid gap-5">
        <p className="text-sm text-zinc-700">
          Supprimer la visite du <span className="text-black">{formatDate(visit.date)}</span>
          {p && <> ({p.name})</>} ? Les rappels liés à cette visite disparaîtront aussi.
        </p>
        <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
          <Button variant="secondary" className="h-12" onClick={() => setConfirmDelete(false)}>
            Annuler
          </Button>
          <Button variant="destructive" className="h-12" onClick={remove}>
            <Trash2 />
            Supprimer la visite
          </Button>
        </div>
      </div>
    );
  }

  return (
    <div className="grid gap-5">
      <Field label="Date" htmlFor="ev-date">
        <Input id="ev-date" type="date" className="h-12 text-base" value={date} max={today} onChange={(e) => setDate(e.target.value || visit.date)} />
      </Field>

      <Field label="Prestation" htmlFor="ev-presta">
        <NativeSelect id="ev-presta" className="[&_select]:h-12" value={prestationId} onChange={(e) => setPrestationId(e.target.value)}>
          {CATEGORY_ORDER.map((cat) => {
            const list = options.filter((p: Prestation) => p.category === cat);
            if (list.length === 0) return null;
            return (
              <optgroup key={cat} label={CATEGORY_LABELS[cat]}>
                {list.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.name}
                  </option>
                ))}
              </optgroup>
            );
          })}
        </NativeSelect>
      </Field>

      <div className="grid gap-2">
        <p className="label-caps text-[10px]">Type</p>
        <Chips value={type} onChange={changeType} options={TYPES.map((t) => ({ value: t, label: VISIT_TYPE_LABELS[t] }))} />
      </div>

      <Field label="Note" htmlFor="ev-notes">
        <Input id="ev-notes" className="h-12 text-base" value={notes} placeholder="Pigment, technique…" onChange={(e) => setNotes(e.target.value)} />
      </Field>

      {showPrice ? (
        <Field label="Prix (€)" htmlFor="ev-price">
          <Input
            id="ev-price"
            type="number"
            inputMode="numeric"
            min={0}
            step={5}
            className="h-12 text-base"
            value={price}
            onChange={(e) => setPrice(Math.max(0, Number(e.target.value) || 0))}
          />
        </Field>
      ) : (
        <button type="button" onClick={() => setShowPrice(true)} className="justify-self-start text-sm text-zinc-500 underline hover:text-black">
          Modifier le prix
        </button>
      )}

      <div className="grid gap-3 pt-1">
        <Button className="h-12 w-full" disabled={!dirty || saving} onClick={save}>
          <Check />
          Enregistrer
        </Button>
        <button
          type="button"
          onClick={() => setConfirmDelete(true)}
          className="inline-flex items-center justify-center gap-1.5 py-2 text-xs uppercase tracking-widest text-zinc-500 hover:text-red-700"
        >
          <Trash2 className="size-3.5" />
          Supprimer cette visite
        </button>
      </div>
    </div>
  );
}
