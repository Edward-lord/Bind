import { NextResponse } from "next/server";
import { db } from "@/lib/db";
import { handle, fail, readJson, rateLimit, clientIp } from "@/lib/api";
import { verifyPassword } from "@/lib/password";
import { withSession } from "@/lib/session-cookie";

const slow = () => new Promise((r) => setTimeout(r, 800));

export const POST = handle(async (req: Request) => {
  if (!rateLimit(`login:${clientIp(req)}`, 20, 15 * 60_000)) return fail(429, "Trop de tentatives. Réessayez dans quelques minutes.");
  const { email, password } = await readJson<{ email?: string; password?: string }>(req, 10_000);
  const e = String(email ?? "").trim().toLowerCase();
  const { data } = await db().from("users").select("id,password_hash").eq("email", e).maybeSingle();
  const u = data as { id: string; password_hash: string } | null;
  if (!u || !(await verifyPassword(String(password ?? ""), u.password_hash))) {
    await slow(); // ralentit les échecs de connexion
    return fail(401, "E-mail ou mot de passe incorrect.");
  }
  await db().from("users").update({ last_login_at: new Date().toISOString() }).eq("id", u.id);
  return withSession(NextResponse.json({ ok: true }), u.id);
});
