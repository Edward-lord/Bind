// Pilotage côté écran d'une collecte par tranches (P3-7). Sans dépendance navigateur : testable.
// La collecte vit côté serveur (jobs) : quitter l'écran n'a aucun effet sur ce qui est fait ; « Reprendre » relance la boucle.
import type { SliceResult } from "./collection";

export type Progress = { done: number; total: number; pct: number };

/** Avancement à partir de l'état renvoyé par la tranche. */
export function progressOf(r: Pick<SliceResult, "remaining" | "processed">, soFarDone: number): Progress {
  const done = soFarDone + r.processed;
  const total = done + r.remaining;
  return { done, total, pct: total === 0 ? 100 : Math.round((done / total) * 100) };
}

/** Une tranche de plus a-t-elle un sens ? Non si terminé, arrêté par un plafond, suspendu, ou sans progrès. */
export function shouldContinue(r: SliceResult): boolean {
  return r.status === "partial" && !r.stopped && !r.halted && r.remaining > 0 && r.processed > 0;
}

export type DriveOptions = { onSlice?: (r: SliceResult, p: Progress) => void; isCancelled?: () => boolean; maxSlices?: number };

/** Enchaîne les tranches jusqu'à la fin, un arrêt utile ou l'annulation (départ de l'écran). Renvoie la dernière tranche. */
export async function driveCollection(run: () => Promise<SliceResult>, opts: DriveOptions = {}): Promise<SliceResult | null> {
  let last: SliceResult | null = null;
  let done = 0;
  for (let i = 0; i < (opts.maxSlices ?? 200); i++) {
    if (opts.isCancelled?.()) break;
    last = await run();
    const p = progressOf(last, done);
    done = p.done;
    opts.onSlice?.(last, p);
    if (!shouldContinue(last)) break;
  }
  return last;
}
