import { describe, expect, it } from "vitest";
import { fakeProvider, contactsProvider, type ProviderContact } from "../lib/contacts-provider";
import { findContacts, roleRank, retentionDate, type ContactsStore, type ExistingContact, type NewContact } from "../lib/contacts-find";
import { isSuppressed, type Suppression } from "../lib/suppression";

const NOW = new Date("2026-12-21T10:00:00Z");
const company = { name: "Société fictive", siren: null, website: null };
function mem(existing: ExistingContact[] = [], suppressions: Suppression[] = []) {
  const inserted: NewContact[] = [];
  const audits: Record<string, unknown>[] = [];
  const store: ContactsStore = {
    async existing() { return existing; },
    async suppressions() { return suppressions; },
    async insert(_c, cs) { inserted.push(...cs); return cs.length; },
    async audit(e) { audits.push(e.details); },
  };
  return { store, inserted, audits };
}
const c = (o: ProviderContact): ProviderContact => ({ firstName: "Alex", lastName: "Martin", jobTitle: "Directeur Achats", ...o });
const run = (data: ProviderContact[], m = mem()) => findContacts({ provider: fakeProvider(data), store: m.store, now: () => NOW }, "u1", "c1", company).then((r) => ({ r, m }));

describe("décideurs", () => {
  it("aucun fournisseur réel n'est branché par défaut", () => { expect(contactsProvider()).toBeNull(); });
  it("trie dans l'ordre du PRD et écarte les fonctions hors cible", async () => {
    const { r, m } = await run([
      c({ lastName: "Dir", jobTitle: "Directeur Général" }), c({ lastName: "Apv", jobTitle: "Responsable pièces et après-vente" }), c({ lastName: "Log", jobTitle: "Responsable Logistique" }),
      c({ lastName: "Ach", jobTitle: "Acheteur" }), c({ lastName: "Trp", jobTitle: "Responsable Transport" }), c({ lastName: "Rh", jobTitle: "Directrice des ressources humaines" }),
    ]);
    expect(m.inserted.map((x) => x.lastName)).toEqual(["Ach", "Trp", "Log", "Apv", "Dir"]);
    expect(r).toMatchObject({ added: 5, skipped: { irrelevant: 1 } });
    expect(roleRank("Poète")).toBe(99);
  });
  it("garde la source et la date de chaque contact, et fixe la conservation", async () => {
    const { m } = await run([c({ email: "a.martin@exemple.test", sourceUrl: "https://exemple.test/equipe" })]);
    expect(m.inserted[0]).toMatchObject({ sourceKind: "fournisseur:demo", sourceUrl: "https://exemple.test/equipe", collectedAt: NOW.toISOString(), retentionUntil: "2028-12-21" });
    expect(retentionDate(NOW, 24)).toBe("2028-12-21");
  });
  it("laisse vides les champs invalides et refuse les adresses non http(s)", async () => {
    const { m } = await run([c({ email: "pas-un-mail", phone: "abc", sourceUrl: "javascript:alert(1)" })]);
    expect(m.inserted[0]).toMatchObject({ email: null, phone: null, sourceUrl: null });
  });
  it("écarte sans nom ou sans fonction", async () => {
    const { r, m } = await run([c({ lastName: null }), c({ jobTitle: null })]);
    expect(m.inserted).toHaveLength(0);
    expect(r.skipped.incomplete).toBe(2);
  });
  it("n'enregistre jamais une personne de la liste d'exclusion (e-mail, ou nom et entreprise)", async () => {
    const list: Suppression[] = [{ email: "refus@exemple.test", full_name: null, company_name: null }, { email: "x@x.test", full_name: "Sam Durand", company_name: "Société Fictive" }];
    const { r, m } = await run([
      c({ lastName: "A", email: "REFUS@exemple.test" }), c({ firstName: "Sam", lastName: "Durand", jobTitle: "Directeur Transport" }), c({ firstName: "Sam", lastName: "Autre", jobTitle: "Directeur Transport" }),
    ], mem([], list));
    expect(m.inserted.map((x) => x.lastName)).toEqual(["Autre"]);
    expect(r.skipped.suppressed).toBe(2);
  });
  it("ne touche pas aux contacts déjà connus (CRM compris) et évite les doublons", async () => {
    const { r, m } = await run([c({ firstName: "Alex", lastName: "Martin" }), c({ lastName: "Neuf", email: "n@exemple.test" }), c({ lastName: "Neuf2", email: "N@exemple.test" })],
      mem([{ first_name: "alex", last_name: "MARTIN", email: null }]));
    expect(m.inserted.map((x) => x.lastName)).toEqual(["Neuf"]);
    expect(r.skipped.duplicate).toBe(2);
  });
  it("journalise la recherche", async () => {
    const { m } = await run([c({})]);
    expect(m.audits[0]).toMatchObject({ provider: "demo", added: 1 });
  });
});

describe("liste d'exclusion", () => {
  const list: Suppression[] = [{ email: "a@a.test", full_name: "Zoé Dupont", company_name: null }];
  it("reconnaît e-mail et nom sans tenir compte de la casse ni des accents", () => {
    expect(isSuppressed({ email: " A@A.TEST " }, list)).toBe(true);
    expect(isSuppressed({ fullName: "zoe DUPONT", companyName: "Autre" }, list)).toBe(true);
    expect(isSuppressed({ fullName: "Zoé Dupond" }, list)).toBe(false);
    expect(isSuppressed({}, list)).toBe(false);
  });
});
