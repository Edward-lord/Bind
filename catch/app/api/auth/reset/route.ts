import { NextResponse } from "next/server";
import { db } from "@/lib/db";
import { handle, fail, readJson, rateLimit, clientIp } from "@/lib/api";
import { sha256Hex } from "@/lib/crypto";
import { hashPassword, MIN_PASSWORD } from "@/lib/password";
import { withSession } from "@/lib/session-cookie";

export const POST = handle(async (req: Request) => {
  if (!rateLimit(`reset:${clientIp(req)}`, 10, 60 * 60_000)) return fail(429, "Trop de tentatives.");
  const { token, password } = await readJson<{ token?: string; password?: string }>(req, 10_000);
  if (String(password ?? "").length < MIN_PASSWORD) return fail(400, `Le mot de passe doit contenir au moins ${MIN_PASSWORD} caractères.`);
  const hash = await sha256Hex(String(token ?? ""));
  const { data } = await db().from("password_resets").select("id,user_id,expires_at,used_at").eq("token_hash", hash).maybeSingle();
  const r = data as { id: string; user_id: string; expires_at: string; used_at: string | null } | null;
  if (!r || r.used_at || new Date(r.expires_at) < new Date()) return fail(400, "Lien invalide ou expiré. Refaites une demande de réinitialisation.");
  const { data: used } = await db().from("password_resets").update({ used_at: new Date().toISOString() }).eq("id", r.id).is("used_at", null).select("id");
  if (!used?.length) return fail(400, "Lien déjà utilisé.");
  await db().from("users").update({ password_hash: await hashPassword(String(password)) }).eq("id", r.user_id);
  return withSession(NextResponse.json({ ok: true }), r.user_id);
});
