# Feature inventory: Print Orders / Abandoned Checkouts / Order panel

The admin redesign has to keep everything listed here. It was built by reading the source, read only, on 2026-12-23.

`P` = `app/[lang]/(site)/admin/orders/page.js` (2453 lines, a client component).
Line numbers are `file:line`.

## 0. Files in scope

| File | Role |
|---|---|
| `P` | Order Manager page: the Print Orders list and tabs, Abandoned Checkouts, the selected-order panel, all modals |
| `components/admin/ApparelOrdersList.js` | The `?type=apparel` view (list only; the detail is `/admin/orders/apparel/[id]`, which is out of scope) |
| `components/admin/OrderPricingBreakdown.js` | `OrderPricingBreakdown` (pricing and payment summary) plus `SplitTag`, with the "View full breakdown" modal |
| `components/admin/OrderShippingSection.js` | The "Shipping" section: eShipper / Huuneh / manual tracking, plus "Change shipping type" |
| `components/admin/EshipperShipmentCard.js` | The eShipper card, embedded in OrderShippingSection: live prices, label, pickup, billing, delivery, cancel |
| `components/admin/EmailFlow.js` | `NotifyCustomerDialog` (ask → preview → send), `ShipmentDetailsDialog`, `ShipmentFields`, `postAdmin`, `shipmentFromOrder` |
| `components/admin/ApparelStatusPill.js` | Status pill used by ApparelOrdersList |
| `components/UploadProgress.js` and `lib/upload-artwork.js` | `useArtworkUpload({purpose:"admin", fetch: adminFetch})` and the progress bar, for admin artwork uploads to B2 |
| `lib/print-order-tabs.js` | `PRINT_TABS`, `printTabOf`, `printTabParam`, `inLastDays` (the tab rules) |
| `lib/order-splitter.js:63` | `orderKind()`: "apparel" / "custom_print" / "print" |
| `lib/apparel-orders.js` | `isClosedStatus`, `orderCodeOf`, `splitCompanionTag` |
| `lib/admin-fetch.js` | Attaches the Firebase ID token (`Authorization: Bearer`) to every `/api/admin/*` call |
| `app/globals.css:692-710` | `.orders-layout`, `.orders-table`, `.orders-detail`, `.orders-page-mode`, `.orders-list-only`, `.has-detail`, and the phone card layout (`td[data-label]::before`) |

`AdminApparelMockupRender` is an inner component of `P` (`P:2366-2441`).

**Work sheets:** the print order page has no work sheet. The only work sheet is the apparel one, linked from `/admin/orders/apparel/[id]` (`app/[lang]/(site)/admin/orders/apparel/[id]/page.js:263`). It is served by `/print/apparel-orders/[id]`, gets its data from `/api/admin/apparel-orders/[id]/worksheet`, and never contains pricing. That route is in the apparel inventory, not this one.

---

## 1. Route and access

| Item | Detail |
|---|---|
| URL | `/{lang}/admin/orders`, with `?type=print` (default), `?type=apparel`, or `?type=all&tab=abandoned` |
| Sidebar links | `admin/layout.js:181-183`: "Print Orders" → `/admin/orders?type=print`; "Apparel Orders" → `?type=apparel`; "Abandoned Checkouts" → `?type=all&tab=abandoned` |
| Active-link logic | `components/admin/AdminNavList.js:58-61`: `/admin/orders/apparel/*` highlights Apparel Orders |
| Who can open it | Admin custom claim only. `admin/layout.js:38-48,108-130`: without `isAdmin`, the layout shows "Access Denied" (with "Go to Account" and "Sign Out"). Limited staff (`lib/admin-areas.js`; the only area is `merchant` → `/admin/merchant`) are redirected to their home page because `areaAllowsPath` does not include `/admin/orders`. Signed-out visitors are pushed to `/account/login` (`layout.js:82-86`). While auth loads, the layout shows "Verifying Apex Administrator Permissions..." |
| Data access | The page reads Firestore straight from the client with `getDocs(collection(db,"orders"))` and `pendingOrders` (`P:539-558`). `firestore.rules:81-89` allows reading every order only for `isAdmin()`. All writes go through `/api/admin/*` routes that call `requireAdmin` (`lib/admin-auth.js:63`). There are two exceptions where the client writes Firestore directly: In-House (`P:478`) and status change (`P:584`) |
| Suspense | `P:2443-2453`. Fallback text: "Loading order dashboard..." (needed because of `useSearchParams`) |
| Phone layout | `admin/layout.js:51-72`: a MutationObserver puts a `data-label` from the `<th>` text on every cell. `P` also sets `data-label` itself (`P:896,1015,1020,1093,1097,1101,1132`). CSS shows each row as a card (`globals.css:704-710`) |

## 2. Query-string parameters (deep links)

| Param | Effect | Where |
|---|---|---|
| `type=apparel` | Apparel view (renders `ApparelOrdersList`) | `P:52,822-823` |
| `type=print` or missing | Print view | `P:52` |
| `type=all&tab=abandoned` (really any `tab=abandoned`) | Abandoned Checkouts view: every unpaid checkout of any kind, no tab bar | `P:52-54` |
| `tab=pending\|sinalite\|shipped\|completed` | Print tab. Old values: `proofs` → `sinalite`; `all`, `unsubmitted` or anything unknown → `pending` | `lib/print-order-tabs.js:27-32` |
| `days=N` (0-366) | Abandoned view only: shows only the last N Toronto calendar days, and the subtitle reads "(last N days: x of y)" | `P:55,724,734`; `inLastDays` in `print-order-tabs.js:38` |
| `order=<id>` | Opens that order's panel after load. An **apparel** order redirects (`router.replace`) to `/admin/orders/apparel/<id>` | `P:569-573` |
| History | Opening an order does `pushState(?order=id)`. "Back to orders" and the browser Back button (a `popstate` listener) close it again | `P:63-87` |

Pages that link in (all must keep working):
- Dashboard (`app/[lang]/(site)/admin/page.js:162-166,234`): "Print orders pending" → `?type=print`; "Print orders submitted to SinaLite (proofs)" → `?type=print&tab=sinalite`; "Apparel orders waiting for blanks" and "Apparel orders open" → `?type=apparel`; "Abandoned checkouts, last N days" → `?type=all&tab=abandoned&days=N`; "All orders" → `?type=print`.
- `lib/admin-dashboard.js:209`: `?type=print&order=<printPartId>`, or the apparel detail page.
- `components/admin/ShippingAdjustmentsCard.js:18`: `/admin/orders?order=<id>` (no type).
- Apparel detail page: "← Apparel Orders" → `?type=apparel` (`apparel/[id]/page.js:212,243`).
- An order opened from a link shows even when it belongs under another tab: it is put first in the list (`P:738-739`).

## 3. Data loading

- `fetchOrders()` (`P:533-579`) reads all of `orders` (with `isPendingCollection:false`), then all of `pendingOrders` (`isPendingCollection:true`, skipped when the id is already in `orders`). Each collection has its own try/catch, so one failing does not empty the list. The list is sorted newest first by `createdAt` (either a Firestore timestamp `.seconds` or an ISO string).
- It runs once on mount (`P:581-583`), again after a SinaLite submit (`P:458`) and after a proof approval (`P:510`).
- **There is no polling or auto-refresh, no pagination, no sort control, and no search on the Print or Abandoned views.** Only the apparel view has a search box.
- Pending versus paid (`isPaidOrder`, `P:679-683`): unpaid means `isPendingCollection`, or `paymentStatus==="pending"`, or `status==="payment_pending"`.
- View filter (`P:688`): print view = every non-apparel kind (print and custom_print). The abandoned view (`all`) = all kinds.
- Print tab of each paid order (`printTabOf`, `print-order-tabs.js:18-24`):
  - completed: status completed, delivered, cancelled/canceled or refunded, or paymentStatus refunded;
  - shipped: status shipped or ready_to_pickup / ready_for_pickup, or any of `trackingNumber`, `shippingTrackingNumber`, `sinaliteTrackingNumber`;
  - sinalite: has `sinaliteOrderId`;
  - pending: everything else.

## 4. Page header (list mode only; `.orders-list-only` hides it while an order is open)

| Element | Detail | Line |
|---|---|---|
| Title | "Abandoned Checkouts", "Apparel Orders", "Print Orders" or "Order Manager" | `P:747-749,719` |
| Subtitle | Abandoned: "Checkouts started by customers where payment was not completed on Stripe… These are NOT production orders." plus the days note. Apparel: "Garment orders made in-house (DTF / embroidery / S&S blanks)…". Print: "Inspect paid customer orders, live SinaLite transmission statuses, proofs, and shipping tracking." | `P:750-756` |
| Cross-link chip | "N open apparel orders → Apparel Orders" (or the reverse). It counts the other kind's paid orders that are still open: apparel uses `isClosedStatus`, print uses `printTabOf !== completed`. Hidden on Abandoned | `P:718,757-765` |

## 5. Print Orders tab bar (`P:770-791`)

- Four tabs come from `PRINT_TABS`: Pending (Clock icon), Submitted to SinaLite (Printer), Shipped (Truck), Completed (CheckCircle2). Each shows a live count `(n)` of paid orders in the view (`P:722-723`).
- A click calls `router.push`: `/admin/orders?type=<view>` for pending, otherwise `&tab=<id>` (`P:674-677`). Each tab has `aria-pressed`.
- There is no tab bar on Abandoned Checkouts.

## 6. List table (`P:793-1171`)

States: loading shows "Loading orders..." with a spinner (`P:793-796`). Empty shows a ShoppingBag icon and "No orders found in this view." (`P:797-801`).

Columns: Order ID, Customer, Proof / Artwork, Placed Date, Total, Status, Action (`P:806-814`). The selected row is highlighted (`P:830`).

| Column | What shows | Source fields | Line |
|---|---|---|---|
| Order ID | `id.slice(0,10)`; "SinaLite #<sinaliteOrderId>" in green | `orders.*` | `P:831-839` |
| Kind chip | "👕 APPAREL (WORKSHOP)", "🖨️ CUSTOM PRINT (IN-HOUSE)", "🏭 IN-HOUSE PRINT" (`isInHouse`/`isProducedInHouse`) or "⚡ SINALITE PRINT" | `orderKind` | `P:901-970` |
| Pickup chip | "🏪 STORE PICKUP" | `isPickup` | `P:971-985` |
| Split tag | `SplitTag` sm: "👕 With Apparel" / "🖨️ With Print" | `isSplitOrder`, `splitParts`, `splitType` | `P:987` |
| Apparel shipping line | "🚚 <method> (paid on print order)", shown for apparel rows only | `shippingMethod`, `shippingAddress.ShipMethod`, `shippingPaidOn` | `P:988-992` |
| Split parent | "Split from checkout <parentOrderId[0..10]>" | `parentOrderId` | `P:993-997` |
| Promo chip | "🏷️ CODE (-$x.xx)" | `promoCode.code`, `totals.discount`, `promoCode.discountAmount` | `P:998-1011` |
| Customer | First and last name, email | `shippingAddress.ShipFName/ShipLName/ShipEmail` | `P:1015-1018` |
| Proof / Artwork | With a proof URL: a link to it, reading "Proof Approved" or "Inspect Proof" (opens in a new tab, `stopPropagation`). With no proof but artwork: a "Customer Artwork" button that opens the order, plus "⚠️ Artwork Warning" (tooltip about preflight notices) when any `item.hasArtworkWarnings`, `proofDetails.hasWarnings` or file `hasWarnings`. Otherwise "Waiting for artwork". Below that: "N items waiting for artwork" (`itemsWithoutArtwork`) | The proof URL is the first of `sinaliteReviewURL`, `reviewURL`, `proofUrl`, `sinaliteReviewFILE`, `items[].reviewURL`, `items[].reviewFILE`. Approved = `sinaliteProofStatus==="approved"` | `P:818-828,1020-1091` |
| Placed Date | `toLocaleDateString()` | `createdAt` | `P:1093-1095` |
| Total | `$x.xx CAD` | `totals.grandTotal` | `P:1097-1099` |
| Status | Unpaid: "⚠️ Payment Pending". Paid: the raw `status` text, green for completed/delivered, accent colour otherwise | `status` | `P:1101-1130` |
| Action | "View" (opens the order). Unpaid rows also get "Email Offer" (opens the recovery modal) and a trash button (delete abandoned; disabled while deleting) | | `P:1132-1165` |

## 7. Selected-order panel (`P:1174-2072`)

While it is open, the page gets `orders-page-mode`. The list, header and tabs are hidden, and the panel is full width with a 1100px max (`globals.css:698-700`). The panel has `role="region"` and `aria-label="Order details"`.

### 7.1 Head (`P:1176-1196`)
- "← Back to orders" button calls `closeOrder` (pushState without `?order`).
- H2: "Abandoned Checkout" or "Print Order", then the full `id`. It also says "Print Order" for custom_print orders and for apparel siblings opened here.
- Sub-line: name · email · `createdAt` (en-CA, medium date plus short time).
- Right side: `$grandTotal CAD`.

### 7.2 Abandoned / unpaid notice (unpaid only; `P:1199-1269`)
- Text: "Payment Pending / Abandoned Checkout… did not complete payment on Stripe."
- When `stripeCheckoutUrl` is set:
  - "Open Stripe Payment Link" opens that URL in a new tab.
  - "Copy Payment Link" uses `navigator.clipboard` and then shows an alert.
- "Send Recovery Offer Email" opens the recovery modal (§8.2).
- "Delete Abandoned Checkout" (label changes to "Deleting...") deletes the checkout (§9 A2).
- When `recoveryEmailSentAt` is set: "Recovery email sent on <date> (<template>)".

### 7.3 ID and fulfilment box (`P:1272-1301`)
- Label "Checkout ID" (unpaid) or "Storefront Order ID", followed by the full id.
- If `sinaliteOrderId` is set: "SinaLite Supplier Job ID #<id>".
- Otherwise "Order Type / Fulfillment", one of: "Unpaid (Awaiting Payment)", "🏭 In-House Print Workshop", "👕 Apparel Workshop (In-house)", "🖨️ Custom Print (In-house)" or "⚡ SinaLite Wholesale Print".

### 7.4 Split-checkout box (`P:1304-1327`)
Shown when `isSplitOrder` and `splitParts.length>1`:
- SplitTag and "Split checkout <parentOrderId>: the customer paid for these together."
- One button per part: "<label> · <id last 12>". It opens the sibling in this same panel, including an apparel sibling; it does not redirect. The button is disabled for the current part or when the sibling isn't loaded.
- "Customer paid $<parentTotals.grandTotal> CAD in total…"

### 7.5 Order Dispatch Options (SinaLite / In-House; `P:1331-1373`)
Shown when `isSinaliteEligibleOrder` (`P:695-702`): paid, no `sinaliteOrderId`, not in-house, not completed/inactive (completed, delivered, shipped, ready_to_pickup, ready_for_pickup, cancelled), and kind = print.
- **"Send Job to SinaLite API Now"** (label "Submitting..." while busy) runs `handleManualSubmitSinalite` (§9 A3).
- **"🏭 In-House"** runs `handleMarkAsInHouse` (§9 A4).

### 7.6 Notices
- "🏭 In-House Production Active": paid and `isInHouse || isProducedInHouse` (`P:1376-1385`).
- "🖨️ Custom Print Production (In-House)… does not submit to SinaLite": paid custom_print (`P:1388-1397`).

### 7.7 Proof review box (`P:1400-1447`)
Shown for paid orders that have a proof URL (same field order as §6).
- Text: "Digital Proof Approval Required".
- "Open Digital Proof" opens the URL in a new tab.
- "Approve Proof for Production" (with a spinner) runs `handleApproveProof` (§9 A5). Once approved it is replaced by a "Proof Approved" badge.
- The user has said proof handling will move in-house later. Until then the box must stay.

### 7.8 Status updater (paid only; `P:1450-1491`)
- Label "Update Order Status".
- **"Send Email to Customer"** opens the custom email modal. The subject is pre-filled as `Regarding your Apex Workwear & Print Order #<id first 8>` (`P:1454-1466`).
- Nine status buttons: pending, processing, submitted, in_production, ready_to_pickup (shown as "Ready for Pickup"), shipped, delivered, completed, cancelled. The current one is highlighted. Each calls `handleUpdateStatus` (§9 A6).

### 7.9 Shipping & Fulfillment (`P:1494-1770`)
- H3 "Shipping & Fulfillment".
- **"Change Shipping Method" / "Cancel Change"**: only for SinaLite-eligible orders that aren't pickups (`P:1501-1517`). It opens the inline method picker (§8.4).
- **Pickup banner**: shown when `isPickup`, or `fulfillmentMethod==="pickup"`, or ShipMethod contains "pickup". Text: "Store Pickup Order: Customer will collect at Mississauga facility (Free)". It has a **"Mark Ready for Pickup"** button, hidden once the status is `ready_to_pickup`. The button runs `handleUpdateStatus(…, "ready_to_pickup")` (`P:1522-1556`).
- **Assigned Shipping Method**: `shippingMethod` / `ShipMethod`, or "Standard Courier Shipping". Under it:
  - the class line: `shippingClassType` read as Apparel class / In-house print class / "SinaLite rate" / "Local next-day delivery" / "eShipper live rate" / "Shipping class", then `· shippingClassId · shippingDeliveryDays` (`P:1566-1572`);
  - the apparel surcharge note: "Includes $X for the apparel (print + apparel cart; apparel <apparelShippingAdminNote(shippingApparel)>)". Older orders read "…apparel under $150". Fields: `shippingApparelSurcharge` and `shippingApparel` (`P:1573-1579`);
  - the mixed-cart note: "Print shipping was paid on <shippingPaidOn>… this apparel ships separately: …" or "Shipping was paid on X (mixed cart); ship this part with the same service." (`P:1580-1586`).
- **Customer Paid Shipping**: `originalShippingCharged`, or `totals.shipping` (`P:1589-1596`).
- **Admin Shipping Expense** warning: shown when `adminShippingExpense>0`. Text: "Actual cost ($actualShippingCost) exceeded customer payment. +$X (Store Expense)" (`P:1600-1620`).
- **Destination address**: name, addr 1 and 2, city, province, postal code, country, 📞 phone (`P:1623-1629`). Display only; it is edited only through the change-method flow.
- **`OrderShippingSection`** (§10): paid orders that aren't pickups. Its key is `<id>-in-house`, so it remounts when the order moves in-house (`P:1633-1639`).

### 7.10 Order Items (`P:1773-2066`)
For each item:
- Name, "Qty: n" and `optionSummary`.
- **Production Artwork Files** box, with a "Modified by Admin" badge when `artworkModifiedByAdmin`:
  - **"Add / Replace File"** file input (`accept=ARTWORK_ACCEPT`, disabled during any upload). It calls `handleAdminArtworkUpload` with no side, which appends the file with side front, then back, then `side_N` (§9 A7).
  - Each file row shows a side chip (`side`, or front/back by position), the file name linking to `file.url` in a new tab, "(Admin)" when `uploadedBy==="admin"`, and "⚠️ Warning" (from `file.hasWarnings`, `preflightIssues`, `item.hasArtworkWarnings`, `proofDetails.hasWarnings` or `proofDetails.preflight.issues`).
  - Per-file **"Replace"** input (§9 A8) and a **trash "Delete file"** button (confirm; §9 A9).
  - Preflight issue list: "⚠️ <title>: <message>" (`P:1978-1993`).
  - With no files: "The customer ordered without artwork. Add their file above when they send it." (`P:1999-2001`).
  - `UploadProgress compact` for the item being uploaded (percent, verifying, done, error, Cancel), plus a status message ("Saving updated artwork to order...", "Artwork updated successfully!", "Removing file...", "Artwork file removed."). The message clears after 3.5 s (`P:2004-2009`).
- **"Inspect Item Digital Proof"** link: `item.reviewURL || item.reviewFILE` (`P:2013-2025`).
- **Apparel items** (`item.isApparel`):
  - Colour (swatch and name), sizes `name: qty pcs` (only quantities above 0), print location (`P:2028-2055`).
  - `AdminApparelMockupRender` (`P:2366-2441`): "Visual Placement Mockups & Specs" with "N Logo Attachment(s)". Each side shows its `mockupSnapshots[side]` (or `images[0]`), "X: n% • Y: n%" from `placementMetadata`, and **"Download Raw <SIDE> Logo"**, which goes through `uploadDownloadLink(url)` (a signed B2 download link).

### 7.11 Pricing and payment
`<OrderPricingBreakdown order showItems={false}>` (`P:2069-2071`). See §11.

## 8. Modals, dialogs and inline sheets

### 8.1 Custom email modal (`P:2076-2177`)
- Opened from "Send Email to Customer" (§7.8). Title "Send Customer Email". The ✕ button closes it.
- Shows the recipient: `ShipEmail`, `shippingAddress.email`, `userEmail` or "Customer", "with the official Apex Workwear & Print branded header and footer".
- Fields: **Subject Line** (input) and **Message Content** (textarea, 6 rows; newlines become paragraphs).
- Buttons: Cancel, and **"Preview & Send"**. The latter checks for an empty message (alert), then opens `NotifyCustomerDialog` at the preview step with `POST /api/admin/orders/send-email {type:"custom", subject, message}`. When sent, the modal closes (`P:660-672`).
- The `sendingCustomEmail` and `customEmailStatus` states exist but are not set any more (left over).

### 8.2 Abandoned Checkout Recovery modal (`P:2180-2347`)
1. Opening it resets everything and calls **`GET /api/admin/orders/send-recovery-email?orderId&isPendingCollection=0|1`**, which returns the promo codes this customer can use (active, started, not expired, not used up, for everyone or for this customer). It pre-selects the first discount promo, or else the first promo, or else the "support" template. A load error shows in place of the promo list (`P:609-629`).
2. The top shows "Sending to: <email>", "Customer: name", "Checkout ID: #<id[0..10]>".
3. **Template chooser**: 🏷️ "% Discount" (`discount`), 🚚 "Free Shipping" (`free_shipping`), 💬 "Order Assistance" (`support`). Switching template picks the first matching promo.
4. **"Promo code in the email"** select (hidden for support): options read `CODE · <promoText> · this customer only · ends YYYY-MM-DD`. promoText is "Free shipping on Custom Apparel / on Print Products over $min", "N% off" or "$N off" (`P:596-598`). While loading: "Loading promo codes…". With no options: "No active … promo code this customer can use. Create one in Admin → Promos." The hint reads "The email states this code's real offer. You see the email before it is sent."
5. **Subject Line**: empty means the offer's own subject in the customer's language.
6. **Optional Custom Note from Admin** (textarea): appended inside the branded body.
7. **"Preview & Send"** (label "Delivering..."): a non-support template without a code shows an inline error. Otherwise it opens `NotifyCustomerDialog` at the preview step with `POST …send-recovery-email {orderId,isPendingCollection,templateId,discountCode,customSubject,customMessage}`. When sent, `recoveryEmailSentAt` and `recoveryEmailTemplate` are set in local state and the modal closes (`P:631-655`).

### 8.3 NotifyCustomerDialog (`components/admin/EmailFlow.js:33-136`). Every customer email from this page uses it.
- Stage **ask** shows the question, with "No, don't email" and "Yes, preview email".
- Stage **preview** POSTs the same body with `preview:true` and shows "Building the email…". It then shows the To line (a red "no email address on this order" if there is none), the Subject, and an Email / Plain text toggle. The email renders in a sandboxed `iframe srcDoc` (`sandbox=""`); plain text renders as `<pre>`. Buttons: "Back" (when it started at ask) or "Cancel", plus a green **"Send email"**, disabled when there is no `to`.
- Stage **done** shows one of three results:
  - "Local preview: the email was **not** sent… On the live site it goes to X" (`result.local`);
  - "Email logged only (no email key on this server)" (`mock`);
  - "Email sent to X".
- Errors show in a red alert box. ✕ closes. The dialog is `role="dialog"` with `aria-modal`.
- The page decides the start stage and question: `emailFlow` state and `openStatusEmail` (`P:113-114,141-153,2352-2361`).

### 8.4 Inline "Change Shipping Method" sheet (`P:1642-1769`)
1. Opening it copies the order address into `editAddress` (ShipAddr, ShipAddr2, ShipCity, ShipState (default ON), ShipZip, ShipCountry (default CA), ShipPhone, ShipFName, ShipLName; it falls back to the generic address fields and splits `fullName`) (`P:173-195`). **There are no address inputs.** `editAddress` is sent with the save but cannot be edited in the UI (a hidden capability).
2. It calls `POST /api/admin/orders/shipping-methods {orderId}` (§9 A10). The heading reads "SinaLite Live Shipping Rates", "Apparel Shipping Classes" or "In-House Print Shipping Classes" depending on `source`. A **"Refresh Rates"** button sits next to it.
3. Note: "…Customer will **not** receive an email… variances are tracked as admin expenses."
4. Radio list of methods, showing service name, "Estimated Transit: N business days", `$price CAD`, and the difference against what the customer paid: "+$x Store Expense", "-$x Saved" or "Exact Match". The current method (matching `classId`, or else `serviceName`, or else the first) is pre-selected.
5. Loading shows "Loading shipping options..."; an error shows the server message.
6. Buttons: Cancel, and **"Save Shipping Method"**, which calls `POST /api/admin/orders/update-shipping` (§9 A11) and then shows an alert with the result.

### 8.5 ShipmentDetailsDialog (`EmailFlow.js:168-200`)
- Opens when status → "shipped" on an order that isn't a pickup (`P:593-594`).
- Text: "The order is marked **Shipped**. Add the courier details…"
- Fields come from `ShipmentFields`:
  - **Carrier** has a datalist of `CARRIERS` and defaults to UPS;
  - **Tracking number / waybill**;
  - **Carrier tracking link (URL)** fills itself in for UPS, Canada Post, Purolator, FedEx and DHL via `trackingLinkFor`, and shows a "Test the link" anchor.
- "Skip for now" and **"Save details"** (disabled with no number and no URL). Save calls `POST /api/admin/orders/update-tracking {notifyCustomer:false}`, then the page asks about the shipped email (`P:601-614`).

### 8.6 Full breakdown modal (`OrderPricingBreakdown.js:355-446`). See §11.

### 8.7 eShipper ConfirmDialog (`EshipperShipmentCard.js:311-353`). See §12.

### 8.8 Native `window.confirm` and `alert`
| Where | Text |
|---|---|
| SinaLite submit with missing artwork | "<n> print item(s) has no artwork file yet. Add the customer's file first, or press OK to send the order without it." (`P:452`) |
| In-House | "Route this order to In-House workshop production? - The order status will show 'Submitted' to the customer. - The 'Send to SinaLite' button will disappear…" (`P:468-471`) |
| Delete abandoned | "Permanently delete abandoned checkout #<id8>? This action cannot be undone." (`P:518`) |
| Remove artwork file | "Are you sure you want to remove this artwork file?" (`P:378`) |
| eShipper cancel / clear attempt / remove test | Three different texts (`EshipperShipmentCard.js:574`) |

Alerts appear on success or failure of: SinaLite submit, In-House, proof approve, delete, shipping save, artwork failures, copy payment link, empty custom message.

## 9. Actions (what each one calls and writes)

Where this table says "LIVE", it means the live Firestore `orders` document is written even from `next dev` on this computer, unless the row says otherwise. Every `/api/admin/*` route calls `requireAdmin` (the admin claim).

| # | Action | Call | Writes | Email / external | Line |
|---|---|---|---|---|---|
| A1 | Send recovery email | `GET` then `POST /api/admin/orders/send-recovery-email` (preview first) | `pendingOrders` or `orders` doc: `recoveryEmailSentAt`, `recoveryEmailTemplate`, `recoveryPromoCode`, `updatedAt`. **Skipped when `APEX_LOCAL_PREVIEW=1`**; in `next dev` it is written LIVE | Resend email, but not sent under the local preview (`lib/emails.js:31-35`). Reads `promoCodes` | `P:609-655`; route `:62-133` |
| A2 | Delete abandoned checkout | `POST /api/admin/orders/delete-abandoned {orderId,isPendingCollection}` | **Hard delete**, LIVE, from `pendingOrders` (or `orders` only if unpaid; a paid order gets a 403) | — | `P:516-549`; route |
| A3 | Send Job to SinaLite | `POST /api/admin/orders/submit-sinalite {orderId, allowMissingArtwork?}`. A 409 `artwork_missing` asks the admin to confirm, then retries | LIVE `orders`: `sinaliteOrderId`, `status:"submitted"`, `sinaliteStatus:"SUBMITTED"`, `sinaliteSubmittedAt` | **Places a real SinaLite order** (`lib/sinalite.js placeOrder` → `${apiUrl}/order/new`). The payload sends only non-custom items with numeric `productId`, real artwork only (`printFilesOf`), the address normalised, ShipMethod defaulting to "UPS Standard", billing from `getSinaliteBillingInfo`. **The SinaLite connection must not change** (user requirement) | `P:441-466`; route `:69-131` |
| A4 | Route In-House | **Client `updateDoc(doc(db,"orders",id))`**, LIVE, and the `LOCAL_PREVIEW` flag is **not** checked | `isInHouse:true`, `isProducedInHouse:true`, `productionType:"in_house"`, `status:"submitted"`, `inHouseAssignedAt` | No email | `P:467-495` |
| A5 | Approve proof | `POST /api/admin/orders/approve-proof {orderId}` | LIVE: `sinaliteProofStatus:"approved"`, **`status:"processing"`**, `proofApprovedAt`, `proofApprovedBy` | The alert says "SinaLite has been notified", but **the route makes no SinaLite call**; it only writes Firestore | `P:497-514`; route |
| A6 | Change status (nine buttons and "Mark Ready for Pickup") | Client `updateDoc(orders/id,{status})`. **Skipped when `NEXT_PUBLIC_APEX_LOCAL_PREVIEW==="1"`**, but LIVE in `next dev` | `status` | "shipped" on a non-pickup order opens ShipmentDetailsDialog; any other status asks "Order status updated to '<label>'… Do you want to email the customer?" and then `POST /api/admin/orders/send-email {type:"status_update",statusText}`. Apparel orders get the apparel status email, print orders the print one; apparel emails are logged in the order's history except on this computer | `P:585-606` |
| A7 | Add / replace artwork (per item) | Upload: `POST /api/upload/start` → PUT to B2 (presigned, multipart above 25 MB) → `POST /api/upload/complete` (server checks the file; SVG/PDF script scan), with purpose `admin`, so it goes to `orders/`. Save: `POST /api/admin/orders/update-artwork {orderId,itemIndex,artworkFiles}` | LIVE: `items[i].artworkFiles`, `artworkUrl`, `artworkModifiedByAdmin`, `artworkModifiedAt`, order `artworkLastModifiedAt`. Each file entry is `{name,url,side,size,uploadedBy:"admin",uploadedAt}` | Backblaze B2 | `P:264-372` |
| A8 | Replace a specific file | Same as A7 with `replaceIndex` (keeps the existing side and other fields) | same | B2 | `P:374,1928-1954` |
| A9 | Remove artwork file | `POST update-artwork` with the file filtered out | same; `artworkUrl` becomes the first remaining file or null | — (the B2 object is not deleted) | `P:376-439` |
| A10 | Load shipping methods | `POST /api/admin/orders/shipping-methods {orderId}` | Read only | Print: **SinaLite `getShippingEstimate`** (live SinaLite rates). Apparel / custom_print: classes from `settings/apparelShipping` or `settings/customShipping` (with built-in defaults), priced base + perBox × (boxes−1) using `cartPackages` and the shipping zones' `boxLimitsKg`. Refused if `sinaliteOrderId` is set | `P:198-226`; route |
| A11 | Save shipping method | `POST /api/admin/orders/update-shipping {orderId,newShippingMethod,newShippingPrice,newShippingClassId? (non-SinaLite only),updatedAddress}` | LIVE: `shippingMethod`, `shippingAddress` (merged with the new `ShipMethod`), `originalShippingCharged` (frozen), `actualShippingCost`, `adminShippingExpense = max(0,new−paid)`, `shippingModifiedByAdmin`, `shippingModifiedAt`, and optionally `shippingClassId` and `shippingClassType`. **Customer totals are never changed; no email** | — | `P:228-261`; route |
| A12 | Custom email | `POST /api/admin/orders/send-email {type:"custom"}` (preview, then send) | Apparel: a history note | Resend; local preview logs only | `P:660-672` |
| A13 | Tracking saved (manual / Huuneh) | `POST /api/admin/orders/update-tracking {notifyCustomer:false}` (ManualTracking, ShipmentDetailsDialog) | Through `saveManualTracking`: carrier, trackingNumber, shippingTrackingNumber, trackingUrl, statusHistory, and status → shipped (never backwards). A split cart's parts that the shop ships together **all get the same tracking**. **On this computer (`next dev` or preview) it goes to a local file only**, not the live order | Then asks about the shipped email; "Save & notify customer" jumps straight to the preview | `P:156-170`; route |
| A14 | Copy / open Stripe payment link | `navigator.clipboard`, or `<a target=_blank>` | — | Stripe Checkout URL (`stripeCheckoutUrl`) | `P:1215-1237` |
| A15 | Open proof / item proof / artwork / logo | New-tab links. The logo goes through `uploadDownloadLink` | — | SinaLite proof hosting; B2 signed links | various |

Local-state patching after actions (`patchOrder`, `P:617-620`) keeps the list and the panel in step without a refetch. The redesign has to keep this optimistic sync, or refetch.

## 10. OrderShippingSection (`components/admin/OrderShippingSection.js`)

- Shown only for paid orders that aren't pickups (`P:1633`; the component also returns null for pickups, `:135`).
- Header "Shipping", with a pill: "eShipper", "Huuneh · local courier" or "Manual tracking & link" (`:27-31,156-159`).
- **Reason line** (`reasonText`, `:36-46`):
  - override: "You chose this (automatic would be X)";
  - supplier: "SinaLite ships this order from its warehouse…";
  - unavailable: "eShipper details couldn't load…";
  - eshipper_paid: "The customer paid an eShipper rate at checkout.";
  - local: "Inside the local courier's area, so Huuneh delivers it.";
  - outside_local: "…ships with eShipper."
- Loading shows "Loading shipping…". If the GET fails and nothing loaded before, the section falls back to manual tracking (`:130-137`).
- The **EshipperShipmentCard** is always mounted (embedded, compact). It loads the shipping type and shows any earlier label so it can be cancelled (`:164-167`).
- **"Booked it on eShipper's site? Link it"** (`LinkHandMade`, `:83-114`): shown when type = eshipper and there is no active label. The admin types the eShipper order number (digits only) and clicks Link, which calls `POST /api/admin/orders/eshipper-shipment {action:"link", eshipperOrderId, confirmNoReference}`. If eShipper's record has no reference, the server returns `canConfirm`, and a "Yes, it's this order's shipment: link it" button appears. The link is read only at eShipper; the order moves to Shipped and the page asks about the email.
- **Warning** when the type is not eshipper but an eShipper label is still active: "Cancel it there if it isn't being used." (`:171-173`).
- **Huuneh**: note "Book the delivery with Huuneh, then type its tracking…" (`HUUNEH_API=false`), and ManualTracking with the carrier preset to "Huuneh" (`:175-180`).
- **Manual**: ManualTracking (`:181`).
- ManualTracking (`:49-80`) uses ShipmentFields. **"Save details"** saves and then asks about the email; **"Save & notify customer"** saves and goes straight to the preview. Both call `POST update-tracking`. Messages: "Saved: the order is now Shipped (on this computer only…)". Help text: "Saving a tracking number or link marks the order Shipped. You see the email before anything is sent."
- **"Change shipping type"** (`:183-202`) opens a "Ship with" select: "Automatic (<auto label>)" plus eShipper, Huuneh, Manual. Save calls `POST /api/admin/orders/eshipper-shipment {action:"set-type", type:""|eshipper|huuneh|manual}`. The choice is saved for every split part that shares the label, as an admin-only record; it is local-only on this computer ("Shipping type saved (on this computer only)"). Saving remounts the card. Cancel is also offered.

## 11. OrderPricingBreakdown (`components/admin/OrderPricingBreakdown.js`). Staff only, never shown to customers or on the work sheet.

**Summary** (`:450-539`):
- **Charged** column, headed "This order (its share of the checkout)" for split parts:
  - Subtotal;
  - Discount (code);
  - Shipping (method), with "· apparel shipping (note)" or "· apparel share of the cart's shipping" on the APPAREL split part;
  - each tax line (`orderTaxLines`: GST/PST/RST/QST/HST per province);
  - "Total charged" or "This order total";
  - "Whole checkout paid" with SplitTag and `parentTotals.grandTotal`.
- **Payment** column:
  - Status Paid / Awaiting payment;
  - Method: "Test checkout (Stripe off)" for `mock_stripe`, else `paymentMethod`, else "Card via Stripe (test mode)" when the session starts with `cs_test_`;
  - "Paid on" (`paidAt` or `confirmedAt`);
  - Stripe session …last 14 characters, with the full id as tooltip;
  - Stripe payment intent …last 14;
  - **Shipping charged / spent (±diff)**, with `shippingSource` as tooltip;
  - **Profit (before tax)**: shown unless the profit route returned 403. The text is "Working it out…", "$x · y%", with " *" when costs are incomplete, or "Unavailable".
- Data: `GET /api/admin/orders/profit?orderId` (full admins only; reads the costs recorded at checkout or estimates them; read only). A 403 hides the profit row (`useAdminJson` `hidden`, `:84-102`).
- **"View full breakdown (costs, prices, profit, tax)"** button opens BreakdownModal.

**BreakdownModal** (`:355-446`):
- Rendered through a portal to `document.body`. **Escape closes it**, clicking the backdrop closes it, and body scrolling is locked while it is open.
- Header: "Order breakdown · staff only", `orderCode || id` · name, and SourceChips: "Costs: recorded at checkout (date)" or "estimated from today's costs", plus "Prices: …"; SplitTag.
- KPI tiles: Charged (before tax), Our costs, Profit, Margin, Total charged (with tax).
- **ShippingCompare**: "Shipping · charged vs spent". Shows Charged to customer, We spent (or Unknown), "Gain / loss on shipping", and "How we know what we spent".
- **Cost, price and profit table** (`:154-255`):
  - per line: name · qty · kind/method, then parts (Apparel blanks, DTF / Screen / Embroidery, Oversize, Setup (digitizing/screens), In-house garment+print, Paper & printing, Print job (supplier)), an Item total and notes;
  - Order block: Discount, Shipping (source), Card fee (note), and Total (before tax), marked "known costs only" when incomplete;
  - tax rows (base, federal + provincial parts) with "taxed in <province> (store pickup)", Total tax, and "Total charged to the customer".
  - A 403 shows "Costs and profit are for full admins only." Unknown costs are listed, followed by a margin footnote.
- **Whole checkout** section for split orders: Subtotal, Discount, Shipping, parent tax lines, Customer paid, "Split into: label (id12) + …".
- **Price breakdown** from `GET /api/admin/orders/charges?orderId` (sell prices only; checkout or estimate source):
  - per line: qty × unit (average), volume tier %, and parts from `CHARGE_PARTS` (rounding and priceChange are shown in amber; setupLabel and surchargeNote are included);
  - options, note;
  - **per-size table**: Size, Qty, Price/pc, Apparel/pc (+size upcharge), Printing/pc, Surcharge/pc, Line total;
  - subtotal and total differences.
- The Settings switch "Show cost & profit breakdown on orders" is applied on the server (eShipper `costsHidden` and `showCostProfit`).

**SplitTag** is exported and used in the list rows, the split box, the apparel list and the modal (`:46-59`).

## 12. EshipperShipmentCard (`components/admin/EshipperShipmentCard.js`). Embedded.

**Load:** `GET /api/admin/orders/eshipper-shipment?orderId` (`:385-405`). The response feeds:
- `onOverlay`: on this computer, the locally kept status and tracking are laid over the shown order (`P:623-629`);
- `onInfo`: the shipping type for the section.

Loading shows "Loading eShipper shipment…"; an error shows "eShipper shipment" with the error. When the order is not eligible and has no active label, embedded mode shows nothing (`:432-438`).

**Auto delivery check:** when `trackingDue` (a real label not checked for 2 hours), opening the order fires `POST {action:"check-tracking", auto:true}` once. This is read only at eShipper. If it reports delivered, the order moves to Delivered (shown under Completed), a message appears and the page updates (`:414-428`). **This is the only automatic network call on the page.** The server also checks delivery daily and billing at 3, 7, 14, 30 and 60 days.

**Header:** "eShipper shipment" with a **LIVE LABELS / TEST MODE** badge (`data.liveLabels`, from Settings → Integrations, "Live eShipper labels", OFF by default) (`:592-597`).

**Mixed-cart notes:**
- "one label covers every part… kept on <labelOrderCode>" (`sharedWith`);
- "the boxes below include every part you ship yourself (labels)".

**Before a label exists** (`:610-743`):
- "Customer paid $X for shipping · <name> (eShipper rate, N days)", or "(not an eShipper rate: pick a service below)".
- "To:" the ship-to address.
- **Boxes table**, editable: Count (1-32), L, W, H in inches (1-108, step 0.1) and lb each (0.1-150). There is a remove-row button (disabled when only one row is left), **"Add a box size"** (default 12×9×9 in, 10 lb) and the note "Weights go to eShipper rounded up to whole pounds."
- **Delivery address** radio, Residential (default) or Business. Changing it re-checks prices immediately if prices are shown.
- **Insurance** radio: No insurance, eShipper insurance or Carrier insurance, with "Value to insure (CAD, whole shipment)" (1-25000). Changing the type re-checks prices; typing a value clears them.
- **Pickup**: Date, Ready at, Closes at, Location (select from `limits.locations`, default FrontDoor) and Instructions (max length from `limits.maxInstructions`, default 200). The contact is "Apex Workwear, store phone".
- Notes:
  - "Live eShipper labels is off… only makes a test record";
  - "No eShipper login is set… prices can't be checked" (`!configured`);
  - `shipToProblem`, which blocks the buttons.
- **Any edit to boxes, pickup or insurance clears the prices** (`edited()`, `:442`).
- **"Check live prices"** (or "Check prices again") calls `POST {action:"preview", boxes, pickup, residential, insurance}`. This is eShipper quote `/api/v2/quote`, read only, eShipper's price with no markup, with a signed quoteToken valid for 15 minutes.
- **Service picker** radio list: name, transit days, a "customer paid for this" tag, the price or "price not checked", and the price with tax. When the paid service isn't offered any more, a note says the cheapest is selected.
- **Profit line**: "Customer paid $X · this label costs you $Y · $Z left over / short". Hidden when `showCostProfit===false`.
- **"Generate Label"** opens the ConfirmDialog.

**ConfirmDialog** (`:311-353`). Clicking the backdrop closes it when it isn't busy.
- LIVE: "Create a real shipping label?…eShipper will charge your account ($), and books a pickup on <date/time>". It adds "price re-checked; if moved >1% nothing is made", and when local: "the shipment is still real and billed; only its record stays on this computer".
- TEST: "nothing is sent…".
- It shows Delivery address and Insurance "(as priced)", any quote error, and a "**Exactly what will be sent to eShipper**" `<details>` with the JSON request.
- Buttons: Back, and **"Create label and book pickup"** (red, live) or "Make test label".

**Create** calls `POST {action:"create", boxes, pickup, residential, insurance, serviceId, quoteToken, expectLive}`.
- A 409 `reviewAgain` (price moved, service gone, boxes changed, live switch flipped) closes the dialog and asks for a new price check.
- A real label moves the order to Shipped and saves its tracking. The page then asks whether to email the customer (`P:632-641`).
- A test label leaves the status unchanged.

**After a label exists** (`ShipmentDetails`, `:168-259`):
- A test-mode banner.
- Carrier · service · eShipper order number; tracking numbers per package; a "Track" link.
- **DeliveryLine**: "Delivery: <stage> · last event (time) · checked …" and **"Check delivery now"** (`check-tracking`).
- Pickup confirmation, or "no confirmation number…", plus the requested pickup window.
- Charged/Price; Delivery address Residential/Business; Insurance.
- **BillingDetails** (real labels only, `:93-166`):
  - Not checked yet, Not found, or Not invoiced;
  - "Charged at creation $A → billed $B (±adjustment)… both before tax (basis)";
  - "Check this invoice by hand" with reasons and the difference if tax was included;
  - "invoices missing since";
  - adjustment lines (name, amount, reason, invoice #);
  - "Invoice lines (as eShipper sent them)" `<details>`;
  - billing-history changes;
  - when costs are hidden, only the status plus "Amounts hidden (Settings → Show cost & profit breakdown on orders)";
  - last-error line;
  - **"Check for adjustments"** (`check-billing`, read only, at most once every 5 minutes).
- Boxes summary, and "Made <date> by <admin> · message".
- **"View label"**, which opens a tab on the click, fetches the label through `adminFetch` and loads it as a blob, and **"Download"** (`GET /api/admin/orders/eshipper-shipment/label?orderId&shipment[&download=1]`; PDF/PNG inline, ZPL downloaded). Both appear only when not in test mode.
- **"Cancel shipment"** (or "Remove test shipment") asks to confirm, then calls `POST {action:"cancel"}`. A real label is cancelled at eShipper, and the status goes back (e.g. "The order is back to 'processing'"). The page clears that tracking on every part that showed it (`P:644-654`).

**Outcome unknown** state (`:187-217`):
- Warning text.
- "Found it in eShipper? Link it here": the eShipper order number and **"Link shipment"** (`action:"link"`).
- **"I checked eShipper: clear this attempt"** (cancel, with a confirm).

**Other parts of the card:**
- "Cancelled (n)" `<details>` history: test or eShipper, id, tracking, made and cancelled times, and who cancelled (`:749-758`).
- "On this computer: shipment records are saved here only (the live order is not changed)." (`data.local`).
- Server-side concurrency lock (`withLock`). The shipping type override and shipment records are stored by `lib/eshipper-shipments-store.js`, in a local file on this computer.

## 13. ApparelOrdersList (`?type=apparel`; `components/admin/ApparelOrdersList.js`)

- Gets `paidOrders` from the page, so there is a single Firestore read (`P:822-823`).
- Tabs: Active, Completed, All, each with a count (closed = completed, delivered or cancelled) (`:54-75`). Tabs are local state, not in the URL.
- **Search** ("Search code, customer, garment…") matches the AWM code, id, name, email, phone and garment summary (`:52-53,76-86`).
- Columns:
  - Order: `orderCodeOf` (AWM-…), date, SplitTag;
  - Customer: name and email;
  - Garments: total pcs and a summary with tooltip;
  - Delivery: Pickup or the shipping method, plus "Blanks ordered" or "Blanks ordered (by hand)" (with tooltip);
  - Status: `ApparelStatusPill`;
  - **View**, a Link to `/admin/orders/apparel/<id>`.
- Sorted newest first.
- `GET /api/admin/apparel-orders/blanks-ordered` returns the "Blanks Ordered" marks kept on this computer, which are overlaid on the rows. If it fails: "Could not read the Blanks Ordered marks saved on this computer…" (`:42-49,73`).
- States: loading ("Loading orders…"); empty: "No apparel orders match your search.", "No active apparel orders." or "No apparel orders here yet."

## 14. Loading, empty, error and permission states (all)

- Suspense fallback "Loading order dashboard..."; the layout's "Verifying Apex Administrator Permissions..." screen; "Access Denied"; the staff redirect.
- List loading and empty (§6). Per-collection fetch errors go to the console only, with no visible message (`P:544,555`), and the list may show partial data.
- Recovery promos loading, error and none (§8.2). Shipping-method loading and error (§8.4). Upload progress, error and cancel (§7.10).
- Profit: "Working it out…", "Unavailable", hidden on 403. Breakdown: "Working out the costs…", "Costs and profit are for full admins only.", the route error, "Loading…".
- eShipper: loading, error, not eligible (null), no login, test mode, ship-to problem, quote error, outcome unknown, last look-up failed.
- OrderShippingSection: "Loading shipping…", and the fallback to manual on a load error.
- NotifyCustomerDialog: "Building the email…", error box, no recipient (Send disabled), and the local / mock / sent results.
- Busy labels: "Submitting...", "Deleting...", "Delivering...", "Uploading...", spinners on Approve and Save.

## 15. Keyboard, auto-refresh, local preview

- Keyboard:
  - **Escape** closes the BreakdownModal (`OrderPricingBreakdown.js:357-363`);
  - Escape also closes the admin nav drawer (layout);
  - nothing else on this page has a shortcut;
  - dialogs don't trap focus.
- Auto-refresh: none on the page. The only automatic call is the eShipper delivery check when an order opens (§12).
- Local behaviours (easy to break):
  - `NEXT_PUBLIC_APEX_LOCAL_PREVIEW==="1"`: status-button changes are **not** written to Firestore, and the "ask" text adds "(local preview: live order not changed)" (`P:42-43,587-604`);
  - in `next dev` (not preview), status changes and In-House **do write LIVE**;
  - emails are never sent under `APEX_LOCAL_PREVIEW=1` (logged only; the dialog shows "Local preview: the email was not sent"); with no Resend key they are mocked;
  - **Careful: in `next dev` the server does send real emails.** The page warns about this in the tracking and label prompts ("Careful: Send still emails the real customer from here", `P:168,640`);
  - tracking, eShipper shipments, shipping type and Blanks Ordered go to local files on this computer (`d.local`), and the UI says "(on this computer only)";
  - the recovery-email stamp is skipped only under `APEX_LOCAL_PREVIEW`;
  - SinaLite submit, proof approve, update-artwork, update-shipping and delete-abandoned have **no local guard**: they write the live order (and SinaLite submit places a real SinaLite order) from any environment. This matches the "read-only against live" project rule only if those buttons aren't pressed locally.

## 16. Easy to lose in a rewrite

1. The `?order=<id>` deep link, with pushState and popstate Back handling, the **apparel redirect** to `/admin/orders/apparel/<id>`, and the rule that the opened order shows even when it belongs under another tab (`P:63-87,569-573,738-739`).
2. **Old tab aliases** (`proofs`→`sinalite`, `all`/`unsubmitted`→`pending`) and `days=N` on Abandoned. Dashboard links depend on them.
3. **Missing-artwork confirm** on SinaLite submit (409 `artwork_missing` → confirm → `allowMissingArtwork:true`) (`P:450-455`).
4. The **SinaLite-eligibility rule** that decides whether Dispatch Options and Change Shipping Method appear (`P:695-702`), and the In-House write of five fields.
5. **Proof URL fallback chain** (six fields, order level then item level) and the per-item "Inspect Item Digital Proof" link.
6. **"Shipped" opens ShipmentDetailsDialog**, but pickups go straight to the email ask (`P:593-596`).
7. **Every customer email goes ask → preview (server-built, sandboxed iframe, HTML/text toggle) → send**. Nothing sends without a preview.
8. The **change-shipping flow never changes the customer's total**: it records `originalShippingCharged`, `actualShippingCost` and `adminShippingExpense`, and shows Store Expense / Saved / Exact Match. `editAddress` is sent although there are no inputs for it.
9. **Admin-only cost data**: the Profit row, Shipping charged/spent, the full breakdown modal (cost/price/profit, per-size table), the eShipper "left over/short" line and BillingDetails. Each is hidden on 403 or when the Settings switch is off.
10. **eShipper safety**: TEST MODE / LIVE badge, prices cleared on any edit, Residential default with automatic re-price, signed quote token, the "Exactly what will be sent to eShipper" JSON, the red live confirm, Outcome unknown → link or clear, cancelled history, the label opened through an authenticated blob.
11. **Split-cart behaviour**: SplitTag, sibling buttons (an apparel sibling opens in this panel), the parent total, one shared label and tracking across parts, tracking cleared on every part when a label is cancelled (`P:648-653`), and the apparel surcharge and `shippingPaidOn` notes.
12. **Recovery email** offers only real promo codes (customer-specific, expiry shown), defaults to the customer's-language subject, and has an optional admin note.
13. **Artwork tools per item**: add (front, back, side_N), replace per file, remove per file, the "(Admin)" and "Modified by Admin" badges, preflight warnings with issue text, the upload progress bar with Cancel, and the B2 `admin` purpose.
14. **Apparel mockup renderer** with X/Y placement percentages and the signed "Download Raw <SIDE> Logo".
15. **Stripe pay-link** open and copy on abandoned checkouts, and the "Recovery email sent on…" stamp.
16. The **cross-kind chip** ("N open apparel orders → Apparel Orders") and the tab counts.
17. Phone layout through `data-label` cells and the `.orders-page-mode` CSS.

## 17. Counts

- Pages and views: 1 route (`/admin/orders`) with 3 views (Print, Apparel list, Abandoned) and 1 detail panel (the `?order=` view). Inner components: AdminApparelMockupRender; 6 imported admin components plus UploadProgress.
- Tabs: 4 print tabs, 3 apparel tabs, the 2 Email/Plain text preview tabs. 0 tabs on Abandoned.
- Modals and dialogs: 7. They are the custom email, recovery, NotifyCustomer, ShipmentDetails, BreakdownModal and eShipper Confirm dialogs, plus the inline change-shipping sheet. There are also 6 native confirm prompts.
- Distinct actions and buttons: about 60. On the page there are about 30, among them 9 status buttons. OrderShippingSection has about 8 and the eShipper card about 20. The rest are in the modals.
- Editable inputs and settings:
  - the shipping-method radio;
  - custom email subject and body;
  - recovery template, promo, subject and note;
  - three artwork file inputs;
  - carrier, tracking number and URL;
  - shipping-type select;
  - eShipper boxes (5 fields per row), Residential/Business, insurance type and value, pickup (5 fields), service radio;
  - the eShipper order number to link.
- API routes used: 16. They are `orders/send-recovery-email` (GET and POST), `delete-abandoned`, `submit-sinalite`, `approve-proof`, `send-email`, `update-tracking`, `shipping-methods`, `update-shipping`, `update-artwork`, `profit`, `charges`, `eshipper-shipment` (GET and 7 POST actions), `eshipper-shipment/label`, `apparel-orders/blanks-ordered`, and `upload/start|complete|abort`.
