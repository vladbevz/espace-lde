"use client";

import * as React from "react";
import { Plus, Save, Send, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Switch } from "@/components/ui/switch";
import { Textarea } from "@/components/ui/textarea";
import { Field, Loading, PageHeader, Section, Tag } from "@/components/common";
import { EmailFrame } from "@/components/emails/email-frame";
import { repository } from "@/lib/data";
import type { CustomTemplateInput } from "@/lib/data/repository";
import { SettingsTabs } from "@/components/layout/settings-tabs";
import { useRepoQuery } from "@/hooks/use-repository";
import { composeEmail, SAMPLE_VARS } from "@/lib/emails";
import { REMINDER_TYPE_LABELS } from "@/lib/data/seed-templates";
import { ZONE_LABELS } from "@/lib/data/seed-prestations";
import { REMINDER_TYPE_DESCRIPTIONS } from "@/lib/format";
import type { CustomTemplate, EmailTemplate, Prestation, ReminderType, Settings } from "@/lib/types";
import { cn } from "@/lib/utils";

type BuiltInType = Exclude<ReminderType, "personnalise">;

const WHEN: Record<BuiltInType, string> = {
  merci_avis: "Le lendemain d'une retouche",
  correction_manquee: "Retouche pas faite à temps",
  renouvellement: "Quand l'entretien approche",
  anniversaire: "Le jour de son anniversaire",
};

type Selection = { kind: "builtin"; type: ReminderType } | { kind: "custom"; id: string } | { kind: "new"; key: number };

export function Emails() {
  const templates = useRepoQuery((r) => r.listTemplates());
  const custom = useRepoQuery((r) => r.listCustomTemplates());
  const prestations = useRepoQuery((r) => r.listPrestations());
  const settings = useRepoQuery((r) => r.getSettings());
  const [selected, setSelected] = React.useState<Selection>({ kind: "builtin", type: "merci_avis" });

  if (!templates || !custom || !prestations || !settings) return <Loading />;
  const builtIn = selected.kind === "builtin" ? templates.find((t) => t.type === selected.type) : undefined;
  const customSel = selected.kind === "custom" ? custom.find((t) => t.id === selected.id) : undefined;

  const tile = (active: boolean) =>
    cn(
      "flex w-full flex-col items-start gap-1.5 border p-3 text-left transition-colors",
      active ? "border-black bg-white" : "border-zinc-200 hover:border-zinc-400",
    );

  return (
    <>
      <PageHeader
        eyebrow="Paramètres"
        title="Modèles d'e-mails"
        description="Les e-mails qui partent tout seuls. Modifiez leur texte, ou créez les vôtres pour une prestation (par exemple des conseils de soin le lendemain)."
      />
      <SettingsTabs current="/emails" />
      <div className="grid grid-cols-[minmax(0,1fr)] gap-6 lg:grid-cols-[260px_minmax(0,1fr)]">
        <div className="grid h-fit content-start gap-4">
          <ul className="grid grid-cols-2 gap-2 lg:grid-cols-1">
            {templates
              .filter((t) => t.type !== "personnalise")
              .map((t) => (
                <li key={t.type}>
                  <button onClick={() => setSelected({ kind: "builtin", type: t.type })} className={tile(selected.kind === "builtin" && t.type === selected.type)}>
                    <span className="text-sm text-black">{REMINDER_TYPE_LABELS[t.type]}</span>
                    <span className="text-xs text-zinc-500">{WHEN[t.type as BuiltInType]}</span>
                  </button>
                </li>
              ))}
          </ul>

          <div className="grid gap-2">
            <p className="label-caps">Vos e-mails</p>
            {custom.length > 0 && (
              <ul className="grid grid-cols-2 gap-2 lg:grid-cols-1">
                {custom.map((t) => (
                  <li key={t.id}>
                    <button onClick={() => setSelected({ kind: "custom", id: t.id })} className={tile(selected.kind === "custom" && t.id === selected.id)}>
                      <span className="text-sm text-black">{t.name}</span>
                      <span className="text-xs text-zinc-500">
                        {targetLabel(t, prestations)} · {delayLabel(t.delayDays)}
                      </span>
                      {!t.active && <Tag>Désactivé</Tag>}
                    </button>
                  </li>
                ))}
              </ul>
            )}
            <Button variant="outline" className="h-11 w-full" onClick={() => setSelected({ kind: "new", key: Date.now() })}>
              <Plus />
              Nouvel e-mail
            </Button>
          </div>
        </div>

        {builtIn && <TemplateEditor key={builtIn.type} template={builtIn} settings={settings} />}
        {selected.kind === "new" && (
          <CustomEditor
            key={selected.key}
            prestations={prestations}
            settings={settings}
            onSaved={(t) => setSelected({ kind: "custom", id: t.id })}
            onDeleted={() => setSelected({ kind: "builtin", type: "merci_avis" })}
          />
        )}
        {customSel && (
          <CustomEditor
            key={customSel.id}
            template={customSel}
            prestations={prestations}
            settings={settings}
            onSaved={() => {}}
            onDeleted={() => setSelected({ kind: "builtin", type: "merci_avis" })}
          />
        )}
      </div>
    </>
  );
}

function delayLabel(days: number) {
  if (days === 0) return "le jour même";
  if (days === 1) return "le lendemain";
  return `${days} jours après`;
}

function targetLabel(t: Pick<CustomTemplate, "zone" | "prestationId">, prestations: Prestation[]) {
  if (t.prestationId) return prestations.find((p) => p.id === t.prestationId)?.name ?? "Prestation supprimée";
  return t.zone ? (ZONE_LABELS[t.zone] ?? t.zone) : "—";
}

/** Sends a test and reports the result, shared by both editors. */
async function runTest(send: () => Promise<void>, setBusy: (b: boolean) => void) {
  setBusy(true);
  try {
    await send();
    toast.success("E-mail de test envoyé", { description: "À votre propre adresse, avec des exemples à la place des vraies données." });
  } catch (e) {
    toast.error(e instanceof Error ? e.message : "Envoi impossible");
  } finally {
    setBusy(false);
  }
}

const VARIABLES_HINT = "Les mots entre accolades, comme {prenom}, {prestation} ou {lien_rdv}, sont remplacés automatiquement : regardez l'aperçu.";

function TemplateEditor({ template, settings }: { template: EmailTemplate; settings: Settings }) {
  const [subject, setSubject] = React.useState(template.subject);
  const [body, setBody] = React.useState(template.body);
  const [sending, setSending] = React.useState(false);
  const dirty = subject !== template.subject || body !== template.body;
  const preview = composeEmail({ subject, body }, SAMPLE_VARS(settings));

  return (
    <div className="grid min-w-0 gap-6 2xl:grid-cols-2">
      <Section className="flex min-w-0 flex-col gap-4">
        <div>
          <h2 className="font-heading text-2xl text-black">{REMINDER_TYPE_LABELS[template.type]}</h2>
          <p className="mt-1 text-sm text-zinc-600">{REMINDER_TYPE_DESCRIPTIONS[template.type]}</p>
        </div>

        <Field label="Objet" htmlFor="tpl-subject">
          <Input id="tpl-subject" value={subject} onChange={(e) => setSubject(e.target.value)} />
        </Field>
        <Field label="Message" htmlFor="tpl-body" hint={VARIABLES_HINT}>
          <Textarea id="tpl-body" rows={14} value={body} onChange={(e) => setBody(e.target.value)} className="font-sans text-sm leading-relaxed" />
        </Field>

        <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
          <Button variant="outline" disabled={sending} onClick={() => runTest(() => repository.sendTestEmail(template.type), setSending)}>
            <Send />
            Envoyer un test
          </Button>
          <Button
            disabled={!dirty}
            onClick={async () => {
              await repository.updateTemplate(template.type, { subject, body });
              toast.success("Modèle enregistré");
            }}
          >
            <Save />
            Enregistrer
          </Button>
        </div>
      </Section>

      <div className="min-w-0">
        <p className="label-caps mb-2">Aperçu (exemple : Camille)</p>
        <EmailFrame subject={preview.subject} body={preview.body} senderName={settings.senderName} to="camille.exemple@example.com" />
      </div>
    </div>
  );
}

const EMPTY: CustomTemplateInput = {
  name: "",
  zone: null,
  prestationId: null,
  delayDays: 1,
  subject: "",
  body: "Bonjour {prenom},\n\n\n\nAnastasiia — Lymar Dermo Esthetic",
  active: true,
};

const selectClass =
  "h-10 w-full min-w-0 border border-input bg-white px-3 text-base outline-none focus-visible:border-black md:text-sm";

function CustomEditor({
  template,
  prestations,
  settings,
  onSaved,
  onDeleted,
}: {
  template?: CustomTemplate;
  prestations: Prestation[];
  settings: Settings;
  onSaved: (t: CustomTemplate) => void;
  onDeleted: () => void;
}) {
  const initial: CustomTemplateInput = template
    ? { name: template.name, zone: template.zone, prestationId: template.prestationId, delayDays: template.delayDays, subject: template.subject, body: template.body, active: template.active }
    : EMPTY;
  const [draft, setDraft] = React.useState(initial);
  const [saved, setSaved] = React.useState(JSON.stringify(initial));
  const [sending, setSending] = React.useState(false);
  const [confirmDelete, setConfirmDelete] = React.useState(false);
  const update = (patch: Partial<CustomTemplateInput>) => setDraft((d) => ({ ...d, ...patch }));

  const target = draft.prestationId ? `presta:${draft.prestationId}` : draft.zone ? `zone:${draft.zone}` : "";
  const zones = [...new Set(prestations.filter((p) => p.active && p.zone && ZONE_LABELS[p.zone]).map((p) => p.zone!))];
  const active = prestations.filter((p) => p.active || p.id === draft.prestationId);
  const ready = draft.name.trim() !== "" && target !== "" && draft.subject.trim() !== "" && draft.body.trim() !== "";
  const dirty = JSON.stringify(draft) !== saved;

  const sampleName = draft.prestationId
    ? (prestations.find((p) => p.id === draft.prestationId)?.name ?? "")
    : (prestations.find((p) => p.zone === draft.zone)?.name ?? SAMPLE_VARS(settings).prestation);
  const preview = composeEmail(draft, { ...SAMPLE_VARS(settings), prestation: sampleName });

  async function save() {
    try {
      const t = await repository.saveCustomTemplate(template?.id ?? null, { ...draft, name: draft.name.trim() });
      setSaved(JSON.stringify(draft));
      toast.success(template ? "E-mail enregistré" : "E-mail créé", {
        description: draft.active ? "Il partira tout seul après les prochaines visites concernées." : undefined,
      });
      onSaved(t);
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Enregistrement impossible");
    }
  }

  async function remove() {
    if (template) await repository.deleteCustomTemplate(template.id);
    toast.success("E-mail supprimé");
    onDeleted();
  }

  return (
    <div className="grid min-w-0 gap-6 2xl:grid-cols-2">
      <Section className="flex min-w-0 flex-col gap-4">
        <h2 className="font-heading text-2xl text-black">{template ? template.name : "Nouvel e-mail"}</h2>

        <Field label="Nom (pour vous)" htmlFor="ct-name">
          <Input id="ct-name" placeholder="Soins après les lèvres" value={draft.name} onChange={(e) => update({ name: e.target.value })} />
        </Field>

        <Field label="Pour quelle prestation ?" htmlFor="ct-target">
          <select
            id="ct-target"
            className={selectClass}
            value={target}
            onChange={(e) => {
              const [kind, value] = e.target.value.split(":");
              update(kind === "zone" ? { zone: value, prestationId: null } : kind === "presta" ? { zone: null, prestationId: value } : { zone: null, prestationId: null });
            }}
          >
            <option value="">Choisir…</option>
            <optgroup label="Toute une zone">
              {zones.map((z) => (
                <option key={z} value={`zone:${z}`}>
                  {ZONE_LABELS[z]} — toutes les prestations
                </option>
              ))}
            </optgroup>
            <optgroup label="Une seule prestation">
              {active.map((p) => (
                <option key={p.id} value={`presta:${p.id}`}>
                  {p.name}
                </option>
              ))}
            </optgroup>
          </select>
        </Field>

        <Field label="Quand ?" htmlFor="ct-delay" hint="Compté depuis la date de la visite (séance ou retouche). 1 = le lendemain.">
          <div className="flex items-center gap-3">
            <Input
              id="ct-delay"
              type="number"
              inputMode="numeric"
              min={0}
              max={365}
              className="w-24"
              value={draft.delayDays}
              onChange={(e) => update({ delayDays: Math.min(365, Math.max(0, Math.round(Number(e.target.value) || 0))) })}
            />
            <span className="text-sm text-zinc-700">jour{draft.delayDays > 1 ? "s" : ""} après la visite</span>
          </div>
        </Field>

        <Field label="Objet" htmlFor="ct-subject">
          <Input id="ct-subject" placeholder="Vos lèvres : les bons gestes" value={draft.subject} onChange={(e) => update({ subject: e.target.value })} />
        </Field>
        <Field label="Message" htmlFor="ct-body" hint={VARIABLES_HINT}>
          <Textarea id="ct-body" rows={12} value={draft.body} onChange={(e) => update({ body: e.target.value })} className="font-sans text-sm leading-relaxed" />
        </Field>

        <label className="flex cursor-pointer items-center justify-between gap-3 border-t border-zinc-100 pt-4 text-sm text-black">
          <span>
            Envoi automatique
            <span className="block text-xs text-zinc-500">Pour les visites enregistrées à partir du jour de sa création.</span>
          </span>
          <Switch checked={draft.active} onCheckedChange={(v) => update({ active: v })} />
        </label>

        {confirmDelete ? (
          <div className="grid gap-3 border-t border-zinc-100 pt-4">
            <p className="text-sm text-black">Supprimer « {template?.name} » ? Il ne partira plus.</p>
            <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
              <Button variant="secondary" onClick={() => setConfirmDelete(false)}>
                Annuler
              </Button>
              <Button variant="destructive" onClick={remove}>
                Supprimer
              </Button>
            </div>
          </div>
        ) : (
          <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
            {template && (
              <Button variant="secondary" className="sm:mr-auto" onClick={() => setConfirmDelete(true)}>
                <Trash2 />
                Supprimer
              </Button>
            )}
            <Button variant="outline" disabled={sending || !draft.subject.trim() || !draft.body.trim()} onClick={() => runTest(() => repository.sendCustomTestEmail(draft), setSending)}>
              <Send />
              Envoyer un test
            </Button>
            <Button disabled={!ready || (!!template && !dirty)} onClick={save}>
              <Save />
              {template ? "Enregistrer" : "Créer l'e-mail"}
            </Button>
          </div>
        )}
      </Section>

      <div className="min-w-0">
        <p className="label-caps mb-2">Aperçu (exemple : Camille)</p>
        <EmailFrame subject={preview.subject} body={preview.body} senderName={settings.senderName} to="camille.exemple@example.com" />
      </div>
    </div>
  );
}
