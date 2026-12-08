// Décodage des entités HTML (sans dépendance serveur).
const ENTITIES: Record<string, string> = { amp: "&", lt: "<", gt: ">", quot: '"', apos: "'", nbsp: " ", eacute: "é", egrave: "è", ecirc: "ê", agrave: "à", acirc: "â", ccedil: "ç", ocirc: "ô", ucirc: "û", ugrave: "ù", icirc: "î", iuml: "ï", euml: "ë", rsquo: "’", lsquo: "‘", ldquo: "“", rdquo: "”", hellip: "…", ndash: "–", mdash: "—", laquo: "«", raquo: "»", Eacute: "É", oelig: "œ" };

export function decodeEntities(s: string): string {
  return s.replace(/&(#x?[0-9a-f]+|[a-z]+);/gi, (m, e: string) => {
    if (e[0] === "#") {
      const code = e[1].toLowerCase() === "x" ? parseInt(e.slice(2), 16) : parseInt(e.slice(1), 10);
      return isFinite(code) ? String.fromCodePoint(code) : m;
    }
    return ENTITIES[e] ?? ENTITIES[e.toLowerCase()] ?? m;
  });
}


/** Message d'erreur lisible en français : les erreurs réseau techniques (« fetch failed »…) sont remplacées. */
export function frError(e: unknown, fallback: string): string {
  const msg = e instanceof Error ? `${e.name} ${e.message}` : String(e ?? "");
  if (!msg.trim() || /fetch failed|ECONN|ENOTFOUND|EAI_AGAIN|ETIMEDOUT|socket|network|TypeError|AbortError|TimeoutError|certificate|TLS/i.test(msg)) return fallback;
  return e instanceof Error ? e.message : msg;
}
