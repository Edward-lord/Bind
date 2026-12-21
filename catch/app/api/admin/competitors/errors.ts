import { fail } from "@/lib/api";
import { CompetitorError } from "@/lib/competitors";

/** Convertit les erreurs métier des concurrents en réponses lisibles (400, 404, 409). */
export function competitorErrors<A extends unknown[]>(fn: (...a: A) => Promise<Response>) {
  return async (...a: A): Promise<Response> => {
    try { return await fn(...a); }
    catch (e) { if (e instanceof CompetitorError) return fail(e.status, e.message); throw e; }
  };
}
