// Classement des signaux concurrents par expressions régulières tolérantes aux accents.
import { textNamesCompany } from "./normalize";

export const SIGNAL_KINDS = ["acquisition", "nomination", "recrutement", "site", "contrat", "salon", "reglementation", "actualite"] as const;
export type SignalKind = (typeof SIGNAL_KINDS)[number];

export const SIGNAL_LABEL: Record<SignalKind, string> = {
  acquisition: "Acquisition / fusion",
  nomination: "Nomination",
  recrutement: "Recrutement",
  site: "Nouveau site / investissement",
  contrat: "Client / contrat",
  salon: "Salon",
  reglementation: "Réglementation",
  actualite: "Actualité",
};

// (?<![\p{L}]) : début de mot Unicode (accents compris) ; drapeau u + i.
const W = "(?<![\\p{L}])";
const RX: [SignalKind, RegExp][] = [
  ["acquisition", new RegExp(`${W}(rach[eè]te|rachat|acqui[eè]r|acquisition|fusion|fusionne|reprise|reprend|prise de participation|cession|c[eè]de|absorb|merger|acquires?)`, "iu")],
  ["nomination", new RegExp(`${W}(nomm[ée]e?|nomination|prend la (t[eê]te|direction)|nouveau (directeur|pr[ée]sident|dg)|nouvelle (directrice|pr[ée]sidente)|rejoint .{0,30}(comme|en tant que)|appointed|names? new)`, "iu")],
  ["recrutement", new RegExp(`${W}(recrut|embauch|offres? d.emploi|postes? [àa] pourvoir|cdi|alternan|job dating|hiring)`, "iu")],
  ["site", new RegExp(`${W}(nouve(au|lle) (site|entrep[oô]t|plateforme|agence|hub|centre)|inaugur|ouvr(e|ira|ent)|ouverture|implant|investi(t|ssement)|extension|agrandi|construction d.un|entrep[oô]t de|m[²2]\\b|surface de)`, "iu")],
  ["contrat", new RegExp(`${W}(contrat|remporte|d[ée]croche|choisi par|retenu par|s[ée]lectionn[ée] par|confie|partenariat|accord|signe|sign[ée]|client|appel d.offres|attribu)`, "iu")],
  ["salon", new RegExp(`${W}(salon|sitl|solutrans|equip auto|bol d.or|salon de la moto|exposant|stand|coupe igol|salon international)`, "iu")],
  ["reglementation", new RegExp(`${W}(r[ée]glement|d[ée]cret|loi |directive|zfe|euro ?7|gsr ?2|droit [àa] la r[ée]paration|contr[oô]le technique|norme|taxe|[ée]cotaxe|mobilit[ée]s?)`, "iu")],
];

export function classifySignal(text: string): SignalKind {
  for (const [kind, rx] of RX) if (rx.test(text)) return kind;
  return "actualite";
}

/** Écarte les résultats dont le titre ou le résumé ne cite pas le concurrent. */
export function titleCitesCompetitor(title: string, summary: string, competitor: string): boolean {
  return textNamesCompany(`${title} ${summary}`, competitor);
}

export const SIGNAL_QUERIES: { kind: SignalKind; q: string }[] = [
  { kind: "acquisition", q: "(rachat OR acquisition OR fusion OR rachète)" },
  { kind: "nomination", q: "(nomination OR nommé OR nommée OR directeur)" },
  { kind: "recrutement", q: "(recrutement OR recrute OR embauche)" },
  { kind: "site", q: "(entrepôt OR plateforme OR ouverture OR investissement OR site)" },
  { kind: "contrat", q: "(contrat OR remporte OR client OR partenariat)" },
];

export function signalQuery(competitor: string, q: string): string {
  return `"${competitor}" ${q} when:90d`;
}
