// Typologie de clients et de cibles de CAT Cargo France et du pôle moto MOTObyCAT (donnée de référence).
import { matchNames, type MatchKind } from "./normalize";

export type Segment = {
  id: string;
  label: string;
  labelEn: string;
  share: number; // part du portefeuille 2026 (%)
  current: string[];
  targets: string[];
};

export const SEGMENTS: Segment[] = [
  {
    id: "automotive", label: "Automobile", labelEn: "Automotive", share: 61,
    current: ["Renault", "VW", "Toyota & Lexus", "Hyundai-Kia", "Ford", "Mercedes", "Nissan", "Suzuki", "Mazda", "BYD", "MG & Maxus"],
    targets: ["Stellantis", "BMW", "Tesla", "Volvo", "Honda", "OMODA & JAECOO", "XPeng", "Leapmotor", "Geely", "Zeekr"],
  },
  {
    id: "trucks", label: "Camions & remorques", labelEn: "Trucks & Trailers", share: 23,
    current: ["Renault Trucks", "Volvo Trucks", "DAF", "Scania", "MAN", "Iveco"],
    targets: ["Mercedes Trucks", "Schmitz", "Krone", "Lamberet", "Chereau", "Fruehauf", "Lecitrailer", "Kässbohrer", "Wielton"],
  },
  {
    id: "agri", label: "Agriculture", labelEn: "Agriculture", share: 9,
    current: ["John Deere", "New Holland"],
    targets: ["Fendt", "Claas", "Massey Ferguson", "Case IH", "Valtra", "Deutz-Fahr", "Kubota", "McCormick", "SAME"],
  },
  {
    id: "moto", label: "Moto", labelEn: "Motorbike", share: 3,
    current: ["Yamaha", "Morbidelli", "Benelli", "Disalco", "Lambretta", "Alcopa", "Umob"],
    targets: ["Honda", "BMW Motorrad", "Kawasaki", "Triumph", "CFMoto", "Ducati", "Piaggio", "Aprilia", "KTM", "Indian", "Harley-Davidson", "Suzuki"],
  },
  {
    id: "industry", label: "Industrie", labelEn: "Industry", share: 2,
    current: ["Volvo", "JCB", "CAPVI", "Lecta"],
    targets: ["Caterpillar", "Komatsu", "Kubota", "Yanmar", "Bobcat", "Takeuchi", "Kobelco", "Hitachi", "Hyundai CE", "SANY", "Develon", "Liebherr"],
  },
  {
    id: "marine", label: "Marine & naval", labelEn: "Marine + Naval", share: 2,
    current: ["Suzuki Marine", "Yamaha Marine"],
    targets: ["Bénéteau", "Fountaine Pajot", "Brunswick", "Zodiac", "Dufour", "Azimut Ferretti", "Naval Group", "Chantiers Atlantique", "HD Hyundai", "Hanwha Ocean", "Samsung HI", "Fincantieri"],
  },
];

export const WAREHOUSING = {
  label: "Entreposage", labelEn: "Warehousing",
  note: "Contrats gagnés et cibles 2027 au service de RACE 2030",
  milestones: [
    { year: 2025, names: ["Suzuki"], status: "Contrat gagné", statusEn: "Contract won", target: false },
    { year: 2026, names: ["Car East"], status: "Contrat gagné", statusEn: "Contract won", target: false },
    { year: 2027, names: ["Motrio", "Glavista", "Linktour"], status: "Clients cibles", statusEn: "Target clients", target: true },
  ],
};

/** Secteurs autorisés (liste fermée transmise à l'IA). « Hors périmètre » exclut l'entreprise des listes. */
export const SECTORS = [
  "Automobile",
  "Camions & remorques",
  "Agriculture",
  "Moto",
  "Industrie",
  "Marine & naval",
  "Pièces de rechange & après-vente",
  "Véhicules d'occasion & remarketing",
  "Entreposage & distribution",
  "Hors périmètre",
] as const;
export type Sector = (typeof SECTORS)[number];

export type SegmentMatch = { segment: Segment; type: "actuel" | "cible"; name: string; kind: MatchKind };

/** Variantes de nom pour les entrées composites (« Toyota & Lexus », « Hyundai-Kia »). */
function variants(name: string): string[] {
  const parts = name.split(/\s*&\s*|\s*-\s*(?=[A-Z])/).filter(Boolean);
  return parts.length > 1 ? [name, ...parts] : [name];
}

/** Rapproche un nom de la typologie CAT. Les comptes actuels et les correspondances exactes passent en premier. */
export function matchSegments(company: string): SegmentMatch[] {
  const out: SegmentMatch[] = [];
  for (const segment of SEGMENTS) {
    for (const [list, type] of [[segment.current, "actuel"], [segment.targets, "cible"]] as const) {
      for (const name of list) {
        let best: MatchKind | null = null;
        for (const v of variants(name)) {
          const k = matchNames(company, v);
          if (k === "exact") { best = "exact"; break; }
          if (k === "approx") best = "approx";
        }
        if (best) out.push({ segment, type, name, kind: best });
      }
    }
  }
  const rank = (m: SegmentMatch) => (m.kind === "exact" ? 0 : 2) + (m.type === "actuel" ? 0 : 1);
  return out.sort((a, b) => rank(a) - rank(b));
}

export function bestSegment(company: string): SegmentMatch | null {
  return matchSegments(company)[0] ?? null;
}

/** Résumé texte de la typologie, injecté dans les prompts (assistant, évaluation). */
export function segmentsSummary(): string {
  const lines = SEGMENTS.map(
    (s) => `- ${s.labelEn} (${s.share} % du portefeuille 2026) — comptes actuels : ${s.current.join(", ")} ; cibles : ${s.targets.join(", ")}.`,
  );
  lines.push(
    `- Warehousing (trajectoire RACE 2030) : ${WAREHOUSING.milestones.map((m) => `${m.year} ${m.names.join(", ")} (${m.status.toLowerCase()})`).join(" ; ")}.`,
  );
  return lines.join("\n");
}
