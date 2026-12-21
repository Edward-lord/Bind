// Recherche par client (P4-5, F6) : rapprochement d'une liste de noms avec les entreprises connues du CRM.
// Rien n'est choisi à la place de la personne en cas de doute : homonymes et rapprochements approchés sont présentés pour choix.
// Une entreprise introuvable n'est créée que sur saisie de son SIREN ou de son site, et n'écrase jamais un compte du CRM.
import { z } from "zod";
import { matchNames, normText } from "./normalize";
import { isBlockedUrl } from "./blocked-hosts";

export const MAX_NAMES = 100;

export type Candidate = { id: string; name: string; siren: string | null; website: string | null; city: string | null; fromCrm: boolean; match: "exact" | "approx" | "siren" | "site" };
export type Known = { id: string; name: string; aliases: string[]; crmName: string | null; siren: string | null; website: string | null; city: string | null };
export type SearchResult =
  | { query: string; status: "found"; candidates: [Candidate] }
  | { query: string; status: "choose"; candidates: Candidate[] }
  | { query: string; status: "none"; candidates: [] };

/** Un nom par ligne (ou séparés par « ; »). Les virgules font partie des noms. Doublons et lignes vides retirés. */
export function parseNames(text: string): { names: string[]; truncated: boolean; ignored: number } {
  const seen = new Set<string>();
  const names: string[] = [];
  let ignored = 0;
  for (const raw of text.split(/[\r\n;\t]+/)) {
    const n = raw.trim().replace(/\s+/g, " ");
    if (!n) continue;
    if (n.length < 2 || n.length > 120) { ignored++; continue; }
    const k = normText(n);
    if (seen.has(k)) continue;
    seen.add(k);
    names.push(n);
  }
  return { names: names.slice(0, MAX_NAMES), truncated: names.length > MAX_NAMES, ignored };
}

export const cleanSiren = (s: string): string | null => {
  const d = s.replace(/[\s.]/g, "");
  return /^\d{9}$/.test(d) ? d : null;
};

/** Clé de Luhn du SIREN (avec l'exception historique de La Poste, 356000000). */
export function validSiren(s: string): boolean {
  const d = cleanSiren(s);
  if (!d) return false;
  if (d === "356000000") return true;
  let sum = 0;
  for (let i = 0; i < 9; i++) {
    let n = Number(d[8 - i]);
    if (i % 2 === 1) { n *= 2; if (n > 9) n -= 9; }
    sum += n;
  }
  return sum % 10 === 0;
}

const hostOf = (u: string): string | null => {
  try { return new URL(/^https?:\/\//i.test(u) ? u : `https://${u}`).hostname.replace(/^www\./, "").toLowerCase(); } catch { return null; }
};

function toCandidate(k: Known, match: Candidate["match"]): Candidate {
  return { id: k.id, name: k.name, siren: k.siren, website: k.website, city: k.city, fromCrm: k.crmName !== null, match };
}

export function matchOne(query: string, known: Known[]): SearchResult {
  const siren = cleanSiren(query);
  if (siren) {
    const hit = known.filter((k) => k.siren === siren);
    if (hit.length > 0) return hit.length === 1 ? { query, status: "found", candidates: [toCandidate(hit[0], "siren")] } : { query, status: "choose", candidates: hit.map((k) => toCandidate(k, "siren")) };
    return { query, status: "none", candidates: [] };
  }
  if (/^(https?:\/\/)?([a-z0-9-]+\.)+[a-z]{2,}(\/.*)?$/i.test(query.trim())) {
    const h = hostOf(query);
    const hit = h ? known.filter((k) => k.website && hostOf(k.website) === h) : [];
    if (hit.length > 0) return hit.length === 1 ? { query, status: "found", candidates: [toCandidate(hit[0], "site")] } : { query, status: "choose", candidates: hit.map((k) => toCandidate(k, "site")) };
    return { query, status: "none", candidates: [] };
  }
  const exact: Candidate[] = [], approx: Candidate[] = [];
  for (const k of known) {
    let best: "exact" | "approx" | null = null;
    for (const n of [k.name, ...k.aliases, ...(k.crmName ? [k.crmName] : [])]) {
      const m = matchNames(query, n);
      if (m === "exact") { best = "exact"; break; }
      if (m === "approx") best = "approx";
    }
    if (best === "exact") exact.push(toCandidate(k, "exact"));
    else if (best === "approx") approx.push(toCandidate(k, "approx"));
  }
  // Un seul rapprochement exact : proposé directement. Plusieurs (homonymes) ou seulement approchés : à choisir.
  if (exact.length === 1) return { query, status: "found", candidates: [exact[0]] };
  const list = exact.length > 1 ? exact : approx;
  if (list.length === 0) return { query, status: "none", candidates: [] };
  return { query, status: "choose", candidates: list.slice(0, 8) };
}

export function searchClients(names: string[], known: Known[]): SearchResult[] {
  return names.map((n) => matchOne(n, known));
}

export const NewCompany = z.object({
  name: z.string().trim().min(2, "Indiquez le nom de l'entreprise.").max(120),
  siren: z.string().trim().optional(),
  website: z.string().trim().max(200).optional(),
}).superRefine((v, ctx) => {
  if (!v.siren && !v.website) ctx.addIssue({ code: "custom", message: "Indiquez le SIREN ou le site de l'entreprise." });
  if (v.siren && !validSiren(v.siren)) ctx.addIssue({ code: "custom", path: ["siren"], message: "SIREN invalide : 9 chiffres, clé de contrôle comprise." });
  if (v.website) {
    if (!hostOf(v.website)) ctx.addIssue({ code: "custom", path: ["website"], message: "Adresse de site invalide." });
    else if (isBlockedUrl(v.website)) ctx.addIssue({ code: "custom", path: ["website"], message: "LinkedIn, Instagram et Facebook ne sont pas des sites d'entreprise acceptés." });
  }
});
export type NewCompany = z.infer<typeof NewCompany>;

export interface CompanyCreateStore {
  bySiren(siren: string): Promise<{ id: string; name: string } | null>;
  insert(c: { name: string; siren: string | null; website: string | null }): Promise<string>;
  audit(e: { actorId: string; event: string; entityId: string; details: Record<string, unknown> }): Promise<void>;
}

/** Crée l'entreprise saisie (sans compte CRM, sans cible) ; si le SIREN existe déjà, renvoie l'entreprise connue. */
export async function createCompany(store: CompanyCreateStore, actorId: string, input: NewCompany): Promise<{ id: string; name: string; existing: boolean }> {
  const siren = input.siren ? cleanSiren(input.siren) : null;
  if (siren) {
    const found = await store.bySiren(siren);
    if (found) return { ...found, existing: true };
  }
  const h = input.website ? hostOf(input.website) : null;
  const id = await store.insert({ name: input.name, siren, website: h ? `https://${h}` : null });
  await store.audit({ actorId, event: "company.created", entityId: id, details: { siren, website: h } });
  return { id, name: input.name, existing: false };
}
