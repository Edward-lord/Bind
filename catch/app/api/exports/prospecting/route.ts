import { z } from "zod";
import { requirePermission } from "@/lib/auth";
import { fail, handle, ok, readJson } from "@/lib/api";
import { buildAccountsTable, buildContactsTable, splitByScope } from "@/lib/export-prospecting";
import { tableToXlsx } from "@/lib/export-crm-xlsx";
import { loadExportData, storeExport } from "@/lib/export-store";

const Body = z.object({ companyIds: z.array(z.string().uuid()).min(1, "Choisissez au moins une entreprise.").max(200, "Un export est limité à 200 entreprises.") });

// Exports Excel Accounts et Contacts des entreprises retenues. Administrateur, commercial (ses comptes) et direction.
export const POST = handle(async (req: Request) => {
  const user = await requirePermission("export_prospecting");
  const { companyIds } = Body.parse(await readJson(req, 20_000));
  const data = await loadExportData([...new Set(companyIds)]);
  const { allowed, refused } = splitByScope(data.companies, user);
  if (allowed.length === 0) return fail(403, refused ? "Ces entreprises sont rattachées à des comptes d'autres commerciaux : export refusé." : "Aucune entreprise trouvée.");

  const accounts = buildAccountsTable(data.accountsImport?.headers ?? null, data.accountsImport?.id ?? null, allowed);
  const contacts = buildContactsTable(data.contactsImport?.headers ?? null, data.contactsImport?.id ?? null, allowed, data.contacts, data.suppressions);
  const filters = { companyIds: allowed.map((c) => c.id) };
  const [a, c] = await Promise.all([
    tableToXlsx("Accounts", accounts).then((buffer) => storeExport({ kind: "accounts", buffer, userId: user.id, filters })),
    tableToXlsx("Contacts", contacts).then((buffer) => storeExport({ kind: "contacts", buffer, userId: user.id, filters })),
  ]);
  return ok({ accounts: { url: a.url, rows: accounts.rows.length }, contacts: { url: c.url, rows: contacts.rows.length }, refused, expiresInMinutes: 15 });
});
