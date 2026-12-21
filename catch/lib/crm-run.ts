// Orchestration d'un import CRM déposé par l'administrateur (P2-4). Le fichier reste en mémoire : il n'est jamais
// écrit sur disque ni conservé après l'import (le bilan et les valeurs utiles sont en base).
import { importAccounts, type AccountsReport, type ImportStore } from "./crm-accounts";
import { importContacts, type ContactsReport, type ContactsStore } from "./crm-contacts";
import { readSugarCsv } from "./crm-csv";

export const MAX_IMPORT_BYTES = 20 * 1024 * 1024;
export type ImportKind = "accounts" | "contacts";

export class ImportInputError extends Error {}

/** UTF-8 si valide, sinon Windows-1252 (exports Excel anciens). */
export function decodeCsv(buf: ArrayBuffer | Uint8Array): string {
  const bytes = buf instanceof Uint8Array ? buf : new Uint8Array(buf);
  try {
    return new TextDecoder("utf-8", { fatal: true }).decode(bytes);
  } catch {
    return new TextDecoder("windows-1252").decode(bytes);
  }
}

export async function runImport(
  store: ImportStore & ContactsStore,
  kind: ImportKind,
  file: { name: string; bytes: Uint8Array },
  importedBy: string | null,
): Promise<AccountsReport | ContactsReport> {
  if (kind !== "accounts" && kind !== "contacts") throw new ImportInputError("Type d'import inconnu : choisissez Comptes ou Contacts.");
  if (!/\.csv$/i.test(file.name)) throw new ImportInputError("Le fichier doit être un export CSV (.csv).");
  if (file.bytes.byteLength === 0) throw new ImportInputError("Le fichier est vide.");
  if (file.bytes.byteLength > MAX_IMPORT_BYTES) throw new ImportInputError("Le fichier dépasse 20 Mo : scindez l'export.");
  let table;
  try {
    table = readSugarCsv(decodeCsv(file.bytes));
  } catch (e) {
    throw new ImportInputError(e instanceof Error ? e.message : "Fichier illisible.");
  }
  const opts = { fileName: file.name.slice(0, 200), importedBy };
  try {
    return kind === "accounts" ? await importAccounts(store, table, opts) : await importContacts(store, table, opts);
  } catch (e) {
    // mapAccounts / mapContacts : le fichier n'est pas du type annoncé.
    if (e instanceof Error && /n'est pas un export/.test(e.message)) throw new ImportInputError(e.message);
    throw e;
  }
}
