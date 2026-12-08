// Départements → 13 régions métropolitaines + Outre-mer, avec centre et zoom pour la carte.

export type Region = { id: string; name: string; center: [number, number]; zoom: number; depts: string[] };

export const REGIONS: Region[] = [
  { id: "ara", name: "Auvergne-Rhône-Alpes", center: [45.45, 4.4], zoom: 7, depts: ["01", "03", "07", "15", "26", "38", "42", "43", "63", "69", "73", "74"] },
  { id: "bfc", name: "Bourgogne-Franche-Comté", center: [47.2, 5.0], zoom: 7, depts: ["21", "25", "39", "58", "70", "71", "89", "90"] },
  { id: "bre", name: "Bretagne", center: [48.15, -2.9], zoom: 8, depts: ["22", "29", "35", "56"] },
  { id: "cvl", name: "Centre-Val de Loire", center: [47.5, 1.7], zoom: 7, depts: ["18", "28", "36", "37", "41", "45"] },
  { id: "cor", name: "Corse", center: [42.15, 9.1], zoom: 8, depts: ["2A", "2B", "20"] },
  { id: "ges", name: "Grand Est", center: [48.7, 5.6], zoom: 7, depts: ["08", "10", "51", "52", "54", "55", "57", "67", "68", "88"] },
  { id: "hdf", name: "Hauts-de-France", center: [49.95, 2.8], zoom: 8, depts: ["02", "59", "60", "62", "80"] },
  { id: "idf", name: "Île-de-France", center: [48.75, 2.5], zoom: 9, depts: ["75", "77", "78", "91", "92", "93", "94", "95"] },
  { id: "nor", name: "Normandie", center: [49.1, 0.2], zoom: 8, depts: ["14", "27", "50", "61", "76"] },
  { id: "naq", name: "Nouvelle-Aquitaine", center: [45.2, 0.3], zoom: 7, depts: ["16", "17", "19", "23", "24", "33", "40", "47", "64", "79", "86", "87"] },
  { id: "occ", name: "Occitanie", center: [43.7, 2.2], zoom: 7, depts: ["09", "11", "12", "30", "31", "32", "34", "46", "48", "65", "66", "81", "82"] },
  { id: "pdl", name: "Pays de la Loire", center: [47.4, -0.8], zoom: 8, depts: ["44", "49", "53", "72", "85"] },
  { id: "pac", name: "Provence-Alpes-Côte d'Azur", center: [43.95, 6.1], zoom: 8, depts: ["04", "05", "06", "13", "83", "84"] },
  { id: "om", name: "Outre-mer", center: [16.2, -61.5], zoom: 6, depts: ["971", "972", "973", "974", "975", "976", "977", "978", "984", "986", "987", "988"] },
];

export const FRANCE_VIEW = { center: [46.6, 2.4] as [number, number], zoom: 6 };

export function deptFromPostcode(cp: string | null | undefined): string | null {
  const c = (cp ?? "").replace(/\s/g, "");
  if (!/^\d{5}$/.test(c) && !/^2[AB]\d{3}$/i.test(c)) return null;
  if (c.startsWith("97") || c.startsWith("98")) return c.slice(0, 3);
  if (c.startsWith("20")) return Number(c) < 20200 ? "2A" : "2B";
  return c.slice(0, 2).toUpperCase();
}

export function regionOfDept(dept: string | null | undefined): Region | null {
  if (!dept) return null;
  const d = dept.toUpperCase().padStart(2, "0");
  return REGIONS.find((r) => r.depts.includes(d)) ?? null;
}

export function regionName(dept: string | null | undefined): string | null {
  return regionOfDept(dept)?.name ?? null;
}
