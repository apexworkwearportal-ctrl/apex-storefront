# Admin redesign: implementation plan

For the engineering team building `docs/admin-redesign/BUILD-SPEC.md` in this repo (Next.js 16.5, App Router,
React 19, client admin pages, Firebase). It was written 2026-12-23 after reading the spec, the README, all 7
inventories in `inventory/`, and every design screen. Read it together with **`GAPS.md`**: it lists the features
the design does not place (Part A), the new features (Part B), and the owner decisions (Part C).

State at the time of writing: work has already started in this worktree. These exist:
`app/[lang]/(site)/admin/admin.css` (`.ax`-scoped tokens),
`app/[lang]/(site)/admin/layout.js` (server layout with a pre-paint theme script),
`components/admin/shell/{AdminShell,CommandPalette,NotificationsPanel,icons}.js`,
`components/admin/ui/index.js` (kit), and `lib/admin-nav.js` (the 5 groups, 17 items and tabs).
Each package below says what to finish versus what to create.

---

## 0. Rules (apply to every package)

1. **Restyle and reorganise only. Never remove a feature.** Every row in `inventory/*.md` must still work. The
   "Easy to lose" lists are the acceptance checklist. If you find something no inventory lists, keep it and add
   it to GAPS.md Part A.
2. **Keep every data rule, API call and confirm step exactly.** Move code into new components; do not rewrite
   the logic. That covers fetch bodies, field names, `patchOrder` sync, `reloadKey`, overlays, local-only
   wording, 409 retries, `window.confirm` texts (they may become kit confirms with the same wording), and the
   ask → preview → send email flow.
3. **Confirm before anything that leaves the building**: emails, S&S orders, eShipper labels, live store saves
   (header menu, homepage, settings), deletes. Buttons that open one end in "…". New confirms are allowed
   (GAPS C11, C12, Sync now, mega menu save); removing one is not.
4. **Admin-only data**: costs, profit, card fees, supplier names (SinaLite, S&S, eShipper, Huuneh), supplier
   order numbers and invoices. They come only from admin APIs (`profit`, `charges`, `orderShipments`, `ss/*`)
   and are never added to a customer-readable doc, the portal, emails, the work sheet or the label.
5. **Production progress strip** = `ProductionProgress` from the kit, always with `InternalTag` ("Internal ·
   staff only"), built only by `lib/production-progress.js`. A test fails if any file under
   `app/[lang]/(site)/account`, `app/[lang]/(site)/checkout`, `app/[lang]/(site)/print` or `lib/emails.js`
   imports it.
6. **Real logo, unchanged**: `/Apex-Workwear-Logo-Horizontal.webp` (the only logo file in `public/`, also used by
   `components/Header.js` and the work sheet). Sidebar, phone menu, app icons and print layouts use it (cropped
   to the peak where a square is needed, never redrawn).
7. **The storefront is untouched.** No edits to `app/globals.css`, `components/Header.js`, `components/Footer.js`,
   `app/[lang]/layout.js`, `proxy.js`, or storefront pages. `components/HowPriceWasCalculatedModal.js` is also
   used by the **storefront product page** (`app/[lang]/(site)/products/[id]/page.js`), so the admin gets its own
   `PriceStepsSheet` and the shared file stays as it is. The only global-CSS change is the optional final
   cleanup (§7, P-CLEAN), which needs owner approval and the screenshot diff.
8. **Speed**: no new heavy dependencies (`lucide-react` and `sharp` are already present; `web-push` needs owner
   OK, see A8-2). Route-level code splitting is automatic. Load big sheets with `next/dynamic` on first open:
   BreakdownModal, ImportSheet, CalibrationSheet (AdminGarmentCalibration), SsBlankOrderModal, CommandPalette,
   NotificationsPanel, MerchantMockups editor. Keep `admin/loading.js` (AdminSkeleton) and per-page skeletons.
   Page-only styles go in a co-located `*.module.css`, which is scoped and loaded only on that route. Shared
   styles go in `admin.css` (single owner, S2).
9. **Security never weaker**: keep `requireAdmin`/`requireAccess`/`verifyAdmin` on every existing route, keep
   `checkRevoked=true`, and never move `orderCosts`/`orderShipments` reads to the browser. Every **new**
   `/api/admin/*` route: `verifyAdmin(req, area?)` first line, `Cache-Control: no-store`, input caps,
   `lib/rate-limit.js` on anything that calls an outside service, no secrets or full ids in responses. New
   **account** routes verify the Firebase ID token and ownership (`userId === uid`). `tests/admin-routes.test.mjs`
   is extended to scan `app/api/admin/**/route.js` and fail if a handler lacks a gate.
10. **Live-data safety while testing** (memory: read-only against live): run the dev server with
    `APEX_LOCAL_PREVIEW=1` where possible. **Never press** locally: Send Job to SinaLite, In-House, Approve proof,
    print status buttons, Change status / Change order number (apparel, LIVE under plain `next dev`),
    update-artwork, update-shipping, delete-abandoned, promo create/edit/delete/email, Sync SinaLite now,
    the five "writes LIVE" settings cards (Stripe, SinaLite, custom print, both shipping-class lists), mega
    menu / homepage save, category/product saves, S&S send with Live orders on, eShipper Generate Label with
    Live labels on. Test them with unit tests on the extracted handlers (mock `adminFetch`) and by reading the
    request body in the UI ("Exactly what will be sent").
11. **Money golden master**: `tests/money-golden.test.mjs` + `tests/golden/money-golden.json` (BUILD-LOG says
    they are to be generated from the pre-redesign code; they don't exist yet; package T1). They cover
    `lib/markup-engine.js`, `lib/custom-print-pricing.js`, `lib/apparel-pricing.js`, `lib/decoration-pricing.js`,
    `lib/checkout-pricing.js`, `lib/shipping-rates.js`/`shipping-zones.js`/`shipping-boxes.js`, `lib/tax.js`,
    `lib/order-profit.js`, `lib/charge-breakdown.js`, and the eShipper quote/markup helpers. They must stay green
    after every package. No package edits these libs (UI only); if one must, the T1 owner reviews it.
12. **Units and figures from code, not from the design**: kg box limits, real box sizes, the real feed links, the
    `+$` option upcharges, sale as % only (GAPS Part C). "[bracketed]" design values = real data.

---

## 1. Architecture

### 1.1 How the admin nests today, and what changes

- `app/[lang]/layout.js` (root): `<html>`, `globals.css`, Inter, GTM/Ads/Clarity, Auth/Cart/i18n providers.
  **Unchanged.**
- `app/[lang]/(site)/` has **no layout.js**. Storefront pages each mount `<Header/>` and `<Footer/>` themselves,
  and admin pages never did. So the storefront Header/Footer **already don't render inside `/admin`**. Nothing
  to remove, and nothing to add to `(site)` (adding a `(site)/layout.js` would change every storefront page:
  forbidden).
- `app/[lang]/(site)/admin/layout.js` is now a **server** layout (done): it imports `./admin.css`, exports
  `metadata` (title, robots noindex), wraps children in `.ax-theme-root` with the pre-paint theme script, and
  renders the client `AdminShell`. To add (A8 + S1): `metadata.manifest`, `metadata.appleWebApp`, `metadata.icons`
  (from `lib/admin-pwa-meta.js`), and `export const viewport = { themeColor: "#14122A" }` (viewport is merged
  with the root's no-zoom viewport).
- `proxy.js` already forces `/admin` to English and skips `.js`/`.webmanifest`/`.png`, so the manifest, SW and
  icons are served as files. No proxy change.
- Print pages `app/[lang]/(site)/print/apparel-orders/**` stay **outside** the admin layout (print CSS, no
  shell). A new print work sheet for print orders goes beside them (`print/print-orders/[id]`).

### 1.2 CSS scoping (no storefront leak)

- Everything in `admin.css` stays under `.ax` / `.ax-*`. Next keeps a layout's CSS in the document after a
  client navigation back to the shop (Exit → `/`, logo → `/`), so **no selector may target `html`, `body` or bare
  elements**. Current issue to fix (S2): `admin.css` still has `html[data-ax-theme="dark"] .ax {…}` and
  `html[data-ax-theme="dark"] body {…}`, but the layout now sets the attribute on `.ax-theme-root`. Change both to
  `.ax-theme-root[data-ax-theme="dark"] …`, and paint the page background on `.ax-theme-root` (min-height 100dvh)
  instead of `body`. A dark storefront after Exit would be a storefront regression.
- The theme script is inline in server HTML. On a **client** navigation into `/admin` (Header "Admin Portal"
  link), React does not run inserted scripts, so `AdminShell` must also apply the saved theme in a
  `useLayoutEffect` on mount (avoids a light flash).
- Legacy pages keep working during the migration because the shell's content element keeps the class
  `admin-main` (the `globals.css:749-780` phone overrides and the table-to-card observer target it). Remove it
  only in P-CLEAN.

### 1.3 Shared UI kit: `components/admin/ui/` (owner S2)

`index.js` exists with `PageHeader, Card, CardHead, Stat, Button, Pill/statusClass, Chip, Segmented, Label,
Input, Select, Textarea, Switch, SwitchRow, Note, Empty, ErrorState, Skeleton/SkeletonCard/SkeletonPage,
InternalTag, ProductionProgress, Steps, Sheet, ConfirmProvider/useConfirm, ToastProvider/useToast, Table`.
To finish or add (each with a short JSDoc and one story-style example in `docs/admin-redesign/kit.md`, an
optional file):

| Component | Must do |
|---|---|
| `PillTabs` | The top-bar section tabs from `lib/admin-nav.js` tabs; `<nav aria-label>`; links (not buttons) so deep links work; scroll sideways on phone with the active tab scrolled into view. |
| `Button` | Variants p/t/g/pl/ink/danger, sizes, `loading`, press-to-96 %, `href` → `Link`; a label ending "…" for confirm-openers (lint-like test optional). |
| `StatusPill` | One map for every status id (print 9, apparel 7, payment pending, Submitted to SinaLite) → colour token from spec §2. Raw id as `title`. |
| `Sheet` | Centered modal ≥ 768 px; **bottom sheet with grab handle and full-width buttons < 768 px**; focus trap, Escape and backdrop close **unless `busy`**, body scroll lock, `role="dialog" aria-modal`, return focus. Props `dismissible` (false for eShipper confirm while busy, S&S send). |
| `Table` | Real `<thead><th>`; under 640 px renders stacked rows with each value labelled (`data-label`) by itself, so the MutationObserver becomes unnecessary for kit tables; `keepTable` opt-out; optional sticky first column + horizontal scroll (Tax report). |
| `Pager` | Client pagination ("Showing a to b of n · 25 per page"). |
| `Field` | `Label` + input + help + error, ≥ 44 px touch targets on phone, inputs 16 px on phone (no iOS zoom). |
| `Switch` | `role="switch"`, slide 0.35 s with a slight overshoot; `confirmOn`/`confirmOff` props for live switches. |
| `MaskedSecret` | "pk_live_•••• Replace…" pattern: shows the server mask, "Replace…" opens an input + confirm, and never sends the mask back (keeps the `"..."`/`"••••"` server guards). |
| `CopyField` | URL + Copy (clipboard, "Copied" 1.5–2 s). |
| `Empty` / `ErrorState` / `NotFound` | The FrameStates screen texts; ErrorState "Nothing was changed. Try again". |
| `ProgressStrip` = `ProductionProgress` | Desktop: steps with done/now (pulse 2.4 s)/todo; phone: one thin 5-segment row + "Step N of 5: …"; **always** renders `InternalTag`; prop `customerStatus` to show "Customer sees X". |
| Motion | `.ax-rise` + `d1`–`d6` stagger, card hover lift 2 px; everything off under `prefers-reduced-motion` (already in admin.css; keep). |

### 1.4 Shell (owner S1): sidebar, top bar, phone bars, dark mode, full screen

- **Sidebar** (desktop ≥ 1024 px, 220–260 px): real logo (link `/`), **Search ⌘K** button, 5 groups / 17 items
  from `navForAccess({isAdmin, staffAreas})` (limited staff see only their area's items and tabs, and no Add
  product buttons), count badges from `/api/admin/nav-counts`, active state from `navStateFor(pathname,
  searchParams)` (replaces `AdminNavList.js`; port its special cases: `/admin/products/<id>` lights Print
  products, `/admin/apparel/<id>` lights Apparel products › Apparel catalog, `/admin/orders/apparel/<id>` lights
  Apparel orders). Footer: avatar initial, name ("Limited access" for staff, "Admin Operator" fallback), email,
  real status dot (B1 health), **Sign out** (logout → `/`), "Apex Workwear Suite".
- **Top bar**: section `PillTabs` on the left; **Full screen** (hidden on phone/unsupported), **bell** with
  unread count, **Dark mode** switch on the right. On pages with one tab, show the page name.
- **Phone (< 768 px)**: frosted top bar (menu button, "Group · Page", bell, dark mode) with pill tabs scrolling
  beneath; bottom tab bar `PHONE_TABS` (Home, Print, Apparel, Shop, Menu) with badges; Menu = a sheet with all
  17 items (+ tab names as sub-lines, as in PhoneMenu) and "App and alerts" → `/admin/settings?tab=app`.
  Escape/backdrop/link-click close it. Tablet 768–1023: collapsible sidebar drawer.
- **Gate states** (keep exactly): loading "Checking your admin access…" (keep the old text as `aria-label`
  or sub-line), signed-out → `/account/login`, staff outside area → `router.replace(areaHome)`, Access denied
  with **Go to Account** and **Sign out**.
- **Dark mode**: `localStorage["ax-theme"]`, attribute on `.ax-theme-root` (see 1.2), switch in both bars,
  remembered per device.
- **Full screen**: `document.documentElement.requestFullscreen()` toggle, `fullscreenchange` updates the icon,
  Esc leaves (browser). Device prefs (`showFullscreenButton`, `startFullscreenInApp`) in
  `lib/admin-device-prefs.js` (S1 owns; A8 reads/writes them from the Settings › App tab).
- **⌘K** (S4): Cmd/Ctrl+K anywhere in `.ax`, `/` when not typing; opens `CommandPalette` (lazy).
- **Providers**: `ConfirmProvider` and `ToastProvider` at the shell root, so pages can replace `alert()`
  with toasts (same texts) and `window.confirm` with `useConfirm` (same texts).

### 1.5 Route map (17 sidebar items, every pill tab)

All existing URLs keep working; deep links from the dashboard, emails, SyncOverview, Merchant and the storefront
Header stay valid. **No URL moves, so no redirects are needed.** Only new URLs and new `?tab=` values are added
(the old default without `?tab=` keeps landing where it does today).

| Group › Item | Pill tab | URL | Provided by (file) | Notes |
|---|---|---|---|---|
| Top › Dashboard | — | `/admin` | `admin/page.js` | |
| Top › Needs action | — | **`/admin/needs-action`** (new) | new `admin/needs-action/page.js` | |
| Print › Print orders | All print orders | `/admin/orders?type=print[&tab=pending\|sinalite\|shipped\|completed][&order=<id>]` | `admin/orders/page.js` → `PrintOrdersList` / `PrintOrderPanel` | aliases `proofs`/`unsubmitted`/`all` kept (`printTabParam`) |
| | Artwork proofs | **`/admin/orders/proofs`** (new) | new `admin/orders/proofs/page.js` | |
| Print › Print products | Products | `/admin/products[?type=synced\|custom\|all][&attention=true]`, `/admin/products/new`, `/admin/products/<id>` | `products/page.js`, `products/new/page.js`, `products/[id]/page.js` | default synced |
| | Categories | `/admin/categories?tab=taxonomy` (default) | `categories/page.js` | |
| Print › Print pricing | Calculator | `/admin/pricing?tab=calculator` (default) | `pricing/page.js` | |
| | In-house formula | `/admin/pricing?tab=custom-print` | `pricing/page.js` | |
| | Markups and sale | `/admin/pricing?tab=markups` | `pricing/page.js` | |
| Apparel › Apparel orders | All apparel orders | `/admin/orders?type=apparel`, `/admin/orders/apparel/<id>` | `orders/page.js` → `ApparelOrdersList`; `orders/apparel/[id]/page.js` | the list tab Active/Completed/All may add `&view=` (optional) |
| | S&S invoices | `/admin/apparel/ss?tab=invoices` (new tab value) | `apparel/ss/page.js` | |
| Apparel › Apparel products | Apparel catalog | `/admin/apparel`, `/admin/apparel/new`, `/admin/apparel/<id>` | `apparel/page.js`, `apparel/new`, `apparel/[id]` | |
| | S&S added | `/admin/apparel/ss?tab=added` | `apparel/ss/page.js` | |
| | Browse S&S | `/admin/apparel/ss` (= `?tab=browse`) | `apparel/ss/page.js` | old no-tab URL stays on Browse |
| | Print areas | `/admin/apparel/ss?tab=print` | `apparel/ss/page.js` | |
| Apparel › Apparel categories | — | `/admin/apparel/categories` | `apparel/categories/page.js` | |
| Apparel › Apparel pricing | Volume pricing | `/admin/apparel/ss?tab=tiers` | `apparel/ss/page.js` | |
| | Decoration prices | `/admin/apparel/ss?tab=decoration` | `apparel/ss/page.js` | |
| Apparel › S&S ordering | — | `/admin/apparel/ss?tab=settings` | `apparel/ss/page.js` | in-app text "S&S Catalog → Settings" becomes "Apparel › S&S ordering" |
| Shop › Storefront | Header menu | `/admin/categories?tab=megamenu` | `categories/page.js` → `AdminMegaMenuManager` | |
| | Homepage products | `/admin/categories?tab=featured` | `categories/page.js` → `AdminHomepageFeaturedManager` | |
| Shop › Abandoned checkouts | — | `/admin/orders?type=all&tab=abandoned[&days=N][&order=<id>]` | `orders/page.js` → `AbandonedList` / `AbandonedDetail` | chips 7/30/90/All map to `days` |
| Shop › Promo codes | — | `/admin/promos` | `promos/page.js` | |
| Shop › Google | Merchant status | `/admin/merchant?tab=status` | `merchant/page.js` | staff default `design` (kept) |
| | Design images | `/admin/merchant?tab=design` | `merchant/page.js` | staff allowed |
| | Feed items | `/admin/merchant?tab=items` | `merchant/page.js` | staff allowed |
| | Feed settings | `/admin/merchant?tab=settings` | `merchant/page.js` | admin only |
| | Search Console | `/admin/search-console` | `search-console/page.js` | |
| Business › Tax report | — | `/admin/tax-report` | `tax-report/page.js` | |
| Business › Users and access | — | `/admin/users` | `users/page.js` | |
| Business › Settings | Payments | `/admin/settings` (= `?tab=payments`) | `settings/page.js` → `PaymentsTab` | old URL lands on Payments |
| | Suppliers | `/admin/settings?tab=suppliers` | `SuppliersTab` | update inbound links: S&S "keys missing" (`apparel/ss/page.js:347`) |
| | Sales tax | `/admin/settings?tab=tax` | `TaxTab` | |
| | Delivery and shipping | `/admin/settings?tab=delivery` | `DeliveryTab` | |
| | Integrations | `/admin/settings?tab=integrations` | `IntegrationsTab` | update inbound links: `MerchantLiveStatus.js:134` (Google key), Google.html "Open integrations" |
| | Sync | `/admin/sync` | `sync/page.js` | anchors `#sinalite-sync` … kept |
| | App and full screen | `/admin/settings?tab=app` | `AppTab` (A8) | |
| (print, outside shell) | — | `/print/apparel-orders/<id>`, `/print/apparel-orders/<id>/label?boxes=N`, **`/print/print-orders/<id>`** (new) | `app/[lang]/(site)/print/...` | price-free |

`lib/admin-nav.js` already encodes this table. Fix there: the Products tab `match` must also cover
`/admin/products/new` and `/admin/products/<id>`; Print orders › All must not match `/admin/orders/proofs`
(it doesn't today; keep the test). Add a test for every row: `navStateFor(url)` returns the right item/tab,
and staff with `["merchant"]` see only Google › Design images / Feed items.

### 1.6 New server pieces (summary; details in the packages)

| Route | Gate | Purpose | Writes |
|---|---|---|---|
| `GET /api/admin/nav-counts` | requireAdmin (staff: `{}`) | sidebar/tab badges | none |
| `GET /api/admin/search?q=` | requireAdmin | ⌘K data hits | none |
| `GET /api/admin/notifications`, `POST …/read` | verifyAdmin + area filter | bell | read state LOCAL / `admin_notification_state` |
| `GET /api/admin/needs-action` | requireAdmin | grouped work queue | none |
| `POST /api/admin/orders/accept-artwork` | requireAdmin | Artwork proofs "Accept and continue" | LOCAL overlay / LIVE `items[i].artworkAccepted*` |
| `GET /api/admin/orders/[id]/print-worksheet` | requireAdmin + `containsPricingFields` guard | print work sheet | none |
| `GET /api/admin/products/[id]/price-steps` | requireAdmin | synced price steps via the real engine | none (SinaLite read, rate-limited) |
| `POST/DELETE /api/admin/push/subscription`, `GET/POST /api/admin/push/prefs` | verifyAdmin | Web Push | LOCAL / `admin_push_subscriptions` |
| `/api/account/orders/[id]` (GET), `/api/account/pending/delete` (POST), `/api/account/orders/[id]/message` (POST) | ID token + ownership | portal | delete pending (LIVE, confirm); email to support@ |

Firestore rules: no change needed (new collections are Admin-SDK only and the default deny covers them). Never
widen `isAdmin()`.

---

## 2. Work packages (exclusive file ownership)

Each package owns its files. Nobody else edits them; ask the owner. "Uses (read-only)" = may import, not edit.
Every package's acceptance includes: (a) its inventory checklist ticked by a reviewer, (b) design screen
compared desktop + `M-*` phone at 390 px, light and dark, (c) `npm test` + money golden green, (d) no console
errors, (e) Lighthouse/INP no worse than baseline on that page, (f) staff account (merchant area) cannot open or
see it (except Google tabs allowed to staff).

### Section 1: Shell

**S1 Shell frame** (in progress)
- Files: `app/[lang]/(site)/admin/layout.js`, `app/[lang]/(site)/admin/loading.js`,
  `components/admin/shell/AdminShell.js`, new `components/admin/shell/{Sidebar,TopBar,PhoneBars,PhoneMenuSheet,FullscreenButton,ThemeSwitch,HealthDot}.js`,
  `lib/admin-device-prefs.js`; delete `components/admin/AdminNavList.js` once nothing imports it.
- Preserve: inv/frame §1.3, §2 (all), §6 items 1, 2, 8, 9; the gate states; the `.admin-main` class on content.
- Screens: Dashboard (frame), PhoneMenu, PhoneDashboard (bars), FrameStates, Main (components).
- Accept: 17 items in 5 groups; staff sees only Google; Add product hidden for staff; Escape/backdrop close
  the phone menu; theme persists and **does not stay dark on the storefront after Sign out/logo click**; full
  screen toggles and hides on iPhone; Header "Admin Portal" lands on `/admin` with the right theme.

**S2 UI kit + admin.css**
- Files: `components/admin/ui/**`, `app/[lang]/(site)/admin/admin.css`.
- Do: §1.3 list; fix the `html[...]` selectors (§1.2); `Table` stacked rows; `Sheet` bottom sheet; `Pager`;
  `MaskedSecret`; `CopyField`.
- Accept: a kit demo route is **not** shipped (dev-only story file at most); every component keyboard-usable;
  44 px targets on phone; reduced-motion respected; no selector outside `.ax`/`.ax-theme-root` (a test greps
  `admin.css` for `^\s*(html|body|:root)\b`).

**S3 Nav model + counts**
- Files: `lib/admin-nav.js`, new `app/api/admin/nav-counts/route.js`, new `tests/admin-nav.test.mjs`.
- Data: reuse `lib/admin-dashboard.js` cache (`globalThis.__apexDashboard`) for work queues; Firestore `count()`
  for products/ss_products/promoCodes.
- Accept: route-map table (§1.5) fully tested; counts equal the Orders tab counts (`printTabOf`) and the
  dashboard "Needs you" numbers.

**S4 ⌘K search**
- Files: `components/admin/shell/CommandPalette.js`, new `app/api/admin/search/route.js`, new
  `lib/admin-search.js`, new `tests/admin-search.test.mjs`.
- Accept: pages always searchable (staff: only theirs); data hits for AWM code, order id prefix, SinaLite #,
  customer name/email, product name/SKU; Enter opens; arrows move; Esc closes; no costs/addresses in results.

**S5 Bell / notifications (in-admin)**
- Files: `components/admin/shell/NotificationsPanel.js`, new `app/api/admin/notifications/route.js`,
  `app/api/admin/notifications/read/route.js`, `lib/admin-notifications.js` (pure builders, tested),
  `lib/admin-notifications-store.js`.
- Screens: Notifications, M-Notifications.
- Accept: the unread count matches; filters; mark all read; each row deep-links (`/admin/orders?order=…`,
  `/admin/orders/apparel/…`, `/admin/sync`); staff only see their area (merchant: none for now); LOCAL read
  state on this computer.

**D1 Dashboard**
- Files: `app/[lang]/(site)/admin/page.js`, `components/admin/ShippingAdjustmentsCard.js`.
- Preserve: inv/frame §3 (all), §6 items 3–7, `lib/admin-dashboard.js` untouched (tests green).
- Screens: Dashboard, PhoneDashboard.
- Accept: period chips + Refresh (fresh=1 to 3 loaders); "Needs you" rows link exactly as today (the label
  "Print orders at SinaLite" = the old "submitted to SinaLite (proofs)" row → `&tab=sinalite`); Recent orders
  link rules; test-order footnote; Visitors honest "Not connected" (no fake Connect button unless B3 is built);
  Add product menu (print/apparel), hidden for staff.

### Section 2: Orders

The 2,453-line `admin/orders/page.js` is split first (O2 does the split in one PR with **no visual change**, so
reviewers can diff behaviour), then O3/O5 restyle.

**O2 Orders router + Print orders list + Abandoned list/detail**
- Files: `app/[lang]/(site)/admin/orders/page.js` (becomes a thin router: data load, `?type/tab/days/order`,
  pushState/popstate, `patchOrder`), new `components/admin/orders/{useOrdersData.js,PrintOrdersList.js,AbandonedList.js,AbandonedDetail.js,RecoverySheet.js,orders.module.css}`.
- Preserve: inv/print-orders §1–6, §7.2, §8.2, §9 A1/A2/A14, §15, §16 items 1, 2, 12, 15, 16, 17.
- Screens: PrintOrders, Abandoned, AbandonedDetail, RecoverySheet (+ M-).
- Accept: every deep link in inv/print-orders §2; tab counts; the cross-kind chip; the new print search box
  (client: id, name, email, SinaLite #); Abandoned chips/KPIs/search; Stripe link open/copy; delete confirm; the
  recovery flow offers only real promo codes and goes through preview.

**O3 Print order page**
- Files: new `components/admin/orders/{PrintOrderPanel.js,PrintOrderItems.js,PrintStatusSheet.js,DispatchActions.js,ChangeShippingSheet.js,CustomEmailSheet.js,ApparelMockupRender.js}`,
  new `lib/production-progress.js` + `tests/production-progress.test.mjs`, new
  `app/api/admin/orders/[id]/print-worksheet/route.js`, new `app/[lang]/(site)/print/print-orders/[id]/page.js`.
- Uses: O5 components, kit.
- Preserve: inv/print-orders §7.1–7.11, §8.1, §8.4, §8.5, §8.8, §9 A3–A13, §16 items 3–11, 13, 14.
- Screens: PrintOrder, M-PrintOrder, StatusSheet1–3 (print variant: 9 statuses), EmailSheet,
  ShippingMethodSheet, WorkSheet (print variant).
- Accept: SinaLite submit sends the same body, keeps the 409 artwork confirm and refetch; In-House writes the
  same 5 fields with the same confirm text; Shipped on a non-pickup order → shipment step → notify; pickup →
  notify; Mark Ready for Pickup; change-shipping never changes totals and shows Store Expense/Saved/Exact Match;
  artwork add/replace/remove with progress + Cancel; progress strip labelled Internal; the work sheet route
  refuses pricing fields (unit test).

**O4 Apparel orders list + apparel order page**
- Files: `components/admin/ApparelOrdersList.js`, `components/admin/ApparelStatusPill.js`,
  `components/admin/ApparelOrderActions.js` (remove dead `TrackingCard`), `components/admin/ApparelStatusDialog.js`,
  `components/admin/SsBlankOrderModal.js`, `components/admin/SsInvoices.js` (`OrderSsInvoices` only; the tab
  part is P6's: coordinate, or P6 takes the tab into its own file), `app/[lang]/(site)/admin/orders/apparel/[id]/page.js`,
  `app/api/admin/apparel-orders/blanks-ordered/route.js` (only if GAPS B2 extra fields are approved).
- Uses: `lib/production-progress.js` (O3), O5 components.
- Preserve: inv/apparel-orders §1, §2 (all), §7, §9 items 2–4, 6, 9–12.
- Screens: ApparelOrders, Order, PhoneOrder, StatusSheet1–3, BlanksSheet, SSOrderSheet, SSReviewSheet,
  SSResultSheet, M-*.
- Accept: code rename across split parts; 7 statuses; blanks chip/Undo; "Print label · N box(es)" → the 4×6 page
  with `?boxes`; S&S modal: combine, repeat, add by hand, TEST/LIVE header, Pay-with guard, final confirm,
  local "not saved" note; status history email states; overlay-failure notices; "Older than 3 days" chip.

**O5 Shared order widgets (money and shipping critical; one senior owner)**
- Files: `components/admin/EmailFlow.js`, `components/admin/OrderPricingBreakdown.js`,
  `components/admin/OrderShippingSection.js`, `components/admin/EshipperShipmentCard.js`, new
  `components/admin/orders/{LivePricesSheet.js,LabelConfirmSheet.js}`.
- Preserve: inv/print-orders §8.3, §8.6, §8.7, §10, §11, §12; inv/apparel-orders §2.4, §2.5, §2.10, §9 items 5, 7, 8.
- Screens: Breakdown, LivePrices, LabelConfirm, EShipperStates, StatusSheet3 (preview), EmailSheet.
- Accept: request bodies byte-identical for every eShipper action (snapshot tests with mocked `adminFetch`);
  edits clear prices; Residential re-price; signed quoteToken + expectLive; 409 reviewAgain path; "Exactly what
  will be sent" JSON; live red confirm vs test; outcome unknown link/clear; cancelled history; label via blob;
  billing details; profit hidden on 403; Breakdown Escape/backdrop/scroll lock + Export CSV (admin-only);
  NotifyCustomerDialog stages and local/mock/sent results; sandboxed iframe kept.

**O1 Needs action**
- Files: new `app/[lang]/(site)/admin/needs-action/page.js`, `app/api/admin/needs-action/route.js`,
  `lib/needs-action.js`, `tests/needs-action.test.mjs`, `components/admin/orders/NeedsActionRow.js`.
- Uses: O3/O4/O5 flows (opens them; no new writes).
- Screens: Orders, PhoneOrders.
- Accept: the group counts equal the tab counts; each button ends in "…" and opens the existing confirm/flow;
  "Print label…" = the 4×6 package label (GAPS C3); open print orders and apparel orders appear here and still
  appear in their own lists.

**O6 Artwork proofs**
- Files: new `app/[lang]/(site)/admin/orders/proofs/page.js`, `lib/artwork-review.js` (+ test),
  `app/api/admin/orders/accept-artwork/route.js`, `lib/artwork-accepted-store.js` (LOCAL/LIVE like
  `blanks-ordered-store.js`).
- Uses: O3 artwork upload handler, O5 email flow, the existing `approve-proof`.
- Screens: ProofReview, M-ProofReview.
- Accept: lists print orders with warnings and SinaLite proofs; Email customer → preview first; Replace file =
  the same upload; Accept writes LOCAL on this computer; SinaLite proof approval unchanged.

### Section 3: Products, categories, pricing

**P1 Print products list + import/export**
- Files: `app/[lang]/(site)/admin/products/page.js`, new `components/admin/products/{ImportSheet.js,ProductsTable.js}`.
- Preserve: inv/print-products §1 (all), §8 items 1–4, 18.
- Screens: Products, ImportSheet, M-Products, M-ImportSheet.
- Accept: tabs/filters/attention deep link; visibility toggle; delete custom only with confirm; export = all
  products; import steps/mappings/modes identical (no base_cost); pagination 25.

**P2 Edit product + new custom product**
- Files: `products/[id]/page.js`, `products/new/page.js`, new `components/admin/products/{CustomPrintEditor.js,SyncedPricingPanel.js,PriceStepsSheet.js}`,
  `components/admin/OptionOverridesEditor.js`, new `app/api/admin/products/[id]/price-steps/route.js`.
- Uses (read-only): `lib/custom-print-pricing.js`, `lib/markup-engine.js`, `components/admin/MerchantListingTab.js` (H3).
- Preserve: inv/print-products §2, §3, §6, §8 items 5–11.
- Screens: EditProduct, CustomProduct, PriceSteps (+ M-).
- Accept: one Save; hidden tabs stay mounted; payload keys identical (snapshot test of the built payload for a
  synced and a custom product); `needsAttention` recompute; synced price steps equal the storefront price for
  the same combo (golden); the simulator uses server settings only (C6).

**P3 Categories (page host for Storefront tabs too)**
- Files: `app/[lang]/(site)/admin/categories/page.js`, new `components/admin/categories/CategorySheet.js`.
- Preserve: inv/print-products §4.1–4.5, §8 items 12, 13, 20.
- Screens: Categories, CategorySheet.
- Accept: create/edit identical fields incl. Landing page & Google, template overrides, FAQs, tiers; duplicate
  slug refused; no delete; search/filters; decide `orderBy(displayOrder)` knowingly (show categories without
  it, sorted last).

**P4 Print pricing**
- Files: `app/[lang]/(site)/admin/pricing/page.js` (+ optional split into `components/admin/pricing/*`).
- Preserve: inv/print-products §5, §8 items 10, 16; inv/settings §11 (moved here from Settings).
- Screens: Pricing, Costing, Markups.
- Accept: calculator math identical (unit tests on the extracted function); sale line only via the real engine
  (C4); custom-print save writes the same doc with a confirm ("changes every custom print price"); markups save
  + per-category rows.

**P5 Apparel catalog + editor**
- Files: `apparel/page.js`, `apparel/new/page.js`, `apparel/[id]/page.js`, new `components/admin/apparel/ApparelEditor.js`
  (shared form; keeps the N vs E differences as props), `components/AdminGarmentCalibration.js` (admin-only
  file; restyle into a Sheet).
- Preserve: inv/apparel-products §1–3, §5 all, §6 quirks decided knowingly.
- Screens: Apparel, EditApparel, CalibrationSheet (+ M-).
- Accept: payload byte-compatible (snapshot); per-colour photo override/inherit; calibration staged until Save;
  Merchant tab hides Save; client fallbacks kept.

**P6 S&S page (Apparel products/pricing/ordering/invoices tabs)**
- Files: `app/[lang]/(site)/admin/apparel/ss/page.js` (tab router reading `?tab=`), new
  `components/admin/ss/{SsBrowse.js,SsAdded.js,SsOrderingSettings.js}`, `components/admin/SsAdminParts.js`,
  `components/admin/DecorationSettings.js`, `components/admin/TaxonomySelect.js`, `components/admin/SsInvoices.js`
  (tab part `SsInvoicesTab`).
- Preserve: inv/apparel-orders §5 (all), §9 items 8, 13.
- Screens: SSAdded, SSCatalog, PrintAreas, VolumePricing, Decoration, SetSSOrdering, SSInvoices (+ M-).
- Accept: `?tab=` values per §1.5, the no-tab URL = Browse; bulk actions confirm with counts; Live S&S orders
  ON asks to confirm (C12); invoices auto-import on open; the Google Merchant sub-tab kept.

**P7 Apparel categories**
- Files: `app/[lang]/(site)/admin/apparel/categories/page.js`.
- Preserve: inv/apparel-products §4.
- Screens: ApparelCats, LandingSheet.
- Accept: counts/version check; storefront links in a new tab; landing text sheet with FAQs; no "New
  subcategory" (GAPS B3) unless the owner approves.

### Section 4: Shop

**H1 Storefront managers**: `components/admin/AdminMegaMenuManager.js`, `components/admin/AdminHomepageFeaturedManager.js`.
Preserve inv/print-products §4.6–4.7, §8 items 14–15. Screens MegaMenu, Homepage. Accept: "Save menu to the live
store…" and "Save homepage…" open a confirm; Auto-sync confirm kept; Custom Apparel locked.

**H2 Promo codes**: `promos/page.js`, `components/admin/PromoCustomerPicker.js`, new `components/admin/promos/PromoSheet.js`.
Preserve inv/shop §1, §7 items 3, 4, 13, 14. Screens Promos, PromoSheet. Accept: all three discount types, scope
pickers, the Free Shipping 409 alert, create-and-email, Email preview, Starts date (new, safe), delete confirm.

**H3 Google**: `merchant/page.js`, `components/admin/MerchantLiveStatus.js`, `components/admin/MerchantMockups.js`,
`components/admin/MerchantListingTab.js`, `search-console/page.js`. Preserve inv/shop §2, §3, §7 items 1, 2, 8–10.
Screens Google, GoogleImages, GoogleFeed, GoogleFeedSettings, GoogleSearch. Accept: staff view rules; `?tab=`;
Link all / Link to this product; editor dialog; caps; Search Console product pages + sitemaps (live-only guard);
real feed links (C9).

(Abandoned checkouts are O2.)

### Section 5: Reports, users, settings

**B1 Tax report**: `tax-report/page.js`. Preserve inv/shop §5, §7 item 11. Screen Tax. Accept: all columns
(sticky first column), presets + KPI tiles, CSV, cancelled list, footer.

**B2 Users**: `users/page.js`, new `components/admin/users/UserSheet.js`. Preserve inv/shop §6, §7 item 12.
Screens Users, UserSheet. Accept: areas list from `ADMIN_AREAS` (only merchant); confirms; own-row lock; local
read-only banner; promote prompt for password; pagination; UID searchable.

**B3 Settings tabs**: `settings/page.js` (tab router), new `components/admin/settings/{PaymentsTab,SuppliersTab,TaxTab,DeliveryTab,IntegrationsTab,ShippingClassesManager}.js`,
`components/admin/{SsApiKeysCard,GoogleMerchantCard,TaxSettingsCard,ShippingZonesCard,IntegrationsCard}.js`.
Preserve inv/settings §0–16, §18, §19. Screens Settings, SetSuppliers, SetTax, SetDelivery, SetIntegrations.
Accept: every persisted key saved by the same route with the same body (snapshot tests); masked secrets never
posted back; Stripe enable toggle present; SinaLite auto-submit and LIVE endpoint confirm (C11); the Merchant
`?check=1` only when the Integrations tab mounts; kg units; `active` flag kept; the custom print engine card
removed (lives in P4) with a link; separate forms (no Enter-submits-Stripe quirk).

**B4 Sync**: `sync/page.js`, `components/admin/SyncOverview.js`. Preserve inv/shop §4, §7 items 5, 6. Screen Sync.
Accept: all cards/anchors; Sync now gets a confirm ("writes the live catalogue"); price calc stream; run history;
cost columns admin-only.

### Section 6: Customer portal account area

**C1 Portal**: `app/[lang]/(site)/account/page.js` (split into new `components/account/{AccountShell,AccountDashboard,AccountOrders,AccountOrderCard,AccountAddresses,AccountProfile}.js` + `account.module.css`), new
`app/[lang]/(site)/account/orders/[id]/page.js`, new `app/api/account/**` routes (§1.6), i18n keys in
`lib/i18n/messages/*` (EN and FR; run `npm run i18n:check`).
- Must not touch: `components/Header.js`, `components/Footer.js`, login/register/forgot/checkout success.
- Preserve: inv/settings §21, §26 (all).
- Screens: PortalHome, PortalOrder (ignore the canvas "Dark mode" control and the striped design note).
- Accept: Header/Footer pixel-identical (screenshot diff); `?tab/?filter` deep links; resume payment; pickup
  box; scrubbed provider names (a test feeds SinaLite/eShipper/S&S/Huuneh/Stripe strings through every
  portal renderer); order timeline from customer status only; FR strings complete; Remove unfinished checkout
  confirms and checks ownership server-side; Proofs to approve = empty state until the admin side exists.

### Section 7: Phone layouts

Built inside each package (kit `Table`/`Sheet`/`PillTabs` make it automatic). **R1 Phone QA** (no file
ownership; files bugs to owners): every `M-*`/`Phone*` screen at 390 px and 375 px, iPhone Safari + Android
Chrome: stacked rows labelled, one-column grids (figure cards two across), side panels under the content,
bottom sheets with grab handle and full-width buttons, ≥ 44 px targets, inputs 16 px, progress strip one thin
row + "Step N of 5", no sideways scroll except pill tabs and the Tax table.

### Section 8: Full screen, installable app, push

**A8-1 PWA + App tab**
- Files: new `public/admin.webmanifest`, `public/admin-sw.js`, `public/admin-icons/{icon-192.png,icon-512.png,icon-maskable-512.png,apple-touch-icon.png}`,
  `scripts/make-admin-icons.mjs` (sharp; crops the peak from the real logo; the owner approves the output),
  `lib/admin-pwa-meta.js` (metadata object S1 spreads into the layout), `components/admin/settings/AppTab.js`,
  `components/admin/shell/useInstallPrompt.js`, `components/admin/shell/registerAdminSw.js`.
- Manifest: name/short_name "Apex Admin", `start_url "/admin"`, `scope "/admin"`, `display "standalone"`,
  `display_override ["window-controls-overlay","standalone"]`, `theme_color "#14122A"`, `background_color "#F5F5F7"`,
  icons 192/512/maskable.
- SW: registered from the shell only (`navigator.serviceWorker.register("/admin-sw.js", {scope: "/admin"})`);
  handles `push`, `notificationclick` (open/focus same-origin `/admin…` URLs only), badge; **no fetch caching**;
  unregister on sign-out.
- Accept: Chrome shows Install only on `/admin`; the storefront has no manifest link and no SW (check
  `navigator.serviceWorker.getRegistrations()` on `/` and view-source); iPhone Add to Home Screen gives the
  icon and its own window; Install button hides when standalone; full screen prefs work.

**A8-2 Push alerts** (owner approval for the dependency and the live-path hooks)
- Files: new `app/api/admin/push/subscription/route.js`, `app/api/admin/push/prefs/route.js`, `lib/admin-push.js`,
  `lib/admin-push-store.js`, `lib/admin-events.js`, tests; one-line fire-and-forget `emitAdminEvent()` calls in
  `lib/order-finalize.js`, `app/api/admin/orders/submit-ss/route.js`, `app/api/admin/orders/eshipper-shipment/route.js`,
  `app/api/sync/route.js`, the price-check job (each reviewed by that file's package owner plus the T1 owner).
- Rules: VAPID keys in env only; permission asked only after a tap; subscription stored against uid
  (LOCAL `.data/admin-push-local.json` on this computer); before sending, re-read the user's custom claims and
  send only allowed types/areas; delete on 404/410; payloads carry order code + first name only (C10); a push
  failure can never throw into the order/S&S/eShipper path (try/catch, not awaited).
- Accept: unit tests for the area filter and payload builder; a local end-to-end on this computer with a local
  subscription; `emitAdminEvent` calls proven non-blocking (a test makes the sender throw and checks the order
  path still succeeds).

### Cross-cutting packages

- **T1 Money golden** (`tests/money-golden.test.mjs`, `tests/golden/*.json`, `scripts/make-money-golden.mjs`):
  generated from the **backup** copy (`E:/Claude Projects/apex-storefront-backup-dec23-beforeAdminRedesign`) so it
  captures pre-redesign behaviour; covers SinaLite markup tiers/category/product overrides/sales, custom print
  formula (flat + pages + cover), apparel tiers/decoration/oversize/small order, shipping zones/classes/eShipper
  markup/Huuneh/mixed carts/box limits, tax per province, profit/charges. Add to `npm test`.
- **T2 Security** (`tests/admin-routes.test.mjs` extension, `tests/admin-security.test.mjs`): every admin route
  gated; new routes no-store; staff token refused everywhere except merchant routes; XSS check (no
  `dangerouslySetInnerHTML` in new code except the theme script; email preview stays `sandbox=""`); SW scope; no
  secrets in client bundles (grep `.next/static` for `sk_`, `whsec_`, VAPID private key); ethical-hacking pass
  on new endpoints (IDOR on account routes, search injection, rate limits).
- **T3 Storefront unchanged**: compare `docs/admin-redesign/baseline/*.jpg` (home, products, product-7,
  apparel) plus `/account`, cart, checkout before/after; `git diff --stat` must show no change to the forbidden
  files in rule 7.
- **T4 Parity**: one checklist per inventory (copy each "Easy to lose" + counts); a reviewer ticks each on the
  new UI, logging the screen and the test that covers it.
- **T5 Dead code**: GAPS A9 list; remove only with owner OK; a grep proves no importers.
- **P-CLEAN (last, owner-approved)**: remove `globals.css:660-790` admin rules and the `.admin-main` observer once
  no admin page uses them; storefront screenshot diff must be identical.

---

## 3. Order of work and parallelism

1. **Week-0 day** (serial): S2 kit fixes (§1.2 selectors), S3 nav tests, T1 golden from the backup, T2 gate scan.
2. **Section 1** in parallel: S1, S4, S5, D1.
3. **Section 2**: O2 split first (no visual change), then O3, O4, O5 in parallel; O1 and O6 after O3/O5 expose
   their flows.
4. **Sections 3, 4, 5** are independent of each other: P1–P7, H1–H3, B1–B4 all in parallel (P3 and H1 coordinate
   on `categories/page.js`: P3 owns the page, H1 the managers).
5. **Section 6** C1 (parallel with 3–5; separate folder).
6. **Section 7** R1 continuously; **Section 8** A8-1 after S1; A8-2 last, after owner approval.
7. After each section: run the site, compare with the HTML screens, run T3/T4, and stop for the owner's check
   (README process).

---

## 4. Top risks

1. **Splitting `orders/page.js` (2,453 lines)** without changing behaviour: SinaLite submit (a real order),
   In-House and status buttons (LIVE client writes even from `next dev`), `?order=` history handling, and split
   carts. Mitigation: O2 does a pure extraction PR, plus request-body snapshot tests.
2. **eShipper and S&S safety chains restyled into new sheets**: a dropped `quoteToken`/`expectLive`, a lost
   confirm, or a non-busy-safe backdrop creates billed labels or orders. Mitigation: one owner (O5), byte-identical
   body tests, testing with Live off.
3. **Design simplifications hide real features** (Search Console, Merchant status, Tax columns, Sync history, Promo
   Free Shipping and scopes, Category SEO/FAQs, Stripe enable toggle). Mitigation: GAPS Part A + the T4 checklist.
4. **Money and units from the design** (lb vs kg, sale "Ends", options %, base_cost import, simulator defaults,
   pickup in change-shipping). Mitigation: GAPS Part C, golden tests, figures from code only.
5. **Dark theme / CSS leaking to the storefront** after client navigation (selectors on `html`/`body`; the
   attribute left set). Mitigation: §1.2 fix + T3.
6. **New security surface**: search, notifications, push, account routes, and the design's multi-area staff
   (deferred). Mitigation: rule 9, T2, keep `ADMIN_AREAS` = merchant only.
7. **Push hooks in live money paths** (finalize/webhook, submit-ss, eShipper). Mitigation: owner approval,
   fire-and-forget, a test that a throwing sender can't fail the path.
8. **PWA leaking to the shop** (`app/manifest.js` would be global; a root-scoped SW would control the shop).
   Mitigation: static manifest via admin metadata only, SW scope `/admin`, no caching, T3 check.
9. **Analytics on admin pages** (Clarity recording PII and costs) is a pre-existing exposure that the redesign
   makes more visible. Owner decision (GAPS C13); not changed without approval.
10. **Live writes during testing**: many admin actions write production from `next dev`. Mitigation: rule 10 list,
    `APEX_LOCAL_PREVIEW=1`, mocked tests, and reviewers reading the requests instead of pressing the buttons.
