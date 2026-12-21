// Vérification d'une citation (P3-2, règle fixe n° 5) : elle doit figurer MOT POUR MOT dans la page collectée.
// Tolérances : casse, accents, ponctuation et espaces (le texte d'une page HTML est mis en forme librement).
// Aucune tolérance sur les mots : pas d'ellipse, pas de mots omis, pas de reformulation.
import { normText, textNamesCompany } from "./normalize";
import { registrableDomain } from "./proof";

export const MIN_QUOTE_WORDS = 4;
export const MIN_QUOTE_CHARS = 20;
export const MAX_QUOTE_CHARS = 600;

export type CitationVerdict = {
  /** Citation retrouvée dans la page, mots contigus. */
  found: boolean;
  namesCompany: boolean;
  /** Le concurrent est nommé dans la citation, ou la page est sur le site du concurrent. */
  linksCompetitor: boolean;
  /** Vrai seulement si tout est réuni. C'est ce booléen qui alimente evidences.quote_verified. */
  verified: boolean;
  /** Motifs de refus, en français, pour l'écran de validation. */
  reasons: string[];
};

const ELLIPSIS = /(\.{2,}|…|\[\s*\.{2,}\s*\]|\[\s*…\s*\])/;

export type Subject = { name: string; aliases?: string[] };
export type CompetitorSubject = Subject & { website?: string | null };

function names(text: string, s: Subject): boolean {
  return [s.name, ...(s.aliases ?? [])].some((n) => n.trim().length >= 2 && textNamesCompany(text, n));
}

export function verifyCitation(input: {
  pageText: string;
  pageUrl: string;
  quote: string;
  company: Subject;
  competitor: CompetitorSubject;
}): CitationVerdict {
  const { pageText, pageUrl, quote, company, competitor } = input;
  const reasons: string[] = [];
  const q = quote.trim();
  const words = normText(q).split(" ").filter(Boolean);

  let found = false;
  if (!q) reasons.push("Citation vide.");
  else if (q.length > MAX_QUOTE_CHARS) reasons.push(`Citation trop longue (plus de ${MAX_QUOTE_CHARS} caractères) : citez le passage utile.`);
  else if (ELLIPSIS.test(q)) reasons.push("La citation contient une ellipse : elle assemble des morceaux qui ne se suivent pas dans la page.");
  else if (q.length < MIN_QUOTE_CHARS || words.length < MIN_QUOTE_WORDS) reasons.push("Citation trop courte pour prouver quoi que ce soit.");
  else {
    found = ` ${normText(pageText)} `.includes(` ${words.join(" ")} `);
    if (!found) reasons.push("La citation n'est pas retrouvée mot pour mot dans la page.");
  }

  const namesCompany = names(q, company);
  if (found && !namesCompany) reasons.push(`La citation ne nomme pas l'entreprise « ${company.name} ».`);

  const domain = competitor.website ? registrableDomain(competitor.website) : null;
  const onCompetitorSite = !!domain && registrableDomain(pageUrl) === domain;
  const linksCompetitor = names(q, competitor) || onCompetitorSite;
  if (found && namesCompany && !linksCompetitor) {
    reasons.push(`Ni la citation ni le site de la page ne rattachent l'entreprise à « ${competitor.name} ».`);
  }

  const verified = found && namesCompany && linksCompetitor;
  return { found, namesCompany, linksCompetitor, verified, reasons: verified ? [] : reasons };
}
