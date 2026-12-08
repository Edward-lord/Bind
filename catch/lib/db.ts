// Accès Supabase uniquement côté serveur, avec la clé service role (RLS activé, aucune politique publique).
import "server-only";
import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { requireEnv } from "./env";

let client: SupabaseClient | null = null;

export function db(): SupabaseClient {
  if (!client) {
    client = createClient(requireEnv("SUPABASE_URL"), requireEnv("SUPABASE_SERVICE_ROLE_KEY"), {
      auth: { persistSession: false, autoRefreshToken: false },
    });
  }
  return client;
}

/** Lève une erreur lisible si la requête Supabase a échoué, sinon renvoie les données. */
export function must<T>(res: { data: T | null; error: { message: string } | null }, what = "la base"): T {
  if (res.error) throw new Error(`Erreur d'accès à ${what} : ${res.error.message}`);
  return res.data as T;
}

/** Lit toutes les lignes d'une requête paginée (Supabase limite à 1000 par appel). */
export async function selectAll<T>(
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  build: (from: number, to: number) => PromiseLike<{ data: any; error: { message: string } | null }>,
  pageSize = 1000,
  max = 20000,
): Promise<T[]> {
  const out: T[] = [];
  for (let from = 0; from < max; from += pageSize) {
    const res = await build(from, from + pageSize - 1);
    const rows = must(res) as T[];
    out.push(...rows);
    if (rows.length < pageSize) break;
  }
  return out;
}
