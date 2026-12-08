import { describe, it, expect } from "vitest";
import { verifyQuote, capEvaluation, createsTarget } from "@/lib/evidence";
import { checkMentions, canTransition } from "@/lib/jobs";
import { evaluationSchema, parsePlan } from "@/lib/schemas";

const doc = { id: "d1", competitor_id: "c1", text: "Gefco accompagne désormais Renault Trucks pour la distribution de ses pièces en France.", hash: "h" };

describe("verifyQuote", () => {
  it("accepte une citation exacte qui nomme l'entreprise (casse et accents ignorés)", () => {
    expect(verifyQuote(doc.text, "accompagne desormais RENAULT TRUCKS pour la distribution", "Renault Trucks").verified).toBe(true);
  });
  it("refuse une citation absente du document", () => {
    const v = verifyQuote(doc.text, "Renault Trucks a signé un contrat de cinq ans", "Renault Trucks");
    expect(v.found).toBe(false);
    expect(v.verified).toBe(false);
  });
  it("refuse une citation trouvée qui ne nomme pas l'entreprise", () => {
    const v = verifyQuote(doc.text, "pour la distribution de ses pièces", "Renault Trucks");
    expect(v.found).toBe(true);
    expect(v.verified).toBe(false);
  });
  it("refuse une citation trop courte", () => {
    expect(verifyQuote(doc.text, "Renault", "Renault").found).toBe(false);
  });
});

describe("validation des résultats de tâche", () => {
  it("rejette un JSON non conforme au schéma d'extraction", () => {
    expect(() => checkMentions({ foo: 1 }, [doc], "Gefco")).toThrow();
    expect(() => checkMentions({ mentions: [{ document_id: "d1", company: "X", relation: "ami", strength: "explicite", quote: "x" }] }, [doc], "Gefco")).toThrow();
  });
  it("marque non vérifiée une citation introuvable et écarte le concurrent lui-même et les entreprises non identifiées", () => {
    const { rows, rejected } = checkMentions(
      {
        mentions: [
          { document_id: "d1", company: "Renault Trucks", relation: "client", strength: "explicite", quote: "accompagne désormais Renault Trucks pour la distribution" },
          { document_id: "d1", company: "Renault Trucks", relation: "client", strength: "explicite", quote: "Renault Trucks a signé un contrat exclusif" },
          { document_id: "d1", company: "Gefco", relation: "client", strength: "explicite", quote: "Gefco accompagne désormais" },
          { document_id: "d1", company: "Client non identifié", relation: "client", strength: "implicite", quote: "distribution de ses pièces" },
          { document_id: "inconnu", company: "Iveco", relation: "client", strength: "explicite", quote: "Iveco" },
        ],
      },
      [doc],
      "GEFCO",
    );
    expect(rows.map((r) => r.verified)).toEqual([true, false]);
    expect(rejected).toBe(3);
  });
  it("rejette une évaluation hors liste fermée de secteurs", () => {
    const base = { evidence_status: "client_probable", sector: "Automobile", priority: "haute", score: 70, confidence: 60, summary: "", angle: "", reasoning: "", signals: [], actions: [], services: [], roles: [] };
    expect(evaluationSchema.safeParse(base).success).toBe(true);
    expect(evaluationSchema.safeParse({ ...base, sector: "Cosmétique" }).success).toBe(false);
    expect(evaluationSchema.safeParse({ ...base, score: 140 }).success).toBe(false);
  });
});

describe("plafonds de priorité et de statut", () => {
  const r = { evidence_status: "client_confirme" as const, priority: "haute" as const, confidence: 90 };
  it("sans preuve vérifiée : signal faible, priorité moyenne, confiance ≤ 40", () => {
    const c = capEvaluation(r, [{ relation: "client", strength: "explicite", verified: false }], null);
    expect(c.evidence_status).toBe("signal_faible");
    expect(c.priority).toBe("moyenne");
    expect(c.confidence).toBeLessThanOrEqual(40);
    expect(c.capped.length).toBeGreaterThan(0);
  });
  it("preuve vérifiée implicite : client confirmé plafonné à client probable, haute conservée", () => {
    const c = capEvaluation(r, [{ relation: "client", strength: "implicite", verified: true }], null);
    expect(c.evidence_status).toBe("client_probable");
    expect(c.priority).toBe("haute");
  });
  it("rapprochement CRM approximatif : confiance réduite", () => {
    const c = capEvaluation(r, [{ relation: "client", strength: "explicite", verified: true }], "approx");
    expect(c.evidence_status).toBe("client_confirme");
    expect(c.confidence).toBe(75);
  });
  it("seules client et signal_prospect créent une cible", () => {
    expect(createsTarget("client")).toBe(true);
    expect(createsTarget("signal_prospect")).toBe(true);
    expect(createsTarget("partenaire")).toBe(false);
    expect(createsTarget("autre")).toBe(false);
  });
});

describe("transitions de tâches", () => {
  it("autorise et refuse les bonnes transitions", () => {
    expect(canTransition("en_attente", "en_cours")).toBe(true);
    expect(canTransition("en_cours", "terminee")).toBe(true);
    expect(canTransition("erreur", "en_attente")).toBe(true);
    expect(canTransition("terminee", "en_cours")).toBe(false);
    expect(canTransition("terminee", "erreur")).toBe(false);
  });
});

describe("parsePlan (tolérant)", () => {
  it("accepte les clés françaises, coupe les textes et ignore les éléments invalides", () => {
    const p = parsePlan(
      {
        angle: "Sécuriser le transport des pièces",
        services: ["Transport de véhicules", "Service inventé"],
        hooks: [{ texte: "Nouvel entrepôt", fait: 2 }, { text: "Hors faits", fact: 9 }],
        messages: [{ fonction: "Directeur achats", linkedin: "x".repeat(500), objet: "Bonjour", email: Array(200).fill("mot").join(" ") }, { role: "" }],
        questions: ["Q1", "", "Q2"],
        objections: [{ objection: "Déjà équipé", reponse: "Complémentaire" }, { objection: "seule" }],
      },
      3,
    );
    expect(p.hooks).toEqual([{ text: "Nouvel entrepôt", fact: 2 }]);
    expect(p.messages).toHaveLength(1);
    expect(p.messages[0].linkedin.length).toBeLessThanOrEqual(300);
    expect(p.messages[0].email.split(/\s+/).length).toBeLessThanOrEqual(91);
    expect(p.discovery_questions).toEqual(["Q1", "Q2"]);
    expect(p.objections).toHaveLength(1);
    expect(p.services.every((s) => s !== "Service inventé")).toBe(true);
  });
  it("refuse un plan vide", () => {
    expect(() => parsePlan({}, 2)).toThrow();
  });
});
