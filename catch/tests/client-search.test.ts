import { describe, expect, it } from "vitest";
import { NewCompany, createCompany, matchOne, parseNames, searchClients, validSiren, type CompanyCreateStore, type Known } from "../lib/client-search";

const k = (id: string, name: string, o: Partial<Known> = {}): Known => ({ id, name, aliases: [], crmName: null, siren: null, website: null, city: null, ...o });
const known: Known[] = [
  k("1", "Transports Exemple SAS", { siren: "123456782", website: "https://www.exemple.test", crmName: "Transports Exemple", city: "Lyon" }),
  k("2", "Durand Logistique", { city: "Lille" }),
  k("3", "Durand Logistique", { city: "Metz" }),
  k("4", "Renault Fictif Trucks"),
  k("5", "Aliasé SA", { aliases: ["Le Groupe Aliasé"] }),
];

describe("lecture de la liste", () => {
  it("un nom par ligne, doublons et lignes vides retirés, virgules conservées", () => {
    const r = parseNames("Dupont, Fils\n\n  Dupont,  Fils \nAcme; Bravo\nx");
    expect(r.names).toEqual(["Dupont, Fils", "Acme", "Bravo"]);
    expect(r.ignored).toBe(1);
  });
  it("limite à 100 noms et le signale", () => {
    const r = parseNames(Array.from({ length: 130 }, (_, i) => `Société ${i}`).join("\n"));
    expect(r.names).toHaveLength(100);
    expect(r.truncated).toBe(true);
  });
});

describe("rapprochement", () => {
  it("trouve une entreprise malgré la forme juridique, la casse et les accents", () => {
    const r = matchOne("TRANSPORTS EXEMPLE sa", known);
    expect(r).toMatchObject({ status: "found", candidates: [{ id: "1", fromCrm: true, match: "exact" }] });
  });
  it("trouve par alias", () => {
    expect(matchOne("Le Groupe Aliasé", known)).toMatchObject({ status: "found", candidates: [{ id: "5" }] });
  });
  it("présente les homonymes à choisir, sans en choisir un", () => {
    const r = matchOne("Durand Logistique", known);
    expect(r.status).toBe("choose");
    expect(r.candidates.map((c) => c.city)).toEqual(["Lille", "Metz"]);
  });
  it("un nom approché est à confirmer, jamais retenu seul", () => {
    const r = matchOne("Renault Fictif", known);
    expect(r).toMatchObject({ status: "choose", candidates: [{ id: "4", match: "approx" }] });
  });
  it("trouve par SIREN et par site, introuvable sinon", () => {
    expect(matchOne("123 456 782", known)).toMatchObject({ status: "found", candidates: [{ id: "1", match: "siren" }] });
    expect(matchOne("https://exemple.test/contact", known)).toMatchObject({ status: "found", candidates: [{ id: "1", match: "site" }] });
    expect(matchOne("987654321", known).status).toBe("none");
    expect(matchOne("Société inconnue", known)).toEqual({ query: "Société inconnue", status: "none", candidates: [] });
  });
  it("les homonymes d'un nom ne bloquent pas les autres noms de la liste", () => {
    const r = searchClients(["Durand Logistique", "Aliasé SA", "Inconnue"], known);
    expect(r.map((x) => x.status)).toEqual(["choose", "found", "none"]);
  });
});

describe("création d'une entreprise introuvable", () => {
  it("valide la clé du SIREN", () => {
    expect(validSiren("123456782")).toBe(true);
    expect(validSiren("123456789")).toBe(false);
    expect(validSiren("12345")).toBe(false);
  });
  it("exige le SIREN ou le site, et refuse les réseaux sociaux", () => {
    expect(NewCompany.safeParse({ name: "Acme" }).success).toBe(false);
    expect(NewCompany.safeParse({ name: "Acme", siren: "123456789" }).success).toBe(false);
    expect(NewCompany.safeParse({ name: "Acme", website: "https://www.linkedin.com/company/acme" }).success).toBe(false);
    expect(NewCompany.safeParse({ name: "Acme", website: "acme.test" }).success).toBe(true);
    expect(NewCompany.safeParse({ name: "Acme", siren: "123 456 782" }).success).toBe(true);
  });
  it("crée sans compte CRM ; un SIREN déjà connu renvoie l'entreprise existante", async () => {
    const rows: { name: string; siren: string | null; website: string | null }[] = [];
    const audits: string[] = [];
    const store: CompanyCreateStore = {
      async bySiren(s) { return s === "123456782" ? { id: "1", name: "Transports Exemple SAS" } : null; },
      async insert(c) { rows.push(c); return "new"; },
      async audit(e) { audits.push(e.event); },
    };
    const again = await createCompany(store, "u1", NewCompany.parse({ name: "Autre nom", siren: "123 456 782" }));
    expect(again).toEqual({ id: "1", name: "Transports Exemple SAS", existing: true });
    expect(rows).toHaveLength(0);
    const made = await createCompany(store, "u1", NewCompany.parse({ name: "Acme", website: "http://www.acme.test/accueil" }));
    expect(made).toMatchObject({ id: "new", existing: false });
    expect(rows).toEqual([{ name: "Acme", siren: null, website: "https://acme.test" }]);
    expect(audits).toEqual(["company.created"]);
  });
});
