# Parity checklist: ss-catalog package

Contract: `inventory/apparel-orders.md` §5 (S&S Catalog), plus the S&S rows of §6.3, §7, §8, §9.
Files: `app/[lang]/(site)/admin/apparel/ss/page.js` (P), `page.module.css` next to it (new, tokens only),
`components/admin/SsAdminParts.js` (SAP), `components/admin/DecorationSettings.js` (DS),
`components/admin/SsInvoices.js` (SI), `components/admin/SsApiKeysCard.js` (KEY).
Line numbers are in the new code.

Money check: every in-browser price expression was compared with the backup copy line by line
(`ex`, `side`, `area`, `small`, `n()`, oversize `Math.max(0, 144 - area)`, tier example
`examplePrice * (1 - …)`, Add tier `(…|| 12) * 2` / `+ 3`, `effective(row)`, embroidery `cols`,
Min qty / Embroidery setup blur rules, payload bodies). All identical; only the JSX around them changed.

## Load and routing

| # | Item | Status | Where |
|---|---|---|---|
| 1 | `GET /api/admin/ss/meta` (configured, apiHost, apiError, brands, settings, storeMode) | KEPT | P:164 |
| 2 | `GET /api/admin/ss/products` | KEPT | P:177 |
| 3 | `GET /api/admin/ss/settings` for `shippingMethods` | KEPT | P:188 |
| 4 | Seven views: browse, added, tiers, decoration, print, settings, invoices | MOVED | now `?tab=` (P:119 `tabFrom`), the shell's sidebar/pill tabs pick them; the page's own tab bar is removed |
| 5 | Default view Browse; no-`?tab` URL still lands on Browse | KEPT | P:34 `tabFrom` (unknown → browse) |
| 6 | Extra tab spellings (products, pricing, volume, print-areas, ordering…) | NEW | P:33 `TAB_ALIASES` |
| 7 | "Added products (N)" tab count | MOVED | shell sidebar badge `ssAdded` + S&S added subtitle count (P:629) |
| 8 | `useSearchParams` wrapped in Suspense | NEW | P:991 |

## Header (all views)

| # | Item | Status | Where |
|---|---|---|---|
| 9 | Title + description (2× cost plus decoration, customers see final price, Apparel catalog unaffected) | KEPT | Browse header subtitle P:524-530; each view has its own PageHeader (design wording) |
| 10 | Status chip "Connected · host" / "S&S API error" / "S&S API keys missing" | KEPT | P:488 `connectionPill` (Browse, S&S added) |
| 11 | "Local test storage" chip with tooltip | KEPT | P:493 `localPill` (every view) |
| 12 | Missing keys card with link to Settings + how to get keys | KEPT | P:499-503; link now `/admin/settings?tab=suppliers` (GAPS A) |
| 13 | metaError banner | KEPT | P:498 |
| 14 | API error banner | KEPT | P:505 |
| 15 | "Live S&S orders on / S&S test orders" pill on Browse (design) | NEW | P:534 (read-only) |

## 5.1 Browse S&S

| # | Item | Status | Where |
|---|---|---|---|
| 16 | Search text, submits on Enter or Search button (form onSubmit, resets page) | KEPT | P:531-542 |
| 17 | Brand select from `meta.brands`, resets page | KEPT | P:537 |
| 18 | Category TaxonomySelect, resets page | KEPT | P:541 |
| 19 | All filters disabled when not configured | KEPT | P:535-542 |
| 20 | `GET /api/admin/ss/catalog?search&brand&cat&page&pageSize=24` effect with cancel | KEPT | P:194-211 |
| 21 | Sticky selection bar: "N selected", Add selected, Clear | KEPT | P:546-551 (sticky on desktop, static on phones) |
| 22 | "Added styles are placed in categories automatically" hint | KEPT | P:548 |
| 23 | Import result note (added / refreshed / failed) | KEPT | P:552 |
| 24 | Style card: image, select checkbox, Added / New badge | KEPT | P:576-583 |
| 25 | brand · style, title, colours, sizes, base category | KEPT | P:585-587 |
| 26 | Cost from $ (admin only) and Sells from $ | KEPT | P:589-590 |
| 27 | Quick add / Refresh from S&S per card with busy spinner | KEPT | P:592-601 |
| 28 | Import `POST /api/admin/ss/import {styleIds}` in batches of 20, then loadAdded + mark imported | KEPT | P:228-255 (verbatim) |
| 29 | "N styles" + "updating…", Page x of y, Previous / Next | KEPT | P:611-613 `Pager` |
| 30 | Empty "No S&S styles match…" | KEPT | P:604-606 |
| 31 | Loading state | KEPT | P:555-565 (skeleton cards) |
| 32 | Browse error | KEPT | P:554 |
| 33 | Filter grid collapses under 760px | KEPT | page.module.css `.filters` (one column ≤860px); cards 4 → 3 → 2 across |

## 5.2 S&S added

| # | Item | Status | Where |
|---|---|---|---|
| 34 | Category filter ("Show") with "N of M" | KEPT | P:663, P:670 (same `inCat` rule, P:399) |
| 35 | Image, brand · style, name `nameOverride || title || name` | KEPT | table P:719-726, panel P:766-772 |
| 36 | Category label, colours, sizes, cost min–max, sells-from, last synced | KEPT | table P:722-737, panel head P:768, facts P:805-807 |
| 37 | View → `/apparel/<id>` new tab | KEPT | P:823 |
| 38 | Refresh one (`POST import`, one style) | KEPT | P:273, button P:824 |
| 39 | Remove: confirm, then `DELETE /api/admin/ss/products?id=` | KEPT | P:291-309 (same text, now the kit confirm), button P:826 |
| 40 | Visible in shop (`isVisible`) | KEPT | panel SwitchRow P:785 + table Shop switch P:740 |
| 41 | Category (`CategorySelect`, "Auto: <label>") | KEPT | P:789 |
| 42 | Min. qty, saved on blur, empty = global | KEPT | P:795 (blur rule verbatim) |
| 43 | Embroidery setup fee, saved on blur, empty = global | KEPT | P:799 (blur rule verbatim) |
| 44 | Decoration ticks DTF / Screen / Embroidery, at least one stays ticked | KEPT | DS:45-71 (`MethodBox` disabled rule DS:31) |
| 45 | "Category default (<cat>)" → `decorationMethods: null`; unticking → own ticks | KEPT | DS:55-62 (Segmented Category default / Custom), source shown DS:67 |
| 46 | "Pricing, print areas & SEO" expander | MOVED | right panel tabs Shop / Pricing / Print areas / SEO / Google Merchant (P:776-781) |
| 47 | Sub-tabs Product details / Google Merchant; `MerchantListingTab source="ss"` | MOVED | panel tab "Google Merchant" → SAP:301 |
| 48 | Volume pricing radios global / custom / none; TiersEditor; global summary; Save pricing → PATCH `{tierMode, customTiers}` | KEPT | SAP:303-323 |
| 49 | Print areas Front/Back previews, Adjust for this product (calibration modal → PATCH `{printOverrides}`) | KEPT | SAP:325-346, modal SAP:367-381 |
| 50 | Use template again → PATCH `{printOverrides:null}` | KEPT | SAP:341-344 |
| 51 | SEO: Page title 65, Meta 160, Short 240, Long 5000, counters, generated placeholder; Save text → PATCH `{seo}` | KEPT | SAP:283-298, SAP:350-363 |
| 52 | SsProductMore remount key `id + tierMode + seo` | KEPT | P:813 |
| 53 | States: loading, error, "No S&S products yet…" | KEPT | P:635-644 |
| 54 | Patch errors as `alert()` | KEPT | P:267, P:285, P:305 |
| 55 | Busy row fades, buttons disabled | KEPT | P:712, P:764, `disabled={Boolean(rowBusy)}` |
| 56 | All / In shop / Hidden segmented, search, method filter, 25 a page | NEW | P:648-669, P:400-410, Pager P:754 |
| 57 | Bulk Show / Hide / Refresh / Remove… with a confirm stating the count | NEW | P:427-486 (same PATCH / import-by-20 / DELETE calls) |
| 58 | Master-detail panel (moves under the list on phones and scrolls into view) | NEW | P:761-836, P:213-217 |

## 5.3 Volume pricing (`?tab=tiers`)

| # | Item | Status | Where |
|---|---|---|---|
| 59 | Global TiersEditor: From qty, % off 0–60 step 0.5, example per row, remove, Add tier (×2 qty, +3%) | KEPT | SAP:87-125 |
| 60 | PrintPricingEditor: cost/sq in, front/back markup, small-order up to N (0 = off) + markups, standard area, oversize $ | KEPT | SAP:45-84 |
| 61 | Live worked example (side size, front/back, small order, oversize example) | KEPT | SAP:72-79 (verbatim) |
| 62 | Save pricing → `POST /api/admin/ss/settings {settings:{tiers, printPricing}}`, reload products | KEPT | P:321-335 |
| 63 | Confirm before saving ("Save pricing…") | NEW | P:364-371 (rule 7) |

## 5.4 Decoration prices (`?tab=decoration`)

| # | Item | Status | Where |
|---|---|---|---|
| 64 | Methods by category: every department + subcategory, muted when inherited | KEPT | DS:197-226 |
| 65 | "Reset to all three" / "Follow department" | KEPT | DS:218-222 |
| 66 | Screen printing: setup a screen, minimum, markup, cost table From qty × 1–4 colours | KEPT | DS:234-244, ScreenTable DS:74 |
| 67 | Embroidery: setup, minimum, markup, stitches/sq in, minimum stitches, above-table per 1,000, contact-us-from, cost table with Contact us column | KEPT | DS:248-262, EmbroideryTable DS:98 |
| 68 | Save → `POST /api/admin/ss/settings {settings:{decorationCategoryMethods, screenPrint, embroidery}}`, then reload products | KEPT | DS:153-169, P:891 |
| 69 | Confirm before saving ("Save decoration settings…") | NEW | DS:172-180 |

## 5.5 Print areas (`?tab=print`)

| # | Item | Status | Where |
|---|---|---|---|
| 70 | Explainer note | KEPT | SAP:192-198 |
| 71 | One card per PRINT_TEMPLATE_GROUPS: Adjusted by you / Built-in default, product count, sample name | KEPT | SAP:202-218 |
| 72 | Front / Back previews (collar point + box) | KEPT | SAP:219-223, PrintAreaPreview SAP:129 |
| 73 | Adjust (disabled until a product of that type exists) → AdminGarmentCalibration "applies to all" | KEPT | SAP:224-238, SAP:244-264 |
| 74 | Default (reset) button when custom | KEPT | SAP:211 "Reset to default…" |
| 75 | Confirm before reset | NEW | SAP:176-187 |
| 76 | Save → `POST /api/admin/ss/settings {settings:{printTemplates}}`, reload products | KEPT | P:901-905 |

## 5.6 S&S ordering (`?tab=settings`)

| # | Item | Status | Where |
|---|---|---|---|
| 77 | Live S&S orders switch (red when ON) with ON/OFF text | KEPT | P:922-930 |
| 78 | Confirm when turning Live S&S orders ON (GAPS C12) | NEW | P:383-395 |
| 79 | Default shipping address (Company, Attention, Street, City, Province, Postal) | KEPT | P:932-941 |
| 80 | Default billing address + Same as shipping (copies, country CA) | KEPT | P:943-958 |
| 81 | Shipping method select, Confirmation email, Minimum order | KEPT | P:963-974 |
| 82 | Payment: login email (clears card), Find saved cards → `GET payment-profiles?email=`, auto-select single card, Pay with | KEPT | P:42-86 |
| 83 | Save settings → `POST /api/admin/ss/settings` with the same 9 fields | KEPT | P:337-353 |
| 84 | Confirm before saving ("Save settings…", states live/test) | NEW | P:373-381 |

## 5.7 S&S invoices (`?tab=invoices`)

| # | Item | Status | Where |
|---|---|---|---|
| 85 | Opening the view imports straight away (`POST /api/admin/ss/invoices {}`) | KEPT | SI:101-114 |
| 86 | From / To dates + Import from S&S | KEPT | SI:124-126, button in header SI:116 |
| 87 | Result line: N invoices (range), Saved on N orders / Local development shown only | KEPT | SI:127-132 |
| 88 | Table: Invoice + S&S order, Date, PO, Our order link `/admin/orders/apparel/<id>` or No match, Status + delivery, Tracking, Pcs, Total | KEPT | SI:141-160 |
| 89 | PDF → `GET /api/admin/ss/invoices/[n]/pdf` blob in a new tab | KEPT | SI:16-39 |
| 90 | Expand: lines (style, colour, size, ordered, shipped amber when short, price, SKU) + subtotal/shipping/tax/total/terms | KEPT | SI:162-180, Lines SI:45 |
| 91 | Empty "No S&S invoices in this period." | KEPT | SI:189 |
| 92 | Inline errors | KEPT | SI:136 (ErrorState with retry) |
| 93 | `OrderSsInvoices` / `InvoicePdfButton` exports unchanged (props same) | KEPT | SI:68, SI:16 |

## SsApiKeysCard (rendered on Settings › Suppliers; default export, no props)

| # | Item | Status | Where |
|---|---|---|---|
| 94 | `GET /api/admin/ss/credentials` status; Connected / Not connected | KEPT | KEY:27, KEY:94 |
| 95 | Source line + masked account + "API key saved" | KEPT | KEY:98-102 |
| 96 | Local test mode note | KEPT | KEY:104-106 |
| 97 | Account number + API key (eye toggle, "leave empty to keep") → `POST` Check and save | KEPT | KEY:108-122 |
| 98 | Remove saved keys: confirm then `DELETE` | KEPT | KEY:61-80 (same text, kit confirm) |
| 99 | Messages (error / success), AES-256 line | KEPT | KEY:127-131 |

## Subtle items (§9) touching this package

| # | Item | Status | Where |
|---|---|---|---|
| 100 | S&S cost columns admin-only (this page only; nothing new reaches customer code) | KEPT | P:589, P:736, P:805 |
| 101 | Wording pointing at other screens updated ("Apparel › Browse S&S", "Settings › Suppliers", "Apparel orders › S&S invoices", "Decoration prices") | KEPT | KEY:86, P:501, SI:73, P:799 |
| 102 | Deep links into `/admin/apparel/ss` from Merchant / Sync / Taxonomy still open Browse | KEPT | P:34 |

## Counts

- KEPT: 87
- MOVED: 4 (tab bar → `?tab=` + shell; tab count → shell badge / subtitle; product expander → right-panel tabs; Google Merchant sub-tab → panel tab)
- NEW: 11 (tab aliases, Suspense, live-orders pill, S&S added filters + paging, bulk actions, master-detail panel, and confirms for Save pricing, Save decoration settings, Reset print area, Live S&S orders ON, Save settings)
- MISSING: 0

Removed as unused by the rewrite: `TabButton`, the inline `card`/`label`/`th`/`td`/`cell` style objects, the
`<style>` media block, `AdminProductTabs` import in SAP (its two tabs are now panel tabs on the page), unused
lucide imports.
