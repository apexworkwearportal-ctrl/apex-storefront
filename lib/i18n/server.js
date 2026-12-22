// Server-component i18n: the language comes from the app/[lang] root segment (next/root-params),
// which proxy.js fills from the apex_lang cookie ("en" | "fr"; the address bar never shows it).
// Reading it keeps pages static: each page is prerendered once per language.
//   import { getT, getLang } from "@/lib/i18n/server";
//   const t = await getT();          // in a server component or generateMetadata
//   t("home.heroTitle")
// NOT for route handlers (app/api/**), server actions or unstable_cache: Next.js does not give them
// root params. Route handlers use getRequestLang() from "@/lib/i18n/request" (the cookie); emails
// and scripts use createT(getMessages(lang), { lang }) from "@/lib/i18n" + "@/lib/i18n/messages".
import "server-only";
import { lang as rootLang } from "next/root-params";
import { createT, normalizeLang } from "./index.js";
import { getMessages } from "./messages/index.js";
import { langFromSegment } from "./route-lang.js";

/** "en" | "fr-CA" for the page being rendered. */
export async function getLang() {
  return langFromSegment(await rootLang());
}

/** { lang } for the page being rendered (kept for older callers). */
export async function getLangInfo() {
  return { lang: await getLang() };
}

/** The whole dictionary for a language; French gaps are already filled with English. */
export function getDictionary(lang) {
  return getMessages(lang);
}

/** t() for this page's language (or for `lang` when given). */
export async function getT(lang) {
  const l = lang ? normalizeLang(lang) : await getLang();
  return createT(getMessages(l), { lang: l });
}
