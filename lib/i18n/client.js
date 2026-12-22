// Browser-only helpers for the language choice (used by LanguageSwitch and LanguagePrompt).
import { langCookieString, langFromCookieString, normalizeLang } from "./index.js";

/** Writes apex_lang (Path=/, 1 year, SameSite=Lax; Secure on https). */
export function setLangCookie(lang) {
  if (typeof document === "undefined") return;
  document.cookie = langCookieString(lang, { secure: window.location.protocol === "https:" });
}

/** The cookie value in this browser, or null when the visitor never chose. */
export function readLangCookie() {
  if (typeof document === "undefined") return null;
  return langFromCookieString(document.cookie);
}

/**
 * Saves the choice and reloads the page so every server and client part renders in that language.
 * A full reload (not router.refresh) because of the 30 s client router cache and prefetched pages.
 */
export function switchLang(lang) {
  setLangCookie(normalizeLang(lang));
  window.location.reload();
}
