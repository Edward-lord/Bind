// Mesure du critère « 90 % des liens confirmés sont justes » (P3-8). Aucun jugement n'est produit par l'IA : un humain
// indépendant juge un échantillon tiré au hasard ; l'application ne fait que tirer, enregistrer et calculer.
// Choix à confirmer avec la direction : taille minimale jugée (30), seuils de conclusion, personnes qui jugent (admin, commercial).
import { z } from "zod";

export const MIN_JUDGED = 30;
export const TARGET_RATE = 0.9;
export type Verdict = "correct" | "incorrect" | "unclear";

export const SampleInput = z.object({ size: z.number().int().min(1).max(500) });
export const JudgeInput = z.object({ relationship_id: z.string().uuid(), verdict: z.enum(["correct", "incorrect", "unclear"]), note: z.string().trim().max(1000).optional() });

function mulberry32(seed: number) {
  let a = seed >>> 0;
  return () => { a = (a + 0x6d2b79f5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}

/** Tirage reproductible (même graine, mêmes identifiants : même échantillon), sans remise. */
export function drawSample<T extends string>(ids: readonly T[], n: number, seed: number): T[] {
  const arr = [...ids].sort();
  const rnd = mulberry32(seed);
  for (let i = arr.length - 1; i > 0; i--) { const j = Math.floor(rnd() * (i + 1)); [arr[i], arr[j]] = [arr[j], arr[i]]; }
  return arr.slice(0, Math.max(0, n));
}

/** Intervalle de Wilson à 95 % d'une proportion k/n. */
export function wilson(k: number, n: number, z = 1.96): { low: number; high: number } {
  if (n === 0) return { low: 0, high: 1 };
  const p = k / n, z2 = z * z, d = 1 + z2 / n;
  const c = (p + z2 / (2 * n)) / d, h = (z * Math.sqrt((p * (1 - p)) / n + z2 / (4 * n * n))) / d;
  return { low: Math.max(0, c - h), high: Math.min(1, c + h) };
}

export type Summary = {
  size: number; judged: number; pending: number; correct: number; incorrect: number; unclear: number;
  /** Taux sur les jugements tranchés (« douteux » exclus, mais comptés à part). */
  rate: number | null; low: number | null; high: number | null;
  status: "insufficient" | "reached" | "not_reached" | "inconclusive";
};

/**
 * - insufficient : moins de MIN_JUDGED jugements tranchés, aucune conclusion ;
 * - reached : borne basse de l'intervalle ≥ 90 % (l'objectif est tenu avec marge statistique) ;
 * - not_reached : borne haute < 90 % (l'objectif est manifestement manqué) ;
 * - inconclusive : le taux observé est dans l'incertitude de la cible : élargir l'échantillon.
 */
export function summarize(verdicts: (Verdict | null)[]): Summary {
  const correct = verdicts.filter((v) => v === "correct").length;
  const incorrect = verdicts.filter((v) => v === "incorrect").length;
  const unclear = verdicts.filter((v) => v === "unclear").length;
  const decided = correct + incorrect;
  const base = { size: verdicts.length, judged: correct + incorrect + unclear, pending: verdicts.filter((v) => v === null).length, correct, incorrect, unclear };
  if (decided === 0) return { ...base, rate: null, low: null, high: null, status: "insufficient" };
  const { low, high } = wilson(correct, decided);
  const status: Summary["status"] = decided < MIN_JUDGED ? "insufficient" : low >= TARGET_RATE ? "reached" : high < TARGET_RATE ? "not_reached" : "inconclusive";
  return { ...base, rate: correct / decided, low, high, status };
}

export class PrecisionError extends Error {
  constructor(public status: 404 | 409 | 422, message: string) { super(message); }
}

export interface PrecisionStore {
  /** Liens « confirmed » qui ne figurent dans aucun échantillon précédent. */
  eligibleIds(): Promise<string[]>;
  createSample(row: { createdBy: string; seed: number; size: number; relationshipIds: string[] }): Promise<string>;
  /** Met à jour si le lien est dans l'échantillon et n'est pas déjà jugé par quelqu'un d'autre. Renvoie « notFound », « taken », « self » ou « ok ». */
  judge(sampleId: string, relationshipId: string, by: string, verdict: Verdict, note: string | null, at: string): Promise<"ok" | "notFound" | "taken" | "self">;
}

export async function createSample(store: PrecisionStore, userId: string, size: number, seed: number = Math.floor(Math.random() * 2 ** 31)): Promise<{ id: string; size: number; seed: number }> {
  const eligible = await store.eligibleIds();
  if (eligible.length === 0) throw new PrecisionError(422, "Aucun lien « confirmé » à échantillonner pour l'instant (ou tous déjà échantillonnés).");
  const ids = drawSample(eligible, size, seed);
  const id = await store.createSample({ createdBy: userId, seed, size: ids.length, relationshipIds: ids });
  return { id, size: ids.length, seed };
}

export async function judgeLink(store: PrecisionStore, sampleId: string, userId: string, input: z.infer<typeof JudgeInput>, now: Date = new Date()): Promise<void> {
  const r = await store.judge(sampleId, input.relationship_id, userId, input.verdict, input.note?.trim() || null, now.toISOString());
  if (r === "notFound") throw new PrecisionError(404, "Ce lien ne fait pas partie de cet échantillon.");
  if (r === "taken") throw new PrecisionError(409, "Ce lien a déjà été jugé par une autre personne.");
  if (r === "self") throw new PrecisionError(422, "Vous avez validé ou écarté ce lien : un autre relecteur doit le juger.");
}
