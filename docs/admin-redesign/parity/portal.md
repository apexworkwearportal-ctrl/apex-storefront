# Parity checklist: customer portal (`/account`)

Package: **portal**. Files: `app/[lang]/(site)/account/page.js` (account area only), new
`app/[lang]/(site)/account/page.module.css`, `lib/i18n/messages/account.en.js` + `account.fr-CA.js`
(new `account.portal.*` keys; existing account-page strings reworded to the design's sentence case,
emojis removed; login / register / forgot strings untouched).
Inventory: `inventory/settings-portal.md` §20-26. Line numbers = new `page.js`.

Not touched (outside the account area, per inventory §20/§22-25 and GAPS A8): `components/Header.js`,
`components/Footer.js`, `account/loading.js`, `/account/login`, `/account/register`, `/account/forgot`,
`/checkout/success`.

## §20 Header vs account area
| Item | State | Where |
|---|---|---|
| `<Header />` rendered unchanged above the account area | KEPT | page.js:838 |
| `<Footer />` below | KEPT | page.js:1448 |
| Header.js (Track order, avatar menu, Admin Portal, Sign in, language toggles) | KEPT (file not edited) | components/Header.js |

## §21 `/account` access, query string, i18n
| Item | State | Where |
|---|---|---|
| Not signed in → `router.push("/account/login")` | KEPT | :202 |
| Loading → full-height spinner `account.loading` | KEPT (restyled, `role=status`) | :296-300 |
| `account/loading.js` RouteSkeleton | KEPT (file untouched) | account/loading.js |
| `?tab=overview\|orders\|addresses\|profile` read on mount, unknown ignored | KEPT | :164-181 |
| `?filter=all\|paid\|pending` read on mount | KEPT | :171-174 |
| `?order=<id>` opens one order (new deep link) | NEW | :175-180, popstate :183-197 |
| Tab/filter/order written back to the URL (replaceState; pushState when an order opens, Back returns) | NEW | writeUrl :447-457 |
| All text through `t()` EN/FR | KEPT | whole file; keys in account.en.js / account.fr-CA.js |
| FR-only wrapping styles `fr()` | MOVED → CSS module wraps for both languages (`overflow-wrap:anywhere`, flex-wrap everywhere) | page.module.css `.main` |
| Dates: EN browser locale / FR `fmtDate(dateStyle medium)` (`placedDate`) | KEPT byte-for-byte | :55-57 |
| Status words `account.status.<key>` → `statusAsWords` fallback (`statusText`) | KEPT | :60-64 |

### Data loading
| Item | State | Where |
|---|---|---|
| Query 1 `orders` where `userId == uid` | KEPT | :227 |
| Query 2 `orders` where `shippingAddress.ShipEmail == email` | KEPT | :237 |
| Query 3 `pendingOrders` where `userId == uid` (`isPendingCollection: true`) | KEPT | :247 |
| Query 4 `pendingOrders` where ship email | KEPT | :261 |
| One failing query logged, others continue; merge by id; sort `createdAt` desc | KEPT | :221-282 |
| Re-fetch on every tab change (`[user, activeTab]`) | KEPT | :292 |
| `isOrderPaid` (pendingOrders / paymentStatus pending / status payment_pending) | KEPT | :396-400 |
| KPIs: active, completed, total spent (`totals.grandTotal \|\| grandTotal` over paid) | KEPT byte-for-byte | :404-408 |

### Hero banner
| Item | State | Where |
|---|---|---|
| Avatar initial | KEPT (dashboard hero) | :877 |
| "Welcome, name or email prefix" | KEPT (wording "Welcome back") | :880 |
| "Commercial account" badge | KEPT | :881 |
| email • company | KEPT | :883 |
| KPI Confirmed orders (paid count) | KEPT (label "Orders placed") | :886-889 |
| KPI Pending (only if > 0, clickable → Orders tab, filter=pending) | KEPT | :890-895 |
| KPI In progress | KEPT | :896-899 |
| KPI Total volume $ | KEPT (label "Total spent") | :900-903 |
| Hero shown on every tab | MOVED → shown on the Dashboard only, as in PortalHome.html (the order/address/profile views follow the design without it) | :874 |

### Side menu
| Item | State | Where |
|---|---|---|
| Tabs Overview / Orders / Addresses / Profile (design labels: Dashboard, Orders and proof approval, Saved shipping addresses, Account and security) | KEPT | navItems :483-488, nav :841-867 |
| Orders badge "N pending" (pending > 0) + paid-count bubble (only when orders exist) | KEPT | :853-861 |
| Sign out → `logout()` then `router.push("/")` | KEPT | handleLogout :303-310, button :865 |
| Responsive 1 column ≤ 900px | KEPT → at ≤ 900px the menu becomes a horizontal scroll row above the content, items 44px | page.module.css @media 900px |

### Tab: Overview (Dashboard)
| Item | State | Where |
|---|---|---|
| Promo "designer" card (eyebrow/title/text) CTA → `/products?category=apparel-promotional-wear` | KEPT (drawn as "Launch apparel designer") | :939-950 |
| Recent orders: first 4 | KEPT (table, stacked rows on phones) | :953-1028 |
| "View all" → Orders tab | KEPT | :957 |
| Loading text | KEPT | :961-962 |
| Empty (Package icon + text) | KEPT | :963-968 |
| Row order number `order.id.slice(0, 8)` (unchanged; see open note) | KEPT | :990 |
| "Unpaid" chip | KEPT | :992 |
| "N items • date" | KEPT → Placed + Items columns ("N item(s)") | :995-1001 |
| Status pill (payment pending / status words / processing) | KEPT (shared `orderPill`) | :1003, :414-430 |
| Total | KEPT | :1004 |
| Pay Now (resume payment, spinner while busy) | KEPT | :1007-1015 |
| Details → Orders tab | MOVED → opens that order's page | :1017-1019 |
| Unfinished checkout card + Finish checkout (= existing `/api/checkout/resume`) | NEW (real pendingOrders data; "View all" when > 1) | :908-937 |
| Unfinished checkout "Remove" | NOT ADDED: needs a new write API (GAPS B5); left out | — |
| Proofs to approve (real `item.reviewURL` links on paid orders still in progress; "None" otherwise) | NEW | proofItems :465-473, card :1033-1061 |
| Proofs Approve / Request changes | NOT ADDED: no backend (GAPS B5, v1 empty state) | — |
| Saved addresses card (default or first address) + Manage → Addresses tab | NEW | :1063-1077 |

### Tab: Orders
| Item | State | Where |
|---|---|---|
| Title / subtitle | KEPT | :1106-1107 |
| Filter pills All (n) / Paid (n) / Pending (n) | KEPT (segmented control, 44px on phones) | :1110-1125 |
| Loading spinner | KEPT | :1129-1130 |
| Empty per filter (pending / paid / all texts) + Browse products → `/products` | KEPT | :1131-1149 |
| Per-order list | KEPT → table (Order, Placed, Items, Status, Total CAD, actions) | :1151-1210 |
| "Checkout #X" / "Order #X" with `customerOrderNumber(id)` (`-SINALITE` → `-PRINT`) | KEPT | list :1170, order page :550 |
| Complete payment (POST `/api/checkout/resume {orderId}` → Stripe URL; "Opening secure payment…"; localised alert on failure) | KEPT (handler byte-for-byte :73-93); button in list :1186-1198 and on the order page banner :578-597 |
| Payment pending banner (title + text) | MOVED → order page | :575-599 |
| Placed date | KEPT | list :1174, order page :555 |
| Status pill (Ready for pickup / status words / processing) | KEPT | :414-430 |
| Total + "CAD" | KEPT | :1180-1182, order page :555 |
| Store pickup detection (`isPickup` / `fulfillmentMethod` / ShipMethod contains "pickup") | KEPT | isPickupOrder :412 |
| Pickup ready box (paid + READY_TO_PICKUP / READY_FOR_PICKUP), hard-coded address + phone, Map directions (Google Maps, new tab) | MOVED → order page › Delivery | :729-746 |
| Pickup line "Fulfillment: Store pickup (address) • notify / picked up / completed", hidden when cancelled/refunded | MOVED → order page › Delivery | :748-752 |
| Tracking banner (any of the 3 tracking fields or a URL), carrier via `customerCarrierName`, Track package via `customerTrackingUrl` | MOVED → order page › Delivery | :772-785 |
| Items: image (`image \|\| mockupUrl \|\|` logo), name, qty • optionSummary | MOVED → order page item cards | :635-650 |
| Review proof link (`item.reviewURL`, new tab) | MOVED → order page (also on the dashboard Proofs card) | :695-699 |
| Uploaded artwork links (`artworkFiles[].url`, new tab, name or "Artwork N") | MOVED → order page › Your files, "Download" | :702-714 |
| Line total = price × qty | KEPT byte-for-byte | :652 |
| Subtotal / Promo discount / Shipping or Pickup "Free" / per-province tax lines `orderTaxLines` / Total paid vs Total due | MOVED → order page › Payment (expressions byte-for-byte) | :789-815 |
| Provider names never shown (`lib/customer-display.js` helpers) | KEPT; delivery method name also passed through `customerCarrierName` | :501-506 |

### Order page (PortalOrder.html) — NEW view inside `/account` (`?tab=orders&order=<id>`)
| Item | State | Where |
|---|---|---|
| Back "Your orders" | NEW | :545-547 |
| Order number + status pill + "Placed · N item(s) · $ CAD" | NEW | :548-557 |
| Receipt = print the order page (header, footer, menu and buttons hidden in print; paid orders only) | NEW (no new API) | :559-563, print CSS |
| Order again → the product page (`/products/<id>` or `/apparel/<id>?color=`), prices worked out again there | NEW (header when one product; per item when several) | productHref :532-537, :564-568, :717-721 |
| Contact us / Message about this order → `/contact?order=<number>` | NEW (existing route; prefill needs the contact page, see below) | :538, :569-571, :826-828 |
| Order status timeline Received → In production → Shipped → Delivered (pickup: … Ready for pickup → Picked up), built only from `order.status`; cancelled/refunded show a note | NEW (customer status only, no production progress) | :509-528, :602-625 |
| Item details: front/back design images (`mockupSnapshots`), Colour (+ swatch), Sizes, Fit | NEW (saved order fields; no prices, no supplier) | :629-693 |
| Delivery: ship-to address + method; "tracking shows here" note | NEW | :755-770, :782-784 |
| Need help?: phone (tel: link) + message link | NEW | :818-829 |
| Not found / loading states for `?order=` | NEW | :1081-1100 |

### Tab: Addresses
| Item | State | Where |
|---|---|---|
| Add address toggles inline form | KEPT | :1223 |
| Fields: Label (req), Phone (req), Line 1 (req), Line 2, City (req), Province (req, free text), Postal (req), Set as default | KEPT (labels now tied with htmlFor/id) | :1229-1266 |
| Country fixed "CA" (state only) | KEPT | :159 |
| Save `handleAddAddress` → `users/{uid}.addresses` (randomUUID, first = default, new default clears others; errors console only) | KEPT byte-for-byte | :338-378 |
| Cancel closes form | KEPT | :1269 |
| Empty state (MapPin + text) | KEPT | :1275-1279 |
| Cards: Default badge, name, lines, city/province/postal, country • phone | KEPT | :1283-1293 |
| Delete (`handleDeleteAddress`, default moves to first) | KEPT; now with an inline "Delete this address? Yes, delete / Cancel" confirm (GAPS A8 allows) | handler :380-393, UI :1295-1311 |

### Tab: Profile & security
| Item | State | Where |
|---|---|---|
| View: Full name, Email, Company ("Not specified"), Phone | KEPT | :1374-1391 |
| Edit profile → form: Full name (req), Company, Phone, Email disabled | KEPT | :1330, :1341-1361 |
| Save `updateDoc(users/{uid}, {name, phone, company, updatedAt})`, local `setUserData`, 4 s success, alert on failure | KEPT byte-for-byte | :312-336, notice :1336-1338 |
| Cancel | KEPT | :1366 |
| Change password: New + Confirm (minLength 6), mismatch / < 6 checks, `updatePassword`, recent-login text, FR weak-password, success 4 s | KEPT byte-for-byte | handler :110-149, form :1408-1440 |
| Error / success notices | KEPT (`role=alert` / `role=status`) | :1400-1406 |

### §26 easy-to-lose details (portal items)
1. ?tab= / ?filter= deep links + clickable Pending KPI — KEPT (:164-181, :890-895).
3. Provider-name scrubbing on every customer field — KEPT (:501-506; reviewURL is shown as before, see notes).
4. Four-query merge — KEPT (:221-282).
5. Resume payment from the dashboard (Pay now, Finish checkout) and from the orders list / order page (Complete payment) — KEPT.
6. Pickup ready box, both spellings — KEPT (:495, :729-746).
7. Tax lines + Total paid / Total due — KEPT (:805-815).
8. Proof link + artwork links per item — KEPT (:695-714).
10. FR/EN via t(), FR dates — KEPT. `npm run i18n:check`: 0 errors, 0 warnings.

## Counts
- KEPT: 70
- MOVED: 14
- NEW: 17
- MISSING: 0 (two design actions deliberately not built because they need new write APIs: checkout "Remove" and proof "Approve / Request changes"; per task rules "never invent new write APIs")

## Notes / open owner items
- Dashboard rows still show `order.id.slice(0, 8)` while the list and order page use `customerOrderNumber(id)` (pre-existing mismatch, inventory §21; customer emails use `#first 8` for print and `AWM-…` for apparel). Not changed: number format is a behaviour decision.
- `item.reviewURL` comes from the print supplier's webhook and may be a supplier-hosted page (pre-existing; owner plans in-house proofing).
- `/contact` does not read `?order=` yet, so the order number is not prefilled (needs a change in `app/[lang]/(site)/contact/page.js`, owned by another package).
- Production progress is not used anywhere in the portal; the timeline reads only `order.status`.
