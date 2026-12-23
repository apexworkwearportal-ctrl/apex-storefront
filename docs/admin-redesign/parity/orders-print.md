# Parity checklist: orders-print (Print orders, Abandoned checkouts, print order page)

Contract: `docs/admin-redesign/inventory/print-orders.md` (sections 1–9, 14–16 for the files in this package).
Files: `P` = `app/[lang]/(site)/admin/orders/page.js`; `C/` = `app/[lang]/(site)/admin/orders/_components/`
(`OrdersTable.js`, `OrderDetail.js`, `OrderItems.js`, `StatusSheet.js`, `CustomEmailSheet.js`, `RecoverySheet.js`,
`ChangeShippingSheet.js`, `orderUtils.js`, `orders.module.css`).

Handler code: `P:46–822` is the old `P:46–801` **byte for byte**, except (a) `const confirm = useConfirm()` and two new
UI states (status sheet open, list search), (b) the four `window.confirm` calls now `await confirm(...)` with the
same text, and (c) the title strings in sentence case. Checked with `diff`. No API URL, method, body, state,
effect, alert or computed value changed; the shipping-difference math in the change-method sheet is the old code,
moved verbatim (`C/ChangeShippingSheet.js:50-52`).

Legend: **KEPT** (same place, restyled), **MOVED** (new place in the design), **NEW**.

## 1. Route, access, data
| # | Item | Status | Where |
|---|---|---|---|
| 1 | Route `/admin/orders`, `?type=print` default, `?type=apparel`, `?type=all&tab=abandoned` (`viewKind`) | KEPT | P:74 |
| 2 | Admin-only access, layout states (Verifying / Access denied / staff redirect) | KEPT | layout + shell (not this package) |
| 3 | Client read of `orders` + `pendingOrders`, per-collection try/catch, newest first | KEPT | P:632-680 |
| 4 | Runs on mount, after SinaLite submit, after proof approve | KEPT | P:680, P:478, P:530 |
| 5 | `isPaidOrder` rule | KEPT | P:781 |
| 6 | View filter (`inView`), `printTabOf` tab rules | KEPT | P:790, P:816-817 |
| 7 | Suspense fallback "Loading order dashboard..." | KEPT | P:1088 (with skeleton) |
| 8 | Phone layout: `data-label` on every cell | KEPT | C/OrdersTable.js (every `<td data-label>`), `ax-tbl` stacks rows |

## 2. Query params and deep links
| # | Item | Status | Where |
|---|---|---|---|
| 9 | `tab=pending\|sinalite\|shipped\|completed`, aliases `proofs`→sinalite, `all`/`unsubmitted`/unknown→pending (`printTabParam`) | KEPT | P:76 |
| 10 | `days=N` (0–366) on Abandoned, "(last N days: x of y)" | KEPT | P:77, P:818, P:952 |
| 11 | `days` chips 7 / 30 / 90 / All (+ any other N from a link) | NEW | P:948-959 (`goAbandonedDays` P:848) |
| 12 | `order=<id>` opens the order after load | KEPT | P:667-671 |
| 13 | Apparel order → `router.replace('/admin/orders/apparel/<id>')` | KEPT | P:670 |
| 14 | pushState on open, closeOrder, popstate Back | KEPT | P:84-108 |
| 15 | Opened order shows even when under another tab (prepended) | KEPT | P:822 |
| 16 | Dashboard / ShippingAdjustmentsCard / apparel detail links (same URLs) | KEPT | URLs unchanged |

## 3. Page header and tabs
| # | Item | Status | Where |
|---|---|---|---|
| 17 | Title "Print orders" / "Apparel orders" / "Abandoned checkouts" (`viewTitle`) | KEPT | P:753, P:950, P:976 |
| 18 | Subtitles (abandoned with days note, apparel, print) | KEPT | P:896, P:952, P:977 |
| 19 | Cross-kind chip "N open apparel orders → Apparel orders" (and reverse), hidden on Abandoned | KEPT | P:854-863, P:897, P:989 |
| 20 | Four print tabs with live counts, `router.push` URLs | MOVED | Segmented control under the header (design PrintOrders): P:980-988, `handleTabChange` P:775. Not a shell tab, so no conflict with rule 4 |
| 21 | No tab bar on Abandoned | KEPT | P:946-969 (only the days chips) |
| 22 | Print search "Search code, customer or SinaLite #" | NEW | P:978, `matchesSearch` P:46-50 |
| 23 | Abandoned search "Search name, email or code" | NEW | P:960 |
| 24 | Abandoned KPI cards: Open checkouts, Value left in carts, Oldest | NEW | P:963-967 |
| 25 | Info notes under the lists (design wording) | NEW | P:969, P:992 |

## 4. List table (`C/OrdersTable.js`)
| # | Item | Status | Where |
|---|---|---|---|
| 26 | Loading "Loading orders..." | KEPT | P:864-871 (skeleton rows) |
| 27 | Empty "No orders found in this view." (+ per-tab help, design) | KEPT | P:872-876 |
| 28 | Columns Order / Customer / Artwork / Placed / Total / Status / Action | KEPT | C/OrdersTable.js:19-27 |
| 29 | Selected row highlight | KEPT | :37 (`tr.on`) |
| 30 | Order id (10 chars), "SinaLite #…" | KEPT | :40-41 |
| 31 | Kind badge (Apparel / Custom print / In-house / SinaLite print) | KEPT | :43, `kindOf` orderUtils.js:27 |
| 32 | Store pickup badge | KEPT | :44 |
| 33 | Promo badge "CODE (-$x.xx)" | KEPT | :45-47 |
| 34 | SplitTag sm | KEPT | :49 |
| 35 | Apparel shipping line "(paid on print order)" | KEPT | :50-52 |
| 36 | "Split from checkout …" | KEPT | :53-55 |
| 37 | Customer name + email | KEPT | :59-63 |
| 38 | Proof link "Proof Approved" / "Inspect Proof" (new tab, stopPropagation), six-field fallback | KEPT | :67-71, `proofUrlOf` orderUtils.js:7 |
| 39 | "Customer Artwork" (opens order) + "Artwork warning" tooltip | KEPT | :73-78 |
| 40 | "Waiting for artwork" | KEPT | :81 |
| 41 | "N items waiting for artwork" | KEPT | :83-85 |
| 42 | Placed date, Total `$x.xx CAD` | KEPT | :88-89 |
| 43 | Status: "Payment pending" (unpaid) / status pill (paid) | KEPT | :90-94 |
| 44 | View button | KEPT | :97 |
| 45 | Unpaid: "Email offer…" (recovery) and trash (delete, disabled while deleting) | KEPT | :98-104 |

## 5. Order page (`C/OrderDetail.js`)
| # | Item | Status | Where |
|---|---|---|---|
| 46 | Page mode: the list/header hide while an order is open; `role="region" aria-label="Order details"` | KEPT | P:902-944 (`showDetail`), :229, :307 |
| 47 | Back button → `closeOrder` ("Print orders" / "Abandoned checkouts") | KEPT | :231, :310 |
| 48 | Heading: "Print order" / "Checkout", full id, name · email · created date, `$grandTotal CAD` | KEPT | :313-324, :233-235 |
| 49 | Customer status pill + kind pill + pickup + SplitTag in header | NEW (design) | :314-318 |
| 50 | Production progress strip, Internal · staff only, "Customer sees X · Change status…" | NEW | :327-336, `printProgress` orderUtils.js:40 (derived from the order only, no writes) |
| 51 | Unpaid notice "Payment Pending / Abandoned Checkout… did not complete payment on Stripe" | KEPT | :244-246 |
| 52 | Open Stripe Payment Link / Copy Payment Link (+ alert) | MOVED | Stripe card :280-287 |
| 53 | Send Recovery Offer Email | MOVED | header "Email offer…" :240 |
| 54 | Delete Abandoned Checkout ("Deleting...") | MOVED | header "Delete checkout…" :239 |
| 55 | "Recovery email sent on <date> (<template>)" | MOVED | Stripe card :288-290 |
| 56 | Stripe session + "Not paid" status | NEW | :277-278 |
| 57 | Cart table (item, options, qty, stored unit price) | NEW | :252-266 |
| 58 | ID box: "Checkout ID"/"Storefront order ID", SinaLite supplier job ID, Order type / fulfillment (5 texts) | MOVED | Order facts card :36-52 |
| 59 | Promo code line in Order facts | NEW | :53-57 |
| 60 | Split box: SplitTag, sibling buttons (disabled for current / not loaded; apparel sibling opens here), parent total | MOVED | Order facts :59-79 |
| 61 | Dispatch Options when `isSinaliteEligibleOrder` | MOVED | header "Send to SinaLite…" :322 + Next step card :368-383 |
| 62 | "Send Job to SinaLite API Now" ("Submitting...") → `handleManualSubmitSinalite` | KEPT | via `confirmSubmitSinalite` P:827 |
| 63 | Confirm before the SinaLite order (real order) | NEW | P:827-833 (useConfirm) |
| 64 | Missing-artwork 409 → confirm → `allowMissingArtwork:true` | KEPT | P:471-474 (same text, Sheet confirm) |
| 65 | In-House (confirm, 5 fields, alert) | KEPT | button :377, handler P:490-516 |
| 66 | "In-House Production Active" notice | KEPT | :339-343 |
| 67 | "Custom Print Production (In-House)" notice | KEPT | :344-348 |
| 68 | Proof box: "Digital Proof Approval Required", Open Digital Proof, Approve Proof for Production (spinner) / Proof Approved | MOVED | top of Order items card :201-217 |
| 69 | "Send Email to Customer" (subject prefilled `Regarding your Apex Workwear & Print Order #<id8>`) | MOVED | header "Email customer…" :321 + Customer card "Email…" :98; `openCustomEmail` P:835 |
| 70 | Nine status buttons → `handleUpdateStatus` | MOVED | Change status sheet (all nine) C/StatusSheet.js:13-23, Continue P:1001-1009 |
| 71 | Shipping & Fulfillment section | MOVED | Shipping and fulfillment card :107-163 |
| 72 | Change Shipping Method / Cancel change (eligible, not pickup) | KEPT | :110-113, `toggleShippingChange` P:841 |
| 73 | Pickup banner + Mark Ready for Pickup (hidden when ready_to_pickup) | KEPT | :114-118 (paid and unpaid, as before) |
| 74 | Assigned method / class line / apparel surcharge (2 texts) / shippingPaidOn (2 texts) | KEPT | :119-145 |
| 75 | Customer Paid Shipping | KEPT | :147-149 |
| 76 | Admin Shipping Expense warning | KEPT | :150-154 |
| 77 | Destination address + phone | KEPT | :155-161 |
| 78 | Customer card (avatar, name, email · phone, Email, Call) | NEW | :83-102 |
| 79 | `OrderShippingSection` (paid, not pickup, key `<id>-in-house`, onShipped/onChanged/onOverlay/onTrackingSaved) | KEPT | :359-361, props P:933-938 |
| 80 | Status history (read-only, from `statusHistory`; emailed / email failed / not emailed) | NEW | :165-184 (only when entries exist) |
| 81 | `OrderPricingBreakdown order showItems={false}` | KEPT | :219-223 (Pricing and payment card) |

## 6. Order items (`C/OrderItems.js`)
| # | Item | Status | Where |
|---|---|---|---|
| 82 | Name, Qty, optionSummary | KEPT | :84-90 |
| 83 | Production artwork files + "Modified by Admin" | KEPT | :92-97 |
| 84 | Add / Replace File (ARTWORK_ACCEPT, disabled during any upload, "Uploading...") → `handleAdminArtworkUpload` | KEPT | :138-142, P:928 |
| 85 | File row: side chip, name link (new tab), "(Admin)", warning | KEPT | :113-118 |
| 86 | Per-file Replace → `handleAdminArtworkReplace` | KEPT | :120, P:929 |
| 87 | Per-file Delete (confirm) → `handleAdminRemoveArtworkFile` | KEPT | :121-122, confirm P:398 |
| 88 | Preflight issue list "<title>: <message>" | KEPT | :125-130 |
| 89 | "The customer ordered without artwork…" | KEPT | :135 |
| 90 | UploadProgress compact (percent, verify, error, Cancel) + status message | KEPT | :144-147 |
| 91 | Inspect Item Digital Proof | KEPT | :150-154 |
| 92 | Apparel colour swatch, sizes (>0), print location | KEPT | :156-177 |
| 93 | Apparel mockup render (sides, X/Y %, image, Download Raw <SIDE> Logo via `uploadDownloadLink`) | KEPT | :34-70, :179 |

## 7. Pop-ups
| # | Item | Status | Where |
|---|---|---|---|
| 94 | Custom email modal → Email customer sheet: recipient line, Subject, Message, Cancel, Preview (empty-message alert, preview first, closes when sent) | KEPT | C/CustomEmailSheet.js, P:1011-1023, `handleSendCustomEmail` P:760 |
| 95 | `sendingCustomEmail` / `customEmailStatus` (unused leftovers, A9: dead-code fixer removes) | KEPT | still wired, P:121-122, CustomEmailSheet.js:23,32 |
| 96 | Recovery modal → Send a recovery offer sheet: GET promos on open, pre-select, Sending to / Customer / Checkout ID | KEPT | RecoverySheet.js:39-43, `openRecoveryModal` P:584 |
| 97 | Template chooser (% Discount, Free Shipping, Order Assistance), switching picks first promo | KEPT | RecoverySheet.js:46-56, P:1029-1032 |
| 98 | Promo code list (`CODE · promoText · this customer only · ends`), loading, error/none texts, hint | KEPT | RecoverySheet.js:58-78 (radio list instead of select, same state) |
| 99 | Subject line (empty = offer subject), Optional note | KEPT | RecoverySheet.js:80-85 |
| 100 | Inline error "Pick a promo code…", "Preview & Send" → preview first, `onSent` stamps local state | KEPT | RecoverySheet.js:88, P:606-630 |
| 101 | NotifyCustomerDialog (ask → preview → send) | KEPT | P:1070-1079 (component owned by EmailFlow package) |
| 102 | Change Shipping Method sheet: copies address into `editAddress` (sent, no inputs), POST shipping-methods, heading by source, Refresh Rates, no-email note, radio list with transit, price, Store Expense / Saved / Exact Match, loading, error, Cancel, Save (alert) | MOVED | inline panel → Sheet C/ChangeShippingSheet.js, P:1050-1067 |
| 103 | Customer-paid shipping line in the sheet (design) | NEW | ChangeShippingSheet.js:72-74 |
| 104 | No store pickup in this sheet (GAPS C8) | KEPT | methods come only from the route |
| 105 | ShipmentDetailsDialog on Shipped (not pickup) | KEPT | P:1069, `handleUpdateStatus` P:683 |
| 106 | Local preview status skip and "(local preview: live order not changed)" text | KEPT | P:685-698; extra note in the sheet StatusSheet.js:55 |
| 107 | Native confirms (remove file, missing artwork, In-House, delete abandoned) | KEPT | same text, `useConfirm` Sheet: P:398, P:472, P:492, P:546 |
| 108 | Alerts (SinaLite, In-House, proof, delete, shipping save, artwork, copy link, empty message) | KEPT | unchanged handler code |

## 8. Other behaviour
| # | Item | Status | Where |
|---|---|---|---|
| 109 | `patchOrder` optimistic sync, `applyLocalOverlay`, `handleEshipperShipped`, `handleEshipperChanged`, `handleTrackingSaved`, `handleShipmentSaved` | KEPT | P:721-758, P:182, P:706 |
| 110 | Apparel view renders `ApparelOrdersList orders={paidOrders} loading` | KEPT | P:899 |
| 111 | Escape closes pop-ups, focus trap, scroll lock (kit Sheet) | NEW | all sheets |
| 112 | Pop-ups lazy-loaded (`next/dynamic`, own empty fallback) | NEW | P:26-29 |
| 113 | Phone: tables stack, layout one column, side under main, Next step card static, ≥44px buttons | NEW | orders.module.css @media 860px |
| 114 | Dark mode: tokens only, no hard-coded colours | NEW | orders.module.css, components |

## Counts
- KEPT: 83
- MOVED: 13
- NEW: 18
- MISSING: 0

## Not done here (needs another package or the owner)
- Design "Work sheet" button on the print order page: needs the new print work-sheet route and page
  (`/api/admin/orders/[id]/print-worksheet`, `/print/print-orders/[id]`). Not drawn until those exist.
- Email sheet "Attach the order summary": needs a `send-email` change (owner decision, GAPS B). Left out.
- `lib/production-progress.js` (PLAN O3) does not exist; the print progress steps are derived in
  `C/orderUtils.js printProgress` (pure, display only). Move it to lib when that file is created.
