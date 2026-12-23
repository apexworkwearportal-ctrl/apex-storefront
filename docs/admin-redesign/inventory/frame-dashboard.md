# Admin redesign inventory: shell (layout, nav, gating) + Dashboard

Scope: `app/[lang]/(site)/admin/layout.js`, `loading.js`, `page.js` (Dashboard), `components/admin/AdminNavList.js`,
`components/admin/ShippingAdjustmentsCard.js`, `lib/admin-areas.js`, `lib/admin-auth.js`, `lib/admin-fetch.js`,
`lib/admin-dashboard.js`, `app/api/admin/dashboard/route.js` (+ the two other APIs the dashboard calls:
`app/api/admin/search-console/route.js` `?part=summary`, `app/api/admin/shipping-adjustments/route.js`),
`lib/auth-context.js` (isAdmin/staffAreas source), `proxy.js`, `firestore.rules`, `storage.rules`, admin CSS in
`app/globals.css:660-790`.

This is the contract: everything below must still exist (or be deliberately replaced) after the redesign.

---

## 1. Access model (who can open what)

### 1.1 Client-side identity (`lib/auth-context.js`)
| Item | Detail | Where |
|---|---|---|
| `isAdmin` | `user && (claims.admin === true \|\| userData.role === "admin")`. UI hint only; servers re-check. | auth-context.js:39-46, 143 |
| `staffAreas` | `cleanAreas(claims.staff)`; forced to `[]` when the user is a full admin. | auth-context.js:46, 146 |
| `userData` | Firestore `users/{uid}` read in the browser; auto-created (`name,email,addresses,createdAt`) if missing. | auth-context.js:55-75 |
| `logout()` | Firebase `signOut`, toggles `loading`. | auth-context.js:~114 |

### 1.2 Limited staff areas (`lib/admin-areas.js`)
| Item | Detail | Line |
|---|---|---|
| `ADMIN_AREAS` | One area today: `id:"merchant"`, label "Google Merchant only", description text (shown on Users page), `paths:["/admin/merchant"]`, `home:"/admin/merchant"`. | 8-16 |
| `cleanAreas(value)` | Drops unknown ids, de-dupes. Used by client auth, server gate, Users API. | 20-22 |
| `areaAllowsPath(areas, path)` | Exact path or sub-path of an area's `paths`. | 25-28 |
| `areaHome(areas)` | First area's home, else `/account`. | 30-32 |
| Claim shape | `staff: ["merchant"]` custom claim, set only by `/api/admin/users` with Admin SDK (users/route.js:106); Firestore `users/{uid}.role="staff"`, `areas:[...]` mirrored (users/route.js:112). | comment 1-7 |

### 1.3 Layout gate (`app/[lang]/(site)/admin/layout.js`)
| State | Behaviour | Line |
|---|---|---|
| `isStaff` | `!isAdmin && staffAreas.length > 0` | 45 |
| `staffMayOpen` | `isStaff && areaAllowsPath(staffAreas, pathname)` | 46 |
| Staff on a page outside their area | `router.replace(areaHome(staffAreas))` (e.g. staff opening `/admin` lands on `/admin/merchant`) | 47-49 |
| Signed out | `router.push("/account/login")` once loading ends | 82-86 |
| Loading | Full-screen centered spinner + text "Verifying Apex Administrator Permissions..." (no sidebar) | 88-106 |
| Not admin and not allowed staff | "Access Denied" screen: ShieldAlert icon, h1, text "You do not have administrative privileges to access this area.", buttons **Go to Account** (`/account`) and **Sign Out** (`logout()`) | 108-137 |
| Admin path language | proxy always rewrites `/admin...` to internal `/en/...` (admin never French, ignores `apex_lang` cookie) | proxy.js:56, 74 |
| Pathname | `useSitePathname()` strips internal `/en` `/fr` so nav matching uses public paths | lib/use-site-pathname.js:8-10 |

NOTE: there is no server-side page gate. `proxy.js` does no auth for `/admin` (only language rewrite); all protection is the client gate above plus every `/api/admin/*` route calling `requireAdmin`/`requireAccess`, plus Firestore/Storage rules. A redesign must keep (or strengthen) every one of those.

### 1.4 Server gate (`lib/admin-auth.js`)
| Function | Behaviour | Line |
|---|---|---|
| `verifyAdmin(req, area)` | Needs `Authorization: Bearer <Firebase ID token>`; 500 if Admin SDK missing; 401 "Sign in as an admin to continue." if no header; `verifyIdToken(token, checkRevoked=true)` → 401 "Your session has expired. Sign in again."; pass if `decoded.admin === true`; else pass if Firestore `users/{uid}.role === "admin"`; else pass if `area` given and `cleanAreas(decoded.staff)` includes it (claim only, never Firestore); else 403 "Admin access required." | 24-48 |
| `requireAdmin(req)` | Full admins only. Returns `null` or a JSON error Response with `Cache-Control: no-store`; unexpected errors → 500 "Could not verify admin access." | 63-72 |
| `requireAccess(req, area)` | Admin or staff with that area. Used only by `/api/admin/merchant/{feed,listing,mockups,settings,status}` (area `"merchant"`). | 51-60 |
| Email trust | Emails/domains deliberately never grant admin. | comment 1-8 |

### 1.5 Browser fetch helper (`lib/admin-fetch.js`)
`adminFetch(url, options)` waits `auth.authStateReady()`, attaches `Authorization: Bearer <getIdToken()>`, then plain `fetch`. Every admin page call goes through this (lines 6-12). No refresh/retry logic; no token = request goes out without header (server returns 401).

### 1.6 Firestore rules (`firestore.rules`) — admin-relevant
| Path | Rule | Line |
|---|---|---|
| `isAdmin()` | claim `admin==true` OR `users/{uid}.role=='admin'` (doc get) | 22-28 |
| `privilegedFields()` | `role, admin, isAdmin, superadmin, permissions, claims, areas, staff` | 31-33 |
| `categories`, `apparel_categories`, `products`, `apparel_products` | public read, admin write | 38-56 |
| `settings/{id}` | public read only for `pricing`, `megaMenu`; else admin; write admin | 60-63 |
| `users/{uid}` | read owner/admin; create/update by owner or admin but never touching privileged fields (roles only via server); delete admin | 69-78 |
| `orders`, `pendingOrders`, `quotes` | read admin or owner (`userId`); write admin | 81-95 |
| `syncLogs`, `promoCodes` | admin read/write | 103-110 |
| `promoUsages` | read admin or owner; write admin | 112-115 |
| `sinaliteCatalog`, `ss_products` | admin only | 118-126 |
| `orderCosts`, `orderShipments` | `if false` for everyone incl. admins (server Admin SDK only; hidden cost/eShipper price data) | 131-140 |
| default | deny | 142 |
Staff (`staff` claim) get NOTHING extra in rules (same as a customer).

### 1.7 Storage rules (`storage.rules`)
| Path | Rule | Line |
|---|---|---|
| `isAdmin()` | claim `admin==true` only (NOT users.role — differs from Firestore) | 6-8 |
| `isAllowedFile()` | `< 25 MB`, `image/*` or `application/pdf` | 11-15 |
| `products/**`, `categories/**` | public read; admin write (or delete) with allowed file | 17-25 |
| `artwork/**` | admin read; admin write (customer uploads go through `/api/upload`) | 30-33 |
| `uploads/**` | public `get`, admin `list`, admin write | 35-40 |
| default | deny | 42 |

### 1.8 Other gating touchpoints
- `public/robots.txt:11` `Disallow: /admin`.
- `components/Header.js:721-738, 1225-1226` "Admin Portal" link (desktop account dropdown + mobile menu), shown when `isAdmin` (deep link into `/admin`). Staff do NOT see it.
- `components/LanguagePrompt.js:23` never shown on `/admin`; `components/UploadProgress.js:92-97` English text on `/admin`.
- Admin layout does not mount storefront Header/Footer (pages mount Header individually); root layout still loads GTM/Ads/Clarity scripts on admin pages (`app/[lang]/layout.js:76-104`).

---

## 2. Admin shell (`layout.js`)

### 2.1 Sidebar (`<aside id="admin-sidebar" class="admin-sidebar">`, lines 210-314)
- Logo block: link to `/` (storefront home), blue ▲ tile, "APEX" / "WORKWEAR" (222-246).
- Close button `.admin-nav-close` (X), visible ≤1024px only (219-221).
- Clicking any link inside the sidebar closes the mobile drawer (214).
- Nav list wrapped in `<Suspense>` with fallback "Loading navigation..." (250-256) (needed because `AdminNavList` uses `useSearchParams`).
- Footer badge: avatar initial (`userData.name[0]` or "A"), name (`userData.name` → "Limited access" for staff → "Admin Operator"), `user.email` (259-292).
- "Apex Workwear Suite" label + **Exit** button → `logout()` then `router.push("/")` (139-142, 294-312).

### 2.2 Nav sections and items (exact labels, hrefs, icons — lines 144-202)
| Section | Label | href | Icon |
|---|---|---|---|
| OVERVIEW | Dashboard | `/admin` | LayoutDashboard |
| PRICE CALCULATOR | Calculator & Formulas | `/admin/pricing?tab=calculator` | Calculator |
| | Site & Category Markups | `/admin/pricing?tab=markups` | Sliders |
| CATALOG & PRODUCTS | Synced Catalog (API) | `/admin/products?type=synced` | Package |
| | Custom In-House Products | `/admin/products?type=custom` | Sparkles |
| | Categories Taxonomy | `/admin/categories?tab=taxonomy` | FolderEdit |
| | Header Mega Menu | `/admin/categories?tab=megamenu` | Layers |
| | Homepage Products | `/admin/categories?tab=featured` | Sparkles |
| | Add Custom Product | `/admin/products/new` | Plus |
| APPAREL & EMBROIDERY | Apparel Catalog | `/admin/apparel` | Shirt |
| | S&S Catalog | `/admin/apparel/ss` | PackageSearch |
| | Apparel Taxonomy | `/admin/apparel/categories` | FolderEdit |
| | Add Apparel Product | `/admin/apparel/new` | Plus |
| ORDERS & FULFILLMENT | Print Orders | `/admin/orders?type=print` | ShoppingBag |
| | Apparel Orders | `/admin/orders?type=apparel` | Shirt |
| | Abandoned Checkouts | `/admin/orders?type=all&tab=abandoned` | AlertCircle |
| | Tax Report | `/admin/tax-report` | Receipt |
| MARKETING & PROMOTIONS | Promo Codes & Discounts | `/admin/promos` | Ticket |
| | Google Merchant | `/admin/merchant` | ShoppingCart |
| | Google Search | `/admin/search-console` | Search |
| SYSTEM & INTEGRATIONS | Sync operations | `/admin/sync` | RefreshCw |
| | Users & Admin Access | `/admin/users` | Users |
| | Admin Settings | `/admin/settings` | CreditCard |

Total: 7 sections, 23 links. For staff, items are filtered by `areaAllowsPath` on the path part (query/hash removed) and empty sections dropped (203-205) — a merchant staff sees only MARKETING & PROMOTIONS → Google Merchant.

Memory note: the sidebar order/grouping is the user's "original sidebar" decision (keep unless the user approves the new IA).

### 2.3 Active-item rules (`components/admin/AdminNavList.js`)
| Rule | Line |
|---|---|
| Reads `?tab` and `?type` from URL | 7-9 |
| Dashboard active only on exact `/admin` | 12 |
| Apparel: `/admin/apparel/ss`, `/categories`, `/new` light only themselves; `/admin/apparel` and any other `/admin/apparel/<id>` (product edit) light "Apparel Catalog" | 15-22 |
| Products: `/admin/products/new` lights "Add Custom Product" only; on `/admin/products` `type` defaults to `synced`; `/admin/products/<id>` lights nothing | 25-35 |
| Pricing: `tab=markups` vs default/`calculator` | 38-45 |
| Categories: `megamenu`, `featured`, default/`taxonomy` | 48-55 |
| Orders: `/admin/orders/apparel/<id>` lights "Apparel Orders"; `tab=abandoned` lights Abandoned only; else `type=apparel` vs anything else = Print | 58-71 |
| Fallback: `pathname.startsWith(basePath)` | 73-74 |
| Styling: section title 0.65rem caps; active = bold, blue bg 15%, `#60A5FA` text, 3px left border | 78-122 |

### 2.4 Top bar (`header.admin-topbar`, 320-386)
| Element | Behaviour | Line |
|---|---|---|
| Hamburger `.admin-menu-btn` | opens drawer; `aria-controls="admin-sidebar"`, `aria-expanded` | 321-330 |
| Quick search input | placeholder "Search catalog, products, SKUs, or orders..."; only stores `searchQuery` state; NO submit, NO results, NO navigation (decorative today). A redesign may make it real, but must not pretend. | 41, 332-350 |
| "System Operational" pill with pulsing dot (`.status-dot-pulse`, globals.css:337) | static text, not wired to any health check; hidden ≤1024px | 355-370 |
| **Add Product** button → `/admin/products/new` | rendered only when `isAdmin` (hidden from staff); label hidden ≤640px | 372-384 |

### 2.5 Shell behaviours easy to lose
| Behaviour | Line |
|---|---|
| Phones: MutationObserver labels every `<table>` in `.admin-main` — adds class `admin-card-table` and `data-label=<th text>` on each `td`, so CSS (`globals.css:771-780`) shows rows as cards. Tables can opt out with class `admin-keep-table`. Applies to ALL admin pages. | 51-71 |
| Escape closes the mobile drawer (only listener while open) | 73-79 |
| Backdrop `.admin-backdrop` click closes drawer | 315 |
| Drawer CSS: ≤1024px sidebar becomes fixed off-canvas (`width:min(300px,86vw)`, z 1001, backdrop z 1000) | globals.css:675-680 |
| Global phone overrides for all admin pages (≤640px): grids forced to 1 column, flex wrap, inputs 16px (no iOS zoom), modal `position:fixed;inset:0` turned into bottom sheets, h1/h2 sizes | globals.css:~750-768 |
| `.admin-main` is the scroll container (content `height:100vh; overflow:hidden`) — page code that uses `.admin-main` selector (the observer) depends on this class name | globals.css:664, 669 |
| Route `loading.js` → `<AdminSkeleton/>` (title bar, 4 tiles, 1 big block, `aria-busy`, sr-only "Loading…") shown instantly while any admin page loads; sidebar stays | loading.js:1-6, components/PageSkeletons.js:431-442 |

---

## 3. Dashboard page — `/admin` (`app/[lang]/(site)/admin/page.js`)

Who: full admins only (staff are redirected to their area by the layout; every API it calls uses `requireAdmin`). Read-only page: no settings, no writes.

### 3.1 Header and controls
| Element | Behaviour | Line |
|---|---|---|
| h1 "Dashboard" | | 173 |
| Subtitle | "Sales and performance, <from> to <to>. Revenue is product sales after discounts, before shipping and tax." (dates from server `from`/`to`) | 174-176 |
| Period chips 7 / 30 / 90 days (`role=group aria-label="Period"`, `aria-pressed`) | default 30; changing sets loading and refetches `/api/admin/dashboard?days=N` (server cache may be used) | 12, 139, 179-186 |
| Refresh button (`aria-label="Refresh figures"`) | sets `freshRef=true`, bumps `reloadKey` → dashboard refetch with `&fresh=1`, AND Search Console summary with `&fresh=1`, AND reloads Shipping adjustments; spinner while loading; disabled while loading | 145-146, 187-189 |
| No period in URL (state only); no polling/auto-refresh; no keyboard shortcuts | | |

### 3.2 States
| State | Display | Line |
|---|---|---|
| First load | "Loading sales figures…" spinner | 194 |
| Reload (period/refresh) | KPI grid dimmed to 60% opacity, old data stays | 198 |
| Error | red card with server message or "Could not load the dashboard figures." (non-JSON safe) | 14-19, 153-155, 193 |
| Empty recent orders | "No paid orders yet." | 236 |
| Empty best sellers | "No sales in this period." | 260 |
| Chart with no sales | still renders bars at 0, scale label `money(max(1,…))` | 59 |
| Alive-guards on all fetches (no state updates after unmount / stale request) | | 148-157 |

### 3.3 KPI cards (data: `GET /api/admin/dashboard`)
| Card | Value | Sub-line | Line |
|---|---|---|---|
| Revenue | `money(revenue)` CAD no decimals | `Change`: "Up/Down X% vs previous N days" (green/red, trend icon) or "No sales in the previous N days" when null | 36-45, 199 |
| Paid orders | `orders` (checkouts, not parts) | change % | 200 |
| Average order | `money(aov,2)` | change % | 201 |
| Print · Apparel | `money(print) · money(apparel)` | "Plus $X shipping and $Y tax collected" | 202-204 |

### 3.4 "Revenue by day" chart (`RevenueChart`, 57-88)
- Stacked SVG bars per Toronto day: print (`--primary-hsl`) bottom, apparel (`--accent-hsl`) top; 1px gap when both; gridlines at 0/50/100%.
- Legend Print / Apparel (211-214). Top-left scale label "$max a day".
- X labels: first, middle, last day ("Mon D", en-CA).
- Hover a day: others dim to 45%; `aria-live="polite"` line "Mon D: $total (print $x, apparel $y)"; idle text "Point at a day to see its sales." Mouse only (no keyboard/touch focus).
- `role="img" aria-label="Revenue by day, print and apparel"`.

### 3.5 "Needs you" card (work queue, 160-167, 219-227) — each row is a deep link with count (accent colour when >0, arrow icon)
| Row label | Count field | Link |
|---|---|---|
| Print orders pending | `todo.toSinalite` (= print tab "pending") | `/admin/orders?type=print` |
| Print orders submitted to SinaLite (proofs) | `todo.proofs` (= print tab "sinalite") | `/admin/orders?type=print&tab=sinalite` |
| Apparel orders waiting for blanks | `todo.blanks` | `/admin/orders?type=apparel` |
| Apparel orders open | `todo.apparelOpen` | `/admin/orders?type=apparel` |
| Abandoned checkouts, last N days | `todo.abandoned` | `/admin/orders?type=all&tab=abandoned&days=N` (Orders page reads `days`, orders/page.js:58) |
Note: label text says "SinaLite" — admin-only surface; user wants SinaLite gone only from customer-facing text, keep connection.

### 3.6 "Recent orders" table (230-256)
- Header link **All orders** → `/admin/orders?type=print`.
- Columns: Order (link `o.href`, text `o.code` = `orderCode` or first 8 of id), Customer (`ShipCompany`/`company` → ship first+last → "Guest"), Type (`Print`/`In-house print`/`Apparel` joined with " + " for mixed carts, plus " · done" when every part closed), Total (paid grand total: `parentTotals.grandTotal` if present else sum of parts), Placed ("Today, 3:05 p.m." / "Yesterday, …" / "Dec 3", Toronto time).
- 8 most recent paid checkouts (all time, not period-limited).
- Link target: print part present → `/admin/orders?type=print&order=<printPartId>` (opens order drawer); apparel-only → `/admin/orders/apparel/<id>`.
- Table gets phone card layout via shell observer.

### 3.7 "Best sellers" (258-266)
Top 5 product names in period by line `price × quantity` (before discounts): name, "Apparel"/"Print" · "N sold", revenue. Not links.

### 3.8 Test-order footnote (268)
"N test order(s) placed without payment in this period are left out of these figures." (`testOrdersLeftOut`, checkouts with `paymentMethod:"mock_stripe"`). Shown only when > 0.

### 3.9 "Search and visitors" section (109-136, 271-277)
- Header link **Open Google Search →** `/admin/search-console`.
- Card "Google search" (whole card links to `/admin/search-console`): data `GET /api/admin/search-console?part=summary[&fresh=1]` (requireAdmin; Search Console API read via site Google account; 30-min server cache). Shows clicks, "up/down X%" change, impressions ("times shown"), average position, "last N days vs the N before". Badge "Not connected" when not connected. Messages: loading "Loading…"; failed "Couldn't load."; `reason:"no_property"` → "Choose your Search Console property in Google Search → Settings."; other → "Search Console can't be read right now. Open Google Search for details."
- Card "Visitors": static placeholder, always "Not connected": "Google Analytics: needs the property ID and read access for the site's Google account." (GA not wired.)

### 3.10 "Shipping adjustments" card (`components/admin/ShippingAdjustmentsCard.js`, page.js:278-279)
- Data `GET /api/admin/shipping-adjustments` (requireAdmin) → `lib/eshipper-billing.js:93-130 adjustmentsOverview()` over `orderShipments` records (server-only collection). No eShipper call from here (read of what the daily check / order page "Check for adjustments" saved).
- Shows: Total signed (red = billed more, green = less), "billed more $X · billed less $Y (before tax)", "N to check by hand (not in the total)"; sub-line "N real labels watched · N invoiced · N not invoiced yet. Checked daily (3–60 days after each label)."
- Rows (max 100, sorted by |difference|): link order id last 14 chars → `/admin/orders?order=<id>` (orders page forwards apparel), carrier + service, "eShipper <id>", "(cancelled label)", "$original → $billed", "Check by hand: reasons", adjustment reasons (≤5), signed difference or "?".
- States: loading, error (amber), empty "No eShipper label has been billed differently from its charge.", `hidden` message "Hidden: turn on "Show cost & profit breakdown on orders" in Settings…" — NOTE the route never returns `hidden` today (and `eshipper-shipment` route has `showCostsNow = async () => true`), so the setting does not actually hide this card. Keep the hidden-state UI if the gate is ever wired.
- Admin-only cost data (eShipper's price to the shop): must never render for staff or leave the admin API.

---

## 4. Dashboard API — `GET /api/admin/dashboard` (`app/api/admin/dashboard/route.js`)
| Item | Detail | Line |
|---|---|---|
| Auth | `requireAdmin` (staff refused) | 56-57 |
| No DB | 503 "The database is not set up on this server." | 58 |
| Params | `days` ∈ {7,30,90} else 30; `fresh=1` bypasses cache | 59-62 |
| Reads (READ ONLY, live Firestore) | `orders` with `.select(FIELDS)` (field projection: no mockups/artwork payloads) + `pendingOrders` where `createdAt >= now-91d` select `createdAt, finalizingAt` | 16-22, 38-43 |
| Item slimming | keeps `ITEM_KEYS`; big arrays (`apparelViews, garmentViews, artworkFiles, reviewURL, reviewFILE`) reduced to `true` flags (apparelViews/garmentViews kept even if empty — they mark apparel) | 25-32 |
| Cache | process-global `globalThis.__apexDashboard`, 60 s TTL, de-duped in-flight promise | 12-13, 34-53 |
| Abandoned | pendingOrders with `finalizingAt` set are excluded (being converted now) | 48 |
| Local-only overlay | `applyBlanksOverlay(orders)`: on this computer, "Blanks Ordered" marks come from `.data/blanks-ordered-local.json` (local-only), none in production | 63-64; lib/blanks-ordered-store.js:16-31 |
| Response | summary + `updatedAt` (ISO of cache time; not shown in UI today), `Cache-Control: no-store` | 65 |
| Error | 500 "Could not load the dashboard figures." (logs message only) | 66-69 |
| Tests | `tests/admin-dashboard.test.mjs` covers lib/admin-dashboard.js | |

### 4.1 Money rules (`lib/admin-dashboard.js`) — must be preserved exactly
| Rule | Line |
|---|---|
| Paid = not `paymentStatus:"pending"`/`status:"payment_pending"`, not refunded/cancelled, not `paymentMethod:"mock_stripe"` | 54-60 |
| Work queues use looser `isPaidForWork` (test orders included, like the Orders tabs) | 65 |
| Mixed carts: parts (`-SINALITE`, `-CUSTOM`, `-APPAREL`) grouped by `parentOrderId` → one checkout; "Orders" counts checkouts | 93-117 |
| Revenue = `totals.discountedSubtotal` else `subtotal - discount` (cents math); shipping/tax summed separately | 87-91, 110-111 |
| Time = `paidAt` else `createdAt`; days are Toronto calendar days, DST-safe (`dayKeyBefore`) | 23-44, 95 |
| Period = today + span-1 days; previous period = the span before it; `% change` null when previous is 0 | 135-152, 119 |
| Closed statuses: print `completed, delivered, shipped, ready_to_pickup, ready_for_pickup, cancelled`; apparel via `isClosedStatus` | 48-71 |
| Print queues via `printTabOf` (lib/print-order-tabs.js:18-25) so counts match the Orders tabs | 180-183 |
| Blanks waiting = open apparel with an S&S item (`isSsItem`) and not `blanksOrdered` | 184 |
| Abandoned = pendingOrders start times in period + unpaid order docs created in period | 186-191 |
| Best sellers by name (truncated 120 chars), apparel flag via `isApparelItem` | 162-175 |
| Recent: top 8 by time, `code`, customer, kind, Done/Open, paid total, href | 194-211 |
| Unused-but-exported helpers: `inProofReview`, `awaitingSinalite` (older tab logic) | 74-84 |

---

## 5. Deep links INTO the shell/dashboard from elsewhere
- Storefront Header "Admin Portal" → `/admin` (components/Header.js:723, 1225).
- Signed-out admin pages → `/account/login`; access denied → `/account`; Exit → `/`.
- Staff redirect target `areaHome` → `/admin/merchant`.
- Query params produced by the dashboard and consumed by Orders: `type=print|apparel|all`, `tab=sinalite|abandoned` (old `proofs`/`unsubmitted`/`all` still mapped by `printTabParam`, print-order-tabs.js:27-32), `days=N`, `order=<id>`.
- Query params consumed by the nav highlighter: `tab=calculator|markups|taxonomy|megamenu|featured|abandoned`, `type=synced|custom|print|apparel|all`.

---

## 6. Easy-to-lose list (shell + dashboard)
1. Phone table-to-card MutationObserver in layout.js:51-71 (affects every admin table; `admin-keep-table` opt-out).
2. Staff (limited area) handling: nav filtering, redirect to area home, "Limited access" badge, hidden Add Product, and `requireAccess` only on merchant APIs.
3. Refresh button's `fresh=1` propagates to THREE loaders (dashboard, Search Console summary, Shipping adjustments); period chips reuse the 60 s server cache.
4. Test-order footnote and `mock_stripe` exclusion; mixed-cart grouping by `parentOrderId`; Toronto-day math.
5. Shipping adjustments card (admin-only eShipper cost data) incl. "check by hand" rows and order deep links.
6. Abandoned-checkouts deep link carries `&days=N` matching the selected period.
7. Recent-order link routing: print part → `?type=print&order=` drawer, apparel-only → `/admin/orders/apparel/<id>`.
8. Escape/backdrop/link-click closing of the mobile drawer; `Suspense` around `useSearchParams` nav.
9. `/admin` forced English in proxy.js:74 and LanguagePrompt/UploadProgress English on admin.
10. Firestore `orderCosts`/`orderShipments` are `if false` (server-only) — never move these reads to the browser in a redesign.
11. Storage `isAdmin` is claim-only while Firestore/`requireAdmin` also accept `users.role=="admin"` (a role-only admin can't upload via the browser SDK) — keep in mind when wiring uploads.
12. Decorative today (don't mistake for features, don't silently "keep" as fake): top-bar search (no handler), "System Operational" pill (static), "Visitors" card (GA not connected), `updatedAt` unused.

## 7. Counts
- Pages/routes in scope: 1 page (`/admin` Dashboard) + shell on all `/admin/**` + 3 shell states (loading, access denied, redirect) + route `loading.js` skeleton.
- API routes used: 3 GET (`/api/admin/dashboard`, `/api/admin/search-console?part=summary`, `/api/admin/shipping-adjustments`); all read-only, all `requireAdmin`.
- Nav: 7 sections, 23 links.
- Tabs/chips: 3 period chips (7/30/90). No search/sort/pagination on the dashboard (top-bar search is decorative).
- Actions/buttons: dashboard 2 controls (period, Refresh) + 5 "Needs you" links + "All orders" + per-row order links + "Open Google Search" + Search card link + shipping-adjustment order links; shell: hamburger, close, backdrop, logo→home, Exit, Add Product, Access-denied Go to Account / Sign Out.
- Editable settings: 0 on these screens (dashboard is read-only; no writes anywhere in scope).
- Modals/drawers: 1 (mobile nav drawer).
