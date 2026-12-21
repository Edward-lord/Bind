// Lecteur des exports CSV SugarCRM (Accounts, Contacts) — P2-1.
// Garanties : en-têtes conservés dans l'ordre (y compris les doublons, ex. « Department » deux fois),
// valeurs d'origine en TABLEAU, mots de passe / dates de naissance / accès portail écartés AVANT toute écriture.
import { normText } from "./normalize";

export type SugarTable = {
  /** En-têtes conservés, dans l'ordre d'origine (doublons compris). */
  headers: string[];
  /** Lignes de données conservées, alignées sur `headers`. */
  rows: string[][];
  /** Intitulés des colonnes écartées (jamais stockées). */
  dropped: string[];
  /** Lignes d'aide / vides en fin de fichier, ignorées. */
  ignoredTrailing: number;
  /** Séparateur détecté. */
  separator: ";" | "," | "\t";
};

export class SugarCsvError extends Error {}

/** Colonnes qui ne sont jamais importées (PRD « Format des fichiers CRM »). */
const FORBIDDEN = [/password|passwd|mot de passe|\bmdp\b|\bhash\b/, /birth|naissance|\bdob\b/, /portal|portail/];

export function isForbiddenHeader(header: string): boolean {
  const h = normText(header);
  return FORBIDDEN.some((re) => re.test(h));
}

function detectSeparator(firstLine: string): ";" | "," | "\t" {
  // Hors guillemets : on compte chaque séparateur candidat. Le PRD annonce « ; » ; on le préfère à égalité.
  const counts = { ";": 0, ",": 0, "\t": 0 };
  let q = false;
  for (const c of firstLine) {
    if (c === '"') q = !q;
    else if (!q && c in counts) counts[c as keyof typeof counts]++;
  }
  return counts[";"] >= counts[","] && counts[";"] >= counts["\t"] ? ";" : counts[","] >= counts["\t"] ? "," : "\t";
}

function splitRecords(text: string, sep: string): string[][] {
  const out: string[][] = [];
  let cur: string[] = [], field = "", inQ = false, touched = false;
  const endRecord = () => {
    cur.push(field);
    field = "";
    if (touched || cur.some((x) => x !== "")) out.push(cur);
    cur = [];
    touched = false;
  };
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (inQ) {
      if (c === '"' && text[i + 1] === '"') { field += '"'; i++; }
      else if (c === '"') inQ = false;
      else field += c; // les retours à la ligne entre guillemets restent dans la valeur
    } else if (c === '"') { inQ = true; touched = true; }
    else if (c === sep) { cur.push(field); field = ""; touched = true; }
    else if (c === "\n" || c === "\r") {
      if (c === "\r" && text[i + 1] === "\n") i++;
      endRecord();
    } else { field += c; touched = true; }
  }
  if (inQ) throw new SugarCsvError("Fichier mal formé : un guillemet n'est pas refermé.");
  if (touched || field !== "") endRecord();
  return out;
}

/** Lit le CSV, écarte les colonnes interdites et les lignes d'aide de fin. `idHeader` = en-tête de l'identifiant CRM. */
export function readSugarCsv(text: string, idHeader = "id"): SugarTable {
  const clean = text.replace(/^\uFEFF/, "");
  if (!clean.trim()) throw new SugarCsvError("Fichier vide.");
  const separator = detectSeparator(clean.split(/\r?\n/)[0] ?? "");
  const records = splitRecords(clean, separator);
  const [head, ...body] = records;
  if (!head || head.length < 2) throw new SugarCsvError("En-têtes introuvables : le fichier n'est pas un export CRM en CSV.");
  const headers = head.map((h) => h.trim());

  const keep: number[] = [];
  const dropped: string[] = [];
  headers.forEach((h, i) => (isForbiddenHeader(h) ? dropped.push(h) : keep.push(i)));

  const idIdx = headers.findIndex((h) => normText(h) === normText(idHeader));
  // Lignes d'aide : tout ce qui suit la dernière ligne dotée d'un identifiant, sans identifiant elle-même.
  let last = body.length - 1;
  if (idIdx >= 0) while (last >= 0 && !(body[last][idIdx] ?? "").trim()) last--;
  const data = idIdx >= 0 ? body.slice(0, last + 1) : body;

  return {
    headers: keep.map((i) => headers[i]),
    rows: data.map((r) => keep.map((i) => (r[i] ?? "").trim())),
    dropped,
    ignoredTrailing: body.length - data.length,
    separator,
  };
}

/** Index de la première colonne dont l'en-tête (normalisé) figure dans `aliases`. -1 si absente. */
export function findColumn(headers: string[], aliases: string[]): number {
  const want = aliases.map(normText);
  return headers.findIndex((h) => want.includes(normText(h)));
}
