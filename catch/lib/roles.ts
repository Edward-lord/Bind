// Ordre des fonctions à cibler et liens de recherche LinkedIn / Sales Navigator (aucune aspiration).
import { normText } from "./normalize";
import { PRIORITY_ROLES } from "./services";

export type TargetRole = { label: string; family: string; query: string; linkedin: string; salesNav: string; fromAnalysis: boolean };

export function roleFamily(label: string): string {
  const n = normText(label);
  if (/achat|purchas|procurement|acheteur|buyer/.test(n)) return "achats";
  if (/transport|fret|freight|flotte/.test(n)) return "transport";
  if (/supply|logisti|distribution|entrepot|warehouse/.test(n)) return "supply";
  if (/operation|exploitation|usine|plant|industriel/.test(n)) return "operations";
  if (/approvision|sourcing|appro/.test(n)) return "appro";
  if (/apres vente|after sales|aftersales|pieces|parts|service client/.test(n)) return "apres_vente";
  if (/general|ceo|pdg|president|dg\b|directeur general|managing/.test(n)) return "direction";
  if (/commercial|vente|sales|reseau|dealer/.test(n)) return "commercial";
  return n.split(" ").slice(0, 3).join("_");
}

export function linkedinSearchUrl(company: string, role: string): string {
  return `https://www.linkedin.com/search/results/people/?keywords=${encodeURIComponent(`${role} ${company}`)}&origin=GLOBAL_SEARCH_HEADER`;
}

export function salesNavSearchUrl(company: string, role: string): string {
  return `https://www.linkedin.com/sales/search/people?query=${encodeURIComponent(`(keywords:${`${role} ${company}`.replace(/[():,]/g, " ")})`)}`;
}

/** Trois fonctions prioritaires en tête, puis Opérations, Approvisionnement et les rôles de l'analyse, sans doublon de famille. */
export function orderedRoles(company: string, analysisRoles: string[] = []): TargetRole[] {
  const out: TargetRole[] = [];
  const families = new Set<string>();
  const add = (label: string, query: string, family: string, fromAnalysis: boolean) => {
    if (families.has(family)) return;
    families.add(family);
    out.push({ label, family, query, fromAnalysis, linkedin: linkedinSearchUrl(company, query), salesNav: salesNavSearchUrl(company, query) });
  };
  for (const r of PRIORITY_ROLES) add(r.label, r.query, r.family, false);
  for (const r of analysisRoles) {
    const label = r.trim().slice(0, 80);
    if (label) add(label, label, roleFamily(label), true);
  }
  return out.slice(0, 10);
}
