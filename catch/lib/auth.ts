import "server-only";
import { auth } from "@clerk/nextjs/server";
import { cookies } from "next/headers";
import { authMode, can, hasSecondFactor, mfaRequired, ROLES, type Permission, type Role } from "./access";
import { db } from "./db";
import { env } from "./env";
import { SESSION_COOKIE, verifySession } from "./session";

/** `id` : identifiant du profil (Clerk) ou de l'ancien compte (mode transitoire). */
export type User = { id: string; email: string; name: string | null; role?: Role; divisions?: string[] };

export type AuthState =
  | { kind: "ok"; user: User }
  | { kind: "anonymous" }
  | { kind: "no_profile" } // connecté à Clerk mais sans profil actif : pas d'invitation, ou compte désactivé
  | { kind: "mfa_required" }; // double facteur non vérifié dans cette session

export function currentAuthMode() {
  return authMode({ CLERK_SECRET_KEY: env("CLERK_SECRET_KEY"), NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY: env("NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY") });
}

async function legacyUser(): Promise<User | null> {
  const secret = env("SESSION_SECRET");
  if (!secret) return null;
  const token = (await cookies()).get(SESSION_COOKIE)?.value;
  const id = await verifySession(token, secret);
  if (!id) return null;
  const { data } = await db().from("users").select("id,email,name").eq("id", id).maybeSingle();
  return (data as User) ?? null;
}

export async function resolveAuth(): Promise<AuthState> {
  if (currentAuthMode() === "legacy") {
    const u = await legacyUser();
    return u ? { kind: "ok", user: u } : { kind: "anonymous" };
  }
  const a = await auth();
  if (!a.userId) return { kind: "anonymous" };
  if (mfaRequired(env("REQUIRE_MFA")) && !hasSecondFactor(a.factorVerificationAge)) return { kind: "mfa_required" };
  const { data } = await db()
    .from("profiles")
    .select("id,email,full_name,role,divisions")
    .eq("clerk_user_id", a.userId)
    .eq("active", true)
    .maybeSingle();
  const row = data as { id: string; email: string; full_name: string | null; role: string; divisions: string[] } | null;
  if (!row || !(ROLES as readonly string[]).includes(row.role)) return { kind: "no_profile" };
  return { kind: "ok", user: { id: row.id, email: row.email, name: row.full_name, role: row.role as Role, divisions: row.divisions } };
}

export async function currentUser(): Promise<User | null> {
  const s = await resolveAuth();
  return s.kind === "ok" ? s.user : null;
}

export async function requireUser(): Promise<User> {
  const s = await resolveAuth();
  if (s.kind === "ok") return s.user;
  if (s.kind === "no_profile") throw new HttpError(403, "Accès refusé : votre compte n'a pas été activé par un administrateur.");
  if (s.kind === "mfa_required") throw new HttpError(403, "Double facteur requis : activez-le puis reconnectez-vous.");
  throw new HttpError(401, "Session expirée : reconnectez-vous.");
}

/** Vérifie une action de la matrice des droits. Sans Clerk (transitoire), les comptes historiques n'ont pas de rôle : refus. */
export async function requirePermission(permission: Permission): Promise<User> {
  const user = await requireUser();
  if (!can(user.role, permission)) throw new HttpError(403, "Accès refusé : votre rôle ne permet pas cette action.");
  return user;
}

export class HttpError extends Error {
  constructor(public status: number, message: string) {
    super(message);
  }
}
