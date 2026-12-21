// Assemblage de production : clés lues dans l'environnement (jamais journalisées), clients réels.
import "server-only";
import Anthropic from "@anthropic-ai/sdk";
import { runSlice, type SliceResult } from "./collection";
import { supabaseCollectionStore } from "./collection-store";
import { claudeExtractor } from "./extraction";
import { firecrawlFromKey } from "./firecrawl";
import { env, requireEnv } from "./env";

export const DEFAULT_MONTHLY_BUDGET_EUR = 50; // hypothèse à confirmer (MONTHLY_BUDGET_EUR)

export function monthlyBudgetEur(): number {
  const v = Number(env("MONTHLY_BUDGET_EUR"));
  return Number.isFinite(v) && v > 0 ? v : DEFAULT_MONTHLY_BUDGET_EUR;
}

export async function runCollectionSlice(jobId: string): Promise<SliceResult> {
  const firecrawlKey = requireEnv("FIRECRAWL_API_KEY");
  const anthropicKey = requireEnv("ANTHROPIC_API_KEY");
  return runSlice(
    {
      store: supabaseCollectionStore(),
      source: firecrawlFromKey(firecrawlKey),
      extractor: claudeExtractor({ client: new Anthropic({ apiKey: anthropicKey, maxRetries: 2, timeout: 45_000 }) }),
      monthlyCapEur: monthlyBudgetEur(),
    },
    jobId,
  );
}
