import { describe, expect, it } from "vitest";
import type { ErrorEvent } from "@sentry/core";
import { redactText, scrubEvent } from "../lib/sentry-scrub";
import { sentryOptions } from "../sentry.options";

describe("masquage des données personnelles (Sentry)", () => {
  it("remplace les adresses e-mail", () => {
    expect(redactText("Erreur pour jeanne.fictive+crm@example.test et x@y.fr")).toBe("Erreur pour [e-mail] et [e-mail]");
  });
  it("remplace les téléphones français et internationaux", () => {
    for (const t of ["01 23 45 67 89", "0123456789", "01.23.45.67.89", "+33 1 23 45 67 89", "+34 963557868", "0033123456789"]) {
      expect(redactText(`tel ${t} ok`)).toBe("tel [téléphone] ok");
    }
  });
  it("laisse intacts SIREN, dates, versions et identifiants techniques", () => {
    for (const t of ["SIREN 123456789", "le 2026-12-21", "v1.2.3", "job 50000000-0000-0000-0000-000000000001", "1 234 caractères", "code 404"]) {
      expect(redactText(t)).toBe(t);
    }
  });

  const base = (): ErrorEvent => ({
    type: undefined,
    message: "Échec pour marie@example.test",
    user: { id: "user_1", email: "marie@example.test", username: "marie" },
    server_name: "srv-privé",
    request: {
      url: "https://app.example.test/api/crm",
      cookies: { __session: "abc" },
      data: { name: "Dupont", email: "d@example.test" },
      query_string: "email=d@example.test",
      headers: { cookie: "x=1", Authorization: "Bearer zzz", "x-forwarded-for": "1.2.3.4", "user-agent": "test", "content-type": "application/json" },
    },
    exception: { values: [{ type: "Error", value: "Contact jean@example.test injoignable (06 12 34 56 78)" }] },
    breadcrumbs: [{ message: "POST /api/contacts d@example.test", category: "http" }],
    extra: { nested: { deep: ["a@b.test"] } },
  });

  it("supprime utilisateur, cookies, corps, paramètres et en-têtes sensibles", () => {
    const e = scrubEvent(base());
    expect(e.user).toBeUndefined();
    expect(e.server_name).toBeUndefined();
    expect(e.request?.cookies).toBeUndefined();
    expect(e.request?.data).toBeUndefined();
    expect(e.request?.query_string).toBeUndefined();
    expect(Object.keys(e.request?.headers ?? {}).sort()).toEqual(["content-type", "user-agent"]);
    expect(e.request?.url).toBe("https://app.example.test/api/crm");
  });
  it("masque e-mails et téléphones dans messages, exceptions, fils d'Ariane et données annexes", () => {
    const json = JSON.stringify(scrubEvent(base()));
    expect(json).not.toMatch(/@example\.test|@b\.test/);
    expect(json).not.toMatch(/06 12 34 56 78/);
    expect(json).toContain("[e-mail]");
    expect(json).toContain("[téléphone]");
  });
  it("ne modifie pas l'événement d'origine", () => {
    const e = base();
    scrubEvent(e);
    expect(e.user?.email).toBe("marie@example.test");
  });
  it("Sentry inactif sans DSN, sans donnée personnelle par défaut", () => {
    const o = sentryOptions(undefined);
    expect(o.enabled).toBe(false);
    expect(o.sendDefaultPii).toBe(false);
    expect(o.beforeSend).toBe(scrubEvent);
    expect(sentryOptions("https://k@o.ingest.sentry.io/1").enabled).toBe(true);
  });
});
