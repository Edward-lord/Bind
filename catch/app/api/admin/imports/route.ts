import { requirePermission } from "@/lib/auth";
import { db, must } from "@/lib/db";
import { fail, handle, ok } from "@/lib/api";
import { supabaseImportStore } from "@/lib/crm-store";
import { ImportInputError, MAX_IMPORT_BYTES, runImport, type ImportKind } from "@/lib/crm-run";

export const maxDuration = 300;

// Historique des imports (administrateur seulement).
export const GET = handle(async () => {
  await requirePermission("manage_imports");
  const rows = must(
    await db().from("imports").select("id, created_at, kind, file_name, rows_total, rows_matched, rows_rejected, status").order("created_at", { ascending: false }).limit(30),
    "les imports",
  );
  return ok({ imports: rows });
});

// Dépôt d'un export CSV (comptes ou contacts).
export const POST = handle(async (req: Request) => {
  const admin = await requirePermission("manage_imports");
  const declared = Number(req.headers.get("content-length") ?? 0);
  if (declared > MAX_IMPORT_BYTES + 100_000) return fail(413, "Le fichier dépasse 20 Mo : scindez l'export.");
  const form = await req.formData();
  const file = form.get("file");
  if (!(file instanceof File)) return fail(400, "Aucun fichier reçu.");
  try {
    const report = await runImport(supabaseImportStore(), String(form.get("kind")) as ImportKind, { name: file.name, bytes: new Uint8Array(await file.arrayBuffer()) }, admin.id);
    await db().from("audit_log").insert({
      actor_id: admin.id, event: "crm.imported", entity_type: "import", entity_id: report.importId,
      details: { kind: form.get("kind"), status: report.status, total: report.total, created: report.created, matched: report.matched, rejected: report.rejected },
    });
    return ok(report);
  } catch (e) {
    if (e instanceof ImportInputError) return fail(400, e.message);
    throw e;
  }
});
