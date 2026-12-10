import { describe, expect, it } from "vitest";
import { buildDemoData, DEMO_PREFIX } from "./demo-data";
import { initialData } from "./initial-data";
import { computeReminders, reminderGroup } from "../reminders";

const TODAY = "2026-12-10";

describe("demo data", () => {
  const d = initialData();
  const demo = buildDemoData(TODAY, d.prestations);

  it("is fictional and clearly marked", () => {
    expect(demo.clients.length).toBe(30);
    for (const c of demo.clients) {
      expect(c.id.startsWith(DEMO_PREFIX)).toBe(true);
      if (c.email) expect(c.email).toMatch(/@example\.com$/);
      expect(c.phone).toMatch(/^\+33 6 39 98 \d\d \d\d$/); // ARCEP range reserved for fiction
    }
    for (const v of demo.visits) expect(v.id.startsWith(DEMO_PREFIX)).toBe(true);
  });

  it("only uses known services, past dates and existing clients", () => {
    const prestations = new Set(d.prestations.map((p) => p.id));
    const clients = new Set(demo.clients.map((c) => c.id));
    for (const v of demo.visits) {
      expect(prestations.has(v.prestationId)).toBe(true);
      expect(clients.has(v.clientId)).toBe(true);
      expect(v.date <= TODAY).toBe(true);
      if (v.type === "correction") expect(v.price).toBe(0);
    }
    for (const c of demo.clients) if (c.birthDate) expect(Number.isNaN(Date.parse(c.birthDate))).toBe(false);
  });

  it("gives every reminder screen something to show", () => {
    const rs = computeReminders(demo.clients, demo.visits, d.prestations, TODAY, { templates: d.templates });
    const types = new Set(rs.map((r) => r.type));
    expect([...types].sort()).toEqual(["anniversaire", "correction_manquee", "merci_avis", "renouvellement"]);
    const groups = new Set(rs.map((r) => reminderGroup(r, TODAY)));
    expect(groups.has("prochain")).toBe(true);
    expect(groups.has("a_contacter")).toBe(true);
  });

  it("is the same for the same day", () => {
    expect(buildDemoData(TODAY, d.prestations)).toEqual(demo);
  });
});
