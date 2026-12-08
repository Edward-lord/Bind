import { NextResponse } from "next/server";
import { db } from "@/lib/db";
import { env } from "@/lib/env";
import { handle, fail, readJson, rateLimit, clientIp } from "@/lib/api";
import { hashPassword, MIN_PASSWORD, signupAllowed, validateEmail } from "@/lib/password";
import { withSession } from "@/lib/session-cookie";

export const POST = handle(async (req: Request) => {
  if (!rateLimit(`signup:${clientIp(req)}`, 10, 60 * 60_000)) return fail(429, "Trop de tentatives. Réessayez plus tard.");
  const body = await readJson<{ email?: string; password?: string; name?: string; code?: string }>(req, 10_000);
  const email = String(body.email ?? "").trim().toLowerCase();
  const password = String(body.password ?? "");
  if (!validateEmail(email)) return fail(400, "Adresse e-mail invalide.");
  if (password.length < MIN_PASSWORD) return fail(400, `Le mot de passe doit contenir au moins ${MIN_PASSWORD} caractères.`);
  if (!env("APP_PASSWORD") && !env("ALLOWED_EMAIL_DOMAINS")) return fail(503, "Création de compte indisponible : APP_PASSWORD n'est pas configuré.");
  if (!signupAllowed(email, body.code, env("APP_PASSWORD"), env("ALLOWED_EMAIL_DOMAINS"))) {
    await new Promise((r) => setTimeout(r, 800));
    return fail(403, "Code d'accès équipe incorrect (ou domaine d'e-mail non autorisé).");
  }
  const { data: exists } = await db().from("users").select("id").eq("email", email).maybeSingle();
  if (exists) return fail(409, "Un compte existe déjà avec cette adresse. Connectez-vous ou utilisez « Mot de passe oublié ».");
  const { data, error } = await db().from("users").insert({ email, name: String(body.name ?? "").trim().slice(0, 80) || null, password_hash: await hashPassword(password) }).select("id").single();
  if (error) return fail(500, "Création du compte impossible : " + error.message);
  return withSession(NextResponse.json({ ok: true }), (data as { id: string }).id);
});
