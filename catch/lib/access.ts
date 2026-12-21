// Logique d'accès pure (sans Clerk ni base) : rôles, invitation, double facteur, droits par action.
// Les droits ci-dessous reprennent la matrice du Backend Schema ; la RLS reste la garantie côté base.
import { z } from "zod";

export const ROLES = ["admin", "marketing", "commercial", "direction"] as const;
export type Role = (typeof ROLES)[number];

export type AuthMode = "clerk" | "legacy";

/** Clerk est actif dès que ses deux clés sont définies ; sinon l'ancienne authentification (transitoire, retirée en phase 2). */
export function authMode(e: { CLERK_SECRET_KEY?: string; NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY?: string }): AuthMode {
  return e.CLERK_SECRET_KEY?.trim() && e.NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY?.trim() ? "clerk" : "legacy";
}

/** Le double facteur est exigé, sauf si REQUIRE_MFA vaut explicitement « false » (développement local). */
export function mfaRequired(value: string | undefined): boolean {
  return (value ?? "").trim().toLowerCase() !== "false";
}

/** `factorVerificationAge` de Clerk : [premier facteur, second facteur] en minutes, -1 = non vérifié. */
export function hasSecondFactor(fva: readonly [number, number] | null | undefined): boolean {
  return !!fva && fva[1] >= 0;
}

const invitationMetadata = z.object({
  role: z.enum(ROLES),
  divisions: z.array(z.string().trim().min(1).max(40)).max(10).default([]),
});
export type InvitationMetadata = z.infer<typeof invitationMetadata>;

/** Métadonnées posées par l'administrateur sur l'invitation Clerk ; absentes ou invalides = pas d'invitation. */
export function parseInvitationMetadata(meta: unknown): InvitationMetadata | null {
  const r = invitationMetadata.safeParse(meta);
  return r.success ? r.data : null;
}

export type ClerkUserLike = {
  id: string;
  first_name?: string | null;
  last_name?: string | null;
  primary_email_address_id?: string | null;
  email_addresses?: { id: string; email_address: string }[] | null;
  public_metadata?: unknown;
};

export type ProfileRow = { clerk_user_id: string; email: string; full_name: string | null; role: Role; divisions: string[]; active: boolean };

/**
 * Profil créé à l'arrivée d'un utilisateur Clerk. Sans métadonnées d'invitation valides, le profil est créé
 * **inactif** (rôle le moins privilégié) : l'accès reste refusé tant qu'un administrateur ne l'active pas.
 */
export function profileFromClerkUser(u: ClerkUserLike): ProfileRow {
  const emails = u.email_addresses ?? [];
  const primary = emails.find((e) => e.id === u.primary_email_address_id) ?? emails[0];
  const invited = parseInvitationMetadata(u.public_metadata);
  const name = [u.first_name, u.last_name].map((s) => (s ?? "").trim()).filter(Boolean).join(" ");
  return {
    clerk_user_id: u.id,
    email: (primary?.email_address ?? "").trim().toLowerCase(),
    full_name: name || null,
    role: invited?.role ?? "commercial",
    divisions: invited?.divisions ?? [],
    active: invited !== null,
  };
}

export type Permission =
  | "launch_collect"
  | "review_link"
  | "select_news"
  | "search_client"
  | "write_notes"
  | "manage_actions"
  | "export_prospecting"
  | "export_presentation"
  | "manage_imports"
  | "manage_competitors"
  | "measure_precision"
  | "judge_sample"
  | "manage_users"
  | "read_audit";

const MATRIX: Record<Permission, readonly Role[]> = {
  launch_collect: ["admin", "marketing"],
  review_link: ["admin", "commercial"],
  select_news: ["admin", "marketing"],
  search_client: ["admin", "marketing", "commercial"],
  write_notes: ["admin", "commercial"],
  manage_actions: ["admin", "commercial"],
  export_prospecting: ["admin", "commercial", "direction"],
  export_presentation: ["admin", "marketing"],
  manage_imports: ["admin"],
  manage_competitors: ["admin"],
  measure_precision: ["admin"],
  judge_sample: ["admin", "commercial"],
  manage_users: ["admin"],
  read_audit: ["admin", "direction"],
};

export function can(role: Role | null | undefined, permission: Permission): boolean {
  return !!role && MATRIX[permission].includes(role);
}
