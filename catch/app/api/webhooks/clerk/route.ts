import { verifyWebhook } from "@clerk/nextjs/webhooks";
import type { NextRequest } from "next/server";
import { db } from "@/lib/db";
import { profileFromClerkUser, type ClerkUserLike } from "@/lib/access";
import { fail, ok } from "@/lib/api";

// Webhook Clerk : synchronise `profiles`. La signature Svix est vérifiée avant tout traitement.
// user.created : profil actif seulement avec des métadonnées d'invitation valides (sinon inactif).
// user.updated : met à jour e-mail et nom, jamais le rôle (géré dans l'application). user.deleted : désactive (les FK d'audit restent).
export async function POST(req: NextRequest) {
  let evt;
  try {
    evt = await verifyWebhook(req);
  } catch {
    return fail(400, "Signature du webhook invalide.");
  }
  const supa = db();
  if (evt.type === "user.created" || evt.type === "user.updated") {
    const row = profileFromClerkUser(evt.data as unknown as ClerkUserLike);
    const existing = await supa.from("profiles").select("id").eq("clerk_user_id", row.clerk_user_id).maybeSingle();
    if (existing.error) return fail(500, "Lecture du profil impossible.");
    if (existing.data) {
      const { error } = await supa.from("profiles").update({ email: row.email, full_name: row.full_name }).eq("clerk_user_id", row.clerk_user_id);
      if (error) return fail(500, "Mise à jour du profil impossible.");
    } else {
      const { error } = await supa.from("profiles").insert(row);
      if (error) return fail(500, "Création du profil impossible.");
      await supa.from("audit_log").insert({ event: row.active ? "profile.created" : "profile.created_inactive", entity_type: "profile", details: { role: row.role } });
    }
  } else if (evt.type === "user.deleted") {
    const id = (evt.data as { id?: string }).id;
    if (id) {
      const { error } = await supa.from("profiles").update({ active: false }).eq("clerk_user_id", id);
      if (error) return fail(500, "Désactivation du profil impossible.");
      await supa.from("audit_log").insert({ event: "profile.deactivated", entity_type: "profile", details: {} });
    }
  }
  return ok({ received: true });
}
