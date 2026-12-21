import { describe, expect, it } from "vitest";
import { importAccounts, isValidSiren, mapAccounts, type AccountRow, type ImportIssue, type ImportStore } from "../lib/crm-accounts";
import { readSugarCsv } from "../lib/crm-csv";

// Données entièrement fictives. SIREN « 000000018 » : valide au contrôle de Luhn, inexistant.
const FILE = [
  '"ID";"Name";"Account Type";"Industry";"SIREN";"Password"',
  '"a-1";"Société Exemple Alpha";"Customer";"Transport";"000000018";"x"',
  '"a-2";"Beta Fictive SAS";"Prospect";"";"123456789";"x"',
  '"a-3";"";"Prospect";"";"";""',
  '"";"Sans identifiant";"";"";"";""',
  '"a-1";"Doublon d\'alpha";"";"";"";""',
  '"a-4";"Delta Test";"Customer";"Industrie";"";""',
  '"";"";"";"";"";""',
].join("\n");

function memoryStore(failAfter = Infinity) {
  const accounts = new Map<string, AccountRow & { import_id: string }>();
  const imports = new Map<string, { status: string; rows_matched: number; rows_rejected: number; rejects: ImportIssue[]; headers: string[] }>();
  let calls = 0;
  const store: ImportStore = {
    async createImport(r) { const id = `imp-${imports.size + 1}`; imports.set(id, { status: "running", rows_matched: 0, rows_rejected: 0, rejects: [], headers: r.headers }); return id; },
    async existingAccountIds(ids) { return new Set(ids.filter((i) => accounts.has(i))); },
    async upsertAccounts(rows) { if (++calls > failAfter) throw new Error("coupure réseau"); for (const r of rows) accounts.set(r.crm_id, r); },
    async finishImport(id, p) { Object.assign(imports.get(id)!, p); },
  };
  return { store, accounts, imports };
}

describe("rapprochement des comptes", () => {
  const m = mapAccounts(readSugarCsv(FILE));

  it("importe les comptes valides et rejette le reste avec le motif", () => {
    expect(m.accounts.map((a) => a.crm_id)).toEqual(["a-1", "a-2", "a-4"]);
    const rejets = m.issues.filter((i) => i.niveau === "rejet");
    expect(rejets.map((i) => i.motif)).toEqual([
      "Nom du compte manquant.",
      "Identifiant CRM manquant.",
      "Identifiant déjà présent à la ligne 2 du fichier.",
    ]);
    expect(rejets.map((i) => i.ligne)).toEqual([4, 5, 6]);
  });

  it("SIREN invalide : le champ reste vide, la ligne est gardée, un avertissement est émis", () => {
    const a2 = m.accounts.find((a) => a.crm_id === "a-2")!;
    expect(a2.siren).toBeNull();
    expect(m.issues.find((i) => i.niveau === "avertissement")).toMatchObject({ id: "a-2", champ: "SIREN" });
    expect(m.accounts.find((a) => a.crm_id === "a-1")!.siren).toBe("000000018");
  });

  it("champ vide = null, jamais une valeur de remplissage", () => {
    expect(m.accounts.find((a) => a.crm_id === "a-2")!.industry).toBeNull();
  });

  it("ne garde aucun secret dans les valeurs d'origine", () => {
    expect(JSON.stringify(m.accounts)).not.toContain('"x"');
    expect(m.accounts[0].raw_values).toEqual(["a-1", "Société Exemple Alpha", "Customer", "Transport", "000000018"]);
  });

  it("refuse un fichier qui n'est pas un export de comptes", () => {
    expect(() => mapAccounts(readSugarCsv('"ID";"First Name"\n"c";"Un"\n'))).toThrow(/export de comptes/);
  });

  it("contrôle de Luhn", () => {
    expect(isValidSiren("000000018")).toBe(true);
    expect(isValidSiren("123456789")).toBe(false);
    expect(isValidSiren("12345678")).toBe(false);
    expect(isValidSiren("12345678A")).toBe(false);
  });
});

describe("import des comptes", () => {
  it("produit le bilan : importés, rapprochés, rejetés", async () => {
    const { store, accounts, imports } = memoryStore();
    const r = await importAccounts(store, readSugarCsv(FILE), { fileName: "comptes.csv", importedBy: null });
    expect(r).toMatchObject({ status: "done", total: 6, created: 3, matched: 0, rejected: 3, warnings: 1, ignoredTrailing: 1 });
    expect(r.droppedColumns).toEqual(["Password"]);
    expect(accounts.size).toBe(3);
    expect(imports.get(r.importId)).toMatchObject({ status: "done", rows_rejected: 3 });
    expect(imports.get(r.importId)!.headers).not.toContain("Password");
  });

  it("un réimport ne crée aucun doublon : les comptes sont rapprochés", async () => {
    const { store, accounts } = memoryStore();
    await importAccounts(store, readSugarCsv(FILE), { fileName: "comptes.csv", importedBy: null });
    const r2 = await importAccounts(store, readSugarCsv(FILE), { fileName: "comptes.csv", importedBy: null });
    expect(accounts.size).toBe(3);
    expect(r2).toMatchObject({ created: 0, matched: 3 });
  });

  it("un réimport modifié met à jour sans doubler", async () => {
    const { store, accounts } = memoryStore();
    await importAccounts(store, readSugarCsv(FILE), { fileName: "v1.csv", importedBy: null });
    const v2 = FILE.replace("Delta Test", "Delta Test Renommée") + '\n"a-5";"Epsilon";"";"";"";""';
    const r = await importAccounts(store, readSugarCsv(v2), { fileName: "v2.csv", importedBy: null });
    expect(accounts.size).toBe(4);
    expect(accounts.get("a-4")!.name).toBe("Delta Test Renommée");
    expect(r).toMatchObject({ created: 1, matched: 3 });
  });

  it("coupure en cours de route : statut partiel, et la relance termine sans doublon", async () => {
    const big = ['"ID";"Name"', ...Array.from({ length: 1200 }, (_, i) => `"id-${i}";"Compte ${i}"`)].join("\n");
    const t = readSugarCsv(big);
    const flaky = memoryStore(1);
    const r1 = await importAccounts(flaky.store, t, { fileName: "gros.csv", importedBy: null });
    expect(r1.status).toBe("partial");
    expect(r1.error).toMatch(/coupure/);
    expect(flaky.accounts.size).toBe(500);
    const ok = { ...flaky, store: { ...flaky.store, upsertAccounts: async (rows: (AccountRow & { import_id: string })[]) => { for (const x of rows) flaky.accounts.set(x.crm_id, x); } } };
    const r2 = await importAccounts(ok.store, t, { fileName: "gros.csv", importedBy: null });
    expect(r2).toMatchObject({ status: "done", created: 700, matched: 500 });
    expect(flaky.accounts.size).toBe(1200);
  });

  it("échec total : statut « failed »", async () => {
    const { store } = memoryStore(0);
    const r = await importAccounts(store, readSugarCsv(FILE), { fileName: "c.csv", importedBy: null });
    expect(r.status).toBe("failed");
  });
});
