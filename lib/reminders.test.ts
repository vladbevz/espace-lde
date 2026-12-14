import { describe, expect, it } from "vitest";
import {
  computeReminders,
  newReminders,
  nextBirthday,
  reminderBucket,
  reminderGroup,
  suggestVisit,
  zoneKeyOf,
} from "./reminders";
import { SEED_PRESTATIONS } from "./data/seed-prestations";
import type { Client, CustomTemplate, Reminder, Visit } from "./types";

const P = SEED_PRESTATIONS;
const TODAY = "2026-12-07";

function client(over: Partial<Client> = {}): Client {
  return {
    id: "c1",
    firstName: "Camille",
    lastName: "Martin",
    email: "camille.martin@example.com",
    phone: "+33 6 12 34 56 78",
    birthDate: null,
    notes: "",
    marketingConsent: true,
    consentDate: "2024-01-01",
    source: "planity",
    createdAt: "2024-01-01T10:00:00.000Z",
    deletedAt: null,
    ...over,
  };
}

let seq = 0;
function visit(over: Partial<Visit> & Pick<Visit, "prestationId" | "date" | "type">): Visit {
  seq += 1;
  return { id: `v${seq}`, clientId: "c1", price: 0, notes: "", source: "manuel", ...over };
}

const byType = (rs: ReturnType<typeof computeReminders>, type: string) => rs.filter((r) => r.type === type);

describe("rule 1 — merci_avis", () => {
  it("is due the day after a correction", () => {
    const corr = visit({ prestationId: "sourcils-poudre", date: "2026-12-06", type: "correction" });
    const rs = computeReminders([client()], [corr], P, TODAY);
    const merci = byType(rs, "merci_avis");
    expect(merci).toHaveLength(1);
    expect(merci[0]).toMatchObject({ dueDate: "2026-12-07", visitId: corr.id, status: "prevu", block: null });
  });

  it("is not created for a procedure or an entretien", () => {
    const vs = [
      visit({ prestationId: "sourcils-poudre", date: "2026-12-06", type: "procedure" }),
      visit({ prestationId: "sourcils-retouche-1a", date: "2026-12-06", type: "entretien" }),
    ];
    expect(byType(computeReminders([client()], vs, P, TODAY), "merci_avis")).toHaveLength(0);
  });

  it("disappears once stale (more than 14 days overdue)", () => {
    const corr = visit({ prestationId: "sourcils-poudre", date: "2026-11-01", type: "correction" });
    expect(byType(computeReminders([client()], [corr], P, TODAY), "merci_avis")).toHaveLength(0);
  });
});

describe("rule 2 — correction_manquee", () => {
  it("fires correctionDelayDays + 21 days after a procedure without correction", () => {
    const proc = visit({ prestationId: "sourcils-poudre", date: "2026-10-01", type: "procedure" });
    const [r] = byType(computeReminders([client()], [proc], P, TODAY), "correction_manquee");
    // 42 + 21 = 63 days after 2026-10-01
    expect(r.dueDate).toBe("2026-12-03");
    expect(reminderBucket(r, TODAY)).toBe("en_retard");
  });

  it("uses the zone-specific delay (eyes: 49 days)", () => {
    const proc = visit({ prestationId: "yeux-liner-poudre", date: "2026-10-01", type: "procedure" });
    const [r] = byType(computeReminders([client()], [proc], P, TODAY), "correction_manquee");
    expect(r.dueDate).toBe("2026-12-10");
  });

  it("is cancelled by a correction in the same zone", () => {
    const vs = [
      visit({ prestationId: "sourcils-poudre", date: "2026-10-01", type: "procedure" }),
      visit({ prestationId: "sourcils-poudre", date: "2026-11-15", type: "correction" }),
    ];
    expect(byType(computeReminders([client()], vs, P, TODAY), "correction_manquee")).toHaveLength(0);
  });

  it("is NOT cancelled by a correction in another zone", () => {
    const vs = [
      visit({ prestationId: "sourcils-poudre", date: "2026-10-01", type: "procedure" }),
      visit({ prestationId: "levres-candy", date: "2026-11-15", type: "correction" }),
    ];
    expect(byType(computeReminders([client()], vs, P, TODAY), "correction_manquee")).toHaveLength(1);
  });

  it("is not created for services without included correction", () => {
    const proc = visit({ prestationId: "taches-naturel", date: "2026-10-01", type: "procedure" });
    expect(byType(computeReminders([client()], [proc], P, TODAY), "correction_manquee")).toHaveLength(0);
  });
});

describe("rule 3 — renouvellement", () => {
  it("is due renewalDelayDays after the latest visit of the zone", () => {
    const vs = [
      visit({ prestationId: "levres-candy", date: "2025-10-01", type: "procedure" }),
      visit({ prestationId: "levres-candy", date: "2025-11-12", type: "correction" }),
    ];
    const [r] = byType(computeReminders([client()], vs, P, TODAY), "renouvellement");
    expect(r).toMatchObject({ dueDate: "2026-11-12", zone: "levres", visitId: vs[1].id });
  });

  it("is computed per zone (brows + lips → two reminders)", () => {
    const vs = [
      visit({ prestationId: "sourcils-poudre", date: "2026-03-01", type: "correction" }),
      visit({ prestationId: "levres-candy", date: "2026-04-01", type: "correction" }),
    ];
    const rs = byType(computeReminders([client()], vs, P, TODAY), "renouvellement");
    expect(rs.map((r) => r.zone).sort()).toEqual(["levres", "sourcils"]);
  });

  it("uses the soin delay (lashlift: 56 days) and zone-less services as their own key", () => {
    const vs = [
      visit({ prestationId: "soin-lashlift", date: "2026-11-01", type: "soin" }),
      visit({ prestationId: "soin-combo", date: "2026-11-02", type: "soin" }),
      visit({ prestationId: "soin-teinture", date: "2026-11-03", type: "soin" }),
    ];
    const rs = byType(computeReminders([client()], vs, P, TODAY), "renouvellement");
    expect(rs.map((r) => [r.zone, r.dueDate])).toEqual([
      ["lashlift", "2026-12-27"],
      ["p:soin-combo", "2026-12-28"],
    ]);
  });

  it("is skipped when the delay is not set (null)", () => {
    const v = visit({ prestationId: "trico-1", date: "2025-01-01", type: "procedure" });
    expect(byType(computeReminders([client()], [v], P, TODAY), "renouvellement")).toHaveLength(0);
  });
});

describe("rule 4 — recomputation on a newer visit", () => {
  it("moves the renewal to the newest visit and drops the old reminder", () => {
    const old = visit({ prestationId: "sourcils-poudre", date: "2025-11-01", type: "correction" });
    const before = computeReminders([client()], [old], P, TODAY);
    expect(byType(before, "renouvellement")[0].dueDate).toBe("2026-11-01");

    const entretien = visit({ prestationId: "sourcils-retouche-1a", date: "2026-12-07", type: "entretien" });
    const after = computeReminders([client()], [old, entretien], P, TODAY);
    const renewals = byType(after, "renouvellement");
    expect(renewals).toHaveLength(1);
    expect(renewals[0]).toMatchObject({ dueDate: "2027-12-07", visitId: entretien.id });
    expect(newReminders(before, after).map((r) => r.id)).toContain(`renouvellement:${entretien.id}`);
  });

  it("a same-day correction outranks the procedure (type order on ties)", () => {
    const vs = [
      visit({ prestationId: "sourcils-poudre", date: "2026-10-01", type: "correction" }),
      visit({ prestationId: "sourcils-poudre", date: "2026-10-01", type: "procedure" }),
    ];
    const rs = computeReminders([client()], vs, P, TODAY);
    expect(byType(rs, "correction_manquee")).toHaveLength(0);
  });
});

describe("rule 5 — anniversaire", () => {
  it("needs a birth date and marketing consent", () => {
    expect(byType(computeReminders([client({ birthDate: "1990-12-20" })], [], P, TODAY), "anniversaire")).toHaveLength(1);
    expect(byType(computeReminders([client()], [], P, TODAY), "anniversaire")).toHaveLength(0);
    expect(
      byType(computeReminders([client({ birthDate: "1990-12-20", marketingConsent: false })], [], P, TODAY), "anniversaire"),
    ).toHaveLength(0);
  });

  it("targets the next occurrence, keeping a 7-day grace period", () => {
    expect(nextBirthday("1990-12-20", TODAY)).toBe("2026-12-20");
    expect(nextBirthday("1990-12-01", TODAY)).toBe("2026-12-01"); // 6 days ago: still listed
    expect(nextBirthday("1990-11-29", TODAY)).toBe("2027-11-29"); // 8 days ago: next year
    expect(nextBirthday("1992-02-29", "2027-01-10")).toBe("2027-02-28");
  });

  it("is skipped when the template is inactive", () => {
    const rs = computeReminders([client({ birthDate: "1990-12-20" })], [], P, TODAY, {
      templates: [{ type: "anniversaire", active: false, autoSend: true }],
    });
    expect(rs).toHaveLength(0);
  });
});

describe("rule 6 — blocked reminders", () => {
  const corr = () => visit({ prestationId: "sourcils-poudre", date: "2026-12-06", type: "correction" });

  it("flags clients without e-mail", () => {
    const [r] = computeReminders([client({ email: null })], [corr()], P, TODAY);
    expect(r.block).toBe("no_email");
  });

  it("flags clients without consent", () => {
    const [r] = computeReminders([client({ marketingConsent: false })], [corr()], P, TODAY);
    expect(r.block).toBe("no_consent");
  });

  it("ignores soft-deleted clients", () => {
    expect(computeReminders([client({ deletedAt: "2026-01-01" })], [corr()], P, TODAY)).toHaveLength(0);
  });
});

describe("rule 7 — manual statuses survive recomputation", () => {
  it("keeps envoye / deja_reserve / ignore, even when stale", () => {
    const v = visit({ prestationId: "sourcils-poudre", date: "2026-10-01", type: "correction" });
    const id = `merci_avis:${v.id}`;
    // due 2026-10-02 → 66 days overdue → stale without a stored status
    expect(byType(computeReminders([client()], [v], P, TODAY), "merci_avis")).toHaveLength(0);

    for (const status of ["envoye", "deja_reserve", "ignore"] as const) {
      const rs = computeReminders([client()], [v], P, TODAY, {
        stored: { [id]: { status, updatedAt: "2026-10-02T09:00:00.000Z" } },
      });
      expect(byType(rs, "merci_avis")[0].status).toBe(status);
    }
  });

  it("a renewal sent once is not sent again (same anchor visit)", () => {
    const v = visit({ prestationId: "sourcils-poudre", date: "2024-01-01", type: "correction" });
    const stored = { [`renouvellement:${v.id}`]: { status: "envoye" as const, updatedAt: "2025-01-01T09:00:00.000Z" } };
    const rs = byType(computeReminders([client()], [v], P, TODAY, { stored }), "renouvellement");
    expect(rs).toHaveLength(1);
    expect(rs[0].status).toBe("envoye");
  });

  it("a new visit creates a fresh reminder instead of reusing the handled one", () => {
    const v = visit({ prestationId: "sourcils-poudre", date: "2025-12-01", type: "correction" });
    const stored = { [`renouvellement:${v.id}`]: { status: "deja_reserve" as const, updatedAt: TODAY } };
    const next = visit({ prestationId: "sourcils-retouche-1a", date: "2026-12-07", type: "entretien" });
    const [r] = byType(computeReminders([client()], [v, next], P, TODAY, { stored }), "renouvellement");
    expect(r).toMatchObject({ visitId: next.id, status: "prevu" });
  });
});

describe("validation & buckets", () => {
  const corr = () => visit({ prestationId: "sourcils-poudre", date: "2025-12-10", type: "correction" });

  it("manual-validation templates mark reminders due within 7 days as à valider", () => {
    const templates = [{ type: "renouvellement" as const, active: true, autoSend: false }];
    const [r] = byType(computeReminders([client()], [corr()], P, TODAY, { templates }), "renouvellement");
    expect(r.dueDate).toBe("2026-12-10");
    expect(r.status).toBe("a_valider");
  });

  it("does not mark far-away reminders as à valider", () => {
    const templates = [{ type: "renouvellement" as const, active: true, autoSend: false }];
    const v = visit({ prestationId: "sourcils-poudre", date: "2026-06-01", type: "correction" });
    const [r] = byType(computeReminders([client()], [v], P, TODAY, { templates }), "renouvellement");
    expect(r.status).toBe("prevu");
  });

  it("splits by date boundaries", () => {
    const at = (dueDate: string) => reminderBucket({ status: "prevu", dueDate }, TODAY);
    expect(at("2026-12-06")).toBe("en_retard");
    expect(at("2026-12-07")).toBe("semaine");
    expect(at("2026-12-14")).toBe("semaine");
    expect(at("2026-12-15")).toBe("a_venir");
    expect(reminderBucket({ status: "ignore", dueDate: "2026-12-06" }, TODAY)).toBe("traite");
  });

  it("groups reminders for the automatic-sending screen", () => {
    const g = (over: Partial<Pick<Reminder, "status" | "dueDate" | "block">>) =>
      reminderGroup({ status: "prevu", dueDate: TODAY, block: null, ...over }, TODAY);
    expect(g({})).toBe("prochain");
    expect(g({ dueDate: "2027-05-01" })).toBe("prochain");
    expect(g({ dueDate: "2026-01-01" })).toBe("prochain"); // overdue: leaves with the next automatic run
    expect(g({ block: "no_email", dueDate: "2026-01-01" })).toBe("a_contacter");
    expect(g({ block: "no_email", dueDate: "2026-12-14" })).toBe("a_contacter");
    expect(g({ block: "no_email", dueDate: "2026-12-15" })).toBeNull(); // too early to call
    expect(g({ block: "no_consent" })).toBeNull(); // refused messages: never chased
    expect(g({ status: "contacte", block: "no_email" })).toBe("traite");
    expect(g({ status: "deja_reserve" })).toBe("traite");
  });

  it("renouvellement never goes stale: a lapsed client is reminded once", () => {
    const old = visit({ prestationId: "sourcils-poudre", date: "2023-03-01", type: "correction" }); // due 2024-02-29
    const [r] = byType(computeReminders([client()], [old], P, TODAY), "renouvellement");
    expect(r).toMatchObject({ dueDate: "2024-02-29", status: "prevu" });
    expect(reminderBucket(r, TODAY)).toBe("en_retard");
  });

  it("correction_manquee cut-off is inclusive at 120 days", () => {
    const keep = visit({ prestationId: "sourcils-poudre", date: "2026-06-07", type: "procedure" }); // due 2026-08-09 → 120 days
    const drop = visit({ prestationId: "levres-candy", date: "2026-06-06", type: "procedure" }); // due 2026-08-08 → 121 days
    const rs = byType(computeReminders([client()], [keep, drop], P, TODAY), "correction_manquee");
    expect(rs.map((r) => r.zone)).toEqual(["sourcils"]);
  });
});

describe("suggestVisit", () => {
  const poudre = P.find((p) => p.id === "sourcils-poudre")!;

  it("suggests a free correction when the procedure has no correction yet", () => {
    const proc = visit({ prestationId: "sourcils-poil", date: "2026-10-20", type: "procedure" });
    const s = suggestVisit("c1", poudre, TODAY, [proc], P);
    expect(s).toMatchObject({ type: "correction", price: 0, prestationId: "sourcils-poil" });
    expect(s.correctionOf?.id).toBe(proc.id);
  });

  it("suggests a procedure when the correction was already done", () => {
    const vs = [
      visit({ prestationId: "sourcils-poudre", date: "2026-09-01", type: "procedure" }),
      visit({ prestationId: "sourcils-poudre", date: "2026-10-15", type: "correction" }),
    ];
    expect(suggestVisit("c1", poudre, TODAY, vs, P)).toMatchObject({ type: "procedure", price: 250 });
  });

  it("suggests a procedure when the old procedure is too far in the past", () => {
    const proc = visit({ prestationId: "sourcils-poudre", date: "2025-01-01", type: "procedure" });
    expect(suggestVisit("c1", poudre, TODAY, [proc], P).type).toBe("procedure");
  });

  it("keeps the service's own type for entretien and soins", () => {
    const lash = P.find((p) => p.id === "soin-lashlift")!;
    expect(suggestVisit("c1", lash, TODAY, [], P)).toMatchObject({ type: "soin", price: 50 });
    expect(zoneKeyOf(lash)).toBe("lashlift");
  });
});

describe("rule 8 — her own automatic e-mails", () => {
  const lips = P.find((p) => p.zone === "levres")!;
  const tpl = (over: Partial<CustomTemplate> = {}): CustomTemplate => ({
    id: "t1",
    name: "Soins lèvres",
    zone: "levres",
    prestationId: null,
    delayDays: 1,
    subject: "Vos lèvres",
    body: "Bonjour {prenom}",
    active: true,
    createdAt: "2026-12-01T09:00:00.000Z",
    ...over,
  });
  const run = (visits: Visit[], t: CustomTemplate, today = TODAY) =>
    byType(computeReminders([client()], visits, P, today, { customTemplates: [t] }), "personnalise");

  it("follows every visit of the zone after the delay, named after the template", () => {
    const v = visit({ prestationId: lips.id, date: "2026-12-05", type: "procedure" });
    const r = run([v], tpl({ delayDays: 2 }));
    expect(r).toHaveLength(1);
    expect(r[0]).toMatchObject({ id: `personnalise:t1:${v.id}`, dueDate: "2026-12-07", templateId: "t1", customName: "Soins lèvres" });
  });

  it("can target a single service", () => {
    const v = visit({ prestationId: lips.id, date: "2026-12-05", type: "procedure" });
    const other = visit({ prestationId: "sourcils-poudre", date: "2026-12-05", type: "procedure" });
    expect(run([v, other], tpl({ zone: null, prestationId: "sourcils-poudre" })).map((r) => r.visitId)).toEqual([other.id]);
  });

  it("ignores consultations, visits before the template existed, and switched-off templates", () => {
    const consult = visit({ prestationId: lips.id, date: "2026-12-05", type: "consultation" });
    const old = visit({ prestationId: lips.id, date: "2026-11-20", type: "procedure" });
    expect(run([consult, old], tpl())).toEqual([]);
    const v = visit({ prestationId: lips.id, date: "2026-12-05", type: "procedure" });
    expect(run([v], tpl({ active: false }))).toEqual([]);
  });

  it("is not sent once more than a week late", () => {
    const v = visit({ prestationId: lips.id, date: "2026-12-02", type: "procedure" });
    expect(run([v], tpl(), "2026-12-10")).toHaveLength(1);
    expect(run([v], tpl(), "2026-12-11")).toEqual([]);
  });
});
