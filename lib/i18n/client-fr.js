// The French dictionary for the browser (every namespace except email); missing French keys fall back
// to English. Loaded as its own cached JS file by components/I18nProviderFr.js (French pages only).
import { deepMerge } from "./index.js";
import CLIENT_EN from "./client-en.js";
import common from "./messages/common.fr-CA.js";
import nav from "./messages/nav.fr-CA.js";
import footer from "./messages/footer.fr-CA.js";
import home from "./messages/home.fr-CA.js";
import about from "./messages/about.fr-CA.js";
import landing from "./messages/landing.fr-CA.js";
import catalog from "./messages/catalog.fr-CA.js";
import product from "./messages/product.fr-CA.js";
import options from "./messages/options.fr-CA.js";
import apparel from "./messages/apparel.fr-CA.js";
import upload from "./messages/upload.fr-CA.js";
import cart from "./messages/cart.fr-CA.js";
import checkout from "./messages/checkout.fr-CA.js";
import account from "./messages/account.fr-CA.js";
import contact from "./messages/contact.fr-CA.js";
import errors from "./messages/errors.fr-CA.js";
import tax from "./messages/tax.fr-CA.js";

const CLIENT_FR = deepMerge(CLIENT_EN, { common, nav, footer, home, about, landing, catalog, product, options, apparel, upload, cart, checkout, account, contact, errors, tax });
export default CLIENT_FR;
