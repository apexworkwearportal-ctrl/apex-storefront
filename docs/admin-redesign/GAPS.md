# Admin redesign: gaps between today's admin and the design

Written 2026-12-23 from `BUILD-SPEC.md`, `README.md`, every file in `inventory/`, and every screen in `design/`
(desktop, `M-*`, `Phone*`, `apex.css`). Read only; no code was changed.

Two lists:

- **Part A**: features that exist today but that the spec and screens do not clearly place. Each has
  the section it should go in. The spec rule applies: *keep it anyway, in the closest section*. Nothing here
  may be dropped without the owner saying so.
- **Part B**: things drawn in the design that have no backing feature today. Each is a new feature
  and lists what it needs: data source, API, live-write implications, and security notes.
- **Part C**: places where the design contradicts current behaviour in a way that affects money, privacy or
  safety. These need an owner decision before anyone builds them.

Short names: `inv/frame` = `inventory/frame-dashboard.md`, `inv/print-orders`, `inv/apparel-orders`,
`inv/print-products`, `inv/apparel-products`, `inv/shop`, `inv/settings`.

---

## Part A: current features the design does not clearly place

### A1. Shell and dashboard (`inv/frame`)

| Current feature | Where it goes |
|---|---|
| Dashboard **Refresh** button. Sends `fresh=1` to three loaders: dashboard, Search Console summary, Shipping adjustments. | Dashboard top row, next to the 7/30/90 chips (the design shows only the chips). |
| Dashboard test-order footnote ("N test orders … left out"). | Dashboard, under Recent orders. |
| Shipping adjustments card **rows**: order links, "check by hand", reasons, signed difference, and the `hidden` state UI. The design shows only the "All clear" state. | Dashboard › Shipping adjustments card. Keep every row state. |
| "Open Google Search →" header link. The whole Search card links to `/admin/search-console`. | Dashboard › Google Search card ("Open"). |
| Phone table-to-card MutationObserver on `.admin-main`, with the `admin-keep-table` opt-out. | Shell (Section 1). Keep it until every page uses the kit `Table`, which stacks rows itself. |
| Mobile drawer closes on Escape, a backdrop click, or any link click. `Suspense` wraps `useSearchParams`. | Shell (phone Menu sheet). |
| Access states: "Verifying Apex Administrator Permissions…", Access Denied with **Go to Account** + **Sign Out**, the staff redirect to `areaHome`, signed-out → `/account/login`. | Shell (`FrameStates.html`). The design's Access denied shows only Sign out. Keep **Go to Account** too. |
| Sidebar logo links to the storefront `/`. Footer **Exit** = logout then `/`. | Sidebar head (real logo) and sidebar footer sign out. |
| Admin forced to English (proxy) and LanguagePrompt hidden on `/admin`. | Unchanged. Don't add a language switch to the admin. |

### A2. Print orders, order panel, abandoned (`inv/print-orders`)

| Current feature | Where it goes |
|---|---|
| **Order Dispatch Options**: "Send Job to SinaLite API Now" (with the 409 `artwork_missing` confirm and retry) and "🏭 In-House" (window.confirm; writes 5 fields LIVE). `PrintOrder.html` shows an in-house order that has already shipped, so these buttons are never drawn. | Print order page › header actions, plus the "Next step" card when `isSinaliteEligibleOrder`. Both keep their confirm. |
| SinaLite **digital proof** box: "Open Digital Proof" and "Approve Proof for Production" (sets `status:"processing"`). | Print order page (Order items card) **and** Print orders › Artwork proofs. |
| Nine print status buttons (pending, processing, submitted, in_production, ready_to_pickup, shipped, delivered, completed, cancelled). `StatusSheet1.html` is drawn for apparel, with 6 statuses. | Print order › Change status sheet, step 1. Show all nine for print orders. |
| Pickup banner with **Mark Ready for Pickup**. | Print order › Shipping and fulfillment card. |
| Split-checkout box: SplitTag, sibling buttons (an apparel sibling opens in the same panel), "Customer paid $X in total". | Print order › Order facts card. |
| Admin Shipping Expense warning; Customer Paid Shipping; the class line; apparel surcharge note; mixed-cart `shippingPaidOn` notes. | Print order › Shipping and fulfillment card. |
| `AdminApparelMockupRender` (placement X/Y %, "Download Raw <SIDE> Logo" through a signed B2 link) for apparel items that show in a print panel. | Print order › Order items (apparel lines). |
| Per-item **Inspect Item Digital Proof** link; the "(Admin)" and "Modified by Admin" badges; preflight issue list; UploadProgress with Cancel; the "ordered without artwork" text. | Print order › Order items. |
| The `editAddress` capability (sent with change-shipping but no inputs). | Change shipping method sheet: keep sending it. Adding address inputs is an owner decision. |
| Cross-kind chip "N open apparel orders → Apparel Orders" with counts. | Print orders list (drawn: "5 open apparel orders →"), and the same chip on Apparel orders. |
| Abandoned: **Open Stripe Payment Link**, **Copy Payment Link**, and "Recovery email sent on <date> (<template>)". | Abandoned checkout detail (`AbandonedDetail.html` › Stripe card). |
| `?order=<id>` deep link with pushState/popstate; the apparel redirect; an opened order shown even when it belongs under another tab; old tab aliases `proofs`/`unsubmitted`/`all`; `days=N`. | Unchanged URLs (see PLAN route map). |
| `NEXT_PUBLIC_APEX_LOCAL_PREVIEW` status-write skip and its "(local preview: live order not changed)" text. | Kept in the status sheet. |

### A3. Apparel orders (`inv/apparel-orders`)

| Current feature | Where it goes |
|---|---|
| **Order code rename** pencil (`OrderCodeEditor`, Enter/Escape, the "old PO" warning, `previousOrderCodes` "was …"). | Apparel order page header, next to the AWM code. |
| Status **Delivered** (`APPAREL_STATUSES` has 7). `StatusSheet1.html` shows 6 (no Delivered). | Change status sheet. Keep all 7. |
| Blanks-ordered green chip with **Undo** (manual marks only), and the "sent to S&S on <date>" chip. | Order header / Next step card, replacing the two S&S buttons exactly as today. |
| **Boxes** input (1–20) next to Print label. | Header button "Print label · N box(es)" (drawn), with a stepper for N. |
| "All garments by size" roll-up card (more than 1 garment); "Same checkout" card for split parts. | Apparel order page, main column and side column. |
| Status history email states: emailed, email failed (with error tooltip), not emailed. | Status history card. |
| Customer files use a **forced download** link (`<a download>` to `downloadUrl`). | Garment card › Customer files. |
| Overlay-read failure notices (Blanks Ordered local overlay) on the list and the detail. | Apparel orders list and order page. |
| `OrderSsInvoices` (exported, documented "on each apparel order page", never rendered). | Apparel order › Blank orders (S&S) card. This revives a dormant feature; confirm with the owner. |
| SsBlankOrderModal extras: unticked-garments warning, closed-order warning, `MAX_COMBINED`, "Pay with: Not set" guard, `window.confirm` before sending, "Not saved to the order (local)". | S&S order sheets (`SSOrderSheet`/`SSReviewSheet`/`SSResultSheet`). |
| Work sheet and 4×6 label **price-free contract** (`containsPricingFields` → 500). | Unchanged print pages. See Part C2 for the label. |

### A4. Print products, categories, pricing (`inv/print-products`)

| Current feature | Where it goes |
|---|---|
| **Delete** custom product (trash icon, confirm, permanent LIVE). The design shows only Edit. | Products row actions (custom rows only), with the kit confirm. |
| Visibility toggle (instant LIVE write, no confirm). The design shows a "Visible" chip. | Products › Shop column: the chip is a toggle. |
| Export JSON of **all** products (not the filtered view). | Products header "Export" (drawn). Keep the all-products behaviour and say so in the button title. |
| `?attention=true` deep link (from SyncOverview). | Products › "Needs attention" chip on by default when the param is set. |
| Advanced Import is hidden on the Custom tab; the 11 column mappings; Target key; Replacement mode; Results with error log. | Import sheet (`ImportSheet.html`). Keep all steps. Do not add `base_cost` (Part C5). |
| OptionOverridesEditor (per-group label, default, hide; per-option label, hide, ★ recommended; "Customer sees:" preview; `?raw=1` admin API). | Edit product › **Options** tab (drawn as "Options customers choose · From SinaLite"). |
| Custom-print editor parts: sizes matrix (imposition, paper cost/M), quantity presets (auto-rename "N Units"), Sides/Pages switch (resets the list), page-range Auto-Fill, **Cover Paper Stock** matrix, Print Mode rows, Validator, Option groups with `+$` upcharges, Fulfillment Eligibility, Display Priority Order. | Custom product tabs: Print sizes / Quantities / Options / Details. Cover stock goes under Print sizes when Pages is chosen. |
| Edit product: SinaLite Details read-only card (`lastSyncedAt`); the "Custom Title" / "Original API" chips; the automatic starting price hint (`pricing.auto.price`). | Edit product › Details (drawn as "SinaLite details") and Products list (drawn). |
| Category edit: **Landing page & Google** block (intro 3000, SEO title 70, SEO description 160/170) and Template Overrides (eyebrow, H1, hero intro, 2 CTAs, tile image); **FAQs** editor; Fulfillment Eligibility; Home Page Order Index; Setup Charge; Markup Type Flat/Tiers. | Category sheet (`CategorySheet.html`), as extra sections. The design shows only part of this. |
| No category delete (by design today). | Keep: no delete button. |
| Mega menu: Custom Apparel item locked; Pull Subcategories (incl. third level); Remove (confirm); badges forced uppercase; spotlight fields. | Storefront › Header menu, expanded row. |
| Homepage: pre-fill of 6 when nothing is saved; Sync from Catalog Product picker; Move up/down/Remove. | Storefront › Homepage products. |
| Pricing calculator inputs (category select limited to `useCustomMarkup` categories; manual override shown only with no category) and the 3 result cards (markup source, per-unit, order totals with Estimated Profit). | Print pricing › Calculator. See Part C4 on the sale line. |
| Markups: Category row saves **per row** (merge) and does not touch tiers/setup; the "apparel is never affected" note; Pricing Hierarchy card. | Print pricing › Markups and sale. |
| Custom Print engine card on **Settings** (duplicate of Pricing › Custom Print). | Removed from Settings, kept only in Print pricing › In-house formula. The spec says "one place now". Settings › Suppliers or Payments links to it. |
| Google Merchant tab on product edit (local-file save on localhost; "remove from the old source" notice; suggested price). | Edit product › Google Merchant tab (drawn). Keep `MerchantListingTab` complete. |

### A5. Apparel products (`inv/apparel-products`, `inv/apparel-orders` §5)

| Current feature | Where it goes |
|---|---|
| Apparel catalog **Export** JSON; **Seed Sample Apparel** (only when the catalog is empty; direct client `setDoc`). | Apparel products › Apparel catalog header (Export) and empty state (Seed). Seed has a purpose only on an empty catalog; ask the owner whether to keep it (dead-code rule). |
| Delete apparel product (confirm, hard delete, client fallback). | Apparel catalog row actions. |
| Per-colour photos with **Follows Main / Custom Calibrated**, Override, Reset to Main, Replace, Remove; Load 12 Preset Colors; storefront swatch preview. | Edit apparel › Colours (expandable rows). |
| Size chart modal config (table / image / PDF; upload; "View current file"). | Edit apparel › Sizes (the design notes "Size chart lives under these"). |
| Fit description; MOQ; Fulfillment Eligibility; Display order; Visible checkbox; Preview on Storefront link; the "Apparel discounts" info card; embroidery purple state. | Edit apparel › Details column. |
| Volume tier helpers: Reset to Standard, smart Add Tier, clamp 0–90, last tier can't be deleted, live est. unit price. | Edit apparel › Volume pricing. |
| Hidden round-tripped fields: `useCustomMarkup`, `markupPercent`, `saleDiscountPercent`, print-location `id`/`sides`, size-chart `tableData`, the five category fields, the duplicated price fields. | Save payload. Must stay byte-compatible. |
| Edit page fallback load from `products/{id}`; Enter-to-submit. | Kept in the editor logic. |
| S&S Catalog header: status chip (Connected / API error / keys missing), "Local test storage" chip, missing-keys card linking to Settings. | Apparel products › Browse S&S (drawn as "Connected · Live S&S orders on"). The keys link must point to `/admin/settings?tab=suppliers`. |
| S&S added inline fields: Min qty (blur save), Embroidery setup (blur save), Category select ("Auto: …"), Decoration ticks with "Category default", **Visible in shop**; Refresh one; Remove (confirm); **View** storefront. | S&S added › right panel tabs (Shop / Pricing / Print areas / SEO). |
| S&S product **Google Merchant** sub-tab (`MerchantListingTab source="ss"`). | S&S added › right panel: add a 5th tab "Google Merchant". The design shows 4. |
| Browse S&S: import in batches of 20; result note (added/refreshed/failed); Brand and TaxonomySelect filters; "Page x of y". | Browse S&S (drawn). |
| S&S Invoices auto-import on open (3 months), From/To, PDF blob, line expander. | Apparel orders › S&S invoices (drawn). |
| Apparel Taxonomy rows open the **storefront** in a new tab; counts discarded on a `TAXONOMY_VERSION` mismatch; Gender & Shop By, What's New, Colour rows. | Apparel categories (drawn). |

### A6. Shop and business (`inv/shop`)

| Current feature | Where it goes |
|---|---|
| Promo: **Free Shipping** type (applies-to, one active only with a 409, hides customer/scope, banner text preview, `syncFreeShippingPromo`); Category and Product scope pickers (Select All / Deselect All / filter; product list capped at 100); Copy-code button; **Email** button and preview-then-send dialog; Edit; Delete (confirm); Refresh; Status filter incl. Expired; metric cards. | Promo codes list and Promo sheet. `PromoSheet.html` shows only Percentage and Entire site. Keep every type and scope. |
| Merchant **status** tab: tiles (In Merchant Center, Approved, Pending, Disapproved + demoted, Clicks/impressions, Price tips, Not in Google yet); **Link all N**; per-row **Link to this product**; filter chips (7) + search; 400-row cap; expandable issues with "Fix:" and help links; Data sources line; price suggestions. `Google.html` shows only 3 tiles and a reason column. | Google › Merchant status. Keep everything. |
| Merchant **Design images**: the global switch (admin only), defaults table per kind, editor dialog (drag, Previous/Next walk, per-colour placement, artwork tone, Save and mark checked, Mark not checked, Reset to automatic, Open final image), 48-per-page pagination, filter chips. `GoogleImages.html` is simplified. | Google › Design images. Keep everything; the design's tiles are the grid. |
| Merchant Feed items: "Not in the feed (N)" skipped list; Edit links for admins only; 500 cap. | Google › Feed items (drawn with paging). |
| Feed links: the real apparel link is `?source=ss,apparel`. The design shows `?source=ss_apparel`. | Google › Feed settings: show the real link. |
| Search Console: **Product pages in Google** section (Check now (150), On/Not on/Not checked cards, Why pages aren't on Google, **Sitemaps** send/remove with confirm and the live-only guard, filters, sort, Show 50 more), Top searches, Clicks by device, Clicks-by-day chart, **Find properties the site can read**. `GoogleSearch.html` has only KPIs, top pages, sitemaps, property. | Google › Search Console. Keep everything. |
| Sync: SinaLite **run history** (last 5, errors), **per-product price results** (Base Cost, Markup %: admin-only), the streaming progress bar, SyncOverview catalogue-health tiles and "Need info" list, in-page anchors. | Settings › Sync. Keep everything. |
| Tax report: **13 tax columns** (incl. HST federal/provincial parts, BC/SK PST, MB RST, Older orders, GST/HST total (CRA), Total tax, Total charged), cancelled/refunded columns and list, excluded counts footer, the orders-vs-parts tooltip, CSV filename. `Tax.html` shows 5 columns. | Business › Tax report. Keep all columns (sticky first column plus horizontal scroll, or a column-group toggle). |
| Users: UID shown and searchable; filter "Limited access (n)"; own-row lock; last-admin guard; `window.prompt` for a new password when promoting a customer; localhost read-only banner; Change password modal. | Users and access list and User sheet. The design masks the UID as "••••••••". Keep it searchable; show it on reveal. |

### A7. Settings (`inv/settings`)

| Current feature | Where it goes |
|---|---|
| **Stripe ENABLED/DISABLED** toggle (saved with the Stripe form). The design shows only a "Stripe connected" chip. | Settings › Payments, header. |
| Show Key / Hide Key; the Test Stripe Connection result pill. | Settings › Payments. Keep: the "Replace…" pattern replaces typing over masked values. |
| SinaLite **auto-submit toggle saves immediately** (optimistic, revert on failure). The design has one "Save supplier settings…". | Settings › Suppliers. Owner decision: keep the instant save, or move it under the Save with a confirm. **Do not lose the LIVE/TEST endpoint toggle.** |
| Enter in a SinaLite input submits the **Stripe** form (quirk). | Fixed: separate forms per tab. |
| S&S API keys card (Check & save, Remove, eye toggle, source line, local note). | Settings › Suppliers (drawn). |
| Google Merchant connection card: key upload, Test, Remove, **Register this Cloud project**, the `?check=1` run on every mount. | Settings › Integrations (drawn). Keep the registration panel. Run the check only when the Integrations tab opens, not on every Settings tab. |
| In-house print and apparel shipping classes: Add / ✕ remove / Save; the hidden `active` flag; alerts. | Settings › Delivery and shipping (drawn). Keep `active` in the payload, and optionally add a switch. Fix the out-of-date apparel copy. |
| Shipping zones: Local courier cost (admin-only); box weight limits **in kg**; local cities; derived FSA list; rural FSA explainer; last-saved line. | Settings › Delivery and shipping. See Part C1 for units. |
| Integrations: per-field Clear (confirm), status lines, "ignored" warning, Test B2, Test eShipper login, **Live eShipper labels** switch (confirm on ON only). | Settings › Integrations (drawn as "Turn off (test mode)…"). Keep the confirm when turning **on**. |
| Dangling "Show cost & profit breakdown on orders" references (no control; server hard-codes `true`). | Owner decision: add the switch (new) or remove the references. |

### A8. Customer portal (`inv/settings` §20–26)

| Current feature | Where it goes |
|---|---|
| `?tab=overview|orders|addresses|profile` and `?filter=all|paid|pending` deep links; the clickable Pending KPI. | Portal side menu (Dashboard / Orders and proof approval / Saved shipping addresses / Account and security) keeps those query values. |
| Orders filter pills All / Paid / Pending. | Portal › Your orders. |
| Per-order: **Complete payment** (resume) banner; pickup ready box with the hard-coded store address and Maps link (both status spellings); tracking banner through `customerCarrierName`/`customerTrackingUrl`; Review proof link; artwork links; per-province tax lines; Total paid vs Total due. | Portal order page (`PortalOrder.html`). |
| Add address form (Label, Phone, lines, City, Province, Postal, Set as default); Delete (no confirm today). | Portal › Saved addresses ("Manage"). Adding a delete confirm is fine. |
| Profile edit (name, company, phone; email read-only) and **Change password** (Firebase `updatePassword`; the recent-login error). | Portal › Account and security. |
| Promo "designer" card → `/products?category=apparel-promotional-wear`. | Portal dashboard (drawn as "Launch apparel designer"). Check which link the owner wants. |
| Four-query order merge (uid **and** ship email, `orders` + `pendingOrders`); re-fetch on tab change. | Portal data loader (unchanged). |
| `/account/login`, `/register`, `/forgot`, `/checkout/success` (202 polling, `trackPurchase` once, `clearCart`). | Not in the design. **Leave unchanged** (outside "account area"). |

### A9. Dead or dormant code (candidates for the "no code without a purpose" rule; owner confirms)

- `TrackingCard` in `components/admin/ApparelOrderActions.js:217-259`: exported, used nowhere (grep confirmed). Remove.
- `sendingCustomEmail` / `customEmailStatus` state in `orders/page.js`: never set. Remove.
- `inProofReview`, `awaitingSinalite` in `lib/admin-dashboard.js`: exported, unused. Remove after a grep of tests.
- `codePrefix` state in promos (no input). Remove, or keep as an API-only capability.
- `onCategoriesUpdated` prop on the mega menu (unused).
- `hasTestSecretKey`/`hasLiveSecretKey`/`hasWebhookSecret`/`hasEnvKeys`/`lastUpdated` in the Stripe GET (unused by the UI). Could drive the new "Stripe connected" chip, which would give them a use.
- `hasClientId`/`hasClientSecret` in the fulfillment GET: same, they can drive a "SinaLite keys saved" line.
- `ss-extras` error text mentions a removed "This is a repeat order" tick.
- The top-bar search (decorative) and the "System Operational" pill (static): replaced by real ⌘K and a real health dot (B3, B4).
- `globals.css:660-790` `.admin-*` shell and phone-override rules: dead once every page is on the kit. Removing them is a **global CSS change**, so it is the very last step, done with the storefront screenshot comparison (PLAN §7).

---

## Part B: design elements with no backing feature today (new features)

Legend: **Data** = where the figures come from. **API** = new or changed route. **Writes** = what it changes
(LIVE = production Firestore or an outside service; LOCAL = `.data/*.json` on this computer via `isLocalMachine()`).

### B1. Shell

| New element | Screens | Data | API | Writes / security |
|---|---|---|---|---|
| **Sidebar count badges** (Needs action 10, Print orders 1, Print products 203, Apparel orders 10, Apparel products 477, Abandoned 4, Promo codes 7) and phone tab-bar badges. | Dashboard, all | `lib/admin-dashboard.js` work queues (reuse its 60 s cache), product/promo counts (count aggregates). | `GET /api/admin/nav-counts` (requireAdmin; staff get `{}` or only their area's counts via `verifyAdmin(req, area)`). `no-store`. | Read only. Use Firestore `count()` aggregates, not full reads. |
| **⌘K search** (pages + orders, products, customers). | Sidebar top, Orders | Pages from `lib/admin-nav.js`. Data: `orders` (code, id, name, email, SinaLite #), `products`/`apparel_products`/`ss_products` names/SKUs, `users` (email/name). | `GET /api/admin/search?q=` (requireAdmin; min 2 chars, max 80, results ≤ 20, field projection; rate limit with `lib/rate-limit.js`). `CommandPalette.js` already calls it, but **the route does not exist yet**. | Read only. Never return costs, tokens, addresses or payment ids. Staff: pages only (`canSearchData=false`). |
| **Bell + Notifications panel** (count, filters All/Orders/Suppliers/Shipping, unread dots, Mark all read, "Staff only see alerts for their own area"). | Notifications, M-Notifications | **Derived** from existing data (no new event store needed for v1): new paid orders (orders `paidAt` last 7 days), print artwork warnings (`hasArtworkWarnings`/preflight), apparel waiting for blanks, S&S orders (`ssOrders[].submittedAt`, result), eShipper (`orderShipments`: label made, outcome unknown, billing adjustments via `adjustmentsOverview`), abandoned (pendingOrders, daily roll-up), sync problems (`syncLogs` failed, starting prices stale from `/api/admin/operations`). | `GET /api/admin/notifications` (verifyAdmin with area filter), `POST /api/admin/notifications/read {ids|all}`. | Read state per admin uid: LOCAL `.data/admin-notifications-local.json`; prod Firestore `admin_notification_state/{uid}` (Admin SDK only; rules default-deny already covers it). Filters differ between desktop and phone in the design (Orders/Suppliers/Shipping vs Print/Apparel/Shop/Shipping): pick one set. |
| **"All systems running" status dot** (sidebar footer). | All | `/api/admin/operations` (SinaLite sync age/result, price check staleness, S&S connected), `integrations` configured flags. | Reuse `GET /api/admin/operations` (cached 2 min) or a tiny `GET /api/admin/health`. | Read only. Must reflect real checks; amber/red states with a link to Settings › Sync. Today's pill is fake: don't copy that. |
| **Full screen** button. | Top bar, SetApp | Browser Fullscreen API (`document.documentElement.requestFullscreen()`), `fullscreenchange`. | none | Device-local pref "Show the Full screen button" in `localStorage`. Hidden on phone and where unsupported (iPhone Safari). |
| **Dark mode switch** (persisted, remembered across pages). | All | `localStorage` + pre-paint script. | none | See PLAN §1.4: the attribute must not leak to the storefront after Exit. |
| Phone **frosted top bar + bottom tab bar** (Home, Print, Apparel, Shop, Menu) and the **Menu** sheet listing all 17 items + "App and alerts". | PhoneMenu, all M-* | `lib/admin-nav.js` `PHONE_TABS` (exists). | none | Staff filtering via `navForAccess`. |

### B2. Orders

| New element | Screens | Data | API | Writes / security |
|---|---|---|---|---|
| **Needs action page** (`/admin/needs-action`): print and apparel in one list, grouped Send to SinaLite / Order blanks / In production / Ready for pickup / Shipped; chips All/Print/Apparel, Active/Completed (phone); search; one confirm sheet per button. | Orders.html, PhoneOrders | Same rules as the tabs: `printTabOf`, `isClosedStatus`, `blanksOrderedVia` + local overlay, eShipper overlay, `isPaidForWork`. | `GET /api/admin/needs-action` (requireAdmin; server builds groups with field projection, like the dashboard). | Buttons reuse **existing** flows only: "Review and send…" opens the print order (SinaLite submit keeps the artwork confirm); "Send blank order…" opens `SsBlankOrderModal`; "Mark picked up…" / "Mark completed…" open the status sheet (ask → preview → send email); "Print label…": see Part C3. No new write paths. |
| **Production progress strip** "Internal · staff only" (5 steps; phone: one thin row + "Step N of 5: …"). | Order, PrintOrder, PhoneOrder, M-PrintOrder | **Derived** only: apparel = Received → Order blanks (`blanksOrdered`/`ssOrders`) → In production (status) → Ship/Ready (tracking/eShipper/pickup) → Completed; print = Received → Artwork checked → SinaLite submitted **or** Printed in-house → Shipped/Out with Huuneh/Ready → Completed. | `lib/production-progress.js` (pure, tested). | No writes. Never rendered on customer surfaces, emails, work sheet or label. A test greps customer code for the import. |
| **"Customer status" pill + "Customer sees X · Change status…"** row. | Order, PrintOrder | Existing `status`. | none | Restyle. |
| **"Next step" card** (sticky footer). | Order, PrintOrder | Derived from the progress step. | none | Its button opens the same existing flow as the header buttons. |
| **Print order "Work sheet"** (print orders have none today). | PrintOrder | Print order items, options summary, artwork file names/sides, pickup/ship, customer name. | New `GET /api/admin/orders/[id]/print-worksheet` (requireAdmin) that builds field by field and **refuses with 500 if `containsPricingFields`**, like the apparel one; new page `/print/print-orders/[id]` outside the admin layout. | Read only. Price-free contract. |
| **Order facts** card; **Email** / **Call** buttons (mailto/tel). | PrintOrder, Order | Existing fields. | none | Trivial. |
| **Artwork proofs page** (`/admin/orders/proofs`): Needs a look / Accepted / All; per card: file, DPI and proportion warnings, Email customer for a new file, Replace file, Accept and continue. The spec says it is a guess: "Match it to what the current page does" (there is no current page; the old sidebar never had it). | ProofReview | Paid print orders with `hasArtworkWarnings`, file `hasWarnings`/`preflightIssues`, `proofDetails`; plus SinaLite proofs (`reviewURL`, `sinaliteProofStatus`). | "Email customer…" reuses `send-email {type:"custom"}` with a prefilled subject/body (preview first). "Replace file" reuses the A7/A8 artwork upload flow. **"Accept and continue" is new**: `POST /api/admin/orders/accept-artwork {orderId, itemIndex}` (requireAdmin). SinaLite proofs keep `approve-proof`. | Accept writes `items[i].artworkAcceptedAt/By` **LIVE** in production; **LOCAL** overlay on this computer (`.data/artwork-accepted-local.json`), the same pattern as Blanks Ordered. Feeds the progress strip's "Artwork checked · N warnings accepted". |
| **Abandoned checkouts as their own page**: chips 7/30/90/All, search, KPI cards (Open checkouts, Value left in carts, Oldest). | Abandoned | Same `pendingOrders` + unpaid `orders` read the page does today. | none (client-side figures). | `days=N` maps to the chips; "All" = no `days`. |
| **Abandoned checkout detail** layout (Cart table with options, Customer files, Customer, Delivery, Stripe). | AbandonedDetail | Same order doc. | none | Delete keeps its confirm (hard delete). |
| **Breakdown "Export CSV"**. | Breakdown | `profit` + `charges` responses already loaded. | none (client-side Blob). | Admin-only data: the file name says "staff-only"; never offered to staff areas. |
| **Email customer › "Attach the order summary"** checkbox. | EmailSheet | Order items/totals. | `send-email` would need an `includeSummary` flag and a customer-safe summary builder (no costs, no supplier names). | Email content change: preview must show it. Optional. |
| **Blanks ordered another way: Supplier, Supplier order number, Date ordered** (today: a note only). | BlanksSheet | — | Extend `POST /api/admin/apparel-orders/blanks-ordered {action:"mark", note, supplierOrderNumber?, orderedAt?}` with validation (length caps). | Same storage as today (LOCAL on this computer; prod `orders.blanksOrdered`). The supplier select is fixed to S&S unless the owner wants others. |
| **S&S order sheet: "S&S warehouse · Closest to the shop" and "Shipping · Ground"** per order. | SSOrderSheet | `settings/ssactivewear.shippingMethod`. | Warehouse choice is **not** supported by `submit-ss` today. | Show both read-only from Ordering settings in v1. A per-order override is a new feature touching a live purchase path: owner decision. |
| **S&S review sheet "Cost" column**. | SSReviewSheet | S&S cost per line. | `submit-ss {preview:true}` would need to return line costs (admin-only). | Admin-only; never stored on the customer doc. |
| **eShipper live prices as a sheet + "Make a UPS Standard label?" confirm**. | LivePrices, LabelConfirm | Existing `preview` quote and `ConfirmDialog`. | none | Restyle only. Must keep the signed `quoteToken`, `expectLive`, the 1% re-check, the red live box, and "Exactly what will be sent to eShipper". |
| **eShipper "Outcome unknown › Check again"**. | EShipperStates | — | `check-tracking`/`link` exist; "Check again" = look up by reference. If there is no lookup-by-reference action, keep today's **Link it here** + **clear this attempt**. | Never let "Check again" create a label. |

### B3. Products, pricing, apparel

| New element | Screens | Data | API | Writes / security |
|---|---|---|---|---|
| **Pagination** (Products 25/page, S&S added 25/page, Apparel list, Categories, Users "8 of 20", Feed items 50/page, Markups category list "paged"). | many | Same in-memory lists. | none | Client paging only. Keep the existing caps (400/500/100) and filters. |
| **Categories search + "All parents / On home only" filters**; **Markups category search**. | Categories, Markups | Client. | none | — |
| **Edit product tabs** (Details / Options / Images / Pricing / Google Merchant) and **Custom product tabs**. | EditProduct, CustomProduct | Same form. | none | **One form, one Save**; inactive tabs stay mounted (hidden) so unsaved edits survive, as today. |
| **Synced product "Pricing and markup" panel** (SinaLite cost for the cheapest combo, markup source, sitewide sale, "Customer sees from") + **"How this price was worked out"** (5 steps) for **synced** products. Today the modal exists only for custom print. | EditProduct, PriceSteps | `pricing.auto` (cheapest combo, labels), `settings/pricing`, category markup, product override, sale. | New `GET /api/admin/products/[id]/price-steps` (requireAdmin) that runs the **same** engine as the storefront (`lib/markup-engine.js` / `lib/price-quote.js`) on the saved cheapest combination. Do not recompute in the browser. | Read only. May call SinaLite pricing (read) on a cache miss: rate-limit it. The SinaLite cost is admin-only. |
| **Custom product "Live price · 100" per size column**. | CustomProduct | `calculateCustomPrintPrice` with the saved settings. | none (shared pure function). | Must use the server-loaded settings. Do not fall back to the client defaults 0.08/×2.0 (Part C6). |
| **S&S added bulk actions**: select rows → Show in shop / Hide / Refresh from S&S / Remove…; filters All/In shop/Hidden, All methods; master-detail right panel. | SSAdded | Existing products list. | Loops over existing `PATCH /api/admin/ss/products`, `POST /ss/import` (batches of 20), `DELETE`. | Each bulk action asks for confirmation with the count. Writes are LOCAL on this computer, LIVE in production (`ss-store`). |
| **Apparel catalog KPI cards** ("S&S garments added 471 of about 1,074 styles", "Calibrated front and back"). | Apparel | `ss_products` count; the S&S catalog total from `meta` (a live S&S read). | Reuse `GET /api/admin/ss/meta`. | Read only. Show "—" when S&S isn't configured. |
| **Apparel categories "New subcategory"** button. | ApparelCats | The taxonomy **lives in code** (`lib/apparel-taxonomy.js`). | Would need the taxonomy moved to Firestore and every storefront consumer changed. | **Not buildable without a storefront change.** Leave it out, or replace it with a note. Owner decision. |
| **Landing page sheet "Page heading"** field. | LandingSheet | `settings/apparel_category_pages`. | `category-pages` POST would accept `heading`, and `lib/landing-pages.js` (storefront) would have to render it. | A storefront change: owner decision. **Keep the FAQs editor**, which the design omits. |
| **Edit apparel › Print locations "Description"** column. | EditApparel | `printLocations[].description`. | Saved by the existing POST. | Only useful if the customizer shows it (storefront change). Optional. |
| **Category sheet "Template overrides: Product page template / Listing layout"**. | CategorySheet | No such fields exist. | — | Don't invent them. Map the "Template overrides" section to the existing eyebrow/H1/intro/CTA/tile fields. |
| **Promo sheet "Starts"** date. | PromoSheet | `startDate` (the API already accepts it, and `lib/promo-validation.js:77` already honours it). | none | Safe to add. LIVE `promoCodes` write as today. |
| **Promo sheet "Generate"**. | PromoSheet | Existing Regenerate. | none | — |
| **Tax report presets** This month / Last month / Date range; **KPI tiles** (Orders, Taxable sales, Tax collected, Provinces). | Tax | Existing report response. | none | Client-side. |
| **Search Console period chips 7 days / 28 days / 3 months**. | GoogleSearch | `lib/search-console.js` (fixed window today). | Add `?days=7|28|90` to `GET /api/admin/search-console?part=full` (cache key per window). | Read only (Google). Optional. |
| **Sync "Recent runs" for price calculation and S&S stock**; "S&S stock · Running" card. | Sync | Only `syncLogs` (SinaLite) exists. Price-calc runs and S&S stock refreshes are not logged. | Either log them (new writes: LOCAL in dev, `syncLogs` LIVE in prod with a `kind` field) or show only SinaLite runs. | Owner decision. The "S&S stock" card is static today ("Live, reused 15 minutes"). |
| **Users: staff areas "Orders, Products, Storefront, Pricing, Marketing, Reports"** (multi-select). | UserSheet | `lib/admin-areas.js` has **one** area (`merchant`). | Each new area needs `paths` in `ADMIN_AREAS` and **every** API in that area switched from `requireAdmin` to `requireAccess(req, area)`, plus Firestore rules if any page reads the client SDK (orders/products are read client-side today: staff would get nothing). | **Large security change.** Defer to a later, owner-approved phase. v1: the sheet lists the areas from `ADMIN_AREAS` (data-driven), so today it shows only "Google Merchant only". |
| **"Connect Google Analytics"** button. | Dashboard | GA is not wired. | A GA Data API integration (service account + property ID). | New outside read. v1: keep the honest "Not connected" note **without** a fake button, or link to a setup note. |
| **Dashboard "Add product"**. | Dashboard | — | none | A small menu: Add custom print product (`/admin/products/new`) / Add apparel product (`/admin/apparel/new`). Hidden for staff. |

### B4. App, full screen, push (Section 8)

| New element | Needs |
|---|---|
| **Web app manifest** "Apex Admin" (`start_url /admin`, `scope /admin`, `standalone`, `display_override`, theme `#14122A`, background `#F5F5F7`, icons 192/512 + maskable from the real logo). | A static `public/admin.webmanifest`, linked **only** from the admin layout's `metadata.manifest`. **Never** `app/manifest.js` (Next links that on every page, including the shop). Icons: PNGs generated once from `public/Apex-Workwear-Logo-Horizontal.webp` with `sharp` (already in node_modules via Next) by a script; crop to the peak icon, unaltered (the spec allows cropping, not redrawing). The owner checks the icon. |
| **Service worker** on `/admin`. | `public/admin-sw.js`, registered with `{scope: "/admin"}` (a script at the root may claim the `/admin` prefix). It handles `push`, `notificationclick` (opens the order/page URL, same-origin `/admin` paths only) and badge updates. **No caching of HTML/API responses** (live data, auth). The proxy matcher already skips `.js`/`.webmanifest`. Unregister it on sign-out. |
| **Install Apex Admin** button (catch `beforeinstallprompt`; hide when `display-mode: standalone`); "How to do it in Chrome"; "See the iPhone steps". | Client hook `useInstallPrompt`. No server. |
| **Apple touch icon + Apple web app tags**. | `metadata.appleWebApp` + `icons.apple` in the admin layout only. |
| **"Start in full screen when opened as an app"**. | Browsers only allow full screen after a user gesture: implement as "enter full screen on the first click". The design already says "Chrome still asks for one click the first time". |
| **Push alerts** (Web Push, VAPID) for: new paid order, artwork needs a look, S&S order accepted/failed, label made or shipping problem, abandoned checkouts (daily), sync problems. A switch per type, per device. Ask permission only after a tap on Turn on alerts. | **Keys:** `VAPID_PUBLIC_KEY`, `VAPID_PRIVATE_KEY`, `VAPID_SUBJECT` in env only (never committed, never returned except the public key). **Library:** `web-push` (small) or a hand-written aes128gcm + VAPID JWT on `node:crypto`. A new dependency needs owner OK. **APIs:** `POST/DELETE /api/admin/push/subscription` (verifyAdmin; stores `{uid, endpoint, keys, types, createdAt, ua}`), `GET/POST /api/admin/push/prefs`. **Storage:** LOCAL `.data/admin-push-local.json` on this computer; prod Firestore `admin_push_subscriptions/{hash(endpoint)}` (Admin SDK only; the default-deny rules already block clients). **Sending:** `lib/admin-push.js` re-checks the admin's **current** claims (`getUser(uid).customClaims`) before each send and sends only the types for the areas that person can see; 404/410 deletes the subscription. **Triggers:** `lib/admin-events.js emitAdminEvent()`, called fire-and-forget (try/catch, never awaited in the critical path, never able to fail an order) from: order finalize (paid), `submit-ss` result, eShipper `create`/`cancel`/outcome unknown, `/api/sync` failure, the price-check job, and a daily abandoned job on the existing cron. **These touch live money paths (webhook/finalize): owner approval first** (memory: "webhooks/Stripe keys note-only"). Payloads carry no costs and no customer email (name + order code only), because lock screens are visible. |
| **Badging API** (icon count; clear as read). | `navigator.setAppBadge` in the shell and the SW, fed from the notifications unread count. |
| **iPhone alerts** (iOS 16.4+, Home Screen app only). | The same push, plus the UI text; detect `navigator.standalone`. |
| **App window preview** (AppMode). | Informational screen only; it can be a static help sheet under Settings › App. |

### B5. Customer portal account area

| New element | Screens | Needs |
|---|---|---|
| **Order detail page** (one order: status timeline Received → In production → Shipped → Delivered, front/back design images, files with Download, Delivery, Payment, Need help?). Today there is no single-order view and no deep link. | PortalOrder | New route `/account/orders/[id]` (client, signed-in). Read the order with the client SDK (rules allow the owner by `userId`), or a new `GET /api/account/orders/[id]` that checks `uid` **or** the verified email (guest orders matched by ship email are not readable by rules). The timeline is built **only from the customer status** (`status`), never from production progress. Provider names scrubbed (`lib/customer-display.js`). |
| **Unfinished checkout banner: Remove / Finish checkout**. | PortalHome | Finish = existing `/api/checkout/resume`. **Remove is new**: `POST /api/account/pending/delete` (ID token; must prove ownership by `userId` == uid; pendingOrders are admin-write in rules). This is a LIVE delete, so it needs a confirm. Note: `resume` itself has no user check today (pre-existing gap). |
| **Proofs to approve** (Approve / Request changes). | PortalHome | **New feature** (the owner plans in-house proofing). Needs a proof data model (`items[i].proof {url, status, requestedAt}`), customer APIs (`POST /api/account/proofs/{approve,request-changes}`, ownership check, rate limit), an admin side (Artwork proofs page sends a proof), and emails. v1: show "None" (already the design's empty state) until the admin side exists. Never expose SinaLite proof URLs as "SinaLite". |
| **Receipt** button. | PortalOrder | New customer receipt view (print-friendly page from the order; tax lines and GST/HST number; no costs). |
| **Order again**. | PortalOrder | **Money risk**: must re-price through the normal cart/quote path (never reuse the old prices) and keep apparel artwork links valid. Owner decision; v1 can link to the product page instead. |
| **Message about this order / Contact us**. | PortalOrder | `/contact` exists. A per-order message would be new: `POST /api/account/orders/[id]/message` → email to support@ (memory: staff emails to support@), rate limit, length cap, HTML-escaped. |
| **"Launch apparel designer"** card. | PortalHome | A link (check the target with the owner). |
| Portal **dark mode** switch. | Portal boards | The boards show "Dark mode" at the corner: a design-canvas control, **not** part of the page. The live site has no dark mode; don't add one. |

---

## Part C: contradictions that touch money, privacy or safety (owner decision before build)

| # | Design says | Today | Why it matters | Recommendation |
|---|---|---|---|---|
| C1 | Delivery: box weight limits in **lb**, sizes 9×6×3 / 12×9×4 / 18×14×8. | `boxLimitsKg` **kg**, boxes 12×9×3 / 12×9×9 / 12×18×9 (`lib/shipping-zones.js`, `lib/shipping-boxes.js`). | Relabelling kg as lb (or the reverse) changes box counts and eShipper/Huuneh rates: money is lost. | Keep kg and the real box sizes from code. Showing lb would be a display conversion only. |
| C2 | 4×6 label shows street address, phone, box size and weight. | The label route deliberately has **no** phone, street, email, PO, supplier or prices (`label/route.js`); city/province only. | Privacy contract and an explicit code guard. | Keep today's contract unless the owner approves a change (then also update the route's guard and its test). |
| C3 | Needs action "Print label…" on In-production apparel. | There are two labels: the 4×6 package label (print page) and the eShipper shipping label (real, billed when live). | Pressing the wrong one could create a billed shipment. | "Print label…" opens the **4×6 package label** (no money). eShipper labels stay only on the order page's Shipping card behind its confirm. |
| C4 | The Pricing calculator result shows "Sitewide sale 20% off". EditProduct has "Sale price $ / Ends". | The calculator ignores sales; product sale is **% off** only, with no end date; the storefront has no sale end date. | A calculator that differs from checkout misleads; an "Ends" field the storefront ignores would leave sales running. | The calculator may show the sale line only if it uses the same engine as checkout. Keep sale as %; no "Ends" unless the storefront honours it. |
| C5 | The Import sheet maps `base_cost → Base cost (CAD)`. | Import has no cost field; update writes only `pricing.startingPriceOverride`. | Importing costs could change prices sitewide. | Don't add `base_cost`. Keep the 11 mappings. |
| C6 | The Custom product / Costing simulator shows the formula. | Client fallbacks 0.08/0.02/×2.0 vs server defaults 0.05/0.02/×3.0. | The preview price can differ from the checkout price. | The simulator reads `GET /api/admin/custom-print-settings` only; on error show an error, not the client defaults. Golden test. |
| C7 | Custom product › Extra options "Adds %". | Option choices add **+$** (`priceUpcharge`). | Percent vs dollars changes prices. | Keep +$. |
| C8 | Change shipping method sheet offers "Store pickup · free". | `shipping-methods` never offers pickup; pickup changes fulfillment and the label/eShipper flow. | Wrong fulfillment, lost shipping money. | Don't add pickup to this sheet. |
| C9 | Apparel Feed link `?source=ss_apparel`. | Real: `?source=ss,apparel`. | Google would fetch a wrong feed. | Show the real link from code (single constant). |
| C10 | Users design masks UIDs. Notifications/alerts show customer names on the lock screen. | — | Lock-screen privacy. | Push payloads: order code and first name only; no email, no amounts unless the owner wants them. |
| C11 | Settings › Suppliers single "Save supplier settings…". | The SinaLite auto-submit toggle saves instantly. | Turning on Automatic sends every paid print order to SinaLite for real. | Whichever save model is chosen, turning **Automatic on** and switching the endpoint to **LIVE** each get a confirm. |
| C12 | S&S ordering "Live S&S orders" shown as a plain switch. | Plain checkbox today. | ON = real billed S&S orders. | Add a confirm when turning it **on** (the same pattern as live eShipper labels). |
| C13 | Root layout analytics (GTM, Google Ads, Microsoft Clarity) load on admin pages. | `app/[lang]/layout.js:76-104`. | Clarity session recordings can capture admin screens: customer PII, costs, supplier data. | Owner decision. Excluding scripts on `/admin` needs a root-layout change (it can't read the path); an alternative is Clarity's masking or a consent call from the admin shell. **Not part of this build without approval.** |
