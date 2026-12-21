// Recherche de décideurs (P4-4, F10). Ordre PRD : achats, transport, supply chain / logistique, responsables de ces fonctions,
// pièces et après-vente, direction générale en PME. Un contact introuvable reste vide ; chaque contact garde sa source et sa date ;
// aucune personne de la liste d'exclusion n'est enregistrée ; un contact déjà connu (CRM compris) n'est jamais modifié.
import { normText } from "./normalize";
import { roleFamily } from "./roles";
import { isSuppressed, type Suppression } from "./suppression";
import type { ContactsProvider, ProviderCompany, ProviderContact } from "./contacts-provider";

/** Rang des familles de fonctions retenues ; toute autre fonction est écartée. */
export const FAMILY_RANK: Record<string, number> = { achats: 0, transport: 1, supply: 2, operations: 3, appro: 3, apres_vente: 4, direction: 5 };
export const DEFAULT_RETENTION_MONTHS = 24; // hypothèse à confirmer avec le RGPD

export const roleRank = (jobTitle: string | null | undefined): number => {
  const t = (jobTitle ?? "").trim();
  return t ? FAMILY_RANK[roleFamily(t)] ?? 99 : 99;
};

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
const PHONE = /^\+?[0-9][0-9 .()-]{6,19}$/;
const clean = (s: string | null | undefined, max = 120) => { const v = (s ?? "").replace(/\s+/g, " ").trim().slice(0, max); return v || null; };

export type NewContact = {
  firstName: string | null; lastName: string | null; jobTitle: string; email: string | null; phone: string | null;
  sourceKind: string; sourceUrl: string | null; collectedAt: string; retentionUntil: string;
};
export type ExistingContact = { first_name: string | null; last_name: string | null; email: string | null };

export interface ContactsStore {
  existing(companyId: string): Promise<ExistingContact[]>;
  suppressions(): Promise<Suppression[]>;
  insert(companyId: string, contacts: NewContact[]): Promise<number>;
  audit(e: { actorId: string; event: string; entityId: string; details: Record<string, unknown> }): Promise<void>;
}

export type FindResult = { added: number; skipped: { suppressed: number; duplicate: number; irrelevant: number; incomplete: number } };

const personKey = (first: string | null, last: string | null) => normText(`${first ?? ""} ${last ?? ""}`);

function safeUrl(u: string | null | undefined): string | null {
  if (!u) return null;
  try { const x = new URL(u); return x.protocol === "https:" || x.protocol === "http:" ? x.toString() : null; } catch { return null; }
}

export function retentionDate(now: Date, months: number): string {
  const d = new Date(now);
  d.setUTCMonth(d.getUTCMonth() + months);
  return d.toISOString().slice(0, 10);
}

export async function findContacts(
  deps: { provider: ContactsProvider; store: ContactsStore; now?: () => Date; retentionMonths?: number },
  actorId: string, companyId: string, company: ProviderCompany,
): Promise<FindResult> {
  const now = (deps.now ?? (() => new Date()))();
  const skipped = { suppressed: 0, duplicate: 0, irrelevant: 0, incomplete: 0 };
  const raw: ProviderContact[] = await deps.provider.find(company);
  const [existing, suppressions] = await Promise.all([deps.store.existing(companyId), deps.store.suppressions()]);
  const knownEmails = new Set(existing.map((e) => (e.email ?? "").toLowerCase()).filter(Boolean));
  const knownPeople = new Set(existing.map((e) => personKey(e.first_name, e.last_name)).filter(Boolean));

  const keep: (NewContact & { rank: number })[] = [];
  for (const c of raw) {
    const first = clean(c.firstName, 60), last = clean(c.lastName, 60), title = clean(c.jobTitle);
    if (!last || !title) { skipped.incomplete++; continue; }   // sans nom ni fonction, rien à proposer
    const rank = roleRank(title);
    if (rank === 99) { skipped.irrelevant++; continue; }
    const email = c.email && EMAIL.test(c.email.trim()) ? c.email.trim().toLowerCase() : null;   // invalide : le champ reste vide
    const phone = c.phone && PHONE.test(c.phone.trim()) ? c.phone.trim() : null;
    if (isSuppressed({ email, fullName: [first, last].filter(Boolean).join(" "), companyName: company.name }, suppressions)) { skipped.suppressed++; continue; }
    const key = personKey(first, last);
    if ((email && knownEmails.has(email)) || knownPeople.has(key)) { skipped.duplicate++; continue; }
    if (email) knownEmails.add(email);
    knownPeople.add(key);
    keep.push({ rank, firstName: first, lastName: last, jobTitle: title, email, phone, sourceKind: `fournisseur:${deps.provider.id}`, sourceUrl: safeUrl(c.sourceUrl), collectedAt: now.toISOString(), retentionUntil: retentionDate(now, deps.retentionMonths ?? DEFAULT_RETENTION_MONTHS) });
  }
  keep.sort((a, b) => a.rank - b.rank);
  const added = keep.length ? await deps.store.insert(companyId, keep.map((k) => { const { rank, ...rest } = k; void rank; return rest; })) : 0;
  await deps.store.audit({ actorId, event: "contacts.searched", entityId: companyId, details: { provider: deps.provider.id, added, skipped } });
  return { added, skipped };
}
