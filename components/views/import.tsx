"use client";

import { SettingsTabs } from "@/components/layout/settings-tabs";
import * as React from "react";
import Link from "next/link";
import { FileUp, RotateCcw, Upload } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { PageHeader, Section, Tag, type Tone } from "@/components/common";
import {
  repository,
  type ClientImportPlan,
  type ClientImportRow,
  type ClientImportStatus,
  type ImportPreview,
  type ImportRowStatus,
  type PlanityClientRow,
} from "@/lib/data";
import { parsePlanityCsv, type PlanityRow } from "@/lib/import/planity";
import { isPlanityClientExport, parsePlanityClients, type ClientRowWarning } from "@/lib/import/planity-clients";
import { formatDate, formatEuro } from "@/lib/format";
import { cn } from "@/lib/utils";

const VISIT_STATUS: Record<ImportRowStatus, { label: string; tone: Tone }> = {
  nouvelle: { label: "Nouvelle cliente", tone: "black" },
  existante: { label: "Cliente existante", tone: "grey" },
  doublon: { label: "Doublon ignoré", tone: "amber" },
  inconnue: { label: "Prestation inconnue", tone: "red" },
};

const CLIENT_STATUS: Record<ClientImportStatus, { label: string; tone: Tone }> = {
  nouvelle: { label: "À importer", tone: "black" },
  existante: { label: "Déjà dans l'espace", tone: "grey" },
  fusionnee: { label: "Doublon fusionné", tone: "warm" },
  supprimee: { label: "Supprimée dans Planity", tone: "grey" },
  ignoree: { label: "Pas une cliente", tone: "grey" },
};

const WARNINGS: Record<ClientRowWarning, string> = {
  sans_contact: "Sans e-mail ni téléphone",
  email_corrige: "E-mail corrigé",
  email_salon: "E-mail du salon retiré",
  email_invalide: "E-mail invalide retiré",
  sans_prenom: "Prénom manquant",
};

type Loaded =
  | { kind: "visits"; rows: PlanityRow[]; preview: ImportPreview }
  | { kind: "clients"; rows: PlanityClientRow[]; plan: ClientImportPlan };

export function ImportPlanity() {
  const [fileName, setFileName] = React.useState<string | null>(null);
  const [loaded, setLoaded] = React.useState<Loaded | null>(null);
  const [errors, setErrors] = React.useState<string[]>([]);
  const [dragging, setDragging] = React.useState(false);
  const [done, setDone] = React.useState<string | null>(null);
  const inputRef = React.useRef<HTMLInputElement>(null);

  async function handleFile(file: File) {
    if (!/\.csv$/i.test(file.name)) {
      toast.error("Format non pris en charge", { description: "Dans Planity, choisissez l'export au format CSV." });
      return;
    }
    const text = await file.text();
    setFileName(file.name);
    setDone(null);
    if (isPlanityClientExport(text)) {
      const parsed = parsePlanityClients(text);
      setErrors(parsed.errors);
      setLoaded(parsed.rows.length ? { kind: "clients", rows: parsed.rows, plan: await repository.previewClientImport(parsed.rows) } : null);
    } else {
      const parsed = parsePlanityCsv(text);
      setErrors(parsed.errors);
      setLoaded(parsed.rows.length ? { kind: "visits", rows: parsed.rows, preview: await repository.previewImport(parsed.rows) } : null);
    }
  }

  async function runImport() {
    if (!loaded) return;
    let msg: string;
    if (loaded.kind === "clients") {
      const r = await repository.importClients(loaded.rows);
      msg = `${r.created} cliente(s) ajoutée(s)${r.updated ? `, ${r.updated} fiche(s) complétée(s)` : ""}, ${r.skipped} ligne(s) ignorée(s).`;
    } else {
      const r = await repository.importPlanity(loaded.rows);
      msg = `${r.clientsCreated} cliente(s) créée(s), ${r.visitsCreated} visite(s) importée(s), ${r.skipped} ligne(s) ignorée(s).`;
    }
    toast.success("Import terminé", { description: msg });
    setDone(msg);
    setLoaded(null);
  }

  function reset() {
    setLoaded(null);
    setErrors([]);
    setFileName(null);
    setDone(null);
  }

  return (
    <>
      <PageHeader
        eyebrow="Paramètres"
        title="Import Planity"
        description="Importez le fichier clients ou l'export des rendez-vous de Planity (CSV). Les clientes déjà présentes sont reconnues et les doublons fusionnés : vous pouvez réimporter sans risque."
      />
      <SettingsTabs current="/import" />

      {!loaded && (
        <Section className="max-w-3xl">
          <div
            onDragOver={(e) => {
              e.preventDefault();
              setDragging(true);
            }}
            onDragLeave={() => setDragging(false)}
            onDrop={(e) => {
              e.preventDefault();
              setDragging(false);
              const f = e.dataTransfer.files[0];
              if (f) void handleFile(f);
            }}
            onClick={() => inputRef.current?.click()}
            className={cn(
              "flex cursor-pointer flex-col items-center justify-center gap-3 border border-dashed px-6 py-12 text-center transition-colors",
              dragging ? "border-black bg-warm/50" : "border-zinc-300 hover:border-black",
            )}
          >
            <Upload className="size-6 text-zinc-500" strokeWidth={1.5} />
            <p className="font-heading text-xl text-black">Déposez votre fichier ici</p>
            <p className="text-sm text-zinc-500">Fichier CSV exporté depuis Planity · ou cliquez pour parcourir</p>
            <input
              ref={inputRef}
              type="file"
              accept=".csv,text/csv"
              className="hidden"
              onChange={(e) => {
                const f = e.target.files?.[0];
                if (f) void handleFile(f);
                e.target.value = "";
              }}
            />
          </div>
          <p className="mt-4 text-xs text-zinc-500">
            Le fichier est lu sur cet appareil uniquement : il n&apos;est envoyé nulle part.
          </p>
          {errors.length > 0 && (
            <ul className="mt-4 border border-red-200 bg-red-50/40 px-4 py-3 text-sm text-red-700">
              {errors.map((e) => (
                <li key={e}>{e}</li>
              ))}
            </ul>
          )}
          {done && (
            <p className="mt-4 border border-emerald-200 bg-emerald-50/40 px-4 py-3 text-sm text-emerald-800">
              {done}{" "}
              <Link href="/clients" className="underline">
                Voir les clientes
              </Link>
            </p>
          )}
        </Section>
      )}

      {loaded?.kind === "clients" && <ClientsPreview fileName={fileName} plan={loaded.plan} onCancel={reset} onImport={runImport} />}
      {loaded?.kind === "visits" && (
        <VisitsPreview fileName={fileName} preview={loaded.preview} errors={errors} onCancel={reset} onImport={runImport} />
      )}
    </>
  );
}

// ---------------------------------------------------------------- client file

const FILTERS = [
  { id: "importer", label: "À importer", test: (r: ClientImportRow) => r.status === "nouvelle" },
  { id: "verifier", label: "À vérifier", test: (r: ClientImportRow) => r.status === "nouvelle" && r.row.warnings.length > 0 },
  { id: "fusion", label: "Déjà connues / fusionnées", test: (r: ClientImportRow) => r.status === "existante" || r.status === "fusionnee" },
  { id: "ignorees", label: "Ignorées", test: (r: ClientImportRow) => r.status === "supprimee" || r.status === "ignoree" },
] as const;

const PAGE = 100;

function ClientsPreview({
  fileName,
  plan,
  onCancel,
  onImport,
}: {
  fileName: string | null;
  plan: ClientImportPlan;
  onCancel: () => void;
  onImport: () => void;
}) {
  const [filter, setFilter] = React.useState<(typeof FILTERS)[number]["id"]>("importer");
  const [limit, setLimit] = React.useState(PAGE);
  const { counts } = plan;
  const toImport = plan.rows.filter((r) => r.status === "nouvelle");
  const withoutEmail = plan.create.filter((c) => !c.email).length;
  const rows = plan.rows.filter(FILTERS.find((f) => f.id === filter)!.test);
  const byLine = new Map(plan.rows.map((r) => [r.row.line, r.row]));

  return (
    <>
      <div className="mb-5 grid grid-cols-2 gap-2 md:grid-cols-4">
        <Stat label="Clientes à importer" value={counts.nouvelle} hint={withoutEmail ? `dont ${withoutEmail} sans e-mail` : undefined} />
        <Stat label="Doublons fusionnés" value={counts.fusionnee} />
        <Stat label="Déjà dans l'espace" value={counts.existante} />
        <Stat label="Ignorées" value={counts.supprimee + counts.ignoree} hint={counts.supprimee ? `dont ${counts.supprimee} supprimées dans Planity` : undefined} />
      </div>

      <div className="mb-8 border border-zinc-200 p-4 text-sm text-zinc-700 md:p-5">
        <p>
          Ce fichier contient vos clientes, pas leurs visites : les rappels apparaîtront au fur et à mesure que vous
          enregistrerez les visites avec « + Visite ».
        </p>
        <p className="mt-2 text-xs text-zinc-500">
          Les clientes importées recevront les rappels par e-mail (clientes existantes, prestations similaires) ; chaque
          e-mail contient un lien « Se désinscrire ». Prénom, nom et e-mail restent modifiables dans chaque fiche.
        </p>
        <div className="mt-4 flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
          <Button variant="secondary" onClick={onCancel}>
            <RotateCcw />
            Annuler
          </Button>
          <Button onClick={onImport} disabled={toImport.length === 0 && plan.update.length === 0}>
            <FileUp />
            {toImport.length > 0
              ? `Importer ${toImport.length} cliente${toImport.length > 1 ? "s" : ""}`
              : plan.update.length > 0
                ? `Compléter ${plan.update.length} fiche${plan.update.length > 1 ? "s" : ""}`
                : "Rien de nouveau"}
          </Button>
        </div>
      </div>

      <div className="-mx-4 mb-3 overflow-x-auto px-4 md:mx-0 md:px-0">
        <div role="tablist" className="flex min-w-max border-b border-zinc-200">
          {FILTERS.map((f) => {
            const count = plan.rows.filter(f.test).length;
            const active = f.id === filter;
            return (
              <button
                key={f.id}
                role="tab"
                aria-selected={active}
                onClick={() => {
                  setFilter(f.id);
                  setLimit(PAGE);
                }}
                className={cn(
                  "-mb-px flex items-center gap-2 border-b-2 px-3 py-3 text-xs uppercase tracking-widest whitespace-nowrap md:px-4",
                  active ? "border-black text-black" : "border-transparent text-zinc-500 hover:text-black",
                )}
              >
                {f.label}
                <span className={cn("inline-flex h-4 min-w-4 items-center justify-center px-1 text-[9px]", active ? "bg-black text-white" : "bg-zinc-100 text-zinc-600")}>
                  {count}
                </span>
              </button>
            );
          })}
        </div>
      </div>

      <p className="label-caps mb-2 flex min-w-0 items-center gap-2">
        <FileUp className="size-3.5 shrink-0" />
        <span className="truncate">{fileName}</span>
        <span className="shrink-0">· {plan.rows.length} lignes</span>
      </p>

      <ul className="divide-y divide-zinc-100 border-y border-zinc-100">
        {rows.slice(0, limit).map((r) => {
          const name = `${r.row.firstName} ${r.row.lastName}`.trim();
          const merged = r.mergedIntoLine ? byLine.get(r.mergedIntoLine) : null;
          return (
            <li key={r.row.line} className={cn("grid gap-1 py-2.5 sm:grid-cols-[1fr_1fr_auto] sm:items-center sm:gap-4", r.status !== "nouvelle" && "text-zinc-500")}>
              <div className="min-w-0">
                <p className="truncate text-sm">
                  {r.row.firstName && <span className="text-black">{r.row.firstName} </span>}
                  <span className="uppercase tracking-wide">{r.row.lastName || "—"}</span>
                </p>
                {normalizeSpaces(r.row.rawName) !== name && <p className="truncate text-[11px] text-zinc-400">Planity : {r.row.rawName}</p>}
                {merged && (
                  <p className="truncate text-[11px] text-zinc-400">
                    Fusionnée avec {merged.firstName} {merged.lastName}
                  </p>
                )}
              </div>
              <div className="min-w-0 text-xs text-zinc-600">
                <p className="truncate">{r.row.email ?? <span className="text-zinc-400">Sans e-mail</span>}</p>
                {r.row.phone && <p className="truncate">{r.row.phone}</p>}
              </div>
              <div className="flex flex-wrap gap-1 sm:justify-end">
                <Tag tone={CLIENT_STATUS[r.status].tone}>{CLIENT_STATUS[r.status].label}</Tag>
                {r.status === "nouvelle" &&
                  r.row.warnings.map((w) => (
                    <Tag key={w} tone={w === "sans_contact" ? "amber" : "grey"}>
                      <span title={w === "email_corrige" && r.row.emailOriginal ? `Saisi : ${r.row.emailOriginal}` : undefined}>{WARNINGS[w]}</span>
                    </Tag>
                  ))}
              </div>
            </li>
          );
        })}
        {rows.length === 0 && <li className="py-6 text-center text-sm text-zinc-500">Aucune ligne.</li>}
      </ul>
      {rows.length > limit && (
        <div className="mt-3 text-center">
          <Button variant="secondary" size="sm" onClick={() => setLimit((l) => l + PAGE * 3)}>
            Afficher plus ({rows.length - limit})
          </Button>
        </div>
      )}

    </>
  );
}

const normalizeSpaces = (s: string) => s.replace(/\s+/g, " ").trim();

// ---------------------------------------------------------------- appointment export

function VisitsPreview({
  fileName,
  preview,
  errors,
  onCancel,
  onImport,
}: {
  fileName: string | null;
  preview: ImportPreview;
  errors: string[];
  onCancel: () => void;
  onImport: () => void;
}) {
  return (
    <>
      <div className="mb-5 grid grid-cols-2 gap-2 md:grid-cols-4">
        <Stat label="Clientes trouvées" value={preview.clientsFound} />
        <Stat label="Nouvelles" value={preview.newClients} />
        <Stat label="Visites à importer" value={preview.visits} />
        <Stat
          label="Doublons ignorés"
          value={preview.duplicates + preview.unknownPrestations}
          hint={preview.unknownPrestations ? `dont ${preview.unknownPrestations} prestation(s) inconnue(s)` : undefined}
        />
      </div>

      <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
        <p className="label-caps flex items-center gap-2">
          <FileUp className="size-3.5" /> {fileName} · {preview.rows.length} lignes
        </p>
        {errors.length > 0 && <p className="text-xs text-red-700">{errors.length} ligne(s) illisible(s)</p>}
      </div>

      <div className="overflow-x-auto border-y border-zinc-100">
        <table className="w-full min-w-[720px] text-sm">
          <thead>
            <tr className="border-b border-zinc-200 text-left">
              {["Cliente", "Contact", "Date", "Prestation", "Prix", "Statut"].map((h) => (
                <th key={h} className="label-caps py-2 pr-3 font-normal">
                  {h}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {preview.rows.map((r, i) => (
              <tr key={i} className={cn("border-b border-zinc-100", (r.status === "doublon" || r.status === "inconnue") && "text-zinc-400")}>
                <td className="py-2 pr-3">
                  {r.row.firstName} {r.row.lastName}
                </td>
                <td className="py-2 pr-3 text-xs">{r.row.email ?? r.row.phone ?? "—"}</td>
                <td className="py-2 pr-3 tabular-nums">{formatDate(r.row.date)}</td>
                <td className="max-w-[260px] truncate py-2 pr-3">{r.row.prestation}</td>
                <td className="py-2 pr-3 tabular-nums">{r.row.price != null ? formatEuro(r.row.price) : "—"}</td>
                <td className="py-2">
                  <Tag tone={VISIT_STATUS[r.status].tone}>{VISIT_STATUS[r.status].label}</Tag>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <p className="mt-3 text-xs text-zinc-500">
        Les nouvelles clientes recevront les rappels par e-mail (clientes existantes, prestations similaires) ;
        chaque e-mail contient un lien « Se désinscrire ».
      </p>
      <div className="mt-5 flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
        <Button variant="secondary" onClick={onCancel}>
          <RotateCcw />
          Annuler
        </Button>
        <Button onClick={onImport} disabled={preview.visits === 0}>
          <FileUp />
          Importer {preview.visits} visite{preview.visits > 1 ? "s" : ""}
        </Button>
      </div>
    </>
  );
}

function Stat({ label, value, hint }: { label: string; value: number; hint?: string }) {
  return (
    <div className="bg-warm p-4">
      <p className="label-caps text-[10px] text-zinc-600">{label}</p>
      <p className="mt-2 font-heading text-3xl text-black">{value}</p>
      {hint && <p className="mt-1 text-[11px] text-zinc-600">{hint}</p>}
    </div>
  );
}
