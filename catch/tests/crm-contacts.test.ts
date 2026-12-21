import { describe, expect, it } from "vitest";
import { importContacts, mapContacts, type ContactsStore } from "../lib/crm-contacts";
import { readSugarCsv } from "../lib/crm-csv";

// Données entièrement fictives.
const FILE = [
  '"ID";"First Name";"Last Name";"Title";"Department";"Email Address";"Phone Work";"Birthdate";"Password";"Account ID";"Department"',
  '"c-1";"Alice";"Exemple";"Directrice achats";"Achats";"Alice@Example.test";"+33 1 00 00 00 01";"1980-01-01";"s3cret";"a-1";"Logistique"',
  '"c-2";"Bob";"Fictif";"";"";"pas-un-mail";"0100000002";"";"";"a-1";""',
  '"c-3";"";"";"";"";"";"";"";"";"a-1";""',
  '"c-4";"Camille";"Test";"";"";"";"";"";"";"";""',
  '"c-5";"Denis";"Orphelin";"";"";"";"";"";"";"a-999";""',
  '"c-1";"Alice";"Doublon";"";"";"";"";"";"";"a-1";""',
  '"";"Sans";"Identifiant";"";"";"";"";"";"";"a-1";""',
  '"c-6";"Eva";"Fictive";"";"";"";"";"";"";"a-2";""',
].join("\n");

function memory(accountIds: Record<string, string>) {
  const contacts = new Map<string, Record<string, unknown>>();
  const store: ContactsStore = {
    async createImport() { return "imp-1"; },
    async finishImport() {},
    async accountIdsByCrmId(ids) { return new Map(ids.filter((i) => accountIds[i]).map((i) => [i, accountIds[i]])); },
    async existingContactIds(ids) { return new Set(ids.filter((i) => contacts.has(i))); },
    async upsertContacts(rows) { for (const r of rows) contacts.set(r.crm_id, r); },
  };
  return { store, contacts };
}
const ACCOUNTS = { "a-1": "uuid-1", "a-2": "uuid-2" };

describe("lecture des contacts", () => {
  const m = mapContacts(readSugarCsv(FILE));

  it("rejette avec motif : sans compte, sans nom, sans identifiant, doublon", () => {
    expect(m.issues.filter((i) => i.niveau === "rejet").map((i) => [i.ligne, i.motif])).toEqual([
      [4, "Ni prénom ni nom."],
      [5, "Contact sans compte : « Account ID » est vide."],
      [7, "Identifiant déjà présent à la ligne 2 du fichier."],
      [8, "Identifiant CRM manquant."],
    ]);
    expect(m.contacts.map((c) => c.crm_id)).toEqual(["c-1", "c-2", "c-5", "c-6"]);
  });

  it("e-mail invalide : champ vide + avertissement ; e-mail valide en minuscules", () => {
    expect(m.contacts[1].email).toBeNull();
    expect(m.issues.find((i) => i.niveau === "avertissement")).toMatchObject({ id: "c-2", champ: "E-mail" });
    expect(m.contacts[0].email).toBe("alice@example.test");
  });

  it("n'importe ni mot de passe ni date de naissance ; les deux « Department » restent dans les valeurs d'origine", () => {
    expect(JSON.stringify(m.contacts)).not.toMatch(/s3cret|1980-01-01/);
    expect(m.contacts[0].raw_values).toContain("Achats");
    expect(m.contacts[0].raw_values).toContain("Logistique");
  });

  it("champ introuvable = vide, jamais rempli", () => {
    expect(m.contacts[1].job_title).toBeNull();
  });

  it("refuse un export de comptes", () => {
    expect(() => mapContacts(readSugarCsv('"ID";"Name"\n"a";"Un"\n'))).toThrow(/export de contacts/);
  });
});

describe("import des contacts", () => {
  it("rattache au compte, rejette l'orphelin avec motif, produit le bilan", async () => {
    const { store, contacts } = memory(ACCOUNTS);
    const r = await importContacts(store, readSugarCsv(FILE), { fileName: "contacts.csv", importedBy: null });
    expect(r).toMatchObject({ status: "done", total: 8, created: 3, matched: 0, rejected: 5, warnings: 1 });
    expect(contacts.get("c-1")).toMatchObject({ account_id: "uuid-1" });
    expect(contacts.has("c-5")).toBe(false);
    const orphan = r.issues.find((i) => i.id === "c-5")!;
    expect(orphan).toMatchObject({ ligne: 6, niveau: "rejet" });
    expect(orphan.motif).toMatch(/a-999.*importez d'abord les comptes/);
    expect(r.issues.map((i) => i.ligne)).toEqual([...r.issues.map((i) => i.ligne)].sort((a, b) => a - b));
  });

  it("un réimport ne crée aucun doublon", async () => {
    const { store, contacts } = memory(ACCOUNTS);
    await importContacts(store, readSugarCsv(FILE), { fileName: "c.csv", importedBy: null });
    const r2 = await importContacts(store, readSugarCsv(FILE), { fileName: "c.csv", importedBy: null });
    expect(contacts.size).toBe(3);
    expect(r2).toMatchObject({ created: 0, matched: 3 });
  });

  it("aucune écriture si aucun compte n'est connu", async () => {
    const { store, contacts } = memory({});
    const r = await importContacts(store, readSugarCsv(FILE), { fileName: "c.csv", importedBy: null });
    expect(contacts.size).toBe(0);
    expect(r.status).toBe("done");
    expect(r.rejected).toBe(8);
  });

  it("coupure : statut partiel", async () => {
    const { store } = memory(ACCOUNTS);
    store.upsertContacts = async () => { throw new Error("coupure réseau"); };
    const r = await importContacts(store, readSugarCsv(FILE), { fileName: "c.csv", importedBy: null });
    expect(r.status).toBe("failed");
    expect(r.error).toMatch(/coupure/);
  });
});
