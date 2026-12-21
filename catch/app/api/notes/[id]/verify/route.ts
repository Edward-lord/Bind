import { z } from "zod";
import { requirePermission } from "@/lib/auth";
import { fail, handle, ok, readJson } from "@/lib/api";
import { NoteError, setNoteVerified } from "@/lib/notes";
import { supabaseNoteStore } from "@/lib/notes-store";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

// Certifier une note, ou retirer sa certification (auteur ou administrateur).
export const POST = handle(async (req: Request, ctx: { params: Promise<{ id: string }> }) => {
  const user = await requirePermission("write_notes");
  const { id } = await ctx.params;
  if (!UUID.test(id)) return fail(400, "Identifiant invalide.");
  const { verified } = z.object({ verified: z.boolean() }).parse(await readJson(req, 1_000));
  try {
    return ok(await setNoteVerified(supabaseNoteStore(), user, id, verified));
  } catch (e) {
    if (e instanceof NoteError) return fail(e.status, e.message);
    throw e;
  }
});
