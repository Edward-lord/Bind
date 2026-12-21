import { describe, expect, it } from "vitest";
import { CLASS_STYLE, MAP_CLASSES, buildMap, displayClass, filterOptions, matches, summarize, type MapRaw } from "../lib/map-data";

const rivalA = { id: "k1", name: "Concurrent A", divisions: ["Moto"] };
const rivalB = { id: "k2", name: "Concurrent B", divisions: ["Auto"] };
const raw: MapRaw = {
  statuses: [
    { company_id: "c1", name: "Alpha", classification: "client_cat" },
    { company_id: "c2", name: "Bravo", classification: "client_commun" },
    { company_id: "c3", name: "Charlie", classification: "pas_encore_chez_nous" },
    { company_id: "c4", name: "Delta", classification: "client_concurrent_hors_cible" },
    { company_id: "c5", name: "Echo", classification: "cible" },
    { company_id: "c6", name: "Foxtrot", classification: "non_classe" },
  ],
  companies: [{ id: "c1", sector: "Transport" }, { id: "c2", sector: "Transport" }, { id: "c3", sector: "Industrie" }, { id: "c4", sector: null }, { id: "c5", sector: "Industrie" }, { id: "c6", sector: null }],
  sites: [
    { id: "s1", company_id: "c1", site_type: "siege", city: "Lyon", latitude: 45.76, longitude: 4.83 },
    { id: "s1b", company_id: "c1", site_type: "entrepot", city: "Lyon", latitude: 45.7, longitude: 4.9 },
    { id: "s2", company_id: "c2", site_type: "siege", city: "Lille", latitude: 50.63, longitude: 3.06 },
    { id: "s3", company_id: "c3", site_type: "logistique", city: "Metz", latitude: 49.12, longitude: 6.17 },
    { id: "s4", company_id: "c4", site_type: "siege", city: "Inversé", latitude: 4.8, longitude: 245.0 },
  ],
  links: [
    { company_id: "c2", competitor: rivalA }, { company_id: "c3", competitor: rivalB }, { company_id: "c3", competitor: rivalA }, { company_id: "c4", competitor: rivalB },
  ],
};
const built = buildMap(raw);

describe("carte et tableau de bord", () => {
  it("classe les entreprises selon les quatre couleurs du PRD et ignore le non classé", () => {
    expect(displayClass("client_cat")).toBe("client_cat");
    expect(displayClass("client_commun")).toBe("client_commun");
    expect(displayClass("pas_encore_chez_nous")).toBe("cible");
    expect(displayClass("cible")).toBe("cible");
    expect(displayClass("client_concurrent_hors_cible")).toBe("hors_cible");
    expect(displayClass("non_classe")).toBeNull();
    expect(built.companies.map((c) => c.id)).not.toContain("c6");
  });
  it("chaque couleur a une forme et une variable de la charte distinctes (jamais la couleur seule)", () => {
    const shapes = MAP_CLASSES.map((k) => CLASS_STYLE[k].shape);
    expect(new Set(shapes).size).toBe(MAP_CLASSES.length);
    expect(new Set(MAP_CLASSES.map((k) => CLASS_STYLE[k].cssVar)).size).toBe(MAP_CLASSES.length);
    for (const k of MAP_CLASSES) expect(CLASS_STYLE[k].cssVar).toMatch(/^--color-cat-/);
  });
  it("crée un point par site localisé et écarte les coordonnées aberrantes", () => {
    expect(built.points.filter((p) => p.companyId === "c1")).toHaveLength(2);
    expect(built.points.map((p) => p.companyId)).not.toContain("c4");
    expect(built.companies.find((c) => c.id === "c4")!.located).toBe(false);
    expect(built.companies.find((c) => c.id === "c5")!.located).toBe(false);
  });
  it("filtre par division, secteur, concurrent et statut", () => {
    const names = (f: Parameters<typeof matches>[1]) => built.companies.filter((c) => matches(c, f)).map((c) => c.name);
    expect(names({ division: "Moto" })).toEqual(["Bravo", "Charlie"]);
    expect(names({ sector: "Industrie" })).toEqual(["Charlie", "Echo"]);
    expect(names({ competitorId: "k2" })).toEqual(["Charlie", "Delta"]);
    expect(names({ cls: "client_cat" })).toEqual(["Alpha"]);
    expect(names({ cls: "cible", sector: "Industrie", division: "Auto" })).toEqual(["Charlie"]);
  });
  it("synthétise par entreprise, un site multiple ne compte qu'une fois", () => {
    const s = summarize(built.companies);
    expect(s).toMatchObject({ total: 5, byClass: { client_cat: 1, client_commun: 1, cible: 2, hors_cible: 1 }, withoutLocation: 2 });
    expect(summarize(built.companies, { competitorId: "k1" }).total).toBe(2);
  });
  it("propose uniquement des options présentes dans les données", () => {
    const o = filterOptions(built.companies);
    expect(o.divisions).toEqual(["Auto", "Moto"]);
    expect(o.sectors).toEqual(["Industrie", "Transport"]);
    expect(o.competitors.map((c) => c.name)).toEqual(["Concurrent A", "Concurrent B"]);
  });
});
