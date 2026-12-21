import { describe, expect, it } from "vitest";
import {
  CompetitorError, CompetitorInput, createCompetitor, deleteCompetitor, normalizeWebsite, updateCompetitor,
  type Competitor, type CompetitorStore,
} from "../lib/competitors";

// Données entièrement fictives.
function memory(links: Record<string, number> = {}) {
  const m = new Map<string, Competitor>();
  let n = 0;
  const store: CompetitorStore = {
    async list() { return [...m.values()]; },
    async get(id) { return m.get(id) ?? null; },
    async insert(f) { const c = { id: `id-${++n}`, ...f }; m.set(c.id, c); return c; },
    async update(id, f) { const c = { id, ...f }; m.set(id, c); return c; },
    async remove(id) { m.delete(id); },
    async countLinks(id) { return links[id] ?? 0; },
  };
  return { store, m };
}
const input = (o: Record<string, unknown>) => CompetitorInput.parse({ name: "Concurrent Alpha", ...o });
const code = async (p: Promise<unknown>) => p.then(() => 0, (e) => (e instanceof CompetitorError ? e.status : -1));

describe("site web d'un concurrent", () => {
  it("ajoute https, enlève www, chemin et paramètres", () => {
    expect(normalizeWebsite("www.Exemple.FR/produits?x=1")).toBe("https://exemple.fr");
    expect(normalizeWebsite("http://exemple.fr")).toBe("https://exemple.fr");
  });
  it("refuse LinkedIn, Instagram, Facebook (règle de la charte du dépôt), même en sous-domaine", () => {
    for (const u of ["https://www.linkedin.com/company/x", "instagram.com/x", "fr.facebook.com/x", "https://fb.com/x", "licdn.com"]) {
      expect(() => normalizeWebsite(u), u).toThrow(/réseaux sociaux/);
    }
  });
  it("refuse les adresses invalides ou internes", () => {
    for (const u of ["", "pas un site", "ftp://exemple.fr", "http://localhost", "http://192.168.0.1", "monserveur.local", "exemple"]) {
      expect(() => normalizeWebsite(u), u).toThrow(CompetitorError);
    }
  });
});

describe("saisie d'un concurrent", () => {
  it("nettoie les divisions et secteurs : espaces, doublons de casse", () => {
    const r = input({ divisions: [" Moto ", "moto", "Cargo"], sectors: ["Pièces", "pièces "] });
    expect(r.divisions).toEqual(["Moto", "Cargo"]);
    expect(r.sectors).toEqual(["Pièces"]);
  });
  it("refuse un nom trop court", () => {
    expect(() => input({ name: "A" })).toThrow();
  });
});

describe("création, modification, doublons", () => {
  it("crée un concurrent avec site, divisions et secteurs", async () => {
    const { store } = memory();
    const c = await createCompetitor(store, input({ website: "exemple.fr", siren: "000000018", divisions: ["Moto"], sectors: ["Pièces"] }));
    expect(c).toMatchObject({ name: "Concurrent Alpha", website: "https://exemple.fr", siren: "000000018", divisions: ["Moto"] });
  });
  it("le champ vide reste vide", async () => {
    const { store } = memory();
    const c = await createCompetitor(store, input({ website: "  ", siren: "" }));
    expect(c.website).toBeNull();
    expect(c.siren).toBeNull();
  });
  it("refuse un SIREN invalide", async () => {
    expect(await code(createCompetitor(memory().store, input({ siren: "123456789" })))).toBe(400);
  });
  it("refuse un doublon de nom, quelle que soit la casse, les accents ou la forme juridique", async () => {
    const { store } = memory();
    await createCompetitor(store, input({ name: "Société Étoile SAS" }));
    expect(await code(createCompetitor(store, input({ name: "societe etoile" })))).toBe(409);
    expect(await code(createCompetitor(store, input({ name: "SOCIÉTÉ ÉTOILE" })))).toBe(409);
  });
  it("refuse un doublon de SIREN", async () => {
    const { store } = memory();
    await createCompetitor(store, input({ siren: "000000018" }));
    expect(await code(createCompetitor(store, input({ name: "Autre Nom", siren: "000000018" })))).toBe(409);
  });
  it("modifie sans se heurter à soi-même, mais pas au voisin", async () => {
    const { store } = memory();
    const a = await createCompetitor(store, input({ name: "Alpha Fictif" }));
    const b = await createCompetitor(store, input({ name: "Beta Fictif" }));
    expect((await updateCompetitor(store, a.id, input({ name: "Alpha Fictif", sectors: ["Pneus"] }))).sectors).toEqual(["Pneus"]);
    expect(await code(updateCompetitor(store, b.id, input({ name: "alpha fictif" })))).toBe(409);
    expect(await code(updateCompetitor(store, "inconnu", input({})))).toBe(404);
  });
});

describe("suppression", () => {
  it("supprime un concurrent sans lien", async () => {
    const { store, m } = memory();
    const c = await createCompetitor(store, input({}));
    await deleteCompetitor(store, c.id);
    expect(m.size).toBe(0);
  });
  it("refuse de supprimer un concurrent qui porte des liens, et le garde", async () => {
    const { store, m } = memory({ "id-1": 3 });
    const c = await createCompetitor(store, input({}));
    await expect(deleteCompetitor(store, c.id)).rejects.toThrow(/3 liens/);
    expect(m.size).toBe(1);
  });
  it("concurrent déjà supprimé : 404", async () => {
    expect(await code(deleteCompetitor(memory().store, "x"))).toBe(404);
  });
});
