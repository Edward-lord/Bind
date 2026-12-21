import { describe, expect, it } from "vitest";
import { computeProof, isFresh, registrableDomain, type Clue } from "../lib/proof";

const NOW = new Date("2026-12-21T12:00:00Z");
const doc = (url: string, publishedAt: string | null, strength: Clue["strength"] = "explicit", extra: Partial<Clue> = {}): Clue =>
  ({ source: { type: "document", url, publishedAt }, strength, quoteVerified: true, ...extra });
const note = (id: string, verified: boolean): Clue => ({ source: { type: "internal_note", id, verified }, strength: "explicit", quoteVerified: true });

describe("fraîcheur : moins de 24 mois", () => {
  it("la veille de la limite est frais, le jour pile ne l'est plus", () => {
    expect(isFresh("2024-12-22", NOW)).toBe(true);
    expect(isFresh("2024-12-21T12:00:00Z", NOW)).toBe(false);
    expect(isFresh("2024-12-20", NOW)).toBe(false);
  });
  it("sans date, date illisible ou future : jamais frais", () => {
    expect(isFresh(null, NOW)).toBe(false);
    expect(isFresh("pas une date", NOW)).toBe(false);
    expect(isFresh("2027-06-01", NOW)).toBe(false);
  });
});

describe("domaines indépendants", () => {
  it("ramène à un domaine enregistrable", () => {
    expect(registrableDomain("https://www.blog.exemple.fr/a")).toBe("exemple.fr");
    expect(registrableDomain("exemple.fr/x")).toBe("exemple.fr");
    expect(registrableDomain("https://www.societe.co.uk")).toBe("societe.co.uk");
    expect(registrableDomain("https://ville.gouv.fr/marches")).toBe("ville.gouv.fr");
    expect(registrableDomain("localhost")).toBeNull();
  });
});

describe("statut de preuve", () => {
  it("aucun indice vérifié : aucun lien", () => {
    expect(computeProof([], NOW)).toBeNull();
    expect(computeProof([doc("https://a.fr/x", "2026-10-01", "explicit", { quoteVerified: false })], NOW)).toBeNull();
  });

  it("confirmé : source explicite de moins de 24 mois", () => {
    expect(computeProof([doc("https://a.fr/x", "2026-01-15")], NOW)?.status).toBe("confirmed");
  });
  it("confirmé : note interne vérifiée, même seule", () => {
    expect(computeProof([note("n1", true)], NOW)?.status).toBe("confirmed");
  });
  it("une note interne non vérifiée ne confirme pas", () => {
    expect(computeProof([note("n1", false)], NOW)?.status).toBe("weak");
  });

  it("explicite mais de plus de 24 mois ou sans date : pas confirmé", () => {
    expect(computeProof([doc("https://a.fr/x", "2023-01-01")], NOW)?.status).toBe("weak");
    expect(computeProof([doc("https://a.fr/x", null)], NOW)?.status).toBe("weak");
  });
  it("un indice indirect, même récent, ne confirme jamais", () => {
    expect(computeProof([doc("https://a.fr/x", "2026-11-01", "indirect")], NOW)?.status).toBe("weak");
  });

  it("probable : deux indices indirects de domaines différents", () => {
    const r = computeProof([doc("https://a.fr/x", "2026-11-01", "indirect"), doc("https://b.com/y", "2026-10-01", "indirect")], NOW);
    expect(r?.status).toBe("probable");
    expect(r?.counted).toBe(2);
  });
  it("probable : explicite ancienne + indice d'un autre domaine", () => {
    const r = computeProof([doc("https://a.fr/x", "2022-01-01"), doc("https://b.com/y", null, "indirect")], NOW);
    expect(r?.status).toBe("probable");
    expect(r?.reasons.join(" ")).toMatch(/plus de 24 mois/);
  });
  it("deux pages du même domaine ne sont pas indépendantes", () => {
    const r = computeProof([doc("https://www.a.fr/x", "2026-11-01", "indirect"), doc("https://blog.a.fr/y", "2026-10-01", "indirect")], NOW);
    expect(r?.status).toBe("weak");
    expect(r?.counted).toBe(1);
  });

  it("les indices non vérifiés ne comptent pas dans le cumul", () => {
    const r = computeProof([doc("https://a.fr/x", "2026-11-01", "indirect"), doc("https://b.com/y", "2026-10-01", "indirect", { quoteVerified: false })], NOW);
    expect(r?.status).toBe("weak");
  });

  it("un indice contraire vérifié plafonne à « signal faible », même avec une source récente", () => {
    const r = computeProof([doc("https://a.fr/x", "2026-11-01"), doc("https://b.com/y", "2026-10-01", "explicit", { polarity: "contradicts" })], NOW);
    expect(r?.status).toBe("weak");
    expect(r?.reasons[0]).toMatch(/contredit/);
  });
  it("seulement des indices contraires : aucun lien", () => {
    expect(computeProof([doc("https://a.fr/x", "2026-11-01", "explicit", { polarity: "contradicts" })], NOW)).toBeNull();
  });

  it("le modèle ne peut pas imposer un statut : un champ « proof » fourni est ignoré", () => {
    const sneaky = { ...doc("https://a.fr/x", null, "indirect"), proof: "confirmed", status: "confirmed" } as Clue;
    expect(computeProof([sneaky], NOW)?.status).toBe("weak");
  });

  it("est déterministe et ne modifie pas ses entrées", () => {
    const clues = [doc("https://a.fr/x", "2026-01-15")];
    const snap = JSON.stringify(clues);
    expect(computeProof(clues, NOW)).toEqual(computeProof(clues, NOW));
    expect(JSON.stringify(clues)).toBe(snap);
  });
});
