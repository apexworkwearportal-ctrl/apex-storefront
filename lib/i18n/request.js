// Route-handler i18n (app/api/**): reads the apex_lang cookie of the request. Pages and server
// components use lib/i18n/server.js instead (root params, keeps them static).
//   import { getRequestLang } from "@/lib/i18n/request";
//   const lang = await getRequestLang();   // "en" | "fr-CA"
import "server-only";
import { cookies } from "next/headers";
import { LANG_COOKIE, normalizeLang } from "./index.js";

/** "en" | "fr-CA" from the request's apex_lang cookie (no cookie = "en"). */
export async function getRequestLang() {
  const store = await cookies();
  return normalizeLang(store.get(LANG_COOKIE)?.value);
}
