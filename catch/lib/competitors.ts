// Concurrents par division et secteur (P2-5, F2) : validation, règles de doublon et de suppression.
// Les écritures passent par CompetitorStore (clé de service côté serveur) ; la matrice des droits est vérifiée par la route.
import { z } from "zod";
import { normName } from "./normalize";
import { isValidSiren } from "./crm-accounts";

export const SOCIAL_HOSTS = /(^|\.)(linkedin\.com|instagram\.com|facebook\.com|fb\.com|licdn\.com)$/i;

export class CompetitorError extends Error {
  constructor(public status: 400 | 404 | 409, message: string) { super(message); }
}

/** Site web : schéma https par défaut, hôte seul conservé (pas de chemin ni de paramètres), réseaux sociaux refusés. */
export function normalizeWebsite(raw: string): string {
  const v = raw.trim();
  if (!v) throw new CompetitorError(400, "Site web vide.");
  let u: URL;
  try { u = new URL(/^https?:\/\//i.test(v) ? v : `https://${v}`); } catch { throw new CompetitorError(400, "Site web invalide : saisissez par exemple « exemple.fr »."); }
  if (!/^https?:$/.test(u.protocol)) throw new CompetitorError(400, "Site web invalide : http ou https uniquement.");
  const host = u.hostname.toLowerCase().replace(/^www\./, "");
  if (!host.includes(".") || /\s/.test(host)) throw new CompetitorError(400, "Site web invalide : saisissez par exemple « exemple.fr ».");
  if (SOCIAL_HOSTS.test(host)) throw new CompetitorError(400, "Les réseaux sociaux (LinkedIn, Instagram, Facebook) ne sont pas collectés : indiquez le site officiel de l'entreprise.");
  if (/^(localhost|.*\.local|.*\.internal)$/i.test(host) || /^\d+\.\d+\.\d+\.\d+$/.test(host)) throw new CompetitorError(400, "Site web invalide : adresse interne refusée.");
  return `https://${host}`;
}

const tags = (max: number) =>
  z.array(z.string().trim().min(1).max(60)).max(max).default([]).transform((a) => {
    const seen = new Set<string>();
    return a.filter((x) => { const k = x.toLowerCase(); if (seen.has(k)) return false; seen.add(k); return true; });
  });

export const CompetitorInput = z.object({
  name: z.string().trim().min(2, "Nom trop court.").max(120),
  website: z.string().trim().max(300).nullish(),
  siren: z.string().trim().nullish(),
  divisions: tags(10),
  sectors: tags(20),
});
export type CompetitorInputT = z.infer<typeof CompetitorInput>;

export type Competitor = { id: string; name: string; website: string | null; siren: string | null; divisions: string[]; sectors: string[] };
export type CompetitorFields = Omit<Competitor, "id">;

export interface CompetitorStore {
  list(): Promise<Competitor[]>;
  get(id: string): Promise<Competitor | null>;
  insert(f: CompetitorFields): Promise<Competitor>;
  update(id: string, f: CompetitorFields): Promise<Competitor>;
  remove(id: string): Promise<void>;
  /** Nombre de liens (relationships) qui s'appuient sur ce concurrent. */
  countLinks(id: string): Promise<number>;
}

export function toFields(input: CompetitorInputT): CompetitorFields {
  const siren = input.siren ? input.siren.replace(/[\s.]/g, "") : null;
  if (siren && !isValidSiren(siren)) throw new CompetitorError(400, "SIREN invalide : 9 chiffres valides, ou laissez le champ vide.");
  return {
    name: input.name.replace(/\s+/g, " "),
    website: input.website && input.website.trim() ? normalizeWebsite(input.website) : null,
    siren,
    divisions: input.divisions,
    sectors: input.sectors,
  };
}

function assertNoDuplicate(all: Competitor[], f: CompetitorFields, selfId?: string) {
  const key = normName(f.name);
  const clash = all.find((c) => c.id !== selfId && (normName(c.name) === key || (f.siren && c.siren === f.siren)));
  if (clash) throw new CompetitorError(409, `« ${clash.name} » existe déjà : modifiez-le plutôt que d'en créer un second.`);
}

export async function createCompetitor(store: CompetitorStore, input: CompetitorInputT) {
  const f = toFields(input);
  assertNoDuplicate(await store.list(), f);
  return store.insert(f);
}

export async function updateCompetitor(store: CompetitorStore, id: string, input: CompetitorInputT) {
  if (!(await store.get(id))) throw new CompetitorError(404, "Concurrent introuvable : il a peut-être été supprimé.");
  const f = toFields(input);
  assertNoDuplicate(await store.list(), f, id);
  return store.update(id, f);
}

/** Supprime seulement un concurrent sans lien : supprimer un concurrent détruirait les preuves déjà validées. */
export async function deleteCompetitor(store: CompetitorStore, id: string) {
  const c = await store.get(id);
  if (!c) throw new CompetitorError(404, "Concurrent introuvable : il a peut-être été supprimé.");
  const n = await store.countLinks(id);
  if (n > 0) {
    throw new CompetitorError(409, `Suppression impossible : ${n} lien${n > 1 ? "s" : ""} (clients détectés) s'appuie${n > 1 ? "nt" : ""} sur « ${c.name} ». Retirez d'abord ces liens ou conservez le concurrent.`);
  }
  await store.remove(id);
  return c;
}
