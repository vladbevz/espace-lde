"use client";

import * as React from "react";
import { Save, Send } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Field, Loading, PageHeader, Section } from "@/components/common";
import { EmailFrame } from "@/components/emails/email-frame";
import { repository } from "@/lib/data";
import { SettingsTabs } from "@/components/layout/settings-tabs";
import { useRepoQuery } from "@/hooks/use-repository";
import { composeEmail, SAMPLE_VARS } from "@/lib/emails";
import { REMINDER_TYPE_LABELS } from "@/lib/data/seed-templates";
import { REMINDER_TYPE_DESCRIPTIONS } from "@/lib/format";
import type { EmailTemplate, ReminderType, Settings } from "@/lib/types";
import { cn } from "@/lib/utils";

const WHEN: Record<ReminderType, string> = {
  merci_avis: "Le lendemain d'une retouche",
  correction_manquee: "Retouche pas faite à temps",
  renouvellement: "Quand l'entretien approche",
  anniversaire: "Le jour de son anniversaire",
};

export function Emails() {
  const templates = useRepoQuery((r) => r.listTemplates());
  const settings = useRepoQuery((r) => r.getSettings());
  const [selected, setSelected] = React.useState<ReminderType>("merci_avis");

  if (!templates || !settings) return <Loading />;
  const template = templates.find((t) => t.type === selected)!;

  return (
    <>
      <PageHeader
        eyebrow="Paramètres"
        title="Modèles d'e-mails"
        description="Le texte de chaque e-mail automatique. Modifiez-le si vous le souhaitez : l'aperçu montre ce que recevra la cliente."
      />
      <SettingsTabs current="/emails" />
      <div className="grid grid-cols-[minmax(0,1fr)] gap-6 lg:grid-cols-[260px_minmax(0,1fr)]">
        <ul className="grid h-fit grid-cols-2 content-start gap-2 lg:grid-cols-1">
          {templates.map((t) => (
            <li key={t.type}>
              <button
                onClick={() => setSelected(t.type)}
                className={cn(
                  "flex w-full flex-col items-start gap-1.5 border p-3 text-left transition-colors",
                  t.type === selected ? "border-black bg-white" : "border-zinc-200 hover:border-zinc-400",
                )}
              >
                <span className="flex items-center gap-1.5 text-sm text-black">
                  {REMINDER_TYPE_LABELS[t.type]}
                </span>
                <span className="text-xs text-zinc-500">{WHEN[t.type]}</span>
              </button>
            </li>
          ))}
        </ul>
        <TemplateEditor key={template.type} template={template} settings={settings} />
      </div>
    </>
  );
}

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
          <p className="mt-1 text-xs text-zinc-500">{REMINDER_TYPE_DESCRIPTIONS[template.type]}</p>
        </div>

        <Field label="Objet" htmlFor="tpl-subject">
          <Input
            id="tpl-subject"
            value={subject}
            onChange={(e) => setSubject(e.target.value)}
          />
        </Field>
        <Field
          label="Message"
          htmlFor="tpl-body"
          hint="Les mots entre accolades, comme {prenom} ou {lien_rdv}, sont remplacés automatiquement : regardez l'aperçu."
        >
          <Textarea
            id="tpl-body"
            rows={14}
            value={body}
            onChange={(e) => setBody(e.target.value)}
            className="font-sans text-sm leading-relaxed"
          />
        </Field>

        <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
          <Button
            variant="outline"
            disabled={sending}
            onClick={async () => {
              setSending(true);
              try {
                await repository.sendTestEmail(template.type);
                toast.success("E-mail de test envoyé", { description: "À votre propre adresse, avec des exemples à la place des vraies données." });
              } catch (e) {
                toast.error(e instanceof Error ? e.message : "Envoi impossible");
              } finally {
                setSending(false);
              }
            }}
          >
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
