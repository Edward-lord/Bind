import { describe, expect, it } from "vitest";
import { authMode, can, hasSecondFactor, mfaRequired, parseInvitationMetadata, profileFromClerkUser, ROLES, type Permission } from "../lib/access";
import { isPublicPath } from "../lib/public-paths";

describe("mode d'authentification", () => {
  it("Clerk seulement si les deux clés sont présentes", () => {
    expect(authMode({})).toBe("legacy");
    expect(authMode({ CLERK_SECRET_KEY: "sk" })).toBe("legacy");
    expect(authMode({ NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY: "pk" })).toBe("legacy");
    expect(authMode({ CLERK_SECRET_KEY: " ", NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY: "pk" })).toBe("legacy");
    expect(authMode({ CLERK_SECRET_KEY: "sk", NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY: "pk" })).toBe("clerk");
  });
});

describe("double facteur", () => {
  it("exigé par défaut, désactivable uniquement par « false »", () => {
    expect(mfaRequired(undefined)).toBe(true);
    expect(mfaRequired("")).toBe(true);
    expect(mfaRequired("0")).toBe(true);
    expect(mfaRequired("true")).toBe(true);
    expect(mfaRequired("false")).toBe(false);
    expect(mfaRequired(" FALSE ")).toBe(false);
  });
  it("second facteur vérifié seulement si l'âge est positif ou nul", () => {
    expect(hasSecondFactor(null)).toBe(false);
    expect(hasSecondFactor(undefined)).toBe(false);
    expect(hasSecondFactor([5, -1])).toBe(false);
    expect(hasSecondFactor([5, 0])).toBe(true);
    expect(hasSecondFactor([5, 12])).toBe(true);
  });
});

describe("invitation", () => {
  it("accepte un rôle connu et des divisions", () => {
    expect(parseInvitationMetadata({ role: "marketing", divisions: ["Moto", " Cargo "] })).toEqual({ role: "marketing", divisions: ["Moto", "Cargo"] });
    expect(parseInvitationMetadata({ role: "admin" })).toEqual({ role: "admin", divisions: [] });
  });
  it("refuse tout le reste", () => {
    for (const bad of [null, undefined, {}, "admin", { role: "root" }, { role: "ADMIN" }, { role: "admin", divisions: "Moto" }, { role: "admin", divisions: [""] }, { role: ["admin"] }]) {
      expect(parseInvitationMetadata(bad)).toBeNull();
    }
  });
  it("profil actif avec invitation valide", () => {
    const p = profileFromClerkUser({
      id: "user_1", first_name: "Jeanne", last_name: "Fictive",
      primary_email_address_id: "e2",
      email_addresses: [{ id: "e1", email_address: "Autre@Example.test" }, { id: "e2", email_address: "Jeanne@Example.test" }],
      public_metadata: { role: "commercial", divisions: ["Moto"] },
    });
    expect(p).toEqual({ clerk_user_id: "user_1", email: "jeanne@example.test", full_name: "Jeanne Fictive", role: "commercial", divisions: ["Moto"], active: true });
  });
  it("profil INACTIF sans invitation, même si le jeton prétend un rôle ailleurs", () => {
    const p = profileFromClerkUser({ id: "user_2", email_addresses: [{ id: "e", email_address: "x@example.test" }], public_metadata: { role: "superadmin" } });
    expect(p.active).toBe(false);
    expect(p.role).toBe("commercial");
    expect(p.divisions).toEqual([]);
    expect(profileFromClerkUser({ id: "user_3" }).active).toBe(false);
  });
  it("nom absent = vide, e-mail absent = chaîne vide", () => {
    const p = profileFromClerkUser({ id: "user_4", first_name: " ", last_name: null });
    expect(p.full_name).toBeNull();
    expect(p.email).toBe("");
  });
});

describe("droits par action (matrice du Backend Schema)", () => {
  const expected: Record<Permission, string[]> = {
    launch_collect: ["admin", "marketing"],
    review_link: ["admin", "commercial"],
    select_news: ["admin", "marketing"],
    search_client: ["admin", "marketing", "commercial"],
    write_notes: ["admin", "commercial"],
    manage_actions: ["admin", "commercial"],
    export_prospecting: ["admin", "commercial", "direction"],
    export_presentation: ["admin", "marketing"],
    manage_imports: ["admin"],
    manage_competitors: ["admin"],
    measure_precision: ["admin"],
    judge_sample: ["admin", "commercial"],
    manage_users: ["admin"],
    read_audit: ["admin", "direction"],
  };
  for (const [perm, roles] of Object.entries(expected)) {
    it(perm, () => {
      for (const r of ROLES) expect(can(r, perm as Permission)).toBe(roles.includes(r));
      expect(can(null, perm as Permission)).toBe(false);
      expect(can(undefined, perm as Permission)).toBe(false);
    });
  }
  it("le marketing et la direction ne valident jamais un lien", () => {
    expect(can("marketing", "review_link")).toBe(false);
    expect(can("direction", "review_link")).toBe(false);
  });
});

describe("chemins publics", () => {
  it("avec Clerk : connexion, invitation, refus d'accès, webhook, poste Claude", () => {
    for (const p of ["/sign-in", "/sign-in/factor-two", "/sign-up", "/sign-up/continue", "/acces-refuse", "/api/webhooks/clerk", "/api/jobs/next", "/api/jobs"]) {
      expect(isPublicPath(p, "clerk")).toBe(true);
    }
  });
  it("avec Clerk : l'ancienne authentification n'est JAMAIS publique", () => {
    for (const p of ["/login", "/forgot", "/reset", "/api/auth/login", "/api/auth/signup", "/api/auth/forgot", "/api/auth/reset"]) {
      expect(isPublicPath(p, "clerk")).toBe(false);
    }
  });
  it("avec Clerk : le reste est protégé", () => {
    for (const p of ["/", "/clients", "/api/crm", "/api/webhooks/autre", "/sign-inx", "/api/jobsx", "/api/admin/invitations"]) {
      expect(isPublicPath(p, "clerk")).toBe(false);
    }
  });
  it("sans Clerk : comportement historique inchangé", () => {
    for (const p of ["/login", "/forgot", "/reset", "/api/auth/login", "/api/jobs/next"]) expect(isPublicPath(p, "legacy")).toBe(true);
    for (const p of ["/", "/sign-in", "/api/webhooks/clerk", "/api/crm"]) expect(isPublicPath(p, "legacy")).toBe(false);
  });
});
