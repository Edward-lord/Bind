// Réseaux sociaux : aucune extraction (règle fixe du dépôt). Un seul endroit définit la liste, utilisé par le
// récupérateur (lib/fetcher.ts), les concurrents et les documents ; la base ajoute une seconde barrière (documents_no_linkedin).
export const BLOCKED_HOSTS = /(^|\.)(linkedin\.com|instagram\.com|facebook\.com|fb\.com|licdn\.com)$/i;

export function isBlockedHost(host: string): boolean {
  return BLOCKED_HOSTS.test(host.replace(/^\[|\]$/g, "").toLowerCase());
}

/** Vrai si l'URL (avec ou sans schéma) pointe vers un réseau social interdit. Une URL illisible est refusée par prudence. */
export function isBlockedUrl(raw: string): boolean {
  try {
    return isBlockedHost(new URL(/^[a-z][a-z0-9+.-]*:\/\//i.test(raw) ? raw : `https://${raw}`).hostname);
  } catch {
    return true;
  }
}
