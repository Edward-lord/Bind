import { db, must } from "@/lib/db";
import { handle, ok, fail } from "@/lib/api";
import { requireUser } from "@/lib/auth";
import { parseCrmFile, CrmFormatError } from "@/lib/crm";
import { recomputeTargets } from "@/lib/targets-db";
import { normName } from "@/lib/normalize";

export const maxDuration = 60;
export const dynamic = "force-dynamic";

export const GET = handle(async () => {
  await requireUser();
  const count = async (s?: string) => {
    let q = db().from("cat_accounts").select("id", { count: "exact", head: true });
    if (s) q = q.eq("cat_status", s);
    return (await q).count ?? 0;
  };
  const [total, client, prospect, perdu, qualifier, contacts, last] = await Promise.all([
    count(), count("client"), count("prospect_en_cours"), count("perdu"), count("a_qualifier"),
    db().from("cat_contacts").select("id", { count: "exact", head: true }),
    db().from("settings").select("value").eq("key", "crm_last_import").maybeSingle(),
  ]);
  return ok({ total, client, prospect_en_cours: prospect, perdu, a_qualifier: qualifier, contacts: contacts.count ?? 0, last_import: (last.data as { value: unknown } | null)?.value ?? null });
});

/** Import d'un export SugarCRM : remplace les comptes et contacts précédents. */
export const POST = handle(async (req: Request) => {
  await requireUser();
  const form = await req.formData();
  const file = form.get("file");
  if (!(file instanceof File)) return fail(400, "Aucun fichier reçu.");
  if (file.size > 15 * 1024 * 1024) return fail(413, "Fichier trop volumineux (15 Mo maximum).");
  let parsed;
  try {
    parsed = await parseCrmFile(file.name, await file.arrayBuffer());
  } catch (e) {
    if (e instanceof CrmFormatError) return fail(422, e.message);
    throw e;
  }
  if (!parsed.accounts.length) return fail(422, "Aucun compte trouvé dans le fichier (colonne « Name » vide ?).");
  must(await db().from("cat_contacts").delete().neq("id", "00000000-0000-0000-0000-000000000000"), "contacts");
  must(await db().from("cat_accounts").delete().neq("id", "00000000-0000-0000-0000-000000000000"), "comptes");
  const idByNorm = new Map<string, string>();
  for (let i = 0; i < parsed.accounts.length; i += 500) {
    const rows = must(await db().from("cat_accounts").insert(parsed.accounts.slice(i, i + 500)).select("id,name_norm"), "comptes") as { id: string; name_norm: string }[];
    for (const r of rows) idByNorm.set(r.name_norm, r.id);
  }

  const contacts = parsed.contacts.map((c) => ({ ...c, account_id: idByNorm.get(normName(c.account_name)) ?? null }));
  for (let i = 0; i < contacts.length; i += 500) must(await db().from("cat_contacts").insert(contacts.slice(i, i + 500)), "contacts");
  const summary = { at: new Date().toISOString(), file: file.name.slice(0, 120), accounts: parsed.accounts.length, contacts: contacts.length, sheets: parsed.sheets, warnings: parsed.warnings };
  await db().from("settings").upsert({ key: "crm_last_import", value: summary, updated_at: summary.at });
  await recomputeTargets();
  return ok(summary);
});
