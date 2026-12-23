# Final parity sweep (read-only) — 2026-12-23

Scope: every table row and list item of every file in `docs/admin-redesign/inventory/` (7 files, 1953 items).
Old = `apex-storefront-backup-dec23-beforeAdminRedesign`, New = `wt-admin-redesign`.

## Method
1. Every inventory item was parsed; its code keys (backticked identifiers, handler names, `/api/…` and `/admin/…` paths, query values, Firestore names) and UI strings ("quoted" / **bold**) were grepped in the old tree and the new tree (`app/`, `components/`, `lib/`, rules, proxy). A key found in old but not in new was reviewed by hand.
2. Symbol pass over every old admin/account/print UI file: every `useState` name, every `handle*/on*/load*/fetch*/save*/submit*/send*/delete*/toggle*` function, every `/api/` URL, every `searchParams.get()`, every Firestore collection, every `confirm/alert/prompt` text. Result: all present in new code except 3 removed aliases/shell state (`handleSaveGarmentCalibration` = alias of `handleSaveCalibration`, still wired; `navOpen` = old drawer) and 2 `window.confirm` texts now split into useConfirm title/body (same words).
3. `?tab=` / `?type=` / `?order=` / `?days=` / `?attention=` handling compared page by page: every old value is still read (products synced/custom/all; S&S browse/added/tiers/decoration/print/settings/invoices; merchant status/design/items/settings; pricing calculator/custom-print/markups; categories taxonomy/megamenu/featured; orders type/tab/days/order). All old dashboard deep links exist in the new dashboard / Needs action / nav.
4. Server side: `diff -r` of `app/api`, `lib`, `firestore.rules`, `storage.rules`, `proxy.js`. Only additions (nav-counts, notifications, push, search, cron/admin-alerts, lib/admin-nav.js, admin-push.js, admin-work-queue.js) plus the two route changes listed under "Outside the inventory". Items in API / rules / money sections are therefore marked OK as unchanged.
5. Items with no greppable key are sub-details of a verified section item ("covered") or server items (unchanged).
6. `npm test`: tests 449, pass 449, fail 0.

"OK" includes 110 items whose handler/API is wired but whose on-screen wording changed to the design wording (old text shown in the note).

## Counts
| Status | Items |
|---|---|
| OK | 1833 (of which 110 wording-only) |
| CHANGED | 24 |
| MISSING | 0 |
| INFO (scope/count text) | 96 |

## Non-OK items
| Item | Inventory | Status | New file:line | Note |
|---|---|---|---|---|
| Close button `.admin-nav-close` (X), visible ≤1024px only (219-221). | frame-dashboard.md:96 | CHANGED | components/admin/shell/AdminShell.js:184 | No drawer close X; phone menu is a <Sheet> (close button, Escape) |
| Footer badge: avatar initial (`userData.name[0]` or "A"), name (`userData.name` → "Limited | frame-dashboard.md:99 | CHANGED | components/admin/shell/AdminShell.js:145 | Footer keeps avatar initial + name; email only as tooltip (and Menu sheet subtitle on phones); adds system status line |
|  — Add Custom Product | frame-dashboard.md:113 | CHANGED | app/[lang]/(site)/admin/page.js:137; app/[lang]/(site)/admin/products/page.js:559 | "Add Custom Product" sidebar link removed; now dashboard Add product menu + Products page button |
|  — Add Apparel Product | frame-dashboard.md:117 | CHANGED | app/[lang]/(site)/admin/page.js:138; app/[lang]/(site)/admin/apparel/page.js:343 | "Add Apparel Product" sidebar link removed; now dashboard Add product menu + Apparel catalog button |
| Total: 7 sections, 23 links. For staff, items are filtered by `areaAllowsPath` on the path | frame-dashboard.md:129 | CHANGED | lib/admin-nav.js:29 | Sidebar IA is now 5 groups / 17 items with pill tabs (BUILD-SPEC §3), not 7 sections / 23 links. All old hrefs still resolve; staff filtering kept (navForAccess). Memory note says the original sidebar was an owner decision: confirm owner approved the new IA. |
| Products: `/admin/products/new` lights "Add Custom Product" only; on `/admin/products` `ty | frame-dashboard.md:139 | CHANGED | lib/admin-nav.js:43 | No "Add Custom Product" nav item to light; /admin/products/* lights Print products › Products |
| Hamburger `.admin-menu-btn` | frame-dashboard.md:149 | CHANGED | components/admin/shell/AdminShell.js:349 | Hamburger replaced by phone bottom tab bar + Menu sheet |
| Quick search input — placeholder "Search catalog, products, SKUs, or orders..."; only stor | frame-dashboard.md:150 | CHANGED | components/admin/shell/AdminShell.js:368 | Decorative search replaced by a real ⌘K CommandPalette (POST /api/admin/search, admin only) |
| "System Operational" pill with pulsing dot (`.status-dot-pulse`, globals.css:337) | frame-dashboard.md:151 | CHANGED | components/admin/shell/AdminShell.js:150 | Static "System Operational" pill removed; sidebar footer shows a status line instead |
| **Add Product** button → `/admin/products/new` | frame-dashboard.md:152 | CHANGED | app/[lang]/(site)/admin/page.js:120 | Top-bar Add Product moved to the dashboard Add product menu (admins only) and catalog pages |
| Escape closes the mobile drawer (only listener while open) | frame-dashboard.md:158 | CHANGED | components/admin/ui/index.js:255 | No drawer; Escape closes the Menu Sheet (kit Sheet) |
| Backdrop `.admin-backdrop` click closes drawer | frame-dashboard.md:159 | CHANGED | components/admin/ui/index.js:240 | No drawer backdrop; Sheet backdrop instead |
| Drawer CSS: ≤1024px sidebar becomes fixed off-canvas (`width:min(300px,86vw)`, z 1001, bac | frame-dashboard.md:160 | CHANGED | app/[lang]/(site)/admin/admin.css | Drawer CSS removed from globals.css; shell CSS in admin.css |
| Global phone overrides for all admin pages (≤640px): grids forced to 1 column, flex wrap,  | frame-dashboard.md:161 | CHANGED | app/[lang]/(site)/admin/admin.css | Global admin phone overrides removed from globals.css; replaced by ax- rules in admin.css |
| Decorative today (don't mistake for features, don't silently "keep" as fake): top-bar sear | frame-dashboard.md:298 | CHANGED | components/admin/shell/AdminShell.js:368 | Decorative search/pill not kept as fakes: search is real (⌘K), pill removed |
| `<form onSubmit=handleSaveSettings>` (`:310-704`), which contains: | settings-portal.md:35 | CHANGED | app/[lang]/(site)/admin/settings/page.js:27 | One long page split into ?tab=payments\|suppliers\|tax\|delivery\|integrations\|app; every card still rendered |
| `CustomPrintPricingManager` (`:711`, defined `:731-1017`) | settings-portal.md:44 | CHANGED | app/[lang]/(site)/admin/settings/page.js:590 → app/[lang]/(site)/admin/pricing/page.js:579 | CustomPrintPricingManager removed from Settings; Settings shows a link card to Print pricing › In-house formula (CustomPrintCostingTab) |
| Pressing **Enter** in any input inside the form (including the SinaLite Client ID / Secret | settings-portal.md:119 | CHANGED | app/[lang]/(site)/admin/settings/page.js:380, :517 | Stripe and SinaLite are now separate forms: Enter in a SinaLite field submits the SinaLite save (with confirm), no longer Save Stripe Settings |
| API: `app/api/admin/custom-print-settings/route.js`. GET uses `getCustomPrintSettings()` ( | settings-portal.md:157 | CHANGED | app/[lang]/(site)/admin/pricing/page.js:579 | Whole card merged into Print pricing › In-house formula (same API, same POST body) |
| Loading — `page.js:805` | settings-portal.md:161 | CHANGED | app/[lang]/(site)/admin/pricing/page.js:605 | Loading now skeleton; load failure now ErrorState (GAPS C6) instead of silent client defaults |
| **Save Pricing Settings** (top-right) | settings-portal.md:162 | CHANGED | app/[lang]/(site)/admin/pricing/page.js:653 | Save now behind a useConfirm ("Save formula…"); same POST |
| **Interactive Backend Calculation Simulator** (local only, never saved) | settings-portal.md:166 | CHANGED | app/[lang]/(site)/admin/pricing/page.js:669 | Settings simulator merged into the pricing Live simulator (all inputs exist there) |
| Simulator math — `:790-803` | settings-portal.md:167 | CHANGED | app/[lang]/(site)/admin/pricing/page.js:669 | The Settings card's own in-browser formula (clicks = qty/imposition, no sheet rounding) was NOT kept; the merged simulator uses calculateCustomPrintPrice (checkout engine) per GAPS C6. Different numbers from the old Settings simulator for the same inputs. |
| Breakdown rows 1-5 — `:982-1012` | settings-portal.md:168 | CHANGED | app/[lang]/(site)/admin/pricing/page.js:669 | Breakdown rows now come from the pricing simulator / PriceStepsSheet |

## Outside the inventory (found during the sweep)
| Item | Old | New | Status | Note |
|---|---|---|---|---|
| Admin CSS in `app/globals.css` (`.admin-shell`…`.admin-main`, `.admin-form-grid`, `.status-dot-pulse`, phone overrides; ~150 lines) | app/globals.css:131-145, 330-340, 658-781 | removed; file also converted to different line endings | CHANGED | Build rule 3 says do not touch globals.css. Removed rules are admin-only (no remaining non-admin users of the removed class names found), so the storefront should be unaffected, but this is a shared-file edit to confirm. |
| `POST /api/checkout/resume` (portal "Complete payment") | app/api/checkout/resume/route.js | +rate limit 20/10 min per IP (429), +orderId format check (404) | CHANGED | Amount logic unchanged, but rule 1 says no behaviour change to existing app/api routes. Edited 2026-12-23 05:13, after the backup. |
| `POST /api/contact` (storefront contact form) | app/api/contact/route.js | +rate limit 5/10 min, body/field size caps, email format check, no PII in logs | CHANGED | Storefront route, outside the admin UI redesign. Same timestamp as above. |
| `lib/i18n/messages/account.{en,fr-CA}.js` | rewritten | | CHANGED (expected) | Portal redesign strings; no supplier names / ProductionProgress found in account page or messages. |

## Full table
| Item | Old file:line | New file:line | Status | Note |
|---|---|---|---|---|
| **apparel-orders.md** | | | | |
| This is the list of what the redesign has to keep. Each item gives its source as `file:line`. Paths are relati (inv:3) |  |  | INFO | summary/scope text, not a feature |
| `P` = `app/[lang]/(site)/admin/orders/apparel/[id]/page.js` (inv:6) | app/[lang]/(site)/admin/orders/page.js:52 | app/[lang]/(site)/admin/orders/page.js:71 | INFO | summary/scope text, not a feature |
| `L` = `components/admin/ApparelOrdersList.js` (inv:7) | app/[lang]/(site)/admin/orders/page.js:7 | app/[lang]/(site)/admin/orders/page.js:12 | INFO | summary/scope text, not a feature |
| `AA` = `components/admin/ApparelOrderActions.js` (inv:8) | app/[lang]/(site)/admin/orders/apparel/[id]/page.js:18 | app/[lang]/(site)/admin/orders/apparel/[id]/page.js:20 | INFO | summary/scope text, not a feature |
| `SD` = `components/admin/ApparelStatusDialog.js` (inv:9) | app/[lang]/(site)/admin/orders/apparel/[id]/page.js:21 | app/[lang]/(site)/admin/orders/apparel/[id]/page.js:31 | INFO | summary/scope text, not a feature |
| `EF` = `components/admin/EmailFlow.js` (inv:10) | app/[lang]/(site)/admin/orders/apparel/[id]/page.js:19 | app/[lang]/(site)/admin/orders/apparel/[id]/page.js:21 | INFO | summary/scope text, not a feature |
| `OSS` = `components/admin/OrderShippingSection.js` (inv:11) | app/[lang]/(site)/admin/orders/apparel/[id]/page.js:23 | app/[lang]/(site)/admin/orders/apparel/[id]/page.js:23 | INFO | summary/scope text, not a feature |
| `ESC` = `components/admin/EshipperShipmentCard.js` (inv:12) | app/[lang]/(site)/admin/orders/page.js:699 | app/[lang]/(site)/admin/orders/page.js:731 | INFO | summary/scope text, not a feature |
| `OPB` = `components/admin/OrderPricingBreakdown.js` (inv:13) | app/[lang]/(site)/admin/orders/apparel/[id]/page.js:24 | app/[lang]/(site)/admin/orders/apparel/[id]/page.js:24 | INFO | summary/scope text, not a feature |
| `SBM` = `components/admin/SsBlankOrderModal.js` (inv:14) | app/[lang]/(site)/admin/orders/apparel/[id]/page.js:22 | app/[lang]/(site)/admin/orders/apparel/[id]/page.js:32 | INFO | summary/scope text, not a feature |
| `WS` = `app/[lang]/(site)/print/apparel-orders/[id]/page.js` (inv:15) | app/[lang]/(site)/admin/orders/apparel/[id]/page.js:263 | app/[lang]/(site)/admin/orders/apparel/[id]/page.js:333 | INFO | summary/scope text, not a feature |
| `LB` = `app/[lang]/(site)/print/apparel-orders/[id]/label/page.js` (inv:16) | app/[lang]/(site)/admin/orders/apparel/[id]/page.js:263 | app/[lang]/(site)/admin/orders/apparel/[id]/page.js:333 | INFO | summary/scope text, not a feature |
| `SS` = `app/[lang]/(site)/admin/apparel/ss/page.js` (inv:17) |  |  | INFO | summary/scope text, not a feature |
| `SAP` = `components/admin/SsAdminParts.js` (inv:18) | app/[lang]/(site)/admin/apparel/ss/page.js:16 | app/[lang]/(site)/admin/apparel/ss/page.js:22 | INFO | summary/scope text, not a feature |
| `SI` = `components/admin/SsInvoices.js` (inv:19) | app/[lang]/(site)/admin/apparel/ss/page.js:15 | app/[lang]/(site)/admin/apparel/ss/page.js:21 | INFO | summary/scope text, not a feature |
| `DS` = `components/admin/DecorationSettings.js` (inv:20) | app/[lang]/(site)/admin/apparel/ss/page.js:14 | app/[lang]/(site)/admin/apparel/ss/page.js:20 | INFO | summary/scope text, not a feature |
| `OM` = `app/[lang]/(site)/admin/orders/page.js` (the Order Manager that hosts the Apparel list) (inv:21) | lib/print-order-tabs.js:2 | lib/print-order-tabs.js:2 | INFO | summary/scope text, not a feature |
| **Admin layout guard** (`app/[lang]/(site)/admin/layout.js:38-49,108-125`). The admin UI opens only for an adm (inv:27) | app/[lang]/(site)/admin/layout.js:3 | app/[lang]/(site)/admin/merchant/page.js:12 | OK |  |
| **Server gate.** Every API in scope calls `requireAdmin` (`lib/admin-auth.js:63`). That needs a Bearer ID toke (inv:28) | lib/admin-auth.js:10 | lib/admin-auth.js:10 | OK |  |
| **The client uses `adminFetch`** (`lib/admin-fetch.js`), which adds the ID token. Plain `<a href>` links to th (inv:29) | app/api/admin/orders/eshipper-shipment/label/route.js:6 | app/api/admin/orders/eshipper-shipment/label/route.js:6 | OK |  |
| **The apparel order page reads Firestore directly from the browser**: `getDoc(doc(db,"orders",id))` (`P:191`). (inv:30) | app/[lang]/(site)/account/page.js:14 | app/[lang]/(site)/account/page.js:15 | OK |  |
| **The print pages (`/print/apparel-orders/...`) are outside the admin layout.** They have no layout guard. The (inv:31) | app/[lang]/(site)/admin/orders/apparel/[id]/page.js:263 | app/[lang]/(site)/admin/orders/apparel/[id]/page.js:333 | OK |  |
| **The sidebar has two entries pointing here**: "Apparel Orders" → `/admin/orders?type=apparel` and "S&S Catalo (inv:32) | components/admin/AdminNavList.js:6 | lib/admin-nav.js:115 (navStateFor) | OK | Active-item logic moved from AdminNavList to lib/admin-nav.js |
| **Files.** Host page `OM`. List component `L`. (inv:38) |  |  | OK |  |
| `?type=apparel` picks the apparel view (`OM:51,55`). `?type=print` gives Print Orders. `?type=all&tab=abandone (inv:43) | app/[lang]/(site)/account/page.js:70 | app/api/admin/nav-counts/route.js:2 | OK |  |
| `?order=<id>`: if that order is apparel, the page `router.replace`s to `/admin/orders/apparel/<id>` (`OM:646-6 (inv:44) | app/[lang]/(site)/admin/orders/page.js:52 | app/[lang]/(site)/admin/orders/page.js:71 | OK |  |
| Header link "N open print orders → Print Orders" switches views (`OM:817-825`). The count rules are at `OM:789 (inv:45) |  | app/[lang]/(site)/admin/orders/page.js:71 | OK | sub-detail; covered by its section item |
| Title "Apparel Orders" and its description (`OM:792,813-814`). (inv:46) |  |  | OK |  |
| All `orders` and `pendingOrders` are read in the browser (`OM:618,628`) and sorted newest first (`OM:640-643`) (inv:49) | app/api/admin/dashboard/route.js:1 | app/api/admin/dashboard/route.js:1 | OK |  |
| Filters: `inView` (kind is apparel, via `lib/order-splitter.js orderKind`, `OM:766-769`) and `isPaidOrder` (`O (inv:50) | app/[lang]/(site)/admin/orders/page.js:12 | app/[lang]/(site)/admin/orders/page.js:15 | OK |  |
| On mount the list fetches `GET /api/admin/apparel-orders/blanks-ordered` (`L:42-49`). This gives the local "Bl (inv:51) | app/[lang]/(site)/admin/orders/apparel/[id]/page.js:17 | app/[lang]/(site)/admin/needs-action/page.js:15 | OK |  |
| **Active**: status is not closed. Closed means `delivered`, `completed` or `cancelled` (`lib/apparel-orders.js (inv:54) | app/[lang]/(site)/admin/orders/page.js:274 | app/[lang]/(site)/account/page.js:410 | OK |  |
| **Completed**: closed orders. (inv:55) |  |  | OK |  |
| **All**. (inv:56) |  |  | OK |  |
| Each tab shows its count in brackets (`L:54,67`). (inv:57) |  | app/[lang]/(site)/account/page.js:410 | OK | sub-detail; covered by its section item |
| There is no `?tab=` param here. The tab is local state that starts at "active" (`L:37`). (inv:58) |  |  | OK |  |
| Free text. It matches code, Firestore id, customer name, email, phone and the garment summary, case-insensitiv (inv:61) |  | app/[lang]/(site)/account/page.js:410 | OK | sub-detail; covered by its section item |
| There is no pagination and no sort control. The sort is fixed: newest first by `orderCreatedIso` (`L:51`). (inv:62) | app/[lang]/(site)/admin/orders/apparel/[id]/page.js:25 | app/[lang]/(site)/admin/orders/apparel/[id]/page.js:25 | OK |  |
| **Order**: the AWM code (`orderCodeOf`), placed date, and `SplitTag` ("With Apparel" / "With Print") for split (inv:65) | app/[lang]/(site)/admin/orders/apparel/[id]/page.js:24 | app/[lang]/(site)/admin/orders/apparel/[id]/page.js:24 | OK |  |
| **Customer**: name and email (`customerOf`). (inv:66) | app/api/admin/orders/submit-ss/route.js:33 | app/api/admin/orders/submit-ss/route.js:33 | OK |  |
| **Garments**: total pieces and a summary line "name · colour, …" with a full-text tooltip (`L:121-124`). (inv:67) |  |  | OK |  |
| **Delivery**: Pickup or the shipping method name (`order.shippingMethod \|\| shippingAddress.ShipMethod`). Under (inv:68) | app/api/admin/orders/shipping-methods/route.js:83 | app/api/admin/orders/shipping-methods/route.js:83 | OK |  |
| **Status**: `ApparelStatusPill` (`L:131`, `components/admin/ApparelStatusPill.js`). Its tooltip is the raw sta (inv:69) | app/[lang]/(site)/admin/orders/apparel/[id]/page.js:20 | app/[lang]/(site)/admin/orders/apparel/[id]/page.js:22 | OK |  |
| **View** button → `/admin/orders/apparel/<id>` (`L:133-135`). (inv:70) | app/[lang]/(site)/admin/orders/page.js:52 | app/[lang]/(site)/admin/orders/page.js:71 | OK |  |
| Loading: spinner, "Loading orders…" (`L:89-90`). (inv:73) |  |  | OK |  |
| Empty: three different messages, for a search, the Active tab, or other tabs (`L:91-95`). (inv:74) |  | app/[lang]/(site)/admin/orders/page.js:71 | OK | sub-detail; covered by its section item |
| Overlay read failed: a red notice that a local Blanks Ordered mark may not show, and that sending blanks is st (inv:75) |  | app/[lang]/(site)/admin/orders/page.js:71 | OK | sub-detail; covered by its section item |
| **File.** `P`. A client page using `useParams`, with `id` URL-decoded (`P:162-163`). (inv:81) | app/[lang]/(site)/admin/orders/apparel/[id]/page.js:12 | app/[lang]/(site)/admin/orders/apparel/[id]/page.js:14 | OK |  |
| In parallel: the Firestore order doc, plus `GET /api/admin/apparel-orders/blanks-ordered` (the local overlay). (inv:86) | app/[lang]/(site)/admin/orders/apparel/[id]/page.js:115 | app/[lang]/(site)/admin/needs-action/page.js:78 | OK |  |
| The order shown is built as `withEshipOverlay(withBlanksOverlay(order, local), eshipOverlay)`. `withEshipOverl (inv:87) | app/[lang]/(site)/admin/orders/apparel/[id]/page.js:17 | app/[lang]/(site)/admin/orders/apparel/[id]/page.js:19 | OK |  |
| `reloadKey` refetches everything after most actions (`P:170`). (inv:88) | app/[lang]/(site)/admin/orders/apparel/[id]/page.js:170 | app/[lang]/(site)/admin/needs-action/page.js:72 | OK |  |
| Loading: "Loading order…". (inv:91) |  |  | OK | wired; wording changed (old: "Loading order…") |
| Missing: "Order not found." (inv:92) |  |  | OK |  |
| Error: "Could not load this order." (inv:93) |  |  | OK |  |
| Each of these shows a "← Apparel Orders" link (to `/admin/orders?type=apparel`). (inv:94) | app/api/admin/orders/shipping-methods/route.js:11 | app/api/admin/orders/shipping-methods/route.js:11 | OK | wired; wording changed (old: "← Apparel Orders") |
| Overlay read failure: a red notice (`P:300`). (inv:95) |  | app/api/admin/orders/shipping-methods/route.js:11 | OK | sub-detail; covered by its section item |
| `blanksMsg`: an amber line used for local-only notices and undo errors (`P:299`). (inv:96) | app/[lang]/(site)/admin/orders/apparel/[id]/page.js:168 | app/[lang]/(site)/admin/orders/apparel/[id]/page.js:191 | OK |  |
| **Back link** "← Apparel Orders" → `/admin/orders?type=apparel` (`P:243-245`). (inv:99) | app/api/admin/orders/shipping-methods/route.js:11 | app/api/admin/orders/shipping-methods/route.js:11 | OK | wired; wording changed (old: "← Apparel Orders") |
| **Order code + edit (`OrderCodeEditor`, `AA:169-214`)** (inv:100) | app/[lang]/(site)/admin/orders/apparel/[id]/page.js:18 | app/[lang]/(site)/admin/orders/apparel/[id]/page.js:20 | OK |  |
| Shows the AWM code as the H1, with a pencil button "Change order number". (inv:101) |  |  | OK |  |
| Edit mode has an autofocused input (`Enter` = save, `Escape` = cancel), Save and Cancel (`AA:200-205`). (inv:102) |  | app/[lang]/(site)/admin/orders/apparel/[id]/page.js:20 | OK | sub-detail; covered by its section item |
| Help text: "Use the number from the Apex Suite mockup…". If live S&S orders exist, an amber warning says "Blan (inv:103) |  | app/[lang]/(site)/admin/orders/apparel/[id]/page.js:20 | OK | sub-detail; covered by its section item |
| Save → **`POST /api/admin/apparel-orders/[id]/code` `{code}`** (`AA:179`). The route (`app/api/admin/apparel-o (inv:104) | app/[lang]/(site)/admin/orders/apparel/[id]/page.js:115 | app/[lang]/(site)/admin/needs-action/page.js:78 | OK |  |
| checks the format with `normalizeOrderCode` (error text at `:22`); (inv:105) | app/api/admin/apparel-orders/[id]/code/route.js:8 | app/api/admin/apparel-orders/[id]/code/route.js:8 | OK |  |
| refuses a code that another checkout already uses (409, `:34-36`); (inv:106) |  | app/api/admin/apparel-orders/[id]/code/route.js:8 | OK | sub-detail; covered by its section item |
| updates `orderCode`, `previousOrderCodes` (arrayUnion), `orderCodeChangedAt` and `orderCodeChangedBy` on **eve (inv:107) | app/api/admin/apparel-orders/[id]/code/route.js:3 | app/api/admin/apparel-orders/[id]/code/route.js:3 | OK |  |
| **WRITES LIVE except when `APEX_LOCAL_PREVIEW=1`** (`isLocalPreview`, `:50-51`). Under plain `next dev` this r (inv:108) | lib/local-preview.js:2 | lib/local-preview.js:2 | OK |  |
| The `key={code}` remounts the editor after a change (`P:251`). (inv:109) |  | lib/local-preview.js:2 | OK | sub-detail; covered by its section item |
| **Status pill** and **SplitTag** (`P:252-253`). (inv:110) |  |  | OK |  |
| **Sub-line**: "Placed <date> · N garments · Firestore id <id>". If `previousOrderCodes` exists: " · was AWM-…, (inv:111) | app/api/admin/apparel-orders/[id]/code/route.js:3 | app/api/admin/apparel-orders/[id]/code/route.js:3 | OK |  |
| **Buttons** (`P:260-297`) (inv:112) |  |  | OK |  |
| **Change status** → opens `ApparelStatusDialog` (section 2.6). (inv:113) | app/[lang]/(site)/admin/orders/apparel/[id]/page.js:21 | app/[lang]/(site)/admin/orders/apparel/[id]/page.js:31 | OK |  |
| **Email customer** → opens `EmailCustomerDialog` (section 2.7). (inv:114) | app/[lang]/(site)/admin/orders/apparel/[id]/page.js:18 | app/[lang]/(site)/admin/orders/apparel/[id]/page.js:33 | OK |  |
| **Print work sheet** → `<a target=_blank>` to `/print/apparel-orders/<id>` (section 3). (inv:115) | app/[lang]/(site)/admin/orders/apparel/[id]/page.js:263 | app/[lang]/(site)/account/page.js:696 | OK | wired; wording changed (old: "Print work sheet") |
| **Print label** plus a **Boxes** number input (1–20). The link is `/print/apparel-orders/<id>/label?boxes=N` ( (inv:116) | app/[lang]/(site)/admin/orders/apparel/[id]/page.js:179 | app/[lang]/(site)/admin/orders/apparel/[id]/page.js:202 | OK |  |
| **When blanks are already ordered** (`blanksOrderedVia(order)` is "manual" or "website"), the two S&S buttons  (inv:117) | app/api/admin/orders/submit-ss/route.js:35 | app/api/admin/orders/submit-ss/route.js:35 | OK |  |
| "Blanks ordered — marked by hand on <date>", or (inv:118) |  | app/api/admin/orders/submit-ss/route.js:35 | OK | sub-detail; covered by its section item |
| "Blanks ordered — sent to S&S on <submittedAt of last live S&S order>" (`P:274-286`). (inv:119) |  | app/api/admin/orders/submit-ss/route.js:35 | OK | sub-detail; covered by its section item |
| **Undo** (manual marks only) asks `window.confirm(...)`, then calls **`POST /api/admin/apparel-orders/blanks-o (inv:120) | app/[lang]/(site)/admin/orders/apparel/[id]/page.js:115 | app/[lang]/(site)/admin/orders/apparel/[id]/page.js:143 | OK |  |
| **When blanks are not yet ordered**: (inv:121) |  | app/[lang]/(site)/admin/orders/apparel/[id]/page.js:143 | OK | sub-detail; covered by its section item |
| **Blanks Ordered** → `BlanksOrderedDialog` (section 2.8). (inv:122) | app/[lang]/(site)/admin/orders/apparel/[id]/page.js:122 | app/[lang]/(site)/admin/orders/apparel/[id]/page.js:150 | OK |  |
| **Send blank order to S&S** (primary) → `SsBlankOrderModal` (section 2.9). It is **disabled with a tooltip whe (inv:123) | app/api/admin/orders/ss-extras/route.js:1 | app/api/admin/orders/ss-extras/route.js:1 | OK |  |
| **One card per garment** (`Garment`, `P:38-112`). The data comes from `garmentLines(order)` (`lib/apparel-orde (inv:126) | app/[lang]/(site)/admin/orders/apparel/[id]/page.js:25 | app/[lang]/(site)/admin/orders/apparel/[id]/page.js:25 | OK |  |
| name, "supplier · productId · fit", and quantity in pcs; (inv:127) |  | app/[lang]/(site)/admin/orders/apparel/[id]/page.js:25 | OK | sub-detail; covered by its section item |
| **mockup images per side** (the designed product, front/back/…), in up to 3 columns (`P:50-60`); (inv:128) |  | app/[lang]/(site)/admin/orders/apparel/[id]/page.js:25 | OK | sub-detail; covered by its section item |
| **Colour** with a swatch (`colorHex`); (inv:129) | app/[lang]/(site)/admin/orders/apparel/[id]/page.js:66 | app/[lang]/(site)/account/page.js:674 | OK |  |
| **Print method**, plus print location and decoration note; (inv:130) |  |  | OK |  |
| **Sizes**: a size/qty grid, or "No size breakdown on this line (N pcs)"; (inv:131) |  |  | OK |  |
| **Customer files**: name, side, and size in inches, each with a **Download** link (`<a download>` to `f.downlo (inv:132) | app/[lang]/(site)/admin/orders/apparel/[id]/page.js:100 | app/[lang]/(site)/admin/orders/apparel/[id]/page.js:128 | OK |  |
| **Customer notes** in a yellow box. (inv:133) |  |  | OK |  |
| **Empty**: "No apparel lines on this order." (`P:304-306`). (inv:134) |  |  | OK |  |
| **Pricing & payment** card → `OrderPricingBreakdown` (section 2.10). (inv:135) | app/[lang]/(site)/admin/orders/apparel/[id]/page.js:24 | app/[lang]/(site)/admin/orders/apparel/[id]/page.js:24 | OK | wired; wording changed (old: "Pricing & payment") |
| **All garments by size** roll-up card, shown only when there is more than one garment (`P:311-316`, `sizeRollU (inv:136) | app/[lang]/(site)/admin/orders/apparel/[id]/page.js:25 | app/[lang]/(site)/admin/orders/apparel/[id]/page.js:25 | OK |  |
| **Customer**: name, a `mailto:` email link, and phone (`P:320-325`). (inv:139) |  |  | OK |  |
| **Delivery** (`P:327-352`) (inv:140) |  |  | OK |  |
| Pickup or Shipping icon and method. The address: the line1 store text for a pickup, or the full ship address. (inv:141) |  |  | OK | sub-detail; covered by its section item |
| The **shipping class line** names the `shippingClassType` ("Apparel shipping class" / "Print (SinaLite) rate"  (inv:142) | app/[lang]/(site)/admin/orders/apparel/[id]/page.js:335 | app/[lang]/(site)/admin/orders/apparel/[id]/page.js:407 | OK |  |
| **Mixed-cart notes**: (inv:143) |  | app/[lang]/(site)/admin/orders/apparel/[id]/page.js:407 | OK | sub-detail; covered by its section item |
| `shippingPaidOn` together with `shippingApparel`: "the print shipping was charged on X. This apparel ships sep (inv:144) | app/[lang]/(site)/admin/orders/apparel/[id]/page.js:341 | app/[lang]/(site)/admin/orders/apparel/[id]/page.js:413 | OK |  |
| otherwise: "Ship with the same service" (`P:341-343`). (inv:145) |  |  | OK |  |
| **The apparel surcharge share of the cart's shipping** (`shippingApparelSurcharge`), with two wordings (priced (inv:146) | app/[lang]/(site)/admin/orders/apparel/[id]/page.js:344 | app/[lang]/(site)/admin/orders/apparel/[id]/page.js:416 | OK |  |
| **Tracking** line: number and carrier (`P:351`). (inv:147) |  |  | OK |  |
| **Shipping section**: `OrderShippingSection`, **hidden for pickup orders** (`P:355-369`). See section 2.4. (inv:148) | app/[lang]/(site)/admin/orders/apparel/[id]/page.js:23 | app/[lang]/(site)/admin/orders/apparel/[id]/page.js:23 | OK |  |
| **"Shipped" notify flow from shipping**: `shippedNotify` → `NotifyCustomerDialog` (`P:370-378`). (inv:149) | app/[lang]/(site)/admin/orders/apparel/[id]/page.js:19 | app/[lang]/(site)/admin/orders/apparel/[id]/page.js:21 | OK |  |
| Triggered by `onShipped` (a real eShipper label booked or linked) and by `onTrackingSaved` (manual or Huuneh t (inv:150) | app/[lang]/(site)/admin/orders/apparel/[id]/page.js:359 | app/[lang]/(site)/admin/orders/apparel/[id]/page.js:431 | OK |  |
| The question text changes with: booked vs saved, status changed to Shipped, and local mode ("Careful: Send sti (inv:151) |  |  | OK |  |
| Preview and send both use **`POST /api/admin/apparel-orders/[id]/notify` `{status:"shipped", carrier, tracking (inv:152) | app/[lang]/(site)/admin/orders/apparel/[id]/page.js:115 | app/[lang]/(site)/admin/orders/apparel/[id]/page.js:143 | OK |  |
| "Save & notify" opens straight on the preview (`startAt:"preview"`, `P:367`). (inv:153) | app/[lang]/(site)/admin/orders/apparel/[id]/page.js:359 | app/[lang]/(site)/admin/orders/apparel/[id]/page.js:431 | OK |  |
| **Local tracking overlay**: when the save answer has `local`, the page lays the saved tracking fields and the  (inv:154) |  | app/[lang]/(site)/admin/orders/apparel/[id]/page.js:431 | OK | sub-detail; covered by its section item |
| **Blank orders (S&S)** card (`P:381-407`) (inv:155) |  | app/[lang]/(site)/admin/orders/apparel/[id]/page.js:431 | OK | sub-detail; covered by its section item |
| The manual mark: "Ordered outside the website (marked by hand)", the date, who marked it, and the note. (inv:156) |  | app/[lang]/(site)/admin/orders/apparel/[id]/page.js:431 | OK | sub-detail; covered by its section item |
| Each S&S order record (`order.ssOrders`, or legacy `order.ssOrder`) shows: (inv:157) | app/api/admin/dashboard/route.js:19 | app/api/admin/dashboard/route.js:19 | OK |  |
| PO number; (inv:158) |  | app/api/admin/dashboard/route.js:19 | OK | sub-detail; covered by its section item |
| **TEST / LIVE** tag; (inv:159) |  | app/api/admin/dashboard/route.js:19 | OK | sub-detail; covered by its section item |
| garments → customer or shop; (inv:160) |  | app/api/admin/dashboard/route.js:19 | OK | sub-detail; covered by its section item |
| S&S order numbers and submitted date; (inv:161) |  | app/api/admin/dashboard/route.js:19 | OK | sub-detail; covered by its section item |
| "One S&S order with <codes>" (`combinedWith`); (inv:162) | app/api/admin/orders/submit-ss/route.js:246 | app/api/admin/orders/submit-ss/route.js:246 | OK |  |
| "Repeat of <codes>" (`repeatOf`); (inv:163) | app/api/admin/orders/submit-ss/route.js:20 | app/api/admin/orders/submit-ss/route.js:20 | OK |  |
| "Added:" extra lines (style, colour, size, ×qty, from code or by hand); (inv:164) |  |  | OK |  |
| Notes. (inv:165) |  | app/api/admin/orders/submit-ss/route.js:20 | OK | sub-detail; covered by its section item |
| Empty: "None sent yet." (inv:166) |  |  | OK |  |
| **Status history** (`P:409-419`) (inv:167) |  |  | OK |  |
| Newest first (`statusHistory` reversed). (inv:168) | app/api/admin/apparel-orders/[id]/notify/route.js:47 | app/api/admin/apparel-orders/[id]/notify/route.js:47 | OK |  |
| Each entry: a pill, who (`by`), and an email state: green "emailed", red "email failed" (the `emailError` text (inv:169) | app/api/admin/apparel-orders/[id]/status/route.js:57 | app/api/admin/apparel-orders/[id]/status/route.js:57 | OK |  |
| Empty: "Current: <label>. No changes recorded here yet." (inv:170) |  | app/api/admin/apparel-orders/[id]/status/route.js:57 | OK | sub-detail; covered by its section item |
| **Same checkout** card, for split orders only: each `splitParts` label and id, with "(this order)" on the curr (inv:171) | app/api/admin/apparel-orders/[id]/code/route.js:33 | app/api/admin/apparel-orders/[id]/code/route.js:33 | OK |  |
| **Responsive**: a single column under 900px (`P:432`). (inv:172) |  |  | OK |  |
| **The header pill** shows the shipping type: eShipper / Huuneh · local courier / Manual tracking & link (`OSS: (inv:175) |  |  | OK | sub-detail; covered by its section item |
| **Reason line** (`OSS:236-246`). The reasons are `override` (shows the automatic choice), `supplier` (SinaLite (inv:176) | components/admin/OrderShippingSection.js:8 | components/admin/OrderShippingSection.js:8 | OK |  |
| Loading: "Loading shipping…" (`OSS:361`). (inv:177) |  |  | OK |  |
| **`EshipperShipmentCard` is always mounted** (embedded, compact). It loads the shipping info for the section t (inv:178) | components/admin/EshipperShipmentCard.js:360 | components/admin/EshipperShipmentCard.js:31 | OK |  |
| **Fallback when loading fails**: if nothing has loaded, the section switches to manual tracking. If info was a (inv:179) |  | components/admin/EshipperShipmentCard.js:31 | OK | sub-detail; covered by its section item |
| **"Booked it on eShipper's site? Link that eShipper order"** (`LinkHandMade`, `OSS:283-314`). (inv:180) | components/admin/OrderShippingSection.js:83 | components/admin/OrderShippingSection.js:79 | OK |  |
| Shown only for the eShipper type with no active label. (inv:181) |  | components/admin/OrderShippingSection.js:79 | OK | sub-detail; covered by its section item |
| Takes a digits-only input. (inv:182) |  | components/admin/OrderShippingSection.js:79 | OK | sub-detail; covered by its section item |
| Link → **`POST /api/admin/orders/eshipper-shipment {action:"link", eshipperOrderId, confirmNoReference}`**. (inv:183) | components/admin/OrderShippingSection.js:91 | components/admin/OrderShippingSection.js:87 | OK |  |
| If the server answers `canConfirm`, a second button appears: "Yes, it's this order's shipment: link it" (confi (inv:184) | app/api/admin/orders/eshipper-shipment/route.js:532 | app/api/admin/orders/eshipper-shipment/route.js:532 | OK |  |
| On success the order moves to Shipped and the notify flow starts. (inv:185) |  | app/api/admin/orders/eshipper-shipment/route.js:532 | OK | sub-detail; covered by its section item |
| **Warning** when the type is not eShipper but an eShipper label is still active (`OSS:371-373`). (inv:186) |  |  | OK |  |
| **Huuneh type** (`OSS:375-380`): help text ("Book the delivery with Huuneh…", shown while `huunehApi` is false (inv:187) | components/admin/OrderShippingSection.js:49 | components/admin/OrderShippingSection.js:47 | OK |  |
| **Manual type**: `ManualTracking` (`OSS:381`). (inv:188) | app/api/admin/orders/update-tracking/route.js:4 | app/api/admin/orders/update-tracking/route.js:4 | OK |  |
| **`ManualTracking`** (`OSS:249-280`): the `ShipmentFields` plus two buttons. (inv:189) | components/admin/OrderShippingSection.js:16 | components/admin/OrderShippingSection.js:16 | OK |  |
| **Save details** and **Save & notify customer**. The second needs a number or a URL. (inv:190) |  |  | OK |  |
| Both call **`POST /api/admin/orders/update-tracking {orderId, carrier, trackingNumber, trackingUrl, notifyCust (inv:191) | components/admin/ApparelOrderActions.js:82 | components/admin/ApparelOrderActions.js:72 | OK |  |
| The message says whether the order "is now Shipped", and adds "(on this computer only…)" when local. (inv:192) |  |  | OK |  |
| The form remounts when saved tracking arrives (its key includes `savedTracking`, `OSS:332,378,381`). (inv:193) | components/admin/OrderShippingSection.js:132 | components/admin/OrderShippingSection.js:128 | OK |  |
| **Change shipping type** (`OSS:383-402`) (inv:194) |  |  | OK |  |
| A link opens a select: "Automatic (<auto>)" or eShipper / Huuneh / Manual. Save and Cancel. (inv:195) |  | components/admin/OrderShippingSection.js:128 | OK | sub-detail; covered by its section item |
| Save → **`POST /api/admin/orders/eshipper-shipment {action:"set-type", type}`** (`OSS:342-352`). The record is (inv:196) | firestore.rules:136 | firestore.rules:136 | OK |  |
| The card remounts after saving (`cardKey`). (inv:197) | components/admin/OrderShippingSection.js:123 | components/admin/OrderShippingSection.js:119 | OK |  |
| **Load**: **`GET /api/admin/orders/eshipper-shipment?orderId=`** (`ESC:385-405`; route `eshipper-shipment/rout (inv:200) | components/admin/EshipperShipmentCard.js:13 | components/admin/EshipperShipmentCard.js:13 | OK |  |
| Returns eligibility, shipping type, paid shipping, ship-to, the default boxes (from `cartPackages`), pickup de (inv:201) | app/api/admin/orders/eshipper-shipment/route.js:62 | app/api/admin/orders/eshipper-shipment/route.js:62 | OK |  |
| Records live in the admin-only collection `orderShipments/<orderId>`. Older ones are on `orders/<id>.eshipperS (inv:202) | lib/eshipper-shipments-store.js:4 | lib/eshipper-shipments-store.js:4 | OK |  |
| **Not eligible and no active label**: nothing shows when embedded or for a pickup. Otherwise a one-line note ( (inv:203) |  | lib/eshipper-shipments-store.js:4 | OK | sub-detail; covered by its section item |
| **Header**: "eShipper shipment" with a **LIVE LABELS** (red) or **TEST MODE** (yellow) chip (`ESC:592-597`). (inv:204) |  |  | OK |  |
| **Mixed-cart notes**: (inv:205) |  | lib/eshipper-shipments-store.js:4 | OK | sub-detail; covered by its section item |
| `sharedWith`: the label is kept on another part's code (`ESC:599-603`); (inv:206) | app/api/admin/orders/eshipper-shipment/route.js:127 | app/api/admin/orders/eshipper-shipment/route.js:127 | OK |  |
| otherwise "the boxes below include every part you ship yourself (labels)" (`ESC:604-606`). (inv:207) |  | app/api/admin/orders/eshipper-shipment/route.js:127 | OK | sub-detail; covered by its section item |
| **Before a label**, the card shows: (inv:208) |  |  | OK |  |
| **"Customer paid $X for shipping · <name>"**, and "(eShipper rate, N days)" or "(not an eShipper rate: pick a  (inv:209) |  |  | OK |  |
| **To:** name, company and address (`ESC:616-618`); (inv:210) |  |  | OK |  |
| **Boxes editor**. Each row: Count (1–32), L, W, H (1–108 in) and lb each (0.1–150). Remove a row (the last row (inv:211) |  |  | OK |  |
| **Delivery address** toggle: **Residential** (default) / **Business**. Changing it re-checks the prices straig (inv:212) |  |  | OK |  |
| **Insurance** toggle: **No insurance** (default) / **eShipper insurance** / **Carrier insurance**, plus a "Val (inv:213) |  |  | OK |  |
| **Pickup**: Date, Ready at, Closes at, Location (select from `limits.locations`, default FrontDoor) and Instru (inv:214) | app/api/admin/orders/eshipper-shipment/route.js:168 | app/api/admin/orders/eshipper-shipment/route.js:168 | OK |  |
| **Notices**: live labels off (Settings → Integrations); "No eShipper login is set"; ship-to problem (`ESC:692- (inv:215) |  |  | OK |  |
| **Any edit to the boxes or pickup clears the prices** (`edited()`, `ESC:442-444`). (inv:216) | app/api/admin/merchant/listing/route.js:101 | app/api/admin/merchant/listing/route.js:101 | OK |  |
| **Check live prices / Check prices again** → **`POST … {action:"preview", boxes, pickup, residential, insuranc (inv:217) |  | app/api/admin/merchant/listing/route.js:101 | OK | sub-detail; covered by its section item |
| This is a read-only eShipper quote. (inv:218) |  | app/api/admin/merchant/listing/route.js:101 | OK | sub-detail; covered by its section item |
| The service list is a radio group. Each row shows name, transit days, price (eShipper's price to the shop, no  (inv:219) |  |  | OK |  |
| The customer's service is pre-selected. If it is no longer offered: an amber notice and the cheapest is select (inv:220) |  | app/api/admin/merchant/listing/route.js:101 | OK | sub-detail; covered by its section item |
| **The margin line**: "Customer paid $X · this label costs you $Y · $Z left over / more than the customer paid" (inv:221) | app/api/admin/orders/eshipper-shipment/route.js:133 | app/api/admin/orders/eshipper-shipment/route.js:133 | OK |  |
| **Generate Label** → `ConfirmDialog` (`ESC:311-353`). Backdrop click closes it unless busy. (inv:222) | components/admin/EshipperShipmentCard.js:311 | components/admin/EshipperShipmentCard.js:316 | OK |  |
| **Live**: red box ("creates a real <service> shipment, eShipper will charge your account (price), books a pick (inv:223) |  |  | OK |  |
| **Test**: yellow box ("nothing is sent…"). (inv:224) |  |  | OK |  |
| It also shows the residential/business choice and insurance "(as priced)", any quote error, and a collapsible  (inv:225) |  |  | OK |  |
| Buttons: Back, and "**Create label and book pickup**" (red) or "**Make test label**". (inv:226) |  |  | OK |  |
| Confirm → **`POST … {action:"create", boxes, pickup, residential, insurance, serviceId, quoteToken, expectLive (inv:227) | app/api/admin/orders/eshipper-shipment/route.js:13 | app/api/admin/orders/eshipper-shipment/route.js:13 | OK |  |
| The server refuses with 409 `reviewAgain` if the signed quote does not match, the live switch flipped, the pri (inv:228) | app/api/admin/orders/eshipper-shipment/route.js:16 | app/api/admin/orders/eshipper-shipment/route.js:16 | OK |  |
| **Live: a real eShipper shipment that is charged, plus a pickup booking.** It sets the order to Shipped and sa (inv:229) |  |  | OK |  |
| After a non-test label, `onShipped` asks whether to email the customer. (inv:230) | app/[lang]/(site)/admin/orders/apparel/[id]/page.js:359 | app/[lang]/(site)/admin/orders/apparel/[id]/page.js:431 | OK |  |
| **After a label** (`ShipmentDetails`, `ESC:168-259`) (inv:231) | app/api/admin/orders/eshipper-shipment/route.js:51 | app/api/admin/orders/eshipper-shipment/route.js:51 | OK |  |
| Test banner; carrier · service; eShipper order number. (inv:232) |  | app/api/admin/orders/eshipper-shipment/route.js:51 | OK | sub-detail; covered by its section item |
| **Tracking numbers** (all packages) with a **Track** link. (inv:233) |  |  | OK |  |
| **Delivery line**: stage, last event, "checked" time, and **Check delivery now** (`DeliveryLine`, `ESC:281-302 (inv:234) | components/admin/EshipperShipmentCard.js:230 | components/admin/EshipperShipmentCard.js:228 | OK |  |
| **Pickup confirmation number**, or an amber "no confirmation number" warning, with the requested pickup window (inv:235) |  |  | OK |  |
| **Charged / Price**, residential/business, insurance. (inv:236) |  | components/admin/EshipperShipmentCard.js:228 | OK | sub-detail; covered by its section item |
| **eShipper billing** panel (`BillingDetails`, `ESC:93-166`): (inv:237) | components/admin/EshipperShipmentCard.js:93 | components/admin/EshipperShipmentCard.js:96 | OK |  |
| "Not checked yet" with the auto-check schedule (3, 7, 14, 30 and 60 days); (inv:238) |  |  | OK |  |
| not found; not invoiced; (inv:239) |  | components/admin/EshipperShipmentCard.js:96 | OK | sub-detail; covered by its section item |
| costs hidden (status only); (inv:240) |  | components/admin/EshipperShipmentCard.js:96 | OK | sub-detail; covered by its section item |
| full view: "Charged at creation → billed", the ± adjustment, "both before tax", and a needs-review explanation (inv:241) |  |  | OK |  |
| "invoicesMissingAt" warning; adjustment reasons; collapsible "**Invoice lines (as eShipper sent them)**"; bill (inv:242) |  |  | OK |  |
| **Check for adjustments** → `POST … {action:"check-billing"}` (read-only, at most once per 5 minutes per label (inv:243) |  |  | OK |  |
| Box list, and "Made <date> by <who> · message". (inv:244) |  | components/admin/EshipperShipmentCard.js:96 | OK | sub-detail; covered by its section item |
| **View label** (opens a new tab, which is opened on the click to avoid the popup blocker) and **Download**. Bo (inv:245) | components/admin/EshipperShipmentCard.js:60 | components/admin/EshipperShipmentCard.js:63 | OK |  |
| **Cancel shipment / Remove test shipment** asks `window.confirm` (the text differs for real, test and unknown) (inv:246) |  | components/admin/EshipperShipmentCard.js:63 | OK | sub-detail; covered by its section item |
| **"Outcome unknown" state** (`ESC:187-217`) (inv:247) |  |  | OK |  |
| A red explanation. (inv:248) |  | components/admin/EshipperShipmentCard.js:63 | OK | sub-detail; covered by its section item |
| "**Found it in eShipper? Link it here**": an eShipper order number input, then **Link shipment** (`action:"lin (inv:249) |  |  | OK |  |
| "**I checked eShipper: clear this attempt**" (`action:"cancel"`, which makes no eShipper call). (inv:250) |  |  | OK |  |
| **Cancelled history**: a collapsible "Cancelled (N)" list (`ESC:749-758`). (inv:251) |  | components/admin/EshipperShipmentCard.js:63 | OK | sub-detail; covered by its section item |
| **Local note**: "On this computer: shipment records are saved here only" (`ESC:747`). (inv:252) |  |  | OK |  |
| **Auto-polling**: when the card opens with `trackingDue` (a real label not checked in **2 hours**, `TRACKING_C (inv:253) | app/api/admin/orders/eshipper-shipment/route.js:133 | app/api/admin/orders/eshipper-shipment/route.js:133 | OK |  |
| **Message line** shows success or error (`ESC:746`). (inv:254) |  | app/api/admin/orders/eshipper-shipment/route.js:133 | OK | sub-detail; covered by its section item |
| **Stages**: `pick` → (Shipped and not pickup: `shipment`) → `notify` (`SD:15,29`). (inv:257) | app/api/admin/orders/update-tracking/route.js:4 | app/api/admin/orders/update-tracking/route.js:4 | OK |  |
| **pick**: one pill per `APPAREL_STATUSES` entry (`lib/apparel-orders.js:59-73`): Received (`pending_apparel_fu (inv:258) | lib/apparel-orders.js:6 | components/admin/ApparelStatusDialog.js:9 | OK |  |
| Help text explains the email step. (inv:259) |  | components/admin/ApparelStatusDialog.js:9 | OK | sub-detail; covered by its section item |
| Errors show in a red box. Buttons: Cancel and **Save status**. (inv:260) |  |  | OK |  |
| Save → **`POST /api/admin/apparel-orders/[id]/status {status, notify:false}`** (`SD:26`). (inv:261) | app/[lang]/(site)/admin/orders/apparel/[id]/page.js:115 | app/[lang]/(site)/admin/needs-action/page.js:78 | OK |  |
| The route (`[id]/status/route.js:39-60`) updates `status` and `updatedAt`, and arrayUnions a `statusHistory` e (inv:262) | app/api/admin/apparel-orders/[id]/status/route.js:40 | app/api/admin/apparel-orders/[id]/status/route.js:40 | OK |  |
| **WRITES LIVE except under `APEX_LOCAL_PREVIEW=1`** (`isLocalPreview`, `:39`). (inv:263) | lib/local-preview.js:2 | lib/local-preview.js:2 | OK |  |
| The route also supports `preview:true` (returns the email) and `notify:true` (sends inline). The UI uses neith (inv:264) |  | lib/local-preview.js:2 | OK | sub-detail; covered by its section item |
| **shipment** (Shipped, not pickup): `ShipmentDetailsDialog` (`EF:168-200`). (inv:265) | app/[lang]/(site)/admin/orders/page.js:39 | app/[lang]/(site)/admin/orders/page.js:19 | OK |  |
| Carrier, number and URL. (inv:266) |  | app/[lang]/(site)/admin/orders/page.js:19 | OK | sub-detail; covered by its section item |
| **Skip for now**, or **Save details**, which calls **`POST /api/admin/orders/update-tracking`**. (inv:267) | components/admin/ApparelOrderActions.js:82 | components/admin/ApparelOrderActions.js:72 | OK |  |
| **notify**: `NotifyCustomerDialog`. The question says "Status updated to <pill> (with tracking details)", adds (inv:268) | app/[lang]/(site)/admin/orders/apparel/[id]/page.js:19 | app/[lang]/(site)/admin/orders/apparel/[id]/page.js:21 | OK |  |
| Preview and send use **`POST /api/admin/apparel-orders/[id]/notify` `{status, carrier?, trackingNumber?, track (inv:269) | app/[lang]/(site)/admin/orders/apparel/[id]/page.js:115 | app/[lang]/(site)/admin/orders/apparel/[id]/page.js:143 | OK |  |
| On send the route records `customerNotifiedOf` and a `statusHistory` entry `{notify:true, emailed:true}`. Prod (inv:270) | app/api/admin/apparel-orders/[id]/notify/route.js:10 | app/api/admin/apparel-orders/[id]/notify/route.js:10 | OK |  |
| The email is built by `buildApparelStatusEmail` and is **French for French-locale orders** (`lib/apparel-order (inv:271) | app/api/admin/apparel-orders/[id]/notify/route.js:9 | app/api/admin/apparel-orders/[id]/notify/route.js:9 | OK |  |
| Inputs: (inv:274) |  |  | OK | sub-detail; covered by its section item |
| **Subject**, which defaults to "About your Apex Workwear order <code>"; (inv:275) |  |  | OK |  |
| **Message** (a textarea). It is required: "Write a message first." (inv:276) |  |  | OK |  |
| **Preview email** → `NotifyCustomerDialog startAt="preview"`. Preview and send use **`POST /api/admin/orders/s (inv:277) | app/[lang]/(site)/admin/orders/page.js:39 | app/[lang]/(site)/admin/orders/page.js:19 | OK |  |
| The subject is capped at 200 characters and the message at 5000 (`send-email/route.js:37-39`). (inv:278) |  | app/[lang]/(site)/admin/orders/page.js:19 | OK | sub-detail; covered by its section item |
| For apparel orders the send arrayUnions `emailLog {subject, at, by, to}` on the order. Production only (`:50-5 (inv:279) | app/api/admin/orders/send-email/route.js:57 | app/api/admin/orders/send-email/route.js:57 | OK |  |
| Explains that it is for blanks ordered by phone or on the S&S site, and that the order is left out of the "com (inv:282) |  |  | OK |  |
| **Note (optional)**: max `MAX_BLANKS_NOTE` characters (200, per the route header). Autofocused; Enter saves. (inv:283) | app/[lang]/(site)/admin/orders/apparel/[id]/page.js:17 | app/[lang]/(site)/admin/orders/apparel/[id]/page.js:19 | OK |  |
| Backdrop click closes it unless busy. Buttons: Cancel and **Mark blanks ordered**. (inv:284) |  |  | OK |  |
| Save → **`POST /api/admin/apparel-orders/blanks-ordered {orderId, action:"mark", note}`** (`P:129`). (inv:285) | app/[lang]/(site)/admin/orders/apparel/[id]/page.js:115 | app/[lang]/(site)/admin/orders/apparel/[id]/page.js:143 | OK |  |
| The route refuses with 409 if blanks were already sent through the website or already marked (`blanks-ordered/ (inv:286) |  | app/[lang]/(site)/admin/orders/apparel/[id]/page.js:143 | OK | sub-detail; covered by its section item |
| Production saves `orders/<id>.blanksOrdered {manual, at, by, note}`. **LOCAL-ONLY** on this computer: `.data/b (inv:287) | app/api/admin/apparel-orders/blanks-ordered/route.js:7 | app/api/admin/apparel-orders/blanks-ordered/route.js:7 | OK |  |
| The local answer shows "Saved on this computer only…" (`P:440`). (inv:288) |  | app/api/admin/apparel-orders/blanks-ordered/route.js:7 | OK | sub-detail; covered by its section item |
| **Open**: **`POST /api/admin/orders/submit-ss {orderId, preview:true, listUnsent:true}`** (`SBM:66-85`). It re (inv:291) | components/admin/SsBlankOrderModal.js:8 | components/admin/SsBlankOrderModal.js:8 | OK |  |
| **Form** (`SBM:179-326`) (inv:292) |  |  | OK |  |
| **Info line**: "Blank garments only…", the PO number, and in test mode "S&S creates and cancels it (turn on li (inv:293) |  | components/admin/SsBlankOrderModal.js:8 | OK | sub-detail; covered by its section item |
| **Garments to order**: one checkbox per S&S line ("This order has no S&S garments" when there are none). (inv:294) |  |  | OK |  |
| **Combine with other orders not sent yet**: a checkbox list of unsent orders (code · customer · pcs, garments) (inv:295) |  |  | OK |  |
| **Add to this S&S order**: (inv:296) |  |  | OK |  |
| **Repeat a past order**: a code input (Enter adds) and **Add its garments**. This calls `POST /api/admin/order (inv:297) | components/admin/SsBlankOrderModal.js:11 | components/admin/SsBlankOrderModal.js:11 | OK |  |
| **Add garments by hand**: a search (min 2 chars, Enter searches) calls `POST /api/admin/orders/ss-extras {acti (inv:298) | components/admin/SsBlankOrderModal.js:11 | components/admin/SsBlankOrderModal.js:11 | OK |  |
| **Extras table**: an include checkbox, style, colour, size, an editable qty (red border when invalid), From (" (inv:299) |  |  | OK |  |
| **Deliver blanks to**: radios for **The shop** (with the shop address) and **The customer**. The customer opti (inv:300) |  |  | OK |  |
| **Notes** textarea, "kept with this order; S&S orders have no notes field" (`SBM:300-303`). (inv:301) |  |  | OK |  |
| **Warnings**: (inv:302) |  |  | OK |  |
| the order is completed or cancelled (`options.closed`); (inv:303) |  | components/admin/SsBlankOrderModal.js:11 | OK | sub-detail; covered by its section item |
| some garments are unticked, and they cannot be sent from this order later; (inv:304) |  | components/admin/SsBlankOrderModal.js:11 | OK | sub-detail; covered by its section item |
| blanks were already ordered for this order (it can't be sent again; use Repeat on a new order) (`SBM:305-324`) (inv:305) |  | components/admin/SsBlankOrderModal.js:11 | OK | sub-detail; covered by its section item |
| **Review summary** is disabled when busy, when nothing is selected, when extras are invalid, or when blanks ar (inv:306) | app/api/admin/orders/submit-ss/route.js:3 | app/api/admin/orders/submit-ss/route.js:3 | OK |  |
| **Preview** (`SBM:328-369`) (inv:307) |  |  | OK |  |
| Header **TEST order** or **LIVE order: S&S will ship and bill this**. (inv:308) |  |  | OK |  |
| A table with: Orders (when combined), Added (extras), PO number, Ship to, Shipping, Billing, **Pay with**, and (inv:309) |  |  | OK |  |
| Lines table (Style, Colour, Size, Qty, SKU, and "For" when combined or with extras). (inv:310) |  | app/api/admin/orders/submit-ss/route.js:3 | OK | sub-detail; covered by its section item |
| "Fix before sending: …" problems; "S&S API credentials are not set". (inv:311) |  | app/api/admin/orders/submit-ss/route.js:3 | OK | sub-detail; covered by its section item |
| **Back**, then **Send test order** / **Send to S&S**. Send is disabled while there are problems, no lines, no  (inv:312) |  |  | OK |  |
| **Send**: `window.confirm("Send a TEST/LIVE order: PO …, N blank garments for … to the shop/customer?")`, then (inv:313) | components/admin/SsBlankOrderModal.js:10 | components/admin/SsBlankOrderModal.js:10 | OK |  |
| **Calls S&S `placeSsOrder`** (`submit-ss/route.js:209`). It is a live order only when the S&S setting `liveOrd (inv:314) | app/api/admin/orders/submit-ss/route.js:16 | app/api/admin/orders/submit-ss/route.js:16 | OK |  |
| It saves `ssOrder`, `ssOrders` (arrayUnion) and `ssOrderNumbers` on **every included order**, but only when `s (inv:315) | app/api/admin/orders/submit-ss/route.js:31 | app/api/admin/orders/submit-ss/route.js:31 | OK |  |
| It refuses with 409 if blanks were already ordered, whether by the website or by hand (`:116-118`). (inv:316) |  | app/api/admin/orders/submit-ss/route.js:31 | OK | sub-detail; covered by its section item |
| The PO is the order code. Combined POs are "AWM-a/AWM-b", or "AWM-a+N" when over 30 characters (`:17-18`). Com (inv:317) | app/api/admin/orders/submit-ss/route.js:39 | app/api/admin/orders/submit-ss/route.js:39 | OK |  |
| **Done**: "Test order sent to S&S." or "Blank order sent to S&S.", the PO, which orders it covers, and the S&S (inv:318) |  |  | OK |  |
| **Items list**: name, qty × unit, and line total (`OPB:464-477`). (inv:321) |  |  | OK |  |
| **"Charged" box** ("This order (its share of the checkout)" when split): (inv:322) |  |  | OK |  |
| Subtotal; discount with the promo code; shipping with the method. For a split apparel part it adds "· apparel  (inv:323) |  |  | OK |  |
| **each tax line** (per province: GST, PST, HST, QST and so on, `lib/tax-display.js`); (inv:324) |  |  | OK |  |
| total; and for split orders "Whole checkout paid" (`OPB:480-498`). (inv:325) |  |  | OK |  |
| **Payment box**: (inv:326) |  |  | OK | sub-detail; covered by its section item |
| status: Paid or Awaiting payment (`paymentStatus`, `payment_pending`, `isPendingCollection`); (inv:327) | app/api/admin/orders/delete-abandoned/route.js:13 | app/api/admin/orders/delete-abandoned/route.js:13 | OK |  |
| method: test checkout, `paymentMethod`, or "Card via Stripe (test mode)" when the session id starts with `cs_t (inv:328) | components/admin/OrderPricingBreakdown.js:38 | components/admin/OrderPricingBreakdown.js:42 | OK |  |
| paid on; (inv:329) |  | components/admin/OrderPricingBreakdown.js:42 | OK | sub-detail; covered by its section item |
| **Stripe session / payment intent ids** (the last 14 characters, full id as a tooltip); (inv:330) |  | components/admin/OrderPricingBreakdown.js:42 | OK | sub-detail; covered by its section item |
| **Shipping charged / spent (± gain)**; (inv:331) |  | components/admin/OrderPricingBreakdown.js:42 | OK | sub-detail; covered by its section item |
| **Profit (before tax)** with margin %, and "*" when costs are incomplete (`OPB:500-528`). (inv:332) |  |  | OK |  |
| **Profit data**: **`GET /api/admin/orders/profit?orderId=`**, admin only. It holds supplier costs. On 403 the  (inv:333) | components/admin/OrderPricingBreakdown.js:11 | components/admin/OrderPricingBreakdown.js:11 | OK |  |
| **View full breakdown (costs, prices, profit, tax)** button opens `BreakdownModal`, a portal (`OPB:355-446`).  (inv:334) | app/[lang]/(site)/admin/pricing/page.js:591 | app/[lang]/(site)/admin/pricing/page.js:602 | OK | wired; wording changed (old: "View full breakdown (costs, prices, profit, tax)") |
| Header: "Order breakdown · staff only", code, customer, **source chips** (Costs: recorded at checkout or estim (inv:335) |  |  | OK |  |
| **KPI tiles**: Charged (before tax), Our costs, Profit, Margin, Total charged (with tax). (inv:336) |  | app/[lang]/(site)/admin/pricing/page.js:602 | OK | sub-detail; covered by its section item |
| **Shipping · charged vs spent** panel with where the cost came from. (inv:337) |  |  | OK |  |
| **Cost, price and profit table**. Per line and per part: blank garments, DTF/screen/embroidery, oversize, setu (inv:338) |  |  | OK |  |
| **Whole checkout** for split orders (`OPB:420-432`). (inv:339) |  |  | OK |  |
| **Price breakdown per item**: parts, options, volume-tier %, and a **per-size table** (price/pc, apparel/pc in (inv:340) | components/admin/OrderPricingBreakdown.js:12 | components/admin/OrderPricingBreakdown.js:12 | OK |  |
| **Never on the work sheet or label, and never shown to customers** (`OPB:3-12`). (inv:341) |  | components/admin/OrderPricingBreakdown.js:12 | OK | sub-detail; covered by its section item |
| **File.** `WS`. It is outside the admin layout. (inv:347) |  |  | OK |  |
| **Data.** Only `GET /api/admin/apparel-orders/[id]/worksheet` (`WS:25`). The route builds `apparelWorkSheet(or (inv:349) | app/api/admin/apparel-orders/[id]/worksheet/route.js:5 | app/api/admin/apparel-orders/[id]/worksheet/route.js:5 | OK |  |
| US Letter, 8.5×11 in, 0.4 in margins (`@page`, `WS:46-95`). The page is greyed on screen; print-colour-exact i (inv:352) |  | app/api/admin/apparel-orders/[id]/worksheet/route.js:5 | OK | sub-detail; covered by its section item |
| **No-print bar**: a **Print** button (`window.print()`) and the note "Staff copy… No prices or payment details (inv:353) | app/api/admin/apparel-orders/[id]/label/route.js:1 | app/api/admin/apparel-orders/[id]/label/route.js:1 | OK |  |
| Logo (`/Apex-Workwear-Logo-Horizontal.webp`); "Apparel work order"; **code**; placed date and status label. (inv:356) |  |  | OK |  |
| **Ordered and Due dates** with the turnaround (`lib/turnaround.js`). (inv:357) |  | app/api/admin/apparel-orders/[id]/label/route.js:1 | OK | sub-detail; covered by its section item |
| Total pcs and the per-size roll-up (`WS:103-123`). (inv:358) |  | app/api/admin/apparel-orders/[id]/label/route.js:1 | OK | sub-detail; covered by its section item |
| **Fulfilment bar**: "Customer picks up / STORE PICKUP" (an inverted black bar) or "Ship to customer / <method> (inv:359) |  | app/api/admin/apparel-orders/[id]/label/route.js:1 | OK | sub-detail; covered by its section item |
| **Customer**: name, phone and email (`WS:133-137`). (inv:360) |  |  | OK |  |
| **One block per garment**: (inv:361) |  | app/api/admin/apparel-orders/[id]/label/route.js:1 | OK | sub-detail; covered by its section item |
| name, supplier · productId · fit, qty; (inv:362) |  | app/api/admin/apparel-orders/[id]/label/route.js:1 | OK | sub-detail; covered by its section item |
| up to 2 mockups, larger when there is a single garment; (inv:363) |  | app/api/admin/apparel-orders/[id]/label/route.js:1 | OK | sub-detail; covered by its section item |
| colour; print method / location; decoration note; (inv:364) |  | app/api/admin/apparel-orders/[id]/label/route.js:1 | OK | sub-detail; covered by its section item |
| size table with a total; (inv:365) |  | app/api/admin/apparel-orders/[id]/label/route.js:1 | OK | sub-detail; covered by its section item |
| artwork thumbnails (images only, via `inlinePreviewLink`) with name and size. Empty: "**Waiting for customer a (inv:366) | app/[lang]/(site)/print/apparel-orders/[id]/page.js:11 | app/[lang]/(site)/print/apparel-orders/[id]/page.js:11 | OK |  |
| customer notes; (inv:367) |  | app/[lang]/(site)/print/apparel-orders/[id]/page.js:11 | OK | sub-detail; covered by its section item |
| **tick boxes**: Blanks counted / Printed / QC / Packed (`WS:139-200`). (inv:368) |  | app/[lang]/(site)/print/apparel-orders/[id]/page.js:11 | OK | sub-detail; covered by its section item |
| **Internal notes** (`sheet.staffNotes`); a **Production notes** lined area; a **Printed by / Checked by / Date (inv:369) | app/[lang]/(site)/print/apparel-orders/[id]/page.js:202 | app/[lang]/(site)/print/apparel-orders/[id]/page.js:160 | OK |  |
| **States.** "Loading work sheet…", or the API error text (`WS:36-37`). (inv:371) |  |  | OK |  |
| **File.** `LB`. It is outside the admin layout. (inv:377) |  |  | OK |  |
| **Data.** Only `GET /api/admin/apparel-orders/[id]/label`. (inv:379) | app/[lang]/(site)/admin/orders/apparel/[id]/page.js:115 | app/[lang]/(site)/admin/needs-action/page.js:78 | OK |  |
| The route returns 404 "This order has no apparel to label." when there are no apparel lines. (inv:380) |  |  | OK |  |
| It **refuses with 500 if any pricing field slips in** (`label/route.js:21-28`). (inv:381) |  | app/[lang]/(site)/admin/needs-action/page.js:78 | OK | sub-detail; covered by its section item |
| The payload has **no prices, payment, email, phone, street address, artwork, notes, PO numbers, supplier names (inv:382) |  | app/[lang]/(site)/admin/needs-action/page.js:78 | OK | sub-detail; covered by its section item |
| **Query param.** `?boxes=N`, clamped 1–20 (`MAX_BOXES`). It prints N copies marked "Box i of N" (`LB:233,266,2 (inv:384) | app/[lang]/(site)/print/apparel-orders/[id]/label/page.js:4 | app/[lang]/(site)/print/apparel-orders/[id]/label/page.js:4 | OK |  |
| 4×6 in thermal, no margin, pure black and white with one solid bar (`LB:292-334`). (inv:387) |  | app/[lang]/(site)/print/apparel-orders/[id]/label/page.js:4 | OK | sub-detail; covered by its section item |
| **Auto-fit** (`layoutLines`, `LB:239-260`): normal → compact → tiny text, then it continues onto extra labels. (inv:388) | app/[lang]/(site)/print/apparel-orders/[id]/label/page.js:30 | app/[lang]/(site)/print/apparel-orders/[id]/label/page.js:31 | OK |  |
| **No-print bar**: "Print N labels" plus a note (`LB:336-341`). (inv:389) |  | app/[lang]/(site)/print/apparel-orders/[id]/label/page.js:31 | OK | sub-detail; covered by its section item |
| From: name and line. (inv:392) |  | app/[lang]/(site)/print/apparel-orders/[id]/label/page.js:31 | OK | sub-detail; covered by its section item |
| **SHIP / PICK UP** bar with "Box i of N". (inv:393) |  |  | OK |  |
| Customer name (a smaller font when over 22 characters) and city/province only. (inv:394) |  | app/[lang]/(site)/print/apparel-orders/[id]/label/page.js:31 | OK | sub-detail; covered by its section item |
| **Code**; Ordered and Due date boxes. (inv:395) |  |  | OK |  |
| Item lines: name, qty, colour · decoration · locations, sizes. (inv:396) |  | app/[lang]/(site)/print/apparel-orders/[id]/label/page.js:31 | OK | sub-detail; covered by its section item |
| Footer: total pcs and turnaround (`LB:343-382`). (inv:397) |  | app/[lang]/(site)/print/apparel-orders/[id]/label/page.js:31 | OK | sub-detail; covered by its section item |
| **File.** `SS`. Sidebar entry under Apparel & Embroidery. (inv:403) |  |  | OK |  |
| **Who can open it.** Admin only. All APIs are `requireAdmin` (`app/api/admin/ss/*`). (inv:405) | app/api/admin/orders/submit-ss/route.js:27 | app/api/admin/orders/submit-ss/route.js:27 | OK |  |
| **Storage.** Collection `ss_products`; settings at `settings/ssactivewear`; credentials at `settings/ssactivew (inv:407) | lib/ss-store.js:3 | lib/ss-store.js:3 | OK |  |
| **Load.** `GET /api/admin/ss/meta` (configured, apiHost, apiError, brands, settings, storeMode), `GET /api/adm (inv:409) | app/[lang]/(site)/admin/apparel/ss/page.js:131 | app/[lang]/(site)/admin/apparel/ss/page.js:158 | OK |  |
| Title and a description saying 2× cost plus decoration, and that customers only see the final price. (inv:412) |  | app/[lang]/(site)/admin/apparel/ss/page.js:158 | OK | sub-detail; covered by its section item |
| **Status chip**: "Connected · <host>" / "S&S API error" / "S&S API keys missing". (inv:413) |  |  | OK |  |
| **"Local test storage"** chip when `storeMode === "local"`. (inv:414) | app/api/admin/merchant/connection/route.js:22 | app/api/admin/merchant/connection/route.js:22 | OK |  |
| **Missing keys card**: links to `/admin/settings` (S&S API keys are set there) and says how to get them. (inv:415) | app/[lang]/(site)/admin/apparel/ss/page.js:347 | app/api/admin/push/test/route.js:38 | OK |  |
| API error banner. (inv:416) |  | app/api/admin/push/test/route.js:38 | OK | sub-detail; covered by its section item |
| **Tabs** (`SS:356-364`). These are local state with **no `?tab=` param**: (inv:418) |  |  | OK |  |
| Browse S&S (inv:419) |  | app/api/admin/push/test/route.js:38 | OK | sub-detail; covered by its section item |
| Added products (with a count) (inv:420) |  | app/api/admin/push/test/route.js:38 | OK | sub-detail; covered by its section item |
| Volume pricing (inv:421) |  | app/api/admin/push/test/route.js:38 | OK | sub-detail; covered by its section item |
| Decoration (inv:422) |  | app/api/admin/push/test/route.js:38 | OK | sub-detail; covered by its section item |
| Print areas (inv:423) |  | app/api/admin/push/test/route.js:38 | OK | sub-detail; covered by its section item |
| Ordering settings (inv:424) |  | app/api/admin/push/test/route.js:38 | OK | sub-detail; covered by its section item |
| Invoices (inv:425) |  | app/api/admin/push/test/route.js:38 | OK | sub-detail; covered by its section item |
| **Filter form**: (inv:428) |  |  | OK | sub-detail; covered by its section item |
| search text (submits on Enter or the Search button); (inv:429) |  |  | OK | sub-detail; covered by its section item |
| **Brand** select (from `meta.brands`; changing it resets the page); (inv:430) |  |  | OK |  |
| **Category** `TaxonomySelect` (our apparel taxonomy; resets the page). (inv:431) | app/[lang]/(site)/admin/apparel/new/page.js:34 | app/[lang]/(site)/admin/apparel/page.js:9 | OK |  |
| Everything is disabled when S&S is not configured. (inv:432) |  | app/[lang]/(site)/admin/apparel/page.js:9 | OK | sub-detail; covered by its section item |
| It refetches `GET /api/admin/ss/catalog?search&brand&cat&page&pageSize=24` (`SS:166-184`). This **calls the S& (inv:433) | app/[lang]/(site)/admin/apparel/ss/page.js:169 | app/[lang]/(site)/admin/apparel/ss/page.js:198 | OK |  |
| **Sticky selection bar**: "N selected", **Add selected**, **Clear**, and an import result note. (inv:434) |  |  | OK |  |
| **Style cards**: (inv:435) |  | app/[lang]/(site)/admin/apparel/ss/page.js:198 | OK | sub-detail; covered by its section item |
| image; select checkbox; (inv:436) |  | app/[lang]/(site)/admin/apparel/ss/page.js:198 | OK | sub-detail; covered by its section item |
| **Added** or **New** badge; (inv:437) |  |  | OK |  |
| brand · style, title, colours, sizes, base category; (inv:438) |  | app/[lang]/(site)/admin/apparel/ss/page.js:198 | OK | sub-detail; covered by its section item |
| **Cost from $** (S&S cost, admin only) and **Sells from $**; (inv:439) |  |  | OK |  |
| **Quick add** or **Refresh from S&S** (`SS:406-439`). (inv:440) |  |  | OK |  |
| **Import**: `POST /api/admin/ss/import {styleIds}`, sent in **batches of 20** (`SS:195-222`). It **pulls from  (inv:441) | app/[lang]/(site)/admin/apparel/ss/page.js:203 | app/[lang]/(site)/admin/apparel/ss/page.js:238 | OK |  |
| "N styles" with an "updating…" state, "Page x of y", Previous and Next. Empty: "No S&S styles match…". (inv:442) |  |  | OK |  |
| Responsive filter grid under 760px (`SS:636-640`). (inv:443) |  | app/[lang]/(site)/admin/apparel/ss/page.js:238 | OK | sub-detail; covered by its section item |
| **Category filter** ("Show") with "N of M". (inv:446) |  |  | OK |  |
| **One row per product**: (inv:447) |  |  | OK | sub-detail; covered by its section item |
| image, brand · style, name (`nameOverride \|\| title \|\| name`); (inv:448) | app/api/admin/ss/products/route.js:3 | app/api/admin/ss/products/route.js:3 | OK |  |
| category label, colours, sizes, **cost min–max**, sells-from price, and last synced date. (inv:449) |  | app/api/admin/ss/products/route.js:3 | OK | sub-detail; covered by its section item |
| Buttons: (inv:450) |  | app/api/admin/ss/products/route.js:3 | OK | sub-detail; covered by its section item |
| **View** → `/apparel/<id>` (new tab, the storefront page); (inv:451) |  |  | OK |  |
| **Refresh** (`POST /api/admin/ss/import`, one style); (inv:452) | app/[lang]/(site)/admin/apparel/ss/page.js:203 | app/[lang]/(site)/admin/apparel/ss/page.js:238 | OK |  |
| **Remove** (`window.confirm`, then `DELETE /api/admin/ss/products?id=`; this only removes it from the website) (inv:453) | app/[lang]/(site)/admin/apparel/ss/page.js:150 | app/[lang]/(site)/admin/apparel/ss/page.js:179 | OK |  |
| Inline settings, each saved by **`PATCH /api/admin/ss/products {id, …}`** (`SS:224-238`): (inv:454) | app/[lang]/(site)/admin/apparel/ss/page.js:150 | app/[lang]/(site)/admin/apparel/ss/page.js:179 | OK |  |
| **Visible in shop** checkbox (`isVisible`); (inv:455) | app/api/admin/apparel/route.js:77 | app/api/admin/apparel/route.js:77 | OK |  |
| **Category** (`CategorySelect`: "Auto: <auto label>" or a taxonomy key); (inv:456) | app/[lang]/(site)/admin/apparel/ss/page.js:16 | app/[lang]/(site)/admin/apparel/ss/page.js:22 | OK |  |
| **Min. qty**, saved on blur; empty means the global minimum; (inv:457) |  |  | OK | wired; wording changed (old: "Min. qty") |
| **Embroidery setup** fee, saved on blur; empty means the global fee; (inv:458) |  |  | OK |  |
| **Decoration** ticks (`DecorationTicks`, `DS:39-56`): DTF / Screen / Embroidery (at least one stays ticked), p (inv:459) | components/admin/DecorationSettings.js:5 | components/admin/DecorationSettings.js:5 | OK |  |
| **"Pricing, print areas & SEO"** expander → `SsProductMore` (`SAP:240-350`) (inv:460) | app/[lang]/(site)/admin/apparel/ss/page.js:16 | app/[lang]/(site)/admin/apparel/ss/page.js:22 | OK |  |
| **Sub-tabs** "Product details" / "Google Merchant" (`components/admin/AdminProductTabs.js:7-8`). Google Mercha (inv:461) | app/[lang]/(site)/admin/apparel/[id]/page.js:33 | app/[lang]/(site)/admin/products/[id]/page.js:13 | OK |  |
| **Volume pricing**: radios for Use global S&S tiers / Custom tiers / No volume discount. Custom shows the `Tie (inv:462) | components/admin/SsAdminParts.js:77 | components/admin/SsAdminParts.js:87 | OK |  |
| **Print areas**: Front/Back previews (`PrintAreaPreview`) with "**Adjust for this product**". That opens the ` (inv:463) | components/admin/SsAdminParts.js:7 | components/admin/SsAdminParts.js:9 | OK |  |
| **Search text (SEO)**: Page title (65), Meta description (160), Short description (240) and Long description ( (inv:464) |  |  | OK |  |
| States: loading, error, and "No S&S products yet…". (inv:465) |  | components/admin/SsAdminParts.js:9 | OK | sub-detail; covered by its section item |
| Patch errors show as `alert()`. While a row is busy it fades and its buttons are disabled. (inv:466) | app/[lang]/(site)/account/forgot/page.js:111 | app/api/admin/nav-counts/route.js:1 | OK |  |
| **Global tiers** (`TiersEditor`, `SAP:77-109`): rows of From qty and % off (0–60, step 0.5), with an example p (inv:469) | app/[lang]/(site)/admin/apparel/ss/page.js:16 | app/[lang]/(site)/admin/apparel/ss/page.js:22 | OK |  |
| **Print pricing** (`PrintPricingEditor`, `SAP:34-74`): (inv:470) | app/[lang]/(site)/admin/apparel/ss/page.js:16 | app/[lang]/(site)/admin/apparel/ss/page.js:22 | OK |  |
| cost/sq in; front and back markup; (inv:471) |  | app/[lang]/(site)/admin/apparel/ss/page.js:22 | OK | sub-detail; covered by its section item |
| small order up to N pcs (0 turns it off), with small-order front and back markups; (inv:472) |  | app/[lang]/(site)/admin/apparel/ss/page.js:22 | OK | sub-detail; covered by its section item |
| standard print area in sq in (100 = 10×10); (inv:473) |  | app/[lang]/(site)/admin/apparel/ss/page.js:22 | OK | sub-detail; covered by its section item |
| oversize surcharge $ per extra sq in. (inv:474) |  | app/[lang]/(site)/admin/apparel/ss/page.js:22 | OK | sub-detail; covered by its section item |
| A **live worked example** shows the side size, front and back prices, and an oversize example. (inv:475) |  | app/[lang]/(site)/admin/apparel/ss/page.js:22 | OK | sub-detail; covered by its section item |
| **Save pricing** → **`POST /api/admin/ss/settings {settings:{tiers, printPricing}}`**, then the product list r (inv:476) | app/[lang]/(site)/admin/apparel/ss/page.js:141 | app/[lang]/(site)/admin/apparel/ss/page.js:170 | OK |  |
| **Methods by category**: every department and sub-category has DTF / Screen / Embroidery boxes. The ticks are  (inv:479) |  |  | OK |  |
| **Screen printing**: setup per screen $, minimum order, markup ×, and a cost table (From qty × 1–4 colours). (inv:480) |  |  | OK |  |
| **Embroidery**: setup per design $, minimum order, markup ×, stitches per sq in, minimum stitches charged, abo (inv:481) |  |  | OK | wired; wording changed (old: "Contact us from (pcs)") |
| **Save decoration settings** → `POST /api/admin/ss/settings {settings:{decorationCategoryMethods, screenPrint, (inv:482) | app/api/admin/ss/settings/route.js:69 | app/api/admin/ss/settings/route.js:69 | OK |  |
| An explainer card (one calibration per garment type, scaled by the size chart). (inv:485) |  |  | OK | sub-detail; covered by its section item |
| **One card per `PRINT_TEMPLATE_GROUPS` entry**: (inv:486) | app/api/admin/ss/settings/route.js:6 | app/api/admin/ss/settings/route.js:6 | OK |  |
| "Adjusted by you" or "Built-in default", the product count, and the sample product name; (inv:487) |  |  | OK |  |
| Front and Back previews (collar point and printable box) with **Adjust**. Adjust is disabled until a product o (inv:488) | app/[lang]/(site)/admin/apparel/new/page.js:32 | app/[lang]/(site)/admin/apparel/new/page.js:16 | OK |  |
| **Default** button (reset) when custom. (inv:489) |  |  | OK |  |
| Saves → `POST /api/admin/ss/settings {settings:{printTemplates}}`, then the products reload. (inv:490) | app/[lang]/(site)/admin/apparel/ss/page.js:161 | app/[lang]/(site)/admin/apparel/ss/page.js:190 | OK |  |
| **Live S&S orders** checkbox (`liveOrders`), shown red when ON. **This is the switch that makes "Send blank or (inv:493) | app/api/admin/orders/submit-ss/route.js:179 | app/api/admin/orders/submit-ss/route.js:179 | OK |  |
| **Default shipping address** (`shipTo`): Company, Attention, Street, City, Province and Postal code. (inv:494) | app/api/admin/orders/eshipper-shipment/route.js:57 | app/api/admin/orders/eshipper-shipment/route.js:57 | OK |  |
| **Default billing address** (`billTo`), with a **Same as shipping** button (it copies and sets country CA). (inv:495) | app/api/admin/orders/submit-ss/route.js:194 | app/api/admin/orders/submit-ss/route.js:194 | OK |  |
| **Shipping method** select (from `GET /api/admin/ss/settings` `shippingMethods`), **Confirmation email**, and  (inv:496) | app/[lang]/(site)/admin/apparel/ss/page.js:131 | app/[lang]/(site)/admin/apparel/ss/page.js:158 | OK |  |
| **Payment** (`PaymentSettings`, `SS:21-70`): (inv:497) | app/[lang]/(site)/admin/apparel/ss/page.js:21 | app/[lang]/(site)/admin/apparel/ss/page.js:42 | OK |  |
| S&S website login email (`paymentEmail`; editing it clears the chosen card); (inv:498) | app/api/admin/orders/submit-ss/route.js:182 | app/api/admin/orders/submit-ss/route.js:182 | OK |  |
| **Find saved cards** → `GET /api/admin/ss/payment-profiles?email=` (S&S API, read-only). With exactly one card (inv:499) | app/[lang]/(site)/admin/apparel/ss/page.js:29 | app/[lang]/(site)/admin/apparel/ss/page.js:50 | OK |  |
| **Pay with** select (`paymentProfileId` and `paymentProfileName`). (inv:500) | app/api/admin/orders/submit-ss/route.js:182 | app/api/admin/orders/submit-ss/route.js:182 | OK |  |
| **Save settings** → `POST /api/admin/ss/settings {settings:{shipTo, billTo, liveOrders, shippingMethod, emailC (inv:501) | app/[lang]/(site)/admin/apparel/ss/page.js:29 | app/[lang]/(site)/admin/apparel/ss/page.js:50 | OK |  |
| **Opening the tab imports straight away**: `POST /api/admin/ss/invoices {}`, covering the last 3 months by def (inv:504) | app/api/admin/orders/submit-ss/route.js:262 | app/api/admin/orders/submit-ss/route.js:262 | OK |  |
| **From / To** dates and **Import from S&S**. (inv:505) |  |  | OK |  |
| The import reads S&S, matches invoices to our orders by PO / AWM code, and in production **writes `orders/<id> (inv:506) | app/api/admin/ss/invoices/route.js:3 | app/api/admin/ss/invoices/route.js:3 | OK |  |
| Result line: "N invoices (range). Saved on N order records" or "Local development: shown only". (inv:507) |  |  | OK |  |
| **Table**: Invoice # and S&S order; Date; PO; **Our order** (a link to `/admin/orders/apparel/<id>`, or "No ma (inv:508) | app/[lang]/(site)/admin/orders/page.js:52 | app/[lang]/(site)/admin/orders/page.js:71 | OK |  |
| **PDF** button → `GET /api/admin/ss/invoices/[number]/pdf`, a blob in a new tab. (inv:509) | app/api/admin/orders/submit-ss/route.js:262 | app/api/admin/orders/submit-ss/route.js:262 | OK |  |
| The expand chevron shows the lines (style, colour, size, ordered, shipped, with short shipments in amber, pric (inv:510) |  | app/api/admin/orders/submit-ss/route.js:262 | OK | sub-detail; covered by its section item |
| Empty: "No S&S invoices in this period." Errors show inline. (inv:511) |  | app/api/admin/orders/submit-ss/route.js:262 | OK | sub-detail; covered by its section item |
| `blanks-ordered` — GET (inv:521) |  |  | OK | server/lib/rules: unchanged (diff vs backup) |
| `blanks-ordered` — POST `{orderId, action:"mark"\ (inv:522) | lib/blanks-ordered-store.js:3 | lib/blanks-ordered-store.js:3 | OK |  |
| `[id]/code` — POST `{code}` (inv:523) | app/api/admin/apparel-orders/[id]/code/route.js:3 | app/api/admin/apparel-orders/[id]/code/route.js:3 | OK |  |
| `[id]/status` — POST `{status, notify, preview?}` (inv:524) | app/api/admin/apparel-orders/[id]/status/route.js:40 | app/api/admin/apparel-orders/[id]/status/route.js:40 | OK |  |
| `[id]/notify` — POST `{status?, carrier?, trackingNumber?, trackingUrl?, preview?}` (inv:525) | app/api/admin/apparel-orders/[id]/notify/route.js:2 | app/api/admin/apparel-orders/[id]/notify/route.js:2 | OK |  |
| `[id]/worksheet` — GET (inv:526) |  |  | OK | server/lib/rules: unchanged (diff vs backup) |
| `[id]/label` — GET (inv:527) |  |  | OK | server/lib/rules: unchanged (diff vs backup) |
| `eshipper-shipment` — GET `?orderId` (inv:533) | app/api/admin/apparel-orders/blanks-ordered/route.js:5 | app/api/admin/apparel-orders/blanks-ordered/route.js:5 | OK |  |
| `eshipper-shipment` — POST action `preview` (inv:534) | app/api/admin/orders/eshipper-shipment/route.js:10 | app/api/admin/orders/eshipper-shipment/route.js:10 | OK |  |
|  — `create` (inv:535) | app/api/admin/apparel/route.js:20 | app/api/admin/apparel/route.js:20 | OK |  |
|  — `cancel` (inv:536) | app/api/admin/orders/eshipper-shipment/route.js:23 | app/api/admin/orders/eshipper-shipment/route.js:23 | OK |  |
|  — `check-billing` (inv:537) |  |  | OK | server/lib/rules: unchanged (diff vs backup) |
|  — `check-tracking` (`auto`?) (inv:538) |  |  | OK | server/lib/rules: unchanged (diff vs backup) |
|  — `link` (`confirmNoReference`?) (inv:539) | app/api/admin/orders/eshipper-shipment/route.js:233 | app/api/admin/orders/eshipper-shipment/route.js:233 | OK |  |
|  — `set-type` (`""`/eshipper/huuneh/manual) (inv:540) |  |  | OK | server/lib/rules: unchanged (diff vs backup) |
| `eshipper-shipment/label` (inv:541) | app/api/admin/orders/eshipper-shipment/label/route.js:2 | app/api/admin/orders/eshipper-shipment/label/route.js:2 | OK |  |
| `update-tracking` — POST `{orderId, carrier, trackingNumber, trackingUrl, notifyCustomer}` (inv:542) | app/api/admin/orders/update-tracking/route.js:11 | app/api/admin/orders/update-tracking/route.js:11 | OK |  |
| `send-email` — POST `{orderId, type:"custom"\ (inv:543) | app/api/admin/orders/send-email/route.js:3 | app/api/admin/orders/send-email/route.js:3 | OK |  |
| `submit-ss` — POST `{orderId, items?, alsoOrderIds?, shipTo?, notes?, extraLines?, preview?, listUnsent?}` (inv:544) | app/api/admin/orders/submit-ss/route.js:3 | app/api/admin/orders/submit-ss/route.js:3 | OK |  |
| `ss-extras` — POST `{action:"pastOrder"\ (inv:545) | app/api/admin/orders/ss-extras/route.js:2 | app/api/admin/orders/ss-extras/route.js:2 | OK |  |
| `profit` — GET `?orderId` (inv:546) | app/api/admin/orders/charges/route.js:2 | app/api/admin/orders/charges/route.js:2 | OK |  |
| `charges` — GET `?orderId` (inv:547) | app/api/admin/orders/charges/route.js:3 | app/api/admin/orders/charges/route.js:3 | OK |  |
| `submit-sinalite` — POST (inv:548) |  |  | OK | server/lib/rules: unchanged (diff vs backup) |
| `approve-proof` — POST `{orderId, approvedBy}` (inv:549) | app/api/admin/orders/approve-proof/route.js:9 | app/api/admin/orders/approve-proof/route.js:9 | OK |  |
| `update-shipping` — POST `{orderId, newShippingMethod, newShippingPrice, newShippingClassId, updatedAddress}` (inv:550) | app/api/admin/orders/update-shipping/route.js:16 | app/api/admin/orders/update-shipping/route.js:16 | OK |  |
| `shipping-methods` — POST (inv:551) | app/api/admin/orders/shipping-methods/route.js:23 | app/api/admin/orders/shipping-methods/route.js:23 | OK |  |
| `update-artwork` — POST `{orderId, itemIndex, artworkFiles}` (inv:552) | app/api/admin/orders/update-artwork/route.js:9 | app/api/admin/orders/update-artwork/route.js:9 | OK |  |
| `send-recovery-email` — GET / POST (inv:553) |  |  | OK | server/lib/rules: unchanged (diff vs backup) |
| `delete-abandoned` — POST `{orderId, isPendingCollection}` (inv:554) | app/api/admin/orders/delete-abandoned/route.js:13 | app/api/admin/orders/delete-abandoned/route.js:13 | OK |  |
| `meta` — GET (inv:560) |  |  | OK | server/lib/rules: unchanged (diff vs backup) |
| `catalog` — GET `?search&brand&cat&page&pageSize` (inv:561) | app/api/admin/ss/catalog/route.js:1 | app/api/admin/ss/catalog/route.js:1 | OK |  |
| `import` — POST `{styleIds≤20, category?}` (inv:562) | app/api/admin/ss/import/route.js:2 | app/api/admin/ss/import/route.js:2 | OK |  |
| `products` — GET / PATCH / DELETE `?id` (inv:563) | app/api/admin/ss/products/route.js:1 | app/api/admin/ss/products/route.js:1 | OK |  |
| `settings` — GET / POST `{settings: partial}` (inv:564) |  |  | OK | server/lib/rules: unchanged (diff vs backup) |
| `payment-profiles` — GET `?email` (inv:565) |  |  | OK | server/lib/rules: unchanged (diff vs backup) |
| `invoices` — POST `{from?, to?}` (inv:566) | app/api/admin/ss/invoices/route.js:1 | app/api/admin/ss/invoices/route.js:1 | OK |  |
| `invoices/[number]/pdf` — GET (inv:567) |  |  | OK | server/lib/rules: unchanged (diff vs backup) |
| `credentials` — GET / POST / DELETE (inv:568) | app/api/admin/shipping-zones/route.js:6 | app/api/admin/shipping-zones/route.js:6 | OK |  |
| `ApparelStatusDialog` — P "Change status" (inv:576) | app/[lang]/(site)/admin/orders/apparel/[id]/page.js:21 | app/[lang]/(site)/admin/orders/apparel/[id]/page.js:31 | OK |  |
| `ShipmentDetailsDialog` — SD stage 2 (inv:577) | app/[lang]/(site)/admin/orders/page.js:39 | app/[lang]/(site)/admin/orders/page.js:19 | OK |  |
| `NotifyCustomerDialog` — SD, P shippedNotify, AA email, AA TrackingCard (inv:578) | app/[lang]/(site)/admin/orders/apparel/[id]/page.js:19 | app/[lang]/(site)/admin/orders/apparel/[id]/page.js:21 | OK |  |
| `EmailCustomerDialog` — P "Email customer" (inv:579) | app/[lang]/(site)/admin/orders/apparel/[id]/page.js:18 | app/[lang]/(site)/admin/orders/apparel/[id]/page.js:33 | OK |  |
| `BlanksOrderedDialog` — P "Blanks Ordered" (inv:580) | app/[lang]/(site)/admin/orders/apparel/[id]/page.js:122 | app/[lang]/(site)/admin/orders/apparel/[id]/page.js:150 | OK |  |
| `SsBlankOrderModal` — P "Send blank order to S&S" (inv:581) | app/api/admin/orders/ss-extras/route.js:1 | app/api/admin/orders/ss-extras/route.js:1 | OK |  |
| eShipper `ConfirmDialog` — ESC Generate Label (inv:582) | components/admin/EshipperShipmentCard.js:311 | components/admin/EshipperShipmentCard.js:316 | OK |  |
| `BreakdownModal` (portal) (inv:583) | app/[lang]/(site)/admin/pricing/page.js:591 | app/[lang]/(site)/admin/pricing/page.js:602 | OK |  |
| `AdminGarmentCalibration` (inv:584) | app/[lang]/(site)/admin/apparel/new/page.js:32 | app/[lang]/(site)/admin/apparel/new/page.js:16 | OK |  |
| `window.confirm` — Undo blanks (P:231), Cancel/clear shipment (ESC:574), S&S send (SBM:98), Remove S&S product (inv:585) |  | app/[lang]/(site)/admin/apparel/new/page.js:16 | OK | sub-detail; covered by its section item |
| `<details>` collapsibles — "Exactly what will be sent to eShipper", "Invoice lines", "Cancelled (N)" (inv:586) |  |  | OK |  |
| **Keyboard** (inv:592) |  |  | OK |  |
| Code editor: Enter saves, Escape cancels (`AA:200`). (inv:593) |  |  | OK | sub-detail; covered by its section item |
| Blanks note: Enter saves (`P:145`). (inv:594) |  |  | OK | sub-detail; covered by its section item |
| Repeat-code input: Enter adds (`SBM:223`). (inv:595) |  |  | OK | sub-detail; covered by its section item |
| S&S search: Enter searches (`SBM:241`). (inv:596) |  |  | OK | sub-detail; covered by its section item |
| Breakdown modal: Escape closes (`OPB:358`). (inv:597) |  |  | OK | sub-detail; covered by its section item |
| Browse S&S: the search form submits on Enter (`SS:369`). (inv:598) |  |  | OK | sub-detail; covered by its section item |
| There are no global shortcuts. (inv:599) |  |  | OK | sub-detail; covered by its section item |
| **Auto-refresh / polling** (inv:600) |  |  | OK | sub-detail; covered by its section item |
| Only the eShipper card's one-off `check-tracking {auto:true}`, when a label is due (2 h) (`ESC:413-428`). (inv:601) |  |  | OK | sub-detail; covered by its section item |
| Opening the S&S **Invoices** tab auto-imports (`SI:451`). (inv:602) |  |  | OK |  |
| Nothing else polls. Pages refetch through `reloadKey` after actions. (inv:603) | app/[lang]/(site)/admin/orders/apparel/[id]/page.js:170 | app/[lang]/(site)/admin/needs-action/page.js:72 | OK |  |
| **Local-preview behaviour (must be kept)** (inv:604) |  | app/[lang]/(site)/admin/needs-action/page.js:72 | OK | sub-detail; covered by its section item |
| Local overlays for Blanks Ordered (`.data/blanks-ordered-local.json`) and eShipper shipments, status and track (inv:605) |  | app/[lang]/(site)/admin/needs-action/page.js:72 | OK | sub-detail; covered by its section item |
| "(on this computer only)" wording throughout (OSS, ESC, P, SD). (inv:606) |  |  | OK |  |
| S&S store local file `.data/ss-local-store.json`, shown by the "Local test storage" chip. (inv:607) |  |  | OK |  |
| submit-ss and invoices **do not save** locally. (inv:608) |  | app/[lang]/(site)/admin/needs-action/page.js:72 | OK | sub-detail; covered by its section item |
| `NotifyCustomerDialog` done states for `local` and `mock` (`EF:104-106`). (inv:609) | app/[lang]/(site)/admin/orders/apparel/[id]/page.js:19 | app/[lang]/(site)/admin/orders/apparel/[id]/page.js:21 | OK |  |
| **Query strings** (inv:610) |  | app/[lang]/(site)/admin/orders/apparel/[id]/page.js:21 | OK | sub-detail; covered by its section item |
| `/admin/orders?type=apparel\|print\|all`, `&tab=abandoned`, `&days=N`, `&order=<id>` (redirects apparel to the d (inv:611) | app/[lang]/(site)/admin/orders/page.js:11 | app/[lang]/(site)/admin/orders/page.js:6 | OK |  |
| `/print/apparel-orders/<id>/label?boxes=1..20`. (inv:612) | app/[lang]/(site)/admin/orders/apparel/[id]/page.js:179 | app/[lang]/(site)/admin/orders/apparel/[id]/page.js:202 | OK |  |
| eShipper label `?download=1`. (inv:613) | app/api/admin/dashboard/route.js:1 | app/api/admin/dashboard/route.js:1 | OK |  |
| **The S&S Catalog has no `?tab=`**, so deep links always land on Browse. (inv:614) |  | app/api/admin/dashboard/route.js:1 | OK | sub-detail; covered by its section item |
| **Deep links into this area** (inv:615) |  | app/api/admin/dashboard/route.js:1 | OK | sub-detail; covered by its section item |
| Dashboard → `/admin/orders/apparel/<id>` (`lib/admin-dashboard.js:209`). (inv:616) | app/[lang]/(site)/admin/orders/page.js:52 | app/[lang]/(site)/admin/orders/page.js:71 | OK |  |
| S&S invoices → apparel order (`SI:491`). (inv:617) |  | app/[lang]/(site)/admin/orders/page.js:71 | OK | sub-detail; covered by its section item |
| Merchant, Sync and Apparel Taxonomy pages → `/admin/apparel/ss` (`admin/merchant/page.js:37`, `MerchantLiveSta (inv:618) | app/[lang]/(site)/admin/merchant/page.js:10 | app/[lang]/(site)/admin/merchant/page.js:13 | OK |  |
| The detail page → the work sheet and label in new tabs. (inv:619) |  | app/[lang]/(site)/admin/merchant/page.js:13 | OK | sub-detail; covered by its section item |
| **The prices-free contract on the print outputs.** The work sheet and label get their data only from dedicated (inv:625) | app/api/admin/apparel-orders/[id]/label/route.js:6 | app/api/admin/apparel-orders/[id]/label/route.js:6 | OK |  |
| **The 4×6 label's box count, auto-fit and continuation logic** (`?boxes=`, `layoutLines`, "Box i of N", "conti (inv:626) | app/[lang]/(site)/print/apparel-orders/[id]/label/page.js:30 | app/[lang]/(site)/print/apparel-orders/[id]/label/page.js:31 | OK |  |
| **Blanks Ordered rules.** The manual mark and website-sent orders **both** hide "Send blank order to S&S" and  (inv:627) |  |  | OK |  |
| **The S&S order modal's hidden powers**: combine unsent orders (forces ship-to-shop), Repeat a past order by c (inv:628) |  | app/[lang]/(site)/print/apparel-orders/[id]/label/page.js:31 | OK | sub-detail; covered by its section item |
| **The eShipper safety chain.** Edits clear prices. The signed `quoteToken` covers boxes, pickup, service, resi (inv:629) | app/api/admin/orders/eshipper-shipment/route.js:13 | app/api/admin/orders/eshipper-shipment/route.js:13 | OK |  |
| **Mixed-cart (split order) handling.** SplitTag in list and detail. The "Same checkout" card. The code change  (inv:630) | app/[lang]/(site)/admin/orders/apparel/[id]/page.js:341 | app/[lang]/(site)/admin/orders/apparel/[id]/page.js:413 | OK |  |
| **Admin-only cost data.** Profit, card fee, "this label costs you $Y · left over", eShipper billing adjustment (inv:631) | components/admin/EshipperShipmentCard.js:25 | components/admin/EshipperShipmentCard.js:25 | OK |  |
| **Test-mode switches that live elsewhere but are shown here.** "Live eShipper labels" (Settings → Integrations (inv:632) |  |  | OK |  |
| **Status history email states** (emailed / email failed with a tooltip / not emailed) and `previousOrderCodes` (inv:633) | app/api/admin/apparel-orders/[id]/code/route.js:3 | app/api/admin/apparel-orders/[id]/code/route.js:3 | OK |  |
| **Customer files use a forced-download link** (`<a download>` to `downloadUrl`), and mockups are shown per sid (inv:634) | app/[lang]/(site)/admin/orders/apparel/[id]/page.js:100 | app/[lang]/(site)/admin/orders/apparel/[id]/page.js:128 | OK |  |
| **Inconsistency to know about, not to copy blindly.** `[id]/status` and `[id]/code` decide "local" with `isLoc (inv:635) | lib/local-preview.js:2 | lib/local-preview.js:2 | OK |  |
| **Dormant or partly wired pieces.** Rebuild them or retire them consciously: (inv:636) |  | lib/local-preview.js:2 | OK | sub-detail; covered by its section item |
| `TrackingCard` (`AA:217-259`) is exported but used nowhere (replaced by OSS `ManualTracking`). (inv:637) | components/admin/ApparelOrderActions.js:72 | components/admin/ApparelOrderActions.js:62 | OK |  |
| `OrderSsInvoices` (`SI:410-430`) is exported and documented as "on each apparel order page", but `P` does not  (inv:638) | components/admin/SsInvoices.js:59 | components/admin/SsInvoices.js:4 | OK | wired; wording changed (old: "on each apparel order page") |
| The `status` route supports `preview` and `notify:true`, but the UI always uses `/notify`. (inv:639) | app/api/admin/apparel-orders/[id]/code/route.js:9 | app/api/admin/apparel-orders/[id]/code/route.js:9 | OK |  |
| The `ss-extras` error text refers to a "This is a repeat order" tick that no longer exists (`ss-extras/route.j (inv:640) |  |  | OK |  |
| **Wording that points to other screens.** "S&S Catalog → Settings" (that tab is now "Ordering settings"), "Set (inv:641) |  |  | OK |  |
| **Responsive rules**: the detail grid becomes one column under 900px (`P:432`), and the S&S filter grid under  (inv:642) |  | app/api/admin/apparel-orders/[id]/code/route.js:9 | OK | sub-detail; covered by its section item |
| **SinaLite is untouched by apparel pages.** `submit-sinalite`, `approve-proof`, `update-shipping` and `shippin (inv:643) |  |  | OK |  |
| **Pages: 5.** Apparel Orders list (view of `/admin/orders`), apparel order detail, work sheet, 4×6 label, S&S  (inv:649) | app/api/admin/orders/shipping-methods/route.js:44 | app/api/admin/orders/shipping-methods/route.js:44 | INFO | summary/scope text, not a feature |
| **Tabs: 14.** (inv:650) |  |  | INFO | summary/scope text, not a feature |
| List: Active / Completed / All (3). (inv:651) |  |  | INFO | summary/scope text, not a feature |
| S&S Catalog: 7. (inv:652) |  |  | INFO | summary/scope text, not a feature |
| S&S product panel: Product details / Google Merchant (2). (inv:653) |  |  | INFO | summary/scope text, not a feature |
| Email preview: Email / Plain text (2). (inv:654) |  |  | INFO | summary/scope text, not a feature |
| **Pop-ups: 9** custom modals/dialogs, 4 `window.confirm` prompts, and 3 `<details>` collapsibles. (inv:655) |  |  | INFO | summary/scope text, not a feature |
| **User actions (buttons/links that do something): about 75.** (inv:656) |  |  | INFO | summary/scope text, not a feature |
| Detail page and its components: about 45. (inv:657) |  |  | INFO | summary/scope text, not a feature |
| S&S Catalog: about 30. (inv:658) |  |  | INFO | summary/scope text, not a feature |
| **Editable settings/inputs that save: about 60.** (inv:659) |  |  | INFO | summary/scope text, not a feature |
| Order level: code, status, tracking (3 fields), shipping type, blanks note, email subject and message, S&S sen (inv:660) |  |  | INFO | summary/scope text, not a feature |
| S&S Catalog: about 35, including per-product fields, tiers, 8 print-pricing fields, decoration tables, print t (inv:661) |  |  | INFO | summary/scope text, not a feature |
| **API endpoints touched: 7 in `apparel-orders`, 15 routes / 21 actions in `orders`, 9 in `ss`.** (inv:662) | app/api/admin/apparel-orders/blanks-ordered/route.js:11 | app/api/admin/apparel-orders/blanks-ordered/route.js:11 | INFO | summary/scope text, not a feature |
| **apparel-products.md** | | | | |
| Out of scope (other inventories): `/admin/apparel/ss` (S&S Catalog), Merchant page itself, Apparel Orders. (inv:5) | app/[lang]/(site)/admin/apparel/categories/page.js:168 | app/api/admin/search/route.js:34 | INFO | summary/scope text, not a feature |
| **L** = `app/[lang]/(site)/admin/apparel/page.js` (list, 616 lines) (inv:8) |  |  | INFO | summary/scope text, not a feature |
| **N** = `app/[lang]/(site)/admin/apparel/new/page.js` (create, 1648 lines) (inv:9) |  |  | INFO | summary/scope text, not a feature |
| **E** = `app/[lang]/(site)/admin/apparel/[id]/page.js` (edit, 1770 lines) (inv:10) | app/[lang]/(site)/admin/apparel/categories/page.js:58 | app/api/admin/search/route.js:33 | INFO | summary/scope text, not a feature |
| **C** = `app/[lang]/(site)/admin/apparel/categories/page.js` (taxonomy + landing text, 206 lines) (inv:11) |  |  | INFO | summary/scope text, not a feature |
| **G** = `components/AdminGarmentCalibration.js` (calibration wizard modal, 928 lines) (inv:12) | app/[lang]/(site)/admin/apparel/new/page.js:32 | app/[lang]/(site)/admin/apparel/new/page.js:16 | INFO | summary/scope text, not a feature |
| **TS** = `components/admin/TaxonomySelect.js`, **PT** = `components/admin/AdminProductTabs.js`, **MT** = `comp (inv:13) | app/[lang]/(site)/admin/apparel/[id]/page.js:31 | components/admin/SsAdminParts.js:10 | INFO | summary/scope text, not a feature |
| **API-A** = `app/api/admin/apparel/route.js`, **API-CP** = `app/api/admin/apparel/category-pages/route.js`, (inv:14) |  |  | INFO | summary/scope text, not a feature |
| Admin layout (client) — Waits for auth (`loading`) and shows "Verifying Apex Administrator Permissions..." spi (inv:25) | app/[lang]/(site)/account/forgot/page.js:169 | app/[lang]/(site)/account/forgot/page.js:169 | OK | wired; wording changed (old: "Verifying Apex Administrator Permissions...", "Go to Account") |
| Staff areas — Only area defined is `merchant` (paths `/admin/merchant`). Staff opening any apparel page is `ro (inv:26) | app/[lang]/(site)/admin/layout.js:191 | app/[lang]/(site)/admin/merchant/page.js:16 | OK |  |
| API gate — Every apparel API route calls `requireAdmin` (admin only; staff never pass). Admin = ID token claim (inv:27) | lib/admin-auth.js:10 | lib/admin-auth.js:10 | OK |  |
| Firestore rules (client-SDK fallbacks) (inv:28) | firestore.rules:22 | firestore.rules:22 | OK |  |
| Token attach — `adminFetch` waits `auth.authStateReady()` and adds `Authorization: Bearer <idToken>` (inv:29) | app/[lang]/(site)/admin/apparel/new/page.js:33 | app/[lang]/(site)/admin/apparel/new/page.js:10 | OK |  |
| Route loading skeleton — `admin/loading.js` renders `<AdminSkeleton/>` instantly while any admin page loads (s (inv:30) | app/[lang]/(site)/admin/loading.js:2 | app/[lang]/(site)/admin/loading.js:1 | OK | AdminSkeleton replaced by kit SkeletonPage |
| Public menu API used by C (inv:31) | app/[lang]/(site)/admin/apparel/categories/page.js:127 | app/[lang]/(site)/admin/apparel/categories/page.js:161 | OK |  |
| Sidebar entries (section "APPAREL & EMBROIDERY"): Apparel Catalog `/admin/apparel`, S&S Catalog `/admin/appare (inv:33) | app/[lang]/(site)/admin/apparel/categories/page.js:58 | app/api/admin/search/route.js:33 | OK |  |
| Apparel Taxonomy `/admin/apparel/categories`, Add Apparel Product `/admin/apparel/new` (`admin/layout.js:169-1 (inv:34) | app/[lang]/(site)/admin/layout.js:174 | lib/admin-nav.js:61 | OK |  |
| Active-item logic: product edit pages `/admin/apparel/<id>` light up "Apparel Catalog"; ss/categories/new ligh (inv:35) | app/[lang]/(site)/admin/layout.js:8 | lib/admin-nav.js:115 (navStateFor) | OK | Active-item logic moved to lib/admin-nav.js |
| Mobile: the admin layout auto-adds `data-label` to every `<td>` from its `<th>` (MutationObserver) so the list (inv:37) |  | app/api/admin/search/route.js:33 | OK | sub-detail; covered by its section item |
| Google Merchant page "edit" link -> `/admin/apparel/${id}` for source `apparel` (`admin/merchant/page.js:37`) (inv:40) | app/[lang]/(site)/admin/apparel/categories/page.js:3 | app/api/admin/search/route.js:2 | OK |  |
| Merchant live status -> `/admin/apparel/${productId}` (`components/admin/MerchantLiveStatus.js:20`) (inv:41) | app/[lang]/(site)/admin/merchant/page.js:10 | app/[lang]/(site)/admin/merchant/page.js:13 | OK |  |
| From C: link to `/admin/apparel/ss` ("S&S Catalog -> Added products") (C:168) (inv:42) | app/[lang]/(site)/admin/apparel/categories/page.js:168 | app/api/admin/search/route.js:34 | OK |  |
| Wrapped in `<Suspense>` with fallback "Loading apparel catalog..." (L:606-616). Imports `useSearchParams`/`use (inv:48) | app/[lang]/(site)/admin/apparel/page.js:8 | app/[lang]/(site)/admin/merchant/page.js:9 | OK |  |
| Primary source — `GET /api/admin/apparel` -> `{success, products}`; server reads all of `apparel_products`, so (inv:53) | app/[lang]/(site)/admin/apparel/new/page.js:474 | app/[lang]/(site)/admin/apparel/new/page.js:453 | OK |  |
| Fallback — If API fails / not ok: client SDK `getDocs(collection(db,"apparel_products"))`, sorted by **name** (inv:54) | app/[lang]/(site)/admin/apparel/page.js:5 | app/[lang]/(site)/admin/apparel/page.js:5 | OK |  |
| Refresh after seeding — `fetchApparelProducts()` = client SDK read sorted by name (inv:55) | app/[lang]/(site)/admin/apparel/page.js:23 | app/[lang]/(site)/admin/apparel/page.js:26 | OK |  |
| Loading state — Centered "Loading apparel catalog..." (min-height 300px) (inv:56) |  |  | OK |  |
| Errors — Only `console.error`; no on-screen error for load failure (inv:57) |  | app/[lang]/(site)/admin/apparel/page.js:26 | OK | sub-detail; covered by its section item |
| Eyebrow "Dedicated Apparel Module", H1 "Apparel & Garments Catalog", subtitle (L:324-335). (inv:60) |  |  | OK | wired; wording changed (old: "Dedicated Apparel Module", "Apparel & Garments Catalog") |
| **Add Apparel Product** link -> `/admin/apparel/new` (L:337-339). (inv:61) | app/[lang]/(site)/admin/apparel/page.js:337 | app/[lang]/(site)/admin/apparel/page.js:343 | OK |  |
| **Export** button: downloads all loaded products (unfiltered `products`, not the filtered list) as JSON file ` (inv:62) | app/api/admin/apparel/route.js:13 | app/api/admin/apparel/route.js:13 | OK |  |
| **Seed Sample Apparel** button: shown **only when `products.length === 0`** (L:343-352). See 1.5. (inv:63) |  |  | OK |  |
| Search box (placeholder "Search apparel by name, SKU, descriptions, or ID...") (inv:68) | app/api/admin/apparel-orders/blanks-ordered/route.js:32 | app/api/admin/apparel-orders/blanks-ordered/route.js:32 | OK |  |
| Category filter (TaxonomySelect, leading option "All Categories" = `all`, includes Shop-By groups) (inv:69) | app/[lang]/(site)/admin/apparel/new/page.js:35 | app/[lang]/(site)/admin/apparel/page.js:10 | OK |  |
| APPAREL PRODUCT — Thumb `images[0]` (42px) or Shirt placeholder; `name`; "SKU: {sku or N/A} • ID: {id}" (inv:74) |  |  | OK | sub-detail; covered by its section item |
| GARMENT VIEWS & CALIBRATION (inv:75) | app/[lang]/(site)/admin/apparel/new/page.js:124 | app/[lang]/(site)/admin/apparel/new/page.js:104 | OK |  |
| SIZING & OPTIONS — From legacy `options[]`: "{n} Option Matrix Group(s)" + chips "{group.name} ({choices.lengt (inv:76) | app/[lang]/(site)/admin/apparel/new/page.js:111 | app/[lang]/(site)/admin/apparel/ss/page.js:63 | OK |  |
| CATEGORY — `taxonomyLabel(apparelCategoryPaths(product)[0])` or "Uncategorized" (inv:77) | app/api/admin/ss/products/route.js:9 | app/api/admin/ss/products/route.js:9 | OK |  |
| BASE PRICE — `pricing.startingPrice (inv:78) | app/api/admin/ss/products/route.js:43 | app/api/admin/ss/products/route.js:43 | OK |  |
| MOQ — `minimumOrderQuantity (inv:79) | app/api/admin/ss/products/route.js:3 | app/api/admin/ss/products/route.js:3 | OK |  |
| VISIBILITY — Toggle button Visible (Eye, green) / Hidden (EyeOff) (inv:80) |  | app/api/admin/ss/products/route.js:3 | OK | sub-detail; covered by its section item |
| ACTIONS — **Edit** link -> `/admin/apparel/{id}`; **Delete** (Trash2, title "Delete apparel product") (inv:81) | app/[lang]/(site)/admin/apparel/categories/page.js:58 | app/api/admin/search/route.js:33 | OK |  |
| Visibility toggle — `PATCH /api/admin/apparel {id, isVisible: !current}` -> server `update({isVisible, updated (inv:86) | app/[lang]/(site)/admin/apparel/[id]/page.js:6 | app/[lang]/(site)/admin/apparel/[id]/page.js:7 | OK |  |
| Delete — `confirm('Are you sure you want to delete apparel product "{name}"? This action cannot be undone.')`  (inv:87) | app/[lang]/(site)/admin/apparel/page.js:5 | app/[lang]/(site)/admin/apparel/page.js:5 | OK |  |
| Seed Sample Apparel / Seed Starter Apparel Items (inv:88) | app/[lang]/(site)/admin/apparel/page.js:5 | app/[lang]/(site)/admin/apparel/page.js:5 | OK |  |
| Back link "Back to Apparel Catalog" -> `/admin/apparel` (inv:100) | app/[lang]/(site)/admin/apparel/categories/page.js:58 | app/api/admin/search/route.js:33 | OK | wired; wording changed (old: "Back to Apparel Catalog") |
| Eyebrow / title — "Add New Apparel Product" + description (N:573-581) (inv:101) |  |  | OK | wired; wording changed (old: "Add New Apparel Product", "Dedicated Apparel Engine") |
| **Preview on Storefront** link -> `/apparel/{productId}` new tab (inv:102) | app/api/admin/dashboard/route.js:25 | app/api/admin/dashboard/route.js:25 | OK | wired; wording changed (old: "Preview on Storefront") |
| Header Save button — "Save Apparel Product" / "Creating Product..." (N:583-591) (inv:103) |  |  | OK |  |
| Success banner — "Apparel product created successfully! Redirecting to catalog..." then `router.push("/admin/a (inv:104) | app/[lang]/(site)/admin/apparel/categories/page.js:58 | app/api/admin/search/route.js:33 | OK |  |
| Error banner — red card with `error` text (both) (inv:105) |  | app/api/admin/search/route.js:33 | OK | sub-detail; covered by its section item |
| Loading — none (`loading` fixed false, N:86-87) (inv:106) |  |  | OK |  |
| Not found — n/a (inv:107) |  |  | OK |  |
| Tabs (PT) — none (inv:108) | app/[lang]/(site)/admin/apparel/[id]/page.js:88 | app/[lang]/(site)/admin/apparel/[id]/page.js:69 | OK |  |
| Layout: 2-column grid form `1.5fr 1fr` (E:713, N:606). Form is hidden via `display:none` (not unmounted) on th (inv:110) |  | app/[lang]/(site)/admin/apparel/[id]/page.js:69 | OK | sub-detail; covered by its section item |
| Reads `apparel_products/{id}` with the client SDK; **if missing, falls back to `products/{id}`** (print catalo (inv:113) | app/api/admin/apparel/route.js:13 | app/api/admin/apparel/route.js:13 | OK |  |
| `shortDescription \|\| description`, `longDescription \|\| description`, `displayOrder \|\| 0`, `isVisible` (default (inv:115) | app/[lang]/(site)/admin/apparel/new/page.js:97 | app/[lang]/(site)/admin/apparel/new/page.js:77 | OK |  |
| category: first of `apparelCategoryPaths(data)` -> taxonomy key ("" if "all") (inv:116) | app/api/admin/ss/products/route.js:9 | app/api/admin/ss/products/route.js:9 | OK |  |
| `basePrice` from `pricing.startingPrice \|\| pricing.basePrice \|\| basePrice \|\| "28.00"` (inv:117) | app/api/admin/ss/products/route.js:43 | app/api/admin/ss/products/route.js:43 | OK |  |
| `saleDiscountPercent`, `embroiderySetupFee` (string or "") (inv:118) | app/[lang]/(site)/admin/apparel/new/page.js:101 | app/[lang]/(site)/admin/apparel/new/page.js:81 | OK |  |
| `tieredPricing` (or defaults), `minimumOrderQuantity \|\| 12`, `fulfillmentOption \|\| "inherit"`, `images` (inv:119) | app/[lang]/(site)/admin/apparel/new/page.js:103 | app/[lang]/(site)/admin/apparel/new/page.js:83 | OK |  |
| `fit \|\| "Semi-fitted"`; `sizes` or **legacy** `options[]` group whose name contains "size" (inv:120) |  |  | OK |  |
| `colors` or **legacy** options group containing "color"/"colour" -> hex looked up in the 12-colour preset else (inv:121) | app/api/admin/merchant/listing/route.js:61 | app/api/admin/merchant/listing/route.js:61 | OK |  |
| `sizeChart.type/url/tableData`, `printLocations`, `useCustomMarkup`, `markupPercent` (default 35), `garmentVie (inv:122) | app/[lang]/(site)/admin/apparel/new/page.js:112 | app/[lang]/(site)/admin/apparel/new/page.js:92 | OK |  |
| Sizes S, M, L, XL (+$0), 2XL +$3.50, 3XL +$5.00 (E:36-43) (inv:125) |  |  | OK | sub-detail; covered by its section item |
| Colours: first 6 of 12-colour preset (White, Black, Navy Blue, Heather Grey, Royal Blue, Forest Green; full li (inv:126) |  |  | OK | sub-detail; covered by its section item |
| Print locations: Front $0 `["front"]`, Back $0 `["back"]`, Front + Back +$5.00 `["front","back"]` (E:60-64) (inv:127) |  |  | OK | sub-detail; covered by its section item |
| Size chart table rows S-3XL with chest/length/sleeve (E:66-73) (inv:128) |  |  | OK | sub-detail; covered by its section item |
| Volume tiers: 1-24 0%, 25-49 20%, 50+ 30% (E:75-79) (inv:129) |  |  | OK | sub-detail; covered by its section item |
| N: base price "28.00", MOQ 12 (N:100,105) (inv:130) |  |  | OK |  |
| Apparel Product Name (required attr) -> `name` (inv:135) |  |  | OK | sub-detail; covered by its section item |
| SKU (required attr) -> `sku`. N: blank SKU becomes `APX-APP-<last 4 of timestamp>` (N:489) (inv:136) |  |  | OK | sub-detail; covered by its section item |
| Minimum Order Quantity (MOQ) number min 1 -> `minimumOrderQuantity` (saved `parseInt \|\| 12`) (inv:137) | app/api/admin/ss/products/route.js:3 | app/api/admin/ss/products/route.js:3 | OK |  |
| Fit Description text -> `fit` (shown under the Size header on the product page; saved default "Semi-fitted") (inv:140) |  |  | OK |  |
| Sizes grid: each = name input + "+$" upcharge (step 0.50, min 0) + delete; **Add Size** button. Saved `sizes`  (inv:141) |  |  | OK |  |
| **Load 12 Preset Colors** - replaces the whole list with the 12 presets (drops per-colour photos) (E:392-394,  (inv:144) |  |  | OK | wired; wording changed (old: "Load 12 Preset Colors") |
| **Add Color** - adds "Custom Color" `#3B82F6` (E:375-377) (inv:145) |  |  | OK | wired; wording changed (old: "Add Color") |
| "Storefront Preview:" row of round swatches with tooltip name(hex) (E:841-859) (inv:146) |  |  | OK |  |
| Per colour row: native colour picker (`hex`), name input, hex text input (monospace), photo-count badge "📷 n  (inv:147) |  | app/api/admin/ss/products/route.js:3 | OK | sub-detail; covered by its section item |
| Expanded panel "Pictures for "{name}"" with Front View / Back View cards (E:948-1104): (inv:148) |  |  | OK |  |
| Not uploaded: dashed **Upload Front/Back View** (file input png/jpeg/webp), note "(Defaults to main {side} pho (inv:149) |  | app/api/admin/ss/products/route.js:3 | OK | sub-detail; covered by its section item |
| Uploaded: thumb, status chip "✓ Custom Calibrated" or "⚡ Follows Main (Calibrated/Uncalibrated)"; **Override C (inv:150) |  |  | OK |  |
| Data: `colors[i].views.{front\|back}.{image, calibration?}`. A colour photo without its own calibration inherit (inv:151) |  | app/api/admin/ss/products/route.js:3 | OK | sub-detail; covered by its section item |
| Upload key `${colorIndex}-${side}` drives per-tile "Uploading..." (E:426-471) (inv:152) | app/[lang]/(site)/admin/apparel/new/page.js:332 | app/[lang]/(site)/admin/apparel/new/page.js:312 | OK |  |
| **Size Chart Modal Configuration** (E:1112-1232) - opens when customer clicks "Size chart" on the product page (inv:154) | components/ApparelSizeChartModal.js:13 | components/ApparelSizeChartModal.js:13 | OK | wired; wording changed (old: "Size Chart Modal Configuration") |
| Radio: Formatted Measurement Table (`type:"table"`) / Uploaded Image / PDF Chart (`type:"image"`; becomes `"pd (inv:155) |  | components/ApparelSizeChartModal.js:13 | OK | sub-detail; covered by its section item |
| Table mode: editable cells Size / Chest (Pit to Pit) / Body Length / Sleeve for existing rows. **No add/remove (inv:156) |  | components/ApparelSizeChartModal.js:13 | OK | sub-detail; covered by its section item |
| File mode: **Upload Size Chart (PDF or Image)** (.pdf, png, jpeg, webp) + "View Current Size Chart File" link  (inv:157) |  |  | OK |  |
| Saved as `sizeChart: {type, url, tableData}` - tableData is saved even in file mode (E:606-610) (inv:158) | app/[lang]/(site)/admin/apparel/new/page.js:115 | app/[lang]/(site)/admin/apparel/new/page.js:95 | OK |  |
| **Add Placement Choice** adds `{id: "custom_<timestamp>", label: "Custom Print Placement", priceUpcharge: 4.50 (inv:161) | app/[lang]/(site)/admin/apparel/new/page.js:38 | app/[lang]/(site)/admin/apparel/new/page.js:19 | OK |  |
| Each row: label input, "Upcharge (CAD): +$" (step 0.50), delete. `id` and `sides` are **not editable in the UI (inv:162) |  |  | OK | wired; wording changed (old: "Upcharge (CAD): +$") |
| Saved `printLocations` with empty labels dropped (E:612) (inv:163) | app/[lang]/(site)/admin/apparel/new/page.js:112 | app/[lang]/(site)/admin/apparel/new/page.js:92 | OK |  |
| Short Description (Catalog Summary) -> `shortDescription` (inv:166) | app/api/admin/ss/products/route.js:16 | app/api/admin/ss/products/route.js:16 | OK |  |
| Detailed Specifications & Fabric Breakdown -> `longDescription`; `description` = long \|\| short (E:583) (inv:167) | app/[lang]/(site)/admin/apparel/new/page.js:98 | app/[lang]/(site)/admin/apparel/new/page.js:78 | OK |  |
| Category: TaxonomySelect with `includeShopBy={false}` (no Personal Protection / Responsible groups) and leadin (inv:172) | app/[lang]/(site)/admin/apparel/new/page.js:1222 | components/admin/apparel/ApparelEditor.js:433 | OK |  |
| **Fulfillment Eligibility** select -> `fulfillmentOption`: `inherit` (Inherit from Category, Recommended), `bo (inv:173) | app/[lang]/(site)/admin/apparel/new/page.js:106 | app/[lang]/(site)/admin/apparel/new/page.js:86 | OK |  |
| Starting Base Unit Price (CAD) step 0.01, required attr -> `pricing.startingPrice`, `pricing.basePrice`, `base (inv:174) | app/api/admin/ss/products/route.js:43 | app/api/admin/ss/products/route.js:43 | OK |  |
| **E only**: Catalog Display Order -> `displayOrder` (E:1366-1374); **Visible in Storefront Catalog** checkbox  (inv:175) | app/[lang]/(site)/admin/apparel/new/page.js:506 | app/[lang]/(site)/admin/apparel/new/page.js:485 | OK |  |
| Setup & Digitizing Fee (CAD) step 0.50 -> `embroiderySetupFee` (0 if blank) (inv:180) | app/api/admin/dashboard/route.js:25 | app/api/admin/dashboard/route.js:25 | OK |  |
| When > 0: card turns purple and badge "EMBROIDERY PRODUCT (+$x.xx)". Rule text: product shows as **Embroidery* (inv:181) |  |  | OK |  |
| Header columns Min Qty / Max Qty / Discount % / Est. Unit Price (inv:184) |  | app/api/admin/dashboard/route.js:25 | OK | sub-detail; covered by its section item |
| Per tier: Min (int, min 1), Max (blank = "Unlimited (+)" -> `null`), Discount % clamped 0-90, live "Est. Unit  (inv:185) |  |  | OK |  |
| **Reset to Standard Tiers** (1-24 0 / 25-49 20 / 50+ 30) (inv:186) |  |  | OK |  |
| **Add Volume Tier**: next min = last max + 1 (or last min + 50), max null, discount = last + 10 capped at 60 (inv:187) |  |  | OK |  |
| Discount is on total quantity across all sizes. Saved `tieredPricing` (E:598). Consumed by `lib/apparel-pricin (inv:188) | app/api/admin/ss/products/route.js:53 | app/api/admin/ss/products/route.js:53 | OK |  |
| No validation of overlapping/out-of-order tiers (inv:189) |  | app/api/admin/ss/products/route.js:53 | OK | sub-detail; covered by its section item |
| Front View and Back View cards (subtitle mentions sleeves but only front/back exist) (inv:192) |  | app/api/admin/ss/products/route.js:53 | OK | sub-detail; covered by its section item |
| Not uploaded: dashed **Upload Front/Back View Photo** (png/jpeg/webp). Uploading the **front** when the galler (inv:193) | app/api/admin/merchant/listing/route.js:101 | app/api/admin/merchant/listing/route.js:101 | OK |  |
| Uploaded: thumb; chips "✓ Calibrated" / "⚠ Uncalibrated"; when calibrated: "📦 Box: W" × H"" (restricted print (inv:194) | app/[lang]/(site)/admin/apparel/new/page.js:125 | app/[lang]/(site)/admin/apparel/new/page.js:105 | OK |  |
| Saved `garmentViews.{front\|back}.{image, calibration}` (inv:195) | app/api/admin/dashboard/route.js:27 | app/api/admin/dashboard/route.js:27 | OK |  |
| **Add Photo** (png/jpeg/webp, one file at a time) appends URL to `images`; per-image delete (x) button; 3-col  (inv:198) | app/api/admin/merchant/listing/route.js:101 | app/api/admin/merchant/listing/route.js:101 | OK |  |
| Empty: "No extra gallery images uploaded. (Front garment view will be used by default)." On save, empty galler (inv:199) | app/api/admin/dashboard/route.js:27 | app/api/admin/dashboard/route.js:27 | OK |  |
| No reorder control; first image = list thumbnail and main image (inv:200) |  | app/api/admin/dashboard/route.js:27 | OK | sub-detail; covered by its section item |
| `POST /api/admin/upload` (multipart `file`) -> Cloudinary `upload_stream` folder `apex-storefront`, `resource_ (inv:203) | app/api/admin/upload/route.js:21 | app/api/admin/upload/route.js:21 | OK |  |
| **Uploads go to Cloudinary (external, LIVE) immediately**, but the product only references them after Save. Re (inv:204) |  | app/api/admin/upload/route.js:21 | OK | sub-detail; covered by its section item |
| Errors shown in the red banner ("Image upload failed." etc.). Shared `uploading` flag disables gallery + garme (inv:205) | app/[lang]/(site)/admin/apparel/new/page.js:89 | app/[lang]/(site)/admin/apparel/new/page.js:69 | OK |  |
| **Measure the scale** (G:680-749) (inv:211) |  |  | OK |  |
| "What are you measuring?" select: Chest width (pit to pit, horizontal), Body length HPS to hem (vertical), Sho (inv:212) |  |  | OK |  |
| Per-kind remembered lines when switching kinds (G:48-56,155-167); defaults per kind (G:14-20) (inv:213) |  |  | OK | sub-detail; covered by its section item |
| Drag handle A/B (axis-locked for horizontal/vertical kinds), drag whole line (G:170-239) (inv:214) |  |  | OK | sub-detail; covered by its section item |
| True length (in) * (step 0.5), Size in photo (default "M") (inv:215) |  |  | OK | sub-detail; covered by its section item |
| **Snap to edges** (5%-95% on the axis), reset (RotateCcw to kind default) (inv:216) |  |  | OK |  |
| Result card "Scale: X px per inch", "Garment in photo measures W" wide × H" tall" (inv:217) |  |  | OK |  |
| "Next: mark the collar →" (inv:218) |  |  | OK |  |
| **Mark the collar** (G:751-777): click or drag red crosshair onto high point of shoulder/collar centre (anchor (inv:219) |  |  | OK |  |
| **Printable area & limits** (G:779-906) (inv:220) |  |  | OK |  |
| Radio **Print Anywhere** vs **Restricted Printable Area Box** (drag to move, corner handle to resize, label "P (inv:221) |  |  | OK |  |
| Box Width/Height (in) inputs; presets **Chest (12"×14")**, **Pocket (4.5"×4.5")**, **Full Front (14"×18")**, * (inv:222) |  |  | OK |  |
| Checkbox **Limit Maximum Logo / Artwork Size** + inches (0.5-30, default 5); warning text that the storefront  (inv:223) |  |  | OK |  |
| Always-on overlay: 6-inch verification ruler drawn at the computed scale (G:640-664); checkerboard background; (inv:224) |  |  | OK | sub-detail; covered by its section item |
| **Save Calibration** payload (G:271-315): `isCalibrated:true, scaleUnitsPerInch, pxPerInch, garmentWidthIn, ga (inv:225) | components/AdminGarmentCalibration.js:41 | components/AdminGarmentCalibration.js:39 | OK |  |
| Uses Pointer events + ResizeObserver; image aspect from `naturalHeight/naturalWidth` (inv:226) | components/AdminGarmentCalibration.js:467 | components/AdminGarmentCalibration.js:414 | OK |  |
| Validation (E:550-566): category must parse (else "Please select a category."), at least one size, at least on (inv:229) | app/[lang]/(site)/account/page.js:299 | app/[lang]/(site)/account/page.js:316 | OK |  |
| `name, sku, shortDescription, longDescription, description, displayOrder, isVisible, categoryId (taxonomy key) (inv:232) | app/[lang]/(site)/admin/apparel/new/page.js:97 | app/[lang]/(site)/admin/apparel/new/page.js:77 | OK |  |
| `needsAttention` = no images OR no descriptions OR front not calibrated (E:571-572) - flag used by dashboard/s (inv:233) | app/api/admin/operations/route.js:36 | app/api/admin/operations/route.js:36 | OK |  |
| **Hidden fields with no UI** that are still loaded and re-saved: `useCustomMarkup`, `markupPercent` (default 3 (inv:234) | app/[lang]/(site)/admin/apparel/new/page.js:101 | app/[lang]/(site)/admin/apparel/new/page.js:81 | OK |  |
| Path: `POST /api/admin/apparel {id, product}` -> server `set(payload, {merge:true})` with `updatedAt` ISO (and (inv:235) | app/[lang]/(site)/admin/apparel/new/page.js:6 | app/[lang]/(site)/admin/apparel/new/page.js:7 | OK |  |
| N pre-generates the id client-side with `doc(collection(db,"apparel_products"))` (N:474-475). (inv:236) | app/api/admin/apparel/route.js:13 | app/api/admin/apparel/route.js:13 | OK |  |
| No emails, no external services on save. Storefront picks changes up through `/api/apparel/menu` (60 s private (inv:237) | app/[lang]/(site)/admin/apparel/categories/page.js:127 | app/[lang]/(site)/admin/apparel/categories/page.js:161 | OK |  |
| `<MerchantListingTab source="apparel" productId={id}/>` (E:711). Loads `GET /api/admin/merchant/listing?source (inv:240) | components/admin/MerchantListingTab.js:19 | components/admin/MerchantListingTab.js:11 | OK |  |
| Merchant tab, Preview link, Back link (inv:247) |  |  | OK | sub-detail; covered by its section item |
| Display order + Visible checkbox (inv:248) |  |  | OK | sub-detail; covered by its section item |
| Blank SKU — auto `APX-APP-####` (inv:249) |  |  | OK | sub-detail; covered by its section item |
| After save — redirect to list after 1.2 s (inv:250) |  |  | OK | sub-detail; covered by its section item |
| Write fallback — `setDoc` (inv:251) | app/[lang]/(site)/admin/apparel/page.js:5 | app/[lang]/(site)/admin/apparel/page.js:5 | OK |  |
| Loads from — nothing (inv:252) | app/api/admin/apparel/route.js:13 | app/api/admin/apparel/route.js:13 | OK |  |
| Placeholders — example text in name, SKU, size, colour, option, description fields (N:619,630,685,798,1155,119 (inv:253) |  | app/api/admin/apparel/route.js:13 | OK | sub-detail; covered by its section item |
| Purpose text: one category tree (lives in code, `lib/apparel-taxonomy.js`) used by the Custom Apparel menu, `/ (inv:259) |  |  | OK | sub-detail; covered by its section item |
| Product counts per node — `fetch("/api/apparel/menu?v=" + TAXONOMY_VERSION, {cache:"no-store"})` (public). If  (inv:264) | app/[lang]/(site)/admin/apparel/categories/page.js:10 | app/[lang]/(site)/admin/apparel/categories/page.js:10 | OK |  |
| Landing page text — `GET /api/admin/apparel/category-pages` -> `settings/apparel_category_pages.pages` map `{[ (inv:265) | app/api/admin/apparel/category-pages/route.js:2 | app/api/admin/apparel/category-pages/route.js:2 | OK |  |
| Loading — spinner next to subtitle while counts are null; count chips hidden while loading (inv:266) |  | app/api/admin/apparel/category-pages/route.js:2 | OK | sub-detail; covered by its section item |
| Errors — silently ignored (`.catch(() => {})`) (inv:267) |  | app/api/admin/apparel/category-pages/route.js:2 | OK | sub-detail; covered by its section item |
| H1 "Apparel Taxonomy" + subtitle with "{total} visible apparel products." (C:152-162) (inv:270) |  |  | OK |  |
| Info card "Products are placed automatically." with link to **S&S Catalog -> Added products** (`/admin/apparel (inv:271) | app/[lang]/(site)/admin/apparel/categories/page.js:168 | app/api/admin/search/route.js:34 | OK |  |
| Grid of department cards (`APPAREL_DEPARTMENTS`): department row (bold), sub-category rows (depth 1), leaf row (inv:272) | app/[lang]/(site)/admin/apparel/categories/page.js:11 | app/[lang]/(site)/admin/apparel/categories/page.js:11 | OK |  |
| "Gender & Shop By" grid (C:178-202): (inv:273) |  | app/[lang]/(site)/admin/apparel/categories/page.js:11 | OK | sub-detail; covered by its section item |
| Gender card: per audience a row linking `/apparel?audience={id}` + Tops/Bottoms rows `/apparel?audience={id}&c (inv:274) |  | app/[lang]/(site)/admin/apparel/categories/page.js:11 | OK | sub-detail; covered by its section item |
| Shop-By trees (`APPAREL_SHOP_BY`, e.g. Personal Protection / Responsible) as TreeCards (inv:275) | app/[lang]/(site)/admin/apparel/categories/page.js:11 | app/[lang]/(site)/admin/apparel/categories/page.js:11 | OK |  |
| "What's New (added in the last 60 days)" -> `/apparel?new=1` count `new`; Color list with swatch dot, `/appare (inv:276) | app/api/admin/apparel/category-pages/route.js:37 | app/api/admin/apparel/category-pages/route.js:37 | OK |  |
| Every row (C:26-46): name is a link to the storefront page **in a new tab** (`/apparel/{id}`), greyed when cou (inv:278) |  |  | OK |  |
| Pencil button on **department, sub-category and leaf rows only** (not Gender, Color, What's New). Pencil is bl (inv:281) |  |  | OK | sub-detail; covered by its section item |
| Page id passed is the node's own id (leaf id alone, not the full path) (C:106,110,112); server accepts only id (inv:282) | app/api/admin/apparel/category-pages/route.js:7 | app/api/admin/apparel/category-pages/route.js:7 | OK |  |
| Modal `role=dialog` "{name}: landing page" with link `/apparel/{id}` (new tab), close X (no Escape/backdrop cl (inv:283) |  |  | OK | wired; wording changed (old: "{name}: landing page") |
| Note: "Indexed by Google once the page has 4+ products or an intro. Empty fields use the defaults." (C:76) (inv:284) |  | app/api/admin/apparel/category-pages/route.js:7 | OK | sub-detail; covered by its section item |
| Fields: **Intro text** (textarea, max 3000); **Search title** with live counter /70 (max 70, placeholder "Cust (inv:285) |  |  | OK |  |
| **Save page text** -> `POST /api/admin/apparel/category-pages {id, page}`; server strips HTML tags, trims to 3 (inv:286) | app/[lang]/(site)/admin/apparel/categories/page.js:58 | app/[lang]/(site)/admin/apparel/categories/page.js:72 | OK |  |
| Consumers: `lib/landing-pages.js:274-282` (storefront `/apparel/{category}` pages, index/noindex + sitemap), F (inv:287) | lib/i18n/content.js:18 | lib/i18n/content.js:18 | OK |  |
| **Calibration is staged, not saved**: the wizard only edits page state; the product's Save button persists it. (inv:292) |  |  | OK | sub-detail; covered by its section item |
| **Per-colour photos with inherit-or-override calibration** (`colors[].views.{side}.image/calibration`, "Follow (inv:293) |  |  | OK |  |
| **Hidden round-tripped fields**: `useCustomMarkup`, `markupPercent`, `saleDiscountPercent`, print-location `id (inv:294) | app/[lang]/(site)/admin/apparel/new/page.js:99 | app/[lang]/(site)/admin/apparel/new/page.js:79 | OK |  |
| **Legacy data reading**: edit page falls back to the `products` collection, and maps legacy `options[]` Size/C (inv:295) | app/api/admin/orders/shipping-methods/route.js:94 | app/api/admin/orders/shipping-methods/route.js:94 | OK | wired; wording changed (old: "Sizing & Options") |
| **Embroidery vs DTF switch is implicit**: `embroiderySetupFee > 0` turns the product into an Embroidery produc (inv:296) | app/api/admin/dashboard/route.js:25 | app/api/admin/dashboard/route.js:25 | OK |  |
| **Front garment photo auto-fills an empty gallery** (on upload and on save) and becomes the list thumbnail. (inv:297) |  | app/api/admin/dashboard/route.js:25 | OK | sub-detail; covered by its section item |
| **Category landing-page text lives on the Taxonomy page** (pencil per node), not on a product or category edit (inv:298) |  | app/api/admin/dashboard/route.js:25 | OK | sub-detail; covered by its section item |
| **Volume tier helpers**: Reset to Standard, smart Add Tier (next min, +10% capped 60), discount clamp 0-90, la (inv:299) |  | app/api/admin/dashboard/route.js:25 | OK | sub-detail; covered by its section item |
| **Calibration wizard details**: per-kind remembered lines, axis-locked handles, Snap to edges, 6" ruler overla (inv:300) |  | app/api/admin/dashboard/route.js:25 | OK | sub-detail; covered by its section item |
| **Client-SDK fallbacks** on every write (toggle, delete, save) and the **Seed** button that writes directly wi (inv:301) |  |  | OK |  |
| **Merchant tab** on edit hides the Save Changes button and keeps the details form mounted (edits survive tab s (inv:302) |  |  | OK |  |
| **Enter-to-submit** in any details input triggers save (form `onSubmit`), with HTML `required` checks only on  (inv:303) | app/[lang]/(site)/account/forgot/page.js:125 | app/[lang]/(site)/account/forgot/page.js:125 | OK |  |
| Taxonomy counts are discarded when the menu API's `v` differs from `TAXONOMY_VERSION`; rows open the **storefr (inv:304) | app/[lang]/(site)/admin/apparel/categories/page.js:11 | app/[lang]/(site)/admin/apparel/categories/page.js:11 | OK |  |
| Export downloads all loaded products (ignores the current search/filter). (inv:305) |  | app/[lang]/(site)/admin/apparel/categories/page.js:11 | OK | sub-detail; covered by its section item |
| List load errors, toggle errors and taxonomy fetch errors are console-only. (inv:308) |  |  | OK | sub-detail; covered by its section item |
| Header Save skips HTML `required` validation; if the API rejects (e.g. missing name, 400) the client fallback  (inv:309) | app/api/admin/apparel/route.js:45 | app/api/admin/apparel/route.js:45 | OK |  |
| List sort differs by source (API: newest first; fallback/after seed: by name). (inv:310) |  | app/api/admin/apparel/route.js:45 | OK | sub-detail; covered by its section item |
| Search ID match is case-sensitive. (inv:311) |  | app/api/admin/apparel/route.js:45 | OK | sub-detail; covered by its section item |
| Size chart table has no add/remove row. (inv:312) |  | app/api/admin/apparel/route.js:45 | OK | sub-detail; covered by its section item |
| "Interactive 2D/3D Mockup Visualizer" in the list is static text; card subtitle mentions sleeves but only fron (inv:313) |  |  | OK |  |
| Upload helper sets the `Authorization` header twice (manual + adminFetch); harmless. (inv:314) |  | app/api/admin/apparel/route.js:45 | OK | sub-detail; covered by its section item |
| **frame-dashboard.md** | | | | |
| Scope: `app/[lang]/(site)/admin/layout.js`, `loading.js`, `page.js` (Dashboard), `components/admin/AdminNavLis (inv:3) | app/[lang]/(site)/admin/layout.js:8 | lib/admin-nav.js:115 (navStateFor) | OK | AdminNavList replaced by lib/admin-nav.js + shell |
| `components/admin/ShippingAdjustmentsCard.js`, `lib/admin-areas.js`, `lib/admin-auth.js`, `lib/admin-fetch.js` (inv:4) | app/[lang]/(site)/admin/page.js:10 | app/[lang]/(site)/admin/page.js:12 | INFO | summary/scope text, not a feature |
| `lib/admin-dashboard.js`, `app/api/admin/dashboard/route.js` (+ the two other APIs the dashboard calls: (inv:5) |  |  | INFO | summary/scope text, not a feature |
| `app/api/admin/search-console/route.js` `?part=summary`, `app/api/admin/shipping-adjustments/route.js`), (inv:6) | app/api/admin/dashboard/route.js:2 | app/api/admin/dashboard/route.js:2 | INFO | summary/scope text, not a feature |
| `lib/auth-context.js` (isAdmin/staffAreas source), `proxy.js`, `firestore.rules`, `storage.rules`, admin CSS i (inv:7) |  |  | INFO | summary/scope text, not a feature |
| `isAdmin` — `user && (claims.admin === true \ (inv:19) | app/[lang]/(site)/admin/layout.js:38 | components/admin/shell/AdminShell.js:115 | OK |  |
| `staffAreas` — `cleanAreas(claims.staff)`; forced to `[]` when the user is a full admin. (inv:20) | lib/auth-context.js:14 | lib/auth-context.js:14 | OK |  |
| `userData` — Firestore `users/{uid}` read in the browser; auto-created (`name,email,addresses,createdAt`) if m (inv:21) | app/[lang]/(site)/account/page.js:48 | app/[lang]/(site)/account/page.js:49 | OK |  |
| `logout()` — Firebase `signOut`, toggles `loading`. (inv:22) | app/[lang]/(site)/account/page.js:48 | app/[lang]/(site)/account/page.js:49 | OK |  |
| `ADMIN_AREAS` — One area today: `id:"merchant"`, label "Google Merchant only", description text (shown on User (inv:27) | lib/admin-areas.js:8 | lib/admin-areas.js:8 | OK |  |
| `cleanAreas(value)` — Drops unknown ids, de-dupes. Used by client auth, server gate, Users API. (inv:28) | app/api/admin/users/route.js:14 | app/api/admin/push/subscribe/route.js:11 | OK |  |
| `areaAllowsPath(areas, path)` (inv:29) | app/[lang]/(site)/admin/layout.js:9 | components/admin/shell/AdminShell.js:16 | OK |  |
| `areaHome(areas)` — First area's home, else `/account`. (inv:30) | app/[lang]/(site)/admin/layout.js:9 | components/admin/shell/AdminShell.js:16 | OK |  |
| Claim shape — `staff: ["merchant"]` custom claim, set only by `/api/admin/users` with Admin SDK (users/route.j (inv:31) | app/api/admin/users/route.js:99 | app/api/admin/users/route.js:99 | OK |  |
| `isStaff` — `!isAdmin && staffAreas.length > 0` (inv:36) | app/[lang]/(site)/admin/layout.js:38 | components/admin/shell/AdminShell.js:115 | OK |  |
| `staffMayOpen` — `isStaff && areaAllowsPath(staffAreas, pathname)` (inv:37) | app/[lang]/(site)/admin/layout.js:9 | components/admin/shell/AdminShell.js:16 | OK |  |
| Staff on a page outside their area (inv:38) | app/[lang]/(site)/admin/layout.js:9 | components/admin/shell/AdminShell.js:16 | OK |  |
| Signed out — `router.push("/account/login")` once loading ends (inv:39) | app/[lang]/(site)/account/forgot/page.js:169 | app/[lang]/(site)/account/forgot/page.js:169 | OK |  |
| Loading — Full-screen centered spinner + text "Verifying Apex Administrator Permissions..." (no sidebar) (inv:40) |  |  | OK | wired; wording changed (old: "Verifying Apex Administrator Permissions...") |
| Not admin and not allowed staff (inv:41) | app/[lang]/(site)/account/page.js:48 | app/[lang]/(site)/account/page.js:49 | OK | wired; wording changed (old: "You do not have administrative privileges to access this area.", "Go to Account") |
| Admin path language — proxy always rewrites `/admin...` to internal `/en/...` (admin never French, ignores `ap (inv:42) | app/api/apparel/browse/route.js:12 | app/api/apparel/browse/route.js:12 | OK |  |
| Pathname — `useSitePathname()` strips internal `/en` `/fr` so nav matching uses public paths (inv:43) | app/[lang]/(site)/admin/layout.js:5 | components/admin/shell/AdminShell.js:15 | OK |  |
| NOTE: there is no server-side page gate. `proxy.js` does no auth for `/admin` (only language rewrite); all pro (inv:45) | lib/admin-areas.js:5 | lib/admin-areas.js:5 | OK |  |
| `verifyAdmin(req, area)` — Needs `Authorization: Bearer <Firebase ID token>`; 500 if Admin SDK missing; 401 "S (inv:50) | lib/admin-auth.js:13 | lib/admin-auth.js:13 | OK |  |
| `requireAdmin(req)` — Full admins only. Returns `null` or a JSON error Response with `Cache-Control: no-store` (inv:51) | app/api/admin/apparel/category-pages/route.js:5 | app/api/admin/apparel/category-pages/route.js:5 | OK |  |
| `requireAccess(req, area)` (inv:52) | app/api/admin/merchant/feed/route.js:3 | app/api/admin/merchant/feed/route.js:3 | OK |  |
| Email trust — Emails/domains deliberately never grant admin. (inv:53) |  |  | OK | server/lib/rules: unchanged (diff vs backup) |
| `adminFetch(url, options)` waits `auth.authStateReady()`, attaches `Authorization: Bearer <getIdToken()>`, the (inv:56) | lib/admin-fetch.js:6 | lib/admin-fetch.js:6 | OK |  |
| `isAdmin()` — claim `admin==true` OR `users/{uid}.role=='admin'` (doc get) (inv:61) | app/[lang]/(site)/admin/layout.js:38 | app/api/admin/push/subscribe/route.js:38 | OK |  |
| `privilegedFields()` — `role, admin, isAdmin, superadmin, permissions, claims, areas, staff` (inv:62) | firestore.rules:22 | firestore.rules:22 | OK |  |
| `categories`, `apparel_categories`, `products`, `apparel_products` (inv:63) | app/[lang]/(site)/admin/promos/page.js:35 | app/[lang]/(site)/admin/promos/page.js:16 | OK |  |
| `settings/{id}` — public read only for `pricing`, `megaMenu`; else admin; write admin (inv:64) | lib/i18n/messages/nav.en.js:5 | lib/i18n/messages/nav.en.js:5 | OK |  |
| `users/{uid}` — read owner/admin; create/update by owner or admin but never touching privileged fields (roles  (inv:65) |  |  | OK | server/lib/rules: unchanged (diff vs backup) |
| `orders`, `pendingOrders`, `quotes` (inv:66) | firestore.rules:18 | firestore.rules:18 | OK |  |
| `syncLogs`, `promoCodes` — admin read/write (inv:67) | firestore.rules:103 | firestore.rules:103 | OK |  |
| `promoUsages` — read admin or owner; write admin (inv:68) | app/api/checkout/route.js:45 | app/api/checkout/route.js:45 | OK |  |
| `sinaliteCatalog`, `ss_products` (inv:69) | firestore.rules:118 | firestore.rules:118 | OK |  |
| `orderCosts`, `orderShipments` (inv:70) | firestore.rules:131 | firestore.rules:131 | OK |  |
| default — deny (inv:71) |  |  | OK | server/lib/rules: unchanged (diff vs backup) |
| Staff (`staff` claim) get NOTHING extra in rules (same as a customer). (inv:72) |  |  | OK | server/lib/rules: unchanged (diff vs backup) |
| `isAdmin()` — claim `admin==true` only (NOT users.role — differs from Firestore) (inv:77) | app/[lang]/(site)/admin/layout.js:38 | app/api/admin/push/subscribe/route.js:38 | OK |  |
| `isAllowedFile()` — `< 25 MB`, `image/*` or `application/pdf` (inv:78) | storage.rules:11 | storage.rules:11 | OK |  |
| `products/**`, `categories/**` (inv:79) |  |  | OK | server/lib/rules: unchanged (diff vs backup) |
| `artwork/**` — admin read; admin write (customer uploads go through `/api/upload`) (inv:80) | app/[lang]/(site)/print/apparel-orders/[id]/page.js:14 | app/[lang]/(site)/print/apparel-orders/[id]/page.js:15 | OK |  |
| `uploads/**` — public `get`, admin `list`, admin write (inv:81) |  |  | OK | server/lib/rules: unchanged (diff vs backup) |
| default — deny (inv:82) |  |  | OK | server/lib/rules: unchanged (diff vs backup) |
| `public/robots.txt:11` `Disallow: /admin`. (inv:85) |  |  | OK | sub-detail; covered by its section item |
| `components/Header.js:721-738, 1225-1226` "Admin Portal" link (desktop account dropdown + mobile menu), shown  (inv:86) | app/[lang]/(site)/admin/layout.js:38 | app/api/admin/push/subscribe/route.js:38 | OK |  |
| `components/LanguagePrompt.js:23` never shown on `/admin`; `components/UploadProgress.js:92-97` English text o (inv:87) | app/[lang]/(site)/admin/orders/page.js:36 | app/[lang]/(site)/admin/orders/page.js:18 | OK |  |
| Admin layout does not mount storefront Header/Footer (pages mount Header individually); root layout still load (inv:88) |  | app/[lang]/(site)/admin/orders/page.js:18 | OK | sub-detail; covered by its section item |
| Logo block: link to `/` (storefront home), blue ▲ tile, "APEX" / "WORKWEAR" (222-246). (inv:95) |  |  | OK |  |
| Close button `.admin-nav-close` (X), visible ≤1024px only (219-221). (inv:96) |  | components/admin/shell/AdminShell.js:184 | CHANGED | No drawer close X; phone menu is a <Sheet> (close button, Escape) |
| Clicking any link inside the sidebar closes the mobile drawer (214). (inv:97) |  |  | OK | sub-detail; covered by its section item |
| Nav list wrapped in `<Suspense>` with fallback "Loading navigation..." (250-256) (needed because `AdminNavList (inv:98) | components/admin/AdminNavList.js:4 | components/admin/shell/AdminShell.js:378 | OK | Suspense kept around the shell (useSearchParams) |
| Footer badge: avatar initial (`userData.name[0]` or "A"), name (`userData.name` → "Limited access" for staff → (inv:99) | app/[lang]/(site)/account/page.js:48 | components/admin/shell/AdminShell.js:145 | CHANGED | Footer keeps avatar initial + name; email only as tooltip (and Menu sheet subtitle on phones); adds system status line |
| "Apex Workwear Suite" label + **Exit** button → `logout()` then `router.push("/")` (139-142, 294-312). (inv:100) | app/[lang]/(site)/account/page.js:48 | app/[lang]/(site)/account/page.js:49 | OK |  |
| OVERVIEW — Dashboard (inv:105) |  |  | OK | sub-detail; covered by its section item |
| PRICE CALCULATOR — Calculator & Formulas (inv:106) | app/[lang]/(site)/admin/layout.js:154 | lib/admin-nav.js:25 | OK |  |
|  — Site & Category Markups (inv:107) | app/[lang]/(site)/admin/layout.js:154 | lib/admin-nav.js:25 | OK |  |
| CATALOG & PRODUCTS — Synced Catalog (API) (inv:108) | app/[lang]/(site)/admin/layout.js:161 | app/[lang]/(site)/admin/products/page.js:87 | OK |  |
|  — Custom In-House Products (inv:109) | app/[lang]/(site)/admin/layout.js:161 | app/api/admin/search/route.js:1 | OK |  |
|  — Categories Taxonomy (inv:110) | app/[lang]/(site)/admin/categories/page.js:34 | components/admin/SyncOverview.js:133 | OK |  |
|  — Header Mega Menu (inv:111) | app/[lang]/(site)/admin/categories/page.js:34 | lib/admin-nav.js:22 | OK |  |
|  — Homepage Products (inv:112) | app/[lang]/(site)/admin/categories/page.js:34 | lib/admin-nav.js:22 | OK |  |
|  — Add Custom Product (inv:113) | app/[lang]/(site)/admin/layout.js:166 | app/[lang]/(site)/admin/page.js:137; app/[lang]/(site)/admin/products/page.js:559 | CHANGED | "Add Custom Product" sidebar link removed; now dashboard Add product menu + Products page button |
| APPAREL & EMBROIDERY — Apparel Catalog (inv:114) | app/[lang]/(site)/admin/apparel/categories/page.js:58 | app/api/admin/search/route.js:33 | OK |  |
|  — S&S Catalog (inv:115) | app/[lang]/(site)/admin/apparel/categories/page.js:168 | app/api/admin/search/route.js:34 | OK |  |
|  — Apparel Taxonomy (inv:116) | app/[lang]/(site)/admin/layout.js:174 | lib/admin-nav.js:61 | OK |  |
|  — Add Apparel Product (inv:117) | app/[lang]/(site)/admin/apparel/page.js:337 | app/[lang]/(site)/admin/page.js:138; app/[lang]/(site)/admin/apparel/page.js:343 | CHANGED | "Add Apparel Product" sidebar link removed; now dashboard Add product menu + Apparel catalog button |
| ORDERS & FULFILLMENT — Print Orders (inv:118) | app/api/admin/orders/shipping-methods/route.js:16 | app/api/admin/orders/shipping-methods/route.js:16 | OK |  |
|  — Apparel Orders (inv:119) | app/api/admin/orders/shipping-methods/route.js:11 | app/api/admin/orders/shipping-methods/route.js:11 | OK |  |
|  — Abandoned Checkouts (inv:120) | app/[lang]/(site)/admin/layout.js:181 | app/[lang]/(site)/admin/orders/page.js:4 | OK |  |
|  — Tax Report (inv:121) | app/[lang]/(site)/admin/layout.js:184 | app/[lang]/(site)/admin/tax-report/page.js:3 | OK |  |
| MARKETING & PROMOTIONS — Promo Codes & Discounts (inv:122) | app/[lang]/(site)/admin/layout.js:190 | app/[lang]/(site)/admin/promos/page.js:4 | OK |  |
|  — Google Merchant (inv:123) | app/[lang]/(site)/admin/layout.js:191 | app/[lang]/(site)/admin/merchant/page.js:80 | OK |  |
|  — Google Search (inv:124) | app/[lang]/(site)/admin/layout.js:192 | app/[lang]/(site)/admin/page.js:84 | OK |  |
| SYSTEM & INTEGRATIONS — Sync operations (inv:125) | app/[lang]/(site)/admin/layout.js:198 | app/[lang]/(site)/admin/page.js:5 | OK |  |
|  — Users & Admin Access (inv:126) | app/api/admin/users/route.js:99 | app/api/admin/search/route.js:35 | OK |  |
|  — Admin Settings (inv:127) | app/[lang]/(site)/admin/apparel/ss/page.js:347 | app/api/admin/push/test/route.js:38 | OK |  |
| Total: 7 sections, 23 links. For staff, items are filtered by `areaAllowsPath` on the path part (query/hash re (inv:129) | app/[lang]/(site)/admin/layout.js:9 | lib/admin-nav.js:29 | CHANGED | Sidebar IA is now 5 groups / 17 items with pill tabs (BUILD-SPEC §3), not 7 sections / 23 links. All old hrefs still resolve; staff filtering kept (navForAccess). Memory note says the original sidebar was an owner decision: confirm owner approved the new IA. |
| Reads `?tab` and `?type` from URL (inv:136) |  |  | OK | server/lib/rules: unchanged (diff vs backup) |
| Dashboard active only on exact `/admin` (inv:137) |  |  | OK | server/lib/rules: unchanged (diff vs backup) |
| Apparel: `/admin/apparel/ss`, `/categories`, `/new` light only themselves; `/admin/apparel` and any other `/ad (inv:138) | app/[lang]/(site)/admin/apparel/categories/page.js:58 | app/api/admin/search/route.js:33 | OK |  |
| Products: `/admin/products/new` lights "Add Custom Product" only; on `/admin/products` `type` defaults to `syn (inv:139) | app/[lang]/(site)/admin/layout.js:161 | lib/admin-nav.js:43 | CHANGED | No "Add Custom Product" nav item to light; /admin/products/* lights Print products › Products |
| Pricing: `tab=markups` vs default/`calculator` (inv:140) | app/[lang]/(site)/admin/layout.js:154 | app/[lang]/(site)/admin/pricing/page.js:108 | OK |  |
| Categories: `megamenu`, `featured`, default/`taxonomy` (inv:141) | app/[lang]/(site)/admin/categories/page.js:34 | app/[lang]/(site)/admin/categories/page.js:20 | OK |  |
| Orders: `/admin/orders/apparel/<id>` lights "Apparel Orders"; `tab=abandoned` lights Abandoned only; else `typ (inv:142) | app/[lang]/(site)/admin/orders/page.js:52 | app/[lang]/(site)/admin/orders/page.js:71 | OK |  |
| Fallback: `pathname.startsWith(basePath)` (inv:143) | components/admin/AdminNavList.js:15 | lib/admin-nav.js:11 | OK | fallback is under(pathname, base) |
| Styling: section title 0.65rem caps; active = bold, blue bg 15%, `#60A5FA` text, 3px left border (inv:144) |  |  | OK | server/lib/rules: unchanged (diff vs backup) |
| Hamburger `.admin-menu-btn` (inv:149) |  | components/admin/shell/AdminShell.js:349 | CHANGED | Hamburger replaced by phone bottom tab bar + Menu sheet |
| Quick search input — placeholder "Search catalog, products, SKUs, or orders..."; only stores `searchQuery` sta (inv:150) | app/[lang]/(site)/admin/apparel/page.js:19 | components/admin/shell/AdminShell.js:368 | CHANGED | Decorative search replaced by a real ⌘K CommandPalette (POST /api/admin/search, admin only) |
| "System Operational" pill with pulsing dot (`.status-dot-pulse`, globals.css:337) (inv:151) |  | components/admin/shell/AdminShell.js:150 | CHANGED | Static "System Operational" pill removed; sidebar footer shows a status line instead |
| **Add Product** button → `/admin/products/new` (inv:152) | app/[lang]/(site)/admin/layout.js:38 | app/[lang]/(site)/admin/page.js:120 | CHANGED | Top-bar Add Product moved to the dashboard Add product menu (admins only) and catalog pages |
| Phones: MutationObserver labels every `<table>` in `.admin-main` — adds class `admin-card-table` and `data-lab (inv:157) |  |  | OK | sub-detail; covered by its section item |
| Escape closes the mobile drawer (only listener while open) (inv:158) |  | components/admin/ui/index.js:255 | CHANGED | No drawer; Escape closes the Menu Sheet (kit Sheet) |
| Backdrop `.admin-backdrop` click closes drawer (inv:159) |  | components/admin/ui/index.js:240 | CHANGED | No drawer backdrop; Sheet backdrop instead |
| Drawer CSS: ≤1024px sidebar becomes fixed off-canvas (`width:min(300px,86vw)`, z 1001, backdrop z 1000) (inv:160) |  | app/[lang]/(site)/admin/admin.css | CHANGED | Drawer CSS removed from globals.css; shell CSS in admin.css |
| Global phone overrides for all admin pages (≤640px): grids forced to 1 column, flex wrap, inputs 16px (no iOS  (inv:161) |  | app/[lang]/(site)/admin/admin.css | CHANGED | Global admin phone overrides removed from globals.css; replaced by ax- rules in admin.css |
| `.admin-main` is the scroll container (content `height:100vh; overflow:hidden`) — page code that uses `.admin- (inv:162) |  |  | OK | sub-detail; covered by its section item |
| Route `loading.js` → `<AdminSkeleton/>` (title bar, 4 tiles, 1 big block, `aria-busy`, sr-only "Loading…") sho (inv:163) | app/[lang]/(site)/admin/loading.js:2 | app/[lang]/(site)/admin/loading.js:1 | OK | AdminSkeleton replaced by kit SkeletonPage (+ sr-only Loading…) |
| Who: full admins only (staff are redirected to their area by the layout; every API it calls uses `requireAdmin (inv:169) | app/api/admin/apparel/category-pages/route.js:5 | app/api/admin/apparel/category-pages/route.js:5 | OK |  |
| h1 "Dashboard" (inv:174) |  |  | OK |  |
| Subtitle — "Sales and performance, <from> to <to>. Revenue is product sales after discounts, before shipping a (inv:175) |  |  | OK | sub-detail; covered by its section item |
| Period chips 7 / 30 / 90 days (`role=group aria-label="Period"`, `aria-pressed`) (inv:176) | app/[lang]/(site)/admin/page.js:3 | app/[lang]/(site)/admin/page.js:3 | OK |  |
| Refresh button (`aria-label="Refresh figures"`) (inv:177) | app/[lang]/(site)/admin/page.js:8 | app/[lang]/(site)/admin/page.js:8 | OK |  |
| No period in URL (state only); no polling/auto-refresh; no keyboard shortcuts (inv:178) |  | app/[lang]/(site)/admin/page.js:8 | OK | sub-detail; covered by its section item |
| First load — "Loading sales figures…" spinner (inv:183) |  |  | OK |  |
| Reload (period/refresh) — KPI grid dimmed to 60% opacity, old data stays (inv:184) |  |  | OK | sub-detail; covered by its section item |
| Error — red card with server message or "Could not load the dashboard figures." (non-JSON safe) (inv:185) |  |  | OK |  |
| Empty recent orders — "No paid orders yet." (inv:186) |  |  | OK |  |
| Empty best sellers — "No sales in this period." (inv:187) |  |  | OK |  |
| Chart with no sales — still renders bars at 0, scale label `money(max(1,…))` (inv:188) | app/api/admin/apparel-orders/[id]/label/route.js:25 | app/api/admin/apparel-orders/[id]/label/route.js:25 | OK |  |
| Alive-guards on all fetches (no state updates after unmount / stale request) (inv:189) |  | app/api/admin/apparel-orders/[id]/label/route.js:25 | OK | sub-detail; covered by its section item |
| Revenue — `money(revenue)` CAD no decimals (inv:194) | app/api/admin/apparel-orders/[id]/label/route.js:25 | app/api/admin/apparel-orders/[id]/label/route.js:25 | OK |  |
| Paid orders — `orders` (checkouts, not parts) (inv:195) | app/api/admin/apparel-orders/blanks-ordered/route.js:11 | app/api/admin/apparel-orders/blanks-ordered/route.js:11 | OK |  |
| Average order — `money(aov,2)` (inv:196) | app/api/admin/apparel-orders/[id]/label/route.js:25 | app/api/admin/apparel-orders/[id]/label/route.js:25 | OK |  |
| Print · Apparel — `money(print) · money(apparel)` (inv:197) | app/api/admin/apparel-orders/[id]/label/route.js:25 | app/api/admin/apparel-orders/[id]/label/route.js:25 | OK |  |
| Stacked SVG bars per Toronto day: print (`--primary-hsl`) bottom, apparel (`--accent-hsl`) top; 1px gap when b (inv:200) |  |  | OK | sub-detail; covered by its section item |
| Legend Print / Apparel (211-214). Top-left scale label "$max a day". (inv:201) |  |  | OK | sub-detail; covered by its section item |
| X labels: first, middle, last day ("Mon D", en-CA). (inv:202) |  |  | OK |  |
| Hover a day: others dim to 45%; `aria-live="polite"` line "Mon D: $total (print $x, apparel $y)"; idle text "P (inv:203) |  |  | OK |  |
| `role="img" aria-label="Revenue by day, print and apparel"`. (inv:204) |  |  | OK | sub-detail; covered by its section item |
| Print orders pending — `todo.toSinalite` (= print tab "pending") (inv:209) | app/[lang]/(site)/admin/page.js:59 | app/[lang]/(site)/admin/page.js:48 | OK |  |
| Print orders submitted to SinaLite (proofs) (inv:210) | app/api/admin/orders/shipping-methods/route.js:3 | app/api/admin/orders/shipping-methods/route.js:3 | OK |  |
| Apparel orders waiting for blanks (inv:211) | app/api/admin/orders/shipping-methods/route.js:11 | app/api/admin/orders/shipping-methods/route.js:11 | OK |  |
| Apparel orders open — `todo.apparelOpen` (inv:212) | app/[lang]/(site)/admin/page.js:59 | app/[lang]/(site)/admin/page.js:48 | OK |  |
| Abandoned checkouts, last N days (inv:213) | app/[lang]/(site)/admin/orders/page.js:52 | app/[lang]/(site)/admin/orders/page.js:4 | OK |  |
| Header link **All orders** → `/admin/orders?type=print`. (inv:217) | app/api/admin/orders/shipping-methods/route.js:16 | app/api/admin/orders/shipping-methods/route.js:16 | OK |  |
| Columns: Order (link `o.href`, text `o.code` = `orderCode` or first 8 of id), Customer (`ShipCompany`/`company (inv:218) | lib/admin-dashboard.js:112 | lib/admin-dashboard.js:112 | OK |  |
| 8 most recent paid checkouts (all time, not period-limited). (inv:219) |  | lib/admin-dashboard.js:112 | OK | sub-detail; covered by its section item |
| Link target: print part present → `/admin/orders?type=print&order=<printPartId>` (opens order drawer); apparel (inv:220) | app/[lang]/(site)/admin/orders/page.js:10 | app/[lang]/(site)/admin/orders/page.js:13 | OK |  |
| Table gets phone card layout via shell observer. (inv:221) |  | app/[lang]/(site)/admin/orders/page.js:13 | OK | sub-detail; covered by its section item |
| Top 5 product names in period by line `price × quantity` (before discounts): name, "Apparel"/"Print" · "N sold (inv:224) |  |  | OK |  |
| "N test order(s) placed without payment in this period are left out of these figures." (`testOrdersLeftOut`, c (inv:227) | lib/admin-dashboard.js:7 | lib/admin-dashboard.js:7 | OK |  |
| Header link **Open Google Search →** `/admin/search-console`. (inv:230) | app/[lang]/(site)/admin/layout.js:192 | app/[lang]/(site)/admin/page.js:84 | OK |  |
| Card "Google search" (whole card links to `/admin/search-console`): data `GET /api/admin/search-console?part=s (inv:231) | app/[lang]/(site)/admin/page.js:8 | app/[lang]/(site)/admin/page.js:8 | OK |  |
| Card "Visitors": static placeholder, always "Not connected": "Google Analytics: needs the property ID and read (inv:232) |  |  | OK |  |
| Data `GET /api/admin/shipping-adjustments` (requireAdmin) → `lib/eshipper-billing.js:93-130 adjustmentsOvervie (inv:235) | lib/eshipper-billing.js:5 | lib/eshipper-billing.js:5 | OK |  |
| Shows: Total signed (red = billed more, green = less), "billed more $X · billed less $Y (before tax)", "N to c (inv:236) |  | lib/eshipper-billing.js:5 | OK | sub-detail; covered by its section item |
| Rows (max 100, sorted by \|difference\|): link order id last 14 chars → `/admin/orders?order=<id>` (orders page  (inv:237) | app/api/admin/orders/shipping-methods/route.js:44 | app/api/admin/orders/shipping-methods/route.js:44 | OK |  |
| States: loading, error (amber), empty "No eShipper label has been billed differently from its charge.", `hidde (inv:238) | app/api/admin/operations/route.js:55 | app/api/admin/operations/route.js:55 | OK |  |
| Admin-only cost data (eShipper's price to the shop): must never render for staff or leave the admin API. (inv:239) |  | app/api/admin/operations/route.js:55 | OK | sub-detail; covered by its section item |
| Auth — `requireAdmin` (staff refused) (inv:246) | app/api/admin/apparel/category-pages/route.js:5 | app/api/admin/apparel/category-pages/route.js:5 | OK |  |
| No DB — 503 "The database is not set up on this server." (inv:247) |  |  | OK |  |
| Params — `days` ∈ {7,30,90} else 30; `fresh=1` bypasses cache (inv:248) |  |  | OK | server/lib/rules: unchanged (diff vs backup) |
| Reads (READ ONLY, live Firestore) (inv:249) | app/api/admin/dashboard/route.js:1 | app/api/admin/dashboard/route.js:1 | OK |  |
| Item slimming — keeps `ITEM_KEYS`; big arrays (`apparelViews, garmentViews, artworkFiles, reviewURL, reviewFIL (inv:250) | app/api/admin/dashboard/route.js:25 | app/api/admin/dashboard/route.js:25 | OK |  |
| Cache — process-global `globalThis.__apexDashboard`, 60 s TTL, de-duped in-flight promise (inv:251) | app/api/admin/dashboard/route.js:13 | app/api/admin/dashboard/route.js:13 | OK |  |
| Abandoned — pendingOrders with `finalizingAt` set are excluded (being converted now) (inv:252) | app/api/admin/dashboard/route.js:41 | app/api/admin/dashboard/route.js:41 | OK |  |
| Local-only overlay — `applyBlanksOverlay(orders)`: on this computer, "Blanks Ordered" marks come from `.data/b (inv:253) | app/api/admin/dashboard/route.js:9 | app/api/admin/dashboard/route.js:9 | OK |  |
| Response — summary + `updatedAt` (ISO of cache time; not shown in UI today), `Cache-Control: no-store` (inv:254) | app/api/admin/apparel/category-pages/route.js:37 | app/api/admin/apparel/category-pages/route.js:37 | OK |  |
| Error — 500 "Could not load the dashboard figures." (logs message only) (inv:255) |  |  | OK |  |
| Tests — `tests/admin-dashboard.test.mjs` covers lib/admin-dashboard.js (inv:256) |  |  | OK | server/lib/rules: unchanged (diff vs backup) |
| Paid = not `paymentStatus:"pending"`/`status:"payment_pending"`, not refunded/cancelled, not `paymentMethod:"m (inv:261) | components/admin/OrderPricingBreakdown.js:38 | components/admin/OrderPricingBreakdown.js:42 | OK |  |
| Work queues use looser `isPaidForWork` (test orders included, like the Orders tabs) (inv:262) | lib/admin-dashboard.js:65 | lib/admin-dashboard.js:65 | OK |  |
| Mixed carts: parts (`-SINALITE`, `-CUSTOM`, `-APPAREL`) grouped by `parentOrderId` → one checkout; "Orders" co (inv:263) | app/api/admin/dashboard/route.js:17 | app/api/admin/dashboard/route.js:17 | OK |  |
| Revenue = `totals.discountedSubtotal` else `subtotal - discount` (cents math); shipping/tax summed separately (inv:264) | app/api/admin/orders/eshipper-shipment/route.js:497 | app/api/admin/orders/eshipper-shipment/route.js:497 | OK |  |
| Time = `paidAt` else `createdAt`; days are Toronto calendar days, DST-safe (`dayKeyBefore`) (inv:265) | lib/admin-dashboard.js:41 | lib/admin-dashboard.js:41 | OK |  |
| Period = today + span-1 days; previous period = the span before it; `% change` null when previous is 0 (inv:266) |  |  | OK | server/lib/rules: unchanged (diff vs backup) |
| Closed statuses: print `completed, delivered, shipped, ready_to_pickup, ready_for_pickup, cancelled`; apparel  (inv:267) | app/[lang]/(site)/admin/orders/page.js:11 | app/[lang]/(site)/admin/orders/page.js:14 | OK |  |
| Print queues via `printTabOf` (lib/print-order-tabs.js:18-25) so counts match the Orders tabs (inv:268) | app/[lang]/(site)/admin/orders/page.js:10 | app/[lang]/(site)/admin/orders/page.js:13 | OK |  |
| Blanks waiting = open apparel with an S&S item (`isSsItem`) and not `blanksOrdered` (inv:269) | app/api/admin/orders/submit-ss/route.js:35 | app/api/admin/orders/submit-ss/route.js:35 | OK |  |
| Abandoned = pendingOrders start times in period + unpaid order docs created in period (inv:270) |  |  | OK | server/lib/rules: unchanged (diff vs backup) |
| Best sellers by name (truncated 120 chars), apparel flag via `isApparelItem` (inv:271) | app/api/admin/dashboard/route.js:30 | app/api/admin/dashboard/route.js:30 | OK |  |
| Recent: top 8 by time, `code`, customer, kind, Done/Open, paid total, href (inv:272) |  |  | OK | server/lib/rules: unchanged (diff vs backup) |
| Unused-but-exported helpers: `inProofReview`, `awaitingSinalite` (older tab logic) (inv:273) | lib/admin-dashboard.js:74 | lib/admin-dashboard.js:74 | OK |  |
| Storefront Header "Admin Portal" → `/admin` (components/Header.js:723, 1225). (inv:278) |  |  | OK |  |
| Signed-out admin pages → `/account/login`; access denied → `/account`; Exit → `/`. (inv:279) | app/[lang]/(site)/account/forgot/page.js:169 | app/[lang]/(site)/account/forgot/page.js:169 | OK |  |
| Staff redirect target `areaHome` → `/admin/merchant`. (inv:280) | app/[lang]/(site)/admin/layout.js:9 | lib/admin-areas.js:13 | OK |  |
| Query params produced by the dashboard and consumed by Orders: `type=print\|apparel\|all`, `tab=sinalite\|abandon (inv:281) | lib/print-order-tabs.js:5 | lib/print-order-tabs.js:5 | OK |  |
| Query params consumed by the nav highlighter: `tab=calculator\|markups\|taxonomy\|megamenu\|featured\|abandoned`, ` (inv:282) |  | lib/print-order-tabs.js:5 | OK | sub-detail; covered by its section item |
| Phone table-to-card MutationObserver in layout.js:51-71 (affects every admin table; `admin-keep-table` opt-out (inv:287) |  |  | OK | sub-detail; covered by its section item |
| Staff (limited area) handling: nav filtering, redirect to area home, "Limited access" badge, hidden Add Produc (inv:288) | app/api/admin/merchant/feed/route.js:3 | app/api/admin/merchant/feed/route.js:3 | OK |  |
| Refresh button's `fresh=1` propagates to THREE loaders (dashboard, Search Console summary, Shipping adjustment (inv:289) |  | app/api/admin/merchant/feed/route.js:3 | OK | sub-detail; covered by its section item |
| Test-order footnote and `mock_stripe` exclusion; mixed-cart grouping by `parentOrderId`; Toronto-day math. (inv:290) | lib/admin-dashboard.js:7 | lib/admin-dashboard.js:7 | OK |  |
| Shipping adjustments card (admin-only eShipper cost data) incl. "check by hand" rows and order deep links. (inv:291) |  |  | OK |  |
| Abandoned-checkouts deep link carries `&days=N` matching the selected period. (inv:292) | app/api/admin/apparel-shipping/route.js:18 | app/api/admin/apparel-shipping/route.js:18 | OK |  |
| Recent-order link routing: print part → `?type=print&order=` drawer, apparel-only → `/admin/orders/apparel/<id (inv:293) | app/[lang]/(site)/admin/orders/page.js:10 | app/[lang]/(site)/admin/orders/page.js:13 | OK |  |
| Escape/backdrop/link-click closing of the mobile drawer; `Suspense` around `useSearchParams` nav. (inv:294) | app/[lang]/(site)/admin/apparel/page.js:8 | app/[lang]/(site)/admin/apparel/ss/page.js:16 | OK |  |
| `/admin` forced English in proxy.js:74 and LanguagePrompt/UploadProgress English on admin. (inv:295) |  | app/[lang]/(site)/admin/apparel/ss/page.js:16 | OK | sub-detail; covered by its section item |
| Firestore `orderCosts`/`orderShipments` are `if false` (server-only) — never move these reads to the browser i (inv:296) | firestore.rules:131 | firestore.rules:131 | OK |  |
| Storage `isAdmin` is claim-only while Firestore/`requireAdmin` also accept `users.role=="admin"` (a role-only  (inv:297) | app/[lang]/(site)/admin/layout.js:38 | app/api/admin/push/subscribe/route.js:19 | OK |  |
| Decorative today (don't mistake for features, don't silently "keep" as fake): top-bar search (no handler), "Sy (inv:298) | app/api/admin/apparel/category-pages/route.js:37 | components/admin/shell/AdminShell.js:368 | CHANGED | Decorative search/pill not kept as fakes: search is real (⌘K), pill removed |
| Pages/routes in scope: 1 page (`/admin` Dashboard) + shell on all `/admin/**` + 3 shell states (loading, acces (inv:301) |  |  | INFO | summary/scope text, not a feature |
| API routes used: 3 GET (`/api/admin/dashboard`, `/api/admin/search-console?part=summary`, `/api/admin/shipping (inv:302) | app/[lang]/(site)/admin/page.js:3 | app/[lang]/(site)/admin/page.js:3 | INFO | summary/scope text, not a feature |
| Nav: 7 sections, 23 links. (inv:303) |  |  | INFO | summary/scope text, not a feature |
| Tabs/chips: 3 period chips (7/30/90). No search/sort/pagination on the dashboard (top-bar search is decorative (inv:304) |  |  | INFO | summary/scope text, not a feature |
| Actions/buttons: dashboard 2 controls (period, Refresh) + 5 "Needs you" links + "All orders" + per-row order l (inv:305) |  |  | INFO | summary/scope text, not a feature |
| Editable settings: 0 on these screens (dashboard is read-only; no writes anywhere in scope). (inv:306) |  |  | INFO | summary/scope text, not a feature |
| Modals/drawers: 1 (mobile nav drawer). (inv:307) |  |  | INFO | summary/scope text, not a feature |
| **print-orders.md** | | | | |
| `P` = `app/[lang]/(site)/admin/orders/page.js` (2453 lines, a client component). (inv:5) | lib/print-order-tabs.js:2 | lib/print-order-tabs.js:2 | INFO | summary/scope text, not a feature |
| `P` — Order Manager page: the Print Orders list and tabs, Abandoned Checkouts, the selected-order panel, all m (inv:12) |  |  | INFO | summary/scope text, not a feature |
| `components/admin/ApparelOrdersList.js` (inv:13) | app/[lang]/(site)/admin/orders/page.js:7 | app/[lang]/(site)/admin/orders/page.js:12 | INFO | summary/scope text, not a feature |
| `components/admin/OrderPricingBreakdown.js` (inv:14) | app/[lang]/(site)/admin/orders/apparel/[id]/page.js:24 | app/[lang]/(site)/admin/orders/apparel/[id]/page.js:24 | INFO | summary/scope text, not a feature |
| `components/admin/OrderShippingSection.js` (inv:15) | app/[lang]/(site)/admin/orders/apparel/[id]/page.js:23 | app/[lang]/(site)/admin/orders/apparel/[id]/page.js:23 | INFO | summary/scope text, not a feature |
| `components/admin/EshipperShipmentCard.js` (inv:16) | app/[lang]/(site)/admin/orders/page.js:699 | app/[lang]/(site)/admin/orders/page.js:731 | INFO | summary/scope text, not a feature |
| `components/admin/EmailFlow.js` (inv:17) | app/[lang]/(site)/admin/orders/page.js:39 | app/[lang]/(site)/admin/orders/page.js:19 | INFO | summary/scope text, not a feature |
| `components/admin/ApparelStatusPill.js` (inv:18) | app/[lang]/(site)/admin/orders/apparel/[id]/page.js:20 | app/[lang]/(site)/admin/orders/apparel/[id]/page.js:22 | INFO | summary/scope text, not a feature |
| `components/UploadProgress.js` and `lib/upload-artwork.js` (inv:19) | app/[lang]/(site)/admin/orders/page.js:35 | app/[lang]/(site)/admin/orders/page.js:17 | INFO | summary/scope text, not a feature |
| `lib/print-order-tabs.js` (inv:20) | app/[lang]/(site)/admin/orders/page.js:10 | app/[lang]/(site)/admin/orders/page.js:13 | INFO | summary/scope text, not a feature |
| `lib/order-splitter.js:63` (inv:21) | app/api/admin/orders/send-email/route.js:11 | app/api/admin/orders/send-email/route.js:11 | INFO | summary/scope text, not a feature |
| `lib/apparel-orders.js` — `isClosedStatus`, `orderCodeOf`, `splitCompanionTag` (inv:22) | lib/apparel-orders.js:38 | lib/apparel-orders.js:38 | INFO | summary/scope text, not a feature |
| `lib/admin-fetch.js` — Attaches the Firebase ID token (`Authorization: Bearer`) to every `/api/admin/*` call (inv:23) | app/api/admin/orders/shipping-methods/route.js:44 | app/api/admin/orders/shipping-methods/route.js:44 | INFO | summary/scope text, not a feature |
| `app/globals.css:692-710` (inv:24) |  |  | INFO | summary/scope text, not a feature |
| `AdminApparelMockupRender` is an inner component of `P` (`P:2366-2441`). (inv:26) | app/[lang]/(site)/admin/orders/page.js:2060 | app/[lang]/(site)/admin/orders/_components/OrderItems.js:34 | OK | renamed ApparelMockupRender |
| **Work sheets:** the print order page has no work sheet. The only work sheet is the apparel one, linked from ` (inv:28) | components/admin/ApparelOrdersList.js:44 | components/admin/ApparelOrdersList.js:47 | INFO | summary/scope text, not a feature |
| URL — `/{lang}/admin/orders`, with `?type=print` (default), `?type=apparel`, or `?type=all&tab=abandoned` (inv:36) | app/[lang]/(site)/admin/layout.js:172 | app/[lang]/(site)/admin/orders/page.js:4 | OK |  |
| Sidebar links — `admin/layout.js:181-183`: "Print Orders" → `/admin/orders?type=print`; "Apparel Orders" → `?t (inv:37) | app/[lang]/(site)/admin/layout.js:172 | app/[lang]/(site)/admin/orders/page.js:4 | OK |  |
| Active-link logic — `components/admin/AdminNavList.js:58-61`: `/admin/orders/apparel/*` highlights Apparel Ord (inv:38) | app/[lang]/(site)/admin/layout.js:8 | lib/admin-nav.js:115 (navStateFor) | OK | /admin/orders/apparel/* lights Apparel orders |
| Who can open it — Admin custom claim only. `admin/layout.js:38-48,108-130`: without `isAdmin`, the layout show (inv:39) | app/[lang]/(site)/admin/layout.js:9 | lib/admin-nav.js:8 | OK | wired; wording changed (old: "Go to Account", "Verifying Apex Administrator Permissions...") |
| Data access — The page reads Firestore straight from the client with `getDocs(collection(db,"orders"))` and `p (inv:40) | app/[lang]/(site)/admin/orders/page.js:6 | app/[lang]/(site)/admin/orders/page.js:11 | OK |  |
| Suspense — `P:2443-2453`. Fallback text: "Loading order dashboard..." (needed because of `useSearchParams`) (inv:41) | app/[lang]/(site)/admin/apparel/page.js:8 | app/[lang]/(site)/admin/apparel/ss/page.js:16 | OK |  |
| Phone layout — `admin/layout.js:51-72`: a MutationObserver puts a `data-label` from the `<th>` text on every c (inv:42) |  | app/[lang]/(site)/admin/apparel/ss/page.js:16 | OK | sub-detail; covered by its section item |
| `type=apparel` — Apparel view (renders `ApparelOrdersList`) (inv:48) | app/[lang]/(site)/admin/orders/page.js:7 | app/[lang]/(site)/admin/orders/page.js:12 | OK |  |
| `type=print` or missing — Print view (inv:49) |  | app/[lang]/(site)/admin/orders/page.js:12 | OK | sub-detail; covered by its section item |
| `type=all&tab=abandoned` (really any `tab=abandoned`) (inv:50) | app/api/admin/dashboard/route.js:13 | app/api/admin/dashboard/route.js:13 | OK |  |
| `tab=pending\ — sinalite\ (inv:51) | lib/admin-dashboard.js:6 | lib/admin-dashboard.js:6 | OK |  |
| `days=N` (0-366) — Abandoned view only: shows only the last N Toronto calendar days, and the subtitle reads "( (inv:52) | app/[lang]/(site)/admin/orders/page.js:10 | app/[lang]/(site)/admin/orders/page.js:13 | OK |  |
| `order=<id>` — Opens that order's panel after load. An **apparel** order redirects (`router.replace`) to `/adm (inv:53) | app/[lang]/(site)/admin/orders/page.js:52 | app/[lang]/(site)/admin/orders/page.js:71 | OK |  |
| History — Opening an order does `pushState(?order=id)`. "Back to orders" and the browser Back button (a `popst (inv:54) | app/[lang]/(site)/admin/orders/page.js:10 | app/[lang]/(site)/account/page.js:8 | OK | wired; wording changed (old: "Back to orders") |
| Dashboard (`app/[lang]/(site)/admin/page.js:162-166,234`): "Print orders pending" → `?type=print`; "Print orde (inv:57) | app/[lang]/(site)/admin/orders/page.js:10 | app/[lang]/(site)/admin/orders/page.js:4 | OK | wired; wording changed (old: "Print orders submitted to SinaLite (proofs)", "Apparel orders waiting for blanks") |
| `lib/admin-dashboard.js:209`: `?type=print&order=<printPartId>`, or the apparel detail page. (inv:58) | app/api/admin/apparel-orders/[id]/label/route.js:1 | app/api/admin/apparel-orders/[id]/label/route.js:1 | OK |  |
| `components/admin/ShippingAdjustmentsCard.js:18`: `/admin/orders?order=<id>` (no type). (inv:59) | app/[lang]/(site)/admin/page.js:10 | app/[lang]/(site)/admin/page.js:12 | OK |  |
| Apparel detail page: "← Apparel Orders" → `?type=apparel` (`apparel/[id]/page.js:212,243`). (inv:60) | app/api/admin/apparel/category-pages/route.js:1 | app/api/admin/apparel/category-pages/route.js:1 | OK | wired; wording changed (old: "← Apparel Orders") |
| An order opened from a link shows even when it belongs under another tab: it is put first in the list (`P:738- (inv:61) |  | app/api/admin/apparel/category-pages/route.js:1 | OK | sub-detail; covered by its section item |
| `fetchOrders()` (`P:533-579`) reads all of `orders` (with `isPendingCollection:false`), then all of `pendingOr (inv:65) | app/[lang]/(site)/account/page.js:56 | app/[lang]/(site)/account/page.js:55 | OK |  |
| It runs once on mount (`P:581-583`), again after a SinaLite submit (`P:458`) and after a proof approval (`P:51 (inv:66) |  | app/[lang]/(site)/account/page.js:55 | OK | sub-detail; covered by its section item |
| **There is no polling or auto-refresh, no pagination, no sort control, and no search on the Print or Abandoned (inv:67) |  | app/[lang]/(site)/account/page.js:55 | OK | sub-detail; covered by its section item |
| Pending versus paid (`isPaidOrder`, `P:679-683`): unpaid means `isPendingCollection`, or `paymentStatus==="pen (inv:68) | app/[lang]/(site)/admin/orders/page.js:535 | app/[lang]/(site)/admin/orders/page.js:567 | OK |  |
| View filter (`P:688`): print view = every non-apparel kind (print and custom_print). The abandoned view (`all` (inv:69) |  | app/[lang]/(site)/admin/orders/page.js:567 | OK | sub-detail; covered by its section item |
| Print tab of each paid order (`printTabOf`, `print-order-tabs.js:18-24`): (inv:70) | app/[lang]/(site)/admin/orders/page.js:10 | app/[lang]/(site)/admin/orders/page.js:13 | OK |  |
| completed: status completed, delivered, cancelled/canceled or refunded, or paymentStatus refunded; (inv:71) |  | app/[lang]/(site)/admin/orders/page.js:13 | OK | sub-detail; covered by its section item |
| shipped: status shipped or ready_to_pickup / ready_for_pickup, or any of `trackingNumber`, `shippingTrackingNu (inv:72) | app/api/admin/dashboard/route.js:19 | app/api/admin/dashboard/route.js:19 | OK |  |
| sinalite: has `sinaliteOrderId`; (inv:73) | app/api/admin/dashboard/route.js:19 | app/api/admin/dashboard/route.js:19 | OK |  |
| pending: everything else. (inv:74) |  | app/api/admin/dashboard/route.js:19 | OK | sub-detail; covered by its section item |
| Title — "Abandoned Checkouts", "Apparel Orders", "Print Orders" or "Order Manager" (inv:80) |  |  | OK |  |
| Subtitle — Abandoned: "Checkouts started by customers where payment was not completed on Stripe… These are NOT (inv:81) |  |  | OK |  |
| Cross-link chip — "N open apparel orders → Apparel Orders" (or the reverse). It counts the other kind's paid o (inv:82) | app/[lang]/(site)/admin/orders/page.js:10 | app/[lang]/(site)/admin/orders/page.js:13 | OK |  |
| Four tabs come from `PRINT_TABS`: Pending (Clock icon), Submitted to SinaLite (Printer), Shipped (Truck), Comp (inv:86) | app/[lang]/(site)/admin/orders/page.js:10 | app/[lang]/(site)/admin/orders/page.js:13 | OK |  |
| A click calls `router.push`: `/admin/orders?type=<view>` for pending, otherwise `&tab=<id>` (`P:674-677`). Eac (inv:87) | app/api/admin/orders/shipping-methods/route.js:44 | app/api/admin/orders/shipping-methods/route.js:44 | OK |  |
| There is no tab bar on Abandoned Checkouts. (inv:88) |  | app/api/admin/orders/shipping-methods/route.js:44 | OK | sub-detail; covered by its section item |
| States: loading shows "Loading orders..." with a spinner (`P:793-796`). Empty shows a ShoppingBag icon and "No (inv:92) |  |  | OK |  |
| Columns: Order ID, Customer, Proof / Artwork, Placed Date, Total, Status, Action (`P:806-814`). The selected r (inv:94) |  |  | OK | sub-detail; covered by its section item |
| Order ID — `id.slice(0,10)`; "SinaLite #<sinaliteOrderId>" in green (inv:98) | app/api/admin/apparel/category-pages/route.js:10 | app/api/admin/apparel/category-pages/route.js:10 | OK |  |
| Kind chip — "👕 APPAREL (WORKSHOP)", "🖨️ CUSTOM PRINT (IN-HOUSE)", "🏭 IN-HOUSE PRINT" (`isInHouse`/`isProduc (inv:99) | app/[lang]/(site)/admin/orders/page.js:12 | app/[lang]/(site)/admin/orders/page.js:15 | OK | wired; wording changed (old: "👕 APPAREL (WORKSHOP)", "🖨️ CUSTOM PRINT (IN-HOUSE)", "🏭 IN-HOUSE PRINT", "⚡ SINALITE PR") |
| Pickup chip — "🏪 STORE PICKUP" (inv:100) | app/api/admin/orders/submit-ss/route.js:45 | app/api/admin/orders/submit-ss/route.js:45 | OK | wired; wording changed (old: "🏪 STORE PICKUP") |
| Split tag — `SplitTag` sm: "👕 With Apparel" / "🖨️ With Print" (inv:101) | app/[lang]/(site)/admin/orders/page.js:8 | app/[lang]/(site)/admin/orders/_components/OrderDetail.js:10 | OK |  |
| Apparel shipping line — "🚚 <method> (paid on print order)", shown for apparel rows only (inv:102) | app/[lang]/(site)/admin/orders/page.js:44 | app/[lang]/(site)/admin/orders/_components/OrderDetail.js:86 | OK |  |
| Split parent — "Split from checkout <parentOrderId[0..10]>" (inv:103) | app/api/admin/dashboard/route.js:17 | app/api/admin/dashboard/route.js:17 | OK |  |
| Promo chip — "🏷️ CODE (-$x.xx)" (inv:104) | app/[lang]/(site)/account/page.js:1202 | app/[lang]/(site)/account/page.js:795 | OK |  |
| Customer — First and last name, email (inv:105) | app/api/admin/orders/submit-sinalite/route.js:32 | app/api/admin/orders/submit-sinalite/route.js:32 | OK |  |
| Proof / Artwork — With a proof URL: a link to it, reading "Proof Approved" or "Inspect Proof" (opens in a new  (inv:106) | app/[lang]/(site)/admin/orders/page.js:38 | lib/admin-work-queue.js:169 | OK | wired; wording changed (old: "⚠️ Artwork Warning") |
| Placed Date — `toLocaleDateString()` (inv:107) | app/[lang]/(site)/account/page.js:56 | app/[lang]/(site)/account/page.js:55 | OK |  |
| Total — `$x.xx CAD` (inv:108) | app/[lang]/(site)/account/page.js:395 | app/[lang]/(site)/account/page.js:412 | OK |  |
| Status — Unpaid: "⚠️ Payment Pending". Paid: the raw `status` text, green for completed/delivered, accent colo (inv:109) |  |  | OK | wired; wording changed (old: "⚠️ Payment Pending") |
| Action — "View" (opens the order). Unpaid rows also get "Email Offer" (opens the recovery modal) and a trash b (inv:110) |  |  | OK |  |
| While it is open, the page gets `orders-page-mode`. The list, header and tabs are hidden, and the panel is ful (inv:114) |  |  | OK | sub-detail; covered by its section item |
| "← Back to orders" button calls `closeOrder` (pushState without `?order`). (inv:117) | app/[lang]/(site)/admin/orders/page.js:76 | app/[lang]/(site)/admin/orders/page.js:95 | OK |  |
| H2: "Abandoned Checkout" or "Print Order", then the full `id`. It also says "Print Order" for custom_print ord (inv:118) |  |  | OK |  |
| Sub-line: name · email · `createdAt` (en-CA, medium date plus short time). (inv:119) | app/api/admin/apparel/route.js:20 | app/api/admin/apparel/route.js:20 | OK |  |
| Right side: `$grandTotal CAD`. (inv:120) | app/[lang]/(site)/account/page.js:395 | app/[lang]/(site)/account/page.js:412 | OK |  |
| Text: "Payment Pending / Abandoned Checkout… did not complete payment on Stripe." (inv:123) |  |  | OK | sub-detail; covered by its section item |
| When `stripeCheckoutUrl` is set: (inv:124) | app/[lang]/(site)/admin/orders/page.js:1215 | app/[lang]/(site)/admin/orders/_components/OrderDetail.js:279 | OK |  |
| "Open Stripe Payment Link" opens that URL in a new tab. (inv:125) |  |  | OK |  |
| "Copy Payment Link" uses `navigator.clipboard` and then shows an alert. (inv:126) |  |  | OK |  |
| "Send Recovery Offer Email" opens the recovery modal (§8.2). (inv:127) |  |  | OK |  |
| "Delete Abandoned Checkout" (label changes to "Deleting...") deletes the checkout (§9 A2). (inv:128) |  |  | OK |  |
| When `recoveryEmailSentAt` is set: "Recovery email sent on <date> (<template>)". (inv:129) | app/api/admin/orders/send-recovery-email/route.js:123 | app/api/admin/orders/send-recovery-email/route.js:123 | OK |  |
| Label "Checkout ID" (unpaid) or "Storefront Order ID", followed by the full id. (inv:132) |  |  | OK |  |
| If `sinaliteOrderId` is set: "SinaLite Supplier Job ID #<id>". (inv:133) | app/api/admin/dashboard/route.js:19 | app/api/admin/dashboard/route.js:19 | OK |  |
| Otherwise "Order Type / Fulfillment", one of: "Unpaid (Awaiting Payment)", "🏭 In-House Print Workshop", "👕 A (inv:134) |  |  | OK | wired; wording changed (old: "🏭 In-House Print Workshop", "👕 Apparel Workshop (In-house)", "🖨️ Custom Print (In-house") |
| Shown when `isSplitOrder` and `splitParts.length>1`: (inv:137) | app/api/admin/orders/eshipper-shipment/route.js:148 | app/api/admin/orders/eshipper-shipment/route.js:148 | OK |  |
| SplitTag and "Split checkout <parentOrderId>: the customer paid for these together." (inv:138) |  | app/api/admin/orders/eshipper-shipment/route.js:148 | OK | sub-detail; covered by its section item |
| One button per part: "<label> · <id last 12>". It opens the sibling in this same panel, including an apparel s (inv:139) |  | app/api/admin/orders/eshipper-shipment/route.js:148 | OK | sub-detail; covered by its section item |
| "Customer paid $<parentTotals.grandTotal> CAD in total…" (inv:140) |  | app/api/admin/orders/eshipper-shipment/route.js:148 | OK | sub-detail; covered by its section item |
| Shown when `isSinaliteEligibleOrder` (`P:695-702`): paid, no `sinaliteOrderId`, not in-house, not completed/in (inv:143) | app/[lang]/(site)/admin/orders/page.js:458 | app/[lang]/(site)/admin/orders/page.js:48 | OK |  |
| **"Send Job to SinaLite API Now"** (label "Submitting..." while busy) runs `handleManualSubmitSinalite` (§9 A3 (inv:144) | app/[lang]/(site)/admin/orders/page.js:441 | app/[lang]/(site)/admin/orders/page.js:471 | OK | wired; wording changed (old: "Send Job to SinaLite API Now", ""Send Job to SinaLite API Now"") |
| **"🏭 In-House"** runs `handleMarkAsInHouse` (§9 A4). (inv:145) | app/[lang]/(site)/admin/orders/page.js:471 | app/[lang]/(site)/admin/orders/page.js:501 | OK | wired; wording changed (old: "🏭 In-House") |
| "🏭 In-House Production Active": paid and `isInHouse \|\| isProducedInHouse` (`P:1376-1385`). (inv:148) | app/api/admin/dashboard/route.js:18 | app/api/admin/dashboard/route.js:18 | OK | wired; wording changed (old: "🏭 In-House Production Active") |
| "🖨️ Custom Print Production (In-House)… does not submit to SinaLite": paid custom_print (`P:1388-1397`). (inv:149) |  | app/api/admin/dashboard/route.js:18 | OK | sub-detail; covered by its section item |
| Text: "Digital Proof Approval Required". (inv:153) |  |  | OK |  |
| "Open Digital Proof" opens the URL in a new tab. (inv:154) |  |  | OK |  |
| "Approve Proof for Production" (with a spinner) runs `handleApproveProof` (§9 A5). Once approved it is replace (inv:155) | app/[lang]/(site)/admin/orders/page.js:499 | app/[lang]/(site)/admin/orders/page.js:531 | OK |  |
| The user has said proof handling will move in-house later. Until then the box must stay. (inv:156) |  | app/[lang]/(site)/admin/orders/page.js:531 | OK | sub-detail; covered by its section item |
| Label "Update Order Status". (inv:159) |  |  | OK | wired; wording changed (old: "Update Order Status") |
| **"Send Email to Customer"** opens the custom email modal. The subject is pre-filled as `Regarding your Apex W (inv:160) |  |  | OK | wired; wording changed (old: "Send Email to Customer") |
| Nine status buttons: pending, processing, submitted, in_production, ready_to_pickup (shown as "Ready for Picku (inv:161) | app/[lang]/(site)/admin/orders/page.js:662 | app/[lang]/(site)/admin/orders/page.js:694 | OK |  |
| H3 "Shipping & Fulfillment". (inv:164) |  |  | OK | sub-detail; covered by its section item |
| **"Change Shipping Method" / "Cancel Change"**: only for SinaLite-eligible orders that aren't pickups (`P:1501 (inv:165) |  |  | OK |  |
| **Pickup banner**: shown when `isPickup`, or `fulfillmentMethod==="pickup"`, or ShipMethod contains "pickup".  (inv:166) | app/[lang]/(site)/admin/orders/page.js:44 | app/[lang]/(site)/admin/orders/page.js:23 | OK |  |
| **Assigned Shipping Method**: `shippingMethod` / `ShipMethod`, or "Standard Courier Shipping". Under it: (inv:167) | app/api/admin/orders/shipping-methods/route.js:83 | app/api/admin/orders/shipping-methods/route.js:83 | OK | wired; wording changed (old: "Assigned Shipping Method") |
| the class line: `shippingClassType` read as Apparel class / In-house print class / "SinaLite rate" / "Local ne (inv:168) | app/[lang]/(site)/admin/orders/apparel/[id]/page.js:335 | app/[lang]/(site)/admin/orders/apparel/[id]/page.js:407 | OK |  |
| the apparel surcharge note: "Includes $X for the apparel (print + apparel cart; apparel <apparelShippingAdminN (inv:169) | app/[lang]/(site)/admin/orders/apparel/[id]/page.js:341 | app/[lang]/(site)/admin/orders/apparel/[id]/page.js:413 | OK |  |
| the mixed-cart note: "Print shipping was paid on <shippingPaidOn>… this apparel ships separately: …" or "Shipp (inv:170) |  | app/[lang]/(site)/admin/orders/apparel/[id]/page.js:413 | OK | sub-detail; covered by its section item |
| **Customer Paid Shipping**: `originalShippingCharged`, or `totals.shipping` (`P:1589-1596`). (inv:171) | app/api/admin/orders/update-shipping/route.js:43 | app/api/admin/orders/update-shipping/route.js:43 | OK |  |
| **Admin Shipping Expense** warning: shown when `adminShippingExpense>0`. Text: "Actual cost ($actualShippingCo (inv:172) | app/api/admin/orders/update-shipping/route.js:69 | app/api/admin/orders/update-shipping/route.js:69 | OK |  |
| **Destination address**: name, addr 1 and 2, city, province, postal code, country, 📞 phone (`P:1623-1629`). D (inv:173) |  |  | OK |  |
| **`OrderShippingSection`** (§10): paid orders that aren't pickups. Its key is `<id>-in-house`, so it remounts  (inv:174) | app/[lang]/(site)/admin/orders/apparel/[id]/page.js:23 | app/[lang]/(site)/admin/orders/apparel/[id]/page.js:23 | OK |  |
| Name, "Qty: n" and `optionSummary`. (inv:178) | app/[lang]/(site)/account/page.js:1126 | app/[lang]/(site)/account/page.js:647 | OK |  |
| **Production Artwork Files** box, with a "Modified by Admin" badge when `artworkModifiedByAdmin`: (inv:179) | app/api/admin/orders/update-artwork/route.js:42 | app/api/admin/orders/update-artwork/route.js:42 | OK |  |
| **"Add / Replace File"** file input (`accept=ARTWORK_ACCEPT`, disabled during any upload). It calls `handleAdm (inv:180) | app/[lang]/(site)/admin/orders/page.js:36 | app/[lang]/(site)/admin/orders/_components/OrderItems.js:9 | OK | wired; wording changed (old: "Add / Replace File", ""Add / Replace File"") |
| Each file row shows a side chip (`side`, or front/back by position), the file name linking to `file.url` in a  (inv:181) | app/[lang]/(site)/admin/orders/page.js:288 | app/[lang]/(site)/admin/orders/proofs/page.js:35 | OK | wired; wording changed (old: "⚠️ Warning") |
| Per-file **"Replace"** input (§9 A8) and a **trash "Delete file"** button (confirm; §9 A9). (inv:182) |  |  | OK |  |
| Preflight issue list: "⚠️ <title>: <message>" (`P:1978-1993`). (inv:183) |  | app/[lang]/(site)/admin/orders/proofs/page.js:35 | OK | sub-detail; covered by its section item |
| With no files: "The customer ordered without artwork. Add their file above when they send it." (`P:1999-2001`) (inv:184) |  |  | OK | wired; wording changed (old: "The customer ordered without artwork. Add their file above when they send it.") |
| `UploadProgress compact` for the item being uploaded (percent, verifying, done, error, Cancel), plus a status  (inv:185) | app/[lang]/(site)/admin/orders/page.js:36 | app/[lang]/(site)/admin/orders/page.js:18 | OK |  |
| **"Inspect Item Digital Proof"** link: `item.reviewURL \|\| item.reviewFILE` (`P:2013-2025`). (inv:186) | app/api/admin/dashboard/route.js:27 | app/api/admin/dashboard/route.js:27 | OK | wired; wording changed (old: "Inspect Item Digital Proof") |
| **Apparel items** (`item.isApparel`): (inv:187) | app/api/admin/apparel/category-pages/route.js:7 | app/api/admin/apparel/category-pages/route.js:7 | OK |  |
| Colour (swatch and name), sizes `name: qty pcs` (only quantities above 0), print location (`P:2028-2055`). (inv:188) |  | app/api/admin/apparel/category-pages/route.js:7 | OK | sub-detail; covered by its section item |
| `AdminApparelMockupRender` (`P:2366-2441`): "Visual Placement Mockups & Specs" with "N Logo Attachment(s)". Ea (inv:189) | app/[lang]/(site)/admin/orders/page.js:37 | app/[lang]/(site)/admin/orders/_components/OrderItems.js:34 | OK | renamed ApparelMockupRender |
| `<OrderPricingBreakdown order showItems={false}>` (`P:2069-2071`). See §11. (inv:192) | app/[lang]/(site)/admin/orders/page.js:8 | app/[lang]/(site)/admin/orders/_components/OrderDetail.js:10 | OK |  |
| Opened from "Send Email to Customer" (§7.8). Title "Send Customer Email". The ✕ button closes it. (inv:197) |  |  | OK | wired; wording changed (old: "Send Email to Customer", "Send Customer Email") |
| Shows the recipient: `ShipEmail`, `shippingAddress.email`, `userEmail` or "Customer", "with the official Apex  (inv:198) | app/api/admin/orders/submit-sinalite/route.js:32 | app/api/admin/orders/submit-sinalite/route.js:32 | OK |  |
| Fields: **Subject Line** (input) and **Message Content** (textarea, 6 rows; newlines become paragraphs). (inv:199) |  |  | OK |  |
| Buttons: Cancel, and **"Preview & Send"**. The latter checks for an empty message (alert), then opens `NotifyC (inv:200) | app/[lang]/(site)/admin/orders/page.js:39 | app/[lang]/(site)/admin/orders/page.js:19 | OK | wired; wording changed (old: "Preview & Send", ""Preview & Send"") |
| The `sendingCustomEmail` and `customEmailStatus` states exist but are not set any more (left over). (inv:201) | app/[lang]/(site)/admin/orders/page.js:102 | app/[lang]/(site)/admin/orders/page.js:121 | OK |  |
| Opening it resets everything and calls **`GET /api/admin/orders/send-recovery-email?orderId&isPendingCollectio (inv:204) | app/[lang]/(site)/admin/orders/page.js:126 | app/[lang]/(site)/admin/orders/page.js:145 | OK |  |
| The top shows "Sending to: <email>", "Customer: name", "Checkout ID: #<id[0..10]>". (inv:205) |  | app/[lang]/(site)/admin/orders/page.js:145 | OK | sub-detail; covered by its section item |
| **Template chooser**: 🏷️ "% Discount" (`discount`), 🚚 "Free Shipping" (`free_shipping`), 💬 "Order Assistanc (inv:206) | app/api/admin/orders/send-recovery-email/route.js:4 | app/api/admin/orders/send-recovery-email/route.js:4 | OK |  |
| **"Promo code in the email"** select (hidden for support): options read `CODE · <promoText> · this customer on (inv:207) | app/[lang]/(site)/admin/orders/page.js:560 | app/[lang]/(site)/admin/orders/page.js:592 | OK |  |
| **Subject Line**: empty means the offer's own subject in the customer's language. (inv:208) |  |  | OK |  |
| **Optional Custom Note from Admin** (textarea): appended inside the branded body. (inv:209) |  |  | OK | wired; wording changed (old: "Optional Custom Note from Admin") |
| **"Preview & Send"** (label "Delivering..."): a non-support template without a code shows an inline error. Oth (inv:210) | app/[lang]/(site)/admin/orders/page.js:39 | app/[lang]/(site)/admin/orders/page.js:19 | OK | wired; wording changed (old: "Preview & Send", ""Preview & Send"") |
| Stage **ask** shows the question, with "No, don't email" and "Yes, preview email". (inv:213) |  |  | OK |  |
| Stage **preview** POSTs the same body with `preview:true` and shows "Building the email…". It then shows the T (inv:214) | components/admin/EmailFlow.js:93 | components/admin/EmailFlow.js:131 | OK |  |
| Stage **done** shows one of three results: (inv:215) |  |  | OK |  |
| "Local preview: the email was **not** sent… On the live site it goes to X" (`result.local`); (inv:216) |  |  | OK |  |
| "Email logged only (no email key on this server)" (`mock`); (inv:217) |  |  | OK |  |
| "Email sent to X". (inv:218) |  | components/admin/EmailFlow.js:131 | OK | sub-detail; covered by its section item |
| Errors show in a red alert box. ✕ closes. The dialog is `role="dialog"` with `aria-modal`. (inv:219) |  | components/admin/EmailFlow.js:131 | OK | sub-detail; covered by its section item |
| The page decides the start stage and question: `emailFlow` state and `openStatusEmail` (`P:113-114,141-153,235 (inv:220) | app/[lang]/(site)/admin/orders/page.js:117 | app/[lang]/(site)/admin/orders/page.js:136 | OK |  |
| Opening it copies the order address into `editAddress` (ShipAddr, ShipAddr2, ShipCity, ShipState (default ON), (inv:223) | app/[lang]/(site)/admin/orders/page.js:135 | app/[lang]/(site)/admin/orders/page.js:154 | OK |  |
| It calls `POST /api/admin/orders/shipping-methods {orderId}` (§9 A10). The heading reads "SinaLite Live Shippi (inv:224) | app/api/admin/orders/shipping-methods/route.js:44 | app/api/admin/orders/shipping-methods/route.js:44 | OK |  |
| Note: "…Customer will **not** receive an email… variances are tracked as admin expenses." (inv:225) |  |  | OK |  |
| Radio list of methods, showing service name, "Estimated Transit: N business days", `$price CAD`, and the diffe (inv:226) | app/api/admin/orders/shipping-methods/route.js:35 | app/api/admin/orders/shipping-methods/route.js:35 | OK |  |
| Loading shows "Loading shipping options..."; an error shows the server message. (inv:227) |  |  | OK |  |
| Buttons: Cancel, and **"Save Shipping Method"**, which calls `POST /api/admin/orders/update-shipping` (§9 A11) (inv:228) | app/api/admin/orders/update-shipping/route.js:6 | app/api/admin/orders/update-shipping/route.js:6 | OK |  |
| Opens when status → "shipped" on an order that isn't a pickup (`P:593-594`). (inv:231) |  |  | OK |  |
| Text: "The order is marked **Shipped**. Add the courier details…" (inv:232) |  |  | OK |  |
| Fields come from `ShipmentFields`: (inv:233) | components/admin/ApparelOrderActions.js:8 | components/admin/ApparelOrderActions.js:8 | OK |  |
| **Carrier** has a datalist of `CARRIERS` and defaults to UPS; (inv:234) |  |  | OK |  |
| **Tracking number / waybill**; (inv:235) |  |  | OK |  |
| **Carrier tracking link (URL)** fills itself in for UPS, Canada Post, Purolator, FedEx and DHL via `trackingLi (inv:236) | components/admin/EmailFlow.js:10 | components/admin/EmailFlow.js:11 | OK |  |
| "Skip for now" and **"Save details"** (disabled with no number and no URL). Save calls `POST /api/admin/orders (inv:237) | components/admin/ApparelOrderActions.js:82 | components/admin/ApparelOrderActions.js:72 | OK |  |
| SinaLite submit with missing artwork (inv:246) |  |  | OK | sub-detail; covered by its section item |
| In-House — "Route this order to In-House workshop production? - The order status will show 'Submitted' to the  (inv:247) |  |  | OK | sub-detail; covered by its section item |
| Delete abandoned — "Permanently delete abandoned checkout #<id8>? This action cannot be undone." (`P:518`) (inv:248) |  |  | OK | sub-detail; covered by its section item |
| Remove artwork file — "Are you sure you want to remove this artwork file?" (`P:378`) (inv:249) |  |  | OK |  |
| eShipper cancel / clear attempt / remove test (inv:250) | app/[lang]/(site)/admin/orders/page.js:699 | app/[lang]/(site)/admin/orders/page.js:731 | OK |  |
| Where this table says "LIVE", it means the live Firestore `orders` document is written even from `next dev` on (inv:256) | app/api/admin/orders/shipping-methods/route.js:1 | app/api/admin/orders/shipping-methods/route.js:1 | OK |  |
| A1 — Send recovery email (inv:260) | app/api/admin/orders/send-recovery-email/route.js:9 | app/api/admin/orders/send-recovery-email/route.js:9 | OK |  |
| A2 — Delete abandoned checkout (inv:261) | app/[lang]/(site)/admin/orders/page.js:11 | app/[lang]/(site)/admin/orders/page.js:3 | OK |  |
| A3 — Send Job to SinaLite (inv:262) | app/api/admin/orders/submit-sinalite/route.js:2 | app/api/admin/orders/submit-sinalite/route.js:2 | OK |  |
| A4 — Route In-House (inv:263) | app/[lang]/(site)/admin/orders/page.js:6 | app/[lang]/(site)/admin/orders/page.js:11 | OK |  |
| A5 — Approve proof (inv:264) | app/api/admin/orders/approve-proof/route.js:9 | app/api/admin/orders/approve-proof/route.js:9 | OK |  |
| A6 — Change status (nine buttons and "Mark Ready for Pickup") (inv:265) | app/[lang]/(site)/admin/orders/page.js:6 | app/[lang]/(site)/admin/orders/page.js:11 | OK |  |
| A7 — Add / replace artwork (per item) (inv:266) | app/[lang]/(site)/admin/orders/page.js:154 | app/[lang]/(site)/admin/orders/page.js:184 | OK |  |
| A8 — Replace a specific file (inv:267) | app/[lang]/(site)/admin/orders/page.js:265 | app/[lang]/(site)/admin/orders/page.js:295 | OK |  |
| A9 — Remove artwork file (inv:268) | app/api/admin/orders/update-artwork/route.js:37 | app/api/admin/orders/update-artwork/route.js:37 | OK |  |
| A10 — Load shipping methods (inv:269) | app/api/admin/orders/shipping-methods/route.js:3 | app/api/admin/orders/shipping-methods/route.js:3 | OK |  |
| A11 — Save shipping method (inv:270) | app/api/admin/orders/update-shipping/route.js:6 | app/api/admin/orders/update-shipping/route.js:6 | OK |  |
| A12 — Custom email (inv:271) | app/[lang]/(site)/admin/orders/page.js:152 | app/[lang]/(site)/admin/orders/page.js:182 | OK |  |
| A13 — Tracking saved (manual / Huuneh) (inv:272) | components/admin/ApparelOrderActions.js:82 | components/admin/ApparelOrderActions.js:72 | OK |  |
| A14 — Copy / open Stripe payment link (inv:273) | app/[lang]/(site)/admin/orders/page.js:1024 | lib/emails.js:409 | OK |  |
| A15 — Open proof / item proof / artwork / logo (inv:274) | app/[lang]/(site)/admin/orders/page.js:37 | app/[lang]/(site)/admin/orders/_components/OrderItems.js:10 | OK |  |
| Local-state patching after actions (`patchOrder`, `P:617-620`) keeps the list and the panel in step without a  (inv:276) | app/[lang]/(site)/admin/orders/page.js:167 | app/[lang]/(site)/admin/orders/page.js:197 | OK |  |
| Shown only for paid orders that aren't pickups (`P:1633`; the component also returns null for pickups, `:135`) (inv:280) |  |  | OK | sub-detail; covered by its section item |
| Header "Shipping", with a pill: "eShipper", "Huuneh · local courier" or "Manual tracking & link" (`:27-31,156- (inv:281) |  |  | OK |  |
| **Reason line** (`reasonText`, `:36-46`): (inv:282) | components/admin/OrderShippingSection.js:36 | components/admin/OrderShippingSection.js:34 | OK |  |
| override: "You chose this (automatic would be X)"; (inv:283) |  | components/admin/OrderShippingSection.js:34 | OK | sub-detail; covered by its section item |
| supplier: "SinaLite ships this order from its warehouse…"; (inv:284) |  | components/admin/OrderShippingSection.js:34 | OK | sub-detail; covered by its section item |
| unavailable: "eShipper details couldn't load…"; (inv:285) |  | components/admin/OrderShippingSection.js:34 | OK | sub-detail; covered by its section item |
| eshipper_paid: "The customer paid an eShipper rate at checkout."; (inv:286) |  |  | OK |  |
| local: "Inside the local courier's area, so Huuneh delivers it."; (inv:287) |  |  | OK |  |
| outside_local: "…ships with eShipper." (inv:288) |  | components/admin/OrderShippingSection.js:34 | OK | sub-detail; covered by its section item |
| Loading shows "Loading shipping…". If the GET fails and nothing loaded before, the section falls back to manua (inv:289) |  |  | OK |  |
| The **EshipperShipmentCard** is always mounted (embedded, compact). It loads the shipping type and shows any e (inv:290) |  |  | OK |  |
| **"Booked it on eShipper's site? Link it"** (`LinkHandMade`, `:83-114`): shown when type = eshipper and there  (inv:291) | components/admin/OrderShippingSection.js:83 | components/admin/OrderShippingSection.js:79 | OK |  |
| **Warning** when the type is not eshipper but an eShipper label is still active: "Cancel it there if it isn't  (inv:292) |  |  | OK |  |
| **Huuneh**: note "Book the delivery with Huuneh, then type its tracking…" (`HUUNEH_API=false`), and ManualTrac (inv:293) | app/api/admin/orders/eshipper-shipment/route.js:57 | app/api/admin/orders/eshipper-shipment/route.js:57 | OK |  |
| **Manual**: ManualTracking (`:181`). (inv:294) |  |  | OK |  |
| ManualTracking (`:49-80`) uses ShipmentFields. **"Save details"** saves and then asks about the email; **"Save (inv:295) |  |  | OK |  |
| **"Change shipping type"** (`:183-202`) opens a "Ship with" select: "Automatic (<auto label>)" plus eShipper,  (inv:296) | components/admin/EshipperShipmentCard.js:13 | components/admin/EshipperShipmentCard.js:13 | OK |  |
| **Charged** column, headed "This order (its share of the checkout)" for split parts: (inv:301) |  |  | OK |  |
| Subtotal; (inv:302) |  |  | OK | sub-detail; covered by its section item |
| Discount (code); (inv:303) |  |  | OK | sub-detail; covered by its section item |
| Shipping (method), with "· apparel shipping (note)" or "· apparel share of the cart's shipping" on the APPAREL (inv:304) |  |  | OK |  |
| each tax line (`orderTaxLines`: GST/PST/RST/QST/HST per province); (inv:305) | app/[lang]/(site)/account/page.js:7 | app/[lang]/(site)/account/page.js:8 | OK |  |
| "Total charged" or "This order total"; (inv:306) |  |  | OK |  |
| "Whole checkout paid" with SplitTag and `parentTotals.grandTotal`. (inv:307) | app/[lang]/(site)/admin/orders/page.js:1098 | app/[lang]/(site)/admin/orders/_components/OrderDetail.js:16 | OK |  |
| **Payment** column: (inv:308) |  |  | OK |  |
| Status Paid / Awaiting payment; (inv:309) |  | app/[lang]/(site)/admin/orders/_components/OrderDetail.js:16 | OK | sub-detail; covered by its section item |
| Method: "Test checkout (Stripe off)" for `mock_stripe`, else `paymentMethod`, else "Card via Stripe (test mode (inv:310) | components/admin/OrderPricingBreakdown.js:38 | components/admin/OrderPricingBreakdown.js:42 | OK |  |
| "Paid on" (`paidAt` or `confirmedAt`); (inv:311) | app/api/admin/tax-report/route.js:13 | app/api/admin/tax-report/route.js:13 | OK |  |
| Stripe session …last 14 characters, with the full id as tooltip; (inv:312) |  | app/api/admin/tax-report/route.js:13 | OK | sub-detail; covered by its section item |
| Stripe payment intent …last 14; (inv:313) |  | app/api/admin/tax-report/route.js:13 | OK | sub-detail; covered by its section item |
| **Shipping charged / spent (±diff)**, with `shippingSource` as tooltip; (inv:314) | components/admin/OrderPricingBreakdown.js:210 | components/admin/OrderPricingBreakdown.js:204 | OK |  |
| **Profit (before tax)**: shown unless the profit route returned 403. The text is "Working it out…", "$x · y%", (inv:315) |  |  | OK |  |
| Data: `GET /api/admin/orders/profit?orderId` (full admins only; reads the costs recorded at checkout or estima (inv:316) | components/admin/OrderPricingBreakdown.js:11 | components/admin/OrderPricingBreakdown.js:11 | OK |  |
| **"View full breakdown (costs, prices, profit, tax)"** button opens BreakdownModal. (inv:317) |  |  | OK | wired; wording changed (old: "View full breakdown (costs, prices, profit, tax)") |
| **BreakdownModal** (`:355-446`): (inv:319) |  |  | OK |  |
| Rendered through a portal to `document.body`. **Escape closes it**, clicking the backdrop closes it, and body  (inv:320) |  | components/admin/OrderPricingBreakdown.js:11 | OK | sub-detail; covered by its section item |
| Header: "Order breakdown · staff only", `orderCode \|\| id` · name, and SourceChips: "Costs: recorded at checkou (inv:321) | app/api/admin/apparel-orders/blanks-ordered/route.js:11 | app/api/admin/apparel-orders/blanks-ordered/route.js:11 | OK |  |
| KPI tiles: Charged (before tax), Our costs, Profit, Margin, Total charged (with tax). (inv:322) |  | app/api/admin/apparel-orders/blanks-ordered/route.js:11 | OK | sub-detail; covered by its section item |
| **ShippingCompare**: "Shipping · charged vs spent". Shows Charged to customer, We spent (or Unknown), "Gain /  (inv:323) |  |  | OK |  |
| **Cost, price and profit table** (`:154-255`): (inv:324) |  | app/api/admin/apparel-orders/blanks-ordered/route.js:11 | OK | sub-detail; covered by its section item |
| per line: name · qty · kind/method, then parts (Apparel blanks, DTF / Screen / Embroidery, Oversize, Setup (di (inv:325) |  | app/api/admin/apparel-orders/blanks-ordered/route.js:11 | OK | sub-detail; covered by its section item |
| Order block: Discount, Shipping (source), Card fee (note), and Total (before tax), marked "known costs only" w (inv:326) |  |  | OK |  |
| tax rows (base, federal + provincial parts) with "taxed in <province> (store pickup)", Total tax, and "Total c (inv:327) |  |  | OK |  |
| A 403 shows "Costs and profit are for full admins only." Unknown costs are listed, followed by a margin footno (inv:328) |  |  | OK |  |
| **Whole checkout** section for split orders: Subtotal, Discount, Shipping, parent tax lines, Customer paid, "S (inv:329) |  |  | OK |  |
| **Price breakdown** from `GET /api/admin/orders/charges?orderId` (sell prices only; checkout or estimate sourc (inv:330) | components/admin/OrderPricingBreakdown.js:12 | components/admin/OrderPricingBreakdown.js:12 | OK |  |
| per line: qty × unit (average), volume tier %, and parts from `CHARGE_PARTS` (rounding and priceChange are sho (inv:331) | components/admin/OrderPricingBreakdown.js:18 | components/admin/OrderPricingBreakdown.js:17 | OK |  |
| options, note; (inv:332) |  | components/admin/OrderPricingBreakdown.js:17 | OK | sub-detail; covered by its section item |
| **per-size table**: Size, Qty, Price/pc, Apparel/pc (+size upcharge), Printing/pc, Surcharge/pc, Line total; (inv:333) |  | components/admin/OrderPricingBreakdown.js:17 | OK | sub-detail; covered by its section item |
| subtotal and total differences. (inv:334) |  | components/admin/OrderPricingBreakdown.js:17 | OK | sub-detail; covered by its section item |
| The Settings switch "Show cost & profit breakdown on orders" is applied on the server (eShipper `costsHidden`  (inv:335) | components/admin/EshipperShipmentCard.js:26 | components/admin/EshipperShipmentCard.js:26 | OK |  |
| **SplitTag** is exported and used in the list rows, the split box, the apparel list and the modal (`:46-59`). (inv:337) |  |  | OK |  |
| **Load:** `GET /api/admin/orders/eshipper-shipment?orderId` (`:385-405`). The response feeds: (inv:341) | components/admin/EshipperShipmentCard.js:13 | components/admin/EshipperShipmentCard.js:13 | OK |  |
| `onOverlay`: on this computer, the locally kept status and tracking are laid over the shown order (`P:623-629` (inv:342) | app/[lang]/(site)/admin/orders/apparel/[id]/page.js:358 | app/[lang]/(site)/admin/orders/apparel/[id]/page.js:430 | OK |  |
| `onInfo`: the shipping type for the section. (inv:343) | components/admin/EshipperShipmentCard.js:360 | components/admin/EshipperShipmentCard.js:368 | OK |  |
| Loading shows "Loading eShipper shipment…"; an error shows "eShipper shipment" with the error. When the order  (inv:345) |  |  | OK |  |
| **Auto delivery check:** when `trackingDue` (a real label not checked for 2 hours), opening the order fires `P (inv:347) | app/api/admin/orders/eshipper-shipment/route.js:133 | app/api/admin/orders/eshipper-shipment/route.js:133 | OK |  |
| **Header:** "eShipper shipment" with a **LIVE LABELS / TEST MODE** badge (`data.liveLabels`, from Settings → I (inv:349) | app/api/admin/orders/eshipper-shipment/route.js:132 | app/api/admin/orders/eshipper-shipment/route.js:132 | OK |  |
| "one label covers every part… kept on <labelOrderCode>" (`sharedWith`); (inv:352) | app/api/admin/orders/eshipper-shipment/route.js:127 | app/api/admin/orders/eshipper-shipment/route.js:127 | OK |  |
| "the boxes below include every part you ship yourself (labels)". (inv:353) |  | app/api/admin/orders/eshipper-shipment/route.js:127 | OK | sub-detail; covered by its section item |
| **Before a label exists** (`:610-743`): (inv:355) |  | app/api/admin/orders/eshipper-shipment/route.js:127 | OK | sub-detail; covered by its section item |
| "Customer paid $X for shipping · <name> (eShipper rate, N days)", or "(not an eShipper rate: pick a service be (inv:356) |  |  | OK |  |
| "To:" the ship-to address. (inv:357) |  | app/api/admin/orders/eshipper-shipment/route.js:127 | OK | sub-detail; covered by its section item |
| **Boxes table**, editable: Count (1-32), L, W, H in inches (1-108, step 0.1) and lb each (0.1-150). There is a (inv:358) |  |  | OK |  |
| **Delivery address** radio, Residential (default) or Business. Changing it re-checks prices immediately if pri (inv:359) |  |  | OK |  |
| **Insurance** radio: No insurance, eShipper insurance or Carrier insurance, with "Value to insure (CAD, whole  (inv:360) |  |  | OK |  |
| **Pickup**: Date, Ready at, Closes at, Location (select from `limits.locations`, default FrontDoor) and Instru (inv:361) | app/api/admin/orders/eshipper-shipment/route.js:168 | app/api/admin/orders/eshipper-shipment/route.js:168 | OK |  |
| Notes: (inv:362) |  | app/api/admin/orders/eshipper-shipment/route.js:168 | OK | sub-detail; covered by its section item |
| "Live eShipper labels is off… only makes a test record"; (inv:363) |  | app/api/admin/orders/eshipper-shipment/route.js:168 | OK | sub-detail; covered by its section item |
| "No eShipper login is set… prices can't be checked" (`!configured`); (inv:364) |  | app/api/admin/orders/eshipper-shipment/route.js:168 | OK | sub-detail; covered by its section item |
| `shipToProblem`, which blocks the buttons. (inv:365) | app/api/admin/orders/eshipper-shipment/route.js:57 | app/api/admin/orders/eshipper-shipment/route.js:57 | OK |  |
| **Any edit to boxes, pickup or insurance clears the prices** (`edited()`, `:442`). (inv:366) | app/api/admin/merchant/listing/route.js:101 | app/api/admin/merchant/listing/route.js:101 | OK |  |
| **"Check live prices"** (or "Check prices again") calls `POST {action:"preview", boxes, pickup, residential, i (inv:367) | app/api/admin/orders/eshipper-shipment/route.js:11 | app/api/admin/orders/eshipper-shipment/route.js:11 | OK |  |
| **Service picker** radio list: name, transit days, a "customer paid for this" tag, the price or "price not che (inv:368) |  |  | OK |  |
| **Profit line**: "Customer paid $X · this label costs you $Y · $Z left over / short". Hidden when `showCostPro (inv:369) | app/api/admin/orders/eshipper-shipment/route.js:133 | app/api/admin/orders/eshipper-shipment/route.js:133 | OK |  |
| **"Generate Label"** opens the ConfirmDialog. (inv:370) |  |  | OK |  |
| **ConfirmDialog** (`:311-353`). Clicking the backdrop closes it when it isn't busy. (inv:372) |  |  | OK |  |
| LIVE: "Create a real shipping label?…eShipper will charge your account ($), and books a pickup on <date/time>" (inv:373) |  | app/api/admin/orders/eshipper-shipment/route.js:133 | OK | sub-detail; covered by its section item |
| TEST: "nothing is sent…". (inv:374) |  | app/api/admin/orders/eshipper-shipment/route.js:133 | OK | sub-detail; covered by its section item |
| It shows Delivery address and Insurance "(as priced)", any quote error, and a "**Exactly what will be sent to  (inv:375) |  |  | OK |  |
| Buttons: Back, and **"Create label and book pickup"** (red, live) or "Make test label". (inv:376) |  |  | OK |  |
| **Create** calls `POST {action:"create", boxes, pickup, residential, insurance, serviceId, quoteToken, expectL (inv:378) | app/api/admin/orders/eshipper-shipment/route.js:13 | app/api/admin/orders/eshipper-shipment/route.js:13 | OK |  |
| A 409 `reviewAgain` (price moved, service gone, boxes changed, live switch flipped) closes the dialog and asks (inv:379) | app/api/admin/orders/eshipper-shipment/route.js:16 | app/api/admin/orders/eshipper-shipment/route.js:16 | OK |  |
| A real label moves the order to Shipped and saves its tracking. The page then asks whether to email the custom (inv:380) |  | app/api/admin/orders/eshipper-shipment/route.js:16 | OK | sub-detail; covered by its section item |
| A test label leaves the status unchanged. (inv:381) |  | app/api/admin/orders/eshipper-shipment/route.js:16 | OK | sub-detail; covered by its section item |
| **After a label exists** (`ShipmentDetails`, `:168-259`): (inv:383) | app/api/admin/orders/eshipper-shipment/route.js:51 | app/api/admin/orders/eshipper-shipment/route.js:51 | OK |  |
| A test-mode banner. (inv:384) |  | app/api/admin/orders/eshipper-shipment/route.js:51 | OK | sub-detail; covered by its section item |
| Carrier · service · eShipper order number; tracking numbers per package; a "Track" link. (inv:385) |  |  | OK |  |
| **DeliveryLine**: "Delivery: <stage> · last event (time) · checked …" and **"Check delivery now"** (`check-tra (inv:386) |  |  | OK |  |
| Pickup confirmation, or "no confirmation number…", plus the requested pickup window. (inv:387) |  | app/api/admin/orders/eshipper-shipment/route.js:51 | OK | sub-detail; covered by its section item |
| Charged/Price; Delivery address Residential/Business; Insurance. (inv:388) |  | app/api/admin/orders/eshipper-shipment/route.js:51 | OK | sub-detail; covered by its section item |
| **BillingDetails** (real labels only, `:93-166`): (inv:389) |  |  | OK |  |
| Not checked yet, Not found, or Not invoiced; (inv:390) |  | app/api/admin/orders/eshipper-shipment/route.js:51 | OK | sub-detail; covered by its section item |
| "Charged at creation $A → billed $B (±adjustment)… both before tax (basis)"; (inv:391) |  | app/api/admin/orders/eshipper-shipment/route.js:51 | OK | sub-detail; covered by its section item |
| "Check this invoice by hand" with reasons and the difference if tax was included; (inv:392) |  |  | OK |  |
| "invoices missing since"; (inv:393) |  | app/api/admin/orders/eshipper-shipment/route.js:51 | OK | sub-detail; covered by its section item |
| adjustment lines (name, amount, reason, invoice #); (inv:394) |  | app/api/admin/orders/eshipper-shipment/route.js:51 | OK | sub-detail; covered by its section item |
| "Invoice lines (as eShipper sent them)" `<details>`; (inv:395) |  |  | OK |  |
| billing-history changes; (inv:396) |  | app/api/admin/orders/eshipper-shipment/route.js:51 | OK | sub-detail; covered by its section item |
| when costs are hidden, only the status plus "Amounts hidden (Settings → Show cost & profit breakdown on orders (inv:397) |  | app/api/admin/orders/eshipper-shipment/route.js:51 | OK | sub-detail; covered by its section item |
| last-error line; (inv:398) |  | app/api/admin/orders/eshipper-shipment/route.js:51 | OK | sub-detail; covered by its section item |
| **"Check for adjustments"** (`check-billing`, read only, at most once every 5 minutes). (inv:399) |  |  | OK |  |
| Boxes summary, and "Made <date> by <admin> · message". (inv:400) |  | app/api/admin/orders/eshipper-shipment/route.js:51 | OK | sub-detail; covered by its section item |
| **"View label"**, which opens a tab on the click, fetches the label through `adminFetch` and loads it as a blo (inv:401) | components/admin/EshipperShipmentCard.js:29 | components/admin/EshipperShipmentCard.js:29 | OK |  |
| **"Cancel shipment"** (or "Remove test shipment") asks to confirm, then calls `POST {action:"cancel"}`. A real (inv:402) |  |  | OK |  |
| **Outcome unknown** state (`:187-217`): (inv:404) |  |  | OK |  |
| Warning text. (inv:405) |  | components/admin/EshipperShipmentCard.js:29 | OK | sub-detail; covered by its section item |
| "Found it in eShipper? Link it here": the eShipper order number and **"Link shipment"** (`action:"link"`). (inv:406) |  |  | OK |  |
| **"I checked eShipper: clear this attempt"** (cancel, with a confirm). (inv:407) |  |  | OK |  |
| "Cancelled (n)" `<details>` history: test or eShipper, id, tracking, made and cancelled times, and who cancell (inv:410) |  | components/admin/EshipperShipmentCard.js:29 | OK | sub-detail; covered by its section item |
| "On this computer: shipment records are saved here only (the live order is not changed)." (`data.local`). (inv:411) |  |  | OK |  |
| Server-side concurrency lock (`withLock`). The shipping type override and shipment records are stored by `lib/ (inv:412) | app/api/admin/orders/eshipper-shipment/route.js:221 | app/api/admin/orders/eshipper-shipment/route.js:221 | OK |  |
| Gets `paidOrders` from the page, so there is a single Firestore read (`P:822-823`). (inv:416) | app/[lang]/(site)/account/page.js:389 | app/[lang]/(site)/account/page.js:406 | OK |  |
| Tabs: Active, Completed, All, each with a count (closed = completed, delivered or cancelled) (`:54-75`). Tabs  (inv:417) |  | app/[lang]/(site)/account/page.js:406 | OK | sub-detail; covered by its section item |
| **Search** ("Search code, customer, garment…") matches the AWM code, id, name, email, phone and garment summar (inv:418) |  |  | OK | wired; wording changed (old: "Search code, customer, garment…") |
| Columns: (inv:419) |  | app/[lang]/(site)/account/page.js:406 | OK | sub-detail; covered by its section item |
| Order: `orderCodeOf` (AWM-…), date, SplitTag; (inv:420) | app/api/admin/apparel-orders/blanks-ordered/route.js:11 | app/api/admin/apparel-orders/blanks-ordered/route.js:11 | OK |  |
| Customer: name and email; (inv:421) |  | app/api/admin/apparel-orders/blanks-ordered/route.js:11 | OK | sub-detail; covered by its section item |
| Garments: total pcs and a summary with tooltip; (inv:422) |  | app/api/admin/apparel-orders/blanks-ordered/route.js:11 | OK | sub-detail; covered by its section item |
| Delivery: Pickup or the shipping method, plus "Blanks ordered" or "Blanks ordered (by hand)" (with tooltip); (inv:423) |  |  | OK |  |
| Status: `ApparelStatusPill`; (inv:424) | app/[lang]/(site)/admin/orders/apparel/[id]/page.js:20 | app/[lang]/(site)/admin/orders/apparel/[id]/page.js:22 | OK |  |
| **View**, a Link to `/admin/orders/apparel/<id>`. (inv:425) | app/[lang]/(site)/admin/orders/page.js:52 | app/[lang]/(site)/admin/orders/page.js:71 | OK |  |
| Sorted newest first. (inv:426) |  | app/[lang]/(site)/admin/orders/page.js:71 | OK | sub-detail; covered by its section item |
| `GET /api/admin/apparel-orders/blanks-ordered` returns the "Blanks Ordered" marks kept on this computer, which (inv:427) | app/[lang]/(site)/admin/orders/apparel/[id]/page.js:115 | app/[lang]/(site)/admin/needs-action/page.js:78 | OK |  |
| States: loading ("Loading orders…"); empty: "No apparel orders match your search.", "No active apparel orders. (inv:428) |  |  | OK |  |
| Suspense fallback "Loading order dashboard..."; the layout's "Verifying Apex Administrator Permissions..." scr (inv:432) |  |  | OK | wired; wording changed (old: "Verifying Apex Administrator Permissions...") |
| List loading and empty (§6). Per-collection fetch errors go to the console only, with no visible message (`P:5 (inv:433) |  |  | OK | sub-detail; covered by its section item |
| Recovery promos loading, error and none (§8.2). Shipping-method loading and error (§8.4). Upload progress, err (inv:434) |  |  | OK | sub-detail; covered by its section item |
| Profit: "Working it out…", "Unavailable", hidden on 403. Breakdown: "Working out the costs…", "Costs and profi (inv:435) |  |  | OK |  |
| eShipper: loading, error, not eligible (null), no login, test mode, ship-to problem, quote error, outcome unkn (inv:436) |  |  | OK | sub-detail; covered by its section item |
| OrderShippingSection: "Loading shipping…", and the fallback to manual on a load error. (inv:437) |  |  | OK |  |
| NotifyCustomerDialog: "Building the email…", error box, no recipient (Send disabled), and the local / mock / s (inv:438) |  |  | OK |  |
| Busy labels: "Submitting...", "Deleting...", "Delivering...", "Uploading...", spinners on Approve and Save. (inv:439) |  |  | OK |  |
| Keyboard: (inv:443) |  |  | OK | sub-detail; covered by its section item |
| **Escape** closes the BreakdownModal (`OrderPricingBreakdown.js:357-363`); (inv:444) | app/[lang]/(site)/admin/orders/apparel/[id]/page.js:24 | app/[lang]/(site)/admin/orders/apparel/[id]/page.js:24 | OK |  |
| Escape also closes the admin nav drawer (layout); (inv:445) |  | app/[lang]/(site)/admin/orders/apparel/[id]/page.js:24 | OK | sub-detail; covered by its section item |
| nothing else on this page has a shortcut; (inv:446) |  | app/[lang]/(site)/admin/orders/apparel/[id]/page.js:24 | OK | sub-detail; covered by its section item |
| dialogs don't trap focus. (inv:447) |  | app/[lang]/(site)/admin/orders/apparel/[id]/page.js:24 | OK | sub-detail; covered by its section item |
| Auto-refresh: none on the page. The only automatic call is the eShipper delivery check when an order opens (§1 (inv:448) |  | app/[lang]/(site)/admin/orders/apparel/[id]/page.js:24 | OK | sub-detail; covered by its section item |
| Local behaviours (easy to break): (inv:449) |  | app/[lang]/(site)/admin/orders/apparel/[id]/page.js:24 | OK | sub-detail; covered by its section item |
| `NEXT_PUBLIC_APEX_LOCAL_PREVIEW==="1"`: status-button changes are **not** written to Firestore, and the "ask"  (inv:450) | app/[lang]/(site)/admin/orders/page.js:43 | app/[lang]/(site)/admin/orders/page.js:33 | OK |  |
| in `next dev` (not preview), status changes and In-House **do write LIVE**; (inv:451) |  | app/[lang]/(site)/admin/orders/page.js:33 | OK | sub-detail; covered by its section item |
| emails are never sent under `APEX_LOCAL_PREVIEW=1` (logged only; the dialog shows "Local preview: the email wa (inv:452) | app/[lang]/(site)/admin/orders/page.js:43 | app/[lang]/(site)/admin/orders/page.js:33 | OK |  |
| **Careful: in `next dev` the server does send real emails.** The page warns about this in the tracking and lab (inv:453) |  |  | OK |  |
| tracking, eShipper shipments, shipping type and Blanks Ordered go to local files on this computer (`d.local`), (inv:454) |  |  | OK |  |
| the recovery-email stamp is skipped only under `APEX_LOCAL_PREVIEW`; (inv:455) | app/[lang]/(site)/admin/orders/page.js:43 | app/[lang]/(site)/admin/orders/page.js:33 | OK |  |
| SinaLite submit, proof approve, update-artwork, update-shipping and delete-abandoned have **no local guard**:  (inv:456) |  | app/[lang]/(site)/admin/orders/page.js:33 | OK | sub-detail; covered by its section item |
| The `?order=<id>` deep link, with pushState and popstate Back handling, the **apparel redirect** to `/admin/or (inv:460) | app/[lang]/(site)/admin/orders/page.js:52 | app/[lang]/(site)/admin/orders/page.js:71 | OK |  |
| **Old tab aliases** (`proofs`→`sinalite`, `all`/`unsubmitted`→`pending`) and `days=N` on Abandoned. Dashboard  (inv:461) | lib/admin-dashboard.js:6 | lib/admin-dashboard.js:6 | OK |  |
| **Missing-artwork confirm** on SinaLite submit (409 `artwork_missing` → confirm → `allowMissingArtwork:true`)  (inv:462) | app/api/admin/orders/submit-sinalite/route.js:74 | app/api/admin/orders/submit-sinalite/route.js:74 | OK |  |
| The **SinaLite-eligibility rule** that decides whether Dispatch Options and Change Shipping Method appear (`P: (inv:463) |  | app/api/admin/orders/submit-sinalite/route.js:74 | OK | sub-detail; covered by its section item |
| **Proof URL fallback chain** (six fields, order level then item level) and the per-item "Inspect Item Digital  (inv:464) |  |  | OK | wired; wording changed (old: "Inspect Item Digital Proof") |
| **"Shipped" opens ShipmentDetailsDialog**, but pickups go straight to the email ask (`P:593-596`). (inv:465) |  |  | OK |  |
| **Every customer email goes ask → preview (server-built, sandboxed iframe, HTML/text toggle) → send**. Nothing (inv:466) |  | app/api/admin/orders/submit-sinalite/route.js:74 | OK | sub-detail; covered by its section item |
| The **change-shipping flow never changes the customer's total**: it records `originalShippingCharged`, `actual (inv:467) | app/[lang]/(site)/admin/orders/page.js:135 | app/api/admin/orders/update-shipping/route.js:43 | OK |  |
| **Admin-only cost data**: the Profit row, Shipping charged/spent, the full breakdown modal (cost/price/profit, (inv:468) |  | app/api/admin/orders/update-shipping/route.js:43 | OK | sub-detail; covered by its section item |
| **eShipper safety**: TEST MODE / LIVE badge, prices cleared on any edit, Residential default with automatic re (inv:469) |  |  | OK |  |
| **Split-cart behaviour**: SplitTag, sibling buttons (an apparel sibling opens in this panel), the parent total (inv:470) | app/[lang]/(site)/admin/orders/apparel/[id]/page.js:341 | app/[lang]/(site)/admin/orders/apparel/[id]/page.js:413 | OK |  |
| **Recovery email** offers only real promo codes (customer-specific, expiry shown), defaults to the customer's- (inv:471) |  |  | OK |  |
| **Artwork tools per item**: add (front, back, side_N), replace per file, remove per file, the "(Admin)" and "M (inv:472) |  |  | OK |  |
| **Apparel mockup renderer** with X/Y placement percentages and the signed "Download Raw <SIDE> Logo". (inv:473) |  | app/[lang]/(site)/admin/orders/apparel/[id]/page.js:413 | OK | sub-detail; covered by its section item |
| **Stripe pay-link** open and copy on abandoned checkouts, and the "Recovery email sent on…" stamp. (inv:474) |  | app/[lang]/(site)/admin/orders/apparel/[id]/page.js:413 | OK | sub-detail; covered by its section item |
| The **cross-kind chip** ("N open apparel orders → Apparel Orders") and the tab counts. (inv:475) |  | app/[lang]/(site)/admin/orders/apparel/[id]/page.js:413 | OK | sub-detail; covered by its section item |
| Phone layout through `data-label` cells and the `.orders-page-mode` CSS. (inv:476) |  | app/[lang]/(site)/admin/orders/apparel/[id]/page.js:413 | OK | sub-detail; covered by its section item |
| Pages and views: 1 route (`/admin/orders`) with 3 views (Print, Apparel list, Abandoned) and 1 detail panel (t (inv:480) | app/api/admin/orders/shipping-methods/route.js:44 | app/api/admin/orders/shipping-methods/route.js:44 | INFO | summary/scope text, not a feature |
| Tabs: 4 print tabs, 3 apparel tabs, the 2 Email/Plain text preview tabs. 0 tabs on Abandoned. (inv:481) |  |  | INFO | summary/scope text, not a feature |
| Modals and dialogs: 7. They are the custom email, recovery, NotifyCustomer, ShipmentDetails, BreakdownModal an (inv:482) |  |  | INFO | summary/scope text, not a feature |
| Distinct actions and buttons: about 60. On the page there are about 30, among them 9 status buttons. OrderShip (inv:483) |  |  | INFO | summary/scope text, not a feature |
| Editable inputs and settings: (inv:484) |  |  | INFO | summary/scope text, not a feature |
| the shipping-method radio; (inv:485) |  |  | INFO | summary/scope text, not a feature |
| custom email subject and body; (inv:486) |  |  | INFO | summary/scope text, not a feature |
| recovery template, promo, subject and note; (inv:487) |  |  | INFO | summary/scope text, not a feature |
| three artwork file inputs; (inv:488) |  |  | INFO | summary/scope text, not a feature |
| carrier, tracking number and URL; (inv:489) |  |  | INFO | summary/scope text, not a feature |
| shipping-type select; (inv:490) |  |  | INFO | summary/scope text, not a feature |
| eShipper boxes (5 fields per row), Residential/Business, insurance type and value, pickup (5 fields), service  (inv:491) |  |  | INFO | summary/scope text, not a feature |
| the eShipper order number to link. (inv:492) |  |  | INFO | summary/scope text, not a feature |
| API routes used: 16. They are `orders/send-recovery-email` (GET and POST), `delete-abandoned`, `submit-sinalit (inv:493) | app/api/admin/orders/charges/route.js:2 | app/api/admin/orders/charges/route.js:2 | INFO | summary/scope text, not a feature |
| **print-products.md** | | | | |
| Scope: `/admin/products`, `/admin/products/new`, `/admin/products/[id]`, `/admin/categories`, `/admin/pricing` (inv:3) | app/[lang]/(site)/admin/layout.js:154 | lib/admin-nav.js:22 | INFO | summary/scope text, not a feature |
| Paths are relative to the repo root. `P` = `app/[lang]/(site)/admin`. Line numbers are from the current workin (inv:7) |  |  | INFO | summary/scope text, not a feature |
| Route prefix — All pages sit under `app/[lang]/(site)/admin/...`, so they are reachable as `/admin/...` and wi (inv:17) | app/[lang]/(site)/admin/layout.js:5 | components/admin/shell/AdminShell.js:15 | OK |  |
| Who can open — **Admins only.** `useAuth().isAdmin` (custom claim). Limited staff (`staffAreas`) may only open (inv:18) | app/[lang]/(site)/admin/layout.js:3 | components/admin/shell/AdminShell.js:14 | OK |  |
| Not signed in — Sent to `/account/login`. (inv:19) | app/[lang]/(site)/account/forgot/page.js:169 | app/[lang]/(site)/account/forgot/page.js:169 | OK |  |
| Loading state — Full-screen "Verifying Apex Administrator Permissions..." with a spinner, plus `P/loading.js`  (inv:20) | app/[lang]/(site)/admin/loading.js:2 | components/admin/shell/AdminShell.js:284 | OK | loading text reworded; SkeletonPage for route loading |
| Access denied state — Shield icon, "Access Denied", plus **Go to Account** and **Sign Out** buttons. (inv:21) |  |  | OK | wired; wording changed (old: "Go to Account") |
| Server-side gate — Every `/api/admin/*` route here calls `requireAdmin(req)`. Client Firestore writes rely on  (inv:22) | app/api/admin/orders/shipping-methods/route.js:1 | app/api/admin/orders/shipping-methods/route.js:1 | OK |  |
| Auth header — `adminFetch()` adds `Authorization: Bearer <Firebase ID token>` to `/api/admin/*` calls. (inv:23) | app/[lang]/(site)/admin/apparel/categories/page.js:10 | app/[lang]/(site)/admin/apparel/categories/page.js:10 | OK |  |
| Sidebar deep links (in scope) (inv:24) | app/[lang]/(site)/admin/layout.js:154 | lib/admin-nav.js:22 | OK |  |
| Active-link logic — `AdminNavList` highlights by `?type=` (products), `?tab=` (pricing, categories) and the ex (inv:25) | app/[lang]/(site)/admin/layout.js:8 | lib/admin-nav.js:115 (navStateFor) | OK | ?type/?tab matching in lib/admin-nav.js |
| Top bar — **+ Add Product** button (admins only) goes to `/admin/products/new`. A "Search catalog, products, S (inv:26) | app/[lang]/(site)/admin/layout.js:166 | app/[lang]/(site)/admin/page.js:137 | OK | wired; wording changed (old: "Search catalog, products, SKUs, or orders...", "System Operational") |
| Phone tables — A MutationObserver adds `data-label` from `thead th` to every `td` so that CSS can show rows as (inv:27) |  | app/[lang]/(site)/admin/page.js:137 | OK | sub-detail; covered by its section item |
| Mobile drawer — Escape closes the nav drawer. (inv:28) |  | app/[lang]/(site)/admin/page.js:137 | OK | sub-detail; covered by its section item |
| Inbound deep links — `SyncOverview` (dashboard and sync): `/admin/products?type=synced`, `/admin/products?atte (inv:29) | components/admin/SyncOverview.js:44 | components/admin/SyncOverview.js:10 | OK |  |
| File: `P/products/page.js` (1422 lines). Client component wrapped in `Suspense`, with the fallback "Loading ca (inv:35) |  |  | OK | wired; wording changed (old: "Loading catalog interface...") |
| `?type=synced\ — custom\ (inv:40) | app/[lang]/(site)/admin/layout.js:161 | app/[lang]/(site)/admin/products/page.js:87 | OK |  |
| `?attention=true` — Turns the **Needs Attention** filter on at first load. Deep-linked from SyncOverview. (inv:41) | app/api/admin/apparel/category-pages/route.js:39 | app/api/admin/apparel/category-pages/route.js:39 | OK |  |
| Reads all of `categories` and all of `products` from the client Firestore (`getDocs`), then sorts by `name \\|\ (inv:44) | app/[lang]/(site)/admin/apparel/[id]/page.js:6 | app/[lang]/(site)/admin/categories/page.js:6 | OK |  |
| `fetchProducts()` reloads both after an import (`:120-151,489`). (inv:45) | app/[lang]/(site)/admin/products/page.js:120 | app/[lang]/(site)/admin/products/page.js:123 | OK |  |
| Loading state: "Loading products catalog..." (`:699-702`). Load errors only go to `console.error`; there is no (inv:46) |  |  | OK |  |
| Eyebrow "Store Catalog Management". The H1 and subtitle change per tab: "Synced Catalog (API)", "Custom In-Hou (inv:49) |  |  | OK | wired; wording changed (old: "Store Catalog Management") |
| **+ Add Custom Product** links to `/admin/products/new` (`:525-527`). (inv:50) | app/[lang]/(site)/admin/layout.js:166 | app/[lang]/(site)/admin/page.js:137 | OK |  |
| **Export** downloads `apex-products-export-YYYY-MM-DD.json`: **every product** (not just the filtered or tab l (inv:51) |  |  | OK |  |
| **Advanced Import** opens the import modal (§1.7). **Hidden on the Custom tab** (`:531-539`). (inv:52) |  |  | OK |  |
| Synced API Products — `!isCustom` (inv:57) | app/[lang]/(site)/admin/products/page.js:213 | app/[lang]/(site)/admin/products/page.js:216 | OK |  |
| Custom In-House Products — `isCustom === true` (inv:58) | app/[lang]/(site)/admin/products/page.js:213 | app/[lang]/(site)/admin/products/page.js:216 | OK |  |
| All Products — none (inv:59) | app/[lang]/(site)/admin/products/page.js:215 | app/[lang]/(site)/admin/products/page.js:218 | OK |  |
| **Search box**: case-insensitive match on name (or `sinalite.name`), SKU (or `sinalite.sku`), `shortDescriptio (inv:62) | app/api/admin/ss/products/route.js:16 | app/api/admin/ss/products/route.js:16 | OK |  |
| **Category select**: "All Categories" plus every category. It matches `categoryOverride \\|\\| categoryId \\|\\| s (inv:63) | app/api/admin/ss/products/route.js:33 | app/api/admin/ss/products/route.js:33 | OK |  |
| **Needs Attention toggle button**: shows only products where `needsAttention` is set (`:234,683-695`). (inv:64) | app/api/admin/operations/route.js:36 | app/api/admin/operations/route.js:36 | OK |  |
| No sort controls (always by name) and no pagination. (inv:65) |  | app/api/admin/operations/route.js:36 | OK | sub-detail; covered by its section item |
| Common: **PRODUCT INFO**, **VISIBILITY**, **ACTIONS** (`:724,747-748`). (inv:68) |  |  | OK |  |
| PRODUCT INFO: the display title; a **"Custom Title"** chip when a synced product's `name` differs from `sinali (inv:69) |  |  | OK |  |
| Custom tab: **CUSTOM OPTIONS** ("N Option Groups" plus a chip per group with its choice count, or "Base pricin (inv:70) | app/api/admin/merchant/listing/route.js:13 | app/api/admin/merchant/listing/route.js:13 | OK |  |
| Synced tab: **DESCRIPTIONS** (Short and Long previews, one line each), **CATEGORY**, **STARTING PRICE** (`star (inv:71) | app/[lang]/(site)/admin/products/page.js:110 | app/[lang]/(site)/admin/products/page.js:113 | OK |  |
| All tab: **TYPE** badge ("Custom In-House" or "SinaLite Synced"), **CATEGORY**, **STARTING PRICE**, and **STAT (inv:72) |  |  | OK |  |
| Category label resolution: category name by `categoryId`, then `categoryOverride`, then `sinalite.category`, t (inv:73) | app/api/admin/ss/products/route.js:33 | app/api/admin/ss/products/route.js:33 | OK |  |
| **Visibility toggle** (Visible/Hidden): `updateDoc(products/{id}, {isVisible: !current})`. **Writes LIVE**, in (inv:74) | app/[lang]/(site)/admin/apparel/page.js:5 | app/[lang]/(site)/admin/apparel/page.js:5 | OK | wired; wording changed (old: "Visibility toggle") |
| **Edit** links to `/admin/products/{id}` (`:1052-1058`). (inv:75) | app/[lang]/(site)/admin/layout.js:161 | app/api/admin/search/route.js:32 | OK |  |
| **Delete** (trash icon, **custom products only**): a browser `confirm()`, then `deleteDoc(products/{id})`. **P (inv:76) | app/[lang]/(site)/admin/apparel/page.js:5 | app/[lang]/(site)/admin/apparel/page.js:5 | OK |  |
| Empty state: "No {tab} products found." On the Custom tab it shows "You haven't created any custom in-house pr (inv:77) |  |  | OK |  |
| Overlay with an X to close (`:1089-1131`). The stepper shows 3 labels: Upload File, Key & Mapping, Preview & R (inv:80) |  |  | OK | sub-detail; covered by its section item |
| **Upload**: file input for `.csv,.json` (click or drop). CSV goes through the local `parseCSV` (handles quotes (inv:81) | app/[lang]/(site)/admin/products/page.js:11 | app/[lang]/(site)/admin/products/page.js:13 | OK |  |
| **Auto-mapping** by normalised header name. id: id, productid. sku: sku, skucode, productsku. name: name, prod (inv:82) |  |  | OK |  |
| **Key & Mapping**: a file summary (name and row count) with a **Change File** link. **Target System Key Field* (inv:83) | app/[lang]/(site)/admin/products/page.js:100 | app/[lang]/(site)/admin/products/page.js:103 | OK |  |
| **Preview & Run**: the first 3 rows (key, name, image thumbnail with URL, short and long descriptions, price;  (inv:84) |  |  | OK | wired; wording changed (old: "Preview & Run") |
| **Results**: a spinner ("Importing Products into Database...") while it runs, then three counters (Products Up (inv:85) |  |  | OK | wired; wording changed (old: "Close & Refresh View") |
| **Execution, which writes LIVE row by row with no batching or undo** (`:347-490`): (inv:86) |  | app/[lang]/(site)/admin/products/page.js:103 | OK | sub-detail; covered by its section item |
| Matching is case-insensitive on SKU or name, exact on id. It checks `p.sku \\|\\| p.sinalite.sku`. (inv:87) |  | app/[lang]/(site)/admin/products/page.js:103 | OK | sub-detail; covered by its section item |
| **Update**: only non-empty mapped fields are written. `name`, `sku`, `shortDescription`, `longDescription`, `d (inv:88) | app/[lang]/(site)/admin/products/page.js:5 | app/[lang]/(site)/admin/products/page.js:5 | OK |  |
| **Create**: `setDoc` with `isCustom: true`, `id` (the mapped id or an auto id), and an SKU fallback of `SKU-<i (inv:89) | app/[lang]/(site)/admin/products/new/page.js:6 | app/[lang]/(site)/admin/products/new/page.js:6 | OK |  |
| An empty match value counts as a failure ("Row N: Match column … is empty"). Skipped rows in `create_only` / ` (inv:90) | app/[lang]/(site)/admin/products/page.js:100 | app/[lang]/(site)/admin/products/page.js:103 | OK |  |
| File: `P/products/new/page.js` (1382 lines). Creates **custom print products only**: `isCustom: true`, `isCust (inv:96) | app/[lang]/(site)/admin/products/new/page.js:422 | app/[lang]/(site)/admin/products/new/page.js:442 | OK |  |
| Reads the `categories` collection (client) and `GET /api/admin/custom-print-settings` in parallel. The first c (inv:99) | app/[lang]/(site)/admin/pricing/page.js:22 | app/[lang]/(site)/admin/pricing/page.js:43 | OK |  |
| If the settings call fails, the simulator uses the client defaults colour $0.08, B&W $0.02, ×2.0 (`:72-76`). * (inv:100) |  |  | OK |  |
| Loading state: "Loading custom products creator..." (`:465-471`). (inv:101) |  |  | OK |  |
| **Back to Catalog** links to `/admin/products?type=custom` (`:477`). (inv:104) | app/[lang]/(site)/admin/layout.js:161 | app/api/admin/search/route.js:1 | OK |  |
| The **Save Product** button sits in the header and submits the form (`:490-498`). (inv:105) |  |  | OK |  |
| On success: "Custom product created successfully! Redirecting...", then `router.push('/admin/products?type=cus (inv:106) | app/[lang]/(site)/admin/layout.js:161 | app/api/admin/search/route.js:1 | OK |  |
| Error banner for validation or save errors (`:507-511`). (inv:107) |  | app/api/admin/search/route.js:1 | OK | sub-detail; covered by its section item |
| General Information — **Product Title** (required); **SKU** (optional, auto `print-<id6>`); **Category** (requ (inv:112) |  |  | OK |  |
| 1. Print Sizes Matrix (Auto-Added) (inv:113) |  |  | OK |  |
| 1b. Quantity Presets — Rows: label and numeric value. Changing the value **auto-rewrites** the label to "N Uni (inv:114) |  |  | OK | sub-detail; covered by its section item |
| 2. Sides / Pages — A **Sides \ (inv:115) |  |  | OK | wired; wording changed (old: "⚡ Auto-Fill Page Ranges") |
| Cover Paper Stock Matrix (Pages only) (inv:116) |  |  | OK | wired; wording changed (old: "+ Add Cover Stock") |
| 3. Print Mode — "Determines Click Charge". Rows: name and a type select (Colour Rate / B&W Rate). **+ Add**. D (inv:117) |  |  | OK |  |
| Live Backend Pricing Validator (inv:118) | app/[lang]/(site)/admin/pricing/page.js:11 | app/[lang]/(site)/admin/pricing/page.js:8 | OK | wired; wording changed (old: "View Step-by-Step Breakdown Modal") |
| Additional Custom Options (Optional) (inv:119) |  |  | OK |  |
| Storefront Images (right column) (inv:120) | app/api/admin/uploads/promote/route.js:1 | app/api/admin/uploads/promote/route.js:1 | OK |  |
| Validation: a category is required; at least 1 size; option groups need a name and at least one choice, and ev (inv:123) |  |  | OK | sub-detail; covered by its section item |
| Payload: `id, isCustom, isCustomPrint, isVisible:true, name, sku, shortDescription, longDescription, descripti (inv:124) | app/[lang]/(site)/admin/products/new/page.js:28 | app/[lang]/(site)/admin/products/new/page.js:43 | OK |  |
| `needsAttention` is set automatically when there are no images or both descriptions are empty (`:418`). (inv:125) | app/api/admin/operations/route.js:36 | app/api/admin/operations/route.js:36 | OK |  |
| **Hidden state:** `useCustomMarkup` (false) and `markupPercent` (35) are saved, but this page has **no UI** fo (inv:126) | app/[lang]/(site)/admin/apparel/new/page.js:120 | app/[lang]/(site)/admin/apparel/new/page.js:100 | OK |  |
| File: `P/products/[id]/page.js` (1750 lines). One page, with two very different forms depending on `product.is (inv:132) | app/api/admin/dashboard/route.js:18 | app/api/admin/dashboard/route.js:18 | OK |  |
| `categories` (client) and `GET /api/admin/custom-print-settings` in parallel, then `getDoc(products/{id})` (`: (inv:135) | app/[lang]/(site)/admin/pricing/page.js:6 | app/[lang]/(site)/admin/pricing/page.js:6 | OK |  |
| **Synced product**: also `fetch('/api/product/{id}/options')` (public route) to count the "Live Options" group (inv:136) | lib/sinalite-catalog.js:5 | lib/sinalite-catalog.js:5 | OK |  |
| Field load rules: short and long descriptions fall back to `description`; `isVisible` defaults to true; `marku (inv:137) | app/[lang]/(site)/admin/products/[id]/page.js:39 | app/[lang]/(site)/admin/products/[id]/page.js:59 | OK |  |
| States: "Loading product details..." (`:553-559`). Not found: "Product not found in Firestore." with **Back to (inv:138) |  |  | OK |  |
| Breadcrumb **Back to Custom Products** (`?type=custom`) or **Back to Product Catalog** (`?type=synced`) (`:577 (inv:141) | app/api/admin/operations/route.js:52 | app/api/admin/operations/route.js:52 | OK |  |
| H1 "Edit Product". A sub-line with a "Custom Print Product" or "Synced API Product" badge, the name and the SK (inv:142) |  |  | OK |  |
| **Save Product** button ("Saving Changes..." while it runs). Success: "Changes saved successfully!" Error bann (inv:143) |  |  | OK |  |
| **Product details** (`details`, the default) and **Google Merchant** (`merchant`). State only; **no query para (inv:146) | app/[lang]/(site)/admin/apparel/[id]/page.js:33 | app/[lang]/(site)/admin/products/[id]/page.js:13 | OK |  |
| The details form is only **hidden** (`display:none`) while Merchant is open, so unsaved edits survive a tab sw (inv:147) |  |  | OK |  |
| Product Information — both (inv:152) |  |  | OK |  |
| Short Description (Summary) / Long Description (Detailed Specs) (inv:153) |  |  | OK | sub-detail; covered by its section item |
| **Customer Options (Product Page)**: `OptionOverridesEditor` (inv:154) | app/[lang]/(site)/admin/products/[id]/page.js:12 | app/[lang]/(site)/admin/products/[id]/page.js:10 | OK |  |
| 1. Print Sizes Matrix; 1b. Quantity Presets; 2. Sides/Pages (with Auto-Fill and Cover Paper Stock Matrix); 3.  (inv:155) |  |  | OK | wired; wording changed (old: "View Step-by-Step Breakdown Modal") |
| Storefront Images — both (inv:156) | app/api/admin/uploads/promote/route.js:1 | app/api/admin/uploads/promote/route.js:1 | OK |  |
| Storefront Settings — **Storefront Visibility** toggle ("Active Storefront Product" / "Hidden from Storefront" (inv:161) | app/api/admin/ss/products/route.js:33 | app/api/admin/ss/products/route.js:33 | OK |  |
| Pricing & Markup Settings (inv:162) |  |  | OK |  |
| Sale Price — **Discount Percentage (% off selling price)**, 0 to 99, step 0.5. A **SALE ACTIVE** badge. A live (inv:163) | app/[lang]/(site)/admin/products/page.js:110 | app/[lang]/(site)/admin/products/page.js:113 | OK |  |
| SinaLite Details — synced only, read-only: SinaLite Category, SKU Prefix, Option Groups Count, **Last Synced A (inv:164) | app/api/admin/operations/route.js:91 | app/api/admin/operations/route.js:91 | OK |  |
| Loads `GET /api/product/{id}/options?raw=1` (admin-gated: `requireAdmin` when `raw=1`), which returns `rawGrou (inv:167) | components/admin/OptionOverridesEditor.js:14 | components/admin/OptionOverridesEditor.js:16 | OK |  |
| States: an error message, or "Loading supplier options…" (`:45-52`). (inv:168) |  |  | OK |  |
| Explanation: automatic rules run first (single-choice groups hidden, labels cleaned, long lists become dropdow (inv:169) |  | components/admin/OptionOverridesEditor.js:16 | OK | sub-detail; covered by its section item |
| A live **"Customer sees:"** preview line: label (display type, option count) → … (`:63-68`, using `buildOption (inv:170) | components/admin/OptionOverridesEditor.js:5 | components/admin/OptionOverridesEditor.js:5 | OK |  |
| One collapsible `<details>` per supplier group. Summary: eye or eye-off, the label, `supplier group "key" · N  (inv:171) |  |  | OK |  |
| **Group label** (text). **Default option** select ("Automatic (…)" or any option). **Hide this group from cust (inv:172) |  |  | OK |  |
| A table per option: supplier name and `#id`, **Customer label**, **Hide**, **★ Recommended** (`:104-132`). (inv:173) |  |  | OK |  |
| Kept in form state. Saved by **Save Product** as `optionOverrides: sanitizeOverrides(...)` (`P/products/[id]/p (inv:174) | app/[lang]/(site)/admin/products/[id]/page.js:13 | app/[lang]/(site)/admin/products/[id]/page.js:11 | OK |  |
| Roll-label products: the API returns empty `rawGroups` and `autoModel.groups`, so the editor shows only the ex (inv:175) | components/admin/OptionOverridesEditor.js:14 | components/admin/OptionOverridesEditor.js:16 | OK |  |
| `needsAttention` is recomputed: no images, or both descriptions empty (`:468`). (inv:178) | app/api/admin/operations/route.js:36 | app/api/admin/operations/route.js:36 | OK |  |
| **Custom**: validates option groups the same way as /new. Writes `name, sku, shortDescription, longDescription (inv:179) | app/[lang]/(site)/admin/products/[id]/page.js:36 | app/[lang]/(site)/admin/products/[id]/page.js:56 | OK |  |
| **Synced**: writes `name (null when blank, which falls back to the SinaLite name), shortDescription, longDescr (inv:180) | app/[lang]/(site)/admin/products/[id]/page.js:36 | app/[lang]/(site)/admin/products/[id]/page.js:56 | OK |  |
| After saving, it re-reads the doc and refreshes `product` (`:541-544`). (inv:181) | app/api/admin/apparel/route.js:13 | app/api/admin/apparel/route.js:13 | OK |  |
| **Never touches** the `sinalite.*` fields, `pricing.auto`, `lastSyncedAt` or the SinaLite job transmission. Ke (inv:182) | app/api/admin/operations/route.js:91 | app/api/admin/operations/route.js:91 | OK |  |
| Saved **apart from the product**; saving here never changes `products/{id}` (`:3-5`). (inv:185) |  |  | OK |  |
| Load: `GET /api/admin/merchant/listing?source=print&id={id}`. States: an error message, or a spinner (`:39-54, (inv:186) | components/admin/MerchantListingTab.js:18 | components/admin/MerchantListingTab.js:14 | OK |  |
| **Status**: "In website feed · N item(s)" or "Not in website feed". **Website feed** select (Default (included (inv:187) | components/admin/MerchantListingTab.js:119 | components/admin/MerchantListingTab.js:112 | OK |  |
| **Title & description**: Title (with a /150 counter), Description (5000). The automatic values show as placeho (inv:188) |  |  | OK |  |
| **Price**: print with an automatic start price shows "Automatic: $X · on sale $Y (Z% off)", the cheapest-combi (inv:189) |  |  | OK |  |
| **Product details for Google**: Brand, GTIN, MPN, Has a GTIN/MPN? (auto / yes / no), Google product category,  (inv:190) |  |  | OK |  |
| **Highlights & specifications**: highlights list (up to 10; **Add highlight**; **Start from automatic**) and s (inv:191) |  |  | OK |  |
| **Images**: Main image URL, Lifestyle image URL, Extra image URLs (one per line) (`:256-268`). (inv:192) |  |  | OK |  |
| **Shipping & ads**: Shipping weight (kg), Handling days min and max (placeholders from settings), Multipack, * (inv:193) |  | components/admin/MerchantListingTab.js:112 | OK | sub-detail; covered by its section item |
| **What Google receives** preview table: item ID, title (a link to the storefront page, domain stripped), price (inv:194) |  |  | OK |  |
| **Save Google Merchant details** calls `POST /api/admin/merchant/listing {source,id,listing}`. Message: "Saved (inv:195) | components/admin/MerchantListingTab.js:43 | components/admin/MerchantListingTab.js:39 | OK |  |
| File: `P/categories/page.js` (1119 lines). `Suspense` fallback "Loading Categories..." (`:1113-1118`). (inv:201) |  |  | OK |  |
| `?tab=taxonomy` (the default for anything else), `?tab=megamenu`, `?tab=featured`. Tab buttons call `router.pu (inv:204) | app/[lang]/(site)/admin/categories/page.js:34 | lib/admin-nav.js:22 | OK |  |
| Tab labels: **Categories Taxonomy (N)**, **Header Mega Menu** (with a green "**Live**" chip), **Homepage Produ (inv:205) |  |  | OK |  |
| The header H1 and subtitle change per tab. **+ Create Category** shows only on the taxonomy tab and toggles th (inv:206) |  | lib/admin-nav.js:22 | OK | sub-detail; covered by its section item |
| `query(categories, orderBy('displayOrder','asc'))`, client side (`:131-146`). **Note:** categories without a ` (inv:209) | app/[lang]/(site)/admin/categories/page.js:6 | app/[lang]/(site)/admin/categories/page.js:6 | OK |  |
| Loading: "Loading categories...". The error banner is shared by create and edit (`:454-458,726-729`). (inv:210) |  |  | OK |  |
| Fields: **Category Display Name** (required); **Category ID / Slug** (required, slugified `[^a-z0-9-_]` → `-`) (inv:213) | app/api/admin/uploads/promote/route.js:1 | app/api/admin/uploads/promote/route.js:1 | OK | wired; wording changed (old: "+ Add Tier") |
| **Create Category** checks `getDoc` and refuses a duplicate id ("A category with ID … already exists."), then  (inv:214) | app/[lang]/(site)/admin/apparel/page.js:5 | app/[lang]/(site)/admin/apparel/page.js:5 | OK |  |
| **Bug to keep or fix knowingly:** after creating, `newQuantityTiers` is not reset (`:299-314`). (inv:215) | app/[lang]/(site)/admin/categories/page.js:86 | app/[lang]/(site)/admin/categories/page.js:72 | OK |  |
| Everything in the create form, except the slug (not editable) and with the parent list excluding itself. Plus  (inv:221) |  |  | OK | sub-detail; covered by its section item |
| Note: "A page is indexed by Google once it has 4+ products or an intro. The FAQs also appear on the page, with (inv:222) |  |  | OK | sub-detail; covered by its section item |
| **Intro text (under the heading)**, max 3000 → `introText`. (inv:223) | app/api/admin/apparel/category-pages/route.js:2 | app/api/admin/apparel/category-pages/route.js:2 | OK |  |
| **Search title (n/70)** → `seoTitle`. Placeholder "{name} \| Custom Printing in Canada \| Apex Workwear". (inv:224) | app/api/admin/apparel/category-pages/route.js:2 | app/api/admin/apparel/category-pages/route.js:2 | OK |  |
| **Search description (n/160)**, max 170 → `seoDescription`. (inv:225) | app/api/admin/apparel/category-pages/route.js:2 | app/api/admin/apparel/category-pages/route.js:2 | OK |  |
| Collapsible **"Main Category Template Overrides (optional)"**: **Eyebrow** (80), **Hero H1** (120; reads `h1 \ (inv:226) | app/[lang]/(site)/admin/categories/page.js:54 | app/[lang]/(site)/admin/categories/page.js:40 | OK |  |
| **Save Category** calls `updateDoc(categories/{id}, {...all fields, trimmed and sliced})`. **Writes LIVE**, th (inv:227) | app/[lang]/(site)/account/page.js:14 | app/[lang]/(site)/account/page.js:15 | OK |  |
| Loading an existing category maps `fulfillmentOption` through `resolveFulfillment` (an unknown value becomes " (inv:228) | app/[lang]/(site)/admin/categories/page.js:27 | app/[lang]/(site)/admin/categories/page.js:14 | OK |  |
| Load `GET /api/admin/mega-menu`. It returns `settings/megaMenu.items`, or a menu **auto-built** from the categ (inv:231) | components/admin/AdminMegaMenuManager.js:5 | components/admin/AdminMegaMenuManager.js:5 | OK |  |
| **Auto-Sync from Database**: a `confirm()` ("…custom spotlight banners will be reset…"), then the menu is rege (inv:232) | app/api/admin/orders/eshipper-shipment/route.js:233 | app/api/admin/orders/eshipper-shipment/route.js:233 | OK | wired; wording changed (old: "Click 'Save Changes' to apply.") |
| **Save Mega Menu** calls `POST /api/admin/mega-menu {items}`, which writes `settings/megaMenu {items, updatedA (inv:233) | app/api/admin/mega-menu/route.js:14 | app/api/admin/mega-menu/route.js:14 | OK |  |
| Per menu item (top-level header category) (`:337-745`): (inv:234) |  | app/api/admin/mega-menu/route.js:14 | OK | sub-detail; covered by its section item |
| **Move up / down** arrows (disabled at the ends); the moved item is expanded. (inv:235) |  | app/api/admin/mega-menu/route.js:14 | OK | sub-detail; covered by its section item |
| Icon (`getMegaMenuIcon`), name, a **badge** chip (HOT shows red), a **Hidden** chip. (inv:236) | components/admin/AdminMegaMenuManager.js:7 | components/admin/AdminMegaMenuManager.js:7 | OK |  |
| **Active/Hidden toggle** (`enabled`) and **Remove** (`confirm()`). (inv:237) | components/admin/AdminMegaMenuManager.js:88 | app/[lang]/(site)/admin/pricing/page.js:197 | OK |  |
| The **Custom Apparel** item (`isApparelMenu`) is **not expandable**: "Dropdown is automatic: built from the ap (inv:238) | components/admin/AdminMegaMenuManager.js:9 | components/admin/AdminMegaMenuManager.js:9 | OK |  |
| Expand/collapse by clicking the row or the chevron (only one at a time; the first is expanded by default). (inv:239) |  | components/admin/AdminMegaMenuManager.js:9 | OK | sub-detail; covered by its section item |
| Expanded editor: **Display Name**, **Category Slug / ID**, **Destination URL** (default `/products?category=<i (inv:240) | components/admin/AdminMegaMenuManager.js:6 | components/admin/AdminMegaMenuManager.js:6 | OK |  |
| **Dropdown Subcategories (N)**: **Pull Subcategories from Database** (children plus grandchildren of this id;  (inv:241) | app/[lang]/(site)/account/forgot/page.js:111 | app/api/admin/nav-counts/route.js:1 | OK |  |
| **Right-Side Spotlight Feature Card**: Banner Title, CTA Button Text (default "Explore Now"), CTA Destination  (inv:242) | components/admin/AdminMegaMenuManager.js:155 | components/admin/AdminMegaMenuManager.js:140 | OK |  |
| **Add Category from Database**: a select of the root categories not yet in the menu. It adds an item with its  (inv:243) |  |  | OK | wired; wording changed (old: "Add Category from Database") |
| The `onCategoriesUpdated` prop is passed but not used. (inv:244) | app/[lang]/(site)/admin/categories/page.js:448 | app/[lang]/(site)/admin/categories/page.js:317 | OK |  |
| Load: `GET /api/admin/homepage-products` (`settings/homepageFeatured.items`). Also, client side, all of `produ (inv:247) | components/admin/AdminHomepageFeaturedManager.js:43 | components/admin/AdminHomepageFeaturedManager.js:34 | OK |  |
| **If nothing is saved yet**, it pre-fills the first 6 products with rotating default badges (Best Seller, Tren (inv:248) |  |  | OK |  |
| **+ Add Product Card** adds a placeholder card (an Unsplash image, `/products`) (`:133-144`). (inv:249) |  | components/admin/AdminHomepageFeaturedManager.js:34 | OK | sub-detail; covered by its section item |
| **Save Homepage Products** calls `POST /api/admin/homepage-products {items}`, which `set(merge)` `settings/hom (inv:250) | components/admin/AdminHomepageFeaturedManager.js:43 | components/admin/AdminHomepageFeaturedManager.js:34 | OK | wired; wording changed (old: "Save Homepage Products") |
| Per card: **#N**, name, a badge chip; **Move Up / Move Down / Remove** (no confirm). **Sync from Catalog Produ (inv:251) |  |  | OK |  |
| Loading: "Loading homepage products configuration...". Load error banner (`:98-104,185-192`). (inv:252) |  |  | OK |  |
| File: `P/pricing/page.js` (987 lines). `Suspense` fallback "Loading pricing tools..." (`:978-987`). (inv:258) |  |  | OK |  |
| `?tab=calculator` (the default), `?tab=custom-print`, `?tab=markups`. A segmented control (`apple-segmented-co (inv:261) | app/[lang]/(site)/admin/pricing/page.js:11 | lib/admin-nav.js:25 | OK |  |
| The eyebrow "Costing & Revenue Engine" and the H1 and subtitle change per tab (`:929-947`). (inv:262) |  |  | OK | wired; wording changed (old: "Costing & Revenue Engine") |
| The page loads `settings/pricing` (client `getDoc`) for the Calculator tab (`:909-919`). (inv:263) | app/[lang]/(site)/account/page.js:14 | app/[lang]/(site)/account/page.js:15 | OK |  |
| Inputs: **Base Cost (API / Supplier Price) $ CAD** (10; hint "Raw cost from SinaLite or catalog API"), **Order (inv:266) | app/[lang]/(site)/admin/pricing/page.js:19 | app/[lang]/(site)/admin/pricing/page.js:40 | OK | wired; wording changed (old: "Raw cost from SinaLite or catalog API", "Setup / Fixed Charge", "Test Against Category Mar") |
| **Calculate Price**. Markup priority: chosen category, then manual override, then sitewide tiers (by quantity; (inv:267) |  |  | OK |  |
| Results: **Markup Source** card (source and applied %); **Per-Unit Price Breakdown** (Base Cost, Markup, Setup (inv:268) |  |  | OK | wired; wording changed (old: "Per-Unit Price Breakdown") |
| Note: this calculator ignores category tiers and setup charges, and the product override. (inv:269) |  | app/[lang]/(site)/admin/pricing/page.js:40 | OK | sub-detail; covered by its section item |
| Load: `GET /api/admin/custom-print-settings` (`settings/customPrint`, via `getCustomPrintSettings`). Loading:  (inv:272) | app/[lang]/(site)/admin/products/new/page.js:36 | app/[lang]/(site)/admin/products/new/page.js:51 | OK |  |
| **Global Custom Print Engine Parameters** form: **Click Colour Charge ($/click)\*** (step 0.001), **Grayscale  (inv:273) |  |  | OK | wired; wording changed (old: "Global Custom Print Engine Parameters") |
| **Save Custom Print Settings** calls `POST /api/admin/custom-print-settings`, which writes `settings/customPri (inv:274) | app/[lang]/(site)/admin/pricing/page.js:328 | app/[lang]/(site)/admin/pricing/page.js:323 | OK | wired; wording changed (old: "Save Custom Print Settings") |
| **Live Formula Simulator & Validator** (local): Formula Type (Flat/Sides or Booklet/Pages), Test Qty (500), Im (inv:275) |  |  | OK | wired; wording changed (old: "Live Formula Simulator & Validator", "View Steps Modal") |
| Simulator quirks: the unsaved inputs drive it. Its fallbacks are colour 0.05 and multiplier 3.0, with `Math.ma (inv:276) |  | app/[lang]/(site)/admin/pricing/page.js:323 | OK | sub-detail; covered by its section item |
| Load: `settings/pricing` and all `categories` (client; sorted by `displayOrder`). Loading: "Loading markup set (inv:279) | app/api/admin/mega-menu/route.js:20 | app/api/admin/mega-menu/route.js:20 | OK |  |
| **Global Formula Type** radio cards: **Flat Markup %** or **Quantity Tiers** (`:372-398`). (inv:280) |  |  | OK |  |
| **Default Values**: **Default Sitewise Markup (%)** (required; hint "30% → $10.00 base = $13.00") and **Fixed  (inv:281) |  |  | OK | wired; wording changed (old: "Default Values", "Default Sitewise Markup (%)", "Fixed Setup Charge ($ CAD)") |
| **Sitewide Promotional Sale**: **Sitewide Sale Discount (%)** (0 to 99, step 0.5), a **SALE ACTIVE: -N%** badg (inv:282) |  |  | OK | wired; wording changed (old: "Sitewide Promotional Sale", "Sitewide Sale Discount (%)") |
| **Quantity Tier Table** (only when Tiers): min, max, markup %; **+ Add Tier**; delete while more than 1 (`:482 (inv:283) |  |  | OK | wired; wording changed (old: "+ Add Tier") |
| **Save Sitewise Rules** calls `setDoc(settings/pricing, {globalMarkupType, defaultMarkupPercent, defaultSetupC (inv:284) | app/[lang]/(site)/admin/pricing/page.js:6 | app/[lang]/(site)/admin/pricing/page.js:6 | OK | wired; wording changed (old: "Save Sitewise Rules") |
| **Category Markup Overrides** (right column): one `CategoryMarkupRow` per category. A checkbox with the name,  (inv:285) | app/[lang]/(site)/admin/pricing/page.js:6 | app/[lang]/(site)/admin/pricing/page.js:6 | OK |  |
| **Pricing Hierarchy** info card: 1 Product Override, 2 Category Override, 3 Sitewise Default. **Sale Discount  (inv:286) |  |  | OK | wired; wording changed (old: "Pricing Hierarchy") |
| Used by /new, /[id] and Pricing → Custom Print. Props: `isOpen`, `onClose`, `breakdown` (the `calculateCustomP (inv:293) | app/[lang]/(site)/admin/pricing/page.js:11 | app/[lang]/(site)/admin/products/new/page.js:10 | OK |  |
| `role="dialog" aria-modal`. **Escape closes it**, a backdrop click closes it, and body scroll is locked while  (inv:294) |  | app/[lang]/(site)/admin/products/new/page.js:10 | OK | sub-detail; covered by its section item |
| Content: "How this price was calculated". A numbered list of `steps[]` (number badge, formula, explanation). F (inv:295) |  |  | OK |  |
| Step lists come from `lib/custom-print-pricing.js` (11 steps for flat, 8 for pages; `:190-290`). (inv:296) |  | app/[lang]/(site)/admin/products/new/page.js:10 | OK | sub-detail; covered by its section item |
| `calculateCustomPrintPrice({quantity, size, sidesPages, sidesPagesType, hasSeparateCover, coverPaper, printMod (inv:299) | app/[lang]/(site)/admin/products/new/page.js:10 | app/[lang]/(site)/admin/products/new/page.js:10 | OK |  |
| `POST multipart file` goes to Cloudinary (`folder: apex-storefront`, `resource_type: auto`) and returns `{url, (inv:302) | app/api/admin/upload/route.js:26 | app/api/admin/upload/route.js:26 | OK |  |
| `products/*` — list, new, [id], featured picker (inv:310) | app/[lang]/(site)/admin/apparel/page.js:5 | app/[lang]/(site)/admin/apparel/page.js:5 | OK |  |
| `categories/*` — all pages (inv:311) |  |  | OK | server/lib/rules: unchanged (diff vs backup) |
| `apparel_products/*` — featured picker (read) (inv:312) | app/api/admin/apparel/route.js:13 | app/api/admin/apparel/route.js:13 | OK |  |
| `settings/pricing` — pricing (calculator, markups) (inv:313) |  |  | OK | server/lib/rules: unchanged (diff vs backup) |
| `settings/customPrint` — `/api/admin/custom-print-settings` GET (new, [id], pricing) (inv:314) | app/[lang]/(site)/admin/products/new/page.js:36 | app/[lang]/(site)/admin/products/new/page.js:51 | OK |  |
| `settings/megaMenu` — `/api/admin/mega-menu` GET (inv:315) | app/api/admin/mega-menu/route.js:14 | app/api/admin/mega-menu/route.js:14 | OK |  |
| `settings/homepageFeatured` (inv:316) | app/api/admin/homepage-products/route.js:13 | app/api/admin/homepage-products/route.js:13 | OK |  |
| `sinaliteCatalog/{id}` — `/api/product/{id}/options` ([id] page, overrides editor) (inv:317) | app/[lang]/(site)/admin/products/[id]/page.js:184 | app/[lang]/(site)/admin/products/[id]/page.js:209 | OK |  |
| Merchant listing store — `/api/admin/merchant/listing` GET (inv:318) | components/admin/MerchantListingTab.js:43 | components/admin/MerchantListingTab.js:39 | OK |  |
| Cloudinary — — (inv:319) | app/api/admin/uploads/promote/route.js:1 | app/api/admin/uploads/promote/route.js:1 | OK |  |
| `?attention=true` deep link (SyncOverview "Need info", "View all") turns on the Needs Attention filter. Tab ch (inv:327) | app/api/admin/apparel/category-pages/route.js:39 | app/api/admin/apparel/category-pages/route.js:39 | OK |  |
| The Advanced Import button is hidden on the Custom tab. An import **update writes `categoryOverride` and `pric (inv:328) | app/[lang]/(site)/admin/products/page.js:109 | app/[lang]/(site)/admin/products/page.js:112 | OK |  |
| Export is **all products** as JSON, not the filtered view. (inv:329) |  |  | OK |  |
| A delete button exists **only for custom products**, with a `confirm()`. Categories have no delete. (inv:330) | app/api/admin/orders/eshipper-shipment/route.js:233 | app/api/admin/orders/eshipper-shipment/route.js:233 | OK |  |
| The edit page's details form stays mounted (hidden) while the Google Merchant tab is open, so unsaved edits su (inv:331) |  | app/api/admin/orders/eshipper-shipment/route.js:233 | OK | sub-detail; covered by its section item |
| `needsAttention` is recomputed on every product save (no images, or no descriptions). It drives "Needs Info" b (inv:332) | app/api/admin/operations/route.js:36 | app/api/admin/operations/route.js:36 | OK |  |
| Synced products: a blank name or category or price saves as `null`, which falls back to the SinaLite values. " (inv:333) | app/api/admin/operations/route.js:91 | app/api/admin/operations/route.js:91 | OK |  |
| `OptionOverridesEditor`: per-group label, default, hide, and per-option label, hide, recommended, with a live  (inv:334) | components/admin/OptionOverridesEditor.js:13 | components/admin/OptionOverridesEditor.js:8 | OK |  |
| Quantity preset value edits **auto-rename** the label to "N Units". The Sides↔Pages switch **resets** the list (inv:335) |  |  | OK |  |
| The click-rate defaults differ between client (0.08/×2.0) and server (0.05/×3.0). Saving Custom Print settings (inv:336) |  | components/admin/OptionOverridesEditor.js:8 | OK | sub-detail; covered by its section item |
| `/admin/products/new` silently saves `useCustomMarkup:false` and `markupPercent:35`, with no UI there. Sale an (inv:337) | app/[lang]/(site)/admin/apparel/new/page.js:120 | app/[lang]/(site)/admin/apparel/new/page.js:100 | OK |  |
| Category edit: the "Landing page & Google" SEO block, including the collapsible Template Overrides (eyebrow, H (inv:338) |  | app/[lang]/(site)/admin/apparel/new/page.js:100 | OK | sub-detail; covered by its section item |
| Category create form: no "inherit" fulfillment option (products have it). Duplicate-slug check. Slugify rule. (inv:339) |  |  | OK |  |
| Mega menu: the Custom Apparel item is locked (move, hide, remove only). Auto-Sync and Pull Subcategories (incl (inv:340) |  |  | OK |  |
| Homepage Products pre-fills 6 products when nothing is saved. Picking from the catalog sets the href `/product (inv:341) |  | app/[lang]/(site)/admin/apparel/new/page.js:100 | OK | sub-detail; covered by its section item |
| Pricing: the Custom Print tab has **no sidebar link**, only `?tab=custom-print`. Category markup rows each sav (inv:342) | app/api/admin/custom-print-settings/route.js:3 | app/api/admin/custom-print-settings/route.js:3 | OK |  |
| Google Merchant tab: "localhost saves to the local test file only" message. The prompt to remove the old Merch (inv:343) |  | app/api/admin/custom-print-settings/route.js:3 | OK | sub-detail; covered by its section item |
| Phone card-table labelling (`data-label`) depends on every table having a real `<thead><th>`. (inv:344) |  | app/api/admin/custom-print-settings/route.js:3 | OK | sub-detail; covered by its section item |
| Image upload goes to Cloudinary at once, even if the form is never saved. The 5 MB limit is only in the UI tex (inv:345) |  | app/api/admin/custom-print-settings/route.js:3 | OK | sub-detail; covered by its section item |
| `orderBy('displayOrder')` on the Categories page hides categories that lack `displayOrder`. Other pages show t (inv:346) | app/api/admin/mega-menu/route.js:21 | app/api/admin/mega-menu/route.js:21 | OK |  |
| **settings-portal.md** | | | | |
| Scope: `app/[lang]/(site)/admin/settings/page.js`, the settings API routes (inv:3) |  |  | INFO | summary/scope text, not a feature |
| (`app/api/admin/{stripe-settings,integrations,tax-settings,shipping-zones,apparel-shipping,custom-shipping,cus (inv:4) | app/api/admin/orders/shipping-methods/route.js:44 | app/api/admin/orders/shipping-methods/route.js:44 | INFO | summary/scope text, not a feature |
| (`app/[lang]/(site)/account/**`, `app/[lang]/(site)/checkout/success/page.js`). (inv:6) |  |  | INFO | summary/scope text, not a feature |
| This is the contract a redesign must keep. Every item is cited as `file:line`. Paths are from the repo root. (inv:8) |  |  | INFO | summary/scope text, not a feature |
| **writes LIVE**: saves straight to the production Firestore through `adminDb` (`lib/firebase-admin.js` has no  (inv:11) | app/api/admin/apparel/category-pages/route.js:6 | app/api/admin/apparel/category-pages/route.js:6 | INFO | summary/scope text, not a feature |
| **local-only on this computer**: the store module checks `isLocalMachine()` / `APEX_LOCAL_PREVIEW` and writes  (inv:12) | lib/local-preview.js:2 | lib/local-preview.js:2 | INFO | summary/scope text, not a feature |
| Route — `app/[lang]/(site)/admin/settings/page.js` (inv:20) | app/[lang]/(site)/admin/apparel/ss/page.js:347 | app/api/admin/push/test/route.js:38 | OK |  |
| Sidebar entry — `app/[lang]/(site)/admin/layout.js:200` (inv:21) |  |  | OK | wired; wording changed (old: "SYSTEM & INTEGRATIONS") |
| Not signed in — `layout.js:82-86` (inv:22) | app/[lang]/(site)/account/forgot/page.js:169 | app/[lang]/(site)/account/forgot/page.js:169 | OK |  |
| Auth loading state — `layout.js:88-106` (inv:23) |  |  | OK | wired; wording changed (old: "Verifying Apex Administrator Permissions...") |
| Not admin and not an allowed staff path (inv:24) | app/[lang]/(site)/account/page.js:48 | app/[lang]/(site)/account/page.js:49 | OK | wired; wording changed (old: "Go to Account") |
| Limited staff — `lib/admin-areas.js:8-16`, `layout.js:45-49` (inv:25) | app/[lang]/(site)/admin/layout.js:9 | lib/admin-nav.js:23 | OK |  |
| Client admin flag — `lib/auth-context.js:143` (inv:26) | lib/auth-context.js:18 | lib/auth-context.js:18 | OK |  |
| Server gate — `lib/admin-auth.js:24-72` (inv:27) | lib/admin-auth.js:10 | lib/admin-auth.js:10 | OK |  |
| Token attach — `lib/admin-fetch.js:6-11` (inv:28) | app/[lang]/(site)/admin/apparel/new/page.js:33 | app/[lang]/(site)/admin/apparel/new/page.js:10 | OK |  |
| Layout chrome kept around the page (inv:29) |  |  | OK | wired; wording changed (old: "System Operational") |
| Inbound deep links to Settings (inv:30) | app/[lang]/(site)/admin/merchant/page.js:10 | app/[lang]/(site)/admin/merchant/page.js:13 | OK |  |
| Page header + Stripe Gateway Status toggle (`:240-288`) (inv:33) |  |  | OK | sub-detail; covered by its section item |
| Alert message banner (`:291-307`) (inv:34) |  |  | OK | sub-detail; covered by its section item |
| `<form onSubmit=handleSaveSettings>` (`:310-704`), which contains: (inv:35) | app/[lang]/(site)/admin/settings/page.js:168 | app/[lang]/(site)/admin/settings/page.js:27 | CHANGED | One long page split into ?tab=payments\|suppliers\|tax\|delivery\|integrations\|app; every card still rendered |
| Environment Mode (`:313-377`) (inv:36) |  | app/[lang]/(site)/admin/settings/page.js:240 | OK | sub-detail; covered by its section item |
| Test/Live API Credentials (`:380-486`) (inv:37) |  | app/[lang]/(site)/admin/settings/page.js:240 | OK | sub-detail; covered by its section item |
| Webhook Listener Setup (Stripe) (`:489-519`) (inv:38) |  | app/[lang]/(site)/admin/settings/page.js:240 | OK | sub-detail; covered by its section item |
| SinaLite Order & Proof Webhook URL (`:522-555`) (inv:39) |  | app/[lang]/(site)/admin/settings/page.js:240 | OK | sub-detail; covered by its section item |
| SinaLite API Submission Mode + OAuth credentials (`:559-681`) (inv:40) |  | app/[lang]/(site)/admin/settings/page.js:240 | OK | sub-detail; covered by its section item |
| **Save Stripe Settings** submit (`:684-703`) (inv:41) |  |  | OK | wired; wording changed (old: "Save Stripe Settings") |
| `SsApiKeysCard` (`:707`) (inv:42) | app/[lang]/(site)/admin/settings/page.js:24 | app/[lang]/(site)/admin/settings/page.js:18 | OK |  |
| `GoogleMerchantCard` (`:708`) (inv:43) | app/[lang]/(site)/admin/settings/page.js:25 | app/[lang]/(site)/admin/merchant/merchant.module.css:2 | OK |  |
| `CustomPrintPricingManager` (`:711`, defined `:731-1017`) (inv:44) | app/[lang]/(site)/admin/settings/page.js:711 | app/[lang]/(site)/admin/settings/page.js:590 → app/[lang]/(site)/admin/pricing/page.js:579 | CHANGED | CustomPrintPricingManager removed from Settings; Settings shows a link card to Print pricing › In-house formula (CustomPrintCostingTab) |
| `TaxSettingsCard` (`:714`) (inv:45) | app/[lang]/(site)/admin/settings/page.js:28 | app/[lang]/(site)/admin/settings/page.js:7 | OK |  |
| `ShippingZonesCard` (`:717`) (inv:46) | app/[lang]/(site)/admin/settings/page.js:26 | app/[lang]/(site)/admin/settings/page.js:8 | OK |  |
| `IntegrationsCard` (`:720`) (inv:47) | app/[lang]/(site)/admin/settings/page.js:27 | app/[lang]/(site)/admin/settings/page.js:21 | OK |  |
| `CustomPrintShippingManager` (`:723`, defined `:1192-1363`) (inv:48) | app/[lang]/(site)/admin/settings/page.js:723 | app/[lang]/(site)/admin/settings/page.js:611 | OK |  |
| `ApparelShippingManager` (`:726`, defined `:1019-1190`) (inv:49) | app/[lang]/(site)/admin/settings/page.js:726 | app/[lang]/(site)/admin/settings/page.js:611 | OK |  |
| Order matters: copy in cards 8, 10 and 11 says "see Local delivery & live rates **above**" and "Integrations c (inv:51) | app/[lang]/(site)/admin/settings/page.js:26 | app/[lang]/(site)/admin/settings/page.js:8 | OK |  |
| `page.js:226-233`: while **Stripe** settings load, the whole page shows a spinner: "Loading Stripe Gateway Set (inv:54) |  |  | OK | wired; wording changed (old: "Loading Stripe Gateway Settings...") |
| Eyebrow / title / subtitle (inv:62) |  |  | OK | wired; wording changed (old: "Payment Gateways & Checkout", "Stripe Integration Settings") |
| ENABLED / DISABLED pill button (inv:63) |  |  | OK | wired; wording changed (old: "Save Stripe Settings") |
| Saves to — `app/api/admin/stripe-settings/route.js:108-109` (inv:64) |  |  | OK | sub-detail; covered by its section item |
| `page.js:54-55, 291-307`: one `message` state `{type, text}` shared by the Stripe save/load and the SinaLite t (inv:67) | app/api/admin/apparel/route.js:29 | app/api/admin/apparel/route.js:29 | OK |  |
| Segmented buttons **Test Mode (Sandbox)** / **Live Mode (Production)** (inv:72) |  |  | OK | wired; wording changed (old: "Test Mode (Sandbox)", "Live Mode (Production)") |
| Active-mode info strip — `page.js:361-376` (inv:73) |  |  | OK | sub-detail; covered by its section item |
| Mode drives the next card (inv:74) | app/[lang]/(site)/admin/settings/page.js:235 | app/[lang]/(site)/admin/settings/page.js:298 | OK |  |
| Heading "Live API Credentials" / "Test API Credentials" (inv:79) |  |  | OK | wired; wording changed (old: "Live API Credentials", "Test API Credentials") |
| Publishable Key (`pk_test_…` / `pk_live_…`), text, monospace (inv:80) | app/[lang]/(site)/admin/settings/page.js:40 | app/[lang]/(site)/admin/settings/page.js:104 | OK |  |
| Secret Key (`sk_…`), password input (inv:81) | app/api/admin/stripe-settings/route.js:27 | app/api/admin/stripe-settings/route.js:27 | OK |  |
| **Show Key / Hide Key** — `page.js:415-422` (inv:82) | app/[lang]/(site)/admin/settings/page.js:34 | app/[lang]/(site)/admin/settings/page.js:87 | OK |  |
| Stripe Webhook Signing Secret (`whsec_…`) (inv:83) | app/[lang]/(site)/admin/settings/page.js:46 | app/[lang]/(site)/admin/settings/page.js:110 | OK |  |
| Helper copy "Stored encrypted in Firestore" (inv:84) |  |  | OK | wired; wording changed (old: "Stored encrypted in Firestore") |
| **Test Stripe Connection** button (inv:85) | app/[lang]/(site)/admin/settings/page.js:149 | app/[lang]/(site)/admin/settings/page.js:214 | OK |  |
| GET fields not shown in the UI (inv:86) | app/api/admin/stripe-settings/route.js:31 | app/api/admin/stripe-settings/route.js:31 | OK |  |
| `page.js:489-519`: instructions ("Stripe Dashboard → Developers → Webhooks", event `checkout.session.completed (inv:89) |  |  | OK |  |
| The URL is built client-side: `${window.location.origin}/api/webhooks/stripe` (`page.js:218`). (inv:90) | app/[lang]/(site)/admin/settings/page.js:218 | app/[lang]/(site)/admin/settings/page.js:290 | OK |  |
| **Copy URL** button (`:509-517`, handler `:220-224`): `navigator.clipboard.writeText`. The label shows "Copied (inv:91) | app/[lang]/(site)/admin/merchant/page.js:151 | app/[lang]/(site)/admin/merchant/page.js:151 | OK | wired; wording changed (old: "Copy URL") |
| `page.js:522-555`: shows `${origin}/api/webhooks/sinalite` and explains it carries proof `reviewURL`, tracking (inv:94) | app/[lang]/(site)/admin/settings/page.js:527 | app/[lang]/(site)/admin/settings/page.js:480 | OK |  |
| **Copy SinaLite Webhook URL** (`:542-553`): clipboard + `alert("SinaLite Webhook URL copied to clipboard!")`. (inv:95) | app/[lang]/(site)/admin/orders/page.js:56 | app/[lang]/(site)/admin/orders/page.js:3 | OK |  |
| The SinaLite connection is business-critical (owner instruction): keep this card and the next one exactly as f (inv:96) |  | app/[lang]/(site)/admin/orders/page.js:3 | OK | sub-detail; covered by its section item |
| Data: GET `/api/admin/fulfillment-settings` on mount (`page.js:65-86`). The card has its own `loadingFulfillme (inv:99) | app/[lang]/(site)/admin/settings/page.js:58 | app/[lang]/(site)/admin/settings/page.js:125 | OK |  |
| Eyebrow "Print Wholesale Fulfillment Settings", title "SinaLite API Submission Mode" (inv:103) |  |  | OK | wired; wording changed (old: "Print Wholesale Fulfillment Settings", "SinaLite API Submission Mode") |
| Toggle **AUTOMATIC SUBMISSION (ENABLED)** / **MANUAL REVIEW MODE (DISABLED)** (inv:104) | app/[lang]/(site)/account/forgot/page.js:111 | app/api/admin/nav-counts/route.js:1 | OK | wired; wording changed (old: "AUTOMATIC SUBMISSION (ENABLED)", "MANUAL REVIEW MODE (DISABLED)") |
| Mode explainer — `page.js:598-615` (inv:105) |  |  | OK | wired; wording changed (old: ""Send Order to SinaLite"") |
| SinaLite Client ID (text) (inv:106) | app/api/admin/fulfillment-settings/route.js:11 | app/api/admin/fulfillment-settings/route.js:11 | OK |  |
| SinaLite Client Secret (password) (inv:107) |  |  | OK | server/lib/rules: unchanged (diff vs backup) |
| API Endpoint Target toggle (inv:108) | app/api/admin/fulfillment-settings/route.js:40 | app/api/admin/fulfillment-settings/route.js:40 | OK | wired; wording changed (old: "🔴 LIVE API (liveapi.sinalite.com)", "🧪 TEST SANDBOX (api.sinaliteuppy.com)") |
| **Save SinaLite Credentials** (inv:109) | app/[lang]/(site)/admin/settings/page.js:73 | app/[lang]/(site)/admin/settings/page.js:10 | OK |  |
| Saves to — `fulfillment-settings/route.js:62-77` (inv:110) | app/api/admin/fulfillment-settings/route.js:10 | app/api/admin/fulfillment-settings/route.js:10 | OK |  |
| Response fields not shown (inv:111) | app/api/admin/fulfillment-settings/route.js:14 | app/api/admin/fulfillment-settings/route.js:14 | OK |  |
| GET error — `route.js:45-48` (inv:112) | app/api/admin/fulfillment-settings/route.js:10 | app/api/admin/fulfillment-settings/route.js:10 | OK |  |
| Note (inv:113) |  |  | OK | server/lib/rules: unchanged (diff vs backup) |
| `page.js:684-703`, handler `:168-191`: POST `/api/admin/stripe-settings` with the **entire `settings` state**  (inv:116) | app/[lang]/(site)/admin/settings/page.js:149 | app/[lang]/(site)/admin/settings/page.js:214 | OK |  |
| Server merge-writes `settings/stripe` (`route.js:104-127`). **writes LIVE**. (inv:117) |  | app/[lang]/(site)/admin/settings/page.js:214 | OK | sub-detail; covered by its section item |
| Success: banner "Stripe connection settings saved successfully!" and a re-fetch. Failure: red banner with the  (inv:118) |  |  | OK |  |
| Pressing **Enter** in any input inside the form (including the SinaLite Client ID / Secret inputs, which are * (inv:119) |  | app/[lang]/(site)/admin/settings/page.js:380, :517 | CHANGED | Stripe and SinaLite are now separate forms: Enter in a SinaLite field submits the SinaLite save (with confirm), no longer Save Stripe Settings |
| API: `app/api/admin/ss/credentials/route.js` (GET `:37`, POST `:47`, DELETE `:74`). Store: `lib/ss-store.js:75 (inv:122) | lib/ss-store.js:9 | lib/ss-store.js:9 | OK |  |
| Status pill Connected / Not connected (inv:126) | app/[lang]/(site)/admin/settings/page.js:24 | app/[lang]/(site)/admin/settings/page.js:18 | OK |  |
| Keys source line — `:96, 9-14` (inv:127) |  |  | OK |  |
| Account mask line — `:97` (inv:128) | app/api/admin/ss/credentials/route.js:2 | app/api/admin/ss/credentials/route.js:2 | OK |  |
| Local test mode notice — `:98-102` (inv:129) | app/api/admin/merchant/connection/route.js:22 | app/api/admin/merchant/connection/route.js:22 | OK |  |
| Input: S&S account number (required) (inv:130) |  |  | OK | server/lib/rules: unchanged (diff vs backup) |
| Input: API key (password) + eye **Show/Hide** button (inv:131) |  |  | OK |  |
| **Check & save** — `:121-123`, handler `:36-57` (inv:132) | app/api/admin/ss/credentials/route.js:3 | app/api/admin/ss/credentials/route.js:3 | OK |  |
| **Remove** (trash icon, only when source=settings) (inv:133) | app/api/admin/orders/eshipper-shipment/route.js:233 | app/api/admin/orders/eshipper-shipment/route.js:233 | OK |  |
| Messages — `:132-136` (inv:134) |  |  | OK | server/lib/rules: unchanged (diff vs backup) |
| Footer note — `:137-139` (inv:135) |  |  | OK | server/lib/rules: unchanged (diff vs backup) |
| Used by (inv:136) | app/[lang]/(site)/admin/apparel/categories/page.js:168 | app/api/admin/search/route.js:34 | OK |  |
| API: `app/api/admin/merchant/connection/route.js` (GET `:36`, POST `:52`, DELETE `:90`) and `app/api/admin/mer (inv:139) |  |  | OK | sub-detail; covered by its section item |
| On mount, GET `?check=1` — `GoogleMerchantCard.js:21-31, 53-55` (inv:143) | app/[lang]/(site)/admin/settings/page.js:25 | app/[lang]/(site)/admin/settings/page.js:19 | OK |  |
| Link to `/admin/merchant` (inv:144) | app/[lang]/(site)/admin/layout.js:191 | app/[lang]/(site)/admin/merchant/page.js:80 | OK |  |
| Status pill — `:128-132` (inv:145) |  | app/[lang]/(site)/admin/merchant/page.js:80 | OK | sub-detail; covered by its section item |
| Details — `:135-141` (inv:146) |  | app/[lang]/(site)/admin/merchant/page.js:80 | OK | sub-detail; covered by its section item |
| Local test mode notice — `:142-146` (inv:147) |  | app/[lang]/(site)/admin/merchant/page.js:80 | OK | sub-detail; covered by its section item |
| Input: Merchant Center account ID (digits only; non-digits stripped as you type; required) (inv:148) |  | app/[lang]/(site)/admin/merchant/page.js:80 | OK | sub-detail; covered by its section item |
| Input: Key file (.json) file picker (inv:149) | components/admin/GoogleMerchantCard.js:57 | components/admin/GoogleMerchantCard.js:59 | OK |  |
| **Check & save** — `:158-160`, `save :73-95` (inv:150) | app/api/admin/merchant/connection/route.js:2 | app/api/admin/merchant/connection/route.js:2 | OK |  |
| **Test** (only when connected) (inv:151) | app/api/admin/apparel-orders/[id]/code/route.js:3 | app/api/admin/apparel-orders/[id]/code/route.js:3 | OK |  |
| **Remove** (trash, only when connected) (inv:152) | app/api/admin/orders/eshipper-shipment/route.js:233 | app/api/admin/orders/eshipper-shipment/route.js:233 | OK |  |
| Registration panel (only when connected and the check says registration is needed) (inv:153) | components/admin/GoogleMerchantCard.js:37 | components/admin/GoogleMerchantCard.js:39 | OK |  |
| Footer note — `:207-209` (inv:154) |  | components/admin/GoogleMerchantCard.js:39 | OK | sub-detail; covered by its section item |
| API: `app/api/admin/custom-print-settings/route.js`. GET uses `getCustomPrintSettings()` (`lib/custom-print-pr (inv:157) | app/api/admin/custom-print-settings/route.js:3 | app/[lang]/(site)/admin/pricing/page.js:579 | CHANGED | Whole card merged into Print pricing › In-house formula (same API, same POST body) |
| Loading — `page.js:805` (inv:161) |  | app/[lang]/(site)/admin/pricing/page.js:605 | CHANGED | Loading now skeleton; load failure now ErrorState (GAPS C6) instead of silent client defaults |
| **Save Pricing Settings** (top-right) (inv:162) | app/[lang]/(site)/account/page.js:299 | app/[lang]/(site)/admin/pricing/page.js:653 | CHANGED | Save now behind a useConfirm ("Save formula…"); same POST |
| Colour Click Charge ($/click), step 0.001 (inv:163) |  | app/[lang]/(site)/account/page.js:316 | OK | sub-detail; covered by its section item |
| Grayscale Click Charge ($/click), step 0.001 (inv:164) |  | app/[lang]/(site)/account/page.js:316 | OK | sub-detail; covered by its section item |
| Markup Multiplier (x), step 0.05 (inv:165) |  | app/[lang]/(site)/account/page.js:316 | OK | sub-detail; covered by its section item |
| **Interactive Backend Calculation Simulator** (local only, never saved) (inv:166) |  | app/[lang]/(site)/admin/pricing/page.js:669 | CHANGED | Settings simulator merged into the pricing Live simulator (all inputs exist there) |
| Simulator math — `:790-803` (inv:167) |  | app/[lang]/(site)/admin/pricing/page.js:669 | CHANGED | The Settings card's own in-browser formula (clicks = qty/imposition, no sheet rounding) was NOT kept; the merged simulator uses calculateCustomPrintPrice (checkout engine) per GAPS C6. Different numbers from the old Settings simulator for the same inputs. |
| Breakdown rows 1-5 — `:982-1012` (inv:168) |  | app/[lang]/(site)/admin/pricing/page.js:669 | CHANGED | Breakdown rows now come from the pricing simulator / PriceStepsSheet |
| API: `app/api/admin/tax-settings/route.js` (GET `:27`, POST `:39`). Validation is strict (`lib/tax-admin.js`,  (inv:171) | app/api/admin/tax-settings/route.js:9 | app/api/admin/tax-settings/route.js:9 | OK |  |
| Explainer — `TaxSettingsCard.js:84-89` (inv:175) | app/[lang]/(site)/admin/settings/page.js:28 | app/[lang]/(site)/admin/settings/page.js:7 | OK |  |
| Info line — `:92-99` (inv:176) |  | app/[lang]/(site)/admin/settings/page.js:7 | OK | sub-detail; covered by its section item |
| Loading / error — `:101, 181` (inv:177) |  |  | OK |  |
| Federal GST rate (%) — `:105-108` (inv:178) | app/api/admin/tax-settings/route.js:3 | app/api/admin/tax-settings/route.js:3 | OK |  |
| Province table (every `PROVINCE_CODES`, `lib/tax.js:47`) (inv:179) | components/admin/TaxSettingsCard.js:10 | components/admin/TaxSettingsCard.js:11 | OK |  |
| Registration numbers — `:150-164`, fields `lib/tax-admin.js:19-25` (inv:180) |  | components/admin/TaxSettingsCard.js:11 | OK | sub-detail; covered by its section item |
| **Reset to official rates** (inv:181) | components/admin/TaxSettingsCard.js:43 | components/admin/TaxSettingsCard.js:45 | OK |  |
| **Save tax settings** — `:174-176`, `save :50-69` (inv:182) | app/api/admin/tax-settings/route.js:2 | app/api/admin/tax-settings/route.js:2 | OK |  |
| Consumers (inv:183) | app/[lang]/(site)/admin/layout.js:184 | app/[lang]/(site)/admin/tax-report/page.js:3 | OK |  |
| API: `app/api/admin/shipping-zones/route.js` (GET `:17`, POST `:34`). Store `lib/shipping-zones-store.js:18-21 (inv:186) | lib/shipping-zones-store.js:3 | lib/shipping-zones-store.js:3 | OK |  |
| Explainer — `ShippingZonesCard.js:85-90` (inv:190) | app/[lang]/(site)/admin/settings/page.js:26 | app/[lang]/(site)/admin/settings/page.js:8 | OK |  |
| eShipper account status line (inv:191) | app/api/admin/orders/eshipper-shipment/route.js:51 | app/api/admin/orders/eshipper-shipment/route.js:51 | OK |  |
| Loading / error — `:101, 170` (inv:192) |  | app/api/admin/orders/eshipper-shipment/route.js:51 | OK | sub-detail; covered by its section item |
| Live rate markup (%) 0-100, step 0.1, required (inv:193) | app/api/admin/shipping-zones/route.js:3 | app/api/admin/shipping-zones/route.js:3 | OK |  |
| Local courier cost per delivery ($) 0-500 (inv:194) | app/api/admin/shipping-zones/route.js:4 | app/api/admin/shipping-zones/route.js:4 | OK |  |
| Box weight limits (kg): Small 12×9×3, Medium 12×9×9, Large 12×18×9 (0.1-70, required) (inv:195) | app/api/admin/orders/eshipper-shipment/route.js:94 | app/api/admin/orders/eshipper-shipment/route.js:94 | OK |  |
| Local cities textarea (one per line, live count) (inv:196) | app/api/admin/orders/eshipper-shipment/route.js:113 | app/api/admin/orders/eshipper-shipment/route.js:113 | OK |  |
| Read-only derived "Local postal codes (N)" (inv:197) | components/admin/ShippingZonesCard.js:10 | components/admin/ShippingZonesCard.js:12 | OK |  |
| Rural FSA rule explainer — `:141-143` (inv:198) |  | components/admin/ShippingZonesCard.js:12 | OK | sub-detail; covered by its section item |
| Last saved line — `:160-163` (inv:199) |  |  | OK |  |
| **Save shipping settings** (inv:200) | app/api/admin/shipping-zones/route.js:11 | app/api/admin/shipping-zones/route.js:11 | OK |  |
| API: `app/api/admin/integrations/route.js` (GET `:20`, POST `:31`, DELETE `:77`), `integrations/eshipper-test/ (inv:203) | lib/integration-secrets-store.js:12 | lib/integration-secrets-store.js:12 | OK |  |
| eShipper username — text (inv:207) |  | lib/integration-secrets-store.js:12 | OK | sub-detail; covered by its section item |
| eShipper password — password (inv:208) |  | lib/integration-secrets-store.js:12 | OK | sub-detail; covered by its section item |
| Google Places API key (cart address suggestions) (inv:209) |  | lib/integration-secrets-store.js:12 | OK | sub-detail; covered by its section item |
| B2 Key ID — text (inv:210) |  | lib/integration-secrets-store.js:12 | OK | sub-detail; covered by its section item |
| B2 Application Key (write-only) (inv:211) |  | lib/integration-secrets-store.js:12 | OK | sub-detail; covered by its section item |
| B2 bucket name — text (inv:212) |  | lib/integration-secrets-store.js:12 | OK | sub-detail; covered by its section item |
| B2 S3 endpoint — text (inv:213) |  | lib/integration-secrets-store.js:12 | OK | sub-detail; covered by its section item |
| B2 region — text (inv:214) |  | lib/integration-secrets-store.js:12 | OK | sub-detail; covered by its section item |
| B2 sub-header and status — `:179-187` (inv:218) |  |  | OK |  |
| Per-field input — `:188-201` (inv:219) |  |  | OK |  |
| Per-field **Clear** (only when source=settings) (inv:220) | app/api/admin/orders/eshipper-shipment/route.js:233 | app/api/admin/orders/eshipper-shipment/route.js:233 | OK |  |
| Per-field status line — `:208-210`, `statusText :28-36` (inv:221) | components/admin/IntegrationsCard.js:28 | components/admin/IntegrationsCard.js:31 | OK |  |
| **Live eShipper labels** switch block (inv:222) | components/admin/IntegrationsCard.js:133 | components/admin/IntegrationsCard.js:151 | OK |  |
| Last saved line — `:237-240` (inv:223) |  | components/admin/IntegrationsCard.js:151 | OK | sub-detail; covered by its section item |
| **Test B2 connection** — `:242-244`, `testB2 :118-130` (inv:224) | components/admin/IntegrationsCard.js:118 | components/admin/IntegrationsCard.js:135 | OK |  |
| **Test eShipper login** — `:245-247`, `testLogin :103-115` (inv:225) | components/admin/IntegrationsCard.js:103 | components/admin/IntegrationsCard.js:120 | OK |  |
| **Save integrations** (submit) (inv:226) |  |  | OK |  |
| Consumers (inv:227) |  | components/admin/IntegrationsCard.js:120 | OK | sub-detail; covered by its section item |
| API: `app/api/admin/custom-shipping/route.js`. GET `settings/customShipping` (defaults if no doc: Standard $14 (inv:230) | app/api/admin/custom-shipping/route.js:13 | app/api/admin/custom-shipping/route.js:13 | OK |  |
| Loading — `page.js:1250` (inv:234) |  | app/api/admin/custom-shipping/route.js:13 | OK | sub-detail; covered by its section item |
| Explainer — `:1259-1264` (inv:235) |  |  | OK |  |
| **+ Add Shipping Class** — `:1267-1274`, `addClass :1228-1240` (inv:236) | app/[lang]/(site)/admin/settings/page.js:794 | app/[lang]/(site)/admin/settings/page.js:675 | OK | wired; wording changed (old: "+ Add Shipping Class") |
| Row fields — `:1292-1336` (inv:237) |  | app/[lang]/(site)/admin/settings/page.js:675 | OK | sub-detail; covered by its section item |
| Row **✕** remove — `:1338-1345` (inv:238) |  | app/[lang]/(site)/admin/settings/page.js:675 | OK | sub-detail; covered by its section item |
| **Save Custom Print Shipping Classes** (inv:239) | app/[lang]/(site)/account/page.js:85 | app/[lang]/(site)/account/page.js:88 | OK | wired; wording changed (old: "Save Custom Print Shipping Classes") |
| `active` flag — `:1237` (inv:240) | app/[lang]/(site)/admin/settings/page.js:26 | app/[lang]/(site)/admin/settings/page.js:8 | OK |  |
| API: `app/api/admin/apparel-shipping/route.js`. GET `settings/apparelShipping` (defaults: Standard $9.99 + $1. (inv:243) | app/api/admin/apparel-shipping/route.js:13 | app/api/admin/apparel-shipping/route.js:13 | OK |  |
| Same UI as §15: add (`:1055-1067`, defaults `class-<ts>`, "New Apparel Shipping Class", 12.99/2.00/"3-5 days") (inv:244) |  |  | OK |  |
| The explainer has two paragraphs (`:1086-1091`). The first says "If Print products are in cart, SinaLite print (inv:245) |  |  | OK |  |
| `app/api/admin/shipping-adjustments/route.js`: GET only, admin only, `no-store`. It returns `adjustmentsOvervi (inv:248) | app/api/admin/shipping-adjustments/route.js:3 | app/api/admin/shipping-adjustments/route.js:3 | OK |  |
| UI: `components/admin/ShippingAdjustmentsCard.js` on the **Admin Dashboard** (`app/[lang]/(site)/admin/page.js (inv:249) | app/[lang]/(site)/admin/page.js:10 | app/[lang]/(site)/admin/page.js:12 | OK |  |
| **Dangling setting:** the card and `EshipperShipmentCard.js:25,115` refer to "Admin → Settings → **Show cost & (inv:250) | app/[lang]/(site)/admin/orders/page.js:699 | app/[lang]/(site)/admin/orders/page.js:731 | OK |  |
| Stripe (enabled, mode, pk/sk test+live, whsec) (inv:258) | app/[lang]/(site)/admin/settings/page.js:149 | app/[lang]/(site)/admin/settings/page.js:214 | OK |  |
| SinaLite auto-submit, clientId/secret, useLiveApi (inv:259) | app/[lang]/(site)/admin/settings/page.js:73 | app/[lang]/(site)/admin/settings/page.js:137 | OK |  |
| S&S keys — `/api/admin/ss/credentials` GET/POST/DELETE (inv:260) | components/admin/SsApiKeysCard.js:4 | components/admin/SsApiKeysCard.js:4 | OK |  |
| Google Merchant key + ID; register (inv:261) | components/admin/GoogleMerchantCard.js:5 | components/admin/GoogleMerchantCard.js:5 | OK |  |
| Custom print pricing — `/api/admin/custom-print-settings` GET/POST (inv:262) | app/[lang]/(site)/admin/products/new/page.js:36 | app/[lang]/(site)/admin/products/new/page.js:51 | OK |  |
| Sales tax — `/api/admin/tax-settings` GET/POST (inv:263) | components/admin/TaxSettingsCard.js:5 | components/admin/TaxSettingsCard.js:5 | OK |  |
| Shipping zones — `/api/admin/shipping-zones` GET/POST (inv:264) | components/admin/ShippingZonesCard.js:6 | components/admin/ShippingZonesCard.js:6 | OK |  |
| Integrations (eShipper, Places, B2, live labels) (inv:265) | components/admin/IntegrationsCard.js:4 | components/admin/IntegrationsCard.js:4 | OK |  |
| In-house print shipping classes (inv:266) | app/[lang]/(site)/admin/settings/page.js:1198 | app/[lang]/(site)/admin/settings/page.js:787 | OK |  |
| Apparel shipping classes — `/api/admin/apparel-shipping` GET/POST (inv:267) | app/[lang]/(site)/admin/settings/page.js:1025 | app/[lang]/(site)/admin/settings/page.js:706 | OK |  |
| `window.confirm`: Remove S&S keys (`SsApiKeysCard.js:60`), Remove Google key (`GoogleMerchantCard.js:98`), Cle (inv:272) | app/[lang]/(site)/admin/settings/page.js:24 | app/[lang]/(site)/admin/settings/page.js:18 | OK |  |
| `alert()`: SinaLite webhook copied (`page.js:547`), SinaLite toggle and save failures (`:108,112,137,140`), bo (inv:273) | app/[lang]/(site)/account/forgot/page.js:111 | app/api/admin/nav-counts/route.js:1 | OK |  |
| No confirm (easy to miss if the redesign adds them, or loses them): Stripe mode switch to Live, Stripe enable  (inv:274) |  | app/api/admin/nav-counts/route.js:1 | OK | sub-detail; covered by its section item |
| External services touched from this page: **Stripe** (balance test), **S&S** (key check), **Google Merchant**  (inv:275) |  |  | OK |  |
| Keyboard: Enter submits the enclosing form (Stripe form covers the SinaLite inputs; S&S, Merchant, Tax, Zones  (inv:276) |  | app/api/admin/nav-counts/route.js:1 | OK | sub-detail; covered by its section item |
| No polling or auto-refresh on Settings. There is one automatic external call: the Merchant `?check=1` on mount (inv:277) | app/api/admin/apparel-orders/[id]/code/route.js:3 | app/api/admin/apparel-orders/[id]/code/route.js:3 | OK |  |
| `components/Header.js` is the **site navbar**. It must stay untouched. The account pages render it themselves  (inv:285) |  |  | OK | sub-detail; covered by its section item |
| Top bar link "Track order" → `/account` (`Header.js:354-356`). (inv:288) |  |  | OK |  |
| Signed-in avatar button (email initial + chevron) toggling `accountMenuOpen` (`:660-692`), with a dropdown (`: (inv:289) | components/Header.js:90 | components/Header.js:90 | OK |  |
| Signed-out "Sign in" link → `/account/login` (`:786-801`). (inv:290) | app/[lang]/(site)/account/forgot/page.js:169 | app/[lang]/(site)/account/forgot/page.js:169 | OK |  |
| Language toggle `LanguageSwitchToggle` next to login (`:808`); mobile menu Admin Portal (`:1224-1226`) and `La (inv:291) | components/Header.js:46 | components/Header.js:46 | OK |  |
| Everything below the `<Header />` and above the `<Footer />` in `account/page.js` (`:401-1505`) is the **accou (inv:293) |  | components/Header.js:46 | OK | sub-detail; covered by its section item |
| **Access:** any signed-in user (`useAuth`). Not signed in → `router.push("/account/login")` (`:179-183`). Load (inv:297) | app/[lang]/(site)/account/forgot/page.js:12 | app/[lang]/(site)/account/forgot/page.js:12 | OK |  |
| **Query string:** `?tab=overview\|orders\|addresses\|profile` and `?filter=all\|paid\|pending`, read once on mount  (inv:299) | app/[lang]/(site)/account/page.js:67 | app/[lang]/(site)/account/page.js:66 | OK |  |
| **i18n:** all text goes through `t()` (`useT`) with EN/FR (`:50-52`). French gets extra wrapping styles via `f (inv:301) | app/[lang]/(site)/account/page.js:9 | app/[lang]/(site)/account/page.js:10 | OK |  |
| Four client Firestore queries, merged by id, and sorted by `createdAt` descending: (inv:304) | app/api/admin/apparel/route.js:20 | app/api/admin/apparel/route.js:20 | OK |  |
| `orders` where `userId == uid` (inv:305) | app/[lang]/(site)/account/page.js:58 | app/[lang]/(site)/account/page.js:57 | OK |  |
| `orders` where `shippingAddress.ShipEmail == email` (inv:306) | app/api/admin/orders/submit-sinalite/route.js:21 | app/api/admin/orders/submit-sinalite/route.js:21 | OK |  |
| `pendingOrders` where `userId == uid` (flag `isPendingCollection: true`) (inv:307) | app/[lang]/(site)/account/page.js:204 | app/[lang]/(site)/account/page.js:228 | OK |  |
| `pendingOrders` where `shippingAddress.ShipEmail == email` (inv:308) | app/[lang]/(site)/account/page.js:216 | app/[lang]/(site)/account/page.js:240 | OK |  |
| A failure in one query is logged and does not block the others. **The orders re-fetch every time the tab chang (inv:309) | app/[lang]/(site)/account/page.js:67 | app/[lang]/(site)/account/page.js:66 | OK |  |
| Paid vs pending (`:383-390`): pending if it came from `pendingOrders`, or `paymentStatus === "pending"`, or `s (inv:311) | app/api/admin/orders/delete-abandoned/route.js:19 | app/api/admin/orders/delete-abandoned/route.js:19 | OK |  |
| KPIs (`:393-395`): active = paid and not completed/shipped/delivered; completed; total spent = the sum of `tot (inv:312) | app/[lang]/(site)/account/page.js:395 | app/[lang]/(site)/account/page.js:412 | OK |  |
| Avatar initial, "Welcome, <name or email prefix>", "Commercial account" badge, email • company. (inv:315) |  |  | OK |  |
| KPI tiles: Confirmed orders (paid count), **Pending** (only if > 0; **clickable**: goes to the Orders tab with (inv:316) |  |  | OK |  |
| Tabs: Overview, Orders (with a badge "N pending" when pending > 0, plus the paid count bubble, `:578-604`), Ad (inv:319) |  |  | OK |  |
| **Sign out** → `logout()` then `router.push("/")` (`:290-297, 648-661`). (inv:320) | app/[lang]/(site)/account/page.js:48 | app/[lang]/(site)/account/page.js:49 | OK |  |
| Responsive: `.account-grid` becomes 1 column at ≤ 900px (`:1509-1516`). (inv:321) |  | app/[lang]/(site)/account/page.js:49 | OK | sub-detail; covered by its section item |
| Promo card "designer" (eyebrow/title/text) with CTA → `/products?category=apparel-promotional-wear` (`:671-695 (inv:324) | app/[lang]/(site)/account/page.js:692 | app/[lang]/(site)/account/page.js:949 | OK |  |
| Recent orders (the first 4) (`:698-800`): "View all" → Orders tab. States: loading text, empty (Package icon + (inv:325) | app/[lang]/(site)/account/page.js:10 | app/[lang]/(site)/account/page.js:11 | OK |  |
| Title/subtitle. Filter pills **All (n) / Paid (n) / Pending (n)** (`:816-865`). (inv:328) |  |  | OK | sub-detail; covered by its section item |
| States: loading spinner; empty per filter (pending / paid / all texts) with **Browse products** → `/products`  (inv:329) |  |  | OK |  |
| Per order card (`:894-1226`): (inv:330) |  |  | OK | sub-detail; covered by its section item |
| **Payment pending banner** with **Complete payment** (`:917-967`): POST `/api/checkout/resume {orderId}` (`:73 (inv:331) | app/[lang]/(site)/account/page.js:9 | app/[lang]/(site)/account/page.js:10 | OK |  |
| Header: "Checkout #X" (unpaid) or "Order #X", using `customerOrderNumber(id)` (`-SINALITE` suffix shown as `-P (inv:332) | app/[lang]/(site)/account/page.js:10 | app/[lang]/(site)/account/page.js:11 | OK |  |
| **Store pickup banner** if `isPickup \|\| fulfillmentMethod === "pickup" \|\| ShipMethod` contains "pickup" (`:102 (inv:333) | app/api/admin/tax-report/route.js:14 | app/api/admin/tax-report/route.js:14 | OK |  |
| **Tracking banner** if any of `trackingNumber`, `shippingTrackingNumber` or `sinaliteTrackingNumber` is set, o (inv:334) | app/[lang]/(site)/account/page.js:10 | app/[lang]/(site)/account/page.js:11 | OK |  |
| **Items** (`:1105-1186`): image (`image \|\| mockupUrl \|\|` logo fallback), name, qty • optionSummary, **Review p (inv:335) | app/[lang]/(site)/account/page.js:1119 | app/[lang]/(site)/account/page.js:639 | OK |  |
| **Money breakdown** (`:1188-1222`): Subtotal; Promo discount (`promoCode.code`, `totals.discount \|\| promoCode. (inv:336) | app/[lang]/(site)/account/page.js:7 | app/[lang]/(site)/account/page.js:8 | OK |  |
| Provider names must never reach the customer. This is an owner rule (SinaLite must be invisible to customers). (inv:337) |  | app/[lang]/(site)/account/page.js:8 | OK | sub-detail; covered by its section item |
| **Add address** toggles an inline form (`:1242-1291`): Label (required), Phone (required), Address line 1 (req (inv:340) |  |  | OK |  |
| Save (`handleAddAddress :325-365`): writes **`users/{uid}.addresses`** (the full array) with the client Firest (inv:341) | app/[lang]/(site)/account/page.js:14 | app/[lang]/(site)/account/page.js:15 | OK |  |
| **Cancel** closes the form. (inv:342) |  |  | OK |  |
| Empty state (MapPin, text) (`:1293-1298`). Cards show the Default badge, name, lines, city/province/postal, co (inv:343) |  | app/[lang]/(site)/account/page.js:15 | OK | sub-detail; covered by its section item |
| **Delete** (`:1344-1359`, `:367-380`): **no confirm**. If the default is removed, the first remaining address  (inv:344) |  |  | OK |  |
| There is no edit of an existing address and no "make default" on an existing one (not features today). (inv:345) |  | app/[lang]/(site)/account/page.js:15 | OK | sub-detail; covered by its section item |
| View mode: Full name, Email, Company ("Not specified"), Phone. (inv:348) |  |  | OK |  |
| **Edit profile** → form: Full name (required), Company, Phone, Email (disabled, read-only). **Save changes** → (inv:349) | app/[lang]/(site)/account/page.js:14 | app/[lang]/(site)/account/page.js:15 | OK |  |
| **Change password** form (`:1448-1500`): New + Confirm (minLength 6), client checks mismatch and < 6 (`:115-12 (inv:350) | app/[lang]/(site)/account/page.js:13 | app/[lang]/(site)/account/page.js:14 | OK |  |
| Note: register requires ≥ 8 characters (`register/page.js:37`), but change-password allows ≥ 6. This inconsist (inv:351) |  | app/[lang]/(site)/account/page.js:14 | OK | sub-detail; covered by its section item |
| No Header or Footer. Glass panel with a framer-motion fade/scale (`:56-60`), logo, subtitle. (inv:354) |  |  | OK | sub-detail; covered by its section item |
| Signed in already → `router.push("/account")` (`:22-25`). **Admins are also sent to `/account`, not `/admin`.* (inv:355) |  |  | OK | sub-detail; covered by its section item |
| Fields: Email (type email, Mail icon), Password (Lock icon), link **Forgot password?** → `/account/forgot` (`: (inv:356) | app/[lang]/(site)/account/login/page.js:129 | app/[lang]/(site)/account/login/page.js:129 | OK |  |
| Submit → `login(email,password)` (Firebase Auth, `lib/auth-context`), then `/account`. Errors: invalid credent (inv:357) | app/api/admin/integrations/eshipper-test/route.js:1 | app/api/admin/integrations/eshipper-test/route.js:1 | OK |  |
| Link "No account? Create one" → `/account/register`. (inv:358) | app/[lang]/(site)/account/login/page.js:177 | app/[lang]/(site)/account/login/page.js:177 | OK |  |
| Same shell. Already signed in → `/account`. (inv:361) |  |  | OK | sub-detail; covered by its section item |
| Fields: Full name, Email, Password, Confirm password. Client checks: mismatch; length < 8. (inv:362) |  |  | OK | sub-detail; covered by its section item |
| Submit → `register(name,email,password)` (creates the Firebase Auth user plus the `users/{uid}` doc in auth-co (inv:363) | app/api/admin/merchant/register/route.js:7 | app/api/admin/merchant/register/route.js:7 | OK |  |
| Link → `/account/login`. (inv:364) | app/[lang]/(site)/account/forgot/page.js:169 | app/[lang]/(site)/account/forgot/page.js:169 | OK |  |
| Same shell. The logo links home (`aria-label`). (inv:367) |  |  | OK | sub-detail; covered by its section item |
| Email input → `resetPassword(address, lang)`. Firebase sends the email; in French it uses Firebase's FR templa (inv:368) | app/[lang]/(site)/account/forgot/page.js:3 | app/[lang]/(site)/account/forgot/page.js:3 | OK |  |
| **Always shows the same "sent" message whether or not the account exists** (`auth/user-not-found` is treated a (inv:369) |  |  | OK |  |
| Errors: invalid/missing email, too many requests, generic. `role=status` / `role=alert`. (inv:370) |  | app/[lang]/(site)/account/forgot/page.js:3 | OK | sub-detail; covered by its section item |
| Link **Back to login**. (inv:371) |  | app/[lang]/(site)/account/forgot/page.js:3 | OK | sub-detail; covered by its section item |
| Renders Header + Footer. `Suspense` fallback "loading" text (`:159-163`). (inv:374) |  |  | OK |  |
| Query params: **`orderId`** and **`session_id`** (Stripe) (`:20-21`). (inv:375) | app/api/checkout/confirm/route.js:9 | app/api/checkout/confirm/route.js:9 | OK |  |
| On mount: **`clearCart()` always** (`:27`). Then GET `/api/checkout/confirm?orderId=…&session_id=…`. That rout (inv:376) | app/[lang]/(site)/checkout/success/page.js:16 | app/[lang]/(site)/checkout/success/page.js:16 | OK |  |
| **Polling:** on HTTP 202 (Stripe still settling) it retries every 3 s, at most 6 tries (`:43`). Cleanup on unm (inv:377) |  | app/[lang]/(site)/checkout/success/page.js:16 | OK | sub-detail; covered by its section item |
| On success: **`trackPurchase(orderId \|\| sessionId, orders)`**, the Google Ads / GA purchase event, sent once ( (inv:378) | app/[lang]/(site)/checkout/success/page.js:7 | app/[lang]/(site)/checkout/success/page.js:7 | OK |  |
| `OrderSummary` (`:115-152`): "Order number" or "Order numbers" (a **mixed cart is split into parts**, e.g. a p (inv:379) | app/api/admin/orders/submit-ss/route.js:35 | app/api/admin/orders/submit-ss/route.js:35 | OK |  |
| Fallback when confirm hasn't returned orders yet but `orderId` exists: "Tracking ID" box with `customerOrderNu (inv:380) | app/[lang]/(site)/account/page.js:10 | app/[lang]/(site)/account/page.js:11 | OK |  |
| Buttons: **View order** → `/account`; **Continue shopping** → `/`. (inv:381) |  |  | OK |  |
| `?tab=` / `?filter=` deep links on `/account` (`account/page.js:164-176`) and the clickable Pending KPI tile ( (inv:384) |  |  | OK | sub-detail; covered by its section item |
| The success page's 202 retry loop, the one-time `trackPurchase`, `clearCart` on mount, and multi-part order nu (inv:385) | app/[lang]/(site)/checkout/success/page.js:7 | app/[lang]/(site)/checkout/success/page.js:7 | OK |  |
| Provider-name scrubbing (`customerCarrierName`, `customerTrackingUrl`, `customerOrderNumber` `-SINALITE`→`-PRI (inv:386) | app/[lang]/(site)/account/page.js:10 | app/[lang]/(site)/account/page.js:11 | OK |  |
| Four-query order merge (by uid **and** by ship email, across `orders` and `pendingOrders`), so guest-checkout  (inv:387) | app/api/admin/dashboard/route.js:1 | app/api/admin/dashboard/route.js:1 | OK |  |
| Resume payment for pending checkouts (both the Overview "Pay Now" and the Orders "Complete payment"). (inv:388) |  |  | OK |  |
| Pickup ready box with the hard-coded store address, phone and Maps link; both status spellings READY_TO_PICKUP (inv:389) |  | app/api/admin/dashboard/route.js:1 | OK | sub-detail; covered by its section item |
| Per-province tax lines (`orderTaxLines`) and "Total paid" vs "Total due". (inv:390) | app/[lang]/(site)/account/page.js:7 | app/[lang]/(site)/account/page.js:8 | OK |  |
| Proof review link (`item.reviewURL`) and artwork file links per item. (inv:391) | app/api/admin/dashboard/route.js:27 | app/api/admin/dashboard/route.js:27 | OK |  |
| Forgot-password anti-enumeration behaviour; login's single "invalid" message. (inv:392) |  |  | OK |  |
| FR/EN: every string via `t()`; FR date formatting; FR-only wrapping styles. (inv:393) |  | app/api/admin/dashboard/route.js:27 | OK | sub-detail; covered by its section item |
| Pages/routes in scope: **6 pages** (`/admin/settings`, `/account`, `/account/login`, `/account/register`, `/ac (inv:398) | app/[lang]/(site)/admin/layout.js:84 | components/admin/shell/AdminShell.js:207 | INFO | summary/scope text, not a feature |
| Settings cards: **14** (Stripe header toggle, Environment mode, API credentials, Stripe webhook, SinaLite webh (inv:399) |  |  | INFO | summary/scope text, not a feature |
| Editable settings (distinct persisted keys): Stripe 7, SinaLite 4, S&S 2, Merchant 2, custom print 3, tax 1 GS (inv:400) | app/api/admin/apparel-shipping/route.js:18 | app/api/admin/apparel-shipping/route.js:18 | INFO | summary/scope text, not a feature |
| Settings action buttons: **25** (Stripe enable, Test mode, Live mode, Show key, Test Stripe, Copy Stripe URL,  (inv:401) |  |  | INFO | summary/scope text, not a feature |
| Account tabs: **4** (+ 3 order filters). Portal actions: about **20**. (inv:402) |  |  | INFO | summary/scope text, not a feature |
| **shop-business.md** | | | | |
| plus their components and APIs (`/api/admin/{promos,merchant,search-console,sync,sync-prices,tax-report,users, (inv:4) | app/api/admin/orders/shipping-methods/route.js:44 | app/api/admin/orders/shipping-methods/route.js:44 | INFO | summary/scope text, not a feature |
| Paths are relative to the repo root. `P:` = `app/[lang]/(site)/admin/`. Line numbers are from the 2026-12-23 w (inv:5) |  |  | INFO | summary/scope text, not a feature |
| All pages are client components under the admin layout. Layout shows "Verifying Apex Administrator Permissions (inv:15) |  |  | OK | wired; wording changed (old: "Verifying Apex Administrator Permissions...") |
| Not signed in → `router.push("/account/login")` (inv:16) | app/[lang]/(site)/account/forgot/page.js:169 | app/[lang]/(site)/account/forgot/page.js:169 | OK |  |
| Not admin and not allowed staff → "Access Denied" screen with **Go to Account** link and **Sign Out** button (inv:17) |  |  | OK | wired; wording changed (old: "Go to Account") |
| Limited staff (`staff` claim, `lib/admin-areas.js`): only area today is `merchant` (label "Google Merchant onl (inv:18) | app/[lang]/(site)/admin/layout.js:9 | app/[lang]/(site)/admin/merchant/page.js:16 | OK |  |
| Sidebar hides items staff can't open (filters by `areaAllowsPath`) (inv:19) | app/[lang]/(site)/admin/layout.js:9 | components/admin/shell/AdminShell.js:16 | OK |  |
| Sidebar entries for this scope: ORDERS & FULFILLMENT → "Tax Report"; MARKETING & PROMOTIONS → "Promo Codes & D (inv:20) |  |  | OK | wired; wording changed (old: "Promo Codes & Discounts", "Users & Admin Access") |
| Phone layout: every admin `<table>` gets `admin-card-table` class and `data-label` per cell from its `<thead>` (inv:21) |  |  | OK | server/lib/rules: unchanged (diff vs backup) |
| Mobile nav drawer closes on Escape (inv:22) |  |  | OK | server/lib/rules: unchanged (diff vs backup) |
| All API calls go through `adminFetch` (adds `Authorization: Bearer <Firebase ID token>`) (inv:23) | app/api/admin/orders/eshipper-shipment/label/route.js:6 | app/api/admin/orders/eshipper-shipment/label/route.js:6 | OK |  |
| Server gates: `requireAdmin` = custom claim `admin:true` **or** Firestore `users/{uid}.role=="admin"`; `requir (inv:24) | lib/admin-auth.js:10 | lib/admin-auth.js:10 | OK |  |
| "Local machine" = `NODE_ENV!=="production"` or `APEX_LOCAL_PREVIEW=1` (inv:25) | components/ProductsCatalog.js:161 | components/ProductsCatalog.js:161 | OK |  |
| File `P:promos/page.js` (1288 lines). Components: `components/admin/PromoCustomerPicker.js`, `components/admin (inv:31) | app/[lang]/(site)/admin/promos/page.js:37 | app/[lang]/(site)/admin/promos/page.js:10 | INFO | summary/scope text, not a feature |
| API: `app/api/admin/promos/route.js`, `app/api/admin/promos/email/route.js`. Access: **full admin only** (ever (inv:32) | app/api/admin/apparel/category-pages/route.js:5 | app/api/admin/apparel/category-pages/route.js:5 | INFO | summary/scope text, not a feature |
| `GET /api/admin/promos` → Firestore `promoCodes` ordered by `createdAt desc` (route :27-50). (inv:35) | app/[lang]/(site)/admin/promos/page.js:34 | app/[lang]/(site)/admin/promos/page.js:4 | OK |  |
| Client Firestore reads (rules allow admin): `categories` (type print) + `apparel_categories` (name suffixed "  (inv:36) | app/[lang]/(site)/admin/promos/page.js:42 | app/[lang]/(site)/admin/promos/page.js:25 | OK |  |
| Client Firestore reads: `products` + `apparel_products` (name suffixed " (Apparel)"; falls back to `sinalite.n (inv:37) | app/api/admin/apparel/route.js:13 | app/api/admin/apparel/route.js:13 | OK |  |
| Each read `.catch`es to empty so one missing collection doesn't break the page. (inv:38) |  | app/api/admin/apparel/route.js:13 | OK | sub-detail; covered by its section item |
| Title "Promo Codes & Discounts", subtitle (:348-354). (inv:41) |  |  | OK | wired; wording changed (old: "Promo Codes & Discounts") |
| **Create Promo Code** button → opens create modal (:357-374). (inv:42) |  |  | OK |  |
| Green success banner, auto-clears after 5 s (:262-263, :378-383). Messages: "Promo code updated successfully!" (inv:45) |  |  | OK |  |
| Red error banner (load errors) (:385-390). (inv:46) |  |  | OK | sub-detail; covered by its section item |
| `alert()` used for: save failures (:268), "Choose the customer this code is for." (:208), email-on-create fail (inv:47) | app/[lang]/(site)/account/forgot/page.js:111 | app/api/admin/nav-counts/route.js:1 | OK |  |
| Total Coupons ("Created campaigns") (inv:52) |  |  | OK |  |
| Active Codes ("Ready to redeem in checkout") (inv:53) | app/api/admin/orders/send-recovery-email/route.js:5 | app/api/admin/orders/send-recovery-email/route.js:5 | OK | wired; wording changed (old: "Ready to redeem in checkout") |
| Total Redemptions ("Orders completed with discounts") (inv:54) | app/api/admin/promos/route.js:165 | app/api/admin/promos/route.js:165 | OK | wired; wording changed (old: "Orders completed with discounts") |
| Search box "Search code or description..." — matches `code`, `description`, **`customerEmail`, `customerName`* (inv:57) | app/api/admin/promos/route.js:66 | app/api/admin/promos/route.js:66 | OK | wired; wording changed (old: "Search code or description...") |
| **Scope** select: All Scopes / Site-wide / Category-wise / Product-wise (`p.scope`). (inv:58) |  |  | OK |  |
| **Status** select: All Statuses / Active Only (active & not expired) / Inactive Only (`!isActive`) / Expired O (inv:59) | app/api/admin/orders/send-recovery-email/route.js:53 | app/api/admin/orders/send-recovery-email/route.js:53 | OK |  |
| **Refresh** button → `fetchData` (:464-470). (inv:60) | app/[lang]/(site)/admin/products/new/page.js:91 | app/[lang]/(site)/admin/products/new/page.js:109 | OK |  |
| No pagination, no sort control (list order = server `createdAt desc`). (inv:61) | app/api/admin/apparel/route.js:20 | app/api/admin/apparel/route.js:20 | OK |  |
| Loading: spinner card "Loading promo codes..." (:475-479). (inv:64) |  |  | OK | wired; wording changed (old: "Loading promo codes...") |
| Empty: "No promo codes found" + context text (filters active → "No promo codes match your current filters…"; e (inv:65) |  |  | OK |  |
| **Promo Code**: monospace code; **Copy** button (clipboard; check icon for 2 s) (:132-136, :533-539); if `cust (inv:68) | app/[lang]/(site)/admin/promos/page.js:62 | app/[lang]/(site)/admin/promos/page.js:45 | OK |  |
| **Discount** pill: Free shipping → "FREE SHIPPING · {Custom Apparel\|Print Products\|All products}" (from `freeS (inv:69) | app/api/admin/orders/send-recovery-email/route.js:4 | app/api/admin/orders/send-recovery-email/route.js:4 | OK |  |
| **Scope**: "Entire Site" / "{n} Categories" + resolved names / "{n} Products" + resolved names (ids shown if n (inv:70) |  |  | OK |  |
| **Usage**: "1 use per customer" / "Max N per customer" / "Multiple per customer (unlimited)"; "Max N total sit (inv:71) |  |  | OK |  |
| **Redemptions**: `usedCount` [/ `maxSiteUses`] "orders" (:639-649). (inv:72) | app/api/admin/promos/route.js:74 | app/api/admin/promos/route.js:74 | OK |  |
| **Status / Expiry**: Expired (wins) / Active / Disabled; "Exp: {date}" or "No expiry" (:652-672). (inv:73) |  |  | OK | wired; wording changed (old: "Status / Expiry") |
| **Actions** (:675-722): (inv:74) |  |  | OK |  |
| **Disable / Enable** → `PATCH /api/admin/promos {id,isActive}`; optimistic local update on success; 409 alert  (inv:75) | app/[lang]/(site)/admin/promos/page.js:77 | app/[lang]/(site)/admin/promos/page.js:4 | OK |  |
| **Email** (Mail icon, only for customer-specific codes; spinner while sending) → opens email preview dialog (§ (inv:76) |  |  | OK |  |
| **Edit** (pencil) → edit modal prefilled (:180-202). (inv:77) |  |  | OK |  |
| **Delete** (trash) → `confirm('Are you sure you want to permanently delete promo code "X"?')` → `DELETE /api/a (inv:78) | app/[lang]/(site)/admin/promos/page.js:94 | app/[lang]/(site)/admin/promos/page.js:4 | OK |  |
| Create defaults (:149-178): auto mode, prefix APEX, code pre-generated `APEX-XXXX{YY}` (alphabet without I/O/0 (inv:81) |  |  | OK |  |
| Edit (:180-202): code mode switches to manual, `freeShippingAppliesTo` defaults "all", audience from `customer (inv:82) | app/api/admin/promos/route.js:76 | app/api/admin/promos/route.js:76 | OK |  |
| **Promo Code Generation Mode** radio: Auto-Generate (regenerates immediately) / Manual Entry (:776-805). (inv:85) |  |  | OK |  |
| **Code** text, forced uppercase, required, placeholder "e.g. APEX-SAVE20"; **Regenerate** button in auto mode  (inv:86) | app/[lang]/(site)/admin/promos/page.js:61 | app/[lang]/(site)/admin/promos/page.js:44 | OK |  |
| **Campaign Description (Internal Note)** (:839-849). (inv:87) |  |  | OK | wired; wording changed (old: "Campaign Description (Internal Note)") |
| **Who can use this code?** — `PromoCustomerPicker` (hidden when type = Free Shipping) (:854-864): (inv:88) | app/[lang]/(site)/admin/promos/page.js:37 | app/[lang]/(site)/admin/promos/page.js:10 | OK |  |
| Cards **Everyone** ("Any customer with the code") / **One customer** ("Only works on their account") (`PromoCu (inv:89) | app/[lang]/(site)/admin/promos/page.js:37 | app/[lang]/(site)/admin/promos/page.js:10 | OK |  |
| One customer + none chosen: lazily loads `GET /api/admin/users` (only users with email) (:24-36); search "Sear (inv:90) | app/api/admin/users/route.js:99 | app/api/admin/users/route.js:99 | OK |  |
| Chosen customer chip with avatar initial, name, email, **X** "Choose a different customer" (:76-85). (inv:91) |  |  | OK |  |
| Create only: checkbox "Email this code to {email} when I create it" + optional personal message textarea (max  (inv:92) |  |  | OK |  |
| **Discount Calculation** select: Percentage Discount (% OFF) / Flat Dollar Amount ($ CAD OFF) / Free Shipping  (inv:93) |  |  | OK |  |
| Free Shipping → **Free Shipping applies to**: Custom Apparel / Print Products / All products (:889-904). Other (inv:94) |  |  | OK |  |
| Free Shipping explainer: only one active at a time, fills site banner "🚚 FREE SHIPPING on {X} orders over $…  (inv:95) |  | app/api/admin/users/route.js:99 | OK | sub-detail; covered by its section item |
| **Promo Code Scope** (hidden for Free Shipping): Site-Wide / Category-Wise / Product-Wise cards (:940-1014). (inv:96) |  |  | OK | wired; wording changed (old: "Promo Code Scope") |
| Category picker: "{n} selected", **Select All**, **Deselect All**, filter box, checkbox list of all print+appa (inv:97) |  |  | OK |  |
| Product picker: "{n} selected", **Clear Selection**, search "product name or SKU" (actually matches name only) (inv:98) |  |  | OK | wired; wording changed (old: "product name or SKU") |
| **Customer Usage Limit** radio: One per customer (1 order per email) / Multiple per customer → optional "Max u (inv:99) |  |  | OK |  |
| **Total Max Site Redemptions** (blank = unlimited) (:1185-1197). (inv:100) |  |  | OK | wired; wording changed (old: "Total Max Site Redemptions") |
| **Minimum Order Subtotal (CAD)** — label changes for Free Shipping to "Free shipping from (minimum order value (inv:101) |  |  | OK |  |
| **Expiry Date** (date) (:1219-1229). (inv:102) |  |  | OK |  |
| **Enable & Activate Code Immediately** checkbox (:1232-1240). (inv:103) |  |  | OK | wired; wording changed (old: "Enable & Activate Code Immediately") |
| Submit label: "Update Promo Code" / "Create & Email Code" (customer + sendEmail) / "Save & Publish Promo Code" (inv:104) |  |  | OK | wired; wording changed (old: "Create & Email Code", "Save & Publish Promo Code") |
| Save (:204-272): create = `POST /api/admin/promos`, edit = `PUT /api/admin/promos {id,...}`. Free Shipping for (inv:106) | app/[lang]/(site)/admin/promos/page.js:81 | app/[lang]/(site)/admin/promos/page.js:4 | OK |  |
| Free Shipping: needs applies-to (400), can't be tied to a customer (400), **only one active** → 409 `{code:"fr (inv:109) | app/api/admin/promos/route.js:14 | app/api/admin/promos/route.js:14 | OK |  |
| After any write/delete touching a Free Shipping code: `syncFreeShippingPromo()` writes the banner summary to ` (inv:110) | lib/free-shipping-promo.js:3 | lib/free-shipping-promo.js:3 | OK |  |
| Customer codes: customer resolved server-side from Firebase Auth + `users/{uid}` (never trusts typed email); s (inv:111) | app/api/admin/promos/route.js:80 | app/api/admin/promos/route.js:80 | OK |  |
| Code uniqueness (create & on code change in edit), auto-generation retries 5× (:105-128, :252-260). (inv:112) |  |  | OK | server/lib/rules: unchanged (diff vs backup) |
| Validation: value > 0, % ≤ 100, category/product scope needs ≥ 1 selection (:130-152). (inv:113) |  |  | OK | server/lib/rules: unchanged (diff vs backup) |
| Stored fields: `code, description, discountType, discountValue, scope, applicableCategoryIds, applicableProduc (inv:114) | app/api/admin/promos/route.js:7 | app/api/admin/promos/route.js:7 | OK |  |
| PUT whitelist (:219-221). Switching away from Free Shipping clears `freeShippingAppliesTo` and needs value > 0 (inv:115) | app/api/admin/orders/send-recovery-email/route.js:4 | app/api/admin/orders/send-recovery-email/route.js:4 | OK |  |
| **Writes LIVE Firestore `promoCodes` even from localhost** (no local guard on the promo docs themselves; only  (inv:116) | app/api/admin/orders/send-recovery-email/route.js:9 | app/api/admin/orders/send-recovery-email/route.js:9 | OK |  |
| `NotifyCustomerDialog startAt="preview"` (:1269-1285): builds preview with `POST /api/admin/promos/email {id,  (inv:119) | app/[lang]/(site)/admin/promos/page.js:38 | app/[lang]/(site)/admin/promos/page.js:11 | OK |  |
| Dialog (`EmailFlow.js:33-136`): "Email preview" title, To/Subject, toggle **Email** (sandboxed iframe) / **Pla (inv:120) | app/[lang]/(site)/admin/orders/apparel/[id]/page.js:19 | app/[lang]/(site)/admin/orders/apparel/[id]/page.js:21 | OK |  |
| Send: `POST /api/admin/promos/email {id}` → `emailPromoToCustomer` → Resend (`lib/emails.js:716-720`), email i (inv:121) | lib/promo-customers.js:35 | lib/promo-customers.js:35 | OK |  |
| `APEX_LOCAL_PREVIEW=1`: email not sent, nothing written. **Plain `next dev` with a Resend key DOES send real e (inv:122) | app/[lang]/(site)/admin/orders/page.js:43 | app/[lang]/(site)/admin/orders/page.js:33 | OK |  |
| Create-with-email does the same in one call (`route.js:183-188`). (inv:123) |  | app/[lang]/(site)/admin/orders/page.js:33 | OK | sub-detail; covered by its section item |
| File `P:merchant/page.js` (270). Components: `components/admin/MerchantLiveStatus.js` (299), `components/admin (inv:129) | app/[lang]/(site)/admin/merchant/page.js:10 | app/[lang]/(site)/admin/merchant/page.js:13 | OK |  |
| `status` — Google status (inv:135) |  |  | OK | sub-detail; covered by its section item |
| `design` — Design images (inv:136) | app/api/admin/merchant/listing/route.js:101 | app/api/admin/merchant/listing/route.js:101 | OK |  |
| `items` — Feed items (inv:137) |  | app/api/admin/merchant/listing/route.js:101 | OK | sub-detail; covered by its section item |
| `settings` — Feed links & settings (inv:138) |  | app/api/admin/merchant/listing/route.js:101 | OK | sub-detail; covered by its section item |
| Tab kept in URL **`?tab=status\|design\|items\|settings`** via `history.replaceState`; read on mount; unknown/for (inv:139) | app/[lang]/(site)/admin/merchant/page.js:3 | app/[lang]/(site)/account/page.js:11 | OK |  |
| Header "Google Merchant" + hint that product-level details live in each product's "Google Merchant" tab (:126- (inv:140) |  |  | OK |  |
| `GET /api/admin/merchant/settings` (staff allowed) → `settings`, `storeMode` (:84-86). (inv:143) | app/[lang]/(site)/admin/merchant/page.js:48 | app/[lang]/(site)/admin/merchant/page.js:51 | OK |  |
| Feed is loaded lazily the first time **Feed items** opens (big list, real Google images) (:87-94). (inv:144) |  |  | OK |  |
| `GET /api/admin/merchant/status[?refresh=1]` on mount (cached 5 min server-side, `lib/merchant-status.js:10`); (inv:147) | components/admin/MerchantLiveStatus.js:54 | components/admin/MerchantLiveStatus.js:43 | OK |  |
| Not connected: "Live status from Merchant Center" + reason + link **Admin → Settings** to upload the Google ke (inv:148) |  |  | OK |  |
| Header line: "Account {merchantId} · updated {time} · clicks for {from} to {to}" (:153). (inv:149) |  | components/admin/MerchantLiveStatus.js:43 | OK | sub-detail; covered by its section item |
| Errors: alert box; collapsible "Some details couldn't be loaded" listing per-part errors except `products` (:1 (inv:150) | app/api/admin/apparel/route.js:13 | app/api/admin/apparel/route.js:13 | OK |  |
| Tiles: In Merchant Center, Approved, Pending, Disapproved (+ "N demoted"), Clicks (30 days) + impressions, Pri (inv:151) |  | app/api/admin/apparel/route.js:13 | OK | sub-detail; covered by its section item |
| Link banner: "X of Y Google items are matched to products on this website (by SKU, feed or page link)" + needs (inv:152) | app/api/admin/merchant/status/route.js:3 | app/api/admin/merchant/status/route.js:3 | OK |  |
| "Data sources:" line (name, type, input) (:193-195). (inv:153) |  |  | OK |  |
| Filter chips: All / Disapproved / Pending / With issues / Price tips / Getting clicks / Not linked (with count (inv:154) |  |  | OK |  |
| Table: image · Product (expand chevron, title, offerId · dataSource, "N issues: first") · Status badge (Approv (inv:155) | components/admin/MerchantLiveStatus.js:20 | components/admin/MerchantLiveStatus.js:21 | OK |  |
| Expanded row: per-destination status badges, every issue (severity colour bar, attribute, context, detail, "Fi (inv:156) |  |  | OK |  |
| API `app/api/admin/merchant/mockups/route.js` (staff allowed). Storage `lib/merchant-store.js` (`merchant_list (inv:159) | lib/merchant-store.js:3 | lib/merchant-store.js:3 | OK |  |
| Load `GET /mockups` → `{settings, configured, storeMode, products}`; products = S&S products with front photos (inv:160) | app/api/admin/merchant/connection/route.js:22 | app/api/admin/merchant/connection/route.js:22 | OK |  |
| Warning when Cloudinary not configured (:336). (inv:161) |  | app/api/admin/merchant/connection/route.js:22 | OK | sub-detail; covered by its section item |
| **Switch** "Send these images to Google as the main image" (on/off text); disabled for staff with "only a full (inv:162) |  |  | OK |  |
| `<details>` **Defaults by garment type**: table per `MOCKUP_KINDS` (label, hint, count) with NumFields Size %  (inv:163) | components/admin/MerchantMockups.js:11 | components/admin/MerchantMockups.js:11 | OK |  |
| **Save design image settings** (disabled unless dirty) → `POST {action:"settings", mockup}`; "Not saved yet."  (inv:164) | app/[lang]/(site)/admin/merchant/page.js:201 | app/[lang]/(site)/admin/merchant/page.js:196 | OK |  |
| Filter chips: All / each kind / Off / Adjusted by hand / Not checked yet (counts); search "Find a product"; bo (inv:165) |  |  | OK |  |
| Grid of product tiles (live CSS preview, name, kind · N colours · adjusted · checked · not in feed); **paginat (inv:166) |  |  | OK |  |
| Clicking a tile opens the **Editor dialog** (:102-271) and remembers the filtered order for Previous/Next ("No (inv:167) |  |  | OK |  |
| Header: product name (· checked), "X of N", **Previous**, **Next**, **X**. Closing via Escape, X, or backdrop  (inv:168) |  |  | OK |  |
| Big preview: drag the artwork with the pointer (clamped ±40, step 0.5) (:31-69); caption colour name · own pla (inv:169) |  | app/[lang]/(site)/admin/merchant/page.js:196 | OK | sub-detail; covered by its section item |
| Colour swatches (mini previews), orange dot = own placement, grey dot = plain photo (:189-201). (inv:170) |  | app/[lang]/(site)/admin/merchant/page.js:196 | OK | sub-detail; covered by its section item |
| **Placement** select: Automatic ({autoKind}) / each kind / "Off: plain photo, no artwork" (:204-211). (inv:171) |  |  | OK |  |
| **Size and position apply to**: All colours / Only {colour} (forced to colour when it has its own placement) ( (inv:172) |  |  | OK |  |
| Model-photo notice + **Place the artwork on it by hand** (:222-227). (inv:173) |  |  | OK |  |
| Sliders Size (40-250 %), Left/right, Up/down (:228-230); **Remove {colour}'s own placement** (:231-233). (inv:174) |  | app/[lang]/(site)/admin/merchant/page.js:196 | OK | sub-detail; covered by its section item |
| **Artwork colour, all colours** chips: Automatic / Navy text / White text; **Only for {colour}**: Same as the  (inv:175) |  |  | OK |  |
| Hints: model photo goes as lifestyle image; unsaved type defaults warning; hand-made logo photo note (:255-257 (inv:176) |  | app/[lang]/(site)/admin/merchant/page.js:196 | OK | sub-detail; covered by its section item |
| Buttons: **Save and mark checked** (`reviewed:true`), **Save**, **Mark not checked** (when reviewed), **Reset  (inv:177) |  |  | OK |  |
| Product save → `POST {action:"product", id, mockup}`; parent clears feed cache so Feed items reloads (page :20 (inv:178) |  | app/[lang]/(site)/admin/merchant/page.js:196 | OK | sub-detail; covered by its section item |
| Local note "Localhost: saves to a local test file only." (:266). (inv:179) |  |  | OK |  |
| `GET /api/admin/merchant/feed` (staff allowed) → items `{source, productId, productName, id, title, price, ava (inv:182) | app/[lang]/(site)/admin/merchant/page.js:76 | app/[lang]/(site)/admin/merchant/page.js:80 | OK |  |
| **Refresh** button (:206-208). Error text; spinner while not loaded (:210, :266). (inv:183) |  |  | OK |  |
| Chips: All / S&S apparel / Print / Apparel Catalog / Problems (counts) (:214-218). (inv:184) |  | app/[lang]/(site)/admin/merchant/page.js:80 | OK | sub-detail; covered by its section item |
| Table: image (36×45) · Item ID · Title + source tag + **Edit** (admin only) + **View** (site link with domain  (inv:185) |  |  | OK |  |
| `<details>` "Not in the feed (N)": each skipped product with reason, name is an edit link for admins only (:25 (inv:186) |  | app/[lang]/(site)/admin/merchant/page.js:80 | OK | sub-detail; covered by its section item |
| **Feed links** card: two fixed URLs with **Copy** (shows "Copied" 1.5 s) and setup instructions: print supplem (inv:189) | app/[lang]/(site)/admin/merchant/page.js:13 | app/[lang]/(site)/admin/merchant/page.js:18 | OK |  |
| **Settings** card (:161-198): S&S Google price logo width (in) and height (0.5-20 step 0.5), Handling days min (inv:190) | app/api/admin/merchant/listing/route.js:54 | app/api/admin/merchant/listing/route.js:54 | OK |  |
| **Save settings** → `POST /api/admin/merchant/settings {settings}` (**admin only**), message "Saved (localhost (inv:191) | app/[lang]/(site)/admin/merchant/page.js:85 | app/[lang]/(site)/admin/merchant/page.js:89 | OK |  |
| `GET/POST/DELETE /api/admin/merchant/connection` (admin) — Google service-account key upload (validated, ≤20 K (inv:194) | components/admin/GoogleMerchantCard.js:4 | components/admin/GoogleMerchantCard.js:4 | OK |  |
| `POST /api/admin/merchant/register` (admin) — one-time Google developer registration of the Cloud project, opt (inv:195) | components/admin/GoogleMerchantCard.js:37 | components/admin/GoogleMerchantCard.js:39 | OK |  |
| `GET /api/admin/merchant/listing?source=print\|apparel\|ss&id=` (staff allowed) / `POST` (admin) — product "Goog (inv:196) | components/admin/MerchantListingTab.js:18 | components/admin/MerchantListingTab.js:14 | OK |  |
| File `P:search-console/page.js` (407). API `app/api/admin/search-console/route.js` (**admin only**, `maxDurati (inv:202) | app/api/admin/search-console/route.js:2 | app/api/admin/search-console/route.js:2 | OK |  |
| Title "Google Search", subtitle; **Refresh** button → reload with `fresh=1` (:392-394). (inv:205) |  |  | OK |  |
| Loads `GET ?part=full` (server cache 30 min; `fresh=1` bypasses) (:372-381; route :24, :47-58). (inv:206) | app/api/admin/apparel-shipping/route.js:54 | app/api/admin/apparel-shipping/route.js:54 | OK |  |
| Error Notice; "Loading…" spinner. (inv:207) |  |  | OK |  |
| Sections: Search (always), Product pages (only when a property is saved), Settings (always). (inv:208) |  | app/api/admin/apparel-shipping/route.js:54 | OK | sub-detail; covered by its section item |
| Not connected: `reason=no_property` → "Not connected yet. Choose your Search Console property in **Settings**  (inv:211) | app/api/admin/search-console/route.js:48 | app/api/admin/search-console/route.js:48 | OK |  |
| Heading "Google Search, last {days} days", "{from} to {to} · {property} · newest days can still change". (inv:212) |  | app/api/admin/search-console/route.js:48 | OK | sub-detail; covered by its section item |
| KPIs: Clicks, Impressions, Click rate, Average position, each with "Up/Down X% vs previous period" (position i (inv:213) |  |  | OK |  |
| **Clicks by day** SVG bar chart, hover/focus per day (keyboard focusable bars), aria-live readout "Point at a  (inv:214) |  |  | OK |  |
| **Top searches** table (Search, Clicks, Shown, Position) / "No searches yet."; **Top pages** table (Page link  (inv:215) |  |  | OK |  |
| **Clicks by device** with share % (:130-135). (inv:216) |  |  | OK |  |
| `GET ?part=index[&fresh=1]` (cache 10 min) — counts, every product page row, clicks, sitemaps, permission leve (inv:219) | app/api/admin/search-console/route.js:3 | app/api/admin/search-console/route.js:3 | OK |  |
| Header "Last check: {Toronto time}. Clicks: {from} to {to}." + **Check now** → `POST {action:"check"}` asks Go (inv:220) | app/api/admin/search-console/route.js:15 | app/api/admin/search-console/route.js:15 | OK |  |
| Count cards (clickable filters, aria-pressed): On Google, Not on Google, Not checked yet (% of total) + "Click (inv:221) |  |  | OK |  |
| clicksError Notice (:286). (inv:222) |  | app/api/admin/search-console/route.js:15 | OK | sub-detail; covered by its section item |
| **Why pages aren't on Google** card: per-status count + help text; "N … still get shown through Google Merchan (inv:223) |  | app/api/admin/search-console/route.js:15 | OK | sub-detail; covered by its section item |
| **Sitemaps** box (`SitemapBox`, :169-203): own sitemaps with submitted pages / sent / read / errors / pending, (inv:224) | app/[lang]/(site)/admin/search-console/page.js:169 | app/[lang]/(site)/admin/search-console/page.js:153 | OK |  |
| Filters: All / On Google / Not on Google / Not checked yet buttons; **Product type** select (Print and apparel (inv:225) |  |  | OK |  |
| Table: Product (live link + path · kind) · In Google (status pill with help tooltip; "Shown via Google Shoppin (inv:226) |  |  | OK |  |
| Pagination: **Show N more** (+50) (:152, :320). (inv:227) |  | app/[lang]/(site)/admin/search-console/page.js:153 | OK | sub-detail; covered by its section item |
| Footnote about no instant-indexing API (:321). (inv:228) |  | app/[lang]/(site)/admin/search-console/page.js:153 | OK | sub-detail; covered by its section item |
| Input **Search Console property** (e.g. `https://www.apexworkwear.ca/` or `sc-domain:apexworkwear.ca`). (inv:231) |  |  | OK |  |
| **Find properties the site can read** → `GET ?part=sites` → buttons per property (with permission level) that  (inv:232) | app/api/admin/search-console/route.js:4 | app/api/admin/search-console/route.js:4 | OK |  |
| Note: uses the Google key saved for Google Merchant; read only. (inv:233) |  | app/api/admin/search-console/route.js:4 | OK | sub-detail; covered by its section item |
| **Save** → `POST {searchConsoleSite}` (validated by `cleanSiteProperty`, 400 message) → clears caches, reloads (inv:234) | app/api/admin/search-console/route.js:6 | app/api/admin/search-console/route.js:6 | OK |  |
| File `P:sync/page.js` (474). Component `components/admin/SyncOverview.js` (154). APIs `/api/admin/operations`  (inv:240) | app/[lang]/(site)/admin/sync/page.js:9 | app/[lang]/(site)/admin/sync/page.js:9 | OK |  |
| Error card with **Try again**; "Loading sync status…" (:63-64). (inv:246) |  |  | OK |  |
| Card `#sinalite-catalogue` **SinaLite catalogue** — "Every week · next {Sun 00:00 UTC in Toronto time}"; Last  (inv:247) | app/api/admin/operations/route.js:64 | app/api/admin/operations/route.js:64 | OK |  |
| Card `#price-check` **Print prices (daily check)** — "Every day · next {08:00 UTC}"; Last priced (+ "(this com (inv:248) |  |  | OK |  |
| Card `#ss-catalogue` **S&S apparel (costs, colours, sizes)** — "Not automatic…"; S&S account Connected / No AP (inv:249) | app/[lang]/(site)/admin/apparel/categories/page.js:168 | app/api/admin/search/route.js:34 | OK |  |
| Card `#ss-stock` **S&S stock** — static text: Live, reused 15 minutes, customer told before paying (:106-109). (inv:250) |  |  | OK |  |
| Section `#catalogue-health` **Print catalogue** ("Moved here from the dashboard"): four link tiles — Products  (inv:251) | app/[lang]/(site)/admin/layout.js:69 | components/admin/SyncOverview.js:39 | OK |  |
| **Refresh figures** button (:151). (inv:252) |  |  | OK |  |
| Every part degrades separately to "Could not read this right now." (route :223-243). (inv:253) |  |  | OK |  |
| Text "Runs by itself every week. Sync now to pull new and changed SinaLite products straight away." (inv:256) |  |  | OK | sub-detail; covered by its section item |
| **Sync SinaLite now** (spinner "Syncing catalogue...") → `POST /api/admin/sync` → server calls internal `POST  (inv:257) | app/api/sync/route.js:30 | app/[lang]/(site)/admin/sync/page.js:36 | OK |  |
| Result banner: "Sync completed: {status}", processed / failed, scrollable error list (:206-247). Error card "S (inv:258) |  |  | OK |  |
| After run: reloads history and overview. (inv:259) |  | app/[lang]/(site)/admin/sync/page.js:36 | OK | sub-detail; covered by its section item |
| Explainer (cheapest option combo, SinaLite prices + markup, saved as "Starting from" on cards and Google; dail (inv:262) |  |  | OK |  |
| **Run Price Calculation** → `POST /api/admin/sync-prices` (optional body `{productIds:[…]}` supported by API b (inv:263) | app/[lang]/(site)/admin/sync/page.js:95 | app/[lang]/(site)/admin/sync/page.js:100 | OK |  |
| Live progress: "Calculating prices (X of N products completed)", %, progress bar, "Currently processing: {name (inv:264) |  | app/[lang]/(site)/admin/sync/page.js:100 | OK | sub-detail; covered by its section item |
| Error line (:320-324). (inv:265) |  | app/[lang]/(site)/admin/sync/page.js:100 | OK | sub-detail; covered by its section item |
| Summary tiles: Total Products, Updated, Skipped (manual) [hidden/disabled products], Failed (:329-339). (inv:266) |  | app/[lang]/(site)/admin/sync/page.js:100 | OK | sub-detail; covered by its section item |
| **Show/Hide per-product results (N)** → table Product · Status (+reason/labels) · **Base Cost** · **Markup %** (inv:267) |  |  | OK |  |
| Storage: `products/{id}.pricing` in production; **local `.data/starting-prices.json` in dev/preview** (`lib/st (inv:268) |  | app/[lang]/(site)/admin/sync/page.js:100 | OK | sub-detail; covered by its section item |
| Client Firestore read `syncLogs` order `startedAt desc` limit **5** (:27-46). (inv:271) | app/api/admin/operations/route.js:64 | app/api/admin/operations/route.js:64 | OK |  |
| States: "Loading execution history...", "No historical run logs found." (inv:272) |  |  | OK |  |
| Each run card: status icon, "Run {status}", ID, Started At, Duration (s), "N processed / M failed", scrollable (inv:273) |  | app/api/admin/operations/route.js:64 | OK | sub-detail; covered by its section item |
| File `P:tax-report/page.js` (209). API `app/api/admin/tax-report/route.js` (**admin only, read only**). Rules  (inv:279) |  |  | OK | sub-detail; covered by its section item |
| Header "Tax report" + long explainer (paid orders by Toronto pay month; tests and unpaid excluded; cancelled/r (inv:281) |  |  | OK |  |
| Controls card (:139-158): **Month** (`type=month`, defaults to current Toronto month; picking one sets From/To (inv:282) | app/api/admin/tax-report/route.js:3 | app/api/admin/tax-report/route.js:3 | OK |  |
| Auto-loads current month on open (:80-85). Error card. Server 400 "Choose a start date on or before the end da (inv:283) |  |  | OK |  |
| **By month** table: Month · Orders (tooltip "N saved order part(s)") · 13 tax columns (Taxable sales, GST, HST (inv:284) |  |  | OK |  |
| **By province (paid orders)** table: "{code} {name}" rows + Total (:171-176). (inv:285) |  |  | OK |  |
| **Cancelled / refunded orders** list (only when any): Order (orderCode or id), Paid on, Status, Tax, Total (:1 (inv:286) |  |  | OK |  |
| Footer: excluded counts — test parts, unpaid, paid with no date (:202-204). (inv:287) |  | app/api/admin/tax-report/route.js:3 | OK | sub-detail; covered by its section item |
| Test detection: `paymentMethod==="mock_stripe"` or `stripeSessionId` starts `cs_test_` (`lib/tax-report.js:46- (inv:288) | components/admin/OrderPricingBreakdown.js:38 | components/admin/OrderPricingBreakdown.js:42 | OK |  |
| Reads Firestore `orders` with a field projection only (no items/artwork/addresses beyond province) (route :10- (inv:289) | app/api/admin/apparel-orders/blanks-ordered/route.js:11 | app/api/admin/apparel-orders/blanks-ordered/route.js:11 | OK |  |
| CSV layout: title row, note row, months, provinces, cancelled list (`lib/tax-report.js:177-196`). (inv:290) |  | app/api/admin/apparel-orders/blanks-ordered/route.js:11 | OK | sub-detail; covered by its section item |
| File `P:users/page.js` (544). API `app/api/admin/users/route.js` (**admin only**, custom `gate` via `verifyAdm (inv:296) | app/api/admin/apparel-orders/blanks-ordered/route.js:9 | app/api/admin/apparel-orders/blanks-ordered/route.js:9 | OK |  |
| `GET /api/admin/users` → every Firebase Auth user (paged up to 20 000) merged with Firestore `users/{uid}`: `u (inv:299) | app/api/admin/users/route.js:14 | app/api/admin/users/route.js:14 | OK |  |
| Eyebrow "Security & Administration", title "Customer & Admin Management", subtitle (:250-258). (inv:302) |  |  | OK | wired; wording changed (old: "Security & Administration", "Customer & Admin Management") |
| **Add New User / Admin** (disabled when readOnly) (:261-271). (inv:303) |  |  | OK | wired; wording changed (old: "Add New User / Admin") |
| Read-only notice on localhost: "Local test site: this list shows the live accounts, so creating or changing th (inv:304) |  |  | OK | sub-detail; covered by its section item |
| Success card (auto-clears 4 s), error card (:279-289). (inv:305) |  |  | OK | sub-detail; covered by its section item |
| Search "Search by email, name, or UID..." (also matches UID). (inv:310) |  |  | OK |  |
| **Filter Role** select: All Roles (n) / Admins Only (n) / Limited access (n) / Customers Only (n). (inv:311) |  |  | OK |  |
| **Refresh** icon button. (inv:312) |  |  | OK |  |
| No pagination / sort. (inv:313) |  |  | OK | sub-detail; covered by its section item |
| Name (or email local-part) + email; badges "Sign-in off", "{area label}" for staff, "Admin", "Customer"; UID s (inv:318) |  |  | OK |  |
| **Password** button → Change Password modal (disabled readOnly). (inv:319) |  |  | OK |  |
| **Access** select per row (aria-label "Access for {email}"): Customer (no admin access) / Limited: {area} / Ad (inv:320) |  |  | OK |  |
| Change → `confirm('Change X to "…"? They will be signed out and need to sign in again.')`; customer → admin/st (inv:321) | app/[lang]/(site)/admin/users/page.js:37 | app/[lang]/(site)/admin/users/page.js:29 | OK |  |
| **Switch off sign-in / Allow sign-in** (disabled readOnly / self) → confirm (signed out everywhere) → `PATCH { (inv:322) |  | app/[lang]/(site)/admin/users/page.js:29 | OK | sub-detail; covered by its section item |
| **Account Role** select (Customer / Limited: area / Administrator); staff shows the area description. (inv:325) |  |  | OK |  |
| **Full Name** (required), **Email Address** (required), **Password** (min 8 customer, 12 admin/staff "with a n (inv:326) | app/[lang]/(site)/account/forgot/page.js:132 | app/[lang]/(site)/account/forgot/page.js:132 | OK |  |
| **Cancel**, **Create Account** → `POST {email,password,name,role,areas}`; success "{email} created: {role labe (inv:327) |  |  | OK |  |
| "Updating password for: {email}", New Password (min by role), **Cancel**, **Update Password** → `PATCH {uid,ne (inv:330) | app/api/admin/users/route.js:185 | app/api/admin/users/route.js:185 | OK |  |
| Roles from custom claims (`admin:true` / `staff:[areas]`) or Firestore role "admin"; claims set with Admin SDK (inv:333) |  |  | OK |  |
| Password policy: 12+ with letter & number for admin/staff, 8+ customer, ≤200 (:22-23, :44-51). (inv:334) |  |  | OK | server/lib/rules: unchanged (diff vs backup) |
| Can't change own role away from admin, can't disable self, **last enabled admin can't be demoted/disabled** (: (inv:335) |  |  | OK | server/lib/rules: unchanged (diff vs backup) |
| **Can't set another admin's password** (403, use Forgot password) (:186). (inv:336) |  |  | OK |  |
| Customer → admin/staff requires new password (`needsPassword`) (:191-193). (inv:337) | app/api/admin/users/route.js:192 | app/api/admin/users/route.js:192 | OK |  |
| Order of writes: granting = claims then profile; removing = profile then claims (:199-203). (inv:338) |  |  | OK | server/lib/rules: unchanged (diff vs backup) |
| Every change revokes the target's refresh tokens (signed out everywhere) unless self (:206-208). (inv:339) |  |  | OK | server/lib/rules: unchanged (diff vs backup) |
| Create rolls back the Auth user if claims/profile write fails (:140-148). Email/UID regex validation, name san (inv:340) |  |  | OK | server/lib/rules: unchanged (diff vs backup) |
| Writes LIVE Firebase Auth + Firestore `users` in production; **fully blocked on localhost**. (inv:341) |  |  | OK | server/lib/rules: unchanged (diff vs backup) |
| **`?tab=` deep link on Google Merchant** (`status\|design\|items\|settings`), replaceState, and per-role default  (inv:347) |  |  | OK | sub-detail; covered by its section item |
| **Staff "Google Merchant only" view**: tabs Google status + Feed links & settings hidden; Edit links hidden in (inv:348) | app/api/admin/merchant/mockups/route.js:8 | app/api/admin/merchant/mockups/route.js:8 | OK |  |
| **Free Shipping promo special-case**: one active only (409), hides customer picker + scope, label change on mi (inv:349) | app/api/admin/promos/route.js:5 | app/api/admin/promos/route.js:5 | OK |  |
| **Promo writes and promo emails are LIVE even from `next dev`** (only `APEX_LOCAL_PREVIEW=1` suppresses email) (inv:350) | app/[lang]/(site)/admin/orders/page.js:43 | app/[lang]/(site)/admin/orders/page.js:33 | OK |  |
| **Hidden-from-customers cost data** in Sync → per-product results (Base Cost, Markup %). (inv:351) |  | app/[lang]/(site)/admin/orders/page.js:33 | OK | sub-detail; covered by its section item |
| Anchors used by in-page links: `#sinalite-sync`, `#starting-prices`, `#sinalite-catalogue`, `#price-check`, `# (inv:352) |  | app/[lang]/(site)/admin/orders/page.js:33 | OK | sub-detail; covered by its section item |
| Deep links out: `/admin/products?type=synced`, `/admin/products?attention=true`, `/admin/categories?tab=taxono (inv:353) | app/[lang]/(site)/admin/layout.js:69 | components/admin/SyncOverview.js:39 | OK |  |
| Merchant Design editor: drag-to-move, Escape/backdrop close with dirty confirm, Previous/Next walk of the filt (inv:354) |  |  | OK |  |
| Merchant list caps: Feed items 500, Google status 400, promo product picker 100, Search Console "Show 50 more" (inv:355) |  | components/admin/SyncOverview.js:39 | OK | sub-detail; covered by its section item |
| Search Console: Check now (150 pages, shows daily-job "running"), sitemap send/remove confirm dialogs and **li (inv:356) |  |  | OK |  |
| Tax report: Month vs From/To interplay (editing dates clears Month), CSV filename, test-order exclusion rules, (inv:357) |  | components/admin/SyncOverview.js:39 | OK | sub-detail; covered by its section item |
| Users: self-protection (own row select/disable locked), last-admin guard, prompt for new password when promoti (inv:358) |  |  | OK |  |
| Promo: search also matches customer name/email; "For {customer} · emailed {date}" badge; Email button only on  (inv:359) |  | components/admin/SyncOverview.js:39 | OK | sub-detail; covered by its section item |
| `PromoCustomerPicker` depends on `GET /api/admin/users` (admin-only) — keep that API shape (`users[].uid,email (inv:360) | components/admin/PromoCustomerPicker.js:13 | components/admin/PromoCustomerPicker.js:20 | OK |  |
| Mobile card-tables rely on `<thead><th>` text (layout MutationObserver). (inv:361) |  | components/admin/PromoCustomerPicker.js:20 | OK | sub-detail; covered by its section item |
| API capabilities with no UI today (keep in API): promos `startDate`, sync-prices `productIds`, `codePrefix` st (inv:362) | app/api/admin/promos/route.js:77 | app/api/admin/promos/route.js:77 | OK |  |
