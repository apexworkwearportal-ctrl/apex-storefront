"use client";

// Gives client components the visitor's language and its dictionary (set once in app/[lang]/layout.js).
//   const t = useT();      t("cart.title"), t("common.items", { count: 3 })
//   const lang = useLang(); // "en" | "fr-CA" (for fmtDate)
import { createContext, useContext, useMemo } from "react";
import { createT, normalizeLang } from "@/lib/i18n";

const I18nContext = createContext({ lang: "en", dict: null });

export default function I18nProvider({ lang, dict, children }) {
  const value = useMemo(() => ({ lang: normalizeLang(lang), dict: dict || {} }), [lang, dict]);
  return <I18nContext.Provider value={value}>{children}</I18nContext.Provider>;
}

/** "en" | "fr-CA" */
export function useLang() {
  return useContext(I18nContext).lang;
}

/** t(key, vars) for the active language. Missing keys fall back to English, then to the key. */
export function useT() {
  const { lang, dict } = useContext(I18nContext);
  return useMemo(() => createT(dict, { lang }), [lang, dict]);
}
