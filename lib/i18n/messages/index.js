// All message namespaces, merged into one dictionary per language: { common: {...}, nav: {...}, ... }.
// Every namespace already has an en and a fr-CA file (empty {} until its package fills it), so
// packages only edit their own <ns>.en.js / <ns>.fr-CA.js and never this file.
// Server-side only in practice (server components, emails, scripts): client components get their
// dictionary from <I18nProvider> and must NOT import this file (it would ship both languages).
import { deepMerge, normalizeLang } from "../index.js";

import commonEn from "./common.en.js";
import commonFr from "./common.fr-CA.js";
import navEn from "./nav.en.js";
import navFr from "./nav.fr-CA.js";
import footerEn from "./footer.en.js";
import footerFr from "./footer.fr-CA.js";
import homeEn from "./home.en.js";
import homeFr from "./home.fr-CA.js";
import aboutEn from "./about.en.js";
import aboutFr from "./about.fr-CA.js";
import landingEn from "./landing.en.js";
import landingFr from "./landing.fr-CA.js";
import catalogEn from "./catalog.en.js";
import catalogFr from "./catalog.fr-CA.js";
import productEn from "./product.en.js";
import productFr from "./product.fr-CA.js";
import optionsEn from "./options.en.js";
import optionsFr from "./options.fr-CA.js";
import apparelEn from "./apparel.en.js";
import apparelFr from "./apparel.fr-CA.js";
import uploadEn from "./upload.en.js";
import uploadFr from "./upload.fr-CA.js";
import cartEn from "./cart.en.js";
import cartFr from "./cart.fr-CA.js";
import checkoutEn from "./checkout.en.js";
import checkoutFr from "./checkout.fr-CA.js";
import accountEn from "./account.en.js";
import accountFr from "./account.fr-CA.js";
import contactEn from "./contact.en.js";
import contactFr from "./contact.fr-CA.js";
import errorsEn from "./errors.en.js";
import errorsFr from "./errors.fr-CA.js";
import taxEn from "./tax.en.js";
import taxFr from "./tax.fr-CA.js";
import emailEn from "./email.en.js";
import emailFr from "./email.fr-CA.js";

export const NAMESPACES = [
  "common", "nav", "footer", "home", "about", "landing", "catalog", "product", "options", "apparel",
  "upload", "cart", "checkout", "account", "contact", "errors", "tax", "email",
];

/** Raw English messages per namespace (source of truth). */
export const EN_MESSAGES = {
  common: commonEn, nav: navEn, footer: footerEn, home: homeEn, about: aboutEn, landing: landingEn,
  catalog: catalogEn, product: productEn, options: optionsEn, apparel: apparelEn, upload: uploadEn,
  cart: cartEn, checkout: checkoutEn, account: accountEn, contact: contactEn, errors: errorsEn,
  tax: taxEn, email: emailEn,
};

/** Raw French messages per namespace (may have gaps; getMessages fills them with English). */
export const FR_MESSAGES = {
  common: commonFr, nav: navFr, footer: footerFr, home: homeFr, about: aboutFr, landing: landingFr,
  catalog: catalogFr, product: productFr, options: optionsFr, apparel: apparelFr, upload: uploadFr,
  cart: cartFr, checkout: checkoutFr, account: accountFr, contact: contactFr, errors: errorsFr,
  tax: taxFr, email: emailFr,
};

let frMerged = null;

/** The dictionary for "en" or "fr-CA". French keys that are missing fall back to English. */
export function getMessages(lang) {
  if (normalizeLang(lang) !== "fr-CA") return EN_MESSAGES;
  if (!frMerged) frMerged = deepMerge(EN_MESSAGES, FR_MESSAGES);
  return frMerged;
}
