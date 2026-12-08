import * as React from "react";
import { ChevronDown } from "lucide-react";
import { cn } from "@/lib/utils";
import { reminderBucket, type ReminderBucket } from "@/lib/reminders";
import { REMINDER_STATUS_LABELS } from "@/lib/format";
import type { Reminder } from "@/lib/types";

export function PageHeader({
  eyebrow,
  title,
  description,
  actions,
}: {
  eyebrow?: string;
  title: string;
  description?: React.ReactNode;
  actions?: React.ReactNode;
}) {
  return (
    <header className="mb-6 flex flex-col gap-4 border-b border-zinc-100 pb-5 md:mb-8 md:flex-row md:items-end md:justify-between">
      <div className="min-w-0">
        {eyebrow && <p className="label-caps mb-2">{eyebrow}</p>}
        <h1 className="font-heading text-3xl leading-tight text-black md:text-4xl">{title}</h1>
        {description && <p className="mt-2 max-w-2xl text-sm text-zinc-500">{description}</p>}
      </div>
      {actions && <div className="flex shrink-0 flex-wrap gap-2">{actions}</div>}
    </header>
  );
}

export function SectionTitle({ children, action, className }: { children: React.ReactNode; action?: React.ReactNode; className?: string }) {
  return (
    <div className={cn("mb-3 flex items-end justify-between gap-3", className)}>
      <h2 className="font-heading text-xl text-black md:text-2xl">{children}</h2>
      {action}
    </div>
  );
}

export function Section({ className, ...props }: React.ComponentProps<"section">) {
  return <section className={cn("border border-zinc-200 bg-white p-4 md:p-6", className)} {...props} />;
}

export type Tone = "red" | "amber" | "grey" | "green" | "black" | "warm";

const TONES: Record<Tone, string> = {
  red: "border-red-200 text-red-700 bg-red-50/40",
  amber: "border-amber-300 text-amber-800 bg-amber-50/40",
  grey: "border-zinc-200 text-zinc-600 bg-white",
  green: "border-emerald-200 text-emerald-700 bg-emerald-50/40",
  black: "border-black text-black bg-white",
  warm: "border-warm text-zinc-700 bg-warm",
};

export function Tag({ tone = "grey", className, ...props }: React.ComponentProps<"span"> & { tone?: Tone }) {
  return (
    <span
      className={cn(
        "inline-flex h-5 shrink-0 items-center gap-1 border px-1.5 text-[10px] font-medium uppercase tracking-wider whitespace-nowrap",
        TONES[tone],
        className,
      )}
      {...props}
    />
  );
}

const BUCKET_TONE: Record<ReminderBucket, Tone> = { en_retard: "red", semaine: "amber", a_venir: "grey", traite: "green" };
const BUCKET_LABEL: Record<ReminderBucket, string> = {
  en_retard: "En retard",
  semaine: "Cette semaine",
  a_venir: "Prévu",
  traite: "Traité",
};

/** Status badge: red = overdue, amber = this week, grey = planned, green = handled. */
export function ReminderStatusBadge({ reminder, today }: { reminder: Pick<Reminder, "status" | "dueDate">; today: string }) {
  const bucket = reminderBucket(reminder, today);
  if (bucket === "traite") {
    const tone: Tone = reminder.status === "envoye" ? "green" : "grey";
    return <Tag tone={tone}>{REMINDER_STATUS_LABELS[reminder.status]}</Tag>;
  }
  return (
    <span className="inline-flex gap-1">
      <Tag tone={BUCKET_TONE[bucket]}>{BUCKET_LABEL[bucket]}</Tag>
      {reminder.status === "a_valider" && <Tag tone="black">À valider</Tag>}
    </span>
  );
}

export function EmptyState({ title, children, className }: { title: string; children?: React.ReactNode; className?: string }) {
  return (
    <div className={cn("flex flex-col items-center justify-center border border-dashed border-zinc-200 px-6 py-10 text-center", className)}>
      <p className="font-heading text-lg text-black">{title}</p>
      {children && <div className="mt-2 max-w-sm text-sm text-zinc-500">{children}</div>}
    </div>
  );
}

export function Field({
  label,
  hint,
  children,
  className,
  htmlFor,
}: {
  label: string;
  hint?: React.ReactNode;
  children: React.ReactNode;
  className?: string;
  htmlFor?: string;
}) {
  return (
    <div className={cn("flex min-w-0 flex-col gap-1.5", className)}>
      <label htmlFor={htmlFor} className="label-caps">
        {label}
      </label>
      {children}
      {hint && <p className="text-xs text-zinc-500">{hint}</p>}
    </div>
  );
}

/** Native select: best UX on phones, styled like the inputs. `className` sizes the wrapper. */
export function NativeSelect({ className, children, ...props }: React.ComponentProps<"select">) {
  return (
    <div className={cn("relative min-w-0", className)}>
      <select
        className="h-10 w-full min-w-0 appearance-none border border-input bg-white pr-8 pl-3 text-base text-black outline-none focus-visible:border-black md:text-sm"
        {...props}
      >
        {children}
      </select>
      <ChevronDown className="pointer-events-none absolute top-1/2 right-3 size-3.5 -translate-y-1/2 text-zinc-500" />
    </div>
  );
}

export function Loading() {
  return (
    <div className="flex min-h-[40vh] items-center justify-center">
      <span className="label-caps animate-pulse">Chargement…</span>
    </div>
  );
}
