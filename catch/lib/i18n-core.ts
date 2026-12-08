// Langue FR/EN : les chaînes françaises sont les clés du dictionnaire anglais (lib/i18n-en.ts).
import { EN } from "./i18n-en";

export type Lang = "fr" | "en";
export const LANG_COOKIE = "lang";

export function translate(lang: Lang, s: string, vars?: Record<string, string | number>): string {
  let out = lang === "en" ? EN[s] ?? s : s;
  if (vars) for (const [k, v] of Object.entries(vars)) out = out.replaceAll(`{${k}}`, String(v));
  return out;
}

export function normalizeLang(v: string | undefined | null): Lang {
  return v === "en" ? "en" : "fr";
}
