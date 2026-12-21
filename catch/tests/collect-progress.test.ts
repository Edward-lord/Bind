import { describe, expect, it } from "vitest";
import type { SliceResult } from "../lib/collection";
import { driveCollection, progressOf, shouldContinue } from "../lib/collect-progress";
import { safeHref } from "../lib/safe-url";

const slice = (o: Partial<SliceResult>): SliceResult => ({ status: "partial", stopped: null, processed: 2, remaining: 3, pages: 2, costEur: 0.1, relationships: 0, issues: [], halted: false, ...o });

describe("pilotage des tranches", () => {
  it("calcule l'avancement cumulé", () => {
    expect(progressOf({ processed: 2, remaining: 6 }, 0)).toEqual({ done: 2, total: 8, pct: 25 });
    expect(progressOf({ processed: 2, remaining: 4 }, 2)).toEqual({ done: 4, total: 8, pct: 50 });
    expect(progressOf({ processed: 0, remaining: 0 }, 0).pct).toBe(100);
  });
  it("continue seulement si une tranche de plus a un sens", () => {
    expect(shouldContinue(slice({}))).toBe(true);
    expect(shouldContinue(slice({ status: "done", remaining: 0 }))).toBe(false);
    expect(shouldContinue(slice({ stopped: "cost" }))).toBe(false);
    expect(shouldContinue(slice({ stopped: "month" }))).toBe(false);
    expect(shouldContinue(slice({ halted: true }))).toBe(false);
    expect(shouldContinue(slice({ processed: 0 }))).toBe(false); // aucun progrès : pas de boucle infinie
    expect(shouldContinue(slice({ status: "failed" }))).toBe(false);
  });
  it("enchaîne jusqu'à la fin et rend compte de chaque tranche", async () => {
    const seq = [slice({ remaining: 4 }), slice({ remaining: 2 }), slice({ status: "done", remaining: 0 })];
    const seen: number[] = [];
    const last = await driveCollection(async () => seq.shift()!, { onSlice: (_r, p) => seen.push(p.pct) });
    expect(last?.status).toBe("done");
    expect(seen).toEqual([33, 67, 100]);
  });
  it("s'arrête à l'annulation (départ de l'écran) : la collecte reste reprenable côté serveur", async () => {
    let calls = 0; let cancelled = false;
    await driveCollection(async () => { calls++; cancelled = true; return slice({}); }, { isCancelled: () => cancelled });
    expect(calls).toBe(1);
  });
  it("borne le nombre de tranches", async () => {
    let calls = 0;
    await driveCollection(async () => { calls++; return slice({}); }, { maxSlices: 5 });
    expect(calls).toBe(5);
  });
});

describe("adresses affichées", () => {
  it("n'accepte que http(s)", () => {
    expect(safeHref("https://exemple.fr/p?a=1")).toBe("https://exemple.fr/p?a=1");
    for (const bad of ["javascript:alert(1)", "data:text/html,x", "vbscript:x", "//evil", "", null, undefined, "pas une url"]) expect(safeHref(bad), String(bad)).toBeNull();
  });
});
