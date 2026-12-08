import { describe, it, expect } from "vitest";
import { normName, matchNames, bestMatch, textNamesCompany, isUnidentified } from "@/lib/normalize";
import { computeCatStatus, buildImport, parseCsv, CrmFormatError } from "@/lib/crm";
import { signSession, verifySession } from "@/lib/session";
import { hashPassword, verifyPassword, signupAllowed } from "@/lib/password";
import { workerTokenMatches } from "@/lib/worker-auth";
import { sha256Hex } from "@/lib/crypto";
import { orderedRoles } from "@/lib/roles";
import { matchSegments, bestSegment } from "@/lib/segments";

describe("normalisation des noms", () => {
  it("retire formes juridiques, accents et ponctuation", () => {
    expect(normName("Renault S.A.S.")).toBe(normName("RENAULT"));
    expect(normName("Société Générale de Transport SA")).toBe(normName("societe generale de transport"));
  });
  it("rapproche exact / approximatif", () => {
    expect(matchNames("Groupe Renault", "Renault")).toBe("exact");
    expect(matchNames("Renault Trucks", "Renault")).toBe("approx");
    expect(matchNames("Iveco", "Volvo")).toBeNull();
    expect(bestMatch("Renault", [{ n: "Renault Trucks" }, { n: "RENAULT SAS" }], (x) => x.n)?.kind).toBe("exact");
  });
  it("détecte un nom en mots entiers", () => {
    expect(textNamesCompany("Accord avec MAN Truck", "MAN")).toBe(true);
    expect(textNamesCompany("Le manager a parlé", "MAN")).toBe(false);
    expect(isUnidentified("Client non identifié")).toBe(true);
  });
});

describe("statut CAT (CRM)", () => {
  const now = new Date("2026-06-01");
  it("applique les règles", () => {
    expect(computeCatStatus({ activeContract: true, now })).toBe("client");
    expect(computeCatStatus({ lastWonDate: new Date("2024-01-01"), now })).toBe("client");
    expect(computeCatStatus({ lastWonDate: new Date("2021-01-01"), now })).toBe("a_qualifier");
    expect(computeCatStatus({ type: "Customer", now })).toBe("client");
    expect(computeCatStatus({ prospectStatus: "7 - Signed", now })).toBe("client");
    expect(computeCatStatus({ prospectStatus: "3 - Proposal", now })).toBe("prospect_en_cours");
    expect(computeCatStatus({ prospectStatus: "9 - Lost", now })).toBe("perdu");
    expect(computeCatStatus({ closed: true, now })).toBe("perdu");
  });
  it("importe un export « comptes seuls » (une seule feuille, CSV ;)", () => {
    const rows = parseCsv('﻿Name;Type;Prospect Status;Billing City\n"Renault SAS";Customer;;Boulogne\nIveco;Prospect;2 - Contacted;Trappes\nRENAULT;Prospect;;\n');
    const imp = buildImport([{ name: "Accounts", rows }], now);
    expect(imp.accounts).toHaveLength(2);
    const renault = imp.accounts.find((a) => a.name_norm === normName("Renault"));
    expect(renault?.cat_status).toBe("client");
    expect(imp.accounts.find((a) => a.name === "Iveco")?.cat_status).toBe("prospect_en_cours");
  });
  it("erreur lisible si la colonne Name manque", () => {
    expect(() => buildImport([{ name: "x", rows: parseCsv("Foo;Bar\n1;2\n") }])).toThrow(CrmFormatError);
  });
});

describe("authentification", () => {
  it("signe et vérifie la session, refuse falsification et expiration", async () => {
    const id = "123e4567-e89b-42d3-a456-426614174000";
    const tok = await signSession(id, "secret-de-test-assez-long");
    expect(await verifySession(tok, "secret-de-test-assez-long")).toBe(id);
    expect(await verifySession(tok, "autre-secret")).toBeNull();
    expect(await verifySession(tok.replace(/.$/, (c) => (c === "A" ? "B" : "A")), "secret-de-test-assez-long")).toBeNull();
    expect(await verifySession(tok, "secret-de-test-assez-long", Date.now() + 15 * 86400_000)).toBeNull();
  });
  it("hache les mots de passe avec scrypt", async () => {
    const h = await hashPassword("motdepasse123");
    expect(h.startsWith("scrypt$")).toBe(true);
    expect(await verifyPassword("motdepasse123", h)).toBe(true);
    expect(await verifyPassword("mauvais", h)).toBe(false);
  });
  it("inscription : code équipe ou domaine autorisé", () => {
    expect(signupAllowed("a@groupecat.com", undefined, "code", "groupecat.com")).toBe(true);
    expect(signupAllowed("a@gmail.com", "code", "code", "groupecat.com")).toBe(true);
    expect(signupAllowed("a@gmail.com", "faux", "code", "groupecat.com")).toBe(false);
    expect(signupAllowed("a@gmail.com", undefined, undefined, "")).toBe(false);
  });
  it("jeton du poste : variable d'environnement ou hash stocké", async () => {
    const t = "jeton-de-poste-0123456789";
    expect(await workerTokenMatches(t, t, null)).toBe(true);
    expect(await workerTokenMatches(t, undefined, await sha256Hex(t))).toBe(true);
    expect(await workerTokenMatches(t, "autre-jeton-0123456789", null)).toBe(false);
    expect(await workerTokenMatches(t, undefined, null)).toBe(false);
  });
});

describe("fonctions à cibler", () => {
  it("met Achats, Transport, Supply Chain en tête sans doublon de famille", () => {
    const r = orderedRoles("Iveco", ["Acheteur transport", "Directeur après-vente", "Responsable pièces"]);
    expect(r.slice(0, 3).map((x) => x.family)).toEqual(["achats", "transport", "supply"]);
    expect(r.filter((x) => x.family === "achats")).toHaveLength(1);
    expect(r.filter((x) => x.family === "apres_vente")).toHaveLength(1);
    expect(r[0].linkedin).toContain("linkedin.com/search/results/people");
    expect(r.length).toBeLessThanOrEqual(10);
  });
});

describe("typologie CAT", () => {
  it("rapproche les comptes actuels et cibles", () => {
    expect(bestSegment("Renault Trucks SAS")?.segment.id).toBe("trucks");
    expect(bestSegment("Kia France")?.type).toBe("actuel");
    expect(bestSegment("Kubota")).not.toBeNull();
    expect(matchSegments("Boulangerie Dupont")).toEqual([]);
  });
});
