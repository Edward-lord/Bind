// Liste fermée des services CAT proposables (Cargo France + MOTObyCAT).
export const CAT_SERVICES = [
  "Transport routier de véhicules (porte-voitures)",
  "Transport routier FTL / LTL",
  "Logistique de pièces de rechange",
  "Entreposage / warehousing",
  "Cross-dock et hub",
  "Préparation de véhicules (PDI / PPO)",
  "Logistique moto (MOTObyCAT)",
  "Transport multimodal (rail, mer)",
  "Douane et représentation fiscale",
  "Flux inbound / outbound usine",
  "Logistique de salons et d'événements",
  "Remarketing / véhicules d'occasion",
] as const;
export type CatService = (typeof CAT_SERVICES)[number];

/** Rôles prioritaires toujours affichés en tête des décideurs (ordre imposé). */
export const PRIORITY_ROLES = [
  { family: "achats", label: "Directeur(trice) Achats", query: "Directeur Achats" },
  { family: "transport", label: "Directeur(trice) Transport", query: "Directeur Transport" },
  { family: "supply", label: "Directeur(trice) Supply Chain / Logistique", query: "Directeur Supply Chain Logistique" },
  { family: "operations", label: "Directeur(trice) des Opérations", query: "Directeur des Opérations" },
  { family: "appro", label: "Responsable Approvisionnement", query: "Responsable Approvisionnement" },
] as const;
