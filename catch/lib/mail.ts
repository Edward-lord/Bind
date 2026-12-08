import "server-only";
import { env, mailConfigured } from "./env";

/** Envoi d'e-mail via l'API Resend (sans SDK). Renvoie false si l'envoi n'est pas configuré. */
export async function sendMail(to: string, subject: string, html: string, text: string): Promise<boolean> {
  if (!mailConfigured()) return false;
  const res = await fetch("https://api.resend.com/emails", {
    method: "POST",
    headers: { Authorization: `Bearer ${env("RESEND_API_KEY")}`, "Content-Type": "application/json" },
    body: JSON.stringify({ from: env("MAIL_FROM"), to: [to], subject, html, text }),
    signal: AbortSignal.timeout(10000),
  });
  if (!res.ok) throw new Error(`Envoi d'e-mail impossible (Resend HTTP ${res.status}).`);
  return true;
}
