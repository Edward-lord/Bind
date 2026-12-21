import { clerkClient } from "@clerk/nextjs/server";
import { z } from "zod";
import { ROLES } from "@/lib/access";
import { requirePermission } from "@/lib/auth";
import { db } from "@/lib/db";
import { env } from "@/lib/env";
import { handle, ok, readJson } from "@/lib/api";

const Body = z.object({
  email: z.email().max(200),
  role: z.enum(ROLES),
  divisions: z.array(z.string().trim().min(1).max(40)).max(10).default([]),
});

// Invitation d'un utilisateur (administrateur seulement). Le rôle voyage en métadonnées publiques de l'invitation,
// lues par le webhook user.created ; sans elles, le profil est créé inactif.
export const POST = handle(async (req: Request) => {
  const admin = await requirePermission("manage_users");
  const body = Body.parse(await readJson(req, 10_000));
  const client = await clerkClient();
  await client.invitations.createInvitation({
    emailAddress: body.email.toLowerCase(),
    publicMetadata: { role: body.role, divisions: body.divisions },
    redirectUrl: `${env("APP_URL") ?? ""}/sign-up`,
    ignoreExisting: false,
  });
  await db().from("audit_log").insert({ actor_id: admin.id, event: "user.invited", entity_type: "profile", details: { role: body.role } });
  return ok({ invited: true });
});
