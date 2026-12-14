import { parseISO, subMonths } from "date-fns";
import { toISODate } from "./reminders";
import type { Campaign, CampaignAudience, Client, Prestation, Settings, Visit } from "./types";

// Campaigns: one-off e-mails she writes herself. Pure helpers shared by the page and the server sender.

export const CAMPAIGN_VARIABLES = [
  { key: "{prenom}", label: "Prénom" },
  { key: "{lien_rdv}", label: "Lien réservation" },
  { key: "{lien_avis}", label: "Lien avis Google" },
] as const;

export const ANY_AUDIENCE: CampaignAudience = { zone: null, sinceMonths: null };

export const PERIOD_OPTIONS = [
  { value: null, label: "Toutes" },
  { value: 6, label: "Venues depuis 6 mois" },
  { value: 12, label: "Depuis 1 an" },
  { value: 24, label: "Depuis 2 ans" },
] as const;

/** Clients who would receive the campaign: e-mail + consent, not deleted, matching the filters. */
export function campaignAudience(
  clients: Client[],
  visits: Visit[],
  prestations: Prestation[],
  audience: CampaignAudience,
  today: string,
): Client[] {
  const zoneOf = new Map(prestations.map((p) => [p.id, p.zone]));
  const since = audience.sinceMonths ? toISODate(subMonths(parseISO(today), audience.sinceMonths)) : null;
  const zoneClients = new Set<string>();
  const lastVisit = new Map<string, string>();
  for (const v of visits) {
    if (audience.zone && zoneOf.get(v.prestationId) === audience.zone) zoneClients.add(v.clientId);
    const l = lastVisit.get(v.clientId);
    if (!l || v.date > l) lastVisit.set(v.clientId, v.date);
  }
  return clients.filter((c) => {
    if (c.deletedAt || !c.email || !c.marketingConsent) return false;
    if (audience.zone && !zoneClients.has(c.id)) return false;
    if (since) {
      const last = lastVisit.get(c.id);
      if (!last || last < since) return false;
    }
    return true;
  });
}

/** Fills {prenom}, {lien_rdv} and {lien_avis}; unknown braces are left as typed. */
export function renderCampaign(text: string, client: Pick<Client, "firstName" | "lastName">, settings: Settings): string {
  const prenom = client.firstName || (client.lastName ? `Madame ${client.lastName}` : "");
  return text
    .replace(/\{prenom\}/g, prenom)
    .replace(/\{lien_rdv\}/g, settings.bookingUrl)
    .replace(/\{lien_avis\}/g, settings.googleReviewUrl);
}

export const campaignReady = (c: Pick<Campaign, "subject" | "body">) => c.subject.trim() !== "" && c.body.trim() !== "";
