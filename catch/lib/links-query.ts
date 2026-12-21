// Lecture des liens à valider, avec leurs indices (P3-7). Le texte des pages est une donnée non fiable : il est renvoyé tel quel
// pour affichage en texte brut ; seules les adresses http(s) sont rendues cliquables (lib/safe-url.ts côté écran).
import "server-only";
import { db, must } from "./db";

export type LinkEvidence = {
  id: string; quote: string; reasoning: string; strength: "explicit" | "indirect"; polarity: "supports" | "contradicts"; quote_verified: boolean;
  source: { url: string; doc_type: string; published_at: string | null } | null;
};
export type LinkItem = {
  id: string; proof: "confirmed" | "probable" | "weak"; review: "pending" | "approved" | "rejected"; correction: string | null;
  reviewed_at: string | null; reviewer: string | null; created_at: string;
  company: { id: string; name: string }; competitor: { id: string; name: string }; evidences: LinkEvidence[];
};

type Raw = {
  id: string; proof: LinkItem["proof"]; review: LinkItem["review"]; correction: string | null; reviewed_at: string | null; created_at: string;
  companies: { id: string; name: string } | null; competitors: { id: string; name: string } | null;
  reviewer: { full_name: string | null } | null;
  evidences: { id: string; quote: string; reasoning: string; strength: LinkEvidence["strength"]; polarity: LinkEvidence["polarity"]; quote_verified: boolean; documents: { url: string; doc_type: string; published_at: string | null } | null }[];
};

const PROOF_ORDER = { confirmed: 0, probable: 1, weak: 2 } as const;

const SELECT = "id, proof, review, correction, reviewed_at, created_at, companies(id, name), competitors(id, name), reviewer:profiles!reviewed_by(full_name), evidences(id, quote, reasoning, strength, polarity, quote_verified, documents(url, doc_type, published_at))";

function mapLink(r: Raw): LinkItem {
  return {
    id: r.id, proof: r.proof, review: r.review, correction: r.correction, reviewed_at: r.reviewed_at, reviewer: r.reviewer?.full_name ?? null, created_at: r.created_at,
    company: r.companies!, competitor: r.competitors!,
    evidences: r.evidences.map((e) => ({ id: e.id, quote: e.quote, reasoning: e.reasoning, strength: e.strength, polarity: e.polarity, quote_verified: e.quote_verified, source: e.documents })),
  };
}

export async function linksByIds(ids: string[]): Promise<LinkItem[]> {
  if (ids.length === 0) return [];
  const rows = must(await db().from("relationships").select(SELECT).in("id", ids).returns<Raw[]>(), "les liens");
  return rows.filter((r) => r.companies && r.competitors).map(mapLink);
}

export async function listLinks(review: LinkItem["review"], limit = 100): Promise<{ links: LinkItem[]; counts: Record<LinkItem["review"], number> }> {
  const rows = must(
    await db()
      .from("relationships")
      .select(SELECT)
      .eq("review", review)
      .order("created_at", { ascending: false })
      .limit(limit)
      .returns<Raw[]>(),
    "les liens",
  );
  const links = rows
    .filter((r) => r.companies && r.competitors)
    .map(mapLink)
    .sort((a, b) => PROOF_ORDER[a.proof] - PROOF_ORDER[b.proof]);
  const counts = { pending: 0, approved: 0, rejected: 0 } as Record<LinkItem["review"], number>;
  for (const k of ["pending", "approved", "rejected"] as const) {
    const { count } = await db().from("relationships").select("id", { count: "exact", head: true }).eq("review", k);
    counts[k] = count ?? 0;
  }
  return { links, counts };
}
