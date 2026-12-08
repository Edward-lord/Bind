import { handle, ok } from "@/lib/api";
import { requireUser } from "@/lib/auth";
import { randomToken, sha256Hex } from "@/lib/crypto";
import { setSetting } from "@/lib/settings";

/** Génère (ou régénère) le jeton du poste Claude. Il n'est affiché qu'une fois ; seul son hash est stocké. */
export const POST = handle(async () => {
  const user = await requireUser();
  const token = `catw_${randomToken(32)}`;
  await setSetting("worker_token_hash", await sha256Hex(token));
  await setSetting("worker_token_meta", { created_at: new Date().toISOString(), by: user.email });
  return ok({ token });
});
