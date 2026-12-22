// The English dictionary for the browser (every namespace except email, which only the server sends).
// Loaded as its own cached JS file by components/I18nProviderEn.js, so pages do not carry it inline.
import common from "./messages/common.en.js";
import nav from "./messages/nav.en.js";
import footer from "./messages/footer.en.js";
import home from "./messages/home.en.js";
import about from "./messages/about.en.js";
import landing from "./messages/landing.en.js";
import catalog from "./messages/catalog.en.js";
import product from "./messages/product.en.js";
import options from "./messages/options.en.js";
import apparel from "./messages/apparel.en.js";
import upload from "./messages/upload.en.js";
import cart from "./messages/cart.en.js";
import checkout from "./messages/checkout.en.js";
import account from "./messages/account.en.js";
import contact from "./messages/contact.en.js";
import errors from "./messages/errors.en.js";
import tax from "./messages/tax.en.js";

const CLIENT_EN = { common, nav, footer, home, about, landing, catalog, product, options, apparel, upload, cart, checkout, account, contact, errors, tax };
export default CLIENT_EN;
