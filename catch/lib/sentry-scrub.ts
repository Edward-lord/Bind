// Masquage des données personnelles avant l'envoi à Sentry (TRD : « sans noms ni e-mails »).
// Règle : on n'envoie jamais d'utilisateur, de cookies, d'en-têtes d'authentification ni de corps de requête ;
// les adresses e-mail et numéros de téléphone qui subsistent dans les textes sont remplacés.
import type { ErrorEvent } from "@sentry/core";

const EMAIL = /[A-Za-z0-9._%+'-]+@[A-Za-z0-9-]+(?:\.[A-Za-z0-9-]+)+/g;
// Numéros français (0X XX XX XX XX, +33 X…, 0033…) et internationaux (+ suivi de 8 à 14 chiffres, séparateurs usuels).
const PHONE = /(?<![\w-])(?:\+|00)\d[\d .()-]{7,16}\d|(?<![\w-])0[1-9](?:[ .-]?\d{2}){4}(?![\w-])/g;

export function redactText(s: string): string {
  return s.replace(EMAIL, "[e-mail]").replace(PHONE, "[téléphone]");
}

function redactDeep(value: unknown, depth = 0): unknown {
  if (typeof value === "string") return redactText(value);
  if (depth > 8 || value === null || typeof value !== "object") return value;
  if (Array.isArray(value)) return value.map((v) => redactDeep(v, depth + 1));
  return Object.fromEntries(Object.entries(value as Record<string, unknown>).map(([k, v]) => [k, redactDeep(v, depth + 1)]));
}

const SENSITIVE_HEADERS = /^(cookie|set-cookie|authorization|x-forwarded-for|x-real-ip|x-clerk-.*|x-worker-token)$/i;

export function scrubEvent<T extends ErrorEvent>(event: T): T {
  const e = redactDeep(event) as T;
  delete e.user;
  if (e.request) {
    delete e.request.cookies;
    delete e.request.data;
    delete e.request.query_string;
    if (e.request.headers) {
      e.request.headers = Object.fromEntries(Object.entries(e.request.headers).filter(([k]) => !SENSITIVE_HEADERS.test(k)));
    }
  }
  delete e.server_name;
  return e;
}
