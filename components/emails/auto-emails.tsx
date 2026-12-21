"use client";

import * as React from "react";
import { Plus, Save, Send, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Switch } from "@/components/ui/switch";
import { Textarea } from "@/components/ui/textarea";
import { Field, Loading, Section, Tag } from "@/components/common";
import { EmailFrame } from "@/components/emails/email-frame";
import { repository } from "@/lib/data";
import type { CustomTemplateInput } from "@/lib/data/repository";
import { useRepoQuery } from "@/hooks/use-repository";
import { Chips } from "@/components/visits/new-visit-dialog";
import { composeEmail, SAMPLE_VARS } from "@/lib/emails";
import { REMINDER_TYPE_LABELS } from "@/lib/data/seed-templates";
import { ZONE_LABELS } from "@/lib/data/seed-prestations";
import { REMINDER_TYPE_DESCRIPTIONS } from "@/lib/format";
import type {
  CustomTemplate,
  EmailTemplate,
  Prestation,
  ReminderType,
  Settings,
  TemplateVariant,
  VariantType,
} from "@/lib/types";
import { cn } from "@/lib/utils";

type BuiltInType = Exclude<ReminderType, "personnalise">;

const WHEN: Record<BuiltInType, string> = {
  merci_avis: "Le lendemain d'une retouche",
  correction_manquee: "Retouche pas faite à temps",
  renouvellement: "Quand l'entretien approche",
  anniversaire: "Le jour de son anniversaire",
};

type Selection =
  | { kind: "builtin"; type: ReminderType }
  | { kind: "custom"; id: string }
  | { kind: "new"; key: number };

/**
 * "E-mails automatiques" tab of Campagnes: the 4 built-in e-mails (with their own text per service or zone)
 * and the automatic e-mails she adds herself. List on the left (top on a phone), editor beside it.
 */
export function AutoEmails() {
  const templates = useRepoQuery((r) => r.listTemplates());
  const custom = useRepoQuery((r) => r.listCustomTemplates());
  const variants = useRepoQuery((r) => r.listTemplateVariants());
  const prestations = useRepoQuery((r) => r.listPrestations());
  const settings = useRepoQuery((r) => r.getSettings());
  const [selected, setSelectedState] = React.useState<Selection>({
    kind: "builtin",
    type: "merci_avis",
  });
  const editorRef = React.useRef<HTMLDivElement>(null);
  /** On a phone the editor sits under the list: bring it into view. */
  const setSelected = (s: Selection, scroll = true) => {
    setSelectedState(s);
    if (scroll && window.matchMedia("(max-width: 1023px)").matches)
      requestAnimationFrame(() =>
        editorRef.current?.scrollIntoView({
          behavior: "smooth",
          block: "start",
        }),
      );
  };

  if (!templates || !custom || !variants || !prestations || !settings)
    return <Loading />;
  const builtIn =
    selected.kind === "builtin"
      ? templates.find((t) => t.type === selected.type)
      : undefined;
  const customSel =
    selected.kind === "custom"
      ? custom.find((t) => t.id === selected.id)
      : undefined;

  const tile = (active: boolean) =>
    cn(
      "flex w-full flex-col items-start gap-1.5 border p-3 text-left transition-colors",
      active
        ? "border-black bg-white"
        : "border-zinc-200 hover:border-zinc-400",
    );

  return (
    <>
      <p className="mb-6 max-w-2xl text-sm text-zinc-600">
        Touchez un e-mail pour modifier son texte — vous pouvez en écrire un
        différent pour chaque prestation — ou créez le vôtre.
      </p>
      <div className="grid grid-cols-[minmax(0,1fr)] gap-6 lg:grid-cols-[260px_minmax(0,1fr)]">
        <div className="grid h-fit content-start gap-4">
          <ul className="grid grid-cols-2 gap-2 lg:grid-cols-1">
            {templates
              .filter((t) => t.type !== "personnalise")
              .map((t) => (
                <li key={t.type}>
                  <button
                    onClick={() =>
                      setSelected({ kind: "builtin", type: t.type })
                    }
                    className={tile(
                      selected.kind === "builtin" && t.type === selected.type,
                    )}
                  >
                    <span className="text-sm text-black">
                      {REMINDER_TYPE_LABELS[t.type]}
                    </span>
                    <span className="text-xs text-zinc-500">
                      {WHEN[t.type as BuiltInType]}
                    </span>
                    {variantCount(variants, t.type) > 0 && (
                      <span className="text-xs text-zinc-600">
                        + {variantCount(variants, t.type)} texte
                        {variantCount(variants, t.type) > 1 ? "s" : ""} par
                        prestation
                      </span>
                    )}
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
                    <button
                      onClick={() => setSelected({ kind: "custom", id: t.id })}
                      className={tile(
                        selected.kind === "custom" && t.id === selected.id,
                      )}
                    >
                      <span className="text-sm text-black">{t.name}</span>
                      <span className="text-xs text-zinc-500">
                        {targetLabel(t, prestations)} ·{" "}
                        {delayLabel(t.delayDays)}
                      </span>
                      {!t.active && <Tag>Désactivé</Tag>}
                    </button>
                  </li>
                ))}
              </ul>
            )}
            <Button
              variant="outline"
              className="h-11 w-full"
              onClick={() => setSelected({ kind: "new", key: Date.now() })}
            >
              <Plus />
              Nouvel e-mail
            </Button>
          </div>
        </div>

        <div ref={editorRef} className="min-w-0 scroll-mt-4">
          {builtIn && (
            <TemplateEditor
              key={builtIn.type}
              template={builtIn}
              settings={settings}
              prestations={prestations}
              variants={variants}
            />
          )}
          {selected.kind === "new" && (
            <CustomEditor
              key={selected.key}
              prestations={prestations}
              settings={settings}
              onSaved={(t) => setSelected({ kind: "custom", id: t.id }, false)}
              onDeleted={() =>
                setSelected({ kind: "builtin", type: "merci_avis" }, false)
              }
            />
          )}
          {customSel && (
            <CustomEditor
              key={customSel.id}
              template={customSel}
              prestations={prestations}
              settings={settings}
              onSaved={() => {}}
              onDeleted={() =>
                setSelected({ kind: "builtin", type: "merci_avis" }, false)
              }
            />
          )}
        </div>
      </div>
    </>
  );
}

const variantCount = (variants: TemplateVariant[], type: ReminderType) =>
  variants.filter((v) => v.type === type).length;

function delayLabel(days: number) {
  if (days === 0) return "le jour même";
  if (days === 1) return "le lendemain";
  return `${days} jours après`;
}

function targetLabel(
  t: Pick<CustomTemplate, "zone" | "prestationId">,
  prestations: Prestation[],
) {
  if (t.prestationId)
    return (
      prestations.find((p) => p.id === t.prestationId)?.name ??
      "Prestation supprimée"
    );
  return t.zone ? (ZONE_LABELS[t.zone] ?? t.zone) : "—";
}

/** Sends a test and reports the result, shared by both editors. */
async function runTest(
  send: () => Promise<void>,
  setBusy: (b: boolean) => void,
) {
  setBusy(true);
  try {
    await send();
    toast.success("E-mail de test envoyé", {
      description:
        "À votre propre adresse, avec des exemples à la place des vraies données.",
    });
  } catch (e) {
    toast.error(e instanceof Error ? e.message : "Envoi impossible");
  } finally {
    setBusy(false);
  }
}

const VARIABLES_HINT =
  "Les mots entre accolades, comme {prenom}, {prestation} ou {lien_rdv}, sont remplacés automatiquement : regardez l'aperçu.";

type Target = Pick<CustomTemplate, "zone" | "prestationId">;

const targetValue = (t: Target) =>
  t.prestationId ? `presta:${t.prestationId}` : t.zone ? `zone:${t.zone}` : "";

/** Zone or service picker, shared by her own e-mails and the per-service texts. */
function TargetSelect({
  id,
  prestations,
  value,
  keep,
  taken = [],
  onChange,
}: {
  id: string;
  prestations: Prestation[];
  value: string;
  /** A service kept in the list even when switched off (the one already chosen). */
  keep?: string | null;
  /** Targets that already have their own text. */
  taken?: string[];
  onChange: (t: Target) => void;
}) {
  const zones = [
    ...new Set(
      prestations
        .filter((p) => p.active && p.zone && ZONE_LABELS[p.zone])
        .map((p) => p.zone!),
    ),
  ];
  const services = prestations.filter((p) => p.active || p.id === keep);
  const free = (v: string) => v === value || !taken.includes(v);
  return (
    <select
      id={id}
      className={selectClass}
      value={value}
      onChange={(e) => {
        const [kind, v] = e.target.value.split(":");
        onChange(
          kind === "zone"
            ? { zone: v, prestationId: null }
            : kind === "presta"
              ? { zone: null, prestationId: v }
              : { zone: null, prestationId: null },
        );
      }}
    >
      <option value="">Choisir…</option>
      <optgroup label="Toute une zone">
        {zones
          .filter((z) => free(`zone:${z}`))
          .map((z) => (
            <option key={z} value={`zone:${z}`}>
              {ZONE_LABELS[z]} — toutes les prestations
            </option>
          ))}
      </optgroup>
      <optgroup label="Une seule prestation">
        {services
          .filter((p) => free(`presta:${p.id}`))
          .map((p) => (
            <option key={p.id} value={`presta:${p.id}`}>
              {p.name}
            </option>
          ))}
      </optgroup>
    </select>
  );
}

/** Service name used in previews and tests, so the example reads like the real e-mail. */
function sampleService(
  t: Target,
  prestations: Prestation[],
  settings: Settings,
) {
  if (t.prestationId)
    return prestations.find((p) => p.id === t.prestationId)?.name ?? "";
  if (t.zone)
    return (
      prestations.find((p) => p.zone === t.zone)?.name ??
      SAMPLE_VARS(settings).prestation
    );
  return SAMPLE_VARS(settings).prestation;
}

/** "general", a variant id, or "new" while she writes a text for another service. */
type TextChoice = string;

function TemplateEditor({
  template,
  settings,
  prestations,
  variants,
}: {
  template: EmailTemplate;
  settings: Settings;
  prestations: Prestation[];
  variants: TemplateVariant[];
}) {
  const perService =
    template.type !== "anniversaire" && template.type !== "personnalise";
  const own = variants.filter((v) => v.type === template.type);
  const [choice, setChoice] = React.useState<TextChoice>("general");
  const variant = own.find((v) => v.id === choice);
  const current =
    choice === "general" || choice === "new" || variant ? choice : "general"; // deleted elsewhere → general

  const options = [
    { value: "general", label: "Texte général" },
    ...own.map((v) => ({ value: v.id, label: targetLabel(v, prestations) })),
    { value: "new", label: "+ Pour une prestation" },
  ];

  return (
    <div className="grid min-w-0 gap-6 2xl:grid-cols-2">
      <Section className="flex min-w-0 flex-col gap-4">
        <div>
          <h2 className="font-heading text-2xl text-black">
            {REMINDER_TYPE_LABELS[template.type]}
          </h2>
          <p className="mt-1 text-sm text-zinc-600">
            {REMINDER_TYPE_DESCRIPTIONS[template.type]}
          </p>
        </div>

        {perService && (
          <div className="grid gap-2">
            <p className="label-caps">Quel texte ?</p>
            <Chips options={options} value={current} onChange={setChoice} />
            <p className="text-xs text-zinc-600">
              {current === "general"
                ? own.length > 0
                  ? "Envoyé pour toutes les autres prestations."
                  : "Envoyé pour toutes les prestations. Ajoutez un texte différent pour une zone ou une prestation si vous le souhaitez."
                : "Envoyé à la place du texte général pour cette zone ou cette prestation."}
            </p>
          </div>
        )}

        <TextPane
          key={current}
          template={template}
          variant={
            current === "general" || current === "new"
              ? undefined
              : (variant ?? undefined)
          }
          isNew={current === "new"}
          taken={own.map(targetValue)}
          prestations={prestations}
          settings={settings}
          onCreated={(id) => setChoice(id)}
          onDeleted={() => setChoice("general")}
        />
      </Section>
    </div>
  );
}

/** Subject and message of one text (general or per service), with its preview, test and save. */
function TextPane({
  template,
  variant,
  isNew,
  taken,
  prestations,
  settings,
  onCreated,
  onDeleted,
}: {
  template: EmailTemplate;
  variant?: TemplateVariant;
  isNew: boolean;
  taken: string[];
  prestations: Prestation[];
  settings: Settings;
  onCreated: (id: string) => void;
  onDeleted: () => void;
}) {
  const source = variant ?? template; // a new text starts from the general one
  const [subject, setSubject] = React.useState(source.subject);
  const [body, setBody] = React.useState(source.body);
  const [target, setTarget] = React.useState<Target>(
    variant
      ? { zone: variant.zone, prestationId: variant.prestationId }
      : { zone: null, prestationId: null },
  );
  const [sending, setSending] = React.useState(false);
  const [confirmDelete, setConfirmDelete] = React.useState(false);
  const dirty = isNew || subject !== source.subject || body !== source.body;
  const ready =
    subject.trim() !== "" &&
    body.trim() !== "" &&
    (!isNew || targetValue(target) !== "");
  const service = sampleService(target, prestations, settings);
  const preview = composeEmail(
    { subject, body },
    { ...SAMPLE_VARS(settings), prestation: service },
  );

  async function save() {
    try {
      if (!variant && !isNew) {
        await repository.updateTemplate(template.type, { subject, body });
      } else {
        const saved = await repository.saveTemplateVariant(
          variant?.id ?? null,
          {
            type: template.type as VariantType,
            zone: target.zone,
            prestationId: target.prestationId,
            subject,
            body,
          },
        );
        if (isNew) onCreated(saved.id);
      }
      toast.success("Texte enregistré");
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Enregistrement impossible");
    }
  }

  async function remove() {
    if (!variant) return;
    try {
      await repository.deleteTemplateVariant(variant.id);
      toast.success("Texte supprimé", {
        description: "Le texte général sera envoyé à la place.",
      });
      onDeleted();
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Suppression impossible");
    }
  }

  return (
    <>
      {isNew && (
        <Field label="Pour quelle prestation ?" htmlFor="tv-target">
          <TargetSelect
            id="tv-target"
            prestations={prestations}
            value={targetValue(target)}
            taken={taken}
            onChange={setTarget}
          />
        </Field>
      )}

      <Field label="Objet" htmlFor="tpl-subject">
        <Input
          id="tpl-subject"
          value={subject}
          onChange={(e) => setSubject(e.target.value)}
        />
      </Field>
      <Field label="Message" htmlFor="tpl-body" hint={VARIABLES_HINT}>
        <Textarea
          id="tpl-body"
          rows={14}
          value={body}
          onChange={(e) => setBody(e.target.value)}
          className="font-sans text-sm leading-relaxed"
        />
      </Field>

      {confirmDelete ? (
        <div className="grid gap-3 border-t border-zinc-100 pt-4">
          <p className="text-sm text-black">
            Supprimer le texte pour « {targetLabel(target, prestations)} » ? Le
            texte général sera envoyé à la place.
          </p>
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
          {variant && (
            <Button
              variant="secondary"
              className="sm:mr-auto"
              onClick={() => setConfirmDelete(true)}
            >
              <Trash2 />
              Supprimer
            </Button>
          )}
          <Button
            variant="outline"
            disabled={sending || !subject.trim() || !body.trim()}
            onClick={() =>
              runTest(
                () =>
                  repository.sendCustomTestEmail({
                    subject,
                    body,
                    prestation: service,
                  }),
                setSending,
              )
            }
          >
            <Send />
            Envoyer un test
          </Button>
          <Button disabled={!ready || !dirty} onClick={save}>
            <Save />
            Enregistrer
          </Button>
        </div>
      )}

      <div className="min-w-0 border-t border-zinc-100 pt-4">
        <p className="label-caps mb-2">
          Aperçu (exemple : Camille{service ? `, ${service}` : ""})
        </p>
        <EmailFrame
          subject={preview.subject}
          body={preview.body}
          senderName={settings.senderName}
          to="camille.exemple@example.com"
        />
      </div>
    </>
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
    ? {
        name: template.name,
        zone: template.zone,
        prestationId: template.prestationId,
        delayDays: template.delayDays,
        subject: template.subject,
        body: template.body,
        active: template.active,
      }
    : EMPTY;
  const [draft, setDraft] = React.useState(initial);
  const [saved, setSaved] = React.useState(JSON.stringify(initial));
  const [sending, setSending] = React.useState(false);
  const [confirmDelete, setConfirmDelete] = React.useState(false);
  const update = (patch: Partial<CustomTemplateInput>) =>
    setDraft((d) => ({ ...d, ...patch }));

  const target = targetValue(draft);
  const ready =
    draft.name.trim() !== "" &&
    target !== "" &&
    draft.subject.trim() !== "" &&
    draft.body.trim() !== "";
  const dirty = JSON.stringify(draft) !== saved;

  const sampleName = sampleService(draft, prestations, settings);
  const preview = composeEmail(draft, {
    ...SAMPLE_VARS(settings),
    prestation: sampleName,
  });

  async function save() {
    try {
      const t = await repository.saveCustomTemplate(template?.id ?? null, {
        ...draft,
        name: draft.name.trim(),
      });
      setSaved(JSON.stringify(draft));
      toast.success(template ? "E-mail enregistré" : "E-mail créé", {
        description: draft.active
          ? "Il partira tout seul après les prochaines visites concernées."
          : undefined,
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
        <h2 className="font-heading text-2xl text-black">
          {template ? template.name : "Nouvel e-mail"}
        </h2>

        <Field label="Nom (pour vous)" htmlFor="ct-name">
          <Input
            id="ct-name"
            placeholder="Soins après les lèvres"
            value={draft.name}
            onChange={(e) => update({ name: e.target.value })}
          />
        </Field>

        <Field label="Pour quelle prestation ?" htmlFor="ct-target">
          <TargetSelect
            id="ct-target"
            prestations={prestations}
            value={target}
            keep={draft.prestationId}
            onChange={update}
          />
        </Field>

        <Field
          label="Quand ?"
          htmlFor="ct-delay"
          hint="Compté depuis la date de la visite (séance ou retouche). 1 = le lendemain."
        >
          <div className="flex items-center gap-3">
            <Input
              id="ct-delay"
              type="number"
              inputMode="numeric"
              min={0}
              max={365}
              className="w-24"
              value={draft.delayDays}
              onChange={(e) =>
                update({
                  delayDays: Math.min(
                    365,
                    Math.max(0, Math.round(Number(e.target.value) || 0)),
                  ),
                })
              }
            />
            <span className="text-sm text-zinc-700">
              jour{draft.delayDays > 1 ? "s" : ""} après la visite
            </span>
          </div>
        </Field>

        <Field label="Objet" htmlFor="ct-subject">
          <Input
            id="ct-subject"
            placeholder="Vos lèvres : les bons gestes"
            value={draft.subject}
            onChange={(e) => update({ subject: e.target.value })}
          />
        </Field>
        <Field label="Message" htmlFor="ct-body" hint={VARIABLES_HINT}>
          <Textarea
            id="ct-body"
            rows={12}
            value={draft.body}
            onChange={(e) => update({ body: e.target.value })}
            className="font-sans text-sm leading-relaxed"
          />
        </Field>

        <label className="flex cursor-pointer items-center justify-between gap-3 border-t border-zinc-100 pt-4 text-sm text-black">
          <span>
            Envoi automatique
            <span className="block text-xs text-zinc-500">
              Pour les visites enregistrées à partir du jour de sa création.
            </span>
          </span>
          <Switch
            checked={draft.active}
            onCheckedChange={(v) => update({ active: v })}
          />
        </label>

        {confirmDelete ? (
          <div className="grid gap-3 border-t border-zinc-100 pt-4">
            <p className="text-sm text-black">
              Supprimer « {template?.name} » ? Il ne partira plus.
            </p>
            <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
              <Button
                variant="secondary"
                onClick={() => setConfirmDelete(false)}
              >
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
              <Button
                variant="secondary"
                className="sm:mr-auto"
                onClick={() => setConfirmDelete(true)}
              >
                <Trash2 />
                Supprimer
              </Button>
            )}
            <Button
              variant="outline"
              disabled={sending || !draft.subject.trim() || !draft.body.trim()}
              onClick={() =>
                runTest(() => repository.sendCustomTestEmail({ ...draft, prestation: sampleName }), setSending)
              }
            >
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
        <EmailFrame
          subject={preview.subject}
          body={preview.body}
          senderName={settings.senderName}
          to="camille.exemple@example.com"
        />
      </div>
    </div>
  );
}
