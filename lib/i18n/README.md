# i18n (English + Quebec French)

Two languages: `en` (default) and `fr-CA` (Québécois). Same URLs for both (no `/fr` routes).
The choice lives in the cookie `apex_lang` (`en` | `fr-CA`; Path=/, 1 year, SameSite=Lax, not httpOnly).
No cookie = English, and also "never chose" (Quebec visitors then get the one-time popup).

## How a page gets its language (static pages, no /fr in the address)

- Every page lives in `app/[lang]/` (`[lang]` = `en` | `fr`, internal only). `app/[lang]/layout.js` is
  the root layout; `generateStaticParams` returns both values and `dynamicParams = false`, so pages
  that read no request data are prerendered twice (`/en/about`, `/fr/about`) and served as static files.
- `proxy.js` runs on every page request (not `/api`, `/_next` or files): it rewrites `/<path>` to
  `/fr/<path>` when `apex_lang` is French, otherwise `/en/<path>` (page, prefetch and RSC requests;
  query string kept). `/en/...` and `/fr/...` typed in the address bar get a 307 (temporary) to
  the address without it (one hop when that is an old category URL). `/admin` always renders in English.
- Server components read the language with `getLang()` / `getT()` (`next/root-params`), never with
  `cookies()` or `headers()`: either would make the page dynamic again.
- Quebec popup: `proxy.js` sets a short `apex_geo=qc` cookie (1 hour) for visitors in Quebec (Vercel
  geo headers, `lib/i18n/geo.js`; `APEX_FORCE_GEO=QC` outside production) who have no `apex_lang`.
  `components/LanguagePrompt.js` reads `document.cookie` after hydration, so the server renders nothing.
- Switching language (`switchLang`) writes the cookie and does a full reload: the next request is
  rewritten to the other language, and the client router cache (keyed by the visible URL) is dropped.
- Client components that need the current path use `useSitePathname()` (`lib/use-site-pathname.js`),
  not `usePathname()`: on prerendered pages the server sees `/en/about`, the browser `/about`.
- Unknown addresses: `app/[lang]/[...missing]/page.js` calls `notFound()`, so the 404 page
  (`app/[lang]/not-found.js`) shows in the visitor's language with status 404. Addresses the proxy
  skips (ending in a file extension, e.g. `/apple-touch-icon.png`) can reach `app/[lang]` with a bogus
  `lang`: the root layout and the home page call `notFound()` unless it is `en` or `fr`.
- Metadata routes stay at the app root: `app/sitemap.js` (/sitemap.xml), `app/apparel/sitemap.js`
  (/apparel/sitemap.xml); route handlers stay in `app/api`.

## Files

| File | What |
|---|---|
| `lib/i18n/index.js` | Pure helpers: `createT`, `apiErrorText`, `fmtDate`, `fmtMoney`, `fmtNumber`, `normalizeLang`, cookie helpers. Import anywhere. |
| `lib/i18n/server.js` | Server components only: `getLang()`, `getLangInfo()`, `getDictionary(lang)`, `getT()` (from the `[lang]` root param). |
| `lib/i18n/request.js` | Route handlers (`app/api/**`): `getRequestLang()` from the `apex_lang` cookie. |
| `lib/i18n/route-lang.js` | Pure helpers for `proxy.js` and the popup: `langSegmentFor`, `stripLangPrefix`, `publicPathname`, cookie checks. |
| `lib/i18n/client.js` | Browser: `setLangCookie(lang)`, `readLangCookie()`, `switchLang(lang)` (cookie + full reload). |
| `lib/i18n/geo.js` | `isQuebec(headers)` from Vercel geo headers (used by `proxy.js`); `APEX_FORCE_GEO=QC` forces it outside production. |
| `lib/i18n/messages/<ns>.en.js` / `<ns>.fr-CA.js` | The strings, one pair of files per namespace. |
| `lib/i18n/messages/index.js` | Merges all namespaces (`getMessages(lang)`). Already lists every namespace: do not edit. |
| `components/I18nProvider.js` | Client context set in `app/[lang]/layout.js`: `useT()`, `useLang()`. |
| `components/LanguagePrompt.js` | One-time bilingual popup for Quebec (mounted in the layout, decided in the browser from `apex_geo`; never on /admin). |
| `components/LanguageSwitch.js` | Header switch: `variant="compact"` (EN \| FR, desktop utility bar), `"toggle"` (phone header row), `"row"` (mobile drawer). Mounted by Header.js. |
| `scripts/i18n-check.mjs` | `npm run i18n:check`: key parity, `{vars}`, leftover English in JSX. |

## Server component / generateMetadata

```js
import { getT, getLang } from "@/lib/i18n/server";

export default async function Page() {
  const t = await getT();
  const lang = await getLang(); // for fmtDate
  return <h1>{t("home.heroTitle")}</h1>;
}
```

This reads the `[lang]` root param, so the page stays static (one copy per language).
Metadata in `app/[lang]/layout.js` stays English on purpose (Google crawls without a cookie).

## Client component

```js
"use client";
import { useT, useLang } from "@/components/I18nProvider";
import { fmtDate, fmtMoney } from "@/lib/i18n";

const t = useT();
const lang = useLang();
t("cart.checkout");
t("common.items", { count: n });
fmtDate(order.createdAt, lang);
fmtMoney(total); // "$37.14" in both languages
```

Client components must NOT import `lib/i18n/messages` (it would ship both languages); the provider
already has the active dictionary (French with English filled in for missing keys).

Shared components without `"use client"` that render inside both server and client trees: take `t`
(or ready strings) as a prop, or become client components.

## Outside a request (emails, API routes, scripts)

```js
import { createT } from "@/lib/i18n";
import { getMessages } from "@/lib/i18n/messages";
const t = createT(getMessages(order.locale), { lang: order.locale });
```

In a route handler read the language with `getRequestLang()` from `lib/i18n/request` (the
`apex_lang` cookie), or `langFromCookieString(req.headers.get("cookie"))`, e.g. to store
`order.locale`. `getLang()` / `getT()` from `lib/i18n/server` throw in route handlers (no root params).

## Where to put strings

- Each package owns its namespaces and edits only `lib/i18n/messages/<ns>.en.js` and `<ns>.fr-CA.js`.
  Namespaces: `common, nav, footer, home, about, landing, catalog, product, options, apparel, upload,
  cart, checkout, account, contact, errors, tax, email`. All files exist already (empty `{}`).
- File shape: `const messages = { key: "Text", group: { key: "Text" } }; export default messages;`
- Keys are camelCase; call them as `namespace.key` or `namespace.group.key`: `t("cart.summary.title")`.
- `common` holds shared words (Close, Cancel, Continue, Quantity, Subtotal, …). Reuse them before adding new ones.
- Keep the same keys in both files. French text must keep the same `{vars}`.
- Write English first, exactly as the current UI text (English output must not change).

## Interpolation and plurals

- `{name}` is replaced by `vars.name` as-is. Format numbers yourself first: `t("x", { total: fmtMoney(v) })`.
- Plurals: pass a numeric `count` and define `key_one` and `key_other`:
  `items_one: "{count} item"`, `items_other: "{count} items"` → `t("cart.items", { count: n })`.
  French treats 0 and 1 as singular (`0 article`). If only `key_other` exists it is used for all counts.

## Numbers, prices, dates

- `fmtMoney(n)` → `$37.14`, `$1,234.50`; `fmtNumber(n)` → `1,000`. Always en-CA, also in French (owner decision).
- `fmtDate(d, lang, opts?)` → `December 21, 2026` / `21 décembre 2026`. Accepts Date, ISO string, millis or a
  Firestore Timestamp. Default time zone America/Toronto so server and browser match (no hydration warning).

## API errors

Routes keep sending English plus a stable code: `{ error: "Promo code expired", code: "promo_expired", params: { date } }`.
The client shows it with:

```js
import { apiErrorText } from "@/lib/i18n";
setError(apiErrorText(t, body, t("common.error")));
```

That uses `errors.<code>` when the dictionary has it, else the English `error`, else the fallback.
Codes are snake_case and go in `errors.en.js` / `errors.fr-CA.js`.

## Language switch / popup

- `switchLang("fr-CA")` writes the cookie and does `window.location.reload()` (full reload, because of the 30 s client router cache).
- The popup is decided in the browser, never on the server: `proxy.js` sets `apex_geo=qc` when `isQuebec(request.headers)`
  and there is no `apex_lang` cookie; `components/LanguagePrompt.js` reads `document.cookie` after hydration
  (shows when `apex_geo=qc` and no `apex_lang`), never on `/admin`. Any close = English.
  Never call `headers()` or `cookies()` in a page or layout to check this: every page would become dynamic again.
- Local test of the popup: `APEX_FORCE_GEO=QC` (ignored in production). To see it again, delete the `apex_lang` cookie.

## What stays English

- Brand names (Gildan, Bella+Canvas, Port Authority, SinaLite stock names like "14pt Profit Maximizer"), "Apex Workwear".
- Email addresses, phone numbers, street addresses, SKUs, sizes (XL), measurements, size charts, supplier colour names, prices.
- Legal pages (privacy, terms, refunds), hero banner images, all of `/admin`, staff/admin emails, the site metadata for Google.
- Values used for matching or saved on orders: ids, order statuses, ship method names, `optionSummary`.
  Translate only at render time, never inside cached data (`remember()`, live lists, catalog caches).
- Product / category text from the database: French only where a translation exists (see "Database content" below).
- Mark an intentional English line in JSX with `// i18n-ignore` (or `{/* i18n-ignore */}`) so `i18n:check` skips it.

## Database content (products, categories, apparel category pages)

French for text that lives in Firestore is kept apart from the English documents (the S&S refresh
rewrites `ss_products` whole, so `*_fr` fields there would be lost).

- Store: collection `translations`, one document per item, id `<kind>__<id>`:
  `{ fr: { name, title, shortDescription, description, longDescription, introText, seoTitle, seoDescription, features: [], faqs: [{ q, a }] }, sourceHash, status: "machine" | "reviewed", updatedAt }`.
  Kinds: `print` (products), `category` (categories), `ss` (ss_products), `apparel` (apparel_products),
  `apparelCategory` (settings/apparel_category_pages, keyed by taxonomy id, e.g. `apparelCategory__polos`).
  `title` = the S&S card title (cardTitle). Every fr field is optional; empty = English.
- On this computer (`next dev`, local preview) the site reads `.data/translations-local.json` instead
  (same shape: `{ "<kind>__<id>": { fr, … } }`), never live data. Only the server reads translations
  (Admin SDK), so no firestore.rules change.
- `lib/i18n/content.js` (pure): `localizeWith(table, doc, kind, lang)`, `localizeCard`, `localizeApparelCards`,
  `frText`, `frFaqs`, `frTextFields`. `lib/i18n-content.js` (server): `getContentTable(lang)` (null for
  English; read at most once a minute) and `localize(doc, kind, lang)`. English always gets the very same object.
- Applied at render only: product pages (the layout sends `text` = only the French fields; the client page
  shows `{ ...product, ...text }` and still puts the English product in the cart), print / apparel
  category pages (names, intro, FAQs, product cards), home tiles and cards, /products cards, /api/search
  results, apparel grid cards (/api/apparel/browse). Never inside `remember()` / live lists, never in
  cart lines, orders, metadata, JSON-LD, breadcrumbs or the Merchant feed. Cards keep the English name in
  `nameEn` for analytics.
- A field whose English repeats another field (longDescription === description) takes that field's French.

Scripts:

- `node --env-file=.env.local scripts/i18n-export-content.mjs`: READ-ONLY. Writes the English text customers
  see (hidden items left out) to `.data/i18n-source/chunk-NNN.json` (~6,000 words each:
  `{ items: [{ key, fields, sourceHash }] }`) and `index.json` (chunks, items, words per kind).
  Translate each chunk's `fields` into `.data/translations-local.json` under the same key, with its `sourceHash`.
- `node --env-file=.env.local scripts/i18n-import-translations.mjs` (agency developers): dry run by default
  (counts per kind). Writing LIVE Firestore needs both `--write` and `CONFIRM_LIVE=yes`. Options:
  `--file=`, `--only=print,category`, `--reviewed-only`.

## Responsive

French is ~25% longer. Never shrink fonts. Let text wrap: `min-width: 0` on flex children,
`text-wrap: balance` on headings, buttons with `white-space: normal`. Check 320 / 375 / 768 px.
Do not change the English layout.
