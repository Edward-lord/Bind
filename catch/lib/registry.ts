// Registre national : API publique recherche-entreprises.api.gouv.fr (utilisable côté serveur ET navigateur).
// Elle limite le débit par IP et refuse souvent (429) les serveurs Vercel : 3 essais avec attente progressive,
// et l'autocomplétion interroge directement le registre depuis le navigateur.

export const REGISTRY_URL = "https://recherche-entreprises.api.gouv.fr/search";

export type Registry = {
  siren: string;
  name: string;
  siege: string | null;
  code_postal: string | null;
  ville: string | null;
  departement: string | null;
  lat: number | null;
  lon: number | null;
  naf: string | null;
  naf_label: string | null;
  effectif: string | null;
  categorie: string | null;
  etablissements: number | null;
  etablissements_ouverts: number | null;
  date_creation: string | null;
  actif: boolean;
  dirigeants: { nom: string; qualite: string | null }[];
};

const EFFECTIF: Record<string, string> = {
  "00": "0 salarié", "01": "1 à 2", "02": "3 à 5", "03": "6 à 9", "11": "10 à 19", "12": "20 à 49", "21": "50 à 99", "22": "100 à 199",
  "31": "200 à 249", "32": "250 à 499", "41": "500 à 999", "42": "1 000 à 1 999", "51": "2 000 à 4 999", "52": "5 000 à 9 999", "53": "10 000 et plus",
};

const NAF_SECTIONS: Record<string, string> = {
  A: "Agriculture", B: "Industries extractives", C: "Industrie manufacturière", D: "Énergie", E: "Eau, déchets", F: "Construction",
  G: "Commerce ; réparation d'automobiles et de motocycles", H: "Transports et entreposage", I: "Hébergement-restauration", J: "Information et communication",
  K: "Finance et assurance", L: "Immobilier", M: "Activités spécialisées, scientifiques et techniques", N: "Services administratifs et de soutien",
  O: "Administration publique", P: "Enseignement", Q: "Santé", R: "Arts et loisirs", S: "Autres services", T: "Ménages", U: "Extra-territorial",
};

/* eslint-disable @typescript-eslint/no-explicit-any */
export function mapRegistry(r: any): Registry {
  const s = r?.siege ?? {};
  const num = (v: unknown) => (v === null || v === undefined || v === "" || isNaN(Number(v)) ? null : Number(v));
  return {
    siren: String(r?.siren ?? ""),
    name: String(r?.nom_raison_sociale || r?.nom_complet || ""),
    siege: s.adresse ?? s.geo_adresse ?? null,
    code_postal: s.code_postal ?? null,
    ville: s.libelle_commune ?? null,
    departement: s.departement ?? null,
    lat: num(s.latitude),
    lon: num(s.longitude),
    naf: r?.activite_principale ?? null,
    naf_label: r?.section_activite_principale ? NAF_SECTIONS[r.section_activite_principale] ?? null : null,
    effectif: r?.tranche_effectif_salarie ? EFFECTIF[r.tranche_effectif_salarie] ?? r.tranche_effectif_salarie : null,
    categorie: r?.categorie_entreprise ?? null,
    etablissements: num(r?.nombre_etablissements),
    etablissements_ouverts: num(r?.nombre_etablissements_ouverts),
    date_creation: r?.date_creation ?? null,
    actif: (r?.etat_administratif ?? "A") === "A",
    dirigeants: (Array.isArray(r?.dirigeants) ? r.dirigeants : [])
      .map((d: any) => ({
        nom: d.type_dirigeant === "personne morale" ? String(d.denomination ?? "") : [d.prenoms, d.nom].filter(Boolean).join(" "),
        qualite: d.qualite ?? null,
      }))
      .filter((d: { nom: string }) => d.nom)
      .slice(0, 12),
  };
}
/* eslint-enable @typescript-eslint/no-explicit-any */

export class RegistryUnavailable extends Error {}

/** Recherche avec 3 essais et attente progressive (0,8 s, 1,6 s, 3,2 s) en cas de 429 / 5xx. */
export async function searchRegistry(q: string, perPage = 5, opts: { tries?: number; baseDelayMs?: number; fetchImpl?: typeof fetch } = {}): Promise<Registry[]> {
  return (await searchRegistryRaw(q, perPage, opts)).map((x) => x.reg);
}

/** Variante qui conserve la réponse brute (enregistrée côté serveur après revalidation par mapRegistry). */
export async function searchRegistryRaw(q: string, perPage = 5, opts: { tries?: number; baseDelayMs?: number; fetchImpl?: typeof fetch } = {}): Promise<{ raw: unknown; reg: Registry }[]> {
  const f = opts.fetchImpl ?? fetch;
  const tries = opts.tries ?? 3;
  const url = `${REGISTRY_URL}?q=${encodeURIComponent(q)}&per_page=${perPage}&page=1&etat_administratif=A`;
  let last = "";
  for (let i = 0; i < tries; i++) {
    try {
      const res = await f(url, { headers: { Accept: "application/json" }, signal: AbortSignal.timeout(8000) });
      if (res.ok) {
        const json = (await res.json()) as { results?: unknown[] };
        return (json.results ?? []).map((raw) => ({ raw, reg: mapRegistry(raw) }));
      }
      last = `HTTP ${res.status}`;
      if (res.status !== 429 && res.status < 500) break;
    } catch (e) {
      last = e instanceof Error ? e.message : String(e);
    }
    if (i < tries - 1) await new Promise((r) => setTimeout(r, (opts.baseDelayMs ?? 800) * 2 ** i));
  }
  throw new RegistryUnavailable(`Registre national indisponible (${last}). Réessayez dans quelques instants.`);
}
