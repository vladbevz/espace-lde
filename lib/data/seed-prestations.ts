import type { Prestation, PrestationCategory, VisitType } from "../types";

// Catalogue seeded from lymardermoesthetic.fr (current prices).
// Delays flagged `needsConfirmation` are our best guess and must be validated by Anastasiia.

export const CATEGORY_LABELS: Record<PrestationCategory, string> = {
  sourcils: "Sourcils",
  levres: "Lèvres",
  yeux: "Yeux",
  taches: "Taches de rousseur",
  trico: "Tricopigmentation",
  correctrice: "Pigmentation correctrice",
  areole: "Reconstruction aréole",
  soins: "Soins cils & sourcils",
  consultation: "Consultation",
};

export const CATEGORY_ORDER: PrestationCategory[] = [
  "sourcils",
  "levres",
  "yeux",
  "taches",
  "trico",
  "correctrice",
  "areole",
  "soins",
  "consultation",
];

export const ZONE_LABELS: Record<string, string> = {
  sourcils: "Sourcils",
  levres: "Lèvres",
  yeux: "Yeux",
  taches: "Taches de rousseur",
  trico: "Tricopigmentation",
  cicatrice: "Cicatrices",
  areole: "Aréole",
  lashlift: "Lashlift",
  browlift: "Browlift",
};

type Row = [
  id: string,
  category: PrestationCategory,
  name: string,
  durationMin: number,
  priceMin: number,
  priceMax: number | null,
  zone: string | null,
  visitType: VisitType,
  correctionDelayDays: number | null,
  renewalDelayDays: number | null,
  needsConfirmation: boolean,
];

const ROWS: Row[] = [
  ["sourcils-poil", "sourcils", "Effet poil à poil + 1ère retouche", 100, 250, null, "sourcils", "procedure", 42, 365, true],
  ["sourcils-poudre", "sourcils", "Effet poudré + 1ère retouche", 100, 250, null, "sourcils", "procedure", 42, 365, true],
  ["sourcils-retouche-6m", "sourcils", "Retouche sourcils (6–7 mois)", 60, 120, 150, "sourcils", "entretien", null, 365, true],
  ["sourcils-retouche-1a", "sourcils", "Retouche sourcils (1 an)", 60, 150, 180, "sourcils", "entretien", null, 365, true],
  ["levres-candy", "levres", "Lèvres dégradé (Candy Lips) + 1ère retouche", 120, 300, null, "levres", "procedure", 42, 365, true],
  ["levres-aquarelle", "levres", "Lèvres effet aquarelle + 1ère retouche", 120, 300, null, "levres", "procedure", 42, 365, true],
  ["levres-retouche-6m", "levres", "Retouche lèvres (6–7 mois)", 90, 120, 150, "levres", "entretien", null, 365, true],
  ["levres-retouche-1a", "levres", "Retouche lèvres (1 an)", 90, 150, 180, "levres", "entretien", null, 365, true],
  ["yeux-ras-haut", "yeux", "Ras-de-cils haut + 1ère retouche", 90, 150, null, "yeux", "procedure", 49, 365, true],
  ["yeux-ras-bas", "yeux", "Ras-de-cils bas + 1ère retouche", 90, 150, null, "yeux", "procedure", 49, 365, true],
  ["yeux-liner-classique", "yeux", "Liner classique + 1ère retouche", 120, 250, null, "yeux", "procedure", 49, 365, true],
  ["yeux-liner-poudre", "yeux", "Liner poudré + 1ère retouche", 120, 280, null, "yeux", "procedure", 49, 365, true],
  ["yeux-retouche-6m", "yeux", "Retouche yeux (6–7 mois)", 60, 120, 150, "yeux", "entretien", null, 365, true],
  ["yeux-retouche-1a", "yeux", "Retouche yeux (1 an)", 60, 150, 180, "yeux", "entretien", null, 365, true],
  ["taches-naturel", "taches", "Effet naturel", 60, 150, null, "taches", "procedure", null, null, true],
  ["taches-soleil", "taches", "Effet soleil", 60, 170, null, "taches", "procedure", null, null, true],
  ["taches-intense", "taches", "Effet intense", 60, 190, null, "taches", "procedure", null, null, true],
  ["trico-1", "trico", "1 zone — 1 séance", 120, 350, null, "trico", "procedure", null, null, true],
  ["trico-2", "trico", "2 zones — 2 séances", 120, 700, null, "trico", "procedure", null, null, true],
  ["trico-3", "trico", "3 zones — 3 séances", 120, 1050, null, "trico", "procedure", null, null, true],
  ["cicatrice-consultation", "correctrice", "Consultation camouflage cicatrice", 30, 20, null, null, "consultation", null, null, false],
  ["cicatrice-blepharo", "correctrice", "Cicatrices de blépharoplastie", 60, 150, null, "cicatrice", "procedure", null, null, true],
  ["cicatrice-lifting", "correctrice", "Cicatrices de lifting (derrière/autour des oreilles)", 80, 180, null, "cicatrice", "procedure", null, null, true],
  ["cicatrice-petites", "correctrice", "Petites cicatrices", 60, 150, null, "cicatrice", "procedure", null, null, true],
  ["cicatrice-moyennes", "correctrice", "Cicatrices moyennes (3–8 cm)", 80, 180, null, "cicatrice", "procedure", null, null, true],
  ["areole-consultation", "areole", "Consultation aréole 3D", 30, 20, null, null, "consultation", null, null, false],
  ["areole-unique", "areole", "Aréole unique — création complète", 120, 350, null, "areole", "procedure", null, null, true],
  ["areole-unique-camouflage", "areole", "Aréole unique + camouflage cicatrice blanche", 120, 450, null, "areole", "procedure", null, null, true],
  ["areole-deux", "areole", "Les deux aréoles — création complète", 160, 500, null, "areole", "procedure", null, null, true],
  ["areole-deux-camouflage", "areole", "Les deux aréoles + camouflage cicatrice blanche", 180, 650, null, "areole", "procedure", null, null, true],
  ["soin-teinture", "soins", "Teinture cils ou sourcils", 15, 10, null, null, "soin", null, null, false],
  ["soin-lashlift", "soins", "Lashlift + teinture cils", 45, 50, null, "lashlift", "soin", null, 56, true],
  ["soin-browlift", "soins", "Browlift + teinture + épilation sourcils", 45, 50, null, "browlift", "soin", null, 56, true],
  ["soin-combo", "soins", "Combo Lashlift + Browlift", 60, 95, null, null, "soin", null, 56, true],
  ["consultation-mp", "consultation", "Consultation maquillage permanent", 30, 20, null, null, "consultation", null, null, false],
];

export const SEED_PRESTATIONS: Prestation[] = ROWS.map(
  ([id, category, name, durationMin, priceMin, priceMax, zone, visitType, correctionDelayDays, renewalDelayDays, needsConfirmation]) => ({
    id,
    category,
    name,
    durationMin,
    priceMin,
    priceMax,
    zone,
    visitType,
    includesCorrection: name.includes("+ 1ère retouche"),
    correctionDelayDays,
    renewalDelayDays,
    needsConfirmation,
    active: true,
  }),
);
