"use client";

import * as React from "react";
import { Download, RotateCcw, Save } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog";
import { Field, Loading, PageHeader, Section, SectionTitle } from "@/components/common";
import { repository } from "@/lib/data";
import { SettingsTabs } from "@/components/layout/settings-tabs";
import { useRepoQuery, useToday } from "@/hooks/use-repository";
import { bundleToFiles, makeZip } from "@/lib/export";
import type { Settings as SettingsT } from "@/lib/types";

export function Settings() {
  const settings = useRepoQuery((r) => r.getSettings());
  if (!settings) return <Loading />;
  return (
    <>
      <PageHeader eyebrow="Configuration" title="Paramètres" />
      <SettingsTabs current="/parametres" />
      <div className="grid max-w-3xl gap-6">
        <SettingsForm key={JSON.stringify(settings)} settings={settings} />
        <DataSection />
      </div>
    </>
  );
}

function SettingsForm({ settings }: { settings: SettingsT }) {
  const [form, setForm] = React.useState(settings);
  const dirty = JSON.stringify(form) !== JSON.stringify(settings);
  const urlOk = (u: string) => /^https?:\/\/\S+$/.test(u);
  const valid = urlOk(form.googleReviewUrl) && urlOk(form.bookingUrl) && form.senderName.trim();

  return (
    <Section>
      <SectionTitle>E-mails</SectionTitle>
      <form
        className="grid gap-4"
        onSubmit={async (e) => {
          e.preventDefault();
          if (!valid) return;
          await repository.updateSettings(form);
          toast.success("Paramètres enregistrés");
        }}
      >
        <Field label="Lien avis Google" htmlFor="s-review" hint="Utilisé par la variable {lien_avis}.">
          <Input id="s-review" type="url" value={form.googleReviewUrl} onChange={(e) => setForm({ ...form, googleReviewUrl: e.target.value })} />
        </Field>
        <Field label="Lien de réservation (Planity)" htmlFor="s-booking" hint="Utilisé par la variable {lien_rdv}.">
          <Input id="s-booking" type="url" value={form.bookingUrl} onChange={(e) => setForm({ ...form, bookingUrl: e.target.value })} />
        </Field>
        <Field label="Nom de l'expéditeur" htmlFor="s-sender">
          <Input id="s-sender" value={form.senderName} onChange={(e) => setForm({ ...form, senderName: e.target.value })} />
        </Field>
        <div className="flex justify-end">
          <Button type="submit" disabled={!dirty || !valid}>
            <Save />
            Enregistrer
          </Button>
        </div>
      </form>
    </Section>
  );
}

function DataSection() {
  const today = useToday();
  const [confirm, setConfirm] = React.useState(false);

  async function exportAll() {
    const bundle = await repository.exportAll();
    const zip = makeZip(bundleToFiles(bundle));
    const url = URL.createObjectURL(new Blob([zip.buffer as ArrayBuffer], { type: "application/zip" }));
    const a = document.createElement("a");
    a.href = url;
    a.download = `lymar-espace-export-${today}.zip`;
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
    toast.success("Export téléchargé", { description: "clientes, visites, prestations, rappels, e-mails (CSV)" });
  }

  return (
    <Section>
      <SectionTitle>Données</SectionTitle>
      <div className="flex flex-col gap-4">
        <div className="flex flex-col gap-3 border-b border-zinc-100 pb-4 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <p className="text-sm text-black">Exporter toutes les données</p>
            <p className="text-xs text-zinc-500">Une archive ZIP de fichiers CSV (séparateur « ; », compatible Excel).</p>
          </div>
          <Button variant="outline" onClick={exportAll}>
            <Download />
            Exporter (CSV)
          </Button>
        </div>
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <p className="text-sm text-black">Effacer toutes les données</p>
            <p className="text-xs text-zinc-500">Supprime clientes, visites et historique de ce navigateur. Exportez-les d&apos;abord.</p>
          </div>
          <Button variant="destructive" onClick={() => setConfirm(true)}>
            <RotateCcw />
            Tout effacer
          </Button>
        </div>
      </div>

      <Dialog open={confirm} onOpenChange={setConfirm}>
        <DialogContent className="p-5 sm:max-w-md sm:p-6">
          <DialogTitle className="font-heading text-2xl font-normal">Tout effacer ?</DialogTitle>
          <DialogDescription>Toutes les clientes, visites et modifications enregistrées dans ce navigateur seront définitivement perdues.</DialogDescription>
          <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
            <Button variant="secondary" onClick={() => setConfirm(false)}>
              Annuler
            </Button>
            <Button
              variant="destructive"
              onClick={async () => {
                await repository.resetData();
                setConfirm(false);
                toast.success("Toutes les données ont été effacées");
              }}
            >
              <RotateCcw />
              Effacer définitivement
            </Button>
          </div>
        </DialogContent>
      </Dialog>
    </Section>
  );
}
