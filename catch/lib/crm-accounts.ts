// Import des comptes SugarCRM (P2-2) : transformation pure, puis écriture idempotente par crm_id.
// Règles : « le champ introuvable reste vide » ; un réimport met à jour par crm_id, il ne crée jamais de doublon.
import { findColumn, type SugarTable } from "./crm-csv";

export type AccountRow = {
  crm_id: string;
  name: string;
  siren: string | null;
  account_type: string | null;
  industry: string | null;
  raw_values: string[];
};

/** Entrée du bilan : un rejet retire la ligne de l'import ; un avertissement garde la ligne mais vide un champ. */
export type ImportIssue = { niveau: "rejet" | "avertissement"; ligne: number; id?: string; champ?: string; motif: string };

export type AccountsMapping = {
  accounts: AccountRow[];
  issues: ImportIssue[];
  rowsTotal: number;
};

export const ACCOUNT_ALIASES = {
  id: ["id", "account id"],
  name: ["name", "nom", "account name", "nom du compte"],
  siren: ["siren", "siren number", "n siren"],
  type: ["account type", "type", "type de compte"],
  industry: ["industry", "secteur", "secteur d activite"],
};

/** Contrôle de Luhn : un SIREN valide en est un. */
export function isValidSiren(s: string): boolean {
  if (!/^\d{9}$/.test(s)) return false;
  let sum = 0;
  for (let i = 0; i < 9; i++) {
    let d = Number(s[8 - i]);
    if (i % 2 === 1) { d *= 2; if (d > 9) d -= 9; }
    sum += d;
  }
  return sum % 10 === 0;
}

const orNull = (v: string | undefined) => (v && v.trim() ? v.trim() : null);

export function mapAccounts(table: SugarTable): AccountsMapping {
  const col = Object.fromEntries(Object.entries(ACCOUNT_ALIASES).map(([k, a]) => [k, findColumn(table.headers, a)])) as Record<keyof typeof ACCOUNT_ALIASES, number>;
  if (col.id < 0 || col.name < 0) {
    throw new Error("Ce fichier n'est pas un export de comptes : colonnes « ID » et « Name » introuvables.");
  }
  const issues: ImportIssue[] = [];
  const accounts: AccountRow[] = [];
  const seen = new Map<string, number>();

  table.rows.forEach((r, i) => {
    const ligne = i + 2; // la ligne 1 porte les en-têtes
    const id = (r[col.id] ?? "").trim();
    const name = (r[col.name] ?? "").trim();
    if (!id) return void issues.push({ niveau: "rejet", ligne, motif: "Identifiant CRM manquant." });
    if (!name) return void issues.push({ niveau: "rejet", ligne, id, motif: "Nom du compte manquant." });
    const first = seen.get(id);
    if (first !== undefined) {
      return void issues.push({ niveau: "rejet", ligne, id, motif: `Identifiant déjà présent à la ligne ${first} du fichier.` });
    }
    seen.set(id, ligne);

    let siren: string | null = null;
    if (col.siren >= 0) {
      const raw = (r[col.siren] ?? "").replace(/[\s.]/g, "");
      if (raw) {
        if (isValidSiren(raw)) siren = raw;
        else issues.push({ niveau: "avertissement", ligne, id, champ: "SIREN", motif: "SIREN invalide : le champ reste vide." });
      }
    }
    accounts.push({
      crm_id: id,
      name,
      siren,
      account_type: col.type >= 0 ? orNull(r[col.type]) : null,
      industry: col.industry >= 0 ? orNull(r[col.industry]) : null,
      raw_values: r,
    });
  });
  return { accounts, issues, rowsTotal: table.rows.length };
}

// --- Écriture ---------------------------------------------------------------------------------------------------

export interface ImportStore {
  createImport(row: { kind: "accounts" | "contacts"; file_name: string; headers: string[]; imported_by: string | null; rows_total: number }): Promise<string>;
  /** Parmi `crmIds`, ceux qui existent déjà. */
  existingAccountIds(crmIds: string[]): Promise<Set<string>>;
  upsertAccounts(rows: (AccountRow & { import_id: string })[]): Promise<void>;
  finishImport(id: string, patch: { status: "done" | "partial" | "failed"; rows_matched: number; rows_rejected: number; rejects: ImportIssue[] }): Promise<void>;
}

export type AccountsReport = {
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

export async function importAccounts(
  store: ImportStore,
  table: SugarTable,
  opts: { fileName: string; importedBy: string | null },
): Promise<AccountsReport> {
  const { accounts, issues, rowsTotal } = mapAccounts(table);
  const importId = await store.createImport({ kind: "accounts", file_name: opts.fileName, headers: table.headers, imported_by: opts.importedBy, rows_total: rowsTotal });
  let created = 0, matched = 0, error: string | undefined;
  let done = 0;
  try {
    for (let i = 0; i < accounts.length; i += BATCH) {
      const batch = accounts.slice(i, i + BATCH);
      const existing = await store.existingAccountIds(batch.map((a) => a.crm_id));
      await store.upsertAccounts(batch.map((a) => ({ ...a, import_id: importId })));
      matched += existing.size;
      created += batch.length - existing.size;
      done += batch.length;
    }
  } catch (e) {
    error = e instanceof Error ? e.message : String(e);
  }
  const rejected = issues.filter((x) => x.niveau === "rejet").length;
  const status = error ? (done > 0 ? "partial" : "failed") : "done";
  await store.finishImport(importId, { status, rows_matched: matched, rows_rejected: rejected, rejects: issues });
  return {
    importId, status, total: rowsTotal, created, matched, rejected,
    warnings: issues.length - rejected, ignoredTrailing: table.ignoredTrailing, droppedColumns: table.dropped, issues, error,
  };
}
