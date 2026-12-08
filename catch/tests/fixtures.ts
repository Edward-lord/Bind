// Données FICTIVES pour les tests de génération (aucune donnée de démonstration dans l'application).
import type { ExportData, ExTarget } from "@/lib/export-data";

const LONG = "Texte volontairement très long pour vérifier qu'aucun débordement n'apparaît dans les cellules ni dans les diapositives, même avec beaucoup de mots et des noms d'entreprise interminables. ".repeat(4);

export function target(i: number, over: Partial<ExTarget> = {}): ExTarget {
  return {
    id: `t${i}`, company: i === 0 ? "Entreprise Fictive Avec Un Nom Particulièrement Long Industries SAS" : `Société Test ${i}`,
    competitors: ["Concurrent Alpha", "Concurrent Beta"].slice(0, 1 + (i % 2)), status: i % 3 === 0 ? "client_confirme" : "client_probable",
    kind: i % 2 ? "risque" : "opportunite", overlap: i % 2 ? "exact" : null, cat_status: i % 2 ? "client" : null, cat_account: i % 2 ? `Société Test ${i}` : null, cat_owner: i % 2 ? "Commercial Test" : null,
    segment: "trucks", segment_type: "cible", sector: ["Automobile", "Camions & remorques", "Moto"][i % 3], sub_sector: "Constructeur", business_line: "Cargo France",
    priority: ["haute", "moyenne", "basse"][i % 3], score: 90 - i * 3, confidence: 70 - i, summary: i === 0 ? LONG : "Résumé court de l'hypothèse.", angle: LONG.slice(0, 300),
    reasoning: LONG, signals: ["Nouveau site logistique", LONG.slice(0, 200)], actions: ["Contacter le responsable transport", "Proposer une visite du hub"], services: ["Transport de véhicules"], roles: ["Directeur achats"],
    registry: { siren: "000000000", ville: "Ville Test", departement: "69", effectif: "250 à 499 salariés", naf_label: "Construction de véhicules", dirigeants: [{ nom: "Personne Fictive", qualite: "Président" }] },
    evidence_count: 2, verified_count: 1, pipeline_status: "a_contacter", assessed_at: "2026-11-01", norms: [`societe test ${i}`], ...over,
  };
}

export function exportData(): ExportData {
  const targets = Array.from({ length: 24 }, (_, i) => target(i));
  return {
    targets,
    evidence: targets.map((t) => ({ company_norm: t.norms[0], competitor: t.competitors[0], relation: "client", strength: "explicite", verified: true, quote: `${t.company} confie son transport à ${t.competitors[0]}.`, url: "https://exemple.invalid/a", source: "Presse test", date: "2026-10-01" })),
    competitors: ["Concurrent Alpha", "Concurrent Beta", "Concurrent Gamma"].map((n, i) => ({ id: `c${i}`, name: n, website: "https://exemple.invalid", sectors: ["Automobile"], activities: ["Transport", "Stockage"], known_clients: ["Société Test 1"], insights: { summary: LONG.slice(0, 500), strengths: ["Réseau dense", LONG.slice(0, 180)], recent_moves: ["Rachat fictif"], threat_level: "moyen" } })),
    signals: [{ competitor_name: "Concurrent Alpha", kind: "site", title: "Concurrent Alpha ouvre un entrepôt fictif", url: "https://exemple.invalid/s", source: "Presse", published_at: "2026-11-20" }],
    sector: [{ title: "Actualité secteur fictive", url: "https://exemple.invalid/n", source: "Presse", published_at: "2026-11-21", summary: "", kind: "actualite", press: true }],
    contacts: [{ account_name: "Société Test 1", name: "Contact Fictif", title: "Acheteur", email: "contact@exemple.invalid", mobile: null }],
    generatedAt: new Date("2026-12-01"),
  };
}
