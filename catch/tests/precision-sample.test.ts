import { describe, expect, it } from "vitest";
import { createSample, drawSample, judgeLink, MIN_JUDGED, PrecisionError, summarize, wilson, type PrecisionStore, type Verdict } from "../lib/precision";

const ids = Array.from({ length: 100 }, (_, i) => `id-${String(i).padStart(3, "0")}`);
const rep = (v: Verdict, n: number) => Array<Verdict>(n).fill(v);

describe("tirage", () => {
  it("est reproductible, sans doublon, de la bonne taille", () => {
    const a = drawSample(ids, 30, 7), b = drawSample([...ids].reverse(), 30, 7);
    expect(a).toEqual(b);
    expect(new Set(a).size).toBe(30);
    expect(drawSample(ids, 30, 8)).not.toEqual(a);
    expect(drawSample(ids, 500, 1)).toHaveLength(100);
    expect(drawSample([], 5, 1)).toEqual([]);
  });
});

describe("intervalle de Wilson", () => {
  it("valeurs connues", () => {
    const w = wilson(27, 30);
    expect(w.low).toBeCloseTo(0.7438, 3);
    expect(w.high).toBeCloseTo(0.9654, 3);
    expect(wilson(0, 0)).toEqual({ low: 0, high: 1 });
    expect(wilson(30, 30).high).toBe(1);
  });
});

describe("conclusion du critère de 90 %", () => {
  it("n'affiche aucune conclusion sous 30 jugements tranchés", () => {
    expect(summarize([...rep("correct", MIN_JUDGED - 1)]).status).toBe("insufficient");
    expect(summarize([]).status).toBe("insufficient");
    expect(summarize([]).rate).toBeNull();
  });
  it("atteint seulement si la borne basse atteint 90 % (marge statistique)", () => {
    expect(summarize(rep("correct", 100)).status).toBe("reached"); // 100/100 : borne basse ≈ 96,3 %
    expect(summarize([...rep("correct", 30)]).status).toBe("inconclusive"); // 30/30 : borne basse ≈ 88,6 % < 90 %
  });
  it("non atteint si même la borne haute est sous 90 %", () => {
    expect(summarize([...rep("correct", 20), ...rep("incorrect", 20)]).status).toBe("not_reached");
  });
  it("inconclusif près de la cible ; les douteux et les non jugés sont exclus du taux mais comptés", () => {
    const s = summarize([...rep("correct", 27), ...rep("incorrect", 3), ...rep("unclear", 4), null, null]);
    expect(s).toMatchObject({ correct: 27, incorrect: 3, unclear: 4, pending: 2, judged: 34, size: 36 });
    expect(s.rate).toBeCloseTo(0.9, 6);
    expect(s.status).toBe("inconclusive");
  });
});

function mem(eligible: string[], reviewedBy: Record<string, string> = {}) {
  const judged = new Map<string, { by: string; verdict: Verdict }>();
  const samples: { ids: string[]; seed: number; size: number }[] = [];
  const store: PrecisionStore = {
    async eligibleIds() { return eligible.filter((i) => !samples.some((s) => s.ids.includes(i))); },
    async createSample(r) { samples.push({ ids: r.relationshipIds, seed: r.seed, size: r.size }); return `s${samples.length}`; },
    async judge(_s, rel, by, verdict) {
      if (!samples.some((s) => s.ids.includes(rel))) return "notFound";
      if (reviewedBy[rel] === by) return "self";
      const cur = judged.get(rel);
      if (cur && cur.by !== by) return "taken";
      judged.set(rel, { by, verdict }); return "ok";
    },
  };
  return { store, judged, samples };
}

describe("échantillon et jugements", () => {
  it("n'échantillonne jamais deux fois le même lien", async () => {
    const m = mem(ids.slice(0, 10));
    const a = await createSample(m.store, "u1", 6, 1);
    const b = await createSample(m.store, "u1", 6, 2);
    expect([a.size, b.size]).toEqual([6, 4]);
    expect(new Set([...m.samples[0].ids, ...m.samples[1].ids]).size).toBe(10);
    await expect(createSample(m.store, "u1", 6, 3)).rejects.toMatchObject({ status: 422 });
  });
  it("enregistre un jugement ; refuse l'auto-jugement, le jugement d'un tiers et un lien hors échantillon", async () => {
    const m = mem(["r1", "r2"], { r1: "valideur" });
    await createSample(m.store, "admin", 2, 1);
    await judgeLink(m.store, "s1", "juge", { relationship_id: "r2", verdict: "correct" });
    expect(m.judged.get("r2")).toEqual({ by: "juge", verdict: "correct" });
    await expect(judgeLink(m.store, "s1", "valideur", { relationship_id: "r1", verdict: "correct" })).rejects.toMatchObject({ status: 422 });
    await expect(judgeLink(m.store, "s1", "autre", { relationship_id: "r2", verdict: "incorrect" })).rejects.toMatchObject({ status: 409 });
    await expect(judgeLink(m.store, "s1", "juge", { relationship_id: "inconnu", verdict: "correct" })).rejects.toBeInstanceOf(PrecisionError);
    await judgeLink(m.store, "s1", "juge", { relationship_id: "r2", verdict: "incorrect" }); // le même juge peut corriger son jugement
    expect(m.judged.get("r2")?.verdict).toBe("incorrect");
  });
});
