import type { SectorItem } from "./secteur";
// Cache mémoire de 30 minutes par thème (partagé avec l'export Excel).
export const sectorCache = new Map<string, { at: number; items: SectorItem[]; errors: string[] }>();
export const SECTOR_TTL = 30 * 60_000;
