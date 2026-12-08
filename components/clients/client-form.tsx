"use client";

import * as React from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Checkbox } from "@/components/ui/checkbox";
import { Field } from "@/components/common";
import type { ClientInput } from "@/lib/data";
import type { Client } from "@/lib/types";

export const EMPTY_CLIENT: ClientInput = {
  firstName: "",
  lastName: "",
  email: null,
  phone: null,
  birthDate: null,
  notes: "",
  marketingConsent: true,
};

export function clientToInput(c: Client): ClientInput {
  const { firstName, lastName, email, phone, birthDate, notes, marketingConsent } = c;
  return { firstName, lastName, email, phone, birthDate, notes, marketingConsent };
}

export function ClientForm({
  initial = EMPTY_CLIENT,
  submitLabel,
  onSubmit,
  onCancel,
}: {
  initial?: ClientInput;
  submitLabel: string;
  onSubmit: (input: ClientInput) => Promise<void> | void;
  onCancel?: () => void;
}) {
  const [form, setForm] = React.useState<ClientInput>(initial);
  const [saving, setSaving] = React.useState(false);
  const set = <K extends keyof ClientInput>(k: K, v: ClientInput[K]) => setForm((f) => ({ ...f, [k]: v }));
  const emailInvalid = !!form.email && !/^\S+@\S+\.\S+$/.test(form.email);
  // Some imported clients only have a surname ("Mme Dupont"): one of the two is enough
  const valid = (form.firstName.trim() || form.lastName.trim()) && !emailInvalid;

  return (
    <form
      className="grid gap-4 sm:grid-cols-2"
      onSubmit={async (e) => {
        e.preventDefault();
        if (!valid) return;
        setSaving(true);
        try {
          await onSubmit(form);
        } finally {
          setSaving(false);
        }
      }}
    >
      <Field label="Prénom" htmlFor="cf-first">
        <Input id="cf-first" autoComplete="off" value={form.firstName} onChange={(e) => set("firstName", e.target.value)} />
      </Field>
      <Field label="Nom" htmlFor="cf-last">
        <Input id="cf-last" autoComplete="off" value={form.lastName} onChange={(e) => set("lastName", e.target.value)} />
      </Field>
      <Field label="Téléphone" htmlFor="cf-phone">
        <Input id="cf-phone" type="tel" placeholder="+33 6 12 34 56 78" value={form.phone ?? ""} onChange={(e) => set("phone", e.target.value || null)} />
      </Field>
      <Field label="E-mail" htmlFor="cf-email" hint={emailInvalid ? <span className="text-red-700">Adresse invalide</span> : undefined}>
        <Input id="cf-email" type="email" aria-invalid={emailInvalid} value={form.email ?? ""} onChange={(e) => set("email", e.target.value || null)} />
      </Field>
      <Field label="Date de naissance" htmlFor="cf-birth">
        <Input id="cf-birth" type="date" value={form.birthDate ?? ""} onChange={(e) => set("birthDate", e.target.value || null)} />
      </Field>
      <div className="flex items-end pb-2.5">
        <label className="flex cursor-pointer items-center gap-2 text-sm text-zinc-700">
          <Checkbox checked={form.marketingConsent} onCheckedChange={(v) => set("marketingConsent", v === true)} />
          Accepte de recevoir des e-mails / SMS
        </label>
      </div>
      <Field label="Notes" htmlFor="cf-notes" className="sm:col-span-2">
        <Textarea id="cf-notes" rows={3} value={form.notes} onChange={(e) => set("notes", e.target.value)} placeholder="Allergies, préférences…" />
      </Field>
      <div className="flex flex-col-reverse gap-2 sm:col-span-2 sm:flex-row sm:justify-end">
        {onCancel && (
          <Button type="button" variant="secondary" onClick={onCancel}>
            Annuler
          </Button>
        )}
        <Button type="submit" disabled={!valid || saving}>
          {submitLabel}
        </Button>
      </div>
    </form>
  );
}
