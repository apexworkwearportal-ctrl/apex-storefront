# Parity checklist: print products, categories, header menu, homepage products

Contract: `docs/admin-redesign/inventory/print-products.md`. Reference copy: `apex-storefront-backup-dec23-beforeAdminRedesign`.
Paths: `P` = `app/[lang]/(site)/admin/products`, `CAT` = `app/[lang]/(site)/admin/categories/page.js`, `CPE` = `P/_components/CustomPrintEditor.js`, `MM` = `components/admin/AdminMegaMenuManager.js`, `HP` = `components/admin/AdminHomepageFeaturedManager.js`, `MLT` = `components/admin/MerchantListingTab.js`, `OOE` = `components/admin/OptionOverridesEditor.js`.

Markers: **KEPT** file:line means the same behaviour, now in the new UI. **MOVED** means the same behaviour in a new place. **NEW** means it was added by the design or GAPS.
The state, effects, handlers, API calls, validation, alerts and price maths of every page are byte-for-byte the old logic. Only the JSX changed, apart from the items marked NEW.

Totals, counted per marker including §8: **KEPT 92 · MOVED 12 · NEW 11 · MISSING 0.**
Section 5 (`/admin/pricing`) and the shell rows of section 0 belong to other packages and are not counted here.

## 0. Shell (rows that touch these pages)
- KEPT: admin-only access, the auth header and `requireAdmin`. No route or lib was changed. Every call still goes through `adminFetch`.
- KEPT: the deep links `?type=synced|custom|all` (`P/page.js:74-89`), `?attention=true` (`P/page.js:74`), `?tab=taxonomy|megamenu|featured` (`CAT:31-33,316-320`) and `/admin/products/{id}`.
- MOVED: the page tab bars. The old categories tab buttons (Taxonomy, Mega Menu, Homepage) are removed. The shell pill tabs render these now (Print products › Categories, Storefront › Header menu or Homepage products). `?tab` is read from the URL as before.
- KEPT: phone tables. Every table uses the kit `Table` with a real `<thead>`, and cells carry `data-label`.

## 1. /admin/products
- KEPT: the query params `?type` (anything else means synced) and `?attention`. A tab change still drops `?attention` (`P/page.js:74-89`).
- KEPT: the data load from categories and products, sorted by name. `fetchProducts` still re-runs after an import.
- KEPT: the "Loading products catalog..." text (now the PageHeader subtitle). The Suspense fallback is now a SkeletonPage.
- MOVED: the per-tab H1 and blurb. They are now the table CardHead, and the PageHeader is "Print products".
- KEPT: Add custom product (href `/admin/products/new`). KEPT: Export of all products as JSON (`P/page.js:248`). KEPT: Advanced import, hidden on the custom tab (`P/page.js:557`).
- MOVED: the 3 tabs and their counts. They are now an in-page Segmented control that pushes `?type=` (same handler, `handleTabChange`).
- KEPT: the search (same fields and placeholders), the category select "All categories" (`:589`) and the Needs attention toggle (now a Chip, `:595`).
- KEPT: the per-tab columns. Custom: Custom options, Category, Base price, Status. Synced: Descriptions, Category, Starting price, Status. All: Type, Category, Starting price, Status. The category label resolution chain is the same.
- KEPT: the "Custom title" chip and the "Original API: …" line (`:642-645`).
- KEPT: the visibility toggle (`handleToggleVisibility`, writes live, no confirm, as before) and Edit `/admin/products/{id}`.
- KEPT: delete for custom products only. NEW: the browser `confirm()` became `useConfirm`, with the same text and a danger button (`:203`). The `alert()` on failure is kept.
- KEPT: the empty state texts and "Create your first custom product" (`:607`).
- NEW: a client-side pager of 25 rows (`PAGE_SIZE`, `:504`). Filtering is unchanged and the page resets on a tab change.
- KEPT: all 4 steps of the import modal (now a wide `Sheet` with `Steps`), the same text and auto-mapping, and `parseCSV`. The step 2 keys and modes are unchanged. The step 3 preview of 3 rows and its summary are unchanged. Step 4 keeps the spinner, the 3 counters and the error log. Execution is unchanged (`handleExecuteImport`). There is no cost field (GAPS C5).
- NEW: a warning Note on step 3, "Runs row by row and saves to the live store. There is no undo." The button reads "Run import now" (`:541`).

## 2. /admin/products/new
- KEPT: categories and `GET /api/admin/custom-print-settings` load in parallel, with the first category as the default. KEPT: "Loading custom products creator..." (`P/new/page.js:500`).
- NEW (GAPS C6): when the settings do not load, `settingsLoadFailed` is set (`:94`). The pricing check then shows an ErrorState instead of pricing with the client defaults.
- KEPT: Back to Catalog to `?type=custom` (`:509`). KEPT: Save calls `handleSave`, with the "Saving Product..." text. KEPT: the success text "…Redirecting..." with the push after 1.5 s (`:522`), and the error Note.
- MOVED: the sections are now tabs (Details / Print sizes / Quantities / Options / Images), using `AdminProductTabs`. The panes stay mounted (`hidden`), so it is still one form and one Save.
- KEPT: General information: title, SKU, category, fulfillment (4 options), base price, the checkout note, and the short and long descriptions.
- KEPT (`CPE` SizesSection): the sizes matrix, its defaults and the delete rule (more than 1).
- KEPT (`CPE` SizesSection): the Sides/Pages switch, which still resets the list, and the auto-fill buttons 8–36/4, 40–400/2 and 8–64/4. Add moves +4 or +1.
- KEPT (`CPE` SizesSection): the cover stock table for pages only, which can be deleted down to zero, with its empty text. Print mode keeps the Colour and B&W types.
- KEPT (`CPE` QuantitiesSection): quantity presets, where changing a value still auto-renames the label to "N Units" (the same handler).
- KEPT (`CPE` OptionsSection): option groups and choices with a +$ upcharge (GAPS C7), the same validation, and the empty text.
- KEPT (`CPE` PricingCheck): the formula text, the test inputs (quantity, size, sides or pages, mode with its rate, cover) and result cards 1–5. It still uses `calculateCustomPrintPrice` locally, with only the first cover stock.
- MOVED: the modal button now reads "How this price was worked out" and opens `PriceStepsSheet`, loaded lazily.
- KEPT (`CPE` ImagesCard): the hero label, the upload to `/api/admin/upload` (which uploads immediately), the "5MB" text and local remove.
- KEPT: the hidden `useCustomMarkup:false` and `markupPercent:35` are still saved with no UI (`:105`). A side note says markup and sale are set on the edit page.

## 3. /admin/products/[id]
- KEPT: the load (categories, settings, the product doc, and the options count from the public route for synced products) and the field fallbacks. The verbatim logic is in lines 1–551 plus the C6 flag.
- KEPT: "Loading product details..." (now the PageHeader subtitle with a SkeletonCard).
- KEPT: not found and load error. "Product not found in Firestore." (`P/[id]/page.js:217`) is shown in an ErrorState with Back to Catalog.
- KEPT: the breadcrumb "Back to Custom Products" / "Back to Product Catalog" (`:697`).
- MOVED: the H1 "Edit Product" is now the product name, with an "Edit product" caption and a sub line. The sub line has the badge (Custom Print Product / Synced API Product), visibility and the SKU.
- KEPT: Save calls `handleSave` with "Saving Changes...", and is hidden on the merchant tab. KEPT: "Changes saved successfully!" (`:716`) and the error Note. NEW: Discard is a link back to the list (`:708`).
- MOVED: the tabs. Synced has Details / Options / Images / Pricing / Google Merchant (`:23`). Custom has Details / Print sizes / Quantities / Options / Images / Google Merchant (`:30`). The state is local only, with no query param, as before.
- KEPT: the form stays mounted (hidden) while Google Merchant is open (`:722`). `MerchantListingTab source="print"` renders only on that tab (`:720`).
- KEPT: Product information (the name label "(Required)" or "(Storefront Title Override)" with the SinaLite placeholder; custom SKU required; synced API SKU, API Category and Live Options). KEPT: both descriptions with their placeholders and rows.
- MOVED: the synced customer options are now on the Options tab (`OptionOverridesEditor productId`, `:789`). The custom sections use the same `CPE` parts as /new.
- KEPT: the images, with "Image N (Hero)" labels and the "Click or drag to upload" text (`:814`). There is still no reorder control.
- KEPT: the Shop settings card. It has visibility (now a SwitchRow, `:831`), category, fulfillment (4 options), Display priority (`disp-order`, `:858`), and the price override (`price-override`) with all 3 hint texts, including the automatic starting price (`:873`).
- MOVED: Pricing and markup, and Sale. They are on the Pricing tab for synced products and in the Details side panel for custom products.
- KEPT: the markup checkbox and % (`:629`), and the sale % (0–99, step 0.5) with its placeholder and help.
- KEPT: the SALE ACTIVE pill, the preview code byte-for-byte (`:666`), and Remove sale (`:685`). Sale stays % with no end date (GAPS C4).
- KEPT: SinaLite details (category, SKU prefix, groups count, Last Synced At with the same expression, `:898`).
- KEPT: the save payloads, `sanitizeOverrides`, the `needsAttention` recompute (`:493`) and the re-read. The `sinalite.*` and `pricing.auto` fields are never written.
- MOVED (§6.1): `HowPriceWasCalculatedModal` is replaced on admin pages by the admin-only `components/admin/PriceStepsSheet.js`. It is lazily loaded, with numbered steps and the total in CAD. The kit Sheet gives Escape to close, backdrop close and the scroll lock. The original storefront modal is untouched.

### 3.6 OptionOverridesEditor
- KEPT: the `?raw=1` load, the error and loading texts, the explanation, and the "Customer sees:" preview.
- KEPT: the per-group `<details>` with the auto-hidden and hidden pills, group label, default option and hide group. Per option: label, hide and recommended. Roll labels show the explanation only. The logic lines are unchanged.

### 3.8 MerchantListingTab
- KEPT: the GET and POST URLs, the status (feed select, offerId, Google status as pills), and the remove-old-source prompt. Also kept: S&S colours, title (/150) and description, price (automatic or the 4 fields, and the missing-price warning), and product details.
- KEPT: highlights and specs (including "Start from automatic"), images, shipping and ads (custom labels 0–4, destinations), and the "What Google receives" table (12 rows plus "…and N more").
- KEPT: the "Save Google Merchant details" button and the local/live messages.

## 4. /admin/categories
- KEPT: `?tab` mapping (`CAT:31-33`). megamenu renders `MM` and featured renders `HP` (`:316-320`). Each now has its own PageHeader.
- KEPT: the "Live" chip, now on the Header menu title (`MM:236`).
- KEPT: `orderBy("displayOrder","asc")` (`CAT:120`). Categories without `displayOrder` are still hidden (item 20, kept knowingly).
- MOVED: the inline create form is now the "New category" Sheet (`:349,417`). All fields are kept.
- KEPT: the slugify rule (`:252`), the duplicate check (`:263`), the fulfillment choices with no "inherit", order and home order, show on home, the markup block (type, %, setup charge, tier table with add and delete rules), description, hero upload and FAQs (`CategoryFields`, `:523`).
- KEPT: the `newQuantityTiers` not-reset quirk, left as is.
- KEPT: the list cards are now a card grid with name, Slug, Parent or Top level, Catalog Order, Visible/Hidden on Home, markup or "Using Sitewise Default Markup", FAQs count, description, hero image and Edit category (`:387-397`).
- NEW: a client-side search, a parent filter ("All parents", `:361`) and an "On home only" chip (`:365`). They filter the view only.
- KEPT: there is no category delete. A note says so (`:404`).
- MOVED: the inline edit is now an Edit Sheet with "Save category" (`:454`). It has the same fields, the parent list excludes itself, and the slug is read only.
- KEPT: the Landing page and Google block (`:474`): intro (3000), search title n/70 (`:483`) and description n/160 (max 170), and the collapsible template overrides (`:490`: eyebrow, H1, hero intro, 2 CTAs, CTA URL, tile image). The `handleSave` trims and slices are unchanged.

### 4.6 Header menu (MM)
- KEPT: the GET and POST `/api/admin/mega-menu` calls (`MM:28`), with fallback to DEFAULT_MEGA_MENU.
- KEPT: Auto-sync with its confirm text, now `useConfirm` (`:72`). KEPT: Remove with its confirm text, now `useConfirm` (`:107`).
- NEW: Save now asks first, "Save the header menu to the live store?" (`requestSave`, `:225`). The button is "Save menu to the live store…" (`:241`).
- KEPT: move up and down (the moved item expands), the icon, the badge pill and the Hidden pill. The Active switch keeps the "Active"/"Hidden" text.
- KEPT: the Custom Apparel item is locked, with no editor and the automatic-dropdown text (`:275,302`).
- KEPT: expand by clicking the row or the chevron (one at a time, the first open by default), now with `aria-expanded`.
- KEPT: the editor fields: name, slug, destination URL, badge in uppercase (`:338`) and icon (`:344`).
- KEPT: Pull subcategories with the third level and the alert when there are none (`:185,358`). Add and remove subcategory are kept.
- KEPT: the spotlight fields (title, CTA "Explore Now", link, accent `#f97316` plus a NEW swatch, description).
- KEPT: "Add a category from the database" (select adds at once; empty text, `:406`).

### 4.7 Homepage products (HP)
- KEPT: the GET and POST `/api/admin/homepage-products` calls (`HP:34`) and the client product picker load.
- KEPT: the pre-fill of 6 products with rotating badges (`:78`) and the `/products/{id}` or `/apparel/{id}` links (`:85`).
- KEPT: Add product card (`:124`). NEW: Save now asks first (`requestSave`, `:177`), and the button is "Save homepage…" (`:193`). The success message still clears after 4 s.
- KEPT: #N, name, badge, and move up/down and remove with no confirm (`:230-232`).
- KEPT: the fields Sync from catalog product, display title, badge, category subtitle, starting price, destination URL and image URL (`:273`). The thumbnail preview is now a larger tile.
- KEPT: the loading text (`:203`) and the load error Note.

## 8. Easy-to-lose list
1 KEPT · 2 KEPT · 3 KEPT · 4 KEPT (with NEW useConfirm) · 5 KEPT · 6 KEPT · 7 KEPT · 8 KEPT · 9 KEPT · 10 NEW per C6 (error instead of client defaults; the server values are unchanged) · 11 KEPT · 12 KEPT · 13 KEPT · 14 KEPT · 15 KEPT · 16 n/a (pricing package) · 17 KEPT · 18 KEPT · 19 KEPT · 20 KEPT.

## Not built (needs a server change, so out of a UI-only package)
- The design's synced "Pricing" tab shows a price-steps panel for SinaLite products. That needs a new admin API, so this tab holds the markup and sale cards only.
