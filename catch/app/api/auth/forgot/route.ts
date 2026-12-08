import { db } from "@/lib/db";
import { env, mailConfigured } from "@/lib/env";
import { handle, ok, fail, readJson, rateLimit, clientIp } from "@/lib/api";
import { randomToken, sha256Hex } from "@/lib/crypto";
import { sendMail } from "@/lib/mail";

export const POST = handle(async (req: Request) => {
  if (!mailConfigured()) return fail(503, "L'envoi d'e-mails n'est pas configuré (RESEND_API_KEY et MAIL_FROM). Demandez à un administrateur de réinitialiser votre mot de passe.", { mailConfigured: false });
  if (!rateLimit(`forgot:${clientIp(req)}`, 5, 60 * 60_000)) return fail(429, "Trop de demandes. Réessayez plus tard.");
  const { email } = await readJson<{ email?: string }>(req, 5_000);
  const e = String(email ?? "").trim().toLowerCase();
  const { data } = await db().from("users").select("id").eq("email", e).maybeSingle();
  if (data) {
    const token = randomToken(32);
    await db().from("password_resets").insert({ user_id: (data as { id: string }).id, token_hash: await sha256Hex(token), expires_at: new Date(Date.now() + 3600_000).toISOString() });
    const base = env("APP_URL") ?? new URL(req.url).origin;
    const link = `${base.replace(/\/$/, "")}/reset?token=${encodeURIComponent(token)}`;
    try {
      await sendMail(e, "CATch — réinitialisation du mot de passe",
        `<p>Bonjour,</p><p>Pour choisir un nouveau mot de passe CATch, ouvrez ce lien (valable 1 heure, utilisable une seule fois) :</p><p><a href="${link}">${link}</a></p><p>Si vous n'êtes pas à l'origine de cette demande, ignorez ce message.</p><p>— Groupe CAT</p>`,
        `Pour choisir un nouveau mot de passe CATch, ouvrez ce lien (valable 1 heure) : ${link}`);
    } catch (err) {
      console.error(err);
    }
  }
  // Réponse identique, que le compte existe ou non.
  return ok({ ok: true, message: "Si un compte existe pour cette adresse, un e-mail vient d'être envoyé." });
});
