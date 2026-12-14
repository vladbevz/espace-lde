import { differenceInCalendarDays, format, parseISO } from "date-fns";
import { fr } from "date-fns/locale";
import type { ReminderStatus, ReminderType, VisitType } from "./types";

// fr-FR formatting helpers. All UI strings are French.

export const formatDate = (iso: string) => format(parseISO(iso), "dd/MM/yyyy");
export const formatDateTime = (iso: string) => format(parseISO(iso), "dd/MM/yyyy 'à' HH:mm");
export const formatDateLong = (iso: string) => format(parseISO(iso), "EEEE d MMMM yyyy", { locale: fr });
export const formatMonth = (iso: string) => format(parseISO(iso), "MMM yy", { locale: fr });

const euro = new Intl.NumberFormat("fr-FR", { style: "currency", currency: "EUR", maximumFractionDigits: 0 });
export const formatEuro = (n: number) => euro.format(n);

export const formatPriceRange = (min: number, max: number | null) =>
  max != null && max !== min ? `${min}–${max} €` : formatEuro(min);

export function formatDuration(min: number) {
  const h = Math.floor(min / 60);
  const m = min % 60;
  if (h === 0) return `${m} min`;
  return m === 0 ? `${h}h` : `${h}h${String(m).padStart(2, "0")}`;
}

export function relativeDays(iso: string, today: string) {
  const d = differenceInCalendarDays(parseISO(iso), parseISO(today));
  if (d === 0) return "aujourd'hui";
  if (d === 1) return "demain";
  if (d === -1) return "hier";
  return d > 0 ? `dans ${d} j` : `il y a ${-d} j`;
}

export const fullName = (c: { firstName: string; lastName: string }) => `${c.firstName} ${c.lastName}`.trim();

export const VISIT_TYPE_LABELS: Record<VisitType, string> = {
  procedure: "Procédure",
  correction: "Retouche",
  entretien: "Entretien",
  soin: "Soin",
  consultation: "Consultation",
};

export const REMINDER_STATUS_LABELS: Record<ReminderStatus, string> = {
  prevu: "Prévu",
  a_valider: "À valider",
  envoye: "Envoyé",
  deja_reserve: "Déjà réservé",
  contacte: "Contactée",
  ignore: "Ignoré",
};

export const REMINDER_TYPE_DESCRIPTIONS: Record<ReminderType, string> = {
  merci_avis: "Le lendemain d'une retouche : remerciement + lien vers l'avis Google.",
  correction_manquee: "La retouche incluse n'a pas été faite dans les délais.",
  renouvellement: "Rappel d'entretien après la dernière séance sur la zone.",
  anniversaire: "Message d'anniversaire (option, avec consentement).",
  personnalise: "E-mail que vous avez créé, envoyé quelques jours après une prestation.",
};
