import { requirePermission } from "@/lib/auth";
import { fail, handle, ok, readJson } from "@/lib/api";
import { NoteError, NoteInput, addNote } from "@/lib/notes";
import { supabaseNoteStore } from "@/lib/notes-store";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

// Ajouter une information interne à la fiche (administrateur et commercial).
export const POST = handle(async (req: Request, ctx: { params: Promise<{ id: string }> }) => {
  const user = await requirePermission("write_notes");
  const { id } = await ctx.params;
  if (!UUID.test(id)) return fail(400, "Identifiant invalide.");
  const input = NoteInput.parse(await readJson(req, 10_000));
  try {
    return ok(await addNote(supabaseNoteStore(), user.id, id, input), { status: 201 });
  } catch (e) {
    if (e instanceof NoteError) return fail(e.status, e.message);
    throw e;
  }
});
