import { scrubEvent } from "./lib/sentry-scrub";

/** Options communes (client, serveur, edge). Sans DSN, Sentry reste inactif. Aucune donnée personnelle par défaut. */
export function sentryOptions(dsn: string | undefined) {
  return {
    dsn,
    enabled: !!dsn,
    environment: process.env.VERCEL_ENV ?? process.env.NODE_ENV,
    sendDefaultPii: false,
    tracesSampleRate: 0.1,
    beforeSend: scrubEvent,
  };
}
