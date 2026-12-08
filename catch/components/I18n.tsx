"use client";
import { createContext, useContext, useCallback } from "react";
import { translate, type Lang } from "@/lib/i18n-core";

const Ctx = createContext<Lang>("fr");

export function I18nProvider({ lang, children }: { lang: Lang; children: React.ReactNode }) {
  return <Ctx.Provider value={lang}>{children}</Ctx.Provider>;
}

export function useLang(): Lang {
  return useContext(Ctx);
}

export function useT() {
  const lang = useContext(Ctx);
  return useCallback((s: string, vars?: Record<string, string | number>) => translate(lang, s, vars), [lang]);
}
