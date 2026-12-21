// Chargement des données d'export et dépôt des fichiers (P4-7). Fichiers en stockage privé, lien temporaire.
import "server-only";
import { randomBytes } from "node:crypto";
import { db, must } from "./db";
import type { ExportCompany, ExportContact } from "./export-prospecting";
import type { Suppression } from "./suppression";

type Imp = { id: string; headers: string[] } | null;

export async function loadExportData(companyIds: string[]) {
  const c = db();
  const companies = must(await c.from("companies").select("id, name, siren, website, sector, account_id").in("id", companyIds).returns<{ id: string; name: string; siren: string | null; website: string | null; sector: string | null; account_id: string | null }[]>(), "les entreprises");
  const accountIds = companies.map((x) => x.account_id).filter((x): x is string => !!x);
  const [accounts, status, links, insights, notes, contactsByCompany, contactsByAccount, suppressions, impA, impC] = await Promise.all([
    accountIds.length ? c.from("accounts").select("id, crm_id, name, siren, industry, owner_id, import_id, raw_values").in("id", accountIds) : Promise.resolve({ data: [], error: null }),
    c.from("company_status").select("company_id, classification").in("company_id", companyIds),
    c.from("relationships").select("company_id, proof, review, competitors(name), reviewer:profiles!reviewed_by(full_name), reviewed_at, evidences(quote, quote_verified, polarity, documents(url, published_at))").in("company_id", companyIds).eq("review", "approved"),
    c.from("insights").select("company_id, kind, summary").in("company_id", companyIds),
    c.from("internal_notes").select("company_id, body, verified").in("company_id", companyIds),
    c.from("contacts").select("company_id, account_id, crm_id, first_name, last_name, job_title, email, phone, source_kind, source_url, collected_at, retention_until, import_id, raw_values").in("company_id", companyIds),
    accountIds.length ? c.from("contacts").select("company_id, account_id, crm_id, first_name, last_name, job_title, email, phone, source_kind, source_url, collected_at, retention_until, import_id, raw_values").in("account_id", accountIds) : Promise.resolve({ data: [], error: null }),
    c.from("suppression_list").select("email, full_name, company_name"),
    c.from("imports").select("id, headers").eq("kind", "accounts").in("status", ["done", "partial"]).order("created_at", { ascending: false }).limit(1).maybeSingle<NonNullable<Imp>>(),
    c.from("imports").select("id, headers").eq("kind", "contacts").in("status", ["done", "partial"]).order("created_at", { ascending: false }).limit(1).maybeSingle<NonNullable<Imp>>(),
  ]);

  type Acc = NonNullable<ExportCompany["account"]> & { id: string };
  const accById = new Map((must(accounts, "les comptes") as Acc[]).map((a) => [a.id, a]));
  const cls = new Map((must(status, "les statuts") as { company_id: string; classification: string }[]).map((s) => [s.company_id, s.classification]));
  type L = { company_id: string; proof: "confirmed" | "probable" | "weak"; review: "approved"; competitors: { name: string } | null; reviewer: { full_name: string | null } | null; reviewed_at: string | null; evidences: { quote: string; quote_verified: boolean; polarity: string; documents: { url: string; published_at: string | null } | null }[] };
  const linksBy = new Map<string, L[]>();
  for (const l of must(links, "les liens") as unknown as L[]) linksBy.set(l.company_id, [...(linksBy.get(l.company_id) ?? []), l]);
  const group = <T extends { company_id: string }>(rows: T[]) => { const m = new Map<string, T[]>(); for (const r of rows) m.set(r.company_id, [...(m.get(r.company_id) ?? []), r]); return m; };
  const insBy = group(must(insights, "les risques") as { company_id: string; kind: "risque" | "opportunite"; summary: string }[]);
  const noteBy = group(must(notes, "les notes") as { company_id: string; body: string; verified: boolean }[]);

  const exportCompanies: ExportCompany[] = companies.map((co) => ({
    id: co.id, name: co.name, siren: co.siren, website: co.website, sector: co.sector, classification: cls.get(co.id) ?? "non_classe",
    account: co.account_id && accById.get(co.account_id) ? accById.get(co.account_id)! : null,
    links: (linksBy.get(co.id) ?? []).map((l) => {
      const ev = l.evidences.find((e) => e.quote_verified && e.polarity === "supports");
      return { competitor: l.competitors?.name ?? "", proof: l.proof, review: l.review, quote: ev?.quote ?? null, sourceUrl: ev?.documents?.url ?? null, sourceDate: ev?.documents?.published_at ?? null, reviewer: l.reviewer?.full_name ?? null, reviewedAt: l.reviewed_at };
    }),
    insights: (insBy.get(co.id) ?? []).map((i) => ({ kind: i.kind, summary: i.summary })),
    notes: (noteBy.get(co.id) ?? []).map((n) => ({ body: n.body, verified: n.verified })),
  }));

  const accToCompany = new Map(companies.filter((x) => x.account_id).map((x) => [x.account_id!, x.id]));
  type CR = { company_id: string | null; account_id: string | null } & Omit<ExportContact, "companyId">;
  const seen = new Set<string>();
  const contacts: ExportContact[] = [];
  for (const r of [...(must(contactsByCompany, "les contacts") as CR[]), ...(must(contactsByAccount, "les contacts") as CR[])]) {
    const companyId = r.company_id ?? (r.account_id ? accToCompany.get(r.account_id) : undefined);
    if (!companyId) continue;
    const key = r.crm_id ?? `${companyId}:${r.first_name}:${r.last_name}:${r.email}`;
    if (seen.has(key)) continue;
    seen.add(key);
    contacts.push({ ...r, companyId });
  }
  return { companies: exportCompanies, contacts, suppressions: must(suppressions, "la liste d'exclusion") as Suppression[], accountsImport: must(impA, "les imports") as Imp, contactsImport: must(impC, "les imports") as Imp };
}

const TTL_SECONDS = 15 * 60;

/** Dépose le fichier en stockage privé, trace l'export et renvoie un lien temporaire. */
export async function storeExport(args: { kind: "accounts" | "contacts"; buffer: Buffer; userId: string; filters: Record<string, unknown> }): Promise<{ url: string; path: string }> {
  const stamp = new Date().toISOString().slice(0, 10);
  const path = `${args.userId}/${stamp}-${args.kind}-${randomBytes(6).toString("hex")}.xlsx`;
  const up = await db().storage.from("exports").upload(path, args.buffer, { contentType: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet", upsert: false });
  if (up.error) throw new Error(`Dépôt du fichier impossible : ${up.error.message}`);
  const signed = await db().storage.from("exports").createSignedUrl(path, TTL_SECONDS, { download: `${args.kind === "accounts" ? "Accounts" : "Contacts"}_CATch_${stamp}.xlsx` });
  if (signed.error || !signed.data) throw new Error(`Lien de téléchargement impossible : ${signed.error?.message ?? "inconnu"}`);
  must(await db().from("exports").insert({ kind: args.kind, file_path: path, filters: args.filters, requested_by: args.userId, expires_at: new Date(Date.now() + TTL_SECONDS * 1000).toISOString() }).select("id"), "les exports");
  await db().from("audit_log").insert({ actor_id: args.userId, event: "export.prospecting", entity_type: "export", details: { kind: args.kind, path } });
  return { url: signed.data.signedUrl, path };
}
