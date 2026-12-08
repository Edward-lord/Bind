// Construction des cibles à partir des mentions vérifiées et du CRM (rapprochement par noms normalisés).
import { bestMatch, coreName, isUnidentified, normName, type MatchKind } from "./normalize";
import { bestSegment } from "./segments";
import { createsTarget, type Relation } from "./evidence";
import type { CatStatus } from "./crm";

export type MentionRow = {
  company: string;
  company_norm: string;
  relation: Relation;
  strength: "explicite" | "implicite";
  verified: boolean;
  competitor_name: string;
};
export type AccountRow = { name: string; name_norm: string; cat_status: CatStatus; owner: string | null };

export type TargetRow = {
  company: string;
  company_norm: string;
  norms: string[];
  competitors: string[];
  kind: "risque" | "opportunite";
  overlap: MatchKind | null;
  cat_status: CatStatus | null;
  cat_account: string | null;
  cat_owner: string | null;
  segment: string | null;
  segment_type: "actuel" | "cible" | null;
  evidence_count: number;
  verified_count: number;
};

/** Rapprochement d'un nom avec le CRM + clients déclarés à la main (comptes « client »). */
export function crmLookup(company: string, accounts: AccountRow[], manualClients: string[]) {
  const pool: AccountRow[] = [
    ...accounts,
    ...manualClients.map((n) => ({ name: n, name_norm: normName(n), cat_status: "client" as CatStatus, owner: null })),
  ];
  // Correspondance exacte d'abord, sur le nom normalisé indexé.
  const n = normName(company);
  const exact = pool.filter((a) => a.name_norm === n);
  if (exact.length) {
    const best = exact.sort((a, b) => (a.cat_status === "client" ? -1 : 0) - (b.cat_status === "client" ? -1 : 0))[0];
    return { account: best, kind: "exact" as MatchKind };
  }
  const m = bestMatch(company, pool, (a) => a.name);
  return m ? { account: m.item, kind: m.kind } : null;
}

/** Calcul pur des cibles (testable) : seules les mentions client / signal_prospect créent une cible. */
export function computeTargets(mentions: MentionRow[], accounts: AccountRow[], manualClients: string[]): TargetRow[] {
  const groups = new Map<string, MentionRow[]>();
  for (const m of mentions) {
    if (!createsTarget(m.relation) || isUnidentified(m.company)) continue;
    const key = coreName(m.company) || normName(m.company);
    if (!key) continue;
    if (!groups.has(key)) groups.set(key, []);
    groups.get(key)!.push(m);
  }
  const out: TargetRow[] = [];
  for (const [, list] of groups) {
    const counts = new Map<string, number>();
    for (const m of list) counts.set(m.company.trim(), (counts.get(m.company.trim()) ?? 0) + (m.verified ? 2 : 1));
    const company = [...counts.entries()].sort((a, b) => b[1] - a[1] || a[0].length - b[0].length)[0][0];
    const crm = crmLookup(company, accounts, manualClients);
    const seg = bestSegment(company);
    const isClient = crm?.account.cat_status === "client";
    out.push({
      company,
      company_norm: normName(company),
      norms: [...new Set(list.map((m) => normName(m.company)))],
      competitors: [...new Set(list.map((m) => m.competitor_name))].sort(),
      kind: isClient ? "risque" : "opportunite",
      overlap: crm?.kind ?? null,
      cat_status: crm?.account.cat_status ?? null,
      cat_account: crm?.account.name ?? null,
      cat_owner: crm?.account.owner ?? null,
      segment: seg?.segment.id ?? null,
      segment_type: seg?.type ?? null,
      evidence_count: list.length,
      verified_count: list.filter((m) => m.verified).length,
    });
  }
  return out;
}
