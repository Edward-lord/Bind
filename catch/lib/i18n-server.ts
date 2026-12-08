import "server-only";
import { cookies } from "next/headers";
import { LANG_COOKIE, normalizeLang, translate, type Lang } from "./i18n-core";

export async function getLang(): Promise<Lang> {
  return normalizeLang((await cookies()).get(LANG_COOKIE)?.value);
}

export async function getT() {
  const lang = await getLang();
  return (s: string, vars?: Record<string, string | number>) => translate(lang, s, vars);
}
