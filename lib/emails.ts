import { renderTemplate, type TemplateVars } from "./data/seed-templates";
import { formatDate } from "./format";
import type { Client, CustomTemplate, EmailTemplate, Prestation, Reminder, Settings, Visit } from "./types";

// Builds the e-mail a reminder would send. Pure: shared by the preview and the (future) sender.

export function reminderVars(
  reminder: Reminder,
  client: Pick<Client, "firstName" | "lastName">,
  visit: Visit | null,
  prestation: Prestation | null,
  settings: Settings,
): TemplateVars {
  return {
    // Imported as "Mme Dupont": no first name, greet with the surname instead
    prenom: client.firstName || (client.lastName ? `Madame ${client.lastName}` : ""),
    prestation: prestation?.name ?? "maquillage permanent",
    date_seance: visit ? formatDate(visit.date) : "",
    lien_avis: settings.googleReviewUrl,
    lien_rdv: settings.bookingUrl,
  };
}

/** Text and sending settings of the template behind a reminder (built-in by type, or her custom one). */
export function templateFor(
  r: Pick<Reminder, "type" | "templateId">,
  templates: EmailTemplate[],
  customTemplates: CustomTemplate[] = [],
): Pick<EmailTemplate, "subject" | "body" | "active" | "autoSend"> | null {
  if (r.type === "personnalise") {
    const t = customTemplates.find((x) => x.id === r.templateId);
    return t ? { subject: t.subject, body: t.body, active: t.active, autoSend: true } : null;
  }
  return templates.find((t) => t.type === r.type) ?? null;
}

export function composeEmail(template: Pick<EmailTemplate, "subject" | "body">, vars: TemplateVars) {
  return { subject: renderTemplate(template.subject, vars), body: renderTemplate(template.body, vars) };
}

export const SAMPLE_VARS = (settings: Settings): TemplateVars => ({
  prenom: "Camille",
  prestation: "Effet poudré + 1ère retouche",
  date_seance: "12/10/2026",
  lien_avis: settings.googleReviewUrl,
  lien_rdv: settings.bookingUrl,
});
