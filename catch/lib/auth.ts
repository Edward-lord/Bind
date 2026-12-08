import "server-only";
import { cookies } from "next/headers";
import { db } from "./db";
import { env } from "./env";
import { SESSION_COOKIE, verifySession } from "./session";

export type User = { id: string; email: string; name: string | null };

export async function currentUser(): Promise<User | null> {
  const secret = env("SESSION_SECRET");
  if (!secret) return null;
  const token = (await cookies()).get(SESSION_COOKIE)?.value;
  const id = await verifySession(token, secret);
  if (!id) return null;
  const { data } = await db().from("users").select("id,email,name").eq("id", id).maybeSingle();
  return (data as User) ?? null;
}

export async function requireUser(): Promise<User> {
  const u = await currentUser();
  if (!u) throw new HttpError(401, "Session expirée : reconnectez-vous.");
  return u;
}

export class HttpError extends Error {
  constructor(public status: number, message: string) {
    super(message);
  }
}
