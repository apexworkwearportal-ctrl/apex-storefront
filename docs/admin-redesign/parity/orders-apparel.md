# Parity checklist: orders-apparel (Apparel Orders list, apparel order page, shipping, S&S send, print sheets)

Contract: `docs/admin-redesign/inventory/apparel-orders.md`, sections 0–4 and 7–9. Section 5 (S&S Catalog) belongs to another package.

Files:
- `L` = `components/admin/ApparelOrdersList.js`
- `P` = `app/[lang]/(site)/admin/orders/apparel/[id]/page.js` (+ `page.module.css`)
- `AA` = `components/admin/ApparelOrderActions.js`
- `SD` = `components/admin/ApparelStatusDialog.js`
- `SP` = `components/admin/ApparelStatusPill.js`
- `OSS` = `components/admin/OrderShippingSection.js`
- `ESC` = `components/admin/EshipperShipmentCard.js`
- `EF` = `components/admin/EmailFlow.js`
- `OPB` = `components/admin/OrderPricingBreakdown.js`
- `SBM` = `components/admin/SsBlankOrderModal.js`
- `WS` = `app/[lang]/(site)/print/apparel-orders/[id]/page.js` (+ `page.module.css`)
- `LB` = `app/[lang]/(site)/print/apparel-orders/[id]/label/page.js` (+ `page.module.css`)

## Handler code

The rewrite changed only the JSX and the styles. The following were compared against the backup with a script that greps every `/api/` URL, `action:` value, `postAdmin(`, `postShipment({…})`, `adminFetch(`, `JSON.stringify({…})` and confirm call in all 12 files:
- every state, effect and handler;
- every API URL, method and body;
- every validation, message and computed value.

The only differences are the two `window.confirm` calls that now use `await confirm({...})` with the **same body text**:
- ESC cancel / clear / remove (`ESC:591-600`);
- P undo of a manual blanks mark (`P:259-260`).

The `window.confirm` in SBM (send to S&S, `SBM:95`) is kept as it was. It runs inside a Sheet, and two stacked Sheets would both close on a single Escape (see the shared-file notes in the report).

The money code in OPB is unchanged byte for byte: `num`, `money`, `signed`, `r2`, `lineParts`, every profit, margin and shipping-difference expression, `taxLinesOf` and `useAdminJson`. Only the colours (`gainColor` now returns tokens) and the markup changed. No `lib/` file was touched.

Legend: **KEPT** (same place, restyled), **MOVED** (new place in the design), **NEW**.

## 0. Access model
| # | Item | Status | Where |
|---|---|---|---|
| 1 | Admin layout guard; no apparel page for limited staff | KEPT | shell (not this package) |
| 2 | All APIs through `adminFetch` (ID token) | KEPT | L:47, P:154/213, OSS:89, ESC:47/63/400, OPB:89, SBM:19/66, WS:26, LB:56 |
| 3 | Order page reads Firestore client-side `getDoc(doc(db,"orders",id))` | KEPT | P:213 |
| 4 | Print pages outside the admin layout, protected by their admin APIs | KEPT | WS:26, LB:56 |
| 5 | Label/PDF fetched as blobs (no plain API links) | KEPT | ESC:62-88 (`openLabel`) |

## 1. Apparel Orders list
| # | Item | Status | Where |
|---|---|---|---|
| 1 | `?type=apparel` view, `?order=<id>` redirect, header link to Print Orders, title/description | KEPT | host `admin/orders/page.js` (not this package; `<ApparelOrdersList orders loading>` props unchanged) |
| 2 | Overlay fetch `GET /api/admin/apparel-orders/blanks-ordered` + `withBlanksOverlay` | KEPT | L:45-52, L:56 |
| 3 | Tabs Active / Completed / All, local state default "active", counts | KEPT | L:38, L:76-85 (now a `Segmented` with counts) |
| 4 | Free-text search: code, id, name, email, phone, garment summary | KEPT | L:58, L:68-76 |
| 5 | Fixed newest-first sort | KEPT | L:56 |
| 6 | Column Order: code, date, SplitTag | KEPT | L:106-110 |
| 7 | Column Customer: name + email | KEPT | L:111-114 |
| 8 | Column Garments: pcs + summary with full-text tooltip | KEPT | L:115-118 |
| 9 | Column Delivery: Pickup / method + "Blanks ordered (by hand)" badge with tooltip | KEPT | L:119-124 |
| 10 | Column Status: `ApparelStatusPill` (tooltip = raw id) | KEPT | L:125, SP:9 |
| 11 | View button → `/admin/orders/apparel/<id>` | KEPT | L:128 |
| 12 | Loading state | MOVED | L:95 (`SkeletonCard` instead of the "Loading orders…" spinner) |
| 13 | Empty: three messages (search / Active / other) | KEPT | L:99 |
| 14 | Overlay-failed red notice (same text) | KEPT | L:66 |
| 15 | "Total" column (`order.totals.grandTotal`, "—" when absent) | NEW | L:126 |
| 16 | "Older than 3 days" chip filter (open orders), with count | NEW | L:42, L:60-63, L:90-92 |
| 17 | Phone: `.ax-tbl` rows stack (shell adds `data-label` from thead) | NEW | L:103 (`Table`) |

## 2. Apparel order page
| # | Item | Status | Where |
|---|---|---|---|
| 1 | `useParams` id, URL-decoded | KEPT | P:189-190 |
| 2 | Parallel load (Firestore doc + blanks overlay), `withEshipOverlay(withBlanksOverlay(…))`, `reloadKey` | KEPT | P:204-222, P:511-518 |
| 3 | `eshipOverlay` effect | KEPT | P:224-228 |
| 4 | States Loading / "Order not found." / "Could not load this order." with "← Apparel Orders" link | KEPT | P:236-245 (skeleton for loading; `ErrorState`; a "Try again" button on error is NEW) |
| 5 | Overlay-failed red notice | KEPT | P:342 |
| 6 | `blanksMsg` amber line | KEPT | P:341 |
| 7 | Responsive: one column on phones (old 900px rule) | MOVED | `page.module.css` (`.grid`, 860px breakpoint of the shell); old inline `<style>` removed |

### 2.1 Header
| # | Item | Status | Where |
|---|---|---|---|
| 1 | Back link "← Apparel Orders" → `/admin/orders?type=apparel` | KEPT | P:230-234 |
| 2 | OrderCodeEditor: H1 code, pencil "Change order number" | KEPT | AA:19-60 (H1 `ax-lt1 ax-code`), P:317 |
| 3 | Edit: autofocus, Enter saves, Escape cancels, Save / Cancel, help text | KEPT | AA:44-52 |
| 4 | Amber "keep their old PO" warning when live S&S orders exist | KEPT | AA:54 |
| 5 | `POST /api/admin/apparel-orders/[id]/code {code}` | KEPT | AA:29 |
| 6 | `key={code}` remount | KEPT | P:317 |
| 7 | Status pill + SplitTag | KEPT | P:318-319 (labelled "Customer status", as in the design) |
| 8 | Sub-line Placed · N garments · Firestore id · was … | KEPT | P:321-324 (customer name prefix NEW, per the design) |
| 9 | Change status | KEPT | P:327 ("Change status…") |
| 10 | Email customer | KEPT | P:328 ("Email customer…", because it leads to an email) |
| 11 | Print work sheet (new tab) | KEPT | P:329 ("Work sheet", external `<a target=_blank>`) |
| 12 | Print label + Boxes input (1–20, kept as typed, clamped on blur and in the link) | KEPT | P:331-339 (button reads "Print label · N box(es)") |
| 13 | Blanks-ordered green state ("marked by hand on …" / "sent to S&S on …") | MOVED | P:273-286 → the "Next step" bar (desktop: sticky at the bottom, P:510; phone: a card under the progress, P:350) |
| 14 | Undo (manual only): confirm with the same text → `POST blanks-ordered {action:"undo"}` | KEPT | P:259-268, P:284 (`useConfirm`, same body text; button "Undo…") |
| 15 | "Blanks Ordered" button → BlanksOrderedDialog | MOVED | P:297-299 (Next step bar, "Ordered by phone or web…") |
| 16 | "Send blank order to S&S" (primary), disabled with tooltip when no S&S garments | MOVED | P:300-302 (Next step bar, "Send blank order to S&S…"); `hasSs` P:252 |
| 17 | Production progress (Received → Order blanks → In production → Ship/Ready for pickup → Completed), internal tag, "Customer sees <pill> Change status…" | NEW | P:44-60 (display-only step mapping), P:344-348 (`ProductionProgress`) |

### 2.2 Main column
| # | Item | Status | Where |
|---|---|---|---|
| 1 | Garment card: name, supplier · productId · fit, qty | KEPT | P:62-72 |
| 2 | Mockups per side, up to 3 columns | KEPT | P:75-85 |
| 3 | Colour with swatch | KEPT | P:88-94 |
| 4 | Print method, location, decoration note | KEPT | P:95-100 |
| 5 | Sizes grid / "No size breakdown on this line (N pcs)" | KEPT | P:103-112 |
| 6 | Customer files with forced `<a download>`; "No files uploaded on this line." | KEPT | P:114-132 |
| 7 | Customer notes (yellow) | KEPT | P:134 (`Note tone="warn"`) |
| 8 | "No apparel lines on this order." | KEPT | P:355 (`Empty`) |
| 9 | Pricing & payment card → OPB | KEPT | P:357-360 (title "Pricing and payment") |
| 10 | All garments by size (more than one garment only) | KEPT | P:361-366 |

### 2.3 Side column
| # | Item | Status | Where |
|---|---|---|---|
| 1 | Customer: name, `mailto:` email, phone | KEPT | P:369-380 |
| 2 | Initials avatar, Email… (opens the email dialog) and Call (`tel:`) buttons | NEW | P:372, P:381-384 |
| 3 | Delivery: icon + method, pickup line or full address | KEPT | P:387-394 |
| 4 | Shipping class line (type label, class id, delivery days) | KEPT | P:395-400 |
| 5 | Mixed-cart notes (`shippingPaidOn` with / without `shippingApparel`) | KEPT | P:401-403 |
| 6 | Apparel surcharge share (two wordings) | KEPT | P:403-409 |
| 7 | Tracking line | KEPT | P:410 |
| 8 | OrderShippingSection, hidden for pickup | KEPT | P:414-427 |
| 9 | `onShipped` / `onTrackingSaved` (local overlay vs reload, "Save & notify" opens on preview) | KEPT | P:417-427 (code unchanged) |
| 10 | shippedNotify → NotifyCustomerDialog with the same question text and `/notify` bodies | KEPT | P:429-437 |
| 11 | Blank orders (S&S): manual mark (date, by, note) | KEPT | P:445-450 |
| 12 | Each S&S record: PO, TEST/LIVE, garments → customer/shop, S&S numbers, date, combined, repeat, Added:, Notes | KEPT | P:451-466 |
| 13 | "None sent yet." | KEPT | P:451 ("Not sent" pill NEW, per the design) |
| 14 | Status history newest first, pill, by, emailed / email failed (tooltip) / not emailed, time | KEPT | P:470-480 |
| 15 | "Current: <label>. No changes recorded here yet." | KEPT | P:472 |
| 16 | Same checkout card (split only) | KEPT | P:482-489 |

### 2.4 Shipping section (OSS)
| # | Item | Status | Where |
|---|---|---|---|
| 1 | Header pill eShipper / Huuneh · local courier / Manual tracking & link | KEPT | OSS:24-28, OSS:153 |
| 2 | Reason line (override / supplier / unavailable / eshipper_paid / local / outside_local) | KEPT | OSS:34-44, OSS:155 |
| 3 | "Loading shipping…" | KEPT | OSS:157 |
| 4 | ESC always mounted (embedded, compact, `key=${order.id}-${cardKey}`) | KEPT | OSS:160-161 |
| 5 | Load-failure fallback; keeps already-shown info | KEPT | OSS:121, OSS:130 |
| 6 | LinkHandMade: digits only, `link` + `confirmNoReference`, `canConfirm` second button | KEPT | OSS:79-111 |
| 7 | Warning: eShipper label still active on another type | KEPT | OSS:165-167 |
| 8 | Huuneh help text + ManualTracking preset "Huuneh" | KEPT | OSS:169-174 |
| 9 | Manual type → ManualTracking | KEPT | OSS:175 |
| 10 | ManualTracking: Save details, Save & notify (needs number or URL), `update-tracking` body, Shipped / local message, `savedTracking` remount key | KEPT | OSS:47-76, OSS:172/175 ("Save & notify customer…") |
| 11 | Change shipping type: select Automatic(…) + types, Save / Cancel, `set-type` (`""` = auto), message, `cardKey` remount | KEPT | OSS:136-148, OSS:177-193 |
| 12 | Props `order, onShipped, onChanged, onOverlay, onTrackingSaved` (also used by Print Orders) | KEPT | OSS:118 |

### 2.5 eShipper shipment card (ESC)
| # | Item | Status | Where |
|---|---|---|---|
| 1 | GET load, `pageCb` ref, keepForm reload | KEPT | ESC:398-421 |
| 2 | Not eligible: null when embedded/pickup, else one-line note | KEPT | ESC:455-459 |
| 3 | Header "eShipper shipment" + LIVE LABELS / TEST MODE chip | KEPT | ESC:444-450 |
| 4 | Mixed-cart notes (`sharedWith` / every part you ship) | KEPT | ESC:622-629 |
| 5 | Customer paid line, eShipper rate / not an eShipper rate | KEPT | ESC:634-642 |
| 6 | To: name, company, address | KEPT | ESC:639-641 |
| 7 | Boxes editor (Count 1–32, L/W/H 1–108, lb 0.1–150, remove row, Add a box size 12×9×9/10 lb, rounding note) | KEPT | ESC:644-663 |
| 8 | Residential / Business (re-checks prices) | KEPT | ESC:666-670 (segmented), ESC:515-521 |
| 9 | Insurance None / eShipper / Carrier + value (type re-checks, value clears) | KEPT | ESC:671-679, ESC:525-534 |
| 10 | Pickup Date / Ready / Closes / Location select / Instructions (max) | KEPT | ESC:683-700 |
| 11 | Notices: live labels off, no login, ship-to problem | KEPT | ESC:703-706 |
| 12 | Any edit clears prices (`edited()`) | KEPT | ESC:462-465 |
| 13 | Check live prices / Check prices again → `preview` (read-only quote) | KEPT | ESC:470-484, ESC:716-719 |
| 14 | Service radio list: name, days, price, with tax, "customer paid for this"; pre-select; cheapest + amber notice when gone | MOVED | ESC:745-788 (in an "eShipper live prices" Sheet, LivePrices.html; Cancel only hides the sheet) |
| 15 | Margin line "Customer paid $X · this label costs you $Y · …" (`showCostProfit !== false`) | KEPT | ESC:778-782 (inside the prices sheet) |
| 16 | Picked-service summary + "See all services" | NEW | ESC:708-713 |
| 17 | Generate Label → ConfirmDialog | KEPT | ESC:720-724 / ESC:774 ("Make label…") → ESC:316-361, ESC:791-793 |
| 18 | Live red box (real shipment, billed, pickup, 1% re-check, local still-real note) / Test yellow box | KEPT | ESC:338-350 |
| 19 | Residential/business + insurance "(as priced)", quote error, "Exactly what will be sent to eShipper" JSON | KEPT | ESC:331-337, ESC:351-358 |
| 20 | Back / "Create label and book pickup" (red) / "Make test label" | KEPT | ESC:326-329 |
| 21 | `create` body incl. `quoteToken` + `expectLive`; `reviewAgain` handling; reload on failure | KEPT | ESC:486-513 |
| 22 | Close not while busy (backdrop / Escape) | KEPT | ESC:323 (`Sheet busy`) |
| 23 | ShipmentDetails: test banner, carrier · service, eShipper order no., tracking + Track link | KEPT | ESC:213-229 |
| 24 | DeliveryLine + Check delivery now (`check-tracking`) | KEPT | ESC:274-300, ESC:557-572 |
| 25 | Pickup confirmation / amber warning + window | KEPT | ESC:231-234 |
| 26 | Charged / Price, residential, insurance, boxes, Made by | KEPT | ESC:235-241 |
| 27 | BillingDetails (all states, invoice-lines collapsible, history, last error, Check for adjustments) | KEPT | ESC:95-166 |
| 28 | View label (tab opened on click) / Download (blob), hidden in test | KEPT | ESC:171-186, ESC:241-246 |
| 29 | Cancel shipment / Remove test shipment: confirm (texts per real / test / unknown) → `cancel` | KEPT | ESC:591-612 (`useConfirm`, same texts; buttons end in "…") |
| 30 | Outcome unknown: red explanation, Link it here (`link`), clear this attempt | KEPT | ESC:187-210 |
| 31 | Cancelled (N) collapsible | KEPT | ESC:736-744 |
| 32 | Local note "On this computer: shipment records…" | KEPT | ESC:732 |
| 33 | Auto `check-tracking {auto:true}` once when `trackingDue` | KEPT | ESC:428-443 |
| 34 | Message line | KEPT | ESC:731 |
| 35 | `costsHidden` branch kept (inventory 9.7) | KEPT | ESC:114-123 |

### 2.6 Change status (SD)
| # | Item | Status | Where |
|---|---|---|---|
| 1 | Stages pick → (shipment when Shipped and not pickup) → notify | KEPT | SD (stage logic unchanged), `Steps` SD:90 (NEW) |
| 2 | All 7 `APPAREL_STATUSES` | KEPT | SD:92 (radio list `ax-choice` with a hint line, StatusSheet1.html) |
| 3 | Help text, red error, Cancel / Save status | KEPT | SD:84-110 |
| 4 | `POST [id]/status {status, notify:false}` | KEPT | SD:43 |
| 5 | Shipment stage: ShipmentDetailsDialog (Skip for now / Save details → update-tracking) | KEPT | EF:163-185 |
| 6 | Notify stage question text, local note, `/notify` preview/send | KEPT | SD (unchanged text) → EF:37-131 |
| 7 | No backdrop close | MOVED | `Sheet` closes on the backdrop only when not busy (kit behaviour) |

### 2.7 Email customer (AA)
| # | Item | Status | Where |
|---|---|---|---|
| 1 | Subject default "About your Apex Workwear order <code>" | KEPT | AA:106 |
| 2 | Message required "Write a message first." | KEPT | AA:126 |
| 3 | Preview email → NotifyCustomerDialog `startAt="preview"`, `send-email {orderId, type:"custom", subject, message, preview?}` | KEPT | AA:116-131 ("Preview email…") |
| 4 | Not added: "Attach order summary" (GAPS Part B: no new server change) | — | not built, by decision |

### 2.8 Blanks Ordered dialog (P)
| # | Item | Status | Where |
|---|---|---|---|
| 1 | Explanation text | KEPT | P:166-169 |
| 2 | Note (optional), max `MAX_BLANKS_NOTE`, autofocus, Enter saves | KEPT | P:170-173 |
| 3 | Backdrop closes unless busy; Cancel / Mark blanks ordered | KEPT | P:159-165 (`Sheet busy`) |
| 4 | `POST blanks-ordered {orderId, action:"mark", note}`; local "Saved on this computer only…" | KEPT | P:155, P:499-500 |

### 2.9 Send blank order to S&S (SBM)
| # | Item | Status | Where |
|---|---|---|---|
| 1 | Open: `submit-ss {orderId, preview:true, listUnsent:true}`, all items ticked | KEPT | SBM:68 |
| 2 | Info line: blanks only, PO, test-mode note | KEPT | SBM:192-196 (wording now points to "Settings › S&S ordering") |
| 3 | Garments to order (checkboxes) / "This order has no S&S garments." | KEPT | SBM:198-207 |
| 4 | Combine unsent orders (scroll 220px), "N orders in one S&S order…", forces shop | KEPT | SBM:210-227 |
| 5 | Repeat a past order (Enter adds, `pastOrder`), per-order info + problems | KEPT | SBM:232-248, SBM:113 |
| 6 | Add by hand: search (min 2, Enter), Product / Colour / Size / Qty / Add | KEPT | SBM:250-275, SBM:129 |
| 7 | Extras table: include, style, colour, size, qty (invalid red), From, remove | KEPT | SBM:278-289 (`Table`) |
| 8 | Deliver to shop / customer (disabled for pickup, no address, combining) | KEPT | SBM:293-303 |
| 9 | S&S shipping method shown read-only | NEW | SBM:304 (from the existing preview answer; GAPS Part B "read-only") |
| 10 | Notes textarea "kept with this order; S&S orders have no notes field" | KEPT | SBM:307-309 |
| 11 | Warnings: closed order, unticked garments, already ordered | KEPT | SBM:311-315 |
| 12 | Review summary (same disabled rules) | KEPT | SBM:167-171 |
| 13 | Preview: TEST / LIVE header | KEPT | SBM:320-322 |
| 14 | Orders / Added / PO / Ship to / Shipping / Billing / Pay with ("Not set" red) / Notes | KEPT | SBM:324-337 |
| 15 | Lines table (Style, Colour, Size, Qty, SKU, For) | KEPT | SBM:338-349 |
| 16 | "Fix before sending", "S&S API credentials are not set" | KEPT | SBM:350-351 |
| 17 | Back / Send test order / Send to S&S (same disabled rules) | KEPT | SBM:166, SBM:172-176 (buttons end in "…") |
| 18 | `window.confirm("Send a TEST/LIVE order: PO …")` then `submit-ss` | KEPT | SBM:95 |
| 19 | Done: test / live sent, PO, covers, S&S numbers, "Not saved to the order (local…)", Done reloads | KEPT | SBM:355-362, SBM:179 |
| 20 | Steps "Garments → Review and send" | NEW | SBM:186 |
| 21 | Not added: supplier / order number / date fields, S&S "Cost" column (GAPS Part B: need API changes) | — | not built, by decision |

### 2.10 Pricing & payment (OPB)
| # | Item | Status | Where |
|---|---|---|---|
| 1 | Items list (name, qty × unit, line total) | KEPT | OPB:472-484 |
| 2 | Charged box (split: "This order (its share of the checkout)"), subtotal, discount + code, shipping + method + split apparel note, each tax line, total, "Whole checkout paid" | KEPT | OPB:487-504 |
| 3 | Payment box: status, method (test / Stripe test mode), paid on, Stripe ids (last 14, tooltip) | KEPT | OPB:506-517 ("Admins only" tag NEW) |
| 4 | Shipping charged / spent (± gain) | KEPT | OPB:518-526 |
| 5 | Profit (before tax) + margin + "*" when incomplete; hidden on 403 | KEPT | OPB:527-534, OPB:93 |
| 6 | Profit data `GET /api/admin/orders/profit` | KEPT | OPB:466 |
| 7 | View full breakdown → BreakdownModal (Escape, backdrop, X, scroll lock) | KEPT | OPB:538-543 → OPB:377-462 (`Sheet` wide gives Escape, backdrop, focus trap, scroll lock) |
| 8 | Modal header: staff only, code, customer, source chips, SplitTag | KEPT | OPB:385-394 |
| 9 | KPI tiles (5) | KEPT | OPB:396-411 |
| 10 | Shipping · charged vs spent panel | KEPT | OPB:310-335, OPB:413 |
| 11 | Cost / price / profit table: parts, item totals, discount, shipping, card fee, total, tax lines (base, federal/provincial, taxed in), total charged; unknown flagged | KEPT | OPB:154-249 |
| 12 | Whole checkout (split) | KEPT | OPB:428-442 |
| 13 | Price breakdown per item + per-size table, differences | KEPT | OPB:255-307, data `orders/charges` OPB:378 |
| 14 | Export CSV (client-side Blob, admin only, filename `…-breakdown-staff-only.csv`) | NEW | OPB:345-375, OPB:388 |
| 15 | `SplitTag` export (`size` prop) used by the list, the page and Print Orders | KEPT | OPB:50-58 (now a `Pill`) |
| 16 | Never on the work sheet / label / customer surfaces | KEPT | OPB is imported only by admin files |

## 3. Work sheet (WS)
| # | Item | Status | Where |
|---|---|---|---|
| 1 | Data only from `/worksheet` (no prices) | KEPT | WS:26 |
| 2 | US Letter `@page`, grey screen background, print-colour-exact | KEPT | WS:48-53, `page.module.css` (`@media print`) |
| 3 | No-print bar: Print + "Staff copy… No prices" | KEPT | WS:55-58 (44px button) |
| 4 | Logo (real file), "Apparel work order", code, placed + status | KEPT | WS:64-69 (label now reads "Production work sheet · Apparel work order", per WorkSheet.html) |
| 5 | Ordered / Due dates + turnaround | KEPT | WS:70-74 |
| 6 | Total pcs + per-size roll-up | KEPT | WS:77-80 |
| 7 | Fulfilment bar (inverted for pickup) + address | KEPT | WS:83-89 |
| 8 | Customer name / phone / email | KEPT | WS:91-95 |
| 9 | Garment block: name, meta, qty, up to 2 mockups (bigger when one), colour, method/location, decoration, size table + total | KEPT | WS:97-131 |
| 10 | Artwork thumbnails (images only, `inlinePreviewLink`) / "Waiting for customer artwork" | KEPT | WS:133-147 |
| 11 | Customer notes | KEPT | WS:149 |
| 12 | Tick boxes Blanks counted / Printed / QC / Packed | KEPT | WS:151-156 |
| 13 | Internal notes, Production notes lines, Printed by / Checked by / Date, Same checkout | KEPT | WS:160-172 |
| 14 | States "Loading work sheet…" / API error | KEPT | WS:37-38 |
| 15 | Styles in a CSS Module; only `@page` + html/body in the page `<style>` | NEW | `print/apparel-orders/[id]/page.module.css` |

## 4. Package label (LB)
| # | Item | Status | Where |
|---|---|---|---|
| 1 | Data only from `/label` (no prices, contacts, street, PO, supplier, barcodes) | KEPT | LB:56 (privacy contract C2: the design's street and phone are **not** shown) |
| 2 | `?boxes=N` clamped 1–20 (`MAX_BOXES`), Box i of N | KEPT | LB:17, LB:50, LB:100 |
| 3 | Suspense around `useSearchParams` | KEPT | LB:142 |
| 4 | Auto-fit `layoutLines` normal → compact → tiny → continuation | KEPT | LB:22-45 (unchanged) |
| 5 | Continuation line + footer "Continued on next label" / "Label p of n" | KEPT | LB:116, LB:131 |
| 6 | No-print bar "Print N labels" + note | KEPT | LB:84-89 |
| 7 | From name + line | KEPT | LB:96 |
| 8 | Real logo on the label (grayscale for thermal) | NEW | LB:93-95 |
| 9 | SHIP / PICK UP bar | KEPT | LB:98-101 |
| 10 | Customer name (smaller over 22 chars), city/province only | KEPT | LB:105-107 |
| 11 | Code, Ordered / Due boxes | KEPT | LB:109-113 |
| 12 | Item lines (name, qty, colour · decoration · locations, sizes) | KEPT | LB:120-126 |
| 13 | Footer total pcs + turnaround | KEPT | LB:129-132 |
| 14 | 4×6 `@page`, no margin, black on white | KEPT | LB:77-82, `label/page.module.css` |

## 7. Pop-ups
| # | Pop-up | Status | Where |
|---|---|---|---|
| 1 | ApparelStatusDialog | KEPT | SD:84 (`Sheet`, loaded with `next/dynamic` P:31) |
| 2 | ShipmentDetailsDialog | KEPT | EF:176 (`Sheet`) |
| 3 | NotifyCustomerDialog (ask → preview with Email / Plain text + sandboxed iframe → done local/mock/sent) | KEPT | EF:37-131 (`Sheet`; optional `steps` prop NEW) |
| 4 | EmailCustomerDialog | KEPT | AA:105-133 (`Sheet`, dynamic P:33) |
| 5 | BlanksOrderedDialog | KEPT | P:147-180 (`Sheet`) |
| 6 | SsBlankOrderModal | KEPT | SBM:182 (`Sheet` wide, dynamic P:32) |
| 7 | eShipper ConfirmDialog | KEPT | ESC:316-361 (`Sheet`) |
| 8 | eShipper live prices sheet | NEW | ESC:745-788 |
| 9 | BreakdownModal | KEPT | OPB:384 (`Sheet` wide) |
| 10 | confirm: Undo blanks | KEPT | P:260 (`useConfirm`, same text) |
| 11 | confirm: Cancel / clear / remove shipment | KEPT | ESC:594 (`useConfirm`, same texts) |
| 12 | confirm: S&S send | KEPT | SBM:95 (`window.confirm`, unchanged) |
| 13 | `<details>`: Exactly what will be sent, Invoice lines, Cancelled (N) | KEPT | ESC:352, ESC:141, ESC:735 |

## 8. Keyboard, polling, local preview, query strings
| # | Item | Status | Where |
|---|---|---|---|
| 1 | Code editor Enter / Escape | KEPT | AA:47 |
| 2 | Blanks note Enter | KEPT | P:173 |
| 3 | Repeat code Enter | KEPT | SBM:238 |
| 4 | S&S search Enter | KEPT | SBM:253 |
| 5 | Breakdown Escape | KEPT | `Sheet` (kit) |
| 6 | Escape on every other pop-up (not while busy), focus trap | NEW | `Sheet` (kit) |
| 7 | One-off auto `check-tracking` | KEPT | ESC:428-443 |
| 8 | Local overlays (blanks, eShipper) and "(on this computer only)" wording | KEPT | L:45-56, P:204-228, OSS:62/145, ESC:732, SD/EF texts unchanged |
| 9 | NotifyCustomerDialog local / mock done states | KEPT | EF:118-126 |
| 10 | `/print/apparel-orders/<id>/label?boxes=` | KEPT | P:331, LB:50 |
| 11 | eShipper label `?download=1` | KEPT | ESC:63 |
| 12 | Deep links: dashboard → order page; order page → work sheet / label in new tabs | KEPT | route unchanged; P:329-333 |

## 9. Easy-to-lose items
| # | Item | Status | Where |
|---|---|---|---|
| 1 | Prices-free print outputs | KEPT | WS:26, LB:56 (data sources unchanged) |
| 2 | Label box count / auto-fit / continuation; Boxes input next to Print label | KEPT | P:331-339, LB:22-45 |
| 3 | Blanks Ordered rules (both kinds hide Send; Undo manual only; overlay red notices) | KEPT | P:273-304, L:66, P:342 |
| 4 | S&S modal hidden powers | KEPT | §2.9 rows 4–7, 11, 13–14, 18–19 |
| 5 | eShipper safety chain (edits clear, quoteToken, expectLive, 1%, unknown state, request JSON, chip) | KEPT | §2.5 rows 3, 12, 18–21, 30 |
| 6 | Mixed-cart handling | KEPT | L:109, P:319/482, ESC:622, P:401-409, OPB:428 |
| 7 | Admin-only cost data (profit, card fee, label margin, billing) | KEPT | OPB, ESC (admin routes only; nothing moved to customer code) |
| 8 | Test-mode switches shown here | KEPT | ESC:448, SBM:320 |
| 9 | Status-history email states; "was …" | KEPT | P:474-478, P:323 |
| 10 | Forced-download files; mockups per side | KEPT | P:126, P:77 |
| 11 | `isLocalPreview` vs `isLocalMachine` inconsistency; "Careful: Send still emails the real customer" | KEPT | routes untouched; P:431 |
| 12 | `TrackingCard` (dead code) | KEPT | AA:62 (restyled; removal is the dead-code fixer's job, GAPS A9) |
| 13 | Wording pointing to other screens | MOVED | SBM: "S&S Catalog → Settings" is now "Settings › S&S ordering" (SetSSOrdering.html); "Settings › Suppliers" for the S&S API keys; "Settings → Integrations" unchanged |
| 14 | Responsive rules | KEPT | `page.module.css` (860px), `Table` / `.ax-tbl` |
| 15 | SinaLite untouched; reason text and class label admin-only | KEPT | OSS:38, P:396 |

## Counts
- KEPT: 217
- MOVED: 8
- NEW: 13
- MISSING: 0 (not built, by owner decision in GAPS Part B: "Attach order summary", Blanks-sheet supplier / order number / date fields, S&S review "Cost" column)
