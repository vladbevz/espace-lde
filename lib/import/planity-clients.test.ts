import { describe, expect, it } from "vitest";
import {
  cleanEmail,
  fixEmailDomain,
  formatPhone,
  isPlanityClientExport,
  parsePlanityClients,
  planClientImport,
  splitName,
  tidyCase,
} from "./planity-clients";
import type { Client } from "../types";

// Fictional data only: the real client file never goes into the repository.

const HEADER = "Nom,Téléphone,Email,Commentaires,N° et nom de rue,Code postal,Ville,Genre,Anniversaire,Année de naissance,Crée le,Supprimé le";
const csv = (...lines: string[]) => [HEADER, ...lines].join("\n");

describe("splitName", () => {
  it.each([
    ["Marie Dupont", "Marie", "Dupont"],
    ["Dupont Marie", "Marie", "Dupont"],
    ["DUPONT Marie", "Marie", "Dupont"],
    ["marie DUPONT", "Marie", "Dupont"],
    ["Anne Marie Lefort", "Anne Marie", "Lefort"],
    ["Marie-Claire Durand", "Marie-Claire", "Durand"],
    ["Durand Marie-Claire", "Marie-Claire", "Durand"],
    ["Lefort Martin Anne", "Anne", "Lefort Martin"],
    ["Galina Petrova", "Galina", "Petrova"],
    ["Mme Bernard", "", "Bernard"],
    ["mme bernard", "", "Bernard"],
    ["Elodie", "Elodie", ""],
    ["Vasseur", "", "Vasseur"],
  ])("%s → %s / %s", (raw, firstName, lastName) => {
    expect(splitName(raw)).toEqual({ firstName, lastName, junk: false });
  });

  it("prefers the female first name when both words are first names", () => {
    expect(splitName("Martin Laurence")).toMatchObject({ firstName: "Laurence", lastName: "Martin" });
  });

  it("uses the e-mail when the order cannot be guessed", () => {
    expect(splitName("Zorbac Quellier", "quellier.zorbac@example.com")).toMatchObject({ firstName: "Quellier", lastName: "Zorbac" });
    expect(splitName("Zorbac Quellier", "zorbac.q@example.com")).toMatchObject({ firstName: "Zorbac", lastName: "Quellier" });
    expect(splitName("Zorbac Quellier")).toMatchObject({ firstName: "Zorbac", lastName: "Quellier" });
  });

  it.each(["Carte cadeau", "consult", "consultation ", "j", "Mme", "Voyage filles"])("flags %s as not a person", (raw) => {
    expect(splitName(raw).junk).toBe(true);
  });

  it("tidies case only when typed all upper or all lower", () => {
    expect(tidyCase("DUPONT")).toBe("Dupont");
    expect(tidyCase("d'artagnan")).toBe("D'Artagnan");
    expect(tidyCase("McLane")).toBe("McLane");
  });
});

describe("contacts", () => {
  it("fixes one-letter typos in common domains only", () => {
    expect(fixEmailDomain("a@oranfe.fr")).toBe("a@orange.fr");
    expect(fixEmailDomain("a@homail.fr")).toBe("a@hotmail.fr");
    expect(fixEmailDomain("a@hotmail.fe")).toBe("a@hotmail.fr");
    expect(fixEmailDomain("a@ymail.com")).toBe("a@ymail.com");
    expect(fixEmailDomain("a@mma.fr")).toBe("a@mma.fr");
    expect(fixEmailDomain("a@cabinet-exemple.fr")).toBe("a@cabinet-exemple.fr");
  });

  it("drops the salon's own address and invalid ones", () => {
    expect(cleanEmail("contact.lymar@example.com")).toEqual({ email: null, warnings: ["email_salon"] });
    expect(cleanEmail("salon@example.com", ["salon@example.com"])).toEqual({ email: null, warnings: ["email_salon"] });
    expect(cleanEmail("pas un mail")).toEqual({ email: null, warnings: ["email_invalide"] });
    expect(cleanEmail(" Marie.Test@Example.COM ")).toEqual({ email: "marie.test@example.com", warnings: [] });
  });

  it("formats French phone numbers", () => {
    expect(formatPhone("+33600000001")).toBe("+33 6 00 00 00 01");
    expect(formatPhone("06 00 00 00 01")).toBe("+33 6 00 00 00 01");
    expect(formatPhone("+41 79 000 00 00")).toBe("+41 79 000 00 00");
    expect(formatPhone("")).toBeNull();
  });
});

describe("parsePlanityClients", () => {
  it("detects the client file format", () => {
    expect(isPlanityClientExport(csv())).toBe(true);
    expect(isPlanityClientExport("Prénom;Nom;Date;Prestation\n")).toBe(false);
  });

  it("reads rows, dates, notes and warnings", () => {
    const { rows, errors } = parsePlanityClients(
      csv(
        "Marie Testé,+33600000001,marie@oranfe.fr,\"Peau sensible, prévoir test\",,,,femme,,,04/03/2025,",
        "Mme Exemple,,,,,,,,,,,",
        "Ancienne Cliente,+33600000002,,,,,,,,,01/02/2024,20/05/2025",
      ),
    );
    expect(errors).toEqual([]);
    expect(rows[0]).toMatchObject({
      line: 2,
      firstName: "Marie",
      lastName: "Testé",
      email: "marie@orange.fr",
      emailOriginal: "marie@oranfe.fr",
      phone: "+33 6 00 00 00 01",
      notes: "Peau sensible, prévoir test",
      createdAt: "2025-03-04",
      deletedAt: null,
      warnings: ["email_corrige"],
    });
    expect(rows[1].warnings).toEqual(["sans_contact", "sans_prenom"]);
    expect(rows[2].deletedAt).toBe("2025-05-20");
  });
});

describe("planClientImport", () => {
  const parse = (...lines: string[]) => parsePlanityClients(csv(...lines)).rows;
  const client = (over: Partial<Client>): Client => ({
    id: "cli-1",
    firstName: "Marie",
    lastName: "Dupont",
    email: null,
    phone: null,
    birthDate: null,
    notes: "",
    marketingConsent: true,
    consentDate: null,
    source: "manuel",
    createdAt: "2026-01-01T00:00:00.000Z",
    deletedAt: null,
    ...over,
  });

  it("skips deleted rows and non-persons", () => {
    const plan = planClientImport(parse("Marie Dupont,,,,,,,,,,,01/01/2026", "Carte cadeau,,,,,,,,,,,", "Julie Martin,+33600000003,,,,,,,,,,"), []);
    expect(plan.rows.map((r) => r.status)).toEqual(["supprimee", "ignoree", "nouvelle"]);
    expect(plan.create).toHaveLength(1);
  });

  it("merges the same person written twice, keeping the most complete record", () => {
    const plan = planClientImport(
      parse(
        "Dupont Marie,+33600000001,,,,,,,,,10/05/2025,",
        "MARIE DUPONT,,marie@example.com,Allergie nickel,,,,,,,01/02/2025,",
        "Mme Dupont,+33600000001,,,,,,,,,,",
      ),
      [],
    );
    expect(plan.rows.map((r) => r.status)).toEqual(["nouvelle", "fusionnee", "fusionnee"]);
    expect(plan.rows[1].mergedIntoLine).toBe(2);
    expect(plan.create).toEqual([
      { firstName: "Marie", lastName: "Dupont", email: "marie@example.com", phone: "+33 6 00 00 00 01", notes: "Allergie nickel", createdAt: "2025-02-01" },
    ]);
  });

  it("does not merge relatives sharing a phone or an e-mail", () => {
    const plan = planClientImport(
      parse("Marie Dupont,+33600000001,famille@example.com,,,,,,,,,", "Julie Dupont,+33600000001,famille@example.com,,,,,,,,,"),
      [],
    );
    expect(plan.counts).toMatchObject({ nouvelle: 2, fusionnee: 0 });
  });

  it("recognises clients already in the app and only fills missing fields", () => {
    const existing = [client({ id: "cli-1", email: "marie@example.com" }), client({ id: "cli-2", firstName: "Julie", lastName: "Martin", deletedAt: "2026-02-01T00:00:00.000Z" })];
    const plan = planClientImport(parse("Dupont Marie,+33600000001,autre@example.com,,,,,,,,,", "Julie Martin,,,,,,,,,,,"), existing);
    expect(plan.rows.map((r) => [r.status, r.existingId])).toEqual([
      ["existante", "cli-1"],
      ["nouvelle", null],
    ]);
    expect(plan.update).toEqual([{ id: "cli-1", patch: { phone: "+33 6 00 00 00 01" } }]);
  });

  it("is idempotent: re-importing the same file creates nothing", () => {
    const rows = parse("Marie Dupont,+33600000001,,,,,,,,,,", "Julie Martin,,julie@example.com,,,,,,,,,");
    const first = planClientImport(rows, []);
    const created = first.create.map((c, i) => client({ ...c, id: `cli-${i}`, createdAt: "2026-01-01T00:00:00.000Z" }));
    const again = planClientImport(rows, created);
    expect(again.counts).toMatchObject({ nouvelle: 0, existante: 2 });
    expect(again.update).toEqual([]);
  });
});
