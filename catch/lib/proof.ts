// Statut de preuve d'un lien client ↔ concurrent (P3-1). Calculé par le serveur, jamais choisi par le modèle d'IA.
// Règles du Backend Schema et du PRD :
//   confirmed : source explicite de moins de 24 mois, ou note interne vérifiée ;
//   probable  : au moins deux indices indépendants et concordants ;
//   weak      : un seul indice indirect.
// Choix d'application (à confirmer) : seuls les indices dont la citation est vérifiée mot pour mot comptent ;
// un indice contradictoire vérifié plafonne le lien à « weak » ; sans indice vérifié, aucun lien n'existe.

export type ProofStatus = "confirmed" | "probable" | "weak";

export type Clue = {
  /** Origine : page web collectée ou note interne. */
  source: { type: "document"; url: string; publishedAt: Date | string | null } | { type: "internal_note"; id: string; verified: boolean };
  /** « explicit » : la source dit en toutes lettres que l'entreprise est cliente. « indirect » : elle le suggère. */
  strength: "explicit" | "indirect";
  /** Citation retrouvée mot pour mot dans la source, par le serveur. */
  quoteVerified: boolean;
  /** « contradicts » : la source indique que la relation a pris fin ou n'existe pas. */
  polarity?: "supports" | "contradicts";
};

export type ProofResult = { status: ProofStatus; reasons: string[]; counted: number };

const MULTI_SUFFIX = new Set(["co.uk", "org.uk", "com.au", "gouv.fr", "asso.fr", "com.fr", "co.jp", "com.br"]);

/** Domaine « enregistrable » (exemple.fr pour www.blog.exemple.fr) : deux pages du même domaine ne sont pas indépendantes. */
export function registrableDomain(url: string): string | null {
  let host: string;
  try { host = new URL(/^https?:\/\//i.test(url) ? url : `https://${url}`).hostname.toLowerCase(); } catch { return null; }
  const parts = host.split(".").filter(Boolean);
  if (parts.length < 2) return null;
  const last2 = parts.slice(-2).join(".");
  return MULTI_SUFFIX.has(last2) && parts.length >= 3 ? parts.slice(-3).join(".") : last2;
}

function toDate(d: Date | string | null | undefined): Date | null {
  if (!d) return null;
  const x = d instanceof Date ? d : new Date(d);
  return Number.isNaN(x.getTime()) ? null : x;
}

/** Vrai si `published` a moins de 24 mois à la date `now` (24 mois pile = trop ancien). Date future ou absente : faux. */
export function isFresh(published: Date | string | null | undefined, now: Date, months = 24): boolean {
  const p = toDate(published);
  if (!p) return false;
  if (p.getTime() > now.getTime() + 24 * 3600 * 1000) return false; // date future : donnée suspecte
  const limit = new Date(now);
  limit.setUTCMonth(limit.getUTCMonth() - months);
  return p.getTime() > limit.getTime();
}

function sourceKey(c: Clue): string | null {
  return c.source.type === "internal_note" ? `note:${c.source.id}` : registrableDomain(c.source.url);
}

/** Calcule le statut ; renvoie null s'il n'y a aucun indice vérifié (aucun lien ne doit alors être créé). */
export function computeProof(clues: Clue[], now: Date = new Date()): ProofResult | null {
  const verified = clues.filter((c) => c.quoteVerified);
  if (verified.length === 0) return null;

  const supports = verified.filter((c) => c.polarity !== "contradicts");
  const contradicts = verified.length - supports.length;
  if (supports.length === 0) return null; // seulement des indices contraires : pas de lien

  // Un même domaine ne compte qu'une fois (indépendance des sources).
  const bySource = new Map<string, Clue[]>();
  for (const c of supports) {
    const k = sourceKey(c);
    if (!k) continue;
    bySource.set(k, [...(bySource.get(k) ?? []), c]);
  }
  const independent = bySource.size;
  if (independent === 0) return null;

  const reasons: string[] = [];
  const noteOk = supports.find((c) => c.source.type === "internal_note" && c.source.verified);
  const freshExplicit = supports.find((c) => c.strength === "explicit" && c.source.type === "document" && isFresh(c.source.publishedAt, now));

  if (contradicts > 0) {
    reasons.push(`${contradicts} indice${contradicts > 1 ? "s" : ""} vérifié${contradicts > 1 ? "s" : ""} contredi${contradicts > 1 ? "sent" : "t"} le lien : statut plafonné à « signal faible » jusqu'à relecture.`);
    return { status: "weak", reasons, counted: independent };
  }
  if (noteOk) {
    reasons.push("Note interne vérifiée.");
    return { status: "confirmed", reasons, counted: independent };
  }
  if (freshExplicit) {
    reasons.push("Source explicite de moins de 24 mois.");
    return { status: "confirmed", reasons, counted: independent };
  }
  if (independent >= 2) {
    reasons.push(`${independent} indices indépendants et concordants.`);
    if (supports.some((c) => c.strength === "explicit")) reasons.push("Aucune source explicite récente : la mention explicite est datée de plus de 24 mois ou sans date.");
    return { status: "probable", reasons, counted: independent };
  }
  reasons.push("Un seul indice");
  const only = supports[0];
  if (only.strength === "explicit") reasons[0] += " explicite, mais de plus de 24 mois ou sans date.";
  else reasons[0] += " indirect.";
  return { status: "weak", reasons, counted: independent };
}

export const PROOF_LABEL: Record<ProofStatus, string> = { confirmed: "Confirmé", probable: "Probable", weak: "Signal faible" };
