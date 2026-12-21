import { describe, expect, it } from "vitest";
import { can } from "../lib/access";
import { decodeCsv, ImportInputError, MAX_IMPORT_BYTES, runImport } from "../lib/crm-run";

const enc = (s: string) => new TextEncoder().encode(s);
function store() {
  const accounts = new Map<string, string>();
  const contacts = new Set<string>();
  return {
    accounts, contacts,
    s: {
      async createImport() { return "imp"; },
      async finishImport() {},
      async existingAccountIds(ids: string[]) { return new Set(ids.filter((i) => accounts.has(i))); },
      async upsertAccounts(rows: { crm_id: string; id?: string }[]) { for (const r of rows) accounts.set(r.crm_id, `u-${r.crm_id}`); },
      async accountIdsByCrmId(ids: string[]) { return new Map(ids.filter((i) => accounts.has(i)).map((i) => [i, accounts.get(i)!])); },
      async existingContactIds(ids: string[]) { return new Set(ids.filter((i) => contacts.has(i))); },
      async upsertContacts(rows: { crm_id: string }[]) { for (const r of rows) contacts.add(r.crm_id); },
    },
  };
}
const ACC = '"ID";"Name"\n"a-1";"Alpha Fictive"\n';
const CON = '"ID";"First Name";"Last Name";"Account ID"\n"c-1";"Alice";"Exemple";"a-1"\n';

describe("dépôt d'un import par l'administrateur", () => {
  it("seul l'administrateur peut importer", () => {
    expect(can("admin", "manage_imports")).toBe(true);
    for (const r of ["marketing", "commercial", "direction"] as const) expect(can(r, "manage_imports")).toBe(false);
    expect(can(undefined, "manage_imports")).toBe(false);
  });

  it("comptes puis contacts : le bilan est produit", async () => {
    const { s, accounts, contacts } = store();
    const a = await runImport(s, "accounts", { name: "Accounts.csv", bytes: enc(ACC) }, null);
    const c = await runImport(s, "contacts", { name: "Contacts.csv", bytes: enc(CON) }, null);
    expect(a).toMatchObject({ created: 1, rejected: 0 });
    expect(c).toMatchObject({ created: 1, rejected: 0 });
    expect(accounts.size).toBe(1);
    expect(contacts.size).toBe(1);
  });

  it("refuse un mauvais type, un mauvais fichier, un fichier vide ou trop gros", async () => {
    const { s } = store();
    await expect(runImport(s, "autre" as never, { name: "a.csv", bytes: enc(ACC) }, null)).rejects.toThrow(ImportInputError);
    await expect(runImport(s, "accounts", { name: "a.xlsx", bytes: enc(ACC) }, null)).rejects.toThrow(/\.csv/);
    await expect(runImport(s, "accounts", { name: "a.csv", bytes: enc("") }, null)).rejects.toThrow(/vide/);
    await expect(runImport(s, "accounts", { name: "a.csv", bytes: new Uint8Array(MAX_IMPORT_BYTES + 1) }, null)).rejects.toThrow(/20 Mo/);
  });

  it("signale un fichier de contacts déposé comme comptes (et inversement) sans rien écrire", async () => {
    const { s, accounts, contacts } = store();
    await expect(runImport(s, "accounts", { name: "x.csv", bytes: enc(CON) }, null)).rejects.toThrow(/export de comptes/);
    await expect(runImport(s, "contacts", { name: "x.csv", bytes: enc(ACC) }, null)).rejects.toThrow(/export de contacts/);
    expect(accounts.size + contacts.size).toBe(0);
  });

  it("lit l'UTF-8 et, à défaut, le Windows-1252", () => {
    expect(decodeCsv(enc("Société"))).toBe("Société");
    expect(decodeCsv(new Uint8Array([0x53, 0x6f, 0x63, 0x69, 0xe9, 0x74, 0xe9]))).toBe("Société");
  });
});
