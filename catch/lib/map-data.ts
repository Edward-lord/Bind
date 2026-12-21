// Carte et tableau de bord (P4-6, F9) : classement des entreprises, points, filtres et synthèse. Fonctions pures.
// Couleurs du PRD : vert = client CAT sans concurrent identifié ; orange = client commun ; bleu = cible pas encore chez nous ;
// rouge = client d'un concurrent hors cibles. Chaque couleur est doublée d'une forme (jamais la couleur seule).

export type MapClass = "client_cat" | "client_commun" | "cible" | "hors_cible";
export type Shape = "circle" | "square" | "triangle" | "cross";

export const CLASS_STYLE: Record<MapClass, { label: string; /** Variable CSS de la charte (jamais de valeur en dur). */ cssVar: string; colorName: string; shape: Shape; shapeName: string }> = {
  client_cat: { label: "Client CAT, sans concurrent identifié", cssVar: "--color-cat-forest", colorName: "Vert", shape: "circle", shapeName: "rond" },
  client_commun: { label: "Client commun (CAT et un concurrent)", cssVar: "--color-cat-orange", colorName: "Orange", shape: "square", shapeName: "carré" },
  cible: { label: "Cible pas encore chez nous", cssVar: "--color-cat-blue", colorName: "Bleu", shape: "triangle", shapeName: "triangle" },
  hors_cible: { label: "Client d'un concurrent, hors cibles", cssVar: "--color-cat-ochre", colorName: "Rouge", shape: "cross", shapeName: "croix" },
};
export const MAP_CLASSES = Object.keys(CLASS_STYLE) as MapClass[];

/** Classement de la vue `company_status` vers les quatre couleurs de la carte ; null = non affiché (aucune couleur définie au PRD). */
export function displayClass(classification: string): MapClass | null {
  switch (classification) {
    case "client_cat": return "client_cat";
    case "client_commun": return "client_commun";
    case "pas_encore_chez_nous":
    case "cible": return "cible";
    case "client_concurrent_hors_cible": return "hors_cible";
    default: return null;
  }
}

export const SITE_LABEL: Record<string, string> = { siege: "Siège", entrepot: "Entrepôt", logistique: "Site logistique" };

export type MapPoint = {
  id: string; companyId: string; name: string; lat: number; lon: number; siteType: string; city: string | null;
  sector: string | null; cls: MapClass; competitors: { id: string; name: string }[]; divisions: string[];
};
export type MapFilters = { division?: string; sector?: string; competitorId?: string; cls?: MapClass };

export type MapRaw = {
  statuses: { company_id: string; name: string; classification: string }[];
  companies: { id: string; sector: string | null }[];
  sites: { id: string; company_id: string; site_type: string; city: string | null; latitude: number | null; longitude: number | null }[];
  /** Liens non écartés. */
  links: { company_id: string; competitor: { id: string; name: string; divisions: string[] } }[];
};

const inFrance = (lat: number, lon: number) => lat >= -22 && lat <= 52 && lon >= -64 && lon <= 56; // métropole et outre-mer, garde-fou contre des coordonnées inversées

export function buildMap(raw: MapRaw): { points: MapPoint[]; companies: { id: string; name: string; sector: string | null; cls: MapClass; competitors: { id: string; name: string }[]; divisions: string[]; located: boolean }[] } {
  const sector = new Map(raw.companies.map((c) => [c.id, c.sector]));
  const rivals = new Map<string, Map<string, { id: string; name: string; divisions: string[] }>>();
  for (const l of raw.links) {
    const m = rivals.get(l.company_id) ?? new Map();
    m.set(l.competitor.id, l.competitor);
    rivals.set(l.company_id, m);
  }
  const sitesOf = new Map<string, MapRaw["sites"]>();
  for (const s of raw.sites) sitesOf.set(s.company_id, [...(sitesOf.get(s.company_id) ?? []), s]);

  const points: MapPoint[] = [];
  const companies: ReturnType<typeof buildMap>["companies"] = [];
  for (const st of raw.statuses) {
    const cls = displayClass(st.classification);
    if (!cls) continue;
    const r = [...(rivals.get(st.company_id)?.values() ?? [])];
    const competitors = r.map((c) => ({ id: c.id, name: c.name })).sort((a, b) => a.name.localeCompare(b.name, "fr"));
    const divisions = [...new Set(r.flatMap((c) => c.divisions))].sort();
    let located = false;
    for (const s of sitesOf.get(st.company_id) ?? []) {
      if (s.latitude === null || s.longitude === null || !inFrance(s.latitude, s.longitude)) continue;
      located = true;
      points.push({ id: s.id, companyId: st.company_id, name: st.name, lat: s.latitude, lon: s.longitude, siteType: s.site_type, city: s.city, sector: sector.get(st.company_id) ?? null, cls, competitors, divisions });
    }
    companies.push({ id: st.company_id, name: st.name, sector: sector.get(st.company_id) ?? null, cls, competitors, divisions, located });
  }
  return { points, companies };
}

type Filterable = { sector: string | null; cls: MapClass; competitors: { id: string }[]; divisions: string[] };
export function matches(x: Filterable, f: MapFilters): boolean {
  if (f.cls && x.cls !== f.cls) return false;
  if (f.sector && x.sector !== f.sector) return false;
  if (f.competitorId && !x.competitors.some((c) => c.id === f.competitorId)) return false;
  if (f.division && !x.divisions.includes(f.division)) return false;
  return true;
}

export type Summary = { total: number; byClass: Record<MapClass, number>; withoutLocation: number };
/** Synthèse par entreprise (une entreprise à plusieurs sites compte une fois). */
export function summarize(companies: (Filterable & { located: boolean })[], f: MapFilters = {}): Summary {
  const byClass = Object.fromEntries(MAP_CLASSES.map((c) => [c, 0])) as Record<MapClass, number>;
  let total = 0, withoutLocation = 0;
  for (const c of companies) {
    if (!matches(c, f)) continue;
    total++; byClass[c.cls]++;
    if (!c.located) withoutLocation++;
  }
  return { total, byClass, withoutLocation };
}

export function filterOptions(companies: Filterable[]): { divisions: string[]; sectors: string[]; competitors: { id: string; name: string }[] } {
  const comp = new Map<string, string>();
  for (const c of companies) for (const k of c.competitors as { id: string; name?: string }[]) if (k.name) comp.set(k.id, k.name);
  return {
    divisions: [...new Set(companies.flatMap((c) => c.divisions))].sort(),
    sectors: [...new Set(companies.map((c) => c.sector).filter((s): s is string => !!s))].sort((a, b) => a.localeCompare(b, "fr")),
    competitors: [...comp].map(([id, name]) => ({ id, name })).sort((a, b) => a.name.localeCompare(b.name, "fr")),
  };
}
