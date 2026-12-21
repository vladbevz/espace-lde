import { describe, expect, it } from "vitest";
import { emailMode, planDispatch, toHtml, toText } from "./dispatch";
import { initialData, type AppData } from "../data/initial-data";
import type { Client, Visit } from "../types";

const TODAY = "2026-12-14";

function client(id: string, over: Partial<Client> = {}): Client {
  return {
    id, firstName: "Camille", lastName: "Exemple", email: `${id}@example.com`, phone: null, birthDate: null, notes: "",
    marketingConsent: true, consentDate: null, source: "manuel", createdAt: "2026-01-01T00:00:00.000Z", deletedAt: null, ...over,
  };
}
const visit = (id: string, clientId: string, date: string, type: Visit["type"] = "procedure"): Visit => ({
  id, clientId, prestationId: "sourcils-poudre", date, type, price: type === "correction" ? 0 : 250, notes: "", source: "manuel",
});

function workspace(over: Partial<AppData> = {}): AppData {
  return { ...initialData(), ...over };
}

describe("emailMode", () => {
  it("defaults to off", () => {
    expect(emailMode(undefined)).toBe("off");
    expect(emailMode("LIVE")).toBe("off");
    expect(emailMode("test")).toBe("test");
    expect(emailMode("live")).toBe("live");
  });
});

describe("planDispatch", () => {
  // Correction 2 days ago → thank-you due yesterday
  const base = () =>
    workspace({
      clients: [client("a"), client("b", { email: null }), client("c", { marketingConsent: false })],
      visits: [
        visit("va1", "a", "2026-11-01"), visit("va2", "a", "2026-12-12", "correction"),
        visit("vb1", "b", "2026-11-01"), visit("vb2", "b", "2026-12-12", "correction"),
        visit("vc1", "c", "2026-11-01"), visit("vc2", "c", "2026-12-12", "correction"),
      ],
    });

  it("sends due reminders only to clients with an e-mail and consent", () => {
    const plan = planDispatch(base(), TODAY);
    expect(plan.send.map((m) => m.reminder.id)).toEqual(["merci_avis:va2"]);
    expect(plan.send[0].to).toBe("a@example.com");
    expect(plan.send[0].subject).toContain("Camille");
    expect(plan.send[0].body).not.toMatch(/\{\w+\}/); // every variable filled
  });

  it("skips reminders already sent or handled", () => {
    const d = base();
    d.reminderStatuses = { "merci_avis:va2": { status: "envoye", updatedAt: "2026-12-13T08:00:00Z" } };
    expect(planDispatch(d, TODAY).send).toEqual([]);
  });

  it("does not send what is not due yet", () => {
    expect(planDispatch(base(), "2026-12-12").send).toEqual([]);
  });

  it("respects a template that is switched off or manual", () => {
    const off = base();
    off.templates = off.templates.map((t) => (t.type === "merci_avis" ? { ...t, active: false } : t));
    expect(planDispatch(off, TODAY).send).toEqual([]);
    const manual = base();
    manual.templates = manual.templates.map((t) => (t.type === "merci_avis" ? { ...t, autoSend: false } : t));
    expect(planDispatch(manual, TODAY).send).toEqual([]);
  });

  it("caps the daily volume and reports the rest", () => {
    const clients = Array.from({ length: 5 }, (_, i) => client(`c${i}`));
    const visits = clients.flatMap((c) => [visit(`${c.id}p`, c.id, "2026-11-01"), visit(`${c.id}r`, c.id, "2026-12-12", "correction")]);
    const plan = planDispatch(workspace({ clients, visits }), TODAY, { limit: 3 });
    expect(plan.send).toHaveLength(3);
    expect(plan.deferred).toBe(2);
  });

  it("can target chosen reminders", () => {
    const plan = planDispatch(base(), TODAY, { onlyIds: ["merci_avis:va2"] });
    expect(plan.send).toHaveLength(1);
  });
});

describe("e-mail rendering", () => {
  it("escapes HTML, links URLs and always carries the unsubscribe link", () => {
    const html = toHtml("Bonjour <b>Léa</b>\nhttps://example.com/x", "https://espace.example/desinscription?c=1&t=2");
    expect(html).toContain("Bonjour &lt;b&gt;Léa&lt;/b&gt;<br>");
    expect(html).toContain('<a href="https://example.com/x"');
    expect(html).toContain("Se désinscrire");
    expect(toText("Bonjour", "https://u")).toContain("Se désinscrire : https://u");
  });
});

describe("planDispatch — her own e-mails", () => {
  it("sends a custom template with its own text", () => {
    const d = workspace({
      clients: [client("a")],
      visits: [visit("v1", "a", "2026-12-13")],
      customTemplates: [
        {
          id: "t1", name: "Soins", zone: "sourcils", prestationId: null, delayDays: 1, subject: "Vos sourcils, {prenom}",
          body: "Après votre {prestation} du {date_seance}", active: true, createdAt: "2026-12-01T00:00:00Z",
        },
      ],
    });
    const plan = planDispatch(d, TODAY);
    expect(plan.send.map((m) => m.reminder.id)).toEqual(["personnalise:t1:v1"]);
    expect(plan.send[0].subject).toBe("Vos sourcils, Camille");
    expect(plan.send[0].body).toContain("13/12/2026");
  });
});

describe("planDispatch — texts per service or zone", () => {
  const withVariants = (variants: AppData["templateVariants"]) =>
    workspace({
      clients: [client("a")],
      visits: [visit("va1", "a", "2026-11-01"), visit("va2", "a", "2026-12-12", "correction")],
      templateVariants: variants,
    });
  const zoneText = { id: "z", type: "merci_avis" as const, zone: "sourcils", prestationId: null, subject: "Zone {prenom}", body: "Zone" };
  const serviceText = { id: "s", type: "merci_avis" as const, zone: null, prestationId: "sourcils-poudre", subject: "Service", body: "Service" };

  it("uses the general text when none is written for the service", () => {
    expect(planDispatch(withVariants([]), TODAY).send[0].subject).not.toMatch(/^Zone|^Service/);
  });
  it("prefers the zone text over the general one", () => {
    expect(planDispatch(withVariants([zoneText]), TODAY).send[0].subject).toBe("Zone Camille");
  });
  it("prefers the service text over the zone text", () => {
    expect(planDispatch(withVariants([zoneText, serviceText]), TODAY).send[0].subject).toBe("Service");
  });
  it("ignores texts written for another type, and keeps the base switch", () => {
    const other = { ...serviceText, type: "renouvellement" as const };
    expect(planDispatch(withVariants([other]), TODAY).send[0].subject).not.toBe("Service");
    const off = withVariants([serviceText]);
    off.templates = off.templates.map((t) => (t.type === "merci_avis" ? { ...t, active: false } : t));
    expect(planDispatch(off, TODAY).send).toEqual([]);
  });
});
