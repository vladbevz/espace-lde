import { describe, expect, it } from "vitest";
import { campaignAudience, renderCampaign } from "./campaigns";
import { SEED_PRESTATIONS } from "./data/seed-prestations";
import { DEFAULT_SETTINGS } from "./data/seed-templates";
import type { Client, Visit } from "./types";

const TODAY = "2026-12-14";
const client = (id: string, over: Partial<Client> = {}): Client => ({
  id, firstName: "Camille", lastName: "Exemple", email: `${id}@example.com`, phone: null, birthDate: null, notes: "",
  marketingConsent: true, consentDate: null, source: "manuel", createdAt: "2026-01-01T00:00:00Z", deletedAt: null, ...over,
});
const lips = SEED_PRESTATIONS.find((p) => p.zone === "levres")!;
const brows = SEED_PRESTATIONS.find((p) => p.zone === "sourcils")!;
const visit = (clientId: string, prestationId: string, date: string): Visit => ({
  id: `${clientId}-${date}`, clientId, prestationId, date, type: "procedure", price: 0, notes: "", source: "manuel",
});

describe("campaignAudience", () => {
  const clients = [
    client("a"),
    client("b"),
    client("c"),
    client("no-mail", { email: null }),
    client("no-consent", { marketingConsent: false }),
    client("deleted", { deletedAt: "2026-06-01T00:00:00Z" }),
  ];
  const visits = [visit("a", lips.id, "2026-10-01"), visit("b", brows.id, "2025-01-10"), visit("no-mail", lips.id, "2026-10-01")];
  const ids = (zone: string | null, sinceMonths: number | null) =>
    campaignAudience(clients, visits, SEED_PRESTATIONS, { zone, sinceMonths }, TODAY).map((c) => c.id);

  it("takes every client with an e-mail and consent, visits or not", () => {
    expect(ids(null, null)).toEqual(["a", "b", "c"]);
  });
  it("filters by zone", () => {
    expect(ids("levres", null)).toEqual(["a"]);
    expect(ids("sourcils", null)).toEqual(["b"]);
  });
  it("filters by last visit", () => {
    expect(ids(null, 6)).toEqual(["a"]);
    expect(ids(null, 24)).toEqual(["a", "b"]);
  });
});

describe("renderCampaign", () => {
  it("fills the first name and links", () => {
    const out = renderCampaign("Bonjour {prenom}, -20 % : {lien_rdv} {autre}", client("a", { firstName: "Léa" }), DEFAULT_SETTINGS);
    expect(out).toBe(`Bonjour Léa, -20 % : ${DEFAULT_SETTINGS.bookingUrl} {autre}`);
  });
  it("greets by surname when the first name is unknown", () => {
    expect(renderCampaign("Bonjour {prenom}", client("a", { firstName: "" }), DEFAULT_SETTINGS)).toBe("Bonjour Madame Exemple");
  });
});
