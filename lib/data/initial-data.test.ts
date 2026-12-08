import { describe, expect, it } from "vitest";
import { initialData } from "./initial-data";
import { computeReminders } from "../reminders";

describe("initial data", () => {
  it("starts with no client data but a full catalogue and templates", () => {
    const d = initialData();
    expect(d.clients).toEqual([]);
    expect(d.visits).toEqual([]);
    expect(d.emailLogs).toEqual([]);
    expect(d.prestations.length).toBeGreaterThan(30);
    expect(d.templates.map((t) => t.type).sort()).toEqual(["anniversaire", "correction_manquee", "merci_avis", "renouvellement"]);
    expect(computeReminders(d.clients, d.visits, d.prestations, "2026-12-08")).toEqual([]);
  });

  it("returns independent copies", () => {
    const a = initialData();
    a.prestations[0].name = "changed";
    expect(initialData().prestations[0].name).not.toBe("changed");
  });
});
