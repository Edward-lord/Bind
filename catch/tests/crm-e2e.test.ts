import { describe, expect, it } from "vitest";
import { readSugarCsv } from "../lib/crm-csv";
import { runImport } from "../lib/crm-run";
import type { AccountRow, ImportStore } from "../lib/crm-accounts";
import type { ContactsStore } from "../lib/crm-contacts";

// Magasin qui imite la base : clé unique sur crm_id (un insert en doublon échoue), upsert qui garde l'id interne,
// rattachement des contacts à un compte existant. Données entièrement fictives.
function strictDb() {
  let seq = 0;
  const accounts = new Map<string, { id: string; row: AccountRow }>();
  const contacts = new Map<string, { id: string; account_id: string; last_name: string | null }>();
  const imports: { kind: string; status?: string }[] = [];
  const store: ImportStore & ContactsStore = {
    async createImport(r) { imports.push({ kind: r.kind }); return `imp-${imports.length}`; },
    async finishImport(id, p) { imports[Number(id.slice(4)) - 1].status = p.status; },
    async existingAccountIds(ids) { return new Set(ids.filter((i) => accounts.has(i))); },
    async upsertAccounts(rows) {
      const seen = new Set<string>();
      for (const r of rows) {
        if (seen.has(r.crm_id)) throw new Error("ON CONFLICT DO UPDATE ne peut pas toucher deux fois la même ligne"); // comportement réel de Postgres
        seen.add(r.crm_id);
        const prev = accounts.get(r.crm_id);
        accounts.set(r.crm_id, { id: prev?.id ?? `acc-${++seq}`, row: r });
      }
    },
    async accountIdsByCrmId(ids) { return new Map(ids.filter((i) => accounts.has(i)).map((i) => [i, accounts.get(i)!.id])); },
    async existingContactIds(ids) { return new Set(ids.filter((i) => contacts.has(i))); },
    async upsertContacts(rows) {
      const seen = new Set<string>();
      for (const r of rows) {
        if (seen.has(r.crm_id)) throw new Error("ON CONFLICT DO UPDATE ne peut pas toucher deux fois la même ligne");
        seen.add(r.crm_id);
        const prev = contacts.get(r.crm_id);
        contacts.set(r.crm_id, { id: prev?.id ?? `con-${++seq}`, account_id: r.account_id, last_name: r.last_name });
      }
    },
  };
  return { store, accounts, contacts, imports };
}

const N = 1200;
const accountsCsv = (opts: { shuffle?: boolean; rename?: number; extra?: number } = {}) => {
  const ids = Array.from({ length: N + (opts.extra ?? 0) }, (_, i) => i);
  if (opts.shuffle) ids.reverse();
  return ['"ID";"Name";"Account Type"', ...ids.map((i) => `"A${i}";"Société ${i === opts.rename ? "Renommée " : ""}${i}";"Customer"`), '"";"Aide";""'].join("\n");
};
const contactsCsv = (shuffle = false) => {
  const ids = Array.from({ length: 2 * N }, (_, i) => i);
  if (shuffle) ids.reverse();
  return ['"ID";"First Name";"Last Name";"Department";"Account ID";"Department"', ...ids.map((i) => `"C${i}";"Prénom";"Nom ${i}";"D1";"A${i % N}";"D2"`)].join("\n");
};
const file = (name: string, text: string) => ({ name, bytes: new TextEncoder().encode(text) });

describe("réimport de bout en bout (critère de la phase 2 : aucun doublon)", () => {
  it("import, réimport identique, réimport dans le désordre, réimport modifié", async () => {
    const db = strictDb();
    const a1 = await runImport(db.store, "accounts", file("Accounts.csv", accountsCsv()), null);
    const c1 = await runImport(db.store, "contacts", file("Contacts.csv", contactsCsv()), null);
    expect(a1).toMatchObject({ status: "done", created: N, matched: 0, rejected: 0 });
    expect(c1).toMatchObject({ status: "done", created: 2 * N, matched: 0, rejected: 0 });
    const accountIds = new Map([...db.accounts].map(([k, v]) => [k, v.id]));
    const contactIds = new Map([...db.contacts].map(([k, v]) => [k, v.id]));

    // Même fichier une seconde fois
    const a2 = await runImport(db.store, "accounts", file("Accounts.csv", accountsCsv()), null);
    const c2 = await runImport(db.store, "contacts", file("Contacts.csv", contactsCsv()), null);
    expect(a2).toMatchObject({ created: 0, matched: N });
    expect(c2).toMatchObject({ created: 0, matched: 2 * N });

    // Fichiers dans un autre ordre, un compte renommé, un nouveau compte
    const a3 = await runImport(db.store, "accounts", file("Accounts.csv", accountsCsv({ shuffle: true, rename: 7, extra: 1 })), null);
    const c3 = await runImport(db.store, "contacts", file("Contacts.csv", contactsCsv(true)), null);
    expect(a3).toMatchObject({ created: 1, matched: N });
    expect(c3).toMatchObject({ created: 0, matched: 2 * N });

    expect(db.accounts.size).toBe(N + 1);
    expect(db.contacts.size).toBe(2 * N);
    expect(db.accounts.get("A7")!.row.name).toBe("Société Renommée 7");
    // Identifiants internes stables : les entreprises, validations et notes liées restent valides
    for (const [k, id] of accountIds) expect(db.accounts.get(k)!.id).toBe(id);
    for (const [k, id] of contactIds) expect(db.contacts.get(k)!.id).toBe(id);
    // Chaque contact reste rattaché au bon compte
    for (let i = 0; i < 2 * N; i += 97) expect(db.contacts.get(`C${i}`)!.account_id).toBe(accountIds.get(`A${i % N}`));
    expect(db.imports.every((i) => i.status === "done")).toBe(true);
  });

  it("un fichier avec le même identifiant deux fois ne provoque ni erreur ni doublon", async () => {
    const db = strictDb();
    const csv = '"ID";"Name"\n"A1";"Un"\n"A1";"Un bis"\n"A2";"Deux"\n';
    const r = await runImport(db.store, "accounts", file("a.csv", csv), null);
    expect(r).toMatchObject({ status: "done", created: 2, rejected: 1 });
    expect(db.accounts.get("A1")!.row.name).toBe("Un");
  });

  it("l'import des contacts avant les comptes ne crée rien, puis fonctionne une fois les comptes importés", async () => {
    const db = strictDb();
    const early = await runImport(db.store, "contacts", file("c.csv", contactsCsv()), null);
    expect(db.contacts.size).toBe(0);
    expect(early.rejected).toBe(2 * N);
    await runImport(db.store, "accounts", file("a.csv", accountsCsv()), null);
    const late = await runImport(db.store, "contacts", file("c.csv", contactsCsv()), null);
    expect(late).toMatchObject({ created: 2 * N, rejected: 0 });
  });
});
