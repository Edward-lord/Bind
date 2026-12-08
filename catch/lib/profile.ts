// Fiche entreprise (recherche inverse) : CRM, veille, preuves, notes, contacts, typologie, actualités.
import "server-only";
import { db, must } from "./db";
import { bestMatch, normName, textNamesCompany } from "./normalize";
import { crmLookup } from "./targets";
import { loadAccounts, targetEvidence, notesFor } from "./targets-db";
import { getManualClients } from "./settings";
import { matchSegments } from "./segments";
import { fetchNews, selectNewsAbout, type NewsItem } from "./rss";
import { orderedRoles } from "./roles";
import type { Registry } from "./registry";
import { CAT_STATUS_LABEL } from "./crm";
import { EVIDENCE_LABEL } from "./evidence";

export type CompetitorLink = { name: string; level: "verifiee" | "non_verifiee" | "cite_presse"; quote: string | null; url: string; source: string; date: string | null };

export async function buildProfile(q: string, opts: { withNews?: boolean } = {}) {
  const name = q.trim().slice(0, 160);
  const norm = normName(name);
  const [accounts, manual] = await Promise.all([loadAccounts(), getManualClients()]);
  const crm = crmLookup(name, accounts, manual);
  let target = ((must(await db().from("targets").select("*").eq("company_norm", norm).limit(1), "cibles") as Record<string, unknown>[])[0] ?? null);
  if (!target) target = (must(await db().from("targets").select("*").contains("norms", [norm]).limit(1), "cibles") as Record<string, unknown>[])[0] ?? null;
  if (!target) {
    // rapprochement tolérant sur les cibles connues
    const all = must(await db().from("targets").select("id,company,company_norm").limit(5000), "cibles") as { id: string; company: string }[];
        const m = bestMatch(name, all, (t) => t.company);
    if (m) target = (must(await db().from("targets").select("*").eq("id", m.item.id).limit(1), "cibles") as Record<string, unknown>[])[0] ?? null;
  }
  const norms = target ? (target.norms as string[]) : [norm];
  const evidence = await targetEvidence(norms);
  const comps = must(await db().from("competitors").select("id,name"), "concurrents") as { id: string; name: string }[];

  // Concurrents : preuve vérifiée / non vérifiée (mentions client ou signal) / simplement cités dans la presse.
  const links = new Map<string, CompetitorLink>();
  for (const e of evidence) {
    if (e.relation !== "client" && e.relation !== "signal_prospect") continue;
    const level = e.verified ? "verifiee" : "non_verifiee";
    const prev = links.get(e.competitor);
    if (!prev || (prev.level !== "verifiee" && level === "verifiee")) links.set(e.competitor, { name: e.competitor, level, quote: e.quote, url: e.url, source: e.source, date: e.published_at });
  }
  for (const e of evidence) {
    if (!links.has(e.competitor)) links.set(e.competitor, { name: e.competitor, level: "cite_presse", quote: e.quote, url: e.url, source: e.source, date: e.published_at });
  }

  let news: (NewsItem & { competitors: string[] })[] = [];
  let newsError: string | null = null;
  if (opts.withNews !== false) {
    try {
      news = selectNewsAbout(await fetchNews(`"${name}"`), name, comps.map((c) => c.name)).slice(0, 12);
    } catch (e) {
      newsError = e instanceof Error ? e.message : "Google Actualités est injoignable pour le moment : réessayez plus tard.";
    }
  }
  // Concurrents simplement cités avec l'entreprise dans l'actualité (pas une preuve de contrat).
  for (const n of news) for (const c of n.competitors) {
    if (!links.has(c)) links.set(c, { name: c, level: "cite_presse", quote: n.title, url: n.url, source: n.source, date: n.published_at });
  }

  const notes = await notesFor(name);
  const contacts = crm
    ? (must(await db().from("cat_contacts").select("name,title,department,email,mobile,account_name").eq("account_name", crm.account.name).limit(50), "contacts") as { name: string; title: string | null; department: string | null; email: string | null; mobile: string | null }[])
    : [];
  const segments = matchSegments(target ? String(target.company) : name).slice(0, 3).map((m) => ({ segment: m.segment.label, segmentEn: m.segment.labelEn, type: m.type, name: m.name, kind: m.kind }));
  const roles = orderedRoles(target ? String(target.company) : name, (target?.roles as string[]) ?? []);
  return { name, norm, crm: crm ? { account: crm.account.name, status: crm.account.cat_status, owner: crm.account.owner, kind: crm.kind } : null, target, evidence, competitors: [...links.values()], news, newsError, notes, contacts, segments, roles };
}

export type Profile = Awaited<ReturnType<typeof buildProfile>>;

/** Faits numérotés transmis au plan de prospection (uniquement ce qui est affiché dans la fiche). */
export function profileFacts(p: Profile, registry: Registry | null): { n: number; fait: string; source: string }[] {
  const facts: { fait: string; source: string }[] = [];
  if (registry) {
    facts.push({ fait: `${registry.name} — siège à ${registry.ville ?? "?"} (${registry.departement ?? "?"}), effectif ${registry.effectif ?? "non communiqué"}, catégorie ${registry.categorie ?? "?"}, ${registry.etablissements_ouverts ?? registry.etablissements ?? "?"} établissement(s), activité ${registry.naf_label ?? registry.naf ?? "?"}.`, source: "Registre national (recherche-entreprises.api.gouv.fr)" });
  }
  facts.push({ fait: p.crm ? `Statut CAT : ${CAT_STATUS_LABEL[p.crm.status]}${p.crm.owner ? ` (commercial : ${p.crm.owner})` : ""}.` : "Entreprise absente du CRM CAT (aucun compte).", source: "CRM CAT" });
  for (const s of p.segments) facts.push({ fait: `Typologie CAT : segment ${s.segmentEn}, compte ${s.type === "actuel" ? "actuel" : "cible"} (${s.name}).`, source: "Typologie Cargo France" });
  if (p.target) {
    const t = p.target as Record<string, unknown>;
    facts.push({ fait: `Analyse CATch : ${EVIDENCE_LABEL[(t.status as keyof typeof EVIDENCE_LABEL) ?? "signal_faible"]}, secteur ${t.sector ?? "non évalué"}${t.summary ? ` — ${t.summary}` : ""}.`, source: "Analyse CATch (hypothèse étayée)" });
    for (const s of ((t.signals as string[]) ?? []).slice(0, 4)) facts.push({ fait: `Signal : ${s}`, source: "Analyse CATch" });
  }
  // Les preuves concurrentes servent au contexte interne, jamais à un message destiné au prospect.
  for (const e of p.evidence.filter((x) => x.verified).slice(0, 4)) facts.push({ fait: `(Contexte interne, ne pas citer au prospect) Relation probable avec un prestataire logistique : « ${e.quote.slice(0, 220)} »`, source: e.url });
  for (const n of p.news.slice(0, 6)) facts.push({ fait: `Actualité du ${n.published_at?.slice(0, 10) ?? "?"} : ${n.title}`, source: n.url });
  for (const n of p.notes.slice(0, 5)) facts.push({ fait: `Note interne : ${n.content.slice(0, 300)}`, source: "Note interne CAT" });
  return facts.slice(0, 30).map((f, i) => ({ n: i + 1, ...f }));
}

export function profileMentionsCompany(text: string, name: string): boolean {
  return textNamesCompany(text, name);
}
