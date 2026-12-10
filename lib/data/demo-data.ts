import { addDays, parseISO, format } from "date-fns";
import type { Client, Prestation, Visit } from "../types";

// Fictional test data for trying the app by hand (Paramètres → Données de test).
// Every name is invented, e-mails use the reserved example.com domain and phones the
// fictional 06 39 98 range (ARCEP numbers reserved for fiction), so nothing can reach a real person.
// Every record id starts with DEMO_PREFIX, so the test data can be removed without touching real entries.

export const DEMO_PREFIX = "demo-";

const FIRST = [
  "Camille", "Léa", "Manon", "Chloé", "Inès", "Sarah", "Julie", "Emma", "Clara", "Pauline",
  "Margaux", "Lucie", "Anaïs", "Élodie", "Mathilde", "Océane", "Laura", "Justine", "Noémie", "Charlotte",
  "Amandine", "Coralie", "Audrey", "Hélène", "Sophie", "Nathalie", "Valérie", "Isabelle", "Céline", "Sandrine",
];
const LAST = [
  "Morvan", "Leclerc-Fictif", "Duterrail", "Beaumarchand", "Kervella", "Fontanier", "Garrigou", "Lavallière",
  "Ménard-Exemple", "Pradier", "Quintal", "Rosselin", "Saulnier", "Tessier", "Vauclair", "Bréhaut",
  "Castagnet", "Delorme", "Esquirol", "Fauvel", "Guérindon", "Hautecoeur", "Lamarzelle", "Marchetti",
  "Noirclerc", "Olivaux", "Peyrolles", "Rambaud", "Sarrazin", "Thibaudière",
];

/** Small deterministic PRNG (mulberry32): same data for the same day, easy to reason about. */
function rng(seed: number) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const iso = (d: Date) => format(d, "yyyy-MM-dd");
const ascii = (s: string) => s.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase().replace(/[^a-z]/g, "");

// What happened to each test client, chosen so every screen has something to show.
type Scenario =
  | "retouche_a_venir" // séance 2–5 weeks ago, retouche not done yet
  | "retouche_manquee" // séance 9–14 weeks ago, retouche never done → missed-correction reminder
  | "retouche_faite" // séance + retouche, retouche a few days ago → thank-you + review
  | "renouvellement" // full cycle about a year ago → renewal due now or soon
  | "fidele" // several zones over two years
  | "soin" // lashlift / browlift regular
  | "ancienne"; // one old visit, inactive for more than a year

const SCENARIOS: Scenario[] = [
  "retouche_a_venir", "retouche_a_venir", "retouche_a_venir", "retouche_a_venir",
  "retouche_manquee", "retouche_manquee", "retouche_manquee",
  "retouche_faite", "retouche_faite", "retouche_faite", "retouche_faite",
  "renouvellement", "renouvellement", "renouvellement", "renouvellement", "renouvellement",
  "fidele", "fidele", "fidele", "fidele", "fidele",
  "soin", "soin", "soin", "soin",
  "ancienne", "ancienne", "ancienne", "ancienne", "ancienne",
];

const MAIN_PROCEDURES = ["sourcils-poudre", "sourcils-poil", "levres-candy", "levres-aquarelle", "yeux-ras-haut", "yeux-liner-poudre"];
const NOTES = ["", "", "", "Pigment brun doux", "Peau sensible, crème anesthésiante", "Pigment taupe", "Allergie latex", "Préfère le samedi"];

export interface DemoData {
  clients: Client[];
  visits: Visit[];
}

export function buildDemoData(today: string, prestations: Prestation[]): DemoData {
  const byId = new Map(prestations.map((p) => [p.id, p]));
  const random = rng(Number(today.replaceAll("-", "")));
  const pick = <T,>(xs: T[]) => xs[Math.floor(random() * xs.length)];
  const between = (min: number, max: number) => min + Math.floor(random() * (max - min + 1));
  const day = (offset: number) => iso(addDays(parseISO(today), offset));

  const clients: Client[] = [];
  const visits: Visit[] = [];
  let visitN = 0;

  const add = (clientId: string, prestationId: string, offset: number, type?: Visit["type"]) => {
    const p = byId.get(prestationId);
    if (!p) return;
    const t = type ?? p.visitType;
    const price = t === "correction" ? 0 : p.priceMax ? pick([p.priceMin, p.priceMax]) : p.priceMin;
    visits.push({
      id: `${DEMO_PREFIX}vis-${++visitN}`,
      clientId,
      prestationId,
      date: day(offset),
      type: t,
      price,
      notes: t === "correction" ? "" : pick(NOTES),
      source: "manuel",
    });
  };

  SCENARIOS.forEach((scenario, i) => {
    const firstName = FIRST[i % FIRST.length];
    const lastName = LAST[(i * 7) % LAST.length];
    const id = `${DEMO_PREFIX}cli-${i + 1}`;
    const hasEmail = i % 5 !== 2; // one in five has no e-mail → "À contacter"
    const consent = i % 11 !== 6;
    // A third have a birthday, some of them in the coming weeks
    const birthDate =
      i % 3 === 0 ? `${between(1965, 2000)}-${day(between(3, 60)).slice(5).replace("02-29", "02-28")}` : i % 7 === 1 ? `${between(1970, 1995)}-03-14` : null;
    const firstVisit = { retouche_a_venir: -30, retouche_manquee: -80, retouche_faite: -50, renouvellement: -370, fidele: -700, soin: -200, ancienne: -600 }[scenario];

    clients.push({
      id,
      firstName,
      lastName,
      email: hasEmail ? `${ascii(firstName)}.${ascii(lastName)}@example.com` : null,
      phone: `+33 6 39 98 ${String(10 + i).padStart(2, "0")} ${String(between(10, 99))}`,
      birthDate,
      notes: i % 6 === 0 ? pick(NOTES.filter(Boolean)) : "",
      marketingConsent: consent,
      consentDate: consent ? day(firstVisit) : null,
      source: "manuel",
      createdAt: `${day(firstVisit)}T10:00:00.000Z`,
      deletedAt: null,
    });

    const main = pick(MAIN_PROCEDURES);
    switch (scenario) {
      case "retouche_a_venir":
        add(id, main, -between(14, 35));
        break;
      case "retouche_manquee":
        add(id, main, -between(64, 100));
        break;
      case "retouche_faite": {
        add(id, main, -between(45, 60));
        add(id, main, -between(1, 5), "correction");
        break;
      }
      case "renouvellement": {
        const s = -between(380, 420);
        add(id, main, s);
        add(id, main, s + 45, "correction");
        break;
      }
      case "fidele": {
        const s = -between(600, 720);
        add(id, "sourcils-poudre", s);
        add(id, "sourcils-poudre", s + 44, "correction");
        add(id, "levres-candy", s + between(150, 220));
        add(id, "levres-candy", s + 260, "correction");
        add(id, "sourcils-retouche-1a", s + between(380, 420));
        if (random() < 0.6) add(id, "soin-browlift", -between(10, 60));
        break;
      }
      case "soin": {
        const kind = pick(["soin-lashlift", "soin-browlift", "soin-combo"]);
        for (let d = -between(180, 220); d < -5; d += between(50, 75)) add(id, kind, d);
        break;
      }
      case "ancienne":
        add(id, pick([...MAIN_PROCEDURES, "taches-naturel", "consultation-mp"]), -between(450, 800));
        break;
    }
  });

  return { clients, visits: visits.filter((v) => v.date <= today) };
}

export const isDemoId = (id: string) => id.startsWith(DEMO_PREFIX);
