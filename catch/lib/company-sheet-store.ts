// Lecture de la fiche entreprise en base (P4-1). Lecture seule : aucune écriture, aucun écrasement du CRM.
import "server-only";
import { db, must } from "./db";
import { buildSheet, type Sheet, type SheetRaw } from "./company-sheet";

type Doc = { url: string; published_at: string | null } | null;

export async function loadSheet(id: string): Promise<Sheet | null> {
  const c = db();
  const company = must(
    await c.from("companies").select("id, name, siren, website, sector, is_target, excluded_reason, account_id").eq("id", id).maybeSingle<SheetRaw["company"] & { account_id: string | null }>(),
    "l'entreprise",
  );
  if (!company) return null;
  const accountId = company.account_id;

  const [account, status, fields, links, insights, contacts, suppressed, notes, actions, competitors, sites] = await Promise.all([
    accountId ? c.from("accounts").select("name, siren, industry, account_type").eq("id", accountId).maybeSingle() : Promise.resolve({ data: null, error: null }),
    c.from("company_status").select("classification").eq("company_id", id).maybeSingle<{ classification: string }>(),
    c.from("field_sources").select("field_name, value, documents(url, published_at)").eq("entity_type", "company").eq("entity_id", id).returns<{ field_name: string; value: string | null; documents: Doc }[]>(),
    c.from("relationships").select("id, proof, review, correction, competitors(name), evidences(id, quote, reasoning, quote_verified, polarity, internal_note_id, documents(url, published_at))").eq("company_id", id)
      .returns<{ id: string; proof: "confirmed" | "probable" | "weak"; review: "pending" | "approved" | "rejected"; correction: string | null; competitors: { name: string } | null;
        evidences: { id: string; quote: string; reasoning: string; quote_verified: boolean; polarity: "supports" | "contradicts"; internal_note_id: string | null; documents: Doc }[] }[]>(),
    c.from("insights").select("id, kind, summary, is_hypothesis, documents(url, published_at)").eq("company_id", id).returns<{ id: string; kind: "risque" | "opportunite"; summary: string; is_hypothesis: boolean; documents: Doc }[]>(),
    c.from("contacts").select("id, first_name, last_name, job_title, email, phone, source_kind, source_url, collected_at").or(accountId ? `company_id.eq.${id},account_id.eq.${accountId}` : `company_id.eq.${id}`).limit(200),
    c.from("suppression_list").select("email, full_name, company_name"),
    c.from("internal_notes").select("id, body, verified, created_at, author_id, author:profiles!author_id(full_name)").eq("company_id", id).returns<{ id: string; body: string; verified: boolean; created_at: string; author_id: string; author: { full_name: string | null } | null }[]>(),
    c.from("actions").select("id, title, due_date, status, follow_up, owner_id, owner:profiles!owner_id(full_name)").eq("company_id", id).returns<{ id: string; title: string; due_date: string; status: string; follow_up: string | null; owner_id: string; owner: { full_name: string | null } | null }[]>(),
    c.from("competitors").select("id, name").order("name"),
    c.from("sites").select("id, site_type, address, postcode, city").eq("company_id", id),
  ]);

  const raw: SheetRaw = {
    company,
    classification: status.data?.classification ?? null,
    account: account.data ?? null,
    fieldSources: must(fields, "les sources").map((f) => ({ field_name: f.field_name, value: f.value, url: f.documents?.url ?? null, date: f.documents?.published_at ?? null })),
    links: must(links, "les liens").map((l) => ({
      id: l.id, competitor: l.competitors?.name ?? "—", proof: l.proof, review: l.review, correction: l.correction,
      evidences: l.evidences.map((e) => ({ id: e.id, quote: e.quote, reasoning: e.reasoning, quote_verified: e.quote_verified, polarity: e.polarity, internal: e.internal_note_id !== null, url: e.documents?.url ?? null, date: e.documents?.published_at ?? null })),
    })),
    insights: must(insights, "les risques").map((i) => ({ id: i.id, kind: i.kind, summary: i.summary, is_hypothesis: i.is_hypothesis, url: i.documents?.url ?? null, date: i.documents?.published_at ?? null })),
    contacts: must(contacts, "les contacts") as SheetRaw["contacts"],
    suppressions: must(suppressed, "la liste d'exclusion") as SheetRaw["suppressions"],
    notes: must(notes, "les notes").map((n) => ({ id: n.id, authorId: n.author_id, body: n.body, verified: n.verified, author: n.author?.full_name ?? null, created_at: n.created_at })),
    actions: must(actions, "les actions").map((a) => ({ id: a.id, title: a.title, ownerId: a.owner_id, owner: a.owner?.full_name ?? null, due_date: a.due_date, status: a.status, follow_up: a.follow_up })),
    competitors: must(competitors, "les concurrents") as { id: string; name: string }[],
    sites: must(sites, "les sites") as SheetRaw["sites"],
  };
  return buildSheet(raw);
}
