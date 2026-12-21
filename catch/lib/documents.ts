// Documents collectés (P3-2, F3) : chaque document garde son lien, son type, sa date et une empreinte du contenu.
// Une page inchangée (même URL, même empreinte) n'est pas réanalysée.
import { sha256Hex } from "./crypto";
import { isBlockedUrl } from "./blocked-hosts";

export const DOC_TYPES = ["site_officiel", "presse", "appel_offres", "registre", "rapport", "autre"] as const;
export type DocType = (typeof DOC_TYPES)[number];

export const MAX_CONTENT_CHARS = 200_000;

export class DocumentRejected extends Error {}

export type PreparedDocument = {
  url: string;
  doc_type: DocType;
  published_at: string | null; // AAAA-MM-JJ
  content: string;
  content_hash: string;
  truncated: boolean;
};

/** Texte sans mise en forme : deux versions qui ne diffèrent que par les espaces ont la même empreinte. */
export function canonicalText(text: string): string {
  return text.normalize("NFC").replace(/\s+/g, " ").trim();
}

export async function contentHash(text: string): Promise<string> {
  return sha256Hex(canonicalText(text));
}

/** URL sans fragment ni paramètres de suivi, pour ne pas stocker deux fois la même page. */
export function canonicalUrl(raw: string): string {
  const u = new URL(raw);
  if (!/^https?:$/.test(u.protocol)) throw new DocumentRejected("Seules les adresses http et https sont acceptées.");
  u.hash = "";
  u.hostname = u.hostname.toLowerCase();
  for (const k of [...u.searchParams.keys()]) if (/^(utm_|fbclid$|gclid$|mc_)/i.test(k)) u.searchParams.delete(k);
  return u.toString();
}

function isoDate(d: Date | string | null | undefined, now: Date): string | null {
  if (!d) return null;
  const x = d instanceof Date ? d : new Date(d);
  if (Number.isNaN(x.getTime()) || x.getTime() > now.getTime() + 24 * 3600 * 1000 || x.getUTCFullYear() < 1990) return null; // date future ou absurde : ignorée
  return x.toISOString().slice(0, 10);
}

export async function prepareDocument(
  input: { url: string; text: string; type: string; publishedAt?: Date | string | null },
  now: Date = new Date(),
): Promise<PreparedDocument> {
  if (isBlockedUrl(input.url)) throw new DocumentRejected("Source non collectée : LinkedIn, Instagram et Facebook ne sont jamais extraits (liens de recherche manuels uniquement).");
  let url: string;
  try { url = canonicalUrl(input.url); } catch (e) { throw e instanceof DocumentRejected ? e : new DocumentRejected("Adresse invalide."); }
  if (isBlockedUrl(url)) throw new DocumentRejected("Source non collectée : LinkedIn, Instagram et Facebook ne sont jamais extraits.");
  const text = canonicalText(input.text);
  if (text.length < 40) throw new DocumentRejected("Page vide ou presque : rien à analyser.");
  const content = text.slice(0, MAX_CONTENT_CHARS);
  const type: DocType = (DOC_TYPES as readonly string[]).includes(input.type) ? (input.type as DocType) : "autre";
  return {
    url,
    doc_type: type,
    published_at: isoDate(input.publishedAt, now),
    content,
    content_hash: await sha256Hex(content),
    truncated: text.length > MAX_CONTENT_CHARS,
  };
}

/** Vrai si la page est nouvelle ou modifiée depuis la dernière collecte : seulement alors elle est (ré)analysée. */
export function needsAnalysis(doc: Pick<PreparedDocument, "url" | "content_hash">, known: { url: string; content_hash: string }[]): boolean {
  return !known.some((k) => k.url === doc.url && k.content_hash === doc.content_hash);
}
