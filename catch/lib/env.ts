// Lecture centralisée des variables d'environnement. Aucune valeur n'est jamais renvoyée au navigateur :
// seules les fonctions `envStatus` exposent « configurée / manquante ».
import "server-only";

export const ENV_KEYS = [
  "SUPABASE_URL",
  "SUPABASE_SERVICE_ROLE_KEY",
  "SESSION_SECRET",
  "APP_PASSWORD",
  "ALLOWED_EMAIL_DOMAINS",
  "APP_URL",
  "WORKER_TOKEN",
  "RESEND_API_KEY",
  "MAIL_FROM",
  "BRAVE_API_KEY",
  "FIRECRAWL_API_KEY",
  "ANTHROPIC_API_KEY",
  "MONTHLY_BUDGET_EUR",
  "CLERK_SECRET_KEY",
  "NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY",
  "CLERK_WEBHOOK_SIGNING_SECRET",
  "SUPABASE_ANON_KEY",
  "REQUIRE_MFA",
] as const;
export type EnvKey = (typeof ENV_KEYS)[number];

export const REQUIRED_KEYS: EnvKey[] = ["SUPABASE_URL", "SUPABASE_SERVICE_ROLE_KEY", "SESSION_SECRET", "APP_PASSWORD"];

export function env(key: EnvKey): string | undefined {
  const v = process.env[key];
  return v && v.trim() ? v.trim() : undefined;
}

export function requireEnv(key: EnvKey): string {
  const v = env(key);
  if (!v) throw new MissingEnvError(key);
  return v;
}

export class MissingEnvError extends Error {
  constructor(public key: string) {
    super(`Configuration incomplète : la variable ${key} est manquante. Ajoutez-la dans Vercel (Settings → Environment Variables).`);
  }
}

export function envStatus(): { key: EnvKey; configured: boolean; required: boolean }[] {
  return ENV_KEYS.map((key) => ({ key, configured: !!env(key), required: REQUIRED_KEYS.includes(key) }));
}

export function mailConfigured(): boolean {
  return !!env("RESEND_API_KEY") && !!env("MAIL_FROM");
}
