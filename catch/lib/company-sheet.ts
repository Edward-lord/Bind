// Fiche entreprise (P4-1, F6) : assemblage pur des lignes de la base en une fiche lisible.
// Règles : un champ introuvable reste vide ; un écart avec le CRM est proposé à côté, jamais appliqué ;
// seuls les liens validés par une personne servent à une action ; les personnes de la liste d'exclusion n'apparaissent pas.
import { normText } from "./normalize";
import { linkedinSearchUrl, orderedRoles, type TargetRole } from "./roles";
import { isSuppressed, type Suppression } from "./suppression";
import { roleRank } from "./contacts-find";

export type Source = { url: string | null; date: string | null };

export type FieldKey = "name" | "siren" | "website" | "sector";
export const FIELD_LABEL: Record<FieldKey, string> = { name: "Raison sociale", siren: "SIREN", website: "Site web", sector: "Secteur" };

export type SheetField = {
  key: FieldKey; label: string;
  /** Valeur de la fiche ; null = introuvable, le champ reste vide. */
  value: string | null;
  source: Source | null;
  /** Valeur du compte CRM, affichée à côté ; jamais écrasée. */
  crm: string | null;
  /** Vrai si la fiche et le CRM sont tous deux renseignés avec des valeurs différentes. */
  gap: boolean;
};

export type SheetLink = {
  id: string; competitor: string; proof: "confirmed" | "probable" | "weak"; review: "pending" | "approved"; correction: string | null;
  /** Un lien ne sert à une action commerciale qu'une fois validé par une personne. */
  usable: boolean;
  evidences: { id: string; quote: string; reasoning: string; verified: boolean; contradicts: boolean; internal: boolean; source: Source | null }[];
};

export type SheetInsight = { id: string; kind: "risque" | "opportunite"; summary: string; hypothesis: boolean; source: Source | null };
export type SheetContact = {
  id: string; name: string; title: string | null; email: string | null; phone: string | null; /** Recherche à faire à la main sur LinkedIn. */ linkedin: string; source: { kind: string | null; url: string | null; date: string | null } | null;
};
export type SheetNote = { id: string; authorId: string | null; body: string; verified: boolean; author: string | null; created_at: string };
export type SheetAction = { id: string; title: string; ownerId: string | null; owner: string | null; due_date: string; status: string; follow_up: string | null; overdue: boolean };
export type SheetSite = { id: string; type: string; address: string | null; postcode: string | null; city: string | null };

export type Sheet = {
  id: string; name: string; classification: string | null; isCatClient: boolean; target: boolean; excludedReason: string | null;
  fields: SheetField[];
  links: SheetLink[];
  insights: { risks: SheetInsight[]; opportunities: SheetInsight[] };
  contacts: SheetContact[];
  /** Recherches à faire à la main sur LinkedIn : des adresses de recherche, jamais d'extraction. */
  searches: Pick<TargetRole, "label" | "linkedin">[];
  notes: SheetNote[];
  actions: SheetAction[];
  sites: SheetSite[];
  /** Concurrents proposés pour rattacher une information interne à un lien. */
  competitors: { id: string; name: string }[];
};

export type SheetRaw = {
  company: { id: string; name: string; siren: string | null; website: string | null; sector: string | null; is_target: boolean; excluded_reason: string | null };
  classification: string | null;
  account: { name: string; siren: string | null; industry: string | null; account_type: string | null } | null;
  fieldSources: { field_name: string; value: string | null; url: string | null; date: string | null }[];
  links: { id: string; competitor: string; proof: SheetLink["proof"]; review: "pending" | "approved" | "rejected"; correction: string | null;
    evidences: { id: string; quote: string; reasoning: string; quote_verified: boolean; polarity: "supports" | "contradicts"; internal?: boolean; url: string | null; date: string | null }[] }[];
  insights: { id: string; kind: "risque" | "opportunite"; summary: string; is_hypothesis: boolean; url: string | null; date: string | null }[];
  contacts: { id: string; first_name: string | null; last_name: string | null; job_title: string | null; email: string | null; phone: string | null;
    source_kind: string | null; source_url: string | null; collected_at: string | null }[];
  suppressions: Suppression[];
  notes: { id: string; authorId: string | null; body: string; verified: boolean; author: string | null; created_at: string }[];
  actions: { id: string; title: string; ownerId?: string | null; owner: string | null; due_date: string; status: string; follow_up: string | null }[];
  sites: { id: string; site_type: string; address: string | null; postcode: string | null; city: string | null }[];
  competitors?: { id: string; name: string }[];
};

const clean = (s: string | null | undefined): string | null => {
  const v = (s ?? "").trim();
  return v === "" ? null : v;
};
const same = (a: string, b: string) => normText(a).replace(/[^a-z0-9]/g, "") === normText(b).replace(/[^a-z0-9]/g, "");
const host = (u: string) => u.replace(/^https?:\/\//i, "").replace(/^www\./i, "").replace(/\/.*$/, "").toLowerCase();

function compare(key: FieldKey, a: string, b: string): boolean {
  if (key === "website") return host(a) === host(b);
  if (key === "siren") return a.replace(/\s/g, "") === b.replace(/\s/g, "");
  return same(a, b);
}

export function buildSheet(raw: SheetRaw, today: Date = new Date()): Sheet {
  const crmOf: Record<FieldKey, string | null> = {
    name: clean(raw.account?.name), siren: clean(raw.account?.siren), website: null, sector: clean(raw.account?.industry),
  };
  const valueOf: Record<FieldKey, string | null> = {
    name: clean(raw.company.name), siren: clean(raw.company.siren), website: clean(raw.company.website), sector: clean(raw.company.sector),
  };
  const fields = (Object.keys(FIELD_LABEL) as FieldKey[]).map((key): SheetField => {
    const value = valueOf[key];
    const crm = crmOf[key];
    const src = value
      ? raw.fieldSources.filter((s) => s.field_name === key && clean(s.value) !== null && compare(key, s.value!, value)).sort((a, b) => (b.date ?? "").localeCompare(a.date ?? ""))[0]
      : undefined;
    return {
      key, label: FIELD_LABEL[key], value, crm,
      source: src ? { url: src.url, date: src.date } : null,
      gap: value !== null && crm !== null && !compare(key, value, crm),
    };
  });

  const links: SheetLink[] = raw.links
    .filter((l): l is typeof l & { review: "pending" | "approved" } => l.review !== "rejected")
    .map((l) => ({
      id: l.id, competitor: l.competitor, proof: l.proof, review: l.review, correction: l.correction, usable: l.review === "approved",
      evidences: l.evidences.map((e) => ({ id: e.id, quote: e.quote, reasoning: e.reasoning, verified: e.quote_verified, contradicts: e.polarity === "contradicts", internal: !!e.internal, source: e.url || e.date ? { url: e.url, date: e.date } : null })),
    }))
    .sort((a, b) => Number(b.usable) - Number(a.usable) || ({ confirmed: 0, probable: 1, weak: 2 }[a.proof] - { confirmed: 0, probable: 1, weak: 2 }[b.proof]));

  const insight = (kind: SheetInsight["kind"]) =>
    raw.insights.filter((i) => i.kind === kind).map((i): SheetInsight => ({ id: i.id, kind, summary: i.summary, hypothesis: i.is_hypothesis, source: i.url || i.date ? { url: i.url, date: i.date } : null }));

  const fullName = (c: { first_name: string | null; last_name: string | null }) => [clean(c.first_name), clean(c.last_name)].filter(Boolean).join(" ");
  const contacts = raw.contacts
    .filter((c) => !isSuppressed({ email: c.email, fullName: fullName(c), companyName: raw.company.name }, raw.suppressions))
    .map((c): SheetContact => ({
      id: c.id, name: fullName(c) || "—", title: clean(c.job_title), email: clean(c.email), phone: clean(c.phone),
      linkedin: linkedinSearchUrl(raw.company.name, fullName(c)),
      source: c.source_kind || c.source_url || c.collected_at ? { kind: c.source_kind, url: c.source_url, date: c.collected_at } : null,
    }))
    .sort((a, b) => roleRank(a.title) - roleRank(b.title) || a.name.localeCompare(b.name, "fr"));

  const notes = [...raw.notes].sort((a, b) => Number(b.verified) - Number(a.verified) || b.created_at.localeCompare(a.created_at));
  const day = today.toISOString().slice(0, 10);
  const actions = raw.actions
    .map((a): SheetAction => ({ ...a, ownerId: a.ownerId ?? null, overdue: (a.status === "todo" || a.status === "doing") && a.due_date < day }))
    .sort((a, b) => Number(a.status === "done" || a.status === "cancelled") - Number(b.status === "done" || b.status === "cancelled") || a.due_date.localeCompare(b.due_date));

  return {
    id: raw.company.id, name: raw.company.name, classification: raw.classification,
    isCatClient: raw.classification === "client_cat" || raw.classification === "client_commun",
    target: raw.company.is_target, excludedReason: clean(raw.company.excluded_reason),
    fields, links,
    insights: { risks: insight("risque"), opportunities: insight("opportunite") },
    contacts,
    searches: orderedRoles(raw.company.name).slice(0, 6).map((r) => ({ label: r.label, linkedin: r.linkedin })),
    notes, actions,
    competitors: raw.competitors ?? [],
    sites: raw.sites.map((s) => ({ id: s.id, type: s.site_type, address: clean(s.address), postcode: clean(s.postcode), city: clean(s.city) })),
  };
}
