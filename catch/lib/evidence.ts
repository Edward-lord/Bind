// Règles de précision (section 6) : vérification des extraits, statut de preuve, plafonds de priorité.
import { normText, textNamesCompany } from "./normalize";

export type Relation = "client" | "partenaire" | "signal_prospect" | "autre";
export type EvidenceStatus = "client_confirme" | "client_probable" | "signal_faible";
export type Priority = "haute" | "moyenne" | "basse";

/** Une preuve est valide si la citation est retrouvée mot pour mot dans le document ET nomme l'entreprise. */
export function verifyQuote(documentText: string, quote: string, company: string): { found: boolean; namesCompany: boolean; verified: boolean } {
  const q = normText(quote);
  const found = q.length >= 8 && ` ${normText(documentText)} `.includes(` ${q} `);
  const namesCompany = textNamesCompany(quote, company);
  return { found, namesCompany, verified: found && namesCompany };
}

/** Seules les relations client et signal_prospect créent une cible. */
export function createsTarget(relation: Relation): boolean {
  return relation === "client" || relation === "signal_prospect";
}

export type MentionLite = { relation: Relation; strength: "explicite" | "implicite"; verified: boolean };

/** Plafonds appliqués à toute évaluation, quelle que soit sa provenance. */
export function capEvaluation<T extends { evidence_status: EvidenceStatus; priority: Priority; confidence: number }>(
  r: T,
  mentions: MentionLite[],
  crmMatch: "exact" | "approx" | null,
): T & { capped: string[] } {
  const capped: string[] = [];
  const out = { ...r };
  const verified = mentions.filter((m) => m.verified);
  const verifiedExplicitClient = verified.some((m) => m.relation === "client" && m.strength === "explicite");
  if (verified.length === 0 && out.evidence_status !== "signal_faible") {
    out.evidence_status = "signal_faible";
    capped.push("Aucune preuve vérifiée : statut plafonné à « signal faible ».");
  }
  if (out.evidence_status === "client_confirme" && !verifiedExplicitClient) {
    out.evidence_status = "client_probable";
    capped.push("Pas de mention explicite et vérifiée de relation client : statut plafonné à « client probable ».");
  }
  if (out.priority === "haute" && (verified.length === 0 || out.evidence_status === "signal_faible")) {
    out.priority = "moyenne";
    capped.push("Priorité « haute » impossible sans preuve vérifiée : plafonnée à « moyenne ».");
  }
  let conf = Math.max(0, Math.min(100, Math.round(out.confidence)));
  if (verified.length === 0) conf = Math.min(conf, 40);
  if (crmMatch === "approx") {
    conf = Math.max(0, conf - 15);
    capped.push("Rapprochement CRM approximatif : confiance réduite.");
  }
  out.confidence = conf;
  return { ...out, capped };
}

export const EVIDENCE_LABEL: Record<EvidenceStatus, string> = {
  client_confirme: "Client confirmé",
  client_probable: "Client probable",
  signal_faible: "Signal faible",
};
export const PRIORITY_LABEL: Record<Priority, string> = { haute: "Haute", moyenne: "Moyenne", basse: "Basse" };
