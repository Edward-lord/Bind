// Veille secteur : cinq thèmes, requêtes ouvertes + requête restreinte aux six premiers titres de presse sectorielle.
import { classifySignal, type SignalKind } from "./signals";
import type { NewsItem } from "./rss";

export const PRESS_SITES = ["autoinfos.fr", "journalauto.com", "faq-logistique.com", "automotivelogistics.media", "j2rauto.com", "voxlog.fr"];
export const MORE_PRESS = ["lantenne.com", "wk-transport-logistique.fr", "flotauto.com", "decision-atelier.com", "moto-net.com", "kiosque-eco.com"];

export const THEMES = [
  { id: "marches", label: "Marchés", queries: ["marché pièces de rechange automobile France", "après-vente automobile France", "marché véhicules d'occasion France", "marché moto France immatriculations"] },
  { id: "reglementations", label: "Réglementations", queries: ["réglementation transport routier marchandises France", "ZFE zones à faibles émissions poids lourds", "Euro 7 OR GSR2 OR \"droit à la réparation\" OR \"contrôle technique\" moto"] },
  { id: "acteurs", label: "Acteurs", queries: ["logistique automobile nomination directeur", "logisticien rachat acquisition France", "transporteur résultats annuels chiffre d'affaires"] },
  { id: "logistique", label: "Logistique & supply chain", queries: ["supply chain automobile France", "entrepôt logistique ouverture France", "transport véhicules neufs porte-voitures"] },
  { id: "salons", label: "Salons & événements", queries: ["Equip Auto OR SITL OR Solutrans salon", "\"Salon de la Moto\" OR \"Bol d'Or\" OR \"Coupe Igol\""] },
] as const;
export type ThemeId = (typeof THEMES)[number]["id"];

export function pressQuery(base: string): string {
  return `${base} (${PRESS_SITES.map((s) => `site:${s}`).join(" OR ")})`;
}

export function isPress(url: string, source: string): boolean {
  const all = [...PRESS_SITES, ...MORE_PRESS];
  const s = `${url} ${source}`.toLowerCase();
  return all.some((d) => s.includes(d)) || /auto infos|journal de l.automobile|faq logistique|automotive logistics|j2r|voxlog|l.antenne/i.test(source);
}

export type SectorItem = NewsItem & { kind: SignalKind; press: boolean };

/** Dédoublonnage par URL (et titre), tri par date, classement par type. */
export function mergeSectorItems(lists: NewsItem[][], pressUrls: Set<string>): SectorItem[] {
  const seen = new Set<string>();
  const out: SectorItem[] = [];
  for (const list of lists) for (const it of list) {
    const key = it.url || it.title.toLowerCase();
    const tkey = it.title.toLowerCase().slice(0, 90);
    if (seen.has(key) || seen.has(tkey)) continue;
    seen.add(key);
    seen.add(tkey);
    out.push({ ...it, kind: classifySignal(`${it.title} ${it.summary}`), press: pressUrls.has(it.url) || isPress(it.url, it.source) });
  }
  return out.sort((a, b) => (b.published_at ?? "").localeCompare(a.published_at ?? ""));
}
