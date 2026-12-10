"use client";

import * as React from "react";
import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import { ArrowLeft, Mail, Pencil, Phone, Plus, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Switch } from "@/components/ui/switch";
import { Textarea } from "@/components/ui/textarea";
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog";
import { EmptyState, Loading, Section, SectionTitle, Tag } from "@/components/common";
import { Monogram } from "@/components/clients/monogram";
import { EditVisitDialog } from "@/components/visits/edit-visit-dialog";
import { ClientForm, clientToInput } from "@/components/clients/client-form";
import { ReminderList, useReminderLookups } from "@/components/reminders/reminder-list";
import { useNewVisit } from "@/components/visits/new-visit-dialog";
import { repository } from "@/lib/data";
import { useRepoQuery } from "@/hooks/use-repository";
import { isOpen, sortVisitsChronologically, zoneKeyOf } from "@/lib/reminders";
import { ZONE_LABELS } from "@/lib/data/seed-prestations";
import { REMINDER_TYPE_LABELS } from "@/lib/data/seed-templates";
import { formatDate, formatDateTime, fullName, VISIT_TYPE_LABELS } from "@/lib/format";
import type { Client, Prestation, Visit } from "@/lib/types";

const TYPE_TONE = { procedure: "black", correction: "warm", entretien: "grey", soin: "grey", consultation: "grey" } as const;

export function ClientDetail() {
  const { id } = useParams<{ id: string }>();
  const router = useRouter();
  const { openNewVisit } = useNewVisit();
  const client = useRepoQuery((r) => r.getClient(id), [id]);
  const visits = useRepoQuery((r) => r.listVisits({ clientId: id }), [id]);
  const reminders = useRepoQuery((r) => r.listReminders({ clientId: id }), [id]);
  const logs = useRepoQuery((r) => r.listEmailLogs({ clientId: id }), [id]);
  const lookups = useReminderLookups();
  const [editing, setEditing] = React.useState(false);
  const [confirmDelete, setConfirmDelete] = React.useState(false);
  const [editingVisit, setEditingVisit] = React.useState<Visit | null>(null);

  if (client === null) {
    return <EmptyState title="Cliente introuvable">Elle a peut-être été supprimée.</EmptyState>;
  }
  if (!client || !visits || !reminders || !logs || !lookups) return <Loading />;

  const openReminders = reminders.filter(isOpen);

  return (
    <>
      <Link href="/clients" className="label-caps mb-4 inline-flex items-center gap-1 hover:text-black">
        <ArrowLeft className="size-3" /> Clientes
      </Link>

      {client.deletedAt && (
        <p className="mb-6 border border-red-200 bg-red-50/40 px-4 py-3 text-sm text-red-700">
          Fiche supprimée le {formatDate(client.deletedAt)}. Elle n&apos;apparaît plus dans les listes ni dans les rappels.
        </p>
      )}

      <ClientCard
        client={client}
        visitCount={visits.length}
        onNewVisit={() => openNewVisit({ clientId: client.id })}
        onEdit={() => setEditing(true)}
      />

      <div className="mt-6 grid grid-cols-[minmax(0,1fr)] gap-6 lg:grid-cols-[minmax(0,1fr)_340px]">
        <div className="flex flex-col gap-6">
          <Section>
            <SectionTitle>Visites</SectionTitle>
            {visits.length > 0 && <p className="-mt-2 mb-3 text-xs text-zinc-500">Touchez une visite pour la corriger ou la supprimer.</p>}
            <VisitTimeline visits={visits} prestations={lookups.prestations} onEdit={setEditingVisit} />
          </Section>

          <Section>
            <SectionTitle>Prochains rappels</SectionTitle>
            {openReminders.length === 0 ? (
              <p className="text-sm text-zinc-500">Aucun rappel prévu.</p>
            ) : (
              <ReminderList reminders={openReminders} lookups={lookups} showClient={false} actions={false} />
            )}
          </Section>

          <Section>
            <SectionTitle>E-mails envoyés</SectionTitle>
            {logs.length === 0 ? (
              <p className="text-sm text-zinc-500">Aucun e-mail envoyé.</p>
            ) : (
              <ul className="divide-y divide-zinc-100 border-y border-zinc-100">
                {logs.map((l) => (
                  <li key={l.id} className="flex flex-col gap-1 py-2.5 sm:flex-row sm:items-center sm:justify-between">
                    <div className="min-w-0">
                      <p className="truncate text-sm text-black">{l.subject}</p>
                      <p className="text-xs text-zinc-500">
                        {REMINDER_TYPE_LABELS[l.reminderType]} · {formatDateTime(l.sentAt)}
                      </p>
                    </div>
                    <Tag tone={l.status === "envoye" ? "green" : "red"}>{l.status === "envoye" ? "Envoyé" : "Erreur"}</Tag>
                  </li>
                ))}
              </ul>
            )}
          </Section>
        </div>

        <div className="flex flex-col gap-6">
          <NotesCard key={client.notes} client={client} />
        </div>
      </div>

      <EditVisitDialog visit={editingVisit} onClose={() => setEditingVisit(null)} />

      {!client.deletedAt && (
        <div className="mt-10 border-t border-zinc-100 pt-4">
          <button
            type="button"
            onClick={() => setConfirmDelete(true)}
            className="inline-flex items-center gap-1.5 text-xs uppercase tracking-widest text-zinc-400 hover:text-red-700"
          >
            <Trash2 className="size-3.5" />
            Supprimer la fiche
          </button>
        </div>
      )}

      <Dialog open={editing} onOpenChange={setEditing}>
        <DialogContent className="max-h-[92dvh] overflow-y-auto p-5 sm:max-w-xl sm:p-6">
          <DialogTitle className="font-heading text-2xl font-normal">Modifier la fiche</DialogTitle>
          <DialogDescription className="sr-only">Coordonnées, consentement et notes</DialogDescription>
          <ClientForm
            initial={clientToInput(client)}
            submitLabel="Enregistrer"
            onCancel={() => setEditing(false)}
            onSubmit={async (input) => {
              await repository.updateClient(client.id, input);
              toast.success("Fiche mise à jour");
              setEditing(false);
            }}
          />
        </DialogContent>
      </Dialog>

      <Dialog open={confirmDelete} onOpenChange={setConfirmDelete}>
        <DialogContent className="p-5 sm:max-w-md sm:p-6">
          <DialogTitle className="font-heading text-2xl font-normal">Supprimer {fullName(client)} ?</DialogTitle>
          <DialogDescription>
            La fiche sera archivée (suppression douce) : elle disparaît des listes et des rappels, l&apos;historique est conservé.
          </DialogDescription>
          <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
            <Button variant="secondary" onClick={() => setConfirmDelete(false)}>
              Annuler
            </Button>
            <Button
              variant="destructive"
              onClick={async () => {
                await repository.deleteClient(client.id);
                toast.success(`${fullName(client)} supprimée`);
                router.replace("/clients");
              }}
            >
              <Trash2 />
              Supprimer
            </Button>
          </div>
        </DialogContent>
      </Dialog>
    </>
  );
}

/** The client's identity card: who she is, how to reach her, and the two things she does from here. */
function ClientCard({
  client,
  visitCount,
  onNewVisit,
  onEdit,
}: {
  client: Client;
  visitCount: number;
  onNewVisit: () => void;
  onEdit: () => void;
}) {
  const active = !client.deletedAt;
  return (
    <section className="border border-zinc-200 bg-white shadow-sm">
      <div className="flex items-center gap-4 border-b border-zinc-100 p-4 md:p-6">
        <Monogram client={client} size="lg" />
        <div className="min-w-0 flex-1">
          <p className="label-caps text-[10px]">Fiche cliente</p>
          <h1 className="mt-0.5 font-heading text-3xl leading-tight break-words text-black md:text-4xl">{fullName(client)}</h1>
          <p className="mt-1 text-xs text-zinc-500">
            Depuis {formatDate(client.createdAt)} · {visitCount} visite{visitCount > 1 ? "s" : ""}
          </p>
        </div>
      </div>

      <dl className="grid grid-cols-[minmax(0,1fr)] gap-4 p-4 text-sm sm:grid-cols-3 md:p-6">
        <div className="min-w-0">
          <dt className="label-caps text-[10px]">Téléphone</dt>
          <dd className="mt-1">
            {client.phone ? (
              <a href={`tel:${client.phone.replace(/\s/g, "")}`} className="inline-flex items-center gap-1.5 text-black underline-offset-4 hover:underline">
                <Phone className="size-3.5" strokeWidth={1.5} /> {client.phone}
              </a>
            ) : (
              <span className="text-zinc-400">—</span>
            )}
          </dd>
        </div>
        <div className="min-w-0">
          <dt className="label-caps text-[10px]">E-mail</dt>
          <dd className="mt-1 break-all">
            {client.email ? (
              <a href={`mailto:${client.email}`} className="inline-flex items-center gap-1.5 text-black underline-offset-4 hover:underline">
                <Mail className="size-3.5 shrink-0" strokeWidth={1.5} /> {client.email}
              </a>
            ) : (
              <Tag tone="red">Pas d&apos;e-mail</Tag>
            )}
          </dd>
        </div>
        <div className="min-w-0">
          <dt className="label-caps text-[10px]">Anniversaire</dt>
          <dd className="mt-1">{client.birthDate ? formatDate(client.birthDate) : <span className="text-zinc-400">—</span>}</dd>
        </div>
      </dl>

      <div className="flex items-start justify-between gap-3 border-t border-zinc-100 px-4 py-3 md:px-6">
        <div>
          <p className="text-sm text-black">Accepte les e-mails</p>
          <p className="text-xs text-zinc-500">
            {client.marketingConsent ? "Elle reçoit les rappels automatiques" : "Aucun e-mail ne lui sera envoyé"}
          </p>
        </div>
        <Switch
          checked={client.marketingConsent}
          disabled={!active}
          onCheckedChange={async (v) => {
            await repository.updateClient(client.id, { marketingConsent: v });
            toast(v ? "Consentement enregistré" : "Consentement retiré");
          }}
        />
      </div>

      {active && (
        <div className="grid grid-cols-2 gap-px border-t border-zinc-200 bg-zinc-200">
          <Button className="h-12 rounded-none" onClick={onNewVisit}>
            <Plus />
            Visite
          </Button>
          <Button variant="outline" className="h-12 rounded-none border-0" onClick={onEdit}>
            <Pencil />
            Modifier
          </Button>
        </div>
      )}
    </section>
  );
}

function NotesCard({ client }: { client: Client }) {
  const [notes, setNotes] = React.useState(client.notes);
  const dirty = notes !== client.notes;
  return (
    <Section>
      <SectionTitle>Notes</SectionTitle>
      <Textarea rows={4} value={notes} onChange={(e) => setNotes(e.target.value)} placeholder="Allergies, préférences, pigments…" />
      {dirty && (
        <div className="mt-2 flex justify-end gap-2">
          <Button size="sm" variant="secondary" onClick={() => setNotes(client.notes)}>
            Annuler
          </Button>
          <Button
            size="sm"
            onClick={async () => {
              await repository.updateClient(client.id, { notes });
              toast.success("Notes enregistrées");
            }}
          >
            Enregistrer
          </Button>
        </div>
      )}
    </Section>
  );
}

function VisitTimeline({ visits, prestations, onEdit }: { visits: Visit[]; prestations: Map<string, Prestation>; onEdit: (v: Visit) => void }) {
  if (visits.length === 0) return <p className="text-sm text-zinc-500">Aucune visite pour le moment.</p>;

  // Group by zone: procédure → retouche → entretien, most recent zone first
  const groups = new Map<string, Visit[]>();
  for (const v of sortVisitsChronologically(visits)) {
    const p = prestations.get(v.prestationId);
    const key = p?.zone ? zoneKeyOf(p) : "autres";
    groups.set(key, [...(groups.get(key) ?? []), v]);
  }
  const ordered = [...groups.entries()].sort((a, b) => b[1].at(-1)!.date.localeCompare(a[1].at(-1)!.date));

  return (
    <div className="space-y-6">
      {ordered.map(([zone, list]) => (
        <div key={zone}>
          <p className="label-caps mb-2">{ZONE_LABELS[zone] ?? "Autres prestations"}</p>
          <ol className="relative ml-1.5 border-l border-zinc-200">
            {list.map((v) => {
              const p = prestations.get(v.prestationId);
              return (
                <li key={v.id} className="group relative pb-2 pl-5 last:pb-0">
                  <span className="absolute top-3.5 -left-[5px] size-2.5 border border-black bg-white group-last:bg-black" />
                  <button
                    type="button"
                    onClick={() => onEdit(v)}
                    className="flex w-full items-start gap-2 px-2 py-2 text-left transition-colors hover:bg-zinc-50 active:bg-warm/50"
                  >
                    <span className="min-w-0 flex-1">
                      <span className="flex flex-wrap items-center gap-x-2 gap-y-1">
                        <span className="text-sm text-black tabular-nums">{formatDate(v.date)}</span>
                        <Tag tone={TYPE_TONE[v.type]}>{VISIT_TYPE_LABELS[v.type]}</Tag>
                      </span>
                      <span className="mt-0.5 block text-xs text-zinc-500">{p?.name}</span>
                      {v.notes && <span className="mt-0.5 block text-xs text-zinc-600 italic">{v.notes}</span>}
                    </span>
                    <Pencil className="mt-1 size-3.5 shrink-0 text-zinc-300" />
                  </button>
                </li>
              );
            })}
          </ol>
        </div>
      ))}
    </div>
  );
}
