import { describe, expect, it } from "vitest";
import { parsePlanityCsv, matchPrestation } from "./import/planity";
import { crc32, makeZip, toCsv } from "./export";
import { monthlyStats, inactiveClients } from "./stats";
import { SEED_PRESTATIONS } from "./data/seed-prestations";
import { formatEuro, formatDuration } from "./format";
import { renderTemplate } from "./data/seed-templates";

describe("Planity CSV", () => {
  it("parses an appointment export", () => {
    const csv = [
      "\uFEFFPrénom;Nom;Email;Téléphone;Date;Prestation;Prix",
      "Eudoxie;Test;eudoxie@example.com;+33 6 00 00 00 01;18/11/2026;Effet poudré;50 €",
      "Zélie;Exemple;;+33 6 00 00 00 02;2026-11-20;Lèvres;\"1 050,00\"",
    ].join("\r\n");
    const { rows, errors } = parsePlanityCsv(csv);
    expect(errors).toEqual([]);
    expect(rows).toHaveLength(2);
    expect(rows[0]).toMatchObject({ firstName: "Eudoxie", date: "2026-11-18", price: 50 });
    expect(rows[1]).toMatchObject({ email: null, date: "2026-11-20", price: 1050 });
  });

  it("handles commas, quotes and ISO dates", () => {
    const { rows } = parsePlanityCsv('prenom,nom,date,prestation\n"Anne, Marie",Dupont,2026-01-05,"Effet ""poudré"""');
    expect(rows[0]).toMatchObject({ firstName: "Anne, Marie", date: "2026-01-05", prestation: 'Effet "poudré"' });
  });

  it("reports missing columns and bad dates", () => {
    expect(parsePlanityCsv("foo;bar\n1;2").errors[0]).toMatch(/Colonnes introuvables/);
    expect(parsePlanityCsv("Prénom;Nom;Date;Prestation\nA;B;hier;X").errors[0]).toMatch(/date invalide/);
  });

  it("matches services accent-insensitively", () => {
    expect(matchPrestation("effet poudre + 1ere retouche", SEED_PRESTATIONS)?.id).toBe("sourcils-poudre");
    expect(matchPrestation("Bon cadeau 100 €", SEED_PRESTATIONS)).toBeNull();
  });
});

describe("export", () => {
  it("escapes CSV cells and adds a BOM", () => {
    const csv = toCsv([{ a: "x;y", b: 'say "hi"', c: null }]);
    expect(csv).toBe('﻿a;b;c\r\n"x;y";"say ""hi""";');
  });

  it("computes CRC-32 and writes a valid ZIP signature", () => {
    expect(crc32(new TextEncoder().encode("123456789"))).toBe(0xcbf43926);
    const zip = makeZip([{ name: "a.csv", content: "x" }]);
    expect(Array.from(zip.slice(0, 4))).toEqual([0x50, 0x4b, 0x03, 0x04]);
    expect(Array.from(zip.slice(-22, -18))).toEqual([0x50, 0x4b, 0x05, 0x06]);
  });
});

describe("format & templates", () => {
  it("formats fr-FR amounts and durations", () => {
    expect(formatEuro(1050).replace(/\s/g, " ")).toBe("1 050 €");
    expect(formatDuration(100)).toBe("1h40");
    expect(formatDuration(30)).toBe("30 min");
  });

  it("replaces template variables", () => {
    const out = renderTemplate("Bonjour {prenom}, {inconnu} {lien_rdv}", {
      prenom: "Léa",
      prestation: "",
      date_seance: "",
      lien_avis: "",
      lien_rdv: "https://x",
    });
    expect(out).toBe("Bonjour Léa, {inconnu} https://x");
  });
});

describe("stats", () => {
  const v = (clientId: string, date: string, price: number) => ({
    id: `${clientId}${date}`,
    clientId,
    prestationId: "sourcils-poudre",
    date,
    type: "procedure" as const,
    price,
    notes: "",
    source: "manuel" as const,
  });

  it("splits new vs returning clients per month", () => {
    const months = monthlyStats([v("a", "2026-11-03", 250), v("a", "2026-12-01", 150), v("b", "2026-12-02", 50)], "2026-12-07", 2);
    expect(months.map((m) => [m.month, m.ca, m.nouvelles, m.fideles])).toEqual([
      ["2026-11", 250, 1, 0],
      ["2026-12", 200, 1, 1],
    ]);
  });

  it("lists clients inactive for more than a year", () => {
    const base = { email: null, phone: null, birthDate: null, notes: "", marketingConsent: true, consentDate: null, source: "manuel" as const, createdAt: "", deletedAt: null };
    const clients = [
      { ...base, id: "a", firstName: "A", lastName: "A" },
      { ...base, id: "b", firstName: "B", lastName: "B" },
    ];
    const res = inactiveClients(clients, [v("a", "2025-11-01", 100), v("b", "2026-01-01", 100)], "2026-12-07");
    expect(res.map((r) => r.client.id)).toEqual(["a"]);
  });
});
