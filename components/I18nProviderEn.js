"use client";

// English pages: the dictionary comes with this component's JS file (downloaded once, cached by the
// browser across pages and visits) instead of being copied into every page's HTML.
import I18nProvider from "@/components/I18nProvider";
import CLIENT_EN from "@/lib/i18n/client-en";

export default function I18nProviderEn({ children }) {
  return <I18nProvider lang="en" dict={CLIENT_EN}>{children}</I18nProvider>;
}
