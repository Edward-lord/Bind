import { describe, expect, it } from "vitest";
import { verifyCitation } from "../lib/citation";
import { canonicalUrl, contentHash, DocumentRejected, needsAnalysis, prepareDocument } from "../lib/documents";
import { isBlockedUrl } from "../lib/blocked-hosts";

// Données entièrement fictives.
const PAGE = `Nos références. Société Exemple Alpha nous fait confiance depuis 2022 pour la gestion de sa flotte de véhicules utilitaires.
Beta Fictive SAS a rejoint nos clients en mars.`;
const company = { name: "Société Exemple Alpha" };
const competitor = { name: "Concurrent Fictif", website: "https://concurrent-fictif.fr" };
const check = (quote: string, pageUrl = "https://www.concurrent-fictif.fr/references", over: Partial<Parameters<typeof verifyCitation>[0]> = {}) =>
  verifyCitation({ pageText: PAGE, pageUrl, quote, company, competitor, ...over });

describe("citation vérifiée mot pour mot", () => {
  it("accepte un passage exact, sur le site du concurrent", () => {
    const v = check("Société Exemple Alpha nous fait confiance depuis 2022 pour la gestion de sa flotte");
    expect(v).toMatchObject({ found: true, namesCompany: true, linksCompetitor: true, verified: true, reasons: [] });
  });
  it("tolère casse, accents, ponctuation et espaces", () => {
    expect(check("SOCIETE   exemple alpha nous fait confiance, depuis 2022 pour la gestion de sa flotte").verified).toBe(true);
  });
  it("refuse une reformulation, même proche", () => {
    const v = check("Société Exemple Alpha fait confiance à nos services depuis 2022 pour sa flotte");
    expect(v.found).toBe(false);
    expect(v.verified).toBe(false);
    expect(v.reasons[0]).toMatch(/mot pour mot/);
  });
  it("refuse un mot omis ou ajouté", () => {
    expect(check("Société Exemple Alpha nous fait confiance depuis pour la gestion de sa flotte").verified).toBe(false);
    expect(check("Société Exemple Alpha nous fait toujours confiance depuis 2022 pour la gestion").verified).toBe(false);
  });
  it("refuse une citation à ellipse qui recolle des morceaux", () => {
    for (const q of ["Société Exemple Alpha nous fait confiance ... la gestion de sa flotte", "Société Exemple Alpha nous fait confiance […] pour la gestion de sa flotte"]) {
      const v = check(q);
      expect(v.verified).toBe(false);
      expect(v.reasons[0]).toMatch(/ellipse/);
    }
  });
  it("refuse une citation trop courte, vide ou trop longue", () => {
    expect(check("Société Exemple Alpha").verified).toBe(false);
    expect(check("   ").reasons[0]).toMatch(/vide/);
    expect(check("a ".repeat(400)).reasons[0]).toMatch(/trop longue/);
  });
  it("exige que la citation nomme l'entreprise", () => {
    const v = check("nous fait confiance depuis 2022 pour la gestion de sa flotte de véhicules");
    expect(v.found).toBe(true);
    expect(v.namesCompany).toBe(false);
    expect(v.verified).toBe(false);
  });
  it("accepte un alias de l'entreprise", () => {
    const v = check("Société Exemple Alpha nous fait confiance depuis 2022", undefined, { company: { name: "Alpha Holding", aliases: ["Société Exemple Alpha"] } });
    expect(v.verified).toBe(true);
  });
  it("hors du site du concurrent, la citation doit nommer le concurrent", () => {
    const quote = "Société Exemple Alpha nous fait confiance depuis 2022 pour la gestion de sa flotte";
    expect(check(quote, "https://journal-fictif.fr/article").verified).toBe(false);
    expect(check(quote, "https://journal-fictif.fr/article").reasons.join(" ")).toMatch(/Concurrent Fictif/);
    const page = "Chez Concurrent Fictif, Société Exemple Alpha nous fait confiance depuis 2022 pour la gestion de sa flotte.";
    expect(verifyCitation({ pageText: page, pageUrl: "https://journal-fictif.fr/a", quote: "Chez Concurrent Fictif, Société Exemple Alpha nous fait confiance depuis 2022", company, competitor }).verified).toBe(true);
  });
  it("une page d'un autre domaine qui ressemble au site du concurrent n'est pas son site", () => {
    expect(check("Société Exemple Alpha nous fait confiance depuis 2022 pour la gestion de sa flotte", "https://concurrent-fictif.fr.evil.example/x").verified).toBe(false);
  });
});

describe("documents collectés", () => {
  const text = "Une page de référence suffisamment longue pour être analysée par le serveur de test.";
  it("refuse LinkedIn, Instagram, Facebook, quelle que soit la forme de l'adresse", async () => {
    for (const u of ["https://www.linkedin.com/company/x", "linkedin.com/in/x", "https://fr.instagram.com/p/1", "https://m.facebook.com/x", "https://fb.com/x", "https://media.licdn.com/a.png", "HTTPS://WWW.LINKEDIN.COM/x"]) {
      await expect(prepareDocument({ url: u, text, type: "autre" }), u).rejects.toThrow(DocumentRejected);
      expect(isBlockedUrl(u), u).toBe(true);
    }
    expect(isBlockedUrl("https://exemple.fr/linkedin.com")).toBe(false);
    expect(isBlockedUrl("https://exemple.fr")).toBe(false);
  });
  it("refuse les schémas autres que http(s), les adresses illisibles et les pages vides", async () => {
    await expect(prepareDocument({ url: "ftp://exemple.fr/x", text, type: "autre" })).rejects.toThrow();
    await expect(prepareDocument({ url: "pas une adresse", text, type: "autre" })).rejects.toThrow();
    await expect(prepareDocument({ url: "https://exemple.fr", text: "court", type: "autre" })).rejects.toThrow(/vide/);
  });
  it("garde lien, type et date ; ignore une date future ou absurde", async () => {
    const now = new Date("2026-12-21T00:00:00Z");
    const d = await prepareDocument({ url: "https://Exemple.fr/p?utm_source=x&id=2#haut", text, type: "presse", publishedAt: "2026-03-04" }, now);
    expect(d).toMatchObject({ url: "https://exemple.fr/p?id=2", doc_type: "presse", published_at: "2026-03-04" });
    expect((await prepareDocument({ url: "https://exemple.fr", text, type: "presse", publishedAt: "2030-01-01" }, now)).published_at).toBeNull();
    expect((await prepareDocument({ url: "https://exemple.fr", text, type: "presse", publishedAt: "1850-01-01" }, now)).published_at).toBeNull();
    expect((await prepareDocument({ url: "https://exemple.fr", text, type: "inconnu" }, now)).doc_type).toBe("autre");
  });
  it("tronque un contenu énorme et le signale", async () => {
    const d = await prepareDocument({ url: "https://exemple.fr", text: "mot ".repeat(100_000), type: "autre" });
    expect(d.truncated).toBe(true);
    expect(d.content.length).toBe(200_000);
  });
  it("l'empreinte ne change pas avec la mise en forme, change avec le contenu", async () => {
    expect(await contentHash("Un  texte\n  de test")).toBe(await contentHash("Un texte de test"));
    expect(await contentHash("Un texte de test")).not.toBe(await contentHash("Un texte de tests"));
  });
  it("une page inchangée n'est pas réanalysée, une page modifiée ou nouvelle l'est", async () => {
    const d = await prepareDocument({ url: "https://exemple.fr/a", text, type: "autre" });
    const known = [{ url: d.url, content_hash: d.content_hash }];
    expect(needsAnalysis(d, known)).toBe(false);
    expect(needsAnalysis({ ...d, content_hash: "autre" }, known)).toBe(true);
    expect(needsAnalysis({ ...d, url: "https://exemple.fr/b" }, known)).toBe(true);
    expect(needsAnalysis(d, [])).toBe(true);
  });
  it("canonicalUrl retire fragment et suivi, garde les autres paramètres", () => {
    expect(canonicalUrl("https://a.fr/x?gclid=1&q=2#f")).toBe("https://a.fr/x?q=2");
  });
});
