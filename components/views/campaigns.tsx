"use client";

import * as React from "react";
import { ArrowLeft, Check, Megaphone, Plus, Send, X } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { EmptyState, Field, Loading, PageHeader, Tag, type Tone } from "@/components/common";
import { AutoEmails } from "@/components/emails/auto-emails";
import { EmailFrame } from "@/components/emails/email-frame";
import { Chips } from "@/components/visits/new-visit-dialog";
import { repository } from "@/lib/data";
import type { CampaignDraft } from "@/lib/data/repository";
import { ZONE_LABELS } from "@/lib/data/seed-prestations";
import { useRepoQuery, useToday } from "@/hooks/use-repository";
import { ANY_AUDIENCE, CAMPAIGN_VARIABLES, PERIOD_OPTIONS, campaignAudience, campaignReady, renderCampaign } from "@/lib/campaigns";
import { formatDate } from "@/lib/format";
import type { Campaign, CampaignStatus, Prestation } from "@/lib/types";
import { cn } from "@/lib/utils";

// Campaigns: one-off e-mails she writes herself (Black Friday, holidays…). Writing happens in a
// full-screen editor, one step per screen like "Nouvelle visite": Message → Pour qui ? → Vérifier.

const STATUS: Record<CampaignStatus, { label: string; tone: Tone }> = {
  brouillon: { label: "Brouillon", tone: "grey" },
  en_cours: { label: "En cours", tone: "amber" },
  envoyee: { label: "Envoyée", tone: "green" },
};

const plural = (n: number, word: string) => `${n} ${word}${n > 1 ? "s" : ""}`;

type Tab = "campagnes" | "auto";
const TABS: { value: Tab; label: string }[] = [
  { value: "campagnes", label: "Campagnes" },
  { value: "auto", label: "E-mails automatiques" },
];

/** Every e-mail in one place: one-off campaigns she sends, and the automatic ones (reminders, her own). */
export function Campaigns({ initialTab = "campagnes" }: { initialTab?: Tab }) {
  const [tab, setTab] = React.useState<Tab>(initialTab);
  return (
    <>
      <PageHeader
        title="Campagnes"
        description={
          tab === "campagnes"
            ? "Un e-mail que vous écrivez vous-même — une offre, Black Friday, vos dates de vacances — envoyé à vos clientes en une fois."
            : "Les e-mails qui partent tout seuls : remerciement et avis, retouche oubliée, entretien, anniversaire, et les vôtres."
        }
      />
      <nav className="-mx-4 mb-6 overflow-x-auto px-4 md:mx-0 md:px-0" aria-label="E-mails">
        <div className="flex min-w-max border-b border-zinc-200" role="tablist">
          {TABS.map((t) => (
            <button
              key={t.value}
              type="button"
              role="tab"
              aria-selected={tab === t.value}
              onClick={() => setTab(t.value)}
              className={cn(
                "-mb-px border-b-2 px-3 py-3 text-xs tracking-widest whitespace-nowrap uppercase md:px-4",
                tab === t.value ? "border-black text-black" : "border-transparent text-zinc-600 hover:text-black",
              )}
            >
              {t.label}
            </button>
          ))}
        </div>
      </nav>
      {tab === "campagnes" ? <CampaignList /> : <AutoEmails />}
    </>
  );
}

function CampaignList() {
  const campaigns = useRepoQuery((r) => r.listCampaigns());
  const [open, setOpen] = React.useState<{ id: string | null; key: number } | null>(null);
  const openEditor = (id: string | null) => setOpen({ id, key: Date.now() }); // fresh editor each time

  if (!campaigns) return <Loading />;
  const current = open?.id ? campaigns.find((c) => c.id === open.id) : undefined;

  return (
    <>
      <div className="mb-4 flex justify-end">
        <Button className="h-11 w-full sm:w-auto" onClick={() => openEditor(null)}>
          <Plus />
          Nouvelle campagne
        </Button>
      </div>

      {campaigns.length === 0 ? (
        <EmptyState title="Aucune campagne pour le moment">
          Par exemple : « Black Friday : -20 % sur les retouches jusqu&apos;à dimanche ». Seules les clientes qui acceptent
          les e-mails la recevront, avec un lien pour se désinscrire.
        </EmptyState>
      ) : (
        <ul className="divide-y divide-zinc-100 border-y border-zinc-100">
          {campaigns.map((c) => (
            <li key={c.id}>
              <button type="button" onClick={() => openEditor(c.id)} className="flex w-full items-start gap-3 py-4 text-left hover:bg-zinc-50">
                <Megaphone className="mt-0.5 size-5 shrink-0 text-zinc-500" />
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-[15px] text-black">{c.subject || "Sans objet"}</span>
                  <span className="mt-0.5 block text-sm text-zinc-600">{statusLine(c)}</span>
                </span>
                <Tag tone={STATUS[c.status].tone} className="mt-0.5">
                  {STATUS[c.status].label}
                </Tag>
              </button>
            </li>
          ))}
        </ul>
      )}

      <Dialog open={!!open} onOpenChange={(o) => !o && setOpen(null)}>
        <DialogContent
          showCloseButton={false}
          className="top-0 left-0 flex h-dvh max-h-dvh w-full max-w-none translate-x-0 translate-y-0 flex-col gap-0 p-0 ring-0 sm:top-1/2 sm:left-1/2 sm:h-[min(760px,90vh)] sm:max-w-xl sm:-translate-x-1/2 sm:-translate-y-1/2 sm:border sm:border-zinc-200"
        >
          {open &&
            (current && current.status !== "brouillon" ? (
              <SentCampaign campaign={current} onClose={() => setOpen(null)} />
            ) : (
              <CampaignEditor key={open.key} campaign={current} onClose={() => setOpen(null)} />
            ))}
        </DialogContent>
      </Dialog>
    </>
  );
}

function statusLine(c: Campaign): string {
  if (c.status === "brouillon") return `Brouillon du ${formatDate(c.createdAt.slice(0, 10))}`;
  if (c.status === "en_cours") return `${c.sent} sur ${c.total} envoyés · la suite part chaque matin`;
  return `Envoyée le ${formatDate((c.finishedAt ?? c.launchedAt ?? c.createdAt).slice(0, 10))} · ${plural(c.sent, "cliente")}`;
}

// ---------------------------------------------------------------- editor

type Step = "message" | "pour_qui" | "verifier";
const TITLES: Record<Step, string> = { message: "Votre message", pour_qui: "Pour qui ?", verifier: "On envoie ?" };

function CampaignEditor({ campaign, onClose }: { campaign?: Campaign; onClose: () => void }) {
  const today = useToday();
  const clients = useRepoQuery((r) => r.listClients());
  const visits = useRepoQuery((r) => r.listVisits());
  const prestations = useRepoQuery((r) => r.listPrestations());
  const settings = useRepoQuery((r) => r.getSettings());

  const [step, setStep] = React.useState<Step>("message");
  const [id, setId] = React.useState<string | null>(campaign?.id ?? null);
  const [draft, setDraft] = React.useState<CampaignDraft>(
    campaign ? { subject: campaign.subject, body: campaign.body, audience: campaign.audience } : { subject: "", body: "Bonjour {prenom},\n\n", audience: ANY_AUDIENCE },
  );
  const [saved, setSaved] = React.useState(JSON.stringify(draft));
  const [busy, setBusy] = React.useState<null | "test" | "send">(null);
  const [confirm, setConfirm] = React.useState(false);
  const bodyRef = React.useRef<HTMLTextAreaElement>(null);

  const recipients = React.useMemo(
    () => (clients && visits && prestations ? campaignAudience(clients, visits, prestations, draft.audience, today) : []),
    [clients, visits, prestations, draft.audience, today],
  );
  if (!clients || !visits || !prestations || !settings) return <Loading />;

  const dirty = JSON.stringify(draft) !== saved;
  const ready = campaignReady(draft);
  const update = (patch: Partial<CampaignDraft>) => setDraft((d) => ({ ...d, ...patch }));

  async function save(): Promise<string> {
    const c = await repository.saveCampaign(id, draft);
    setId(c.id);
    setSaved(JSON.stringify(draft));
    return c.id;
  }

  /** Closing keeps what she wrote as a draft: nothing is lost by tapping the cross. */
  async function close() {
    if (dirty && (draft.subject.trim() || draft.body.trim().replace(/^Bonjour \{prenom\},?$/, ""))) {
      try {
        await save();
        toast.success("Brouillon enregistré");
      } catch (e) {
        toast.error(e instanceof Error ? e.message : "Enregistrement impossible");
        return;
      }
    }
    onClose();
  }

  function insertVariable(key: string) {
    const el = bodyRef.current;
    const at = el?.selectionStart ?? draft.body.length;
    const body = draft.body.slice(0, at) + key + draft.body.slice(el?.selectionEnd ?? at);
    update({ body });
    requestAnimationFrame(() => {
      el?.focus();
      el?.setSelectionRange(at + key.length, at + key.length);
    });
  }

  async function sendTest() {
    setBusy("test");
    try {
      const { to } = await repository.sendCampaignTest(draft);
      toast.success("E-mail de test envoyé", { description: `Regardez votre boîte : ${to}` });
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Envoi impossible");
    } finally {
      setBusy(null);
    }
  }

  async function launch() {
    setBusy("send");
    try {
      const campaignId = dirty || !id ? await save() : id;
      const r = await repository.launchCampaign(campaignId);
      const description = [
        r.test ? "Mode test : seulement des clientes fictives, envoyé à l'adresse de test." : null,
        r.pending > 0 ? `${plural(r.pending, "e-mail")} partiront automatiquement les prochains matins (limite d'envois par jour).` : null,
        r.warning ? `Problème d'envoi, nouvel essai demain : ${r.warning}` : null,
      ]
        .filter(Boolean)
        .join(" ");
      toast.success(r.sent > 0 ? `${plural(r.sent, "e-mail")} envoyé${r.sent > 1 ? "s" : ""}` : "Campagne lancée", { description, duration: 10000 });
      onClose();
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Envoi impossible");
      setConfirm(false);
    } finally {
      setBusy(null);
    }
  }

  async function remove() {
    if (id) await repository.deleteCampaign(id);
    toast.success("Brouillon supprimé");
    onClose();
  }

  const sample = renderCampaign(draft.body, { firstName: "Camille", lastName: "Exemple" }, settings);
  const sampleSubject = renderCampaign(draft.subject, { firstName: "Camille", lastName: "Exemple" }, settings);
  const back = step === "pour_qui" ? "message" : step === "verifier" ? "pour_qui" : null;

  return (
    <>
      <header className="flex items-center gap-2 border-b border-zinc-100 px-2 py-2">
        <Button variant="ghost" size="icon" className="size-11" aria-label="Retour" disabled={!back} onClick={() => back && setStep(back)}>
          {back && <ArrowLeft />}
        </Button>
        <div className="min-w-0 flex-1 text-center">
          <DialogTitle className="truncate text-lg font-semibold text-black">{TITLES[step]}</DialogTitle>
          <DialogDescription className="sr-only">Nouvelle campagne d&apos;e-mail</DialogDescription>
        </div>
        <Button variant="ghost" size="icon" className="size-11" aria-label="Fermer" onClick={close}>
          <X />
        </Button>
      </header>

      <div className="flex flex-1 flex-col gap-5 overflow-y-auto px-4 py-5 sm:px-6">
        {step === "message" && (
          <>
            <Field label="Objet" htmlFor="cp-subject" hint="Ce que la cliente voit dans sa boîte de réception.">
              <Input
                id="cp-subject"
                className="h-12 text-base"
                placeholder="Black Friday : -20 % jusqu'à dimanche"
                value={draft.subject}
                onChange={(e) => update({ subject: e.target.value })}
              />
            </Field>
            <Field label="Message" htmlFor="cp-body">
              <Textarea
                id="cp-body"
                ref={bodyRef}
                rows={12}
                className="min-h-56 text-base leading-relaxed"
                value={draft.body}
                onChange={(e) => update({ body: e.target.value })}
              />
            </Field>
            <div className="grid gap-2">
              <p className="text-sm text-zinc-600">Ajouter automatiquement :</p>
              <div className="flex flex-wrap gap-2">
                {CAMPAIGN_VARIABLES.map((v) => (
                  <Button key={v.key} type="button" variant="outline" className="h-10" onClick={() => insertVariable(v.key)}>
                    <Plus />
                    {v.label}
                  </Button>
                ))}
              </div>
            </div>
            <div className="pb-safe mt-auto grid gap-2 pt-2">
              <Button className="h-14 w-full text-sm" disabled={!ready} onClick={() => setStep("pour_qui")}>
                Continuer
              </Button>
              {id && (
                <button type="button" onClick={remove} className="py-2 text-sm text-zinc-600 underline hover:text-black">
                  Supprimer ce brouillon
                </button>
              )}
            </div>
          </>
        )}

        {step === "pour_qui" && (
          <>
            <div className="grid gap-2">
              <p className="label-caps">Prestation</p>
              <Chips
                value={draft.audience.zone ?? ""}
                onChange={(zone) => update({ audience: { ...draft.audience, zone: zone || null } })}
                options={[{ value: "", label: "Toutes les clientes" }, ...zoneOptions(prestations)]}
              />
            </div>
            <div className="grid gap-2">
              <p className="label-caps">Dernière visite</p>
              <Chips
                value={draft.audience.sinceMonths ?? 0}
                onChange={(m) => update({ audience: { ...draft.audience, sinceMonths: m || null } })}
                options={PERIOD_OPTIONS.map((o) => ({ value: o.value ?? 0, label: o.label }))}
              />
            </div>
            <RecipientsCount count={recipients.length} />
            <div className="pb-safe mt-auto pt-2">
              <Button className="h-14 w-full text-sm" disabled={recipients.length === 0} onClick={() => setStep("verifier")}>
                Continuer
              </Button>
            </div>
          </>
        )}

        {step === "verifier" && !confirm && (
          <>
            <RecipientsCount count={recipients.length} />
            <div>
              <p className="label-caps mb-2">Aperçu (exemple : Camille)</p>
              <EmailFrame subject={sampleSubject} body={sample} senderName={settings.senderName} />
            </div>
            <div className="pb-safe mt-auto grid gap-2 pt-2">
              <Button variant="outline" className="h-12 w-full" disabled={busy !== null} onClick={sendTest}>
                <Send />
                {busy === "test" ? "Envoi…" : "M'envoyer un test d'abord"}
              </Button>
              <Button className="h-14 w-full text-sm" disabled={busy !== null || recipients.length === 0} onClick={() => setConfirm(true)}>
                <Check />
                Envoyer à {plural(recipients.length, "cliente")}
              </Button>
            </div>
          </>
        )}

        {step === "verifier" && confirm && (
          <div className="flex flex-1 flex-col gap-5">
            <p className="text-base text-black">
              Envoyer « {draft.subject} » à <strong>{plural(recipients.length, "cliente")}</strong> maintenant ?
            </p>
            <p className="text-sm text-zinc-600">Une fois parti, un e-mail ne peut plus être annulé.</p>
            <div className="pb-safe mt-auto grid gap-2 pt-2">
              <Button variant="secondary" className="h-12 w-full" disabled={busy !== null} onClick={() => setConfirm(false)}>
                Pas encore
              </Button>
              <Button className="h-14 w-full text-sm" disabled={busy !== null} onClick={launch}>
                <Send />
                {busy === "send" ? "Envoi en cours…" : "Oui, envoyer"}
              </Button>
            </div>
          </div>
        )}
      </div>
    </>
  );
}

function zoneOptions(prestations: Prestation[]) {
  const zones = [...new Set(prestations.filter((p) => p.active && p.zone && ZONE_LABELS[p.zone]).map((p) => p.zone!))];
  return zones.map((z) => ({ value: z, label: ZONE_LABELS[z] }));
}

function RecipientsCount({ count }: { count: number }) {
  return (
    <div className="bg-warm px-4 py-3">
      <p className="text-base text-black">
        <strong>{plural(count, "cliente")}</strong> {count > 1 ? "recevront" : "recevra"} cet e-mail
      </p>
      <p className="mt-0.5 text-sm text-zinc-700">Seulement celles qui ont un e-mail et acceptent de recevoir vos messages.</p>
    </div>
  );
}

// ---------------------------------------------------------------- sent campaign (read-only)

function SentCampaign({ campaign: c, onClose }: { campaign: Campaign; onClose: () => void }) {
  const settings = useRepoQuery((r) => r.getSettings());
  if (!settings) return <Loading />;
  const sample = { firstName: "Camille", lastName: "Exemple" };
  return (
    <>
      <header className="flex items-center gap-2 border-b border-zinc-100 px-4 py-2">
        <div className="min-w-0 flex-1">
          <DialogTitle className="truncate text-lg font-semibold text-black">{c.subject || "Sans objet"}</DialogTitle>
          <DialogDescription className="text-sm text-zinc-600">{statusLine(c)}</DialogDescription>
        </div>
        <Button variant="ghost" size="icon" className="size-11" aria-label="Fermer" onClick={onClose}>
          <X />
        </Button>
      </header>
      <div className="flex flex-1 flex-col gap-5 overflow-y-auto px-4 py-5 sm:px-6">
        <dl className="grid grid-cols-3 gap-2 text-center">
          <Stat label="Clientes" value={c.total} />
          <Stat label="Envoyés" value={c.sent} />
          <Stat label="En attente" value={Math.max(0, c.total - c.sent - c.failed)} />
        </dl>
        {c.failed > 0 && <p className="text-sm text-red-700">{plural(c.failed, "e-mail")} n&apos;a pas pu partir (adresse invalide).</p>}
        <div>
          <p className="label-caps mb-2">Message envoyé (exemple : Camille)</p>
          <EmailFrame subject={renderCampaign(c.subject, sample, settings)} body={renderCampaign(c.body, sample, settings)} senderName={settings.senderName} />
        </div>
      </div>
    </>
  );
}

function Stat({ label, value }: { label: string; value: number }) {
  return (
    <div className="flex flex-col-reverse bg-warm px-2 py-3">
      <dt className="label-caps mt-1">{label}</dt>
      <dd className="text-2xl font-semibold text-black tabular-nums">{value}</dd>
    </div>
  );
}
