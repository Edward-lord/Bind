// Normalisation de textes et de noms d'entreprises (accents, casse, ponctuation, formes juridiques).

/** Supprime accents, casse et ponctuation ; espaces simples. */
export function normText(s: string | null | undefined): string {
  return (s ?? "")
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .replace(/ß/g, "ss")
    .replace(/[æ]/gi, "ae")
    .replace(/[œ]/gi, "oe")
    .toLowerCase()
    .replace(/[’'`´]/g, " ")
    .replace(/&/g, " et ")
    .replace(/[^a-z0-9]+/g, " ")
    .trim()
    .replace(/\s+/g, " ");
}

const LEGAL_FORMS = new Set([
  "sa", "sas", "sasu", "sarl", "eurl", "sci", "snc", "sca", "scs", "scop", "selarl", "ei", "eirl", "gie", "se",
  "gmbh", "ag", "kg", "ltd", "limited", "plc", "inc", "llc", "corp", "corporation", "co", "bv", "nv", "spa", "srl",
  "sl", "ab", "as", "oy", "kk", "cie", "compagnie", "societe", "ste", "et",
]);

/** Nom normalisé pour le rapprochement exact : sans formes juridiques ni ponctuation. */
export function normName(s: string | null | undefined): string {
  // « S.A.S. », « S.A. » → « SAS », « SA » avant normalisation, pour reconnaître la forme juridique.
  const compact = (s ?? "").replace(/(?:^|(?<=[\s,(]))((?:[A-Za-z]\.){2,}[A-Za-z]?\.?)(?=$|[\s,)])/g, (m) => m.replace(/\./g, ""));
  const tokens = normText(compact).split(" ").filter(Boolean);
  const kept = tokens.filter((t, i) => !(LEGAL_FORMS.has(t) && (i > 0 || tokens.length > 1)));
  return (kept.length ? kept : tokens).join(" ");
}

const WEAK_WORDS = new Set(["groupe", "group", "france", "fr", "holding", "international", "europe", "the", "de", "du", "des", "la", "le", "les"]);

/** Forme « cœur » d'un nom (sans mots génériques), utilisée pour le rapprochement approximatif. */
export function coreName(s: string | null | undefined): string {
  const tokens = normName(s).split(" ").filter(Boolean);
  const kept = tokens.filter((t) => !WEAK_WORDS.has(t));
  return (kept.length ? kept : tokens).join(" ");
}

export type MatchKind = "exact" | "approx";

/**
 * Compare deux noms d'entreprise.
 * - exact : noms normalisés identiques (ou cœurs identiques : « Groupe Renault » = « Renault »)
 * - approx : l'un est un préfixe en mots entiers de l'autre (« Renault Trucks » ≈ « Renault »)
 */
export function matchNames(a: string, b: string): MatchKind | null {
  const na = normName(a), nb = normName(b);
  if (!na || !nb) return null;
  if (na === nb) return "exact";
  const ca = coreName(a), cb = coreName(b);
  if (ca && ca === cb) return "exact";
  const [short, long] = ca.length <= cb.length ? [ca, cb] : [cb, ca];
  if (short.length < 3) return null;
  if (long.startsWith(short + " ")) return "approx";
  const sw = short.split(" "), lw = long.split(" ");
  if (sw.length >= 2 && sw.every((w) => lw.includes(w))) return "approx";
  return null;
}

/** Cherche le meilleur rapprochement d'un nom dans une liste ; l'exact est toujours préféré. */
export function bestMatch<T>(name: string, items: T[], getName: (t: T) => string): { item: T; kind: MatchKind } | null {
  let approx: { item: T; kind: MatchKind } | null = null;
  const n = normName(name);
  for (const it of items) {
    const k = matchNames(name, getName(it));
    if (k === "exact") return { item: it, kind: "exact" };
    if (k === "approx" && !approx) approx = { item: it, kind: "approx" };
  }
  void n;
  return approx;
}

/** Vrai si le texte (normalisé) contient le nom en mots entiers. */
export function textNamesCompany(text: string, company: string): boolean {
  const t = ` ${normText(text)} `;
  const variants = new Set([normName(company), coreName(company), normText(company)].filter((v) => v.length >= 2));
  for (const v of variants) if (t.includes(` ${v} `)) return true;
  return false;
}

export function isUnidentified(name: string | null | undefined): boolean {
  const n = normText(name);
  return !n || ["non identifie", "non identifiee", "inconnu", "inconnue", "n a", "na", "aucun", "unknown", "client non identifie", "non communique", "confidentiel"].includes(n);
}

export function slug(s: string): string {
  return normText(s).replace(/\s+/g, "-").slice(0, 60);
}
