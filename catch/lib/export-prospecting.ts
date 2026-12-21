// Export Excel de prospection (P4-7, F8) : fichiers Accounts et Contacts au format des exports SugarCRM.
// Les en-têtes et leur ordre sont ceux du dernier import (colonnes sensibles déjà écartées à l'import) ; les colonnes d'analyse
// sont ajoutées À DROITE, sans rien modifier à gauche. Seuls les liens validés par une personne sont exportés (règle 5).
// Les valeurs du CRM sont reprises telles quelles ; les valeurs issues du web sont protégées contre l'injection de formules.
import { findColumn } from "./crm-csv";
import { ACCOUNT_ALIASES } from "./crm-accounts";
import { CONTACT_ALIASES } from "./crm-contacts";
import { isSuppressed, type Suppression } from "./suppression";
import { roleFamily } from "./roles";
import { normText } from "./normalize";

export const ACCOUNT_ANALYSIS_HEADERS = [
  "CATch – Situation", "CATch – Concurrents (liens validés)", "CATch – Statut de preuve", "CATch – Citation", "CATch – Source", "CATch – Date de la source",
  "CATch – Validé par", "CATch – Date de validation", "CATch – Risques", "CATch – Opportunités", "CATch – Informations internes certifiées", "CATch – Écart avec le CRM",
] as const;
export const CONTACT_ANALYSIS_HEADERS = ["CATch – Famille de fonction", "CATch – Origine", "CATch – Source", "CATch – Date de collecte", "CATch – Conservation jusqu'au"] as const;

/** Colonnes minimales si aucun import n'a encore eu lieu. */
export const FALLBACK_ACCOUNT_HEADERS = ["ID", "Name", "SIREN", "Account Type", "Industry"];
export const FALLBACK_CONTACT_HEADERS = ["ID", "Account ID", "First Name", "Last Name", "Title", "Email Address", "Phone Work"];

const PROOF_LABEL = { confirmed: "Confirmé", probable: "Probable", weak: "Faible" } as const;
const SITUATION: Record<string, string> = {
  client_cat: "Client CAT", client_commun: "Client commun", pas_encore_chez_nous: "Cible pas encore chez nous", cible: "Cible", client_concurrent_hors_cible: "Client d'un concurrent hors cibles", non_classe: "Non classé",
};

/** Une cellule texte qui commence par = + - @ serait lue comme une formule par Excel : elle est préfixée d'une apostrophe. */
export function guardCell(v: string): string {
  return /^[=+\-@\t\r]/.test(v) ? `'${v}` : v;
}
const clean = (s: string | null | undefined) => guardCell((s ?? "").replace(/\s+/g, " ").trim());
const day = (iso: string | null | undefined) => (iso ? iso.slice(0, 10) : "");

export type ExportLink = { competitor: string; proof: keyof typeof PROOF_LABEL; review: "pending" | "approved" | "rejected"; quote: string | null; sourceUrl: string | null; sourceDate: string | null; reviewer: string | null; reviewedAt: string | null };
export type ExportCompany = {
  id: string; name: string; siren: string | null; website: string | null; sector: string | null; classification: string;
  account: { crm_id: string; name: string; siren: string | null; industry: string | null; owner_id: string | null; import_id: string | null; raw_values: string[] } | null;
  links: ExportLink[];
  insights: { kind: "risque" | "opportunite"; summary: string }[];
  notes: { body: string; verified: boolean }[];
};
export type ExportContact = {
  companyId: string; crm_id: string | null; first_name: string | null; last_name: string | null; job_title: string | null; email: string | null; phone: string | null;
  source_kind: string | null; source_url: string | null; collected_at: string | null; retention_until: string | null; import_id: string | null; raw_values: string[];
};
export type Table = { headers: string[]; rows: string[][] };

/** Écarts proposés à côté du CRM (jamais appliqués). */
export function gapsOf(c: Pick<ExportCompany, "name" | "siren" | "sector" | "account">): string[] {
  const a = c.account;
  if (!a) return [];
  const out: string[] = [];
  const same = (x: string, y: string) => normText(x).replace(/ /g, "") === normText(y).replace(/ /g, "");
  if (c.name && a.name && !same(c.name, a.name)) out.push(`Nom : CATch « ${c.name} », CRM « ${a.name} »`);
  if (c.siren && a.siren && c.siren !== a.siren) out.push(`SIREN : CATch ${c.siren}, CRM ${a.siren}`);
  if (c.sector && a.industry && !same(c.sector, a.industry)) out.push(`Secteur : CATch « ${c.sector} », CRM « ${a.industry} »`);
  return out;
}

/** Droit d'export : le commercial n'exporte que ses comptes (ou des entreprises sans compte CRM) ; administrateur et direction exportent tout. */
export function splitByScope<T extends { account: { owner_id: string | null } | null }>(items: T[], user: { id: string; role?: string }): { allowed: T[]; refused: number } {
  if (user.role === "admin" || user.role === "direction") return { allowed: items, refused: 0 };
  const allowed = items.filter((i) => !i.account || i.account.owner_id === user.id);
  return { allowed, refused: items.length - allowed.length };
}

function blank(n: number): string[] { return Array.from({ length: n }, () => ""); }
const setCol = (row: string[], idx: number, v: string | null | undefined) => { if (idx >= 0 && v) row[idx] = v; };

export function buildAccountsTable(importHeaders: string[] | null, importId: string | null, items: ExportCompany[]): Table {
  const headers = importHeaders?.length ? importHeaders : FALLBACK_ACCOUNT_HEADERS;
  const col = Object.fromEntries(Object.entries(ACCOUNT_ALIASES).map(([k, a]) => [k, findColumn(headers, a)])) as Record<keyof typeof ACCOUNT_ALIASES, number>;
  const rows = items.map((c) => {
    const a = c.account;
    let row: string[];
    if (a && importId && a.import_id === importId && a.raw_values.length > 0) {
      row = headers.map((_, i) => a.raw_values[i] ?? ""); // valeurs du CRM reprises telles quelles
    } else {
      row = blank(headers.length);
      setCol(row, col.id, a?.crm_id);
      setCol(row, col.name, a?.name ?? c.name);
      setCol(row, col.siren, a?.siren ?? c.siren);
      setCol(row, col.industry, a?.industry ?? c.sector);
    }
    const approved = c.links.filter((l) => l.review === "approved");
    const join = (f: (l: ExportLink) => string) => approved.map(f).filter(Boolean).join(" | ");
    const insight = (k: "risque" | "opportunite") => c.insights.filter((i) => i.kind === k).map((i) => i.summary).join(" | ");
    const analysis = [
      SITUATION[c.classification] ?? "",
      join((l) => l.competitor),
      join((l) => PROOF_LABEL[l.proof]),
      join((l) => l.quote ?? ""),
      join((l) => l.sourceUrl ?? ""),
      join((l) => day(l.sourceDate)),
      join((l) => l.reviewer ?? ""),
      join((l) => day(l.reviewedAt)),
      insight("risque"),
      insight("opportunite"),
      c.notes.filter((n) => n.verified).map((n) => n.body).join(" | "),
      gapsOf(c).join(" ; "),
    ].map(clean);
    return [...row, ...analysis];
  });
  return { headers: [...headers, ...ACCOUNT_ANALYSIS_HEADERS], rows };
}

export function buildContactsTable(importHeaders: string[] | null, importId: string | null, companies: ExportCompany[], contacts: ExportContact[], suppressions: Suppression[]): Table {
  const headers = importHeaders?.length ? importHeaders : FALLBACK_CONTACT_HEADERS;
  const col = Object.fromEntries(Object.entries(CONTACT_ALIASES).map(([k, a]) => [k, findColumn(headers, a)])) as Record<keyof typeof CONTACT_ALIASES, number>;
  const byId = new Map(companies.map((c) => [c.id, c]));
  const rows: string[][] = [];
  for (const k of contacts) {
    const co = byId.get(k.companyId);
    if (!co) continue;
    const full = [k.first_name, k.last_name].filter(Boolean).join(" ");
    if (isSuppressed({ email: k.email, fullName: full, companyName: co.name }, suppressions)) continue; // refus de prospection : jamais exporté
    let row: string[];
    if (k.import_id && importId && k.import_id === importId && k.raw_values.length > 0) row = headers.map((_, i) => k.raw_values[i] ?? "");
    else {
      row = blank(headers.length);
      setCol(row, col.id, k.crm_id);
      setCol(row, col.accountId, co.account?.crm_id);
      setCol(row, col.first, k.first_name);
      setCol(row, col.last, k.last_name);
      setCol(row, col.title, k.job_title);
      setCol(row, col.email, k.email);
      setCol(row, col.phone, k.phone);
    }
    const fromCrm = k.crm_id !== null;
    rows.push([...row, ...[
      k.job_title ? roleFamily(k.job_title) : "",
      fromCrm ? "CRM" : k.source_kind ?? "",
      k.source_url ?? "",
      day(k.collected_at),
      k.retention_until ?? "",
    ].map(clean)]);
  }
  return { headers: [...headers, ...CONTACT_ANALYSIS_HEADERS], rows };
}
