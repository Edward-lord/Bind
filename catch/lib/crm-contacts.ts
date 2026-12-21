// Import des contacts SugarCRM (P2-3) : rattachement au compte par « Account ID », écriture idempotente par crm_id.
// Le second « Department » reste dans raw_values (tableau) ; rien d'autre n'est déduit ni complété.
import { findColumn, type SugarTable } from "./crm-csv";
import type { ImportIssue, ImportStore } from "./crm-accounts";

export type ContactRow = {
  crm_id: string;
  crm_account_id: string;
  first_name: string | null;
  last_name: string | null;
  job_title: string | null;
  email: string | null;
  phone: string | null;
  raw_values: string[];
  /** Ligne d'origine (1 = en-têtes), pour les messages du bilan. */
  ligne: number;
};

export const CONTACT_ALIASES = {
  id: ["id", "contact id"],
  accountId: ["account id", "account_id", "id du compte"],
  first: ["first name", "prenom"],
  last: ["last name", "nom", "nom de famille"],
  title: ["title", "job title", "fonction", "titre"],
  email: ["email address", "email", "e mail", "primary email", "adresse e mail"],
  phone: ["phone work", "office phone", "phone", "telephone", "tel", "phone office", "phone mobile", "mobile"],
};

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const orNull = (v: string | undefined) => (v && v.trim() ? v.trim() : null);

export type ContactsMapping = { contacts: ContactRow[]; issues: ImportIssue[]; rowsTotal: number };

export function mapContacts(table: SugarTable): ContactsMapping {
  const col = Object.fromEntries(Object.entries(CONTACT_ALIASES).map(([k, a]) => [k, findColumn(table.headers, a)])) as Record<keyof typeof CONTACT_ALIASES, number>;
  if (col.id < 0 || col.accountId < 0) {
    throw new Error("Ce fichier n'est pas un export de contacts : colonnes « ID » et « Account ID » introuvables.");
  }
  const issues: ImportIssue[] = [];
  const contacts: ContactRow[] = [];
  const seen = new Map<string, number>();

  table.rows.forEach((r, i) => {
    const ligne = i + 2;
    const id = (r[col.id] ?? "").trim();
    const acc = (r[col.accountId] ?? "").trim();
    const first = col.first >= 0 ? orNull(r[col.first]) : null;
    const last = col.last >= 0 ? orNull(r[col.last]) : null;
    if (!id) return void issues.push({ niveau: "rejet", ligne, motif: "Identifiant CRM manquant." });
    if (!acc) return void issues.push({ niveau: "rejet", ligne, id, motif: "Contact sans compte : « Account ID » est vide." });
    if (!first && !last) return void issues.push({ niveau: "rejet", ligne, id, motif: "Ni prénom ni nom." });
    const dup = seen.get(id);
    if (dup !== undefined) return void issues.push({ niveau: "rejet", ligne, id, motif: `Identifiant déjà présent à la ligne ${dup} du fichier.` });
    seen.set(id, ligne);

    let email = col.email >= 0 ? orNull(r[col.email]) : null;
    if (email && !EMAIL.test(email)) {
      issues.push({ niveau: "avertissement", ligne, id, champ: "E-mail", motif: "Adresse e-mail invalide : le champ reste vide." });
      email = null;
    }
    contacts.push({
      crm_id: id,
      crm_account_id: acc,
      first_name: first,
      last_name: last,
      job_title: col.title >= 0 ? orNull(r[col.title]) : null,
      email: email?.toLowerCase() ?? null,
      phone: col.phone >= 0 ? orNull(r[col.phone]) : null,
      raw_values: r,
      ligne,
    });
  });
  return { contacts, issues, rowsTotal: table.rows.length };
}

export interface ContactsStore extends Pick<ImportStore, "createImport" | "finishImport"> {
  /** crm_id du compte → identifiant interne, pour ceux qui existent. */
  accountIdsByCrmId(crmIds: string[]): Promise<Map<string, string>>;
  existingContactIds(crmIds: string[]): Promise<Set<string>>;
  upsertContacts(rows: (Omit<ContactRow, "crm_account_id" | "ligne"> & { account_id: string; import_id: string })[]): Promise<void>;
}

export type ContactsReport = {
  importId: string;
  status: "done" | "partial" | "failed";
  total: number;
  created: number;
  matched: number;
  rejected: number;
  warnings: number;
  ignoredTrailing: number;
  droppedColumns: string[];
  issues: ImportIssue[];
  error?: string;
};

const BATCH = 500;

export async function importContacts(
  store: ContactsStore,
  table: SugarTable,
  opts: { fileName: string; importedBy: string | null },
): Promise<ContactsReport> {
  const { contacts, issues, rowsTotal } = mapContacts(table);
  const importId = await store.createImport({ kind: "contacts", file_name: opts.fileName, headers: table.headers, imported_by: opts.importedBy, rows_total: rowsTotal });
  let created = 0, matched = 0, done = 0, error: string | undefined;
  try {
    for (let i = 0; i < contacts.length; i += BATCH) {
      const batch = contacts.slice(i, i + BATCH);
      const accounts = await store.accountIdsByCrmId([...new Set(batch.map((c) => c.crm_account_id))]);
      const rows: Parameters<ContactsStore["upsertContacts"]>[0] = [];
      for (const c of batch) {
        const accountId = accounts.get(c.crm_account_id);
        if (!accountId) {
          issues.push({ niveau: "rejet", ligne: c.ligne, id: c.crm_id, motif: `Compte « ${c.crm_account_id} » introuvable : importez d'abord les comptes.` });
          continue;
        }
        rows.push({ crm_id: c.crm_id, first_name: c.first_name, last_name: c.last_name, job_title: c.job_title, email: c.email, phone: c.phone, raw_values: c.raw_values, account_id: accountId, import_id: importId });
      }
      if (rows.length) {
        const existing = await store.existingContactIds(rows.map((r) => r.crm_id));
        await store.upsertContacts(rows);
        matched += existing.size;
        created += rows.length - existing.size;
      }
      done += batch.length;
    }
  } catch (e) {
    error = e instanceof Error ? e.message : String(e);
  }
  const rejected = issues.filter((x) => x.niveau === "rejet").length;
  const status = error ? (done > 0 ? "partial" : "failed") : "done";
  issues.sort((a, b) => a.ligne - b.ligne);
  await store.finishImport(importId, { status, rows_matched: matched, rows_rejected: rejected, rejects: issues });
  return { importId, status, total: rowsTotal, created, matched, rejected, warnings: issues.length - rejected, ignoredTrailing: table.ignoredTrailing, droppedColumns: table.dropped, issues, error };
}
