// Liste d'exclusion : personnes ayant refusé la prospection. Elles sont retirées des listes, de la fiche et des exports.
import { normText } from "./normalize";

export type Suppression = { email: string; full_name: string | null; company_name: string | null };
export type PersonRef = { email?: string | null; fullName?: string | null; companyName?: string | null };

/** Vrai si l'e-mail figure sur la liste, ou si le nom complet ET l'entreprise correspondent à une ligne qui les indique. */
export function isSuppressed(p: PersonRef, list: Suppression[]): boolean {
  const mail = (p.email ?? "").trim().toLowerCase();
  const name = normText(p.fullName);
  const company = normText(p.companyName);
  for (const s of list) {
    if (mail && s.email.trim().toLowerCase() === mail) return true;
    if (name && s.full_name && normText(s.full_name) === name) {
      // Sans entreprise sur la ligne, le nom seul suffit (choix prudent : on exclut plutôt que de prospecter à tort).
      if (!s.company_name || (company && normText(s.company_name) === company)) return true;
    }
  }
  return false;
}
