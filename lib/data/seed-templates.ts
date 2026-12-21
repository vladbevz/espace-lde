import type { EmailTemplate, ReminderType, Settings } from "../types";

export const DEFAULT_SETTINGS: Settings = {
  googleReviewUrl: "https://g.page/r/CaI_BnSDRYJDEBM/review",
  bookingUrl: "https://www.planity.com/lymar-dermo-esthetic-17110-saint-georges-de-didonne",
  senderName: "Anastasiia — Lymar Dermo Esthetic",
};

export const TEMPLATE_VARIABLES = [
  { key: "{prenom}", label: "Prénom" },
  { key: "{prestation}", label: "Prestation" },
  { key: "{date_seance}", label: "Date de séance" },
  { key: "{lien_avis}", label: "Lien avis Google" },
  { key: "{lien_rdv}", label: "Lien réservation" },
] as const;

const SIGNATURE = "Anastasiia — Lymar Dermo Esthetic";

export const DEFAULT_TEMPLATES: EmailTemplate[] = [
  {
    type: "merci_avis",
    subject: "Êtes-vous satisfaite du résultat, {prenom} ?",
    body: `Bonjour {prenom},

Merci pour votre confiance lors de votre retouche du {date_seance} ({prestation}). J'espère que vous êtes ravie du résultat !

Pendant la cicatrisation, pensez à appliquer la crème conseillée et à éviter le soleil, le maquillage et la piscine sur la zone.

Si vous avez apprécié votre expérience, quelques mots sur Google m'aideraient énormément :
{lien_avis}

Au plaisir de vous revoir,
${SIGNATURE}`,
    active: true,
    autoSend: true,
  },
  {
    type: "correction_manquee",
    subject: "Votre retouche vous attend, {prenom}",
    body: `Bonjour {prenom},

Votre séance du {date_seance} ({prestation}) comprend une première retouche. Elle est essentielle pour fixer la couleur et parfaire le résultat dans la durée.

Je n'ai pas encore eu le plaisir de vous revoir : vous pouvez réserver votre créneau ici, en choisissant la retouche correspondante :
{lien_rdv}

N'hésitez pas à me répondre si vous avez la moindre question.

À très bientôt,
${SIGNATURE}`,
    active: true,
    autoSend: true,
  },
  {
    type: "renouvellement",
    subject: "{prenom}, c'est le moment de raviver votre maquillage permanent",
    body: `Bonjour {prenom},

Votre dernière séance ({prestation}) date du {date_seance}. Avec le temps et le soleil, les pigments s'estompent naturellement : c'est le moment idéal pour raviver votre maquillage permanent et retrouver un résultat net.

Vous pouvez réserver votre retouche d'entretien en ligne :
{lien_rdv}

Au plaisir de vous retrouver au cabinet,
${SIGNATURE}`,
    active: true,
    autoSend: true,
  },
  {
    type: "anniversaire",
    subject: "Joyeux anniversaire, {prenom} !",
    body: `Bonjour {prenom},

Je vous souhaite un très joyeux anniversaire ! Que cette nouvelle année vous apporte douceur, sérénité et beaucoup de belles choses.

Au plaisir de vous revoir bientôt :
{lien_rdv}

Avec toute mon affection,
${SIGNATURE}`,
    active: true,
    autoSend: true,
  },
];

export interface TemplateVars {
  prenom: string;
  prestation: string;
  date_seance: string;
  lien_avis: string;
  lien_rdv: string;
}

export function renderTemplate(text: string, vars: TemplateVars): string {
  return text.replace(/\{(prenom|prestation|date_seance|lien_avis|lien_rdv)\}/g, (_, k: keyof TemplateVars) => vars[k]);
}

export const REMINDER_TYPE_LABELS: Record<ReminderType, string> = {
  merci_avis: "Merci & avis",
  correction_manquee: "Retouche manquée",
  renouvellement: "Renouvellement",
  anniversaire: "Anniversaire",
  personnalise: "E-mail personnalisé",
};

/** Display name of a reminder: her own name for custom e-mails. */
export const reminderLabel = (r: { type: ReminderType; customName?: string }) => r.customName ?? REMINDER_TYPE_LABELS[r.type];
