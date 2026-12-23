# Feature inventory: Apparel Orders, S&S ordering, eShipper shipping, print sheets, S&S Catalog

This is the list of what the redesign has to keep. Each item gives its source as `file:line`. Paths are relative to the repo root. "WRITES LIVE" means the action changes production Firestore or an outside service. "LOCAL-ONLY" means that on this computer the write goes to a `.data/*.json` file and the live order stays as it is.

Short names used below:
- `P` = `app/[lang]/(site)/admin/orders/apparel/[id]/page.js`
- `L` = `components/admin/ApparelOrdersList.js`
- `AA` = `components/admin/ApparelOrderActions.js`
- `SD` = `components/admin/ApparelStatusDialog.js`
- `EF` = `components/admin/EmailFlow.js`
- `OSS` = `components/admin/OrderShippingSection.js`
- `ESC` = `components/admin/EshipperShipmentCard.js`
- `OPB` = `components/admin/OrderPricingBreakdown.js`
- `SBM` = `components/admin/SsBlankOrderModal.js`
- `WS` = `app/[lang]/(site)/print/apparel-orders/[id]/page.js`
- `LB` = `app/[lang]/(site)/print/apparel-orders/[id]/label/page.js`
- `SS` = `app/[lang]/(site)/admin/apparel/ss/page.js`
- `SAP` = `components/admin/SsAdminParts.js`
- `SI` = `components/admin/SsInvoices.js`
- `DS` = `components/admin/DecorationSettings.js`
- `OM` = `app/[lang]/(site)/admin/orders/page.js` (the Order Manager that hosts the Apparel list)

---

## 0. Access model (applies to every page here)

- **Admin layout guard** (`app/[lang]/(site)/admin/layout.js:38-49,108-125`). The admin UI opens only for an admin (`useAuth().isAdmin`). Limited staff (`staff` claim) are sent to `areaHome()` unless the path is in their area. The only area is `merchant` → `/admin/merchant` (`lib/admin-areas.js:8-16`). **No apparel or S&S page is open to limited staff.** The sidebar also filters items by area (`layout.js:204`).
- **Server gate.** Every API in scope calls `requireAdmin` (`lib/admin-auth.js:63`). That needs a Bearer ID token with custom claim `admin: true`, **or** `users/{uid}.role === "admin"` (`admin-auth.js:39-44`). The token is checked with `checkRevoked=true` (`:34`). None of these routes use `requireAccess`, so staff are always refused (403).
- **The client uses `adminFetch`** (`lib/admin-fetch.js`), which adds the ID token. Plain `<a href>` links to the APIs would fail. This is why label and invoice PDFs are fetched as blobs (`ESC:60-82`, `SI:366-389`).
- **The apparel order page reads Firestore directly from the browser**: `getDoc(doc(db,"orders",id))` (`P:191`). This depends on `firestore.rules` allowing admins to read `orders`. The Order Manager list also reads `orders` and `pendingOrders` straight from the client (`OM:618,628`).
- **The print pages (`/print/apparel-orders/...`) are outside the admin layout.** They have no layout guard. They are protected only because their data APIs call `requireAdmin` (`WS:25`, `LB:272`). A non-admin sees the API error text.
- **The sidebar has two entries pointing here**: "Apparel Orders" → `/admin/orders?type=apparel` and "S&S Catalog" → `/admin/apparel/ss` (`layout.js:173,182`). `AdminNavList.js:60` keeps "Apparel Orders" highlighted on `/admin/orders/apparel/*`. `AdminNavList.js:18` handles the active state of the S&S/apparel sub-paths.

---

## 1. Apparel Orders list: `/admin/orders?type=apparel`

**Files.** Host page `OM`. List component `L`.

**Who can open it.** Admin only (section 0).

**Routing and query string**
- `?type=apparel` picks the apparel view (`OM:51,55`). `?type=print` gives Print Orders. `?type=all&tab=abandoned` gives Abandoned Checkouts.
- `?order=<id>`: if that order is apparel, the page `router.replace`s to `/admin/orders/apparel/<id>` (`OM:646-649`). This is how dashboard and Print Orders deep links reach an apparel order.
- Header link "N open print orders → Print Orders" switches views (`OM:817-825`). The count rules are at `OM:789-791`.
- Title "Apparel Orders" and its description (`OM:792,813-814`).

**Data**
- All `orders` and `pendingOrders` are read in the browser (`OM:618,628`) and sorted newest first (`OM:640-643`).
- Filters: `inView` (kind is apparel, via `lib/order-splitter.js orderKind`, `OM:766-769`) and `isPaidOrder` (`OM:760-764`). Only `paidOrders` go to `L` (`OM:829`).
- On mount the list fetches `GET /api/admin/apparel-orders/blanks-ordered` (`L:42-49`). This gives the local "Blanks Ordered" overlay, which `withBlanksOverlay` lays over each order (`L:51`).

**Tabs** (`L:57-75`)
- **Active**: status is not closed. Closed means `delivered`, `completed` or `cancelled` (`lib/apparel-orders.js:108-111`).
- **Completed**: closed orders.
- **All**.
- Each tab shows its count in brackets (`L:54,67`).
- There is no `?tab=` param here. The tab is local state that starts at "active" (`L:37`).

**Search** (`L:76-86`)
- Free text. It matches code, Firestore id, customer name, email, phone and the garment summary, case-insensitive (`L:52-53`).
- There is no pagination and no sort control. The sort is fixed: newest first by `orderCreatedIso` (`L:51`).

**Table columns** (`L:98-139`)
- **Order**: the AWM code (`orderCodeOf`), placed date, and `SplitTag` ("With Apparel" / "With Print") for split orders (`L:112-116`, `OPB:46-59`).
- **Customer**: name and email (`customerOf`).
- **Garments**: total pieces and a summary line "name · colour, …" with a full-text tooltip (`L:121-124`).
- **Delivery**: Pickup or the shipping method name (`order.shippingMethod || shippingAddress.ShipMethod`). Under it, a green "Blanks ordered" badge, with " (by hand)" for a manual mark and a tooltip saying which kind (`L:125-130`).
- **Status**: `ApparelStatusPill` (`L:131`, `components/admin/ApparelStatusPill.js`). Its tooltip is the raw status id.
- **View** button → `/admin/orders/apparel/<id>` (`L:133-135`).

**States**
- Loading: spinner, "Loading orders…" (`L:89-90`).
- Empty: three different messages, for a search, the Active tab, or other tabs (`L:91-95`).
- Overlay read failed: a red notice that a local Blanks Ordered mark may not show, and that sending blanks is still refused (`L:73`).

---

## 2. Apparel order detail: `/admin/orders/apparel/[id]`

**File.** `P`. A client page using `useParams`, with `id` URL-decoded (`P:162-163`).

**Who can open it.** Admin only. The order is read with the client Firestore SDK.

**Load** (`P:182-200`)
- In parallel: the Firestore order doc, plus `GET /api/admin/apparel-orders/blanks-ordered` (the local overlay).
- The order shown is built as `withEshipOverlay(withBlanksOverlay(order, local), eshipOverlay)`. `withEshipOverlay` (`P:450-456`) lays over the local eShipper status, tracking and status-history entries that `ESC` returns as `orderOverlay`.
- `reloadKey` refetches everything after most actions (`P:170`).

**States** (`P:208-215`)
- Loading: "Loading order…".
- Missing: "Order not found."
- Error: "Could not load this order."
- Each of these shows a "← Apparel Orders" link (to `/admin/orders?type=apparel`).
- Overlay read failure: a red notice (`P:300`).
- `blanksMsg`: an amber line used for local-only notices and undo errors (`P:299`).

### 2.1 Header (`P:243-300`)
- **Back link** "← Apparel Orders" → `/admin/orders?type=apparel` (`P:243-245`).
- **Order code + edit (`OrderCodeEditor`, `AA:169-214`)**
  - Shows the AWM code as the H1, with a pencil button "Change order number".
  - Edit mode has an autofocused input (`Enter` = save, `Escape` = cancel), Save and Cancel (`AA:200-205`).
  - Help text: "Use the number from the Apex Suite mockup…". If live S&S orders exist, an amber warning says "Blanks already ordered from S&S keep their old PO number" (`AA:174,207-210`).
  - Save → **`POST /api/admin/apparel-orders/[id]/code` `{code}`** (`AA:179`). The route (`app/api/admin/apparel-orders/[id]/code/route.js`):
    - checks the format with `normalizeOrderCode` (error text at `:22`);
    - refuses a code that another checkout already uses (409, `:34-36`);
    - updates `orderCode`, `previousOrderCodes` (arrayUnion), `orderCodeChangedAt` and `orderCodeChangedBy` on **every split part of the checkout** (`:38-48`).
    - **WRITES LIVE except when `APEX_LOCAL_PREVIEW=1`** (`isLocalPreview`, `:50-51`). Under plain `next dev` this route does write the live order (see section 9).
  - The `key={code}` remounts the editor after a change (`P:251`).
- **Status pill** and **SplitTag** (`P:252-253`).
- **Sub-line**: "Placed <date> · N garments · Firestore id <id>". If `previousOrderCodes` exists: " · was AWM-…, …" (`P:255-258`).
- **Buttons** (`P:260-297`)
  1. **Change status** → opens `ApparelStatusDialog` (section 2.6).
  2. **Email customer** → opens `EmailCustomerDialog` (section 2.7).
  3. **Print work sheet** → `<a target=_blank>` to `/print/apparel-orders/<id>` (section 3).
  4. **Print label** plus a **Boxes** number input (1–20). The link is `/print/apparel-orders/<id>/label?boxes=N` (section 4). The input keeps what was typed and is clamped to 1–20 on blur and in the link (`P:179-180,265-273`).
  5. **When blanks are already ordered** (`blanksOrderedVia(order)` is "manual" or "website"), the two S&S buttons are replaced by a green state chip:
     - "Blanks ordered — marked by hand on <date>", or
     - "Blanks ordered — sent to S&S on <submittedAt of last live S&S order>" (`P:274-286`).
     - **Undo** (manual marks only) asks `window.confirm(...)`, then calls **`POST /api/admin/apparel-orders/blanks-ordered {orderId, action:"undo"}`** (`P:230-239`).
  6. **When blanks are not yet ordered**:
     - **Blanks Ordered** → `BlanksOrderedDialog` (section 2.8).
     - **Send blank order to S&S** (primary) → `SsBlankOrderModal` (section 2.9). It is **disabled with a tooltip when the order has no S&S garments**. S&S garments are items with `supplier === "ss"` or a productId of `ss-<n>` (`P:224,292`).

### 2.2 Main column (`P:302-317`)
- **One card per garment** (`Garment`, `P:38-112`). The data comes from `garmentLines(order)` (`lib/apparel-orders.js`), with no prices. Each card shows:
  - name, "supplier · productId · fit", and quantity in pcs;
  - **mockup images per side** (the designed product, front/back/…), in up to 3 columns (`P:50-60`);
  - **Colour** with a swatch (`colorHex`);
  - **Print method**, plus print location and decoration note;
  - **Sizes**: a size/qty grid, or "No size breakdown on this line (N pcs)";
  - **Customer files**: name, side, and size in inches, each with a **Download** link (`<a download>` to `f.downloadUrl`, which forces a download, `P:100-104`). Empty: "No files uploaded on this line.";
  - **Customer notes** in a yellow box.
- **Empty**: "No apparel lines on this order." (`P:304-306`).
- **Pricing & payment** card → `OrderPricingBreakdown` (section 2.10).
- **All garments by size** roll-up card, shown only when there is more than one garment (`P:311-316`, `sizeRollUp`).

### 2.3 Side column
- **Customer**: name, a `mailto:` email link, and phone (`P:320-325`).
- **Delivery** (`P:327-352`)
  - Pickup or Shipping icon and method. The address: the line1 store text for a pickup, or the full ship address.
  - The **shipping class line** names the `shippingClassType` ("Apparel shipping class" / "Print (SinaLite) rate" / "Local next-day delivery" / "eShipper live rate"), plus `shippingClassId` and `shippingDeliveryDays` (`P:335-340`).
  - **Mixed-cart notes**:
    - `shippingPaidOn` together with `shippingApparel`: "the print shipping was charged on X. This apparel ships separately: <apparelShippingAdminNote>";
    - otherwise: "Ship with the same service" (`P:341-343`).
  - **The apparel surcharge share of the cart's shipping** (`shippingApparelSurcharge`), with two wordings (priced by address, or under $150) (`P:344-350`).
  - **Tracking** line: number and carrier (`P:351`).
- **Shipping section**: `OrderShippingSection`, **hidden for pickup orders** (`P:355-369`). See section 2.4.
- **"Shipped" notify flow from shipping**: `shippedNotify` → `NotifyCustomerDialog` (`P:370-378`).
  - Triggered by `onShipped` (a real eShipper label booked or linked) and by `onTrackingSaved` (manual or Huuneh tracking saved).
  - The question text changes with: booked vs saved, status changed to Shipped, and local mode ("Careful: Send still emails the real customer from here").
  - Preview and send both use **`POST /api/admin/apparel-orders/[id]/notify` `{status:"shipped", carrier, trackingNumber, trackingUrl, preview?}`**.
  - "Save & notify" opens straight on the preview (`startAt:"preview"`, `P:367`).
  - **Local tracking overlay**: when the save answer has `local`, the page lays the saved tracking fields and the new history entry over the order instead of reloading (`P:360-366`).
- **Blank orders (S&S)** card (`P:381-407`)
  - The manual mark: "Ordered outside the website (marked by hand)", the date, who marked it, and the note.
  - Each S&S order record (`order.ssOrders`, or legacy `order.ssOrder`) shows:
    - PO number;
    - **TEST / LIVE** tag;
    - garments → customer or shop;
    - S&S order numbers and submitted date;
    - "One S&S order with <codes>" (`combinedWith`);
    - "Repeat of <codes>" (`repeatOf`);
    - "Added:" extra lines (style, colour, size, ×qty, from code or by hand);
    - Notes.
  - Empty: "None sent yet."
- **Status history** (`P:409-419`)
  - Newest first (`statusHistory` reversed).
  - Each entry: a pill, who (`by`), and an email state: green "emailed", red "email failed" (the `emailError` text is the tooltip), or grey "not emailed". Plus the time.
  - Empty: "Current: <label>. No changes recorded here yet."
- **Same checkout** card, for split orders only: each `splitParts` label and id, with "(this order)" on the current one (`P:421-428`).
- **Responsive**: a single column under 900px (`P:432`).

### 2.4 Shipping section (`OSS`, also used in the Print Orders panel `OM:9`)
- **The header pill** shows the shipping type: eShipper / Huuneh · local courier / Manual tracking & link (`OSS:227-231,356-359`).
- **Reason line** (`OSS:236-246`). The reasons are `override` (shows the automatic choice), `supplier` (SinaLite ships it), `unavailable`, `eshipper_paid`, `local` and `outside_local`.
- Loading: "Loading shipping…" (`OSS:361`).
- **`EshipperShipmentCard` is always mounted** (embedded, compact). It loads the shipping info for the section through `onInfo` and shows any existing label so it can be cancelled (`OSS:363-367`).
- **Fallback when loading fails**: if nothing has loaded, the section switches to manual tracking. If info was already shown, it is kept (`OSS:328-337`).
- **"Booked it on eShipper's site? Link that eShipper order"** (`LinkHandMade`, `OSS:283-314`).
  - Shown only for the eShipper type with no active label.
  - Takes a digits-only input.
  - Link → **`POST /api/admin/orders/eshipper-shipment {action:"link", eshipperOrderId, confirmNoReference}`**.
  - If the server answers `canConfirm`, a second button appears: "Yes, it's this order's shipment: link it" (confirmNoReference=true).
  - On success the order moves to Shipped and the notify flow starts.
- **Warning** when the type is not eShipper but an eShipper label is still active (`OSS:371-373`).
- **Huuneh type** (`OSS:375-380`): help text ("Book the delivery with Huuneh…", shown while `huunehApi` is false) and `ManualTracking` with the carrier preset to "Huuneh".
- **Manual type**: `ManualTracking` (`OSS:381`).
- **`ManualTracking`** (`OSS:249-280`): the `ShipmentFields` plus two buttons.
  - **Save details** and **Save & notify customer**. The second needs a number or a URL.
  - Both call **`POST /api/admin/orders/update-tracking {orderId, carrier, trackingNumber, trackingUrl, notifyCustomer:false}`**.
  - The message says whether the order "is now Shipped", and adds "(on this computer only…)" when local.
  - The form remounts when saved tracking arrives (its key includes `savedTracking`, `OSS:332,378,381`).
- **Change shipping type** (`OSS:383-402`)
  - A link opens a select: "Automatic (<auto>)" or eShipper / Huuneh / Manual. Save and Cancel.
  - Save → **`POST /api/admin/orders/eshipper-shipment {action:"set-type", type}`** (`OSS:342-352`). The record is admin-only (`orderShipments`). LOCAL-ONLY on this computer.
  - The card remounts after saving (`cardKey`).

### 2.5 eShipper shipment card (`ESC`)
- **Load**: **`GET /api/admin/orders/eshipper-shipment?orderId=`** (`ESC:385-405`; route `eshipper-shipment/route.js:117-174`).
  - Returns eligibility, shipping type, paid shipping, ship-to, the default boxes (from `cartPackages`), pickup defaults, the shipments, `liveLabels`, `configured`, `local`, limits and `orderOverlay`.
  - Records live in the admin-only collection `orderShipments/<orderId>`. Older ones are on `orders/<id>.eshipperShipments` (`lib/eshipper-shipments-store.js:1-20`).
- **Not eligible and no active label**: nothing shows when embedded or for a pickup. Otherwise a one-line note (`ESC:435-438`).
- **Header**: "eShipper shipment" with a **LIVE LABELS** (red) or **TEST MODE** (yellow) chip (`ESC:592-597`).
- **Mixed-cart notes**:
  - `sharedWith`: the label is kept on another part's code (`ESC:599-603`);
  - otherwise "the boxes below include every part you ship yourself (labels)" (`ESC:604-606`).
- **Before a label**, the card shows:
  - **"Customer paid $X for shipping · <name>"**, and "(eShipper rate, N days)" or "(not an eShipper rate: pick a service below)" (`ESC:611-615`);
  - **To:** name, company and address (`ESC:616-618`);
  - **Boxes editor**. Each row: Count (1–32), L, W, H (1–108 in) and lb each (0.1–150). Remove a row (the last row stays). "**Add a box size**" adds 12×9×9 in, 10 lb. Note: "Weights go to eShipper rounded up to whole pounds" (`ESC:621-640`);
  - **Delivery address** toggle: **Residential** (default) / **Business**. Changing it re-checks the prices straight away if prices are showing (`ESC:495-501,642-653`);
  - **Insurance** toggle: **No insurance** (default) / **eShipper insurance** / **Carrier insurance**, plus a "Value to insure (CAD, whole shipment)" input (1–25000). Changing the type re-checks the prices. Changing the value only clears them (`ESC:503-513,655-671`);
  - **Pickup**: Date, Ready at, Closes at, Location (select from `limits.locations`, default FrontDoor) and Instructions (max `limits.maxInstructions`, default 200) (`ESC:673-690`);
  - **Notices**: live labels off (Settings → Integrations); "No eShipper login is set"; ship-to problem (`ESC:692-694`).
- **Any edit to the boxes or pickup clears the prices** (`edited()`, `ESC:442-444`).
- **Check live prices / Check prices again** → **`POST … {action:"preview", boxes, pickup, residential, insurance}`** (`ESC:450-464,734-736`).
  - This is a read-only eShipper quote.
  - The service list is a radio group. Each row shows name, transit days, price (eShipper's price to the shop, no markup), the price with tax, and the badge **"customer paid for this"**.
  - The customer's service is pre-selected. If it is no longer offered: an amber notice and the cheapest is selected (`ESC:696-731`).
  - **The margin line**: "Customer paid $X · this label costs you $Y · $Z left over / more than the customer paid" (`ESC:725-729`). It shows when `showCostProfit !== false`, which the server always sets to true now (`route.js:107,169`).
- **Generate Label** → `ConfirmDialog` (`ESC:311-353`). Backdrop click closes it unless busy.
  - **Live**: red box ("creates a real <service> shipment, eShipper will charge your account (price), books a pickup on <date/time>", and the price is re-checked with a 1% move limit). A local note says the shipment is still real and billed.
  - **Test**: yellow box ("nothing is sent…").
  - It also shows the residential/business choice and insurance "(as priced)", any quote error, and a collapsible "**Exactly what will be sent to eShipper**" with the request JSON.
  - Buttons: Back, and "**Create label and book pickup**" (red) or "**Make test label**".
  - Confirm → **`POST … {action:"create", boxes, pickup, residential, insurance, serviceId, quoteToken, expectLive}`** (`ESC:466-492`).
  - The server refuses with 409 `reviewAgain` if the signed quote does not match, the live switch flipped, the price moved more than 1%, or the service is gone (`route.js:268-309`). The card then clears the prices and shows the error.
  - **Live: a real eShipper shipment that is charged, plus a pickup booking.** It sets the order to Shipped and saves the tracking; the record is LOCAL-ONLY on this computer. **Test**: only a test record.
  - After a non-test label, `onShipped` asks whether to email the customer.
- **After a label** (`ShipmentDetails`, `ESC:168-259`)
  - Test banner; carrier · service; eShipper order number.
  - **Tracking numbers** (all packages) with a **Track** link.
  - **Delivery line**: stage, last event, "checked" time, and **Check delivery now** (`DeliveryLine`, `ESC:281-302`). It calls `POST … {action:"check-tracking"}`. If eShipper says delivered, the order is set to Delivered; no email is sent from this action, and the delivered email is sent by the server only off this computer (`ESC:270-278,531-548`).
  - **Pickup confirmation number**, or an amber "no confirmation number" warning, with the requested pickup window.
  - **Charged / Price**, residential/business, insurance.
  - **eShipper billing** panel (`BillingDetails`, `ESC:93-166`):
    - "Not checked yet" with the auto-check schedule (3, 7, 14, 30 and 60 days);
    - not found; not invoiced;
    - costs hidden (status only);
    - full view: "Charged at creation → billed", the ± adjustment, "both before tax", and a needs-review explanation with the tax-included difference;
    - "invoicesMissingAt" warning; adjustment reasons; collapsible "**Invoice lines (as eShipper sent them)**"; billed-amount history; last look-up error;
    - **Check for adjustments** → `POST … {action:"check-billing"}` (read-only, at most once per 5 minutes per label).
  - Box list, and "Made <date> by <who> · message".
  - **View label** (opens a new tab, which is opened on the click to avoid the popup blocker) and **Download**. Both use `GET /api/admin/orders/eshipper-shipment/label?orderId&shipment[&download=1]`, fetched as a blob. PDF and PNG show inline; ZPL and other formats download (`ESC:60-82,172-185,242-251`). They are hidden in test mode.
  - **Cancel shipment / Remove test shipment** asks `window.confirm` (the text differs for real, test and unknown), then calls `POST … {action:"cancel"}`. **A real cancel goes to eShipper.** The order status is moved back; the message names the status it returns to (`ESC:571-588`).
- **"Outcome unknown" state** (`ESC:187-217`)
  - A red explanation.
  - "**Found it in eShipper? Link it here**": an eShipper order number input, then **Link shipment** (`action:"link"`).
  - "**I checked eShipper: clear this attempt**" (`action:"cancel"`, which makes no eShipper call).
- **Cancelled history**: a collapsible "Cancelled (N)" list (`ESC:749-758`).
- **Local note**: "On this computer: shipment records are saved here only" (`ESC:747`).
- **Auto-polling**: when the card opens with `trackingDue` (a real label not checked in **2 hours**, `TRACKING_CHECK_HOURS`, `lib/eshipper-shipments.js:1412,1427`), it sends one `check-tracking {auto:true}` (`ESC:413-428`). There is also a daily server job (outside this scope).
- **Message line** shows success or error (`ESC:746`).

### 2.6 Change status dialog (`SD`)
- **Stages**: `pick` → (Shipped and not pickup: `shipment`) → `notify` (`SD:15,29`).
- **pick**: one pill per `APPAREL_STATUSES` entry (`lib/apparel-orders.js:59-73`): Received (`pending_apparel_fulfillment`), In production, Ready for pickup, Shipped, Delivered, Completed, Cancelled.
  - Help text explains the email step.
  - Errors show in a red box. Buttons: Cancel and **Save status**.
- Save → **`POST /api/admin/apparel-orders/[id]/status {status, notify:false}`** (`SD:26`).
  - The route (`[id]/status/route.js:39-60`) updates `status` and `updatedAt`, and arrayUnions a `statusHistory` entry `{status, at, by, notify, emailed, emailError?}`.
  - **WRITES LIVE except under `APEX_LOCAL_PREVIEW=1`** (`isLocalPreview`, `:39`).
  - The route also supports `preview:true` (returns the email) and `notify:true` (sends inline). The UI uses neither: it always notifies through `/notify`.
- **shipment** (Shipped, not pickup): `ShipmentDetailsDialog` (`EF:168-200`).
  - Carrier, number and URL.
  - **Skip for now**, or **Save details**, which calls **`POST /api/admin/orders/update-tracking`**.
- **notify**: `NotifyCustomerDialog`. The question says "Status updated to <pill> (with tracking details)", adds "(Local preview…)" when local, then "Do you want to email the customer that the order is <label>?".
  - Preview and send use **`POST /api/admin/apparel-orders/[id]/notify` `{status, carrier?, trackingNumber?, trackingUrl?, preview?}`**.
  - On send the route records `customerNotifiedOf` and a `statusHistory` entry `{notify:true, emailed:true}`. Production only (`isLocalMachine`, `[id]/notify/route.js:42-49`).
  - The email is built by `buildApparelStatusEmail` and is **French for French-locale orders** (`lib/apparel-orders.js:412`).

### 2.7 Email customer (`EmailCustomerDialog`, `AA:262-297`)
- Inputs:
  - **Subject**, which defaults to "About your Apex Workwear order <code>";
  - **Message** (a textarea). It is required: "Write a message first."
- **Preview email** → `NotifyCustomerDialog startAt="preview"`. Preview and send use **`POST /api/admin/orders/send-email {orderId, type:"custom", subject, message, preview?}`**.
  - The subject is capped at 200 characters and the message at 5000 (`send-email/route.js:37-39`).
  - For apparel orders the send arrayUnions `emailLog {subject, at, by, to}` on the order. Production only (`:50-59`).

### 2.8 Blanks Ordered dialog (`P:122-159`)
- Explains that it is for blanks ordered by phone or on the S&S site, and that the order is left out of the "combine" list.
- **Note (optional)**: max `MAX_BLANKS_NOTE` characters (200, per the route header). Autofocused; Enter saves.
- Backdrop click closes it unless busy. Buttons: Cancel and **Mark blanks ordered**.
- Save → **`POST /api/admin/apparel-orders/blanks-ordered {orderId, action:"mark", note}`** (`P:129`).
  - The route refuses with 409 if blanks were already sent through the website or already marked (`blanks-ordered/route.js:43-49`).
  - Production saves `orders/<id>.blanksOrdered {manual, at, by, note}`. **LOCAL-ONLY** on this computer: `.data/blanks-ordered-local.json` (`lib/blanks-ordered-store.js:1-15`).
  - The local answer shows "Saved on this computer only…" (`P:440`).

### 2.9 Send blank order to S&S (`SBM`, three steps: form → preview → done)
- **Open**: **`POST /api/admin/orders/submit-ss {orderId, preview:true, listUnsent:true}`** (`SBM:66-85`). It returns the available items, unsent orders, ship-to addresses, PO, `testOrder`, `closed`, `blanksOrdered` and `customerShipToAvailable`. All items start ticked.
- **Form** (`SBM:179-326`)
  - **Info line**: "Blank garments only…", the PO number, and in test mode "S&S creates and cancels it (turn on live orders in S&S Catalog → Settings)".
  - **Garments to order**: one checkbox per S&S line ("This order has no S&S garments" when there are none).
  - **Combine with other orders not sent yet**: a checkbox list of unsent orders (code · customer · pcs, garments), scrollable up to 220px. When any are ticked: "N orders in one S&S order. Combined orders ship to the shop." Combining forces shipping to the shop (`SBM:59`).
  - **Add to this S&S order**:
    - **Repeat a past order**: a code input (Enter adds) and **Add its garments**. This calls `POST /api/admin/orders/ss-extras {action:"pastOrder", code, orderId}` (read-only, `ss-extras/route.js:23-34`). A past order can be completed or already sent. Duplicates are refused. Each added past order shows code, customer, placed date, completed/cancelled, "blanks were ordered for it before", and problems (`SBM:112-127,219-236`).
    - **Add garments by hand**: a search (min 2 chars, Enter searches) calls `POST /api/admin/orders/ss-extras {action:"search", q}` against stored S&S products. Then Product, Colour and Size selects (sizes come from the colour), Qty 1–5000, and **Add** (`SBM:129-148,238-264`).
    - **Extras table**: an include checkbox, style, colour, size, an editable qty (red border when invalid), From ("<code> (repeat)" or "added by hand"), and remove (`SBM:268-284`).
  - **Deliver blanks to**: radios for **The shop** (with the shop address) and **The customer**. The customer option is disabled for pickup or no-address orders and when combining (`SBM:288-298`).
  - **Notes** textarea, "kept with this order; S&S orders have no notes field" (`SBM:300-303`).
  - **Warnings**:
    - the order is completed or cancelled (`options.closed`);
    - some garments are unticked, and they cannot be sent from this order later;
    - blanks were already ordered for this order (it can't be sent again; use Repeat on a new order) (`SBM:305-324`).
  - **Review summary** is disabled when busy, when nothing is selected, when extras are invalid, or when blanks are already ordered (`SBM:386`). It calls `submit-ss {preview:true, items, alsoOrderIds, shipTo, notes, extraLines}`.
- **Preview** (`SBM:328-369`)
  - Header **TEST order** or **LIVE order: S&S will ship and bill this**.
  - A table with: Orders (when combined), Added (extras), PO number, Ship to, Shipping, Billing, **Pay with**, and Notes. If no card is set, Pay with shows a red "Not set: choose a card in S&S Catalog → Settings".
  - Lines table (Style, Colour, Size, Qty, SKU, and "For" when combined or with extras).
  - "Fix before sending: …" problems; "S&S API credentials are not set".
  - **Back**, then **Send test order** / **Send to S&S**. Send is disabled while there are problems, no lines, no ship-to, or no S&S credentials.
- **Send**: `window.confirm("Send a TEST/LIVE order: PO …, N blank garments for … to the shop/customer?")`, then **`POST /api/admin/orders/submit-ss`** without preview (`SBM:94-110`).
  - **Calls S&S `placeSsOrder`** (`submit-ss/route.js:209`). It is a live order only when the S&S setting `liveOrders` is on; otherwise S&S gets `testOrder=true` (`:153`).
  - It saves `ssOrder`, `ssOrders` (arrayUnion) and `ssOrderNumbers` on **every included order**, but only when `ssStoreMode()==="firestore"` (`:258-265`). Locally nothing is saved: "Not saved to the order (local development…)" (`SBM:376`).
  - It refuses with 409 if blanks were already ordered, whether by the website or by hand (`:116-118`).
  - The PO is the order code. Combined POs are "AWM-a/AWM-b", or "AWM-a+N" when over 30 characters (`:17-18`). Combining is capped at `MAX_COMBINED` (`:105`).
- **Done**: "Test order sent to S&S." or "Blank order sent to S&S.", the PO, which orders it covers, and the S&S numbers. Done closes the modal and the page reloads.

### 2.10 Pricing & payment (`OPB`, also used in Print Orders `OM:8`)
- **Items list**: name, qty × unit, and line total (`OPB:464-477`).
- **"Charged" box** ("This order (its share of the checkout)" when split):
  - Subtotal; discount with the promo code; shipping with the method. For a split apparel part it adds "· apparel shipping (<note>)" or "apparel share of the cart's shipping";
  - **each tax line** (per province: GST, PST, HST, QST and so on, `lib/tax-display.js`);
  - total; and for split orders "Whole checkout paid" (`OPB:480-498`).
- **Payment box**:
  - status: Paid or Awaiting payment (`paymentStatus`, `payment_pending`, `isPendingCollection`);
  - method: test checkout, `paymentMethod`, or "Card via Stripe (test mode)" when the session id starts with `cs_test_`;
  - paid on;
  - **Stripe session / payment intent ids** (the last 14 characters, full id as a tooltip);
  - **Shipping charged / spent (± gain)**;
  - **Profit (before tax)** with margin %, and "*" when costs are incomplete (`OPB:500-528`).
- **Profit data**: **`GET /api/admin/orders/profit?orderId=`**, admin only. It holds supplier costs. On 403 the profit row is hidden (`OPB:84-102,459,520`).
- **View full breakdown (costs, prices, profit, tax)** button opens `BreakdownModal`, a portal (`OPB:355-446`). `Escape` or a backdrop click closes it, and body scroll is locked while open.
  - Header: "Order breakdown · staff only", code, customer, **source chips** (Costs: recorded at checkout or estimated from today's costs; Prices: the same), and SplitTag.
  - **KPI tiles**: Charged (before tax), Our costs, Profit, Margin, Total charged (with tax).
  - **Shipping · charged vs spent** panel with where the cost came from.
  - **Cost, price and profit table**. Per line and per part: blank garments, DTF/screen/embroidery, oversize, setup (digitizing/screens), in-house, print job. Then the item total, discount, shipping, **card fee**, and the total before tax. Then the **tax collected** lines with their base, the federal and provincial split, and "taxed in <province>"; and the total charged. Unknown costs are flagged (`OPB:154-255`).
  - **Whole checkout** for split orders (`OPB:420-432`).
  - **Price breakdown per item**: parts, options, volume-tier %, and a **per-size table** (price/pc, apparel/pc incl. size upcharge, printing/pc, surcharge/pc, line total), plus subtotal and rounding differences (`OPB:260-314`). Data: **`GET /api/admin/orders/charges?orderId=`**.
- **Never on the work sheet or label, and never shown to customers** (`OPB:3-12`).

---

## 3. Work sheet (print): `/print/apparel-orders/[id]`

**File.** `WS`. It is outside the admin layout.

**Data.** Only `GET /api/admin/apparel-orders/[id]/worksheet` (`WS:25`). The route builds `apparelWorkSheet(order)` and **refuses with 500 if any pricing field slips in** (`containsPricingFields`, `worksheet/route.js:20-25`).

**Layout**
- US Letter, 8.5×11 in, 0.4 in margins (`@page`, `WS:46-95`). The page is greyed on screen; print-colour-exact is set for images and the pickup bar.
- **No-print bar**: a **Print** button (`window.print()`) and the note "Staff copy… No prices or payment details" (`WS:97-100`).

**Content**
- Logo (`/Apex-Workwear-Logo-Horizontal.webp`); "Apparel work order"; **code**; placed date and status label.
- **Ordered and Due dates** with the turnaround (`lib/turnaround.js`).
- Total pcs and the per-size roll-up (`WS:103-123`).
- **Fulfilment bar**: "Customer picks up / STORE PICKUP" (an inverted black bar) or "Ship to customer / <method>", with the address (`WS:125-131`).
- **Customer**: name, phone and email (`WS:133-137`).
- **One block per garment**:
  - name, supplier · productId · fit, qty;
  - up to 2 mockups, larger when there is a single garment;
  - colour; print method / location; decoration note;
  - size table with a total;
  - artwork thumbnails (images only, via `inlinePreviewLink`) with name and size. Empty: "**Waiting for customer artwork**";
  - customer notes;
  - **tick boxes**: Blanks counted / Printed / QC / Packed (`WS:139-200`).
- **Internal notes** (`sheet.staffNotes`); a **Production notes** lined area; a **Printed by / Checked by / Date** signature row; and "Same checkout: …" for split orders (`WS:202-213`).

**States.** "Loading work sheet…", or the API error text (`WS:36-37`).

---

## 4. Package label (print): `/print/apparel-orders/[id]/label?boxes=N`

**File.** `LB`. It is outside the admin layout.

**Data.** Only `GET /api/admin/apparel-orders/[id]/label`.
- The route returns 404 "This order has no apparel to label." when there are no apparel lines.
- It **refuses with 500 if any pricing field slips in** (`label/route.js:21-28`).
- The payload has **no prices, payment, email, phone, street address, artwork, notes, PO numbers, supplier names, QR codes or barcodes** (`LB:3-7`).

**Query param.** `?boxes=N`, clamped 1–20 (`MAX_BOXES`). It prints N copies marked "Box i of N" (`LB:233,266,288`). `useSearchParams` sits inside `<Suspense>` (`LB:387-394`).

**Layout**
- 4×6 in thermal, no margin, pure black and white with one solid bar (`LB:292-334`).
- **Auto-fit** (`layoutLines`, `LB:239-260`): normal → compact → tiny text, then it continues onto extra labels. Continuation labels show "code · customer · continued (p of n)" and the footer reads "Continued on next label" / "Label p of n".
- **No-print bar**: "Print N labels" plus a note (`LB:336-341`).

**Content**
- From: name and line.
- **SHIP / PICK UP** bar with "Box i of N".
- Customer name (a smaller font when over 22 characters) and city/province only.
- **Code**; Ordered and Due date boxes.
- Item lines: name, qty, colour · decoration · locations, sizes.
- Footer: total pcs and turnaround (`LB:343-382`).

---

## 5. S&S Catalog: `/admin/apparel/ss`

**File.** `SS`. Sidebar entry under Apparel & Embroidery.

**Who can open it.** Admin only. All APIs are `requireAdmin` (`app/api/admin/ss/*`).

**Storage.** Collection `ss_products`; settings at `settings/ssactivewear`; credentials at `settings/ssactivewear_credentials` (`lib/ss-store.js:16-19`). `ssStoreMode()` is "local" (`.data/ss-local-store.json`) outside production or under `APEX_LOCAL_PREVIEW`. `SS_STORE` can force either mode (`lib/ss-store.js:75-80`). **Every save on this page is LOCAL-ONLY under next dev and WRITES LIVE in production.**

**Load.** `GET /api/admin/ss/meta` (configured, apiHost, apiError, brands, settings, storeMode), `GET /api/admin/ss/products`, and `GET /api/admin/ss/settings` (for `shippingMethods`) (`SS:135-162`).

**Header** (`SS:320-354`)
- Title and a description saying 2× cost plus decoration, and that customers only see the final price.
- **Status chip**: "Connected · <host>" / "S&S API error" / "S&S API keys missing".
- **"Local test storage"** chip when `storeMode === "local"`.
- **Missing keys card**: links to `/admin/settings` (S&S API keys are set there) and says how to get them.
- API error banner.

**Tabs** (`SS:356-364`). These are local state with **no `?tab=` param**:
1. Browse S&S
2. Added products (with a count)
3. Volume pricing
4. Decoration
5. Print areas
6. Ordering settings
7. Invoices

### 5.1 Browse S&S (`SS:366-449`)
- **Filter form**:
  - search text (submits on Enter or the Search button);
  - **Brand** select (from `meta.brands`; changing it resets the page);
  - **Category** `TaxonomySelect` (our apparel taxonomy; resets the page).
  - Everything is disabled when S&S is not configured.
  - It refetches `GET /api/admin/ss/catalog?search&brand&cat&page&pageSize=24` (`SS:166-184`). This **calls the S&S API live (read-only)**.
- **Sticky selection bar**: "N selected", **Add selected**, **Clear**, and an import result note.
- **Style cards**:
  - image; select checkbox;
  - **Added** or **New** badge;
  - brand · style, title, colours, sizes, base category;
  - **Cost from $** (S&S cost, admin only) and **Sells from $**;
  - **Quick add** or **Refresh from S&S** (`SS:406-439`).
- **Import**: `POST /api/admin/ss/import {styleIds}`, sent in **batches of 20** (`SS:195-222`). It **pulls from S&S and writes `ss_products`**. The result note shows added, refreshed and failed counts.
- "N styles" with an "updating…" state, "Page x of y", Previous and Next. Empty: "No S&S styles match…".
- Responsive filter grid under 760px (`SS:636-640`).

### 5.2 Added products (`SS:451-522`)
- **Category filter** ("Show") with "N of M".
- **One row per product**:
  - image, brand · style, name (`nameOverride || title || name`);
  - category label, colours, sizes, **cost min–max**, sells-from price, and last synced date.
  - Buttons:
    - **View** → `/apparel/<id>` (new tab, the storefront page);
    - **Refresh** (`POST /api/admin/ss/import`, one style);
    - **Remove** (`window.confirm`, then `DELETE /api/admin/ss/products?id=`; this only removes it from the website).
  - Inline settings, each saved by **`PATCH /api/admin/ss/products {id, …}`** (`SS:224-238`):
    - **Visible in shop** checkbox (`isVisible`);
    - **Category** (`CategorySelect`: "Auto: <auto label>" or a taxonomy key);
    - **Min. qty**, saved on blur; empty means the global minimum;
    - **Embroidery setup** fee, saved on blur; empty means the global fee;
    - **Decoration** ticks (`DecorationTicks`, `DS:39-56`): DTF / Screen / Embroidery (at least one stays ticked), plus a "Category default (<cat>)" checkbox. Ticking it sends `decorationMethods: null`.
- **"Pricing, print areas & SEO"** expander → `SsProductMore` (`SAP:240-350`)
  - **Sub-tabs** "Product details" / "Google Merchant" (`components/admin/AdminProductTabs.js:7-8`). Google Merchant renders `MerchantListingTab source="ss"`, which has its own inventory.
  - **Volume pricing**: radios for Use global S&S tiers / Custom tiers / No volume discount. Custom shows the `TiersEditor`; global shows a summary. **Save pricing** → PATCH `{tierMode, customTiers}`.
  - **Print areas**: Front/Back previews (`PrintAreaPreview`) with "**Adjust for this product**". That opens the `AdminGarmentCalibration` modal and saves PATCH `{printOverrides}`. "**Use template again**" sends PATCH `{printOverrides:null}`.
  - **Search text (SEO)**: Page title (65), Meta description (160), Short description (240) and Long description (5000). Each has a character counter. Generated text is the placeholder, and an empty box keeps the generated text. **Save text** → PATCH `{seo}`.
- States: loading, error, and "No S&S products yet…".
- Patch errors show as `alert()`. While a row is busy it fades and its buttons are disabled.

### 5.3 Volume pricing (`SS:524-550`)
- **Global tiers** (`TiersEditor`, `SAP:77-109`): rows of From qty and % off (0–60, step 0.5), with an example price per row. Remove a tier; **Add tier** doubles the last qty and adds 3%.
- **Print pricing** (`PrintPricingEditor`, `SAP:34-74`):
  - cost/sq in; front and back markup;
  - small order up to N pcs (0 turns it off), with small-order front and back markups;
  - standard print area in sq in (100 = 10×10);
  - oversize surcharge $ per extra sq in.
  - A **live worked example** shows the side size, front and back prices, and an oversize example.
- **Save pricing** → **`POST /api/admin/ss/settings {settings:{tiers, printPricing}}`**, then the product list reloads.

### 5.4 Decoration (`DS:115-224`, saved through `SS:552-554`)
- **Methods by category**: every department and sub-category has DTF / Screen / Embroidery boxes. The ticks are muted while inherited. "Reset to all three" or "Follow department".
- **Screen printing**: setup per screen $, minimum order, markup ×, and a cost table (From qty × 1–4 colours).
- **Embroidery**: setup per design $, minimum order, markup ×, stitches per sq in, minimum stitches charged, above-table cost per 1,000, and "Contact us from (pcs)". Then a cost table (max stitches × qty breaks, with a "Contact us" column).
- **Save decoration settings** → `POST /api/admin/ss/settings {settings:{decorationCategoryMethods, screenPrint, embroidery}}`, then the product list reloads.

### 5.5 Print areas (`PrintTemplatesTab`, `SAP:134-237`)
- An explainer card (one calibration per garment type, scaled by the size chart).
- **One card per `PRINT_TEMPLATE_GROUPS` entry**:
  - "Adjusted by you" or "Built-in default", the product count, and the sample product name;
  - Front and Back previews (collar point and printable box) with **Adjust**. Adjust is disabled until a product of that type exists. It opens `AdminGarmentCalibration` ("applies to all");
  - **Default** button (reset) when custom.
- Saves → `POST /api/admin/ss/settings {settings:{printTemplates}}`, then the products reload.

### 5.6 Ordering settings (`SS:566-634`)
- **Live S&S orders** checkbox (`liveOrders`), shown red when ON. **This is the switch that makes "Send blank order to S&S" place real billed orders.** OFF means S&S test orders.
- **Default shipping address** (`shipTo`): Company, Attention, Street, City, Province and Postal code.
- **Default billing address** (`billTo`), with a **Same as shipping** button (it copies and sets country CA).
- **Shipping method** select (from `GET /api/admin/ss/settings` `shippingMethods`), **Confirmation email**, and **Minimum order** (`defaultMinimumQty`).
- **Payment** (`PaymentSettings`, `SS:21-70`):
  - S&S website login email (`paymentEmail`; editing it clears the chosen card);
  - **Find saved cards** → `GET /api/admin/ss/payment-profiles?email=` (S&S API, read-only). With exactly one card, it is auto-selected;
  - **Pay with** select (`paymentProfileId` and `paymentProfileName`).
- **Save settings** → `POST /api/admin/ss/settings {settings:{shipTo, billTo, liveOrders, shippingMethod, emailConfirmation, defaultMinimumQty, paymentEmail, paymentProfileId, paymentProfileName}}` (`SS:297-314`).

### 5.7 Invoices (`SsInvoicesTab`, `SI:433-518`)
- **Opening the tab imports straight away**: `POST /api/admin/ss/invoices {}`, covering the last 3 months by default (`SI:451`).
- **From / To** dates and **Import from S&S**.
- The import reads S&S, matches invoices to our orders by PO / AWM code, and in production **writes `orders/<id>.ssInvoices.<number>`**. Locally it shows the invoices only (`app/api/admin/ss/invoices/route.js:1-5,104`).
- Result line: "N invoices (range). Saved on N order records" or "Local development: shown only".
- **Table**: Invoice # and S&S order; Date; PO; **Our order** (a link to `/admin/orders/apparel/<id>`, or "No match"); Status and delivery; Tracking; Pcs; Total.
  - **PDF** button → `GET /api/admin/ss/invoices/[number]/pdf`, a blob in a new tab.
  - The expand chevron shows the lines (style, colour, size, ordered, shipped, with short shipments in amber, price, SKU) and subtotal, shipping, tax, total and terms.
- Empty: "No S&S invoices in this period." Errors show inline.

---

## 6. API inventory

### 6.1 `app/api/admin/apparel-orders`

| Route | Method | Does | Writes |
|---|---|---|---|
| `blanks-ordered` | GET | Local overlay of Blanks Ordered marks (`{local, overlay}`); always `{}` in production | none |
| `blanks-ordered` | POST `{orderId, action:"mark"\|"undo", note?}` | Mark or undo a manual "blanks ordered" | `orders/<id>.blanksOrdered`. LOCAL-ONLY on this computer (`isLocalMachine`) |
| `[id]/code` | POST `{code}` | Change the AWM code on every split part | `orderCode`, `previousOrderCodes`, `orderCodeChangedAt/By`. **Writes live unless `APEX_LOCAL_PREVIEW=1`** |
| `[id]/status` | POST `{status, notify, preview?}` | Save the status (+ optional email) | `status`, `updatedAt`, `statusHistory[]`, `customerNotifiedOf`. **Writes live unless `APEX_LOCAL_PREVIEW=1`** |
| `[id]/notify` | POST `{status?, carrier?, trackingNumber?, trackingUrl?, preview?}` | Preview or send the apparel status email (Resend via `sendEmailWithFallback`) | `customerNotifiedOf`, `statusHistory[]`, production only (`isLocalMachine`). **Sends a real email even on this computer** (EF:104 shows "not sent" only when the provider says `local`) |
| `[id]/worksheet` | GET | Work-sheet payload (no prices; refuses if any slip in) | none |
| `[id]/label` | GET | 4×6 label payload (no prices or contacts) | none |

### 6.2 `app/api/admin/orders` (all `requireAdmin`)

| Route | Method | Used by (this scope) | Does / external |
|---|---|---|---|
| `eshipper-shipment` | GET `?orderId` | ESC | Card data, eligibility, shipping type, default boxes |
| `eshipper-shipment` | POST action `preview` | ESC | eShipper quote (read-only); signed `quoteToken` valid 15 min |
| | `create` | ESC | **Real eShipper shipment + pickup** when Live labels is on; else a test record. Sets the order to Shipped and saves tracking |
| | `cancel` | ESC | Cancels at eShipper (real) or clears a test/unknown record; reverts the status |
| | `check-billing` | ESC | eShipper read; saves billing (at most every 5 min) |
| | `check-tracking` (`auto`?) | ESC | eShipper read; Delivered when eShipper says delivered |
| | `link` (`confirmNoReference`?) | ESC, OSS | Attaches an existing eShipper order; sets the order to Shipped |
| | `set-type` (`""`/eshipper/huuneh/manual) | OSS | Shipping type override (admin-only record) |
| `eshipper-shipment/label` | GET `?orderId&shipment[&part][&download=1]` | ESC | eShipper label file (PDF/PNG inline, ZPL download); local cached fallback |
| `update-tracking` | POST `{orderId, carrier, trackingNumber, trackingUrl, notifyCustomer}` | OSS, EF ShipmentDetailsDialog, AA TrackingCard (unused) | Saves tracking on every shared split part and moves to Shipped (never backwards). LOCAL-ONLY on this computer. `notifyCustomer:true` sends the generic print email (the UI always sends false) |
| `send-email` | POST `{orderId, type:"custom"\|"status_update", …, preview?}` | AA EmailCustomerDialog | Customer email; apparel adds `emailLog`/`customerNotifiedOf` (production only) |
| `submit-ss` | POST `{orderId, items?, alsoOrderIds?, shipTo?, notes?, extraLines?, preview?, listUnsent?}` | SBM | **Places the S&S order** (live or test per `liveOrders`); saves `ssOrder`, `ssOrders[]` and `ssOrderNumbers[]` on each order when the store mode is firestore |
| `ss-extras` | POST `{action:"pastOrder"\|"search"}` | SBM | Read-only look-ups |
| `profit` | GET `?orderId` | OPB | Costs and profit (orders, then pendingOrders) |
| `charges` | GET `?orderId` | OPB modal | Sell-price breakdown |
| `submit-sinalite` | POST | Print Orders only | Sends the print job to SinaLite; sets `status:"submitted"`. **Not used on apparel pages; must stay untouched** |
| `approve-proof` | POST `{orderId, approvedBy}` | Print Orders only | `sinaliteProofStatus:"approved"`, `status:"processing"` |
| `update-shipping` | POST `{orderId, newShippingMethod, newShippingPrice, newShippingClassId, updatedAddress}` | Print Orders | Changes the method and admin shipping expense; refused after SinaLite submit; no email |
| `shipping-methods` | POST | Print Orders | SinaLite estimate or in-house classes (`settings/apparelShipping`, `settings/customShipping`) |
| `update-artwork` | POST `{orderId, itemIndex, artworkFiles}` | Print Orders | Replaces item artwork; sets `artworkModifiedByAdmin` |
| `send-recovery-email` | GET / POST | Abandoned Checkouts | Reminder email with a promo; preview supported |
| `delete-abandoned` | POST `{orderId, isPendingCollection}` | Abandoned Checkouts | Deletes an unpaid order only (403 when paid) |

### 6.3 `app/api/admin/ss` (S&S Catalog)

| Route | Methods | Notes |
|---|---|---|
| `meta` | GET | Configured, apiHost, apiError, brands, settings, storeMode |
| `catalog` | GET `?search&brand&cat&page&pageSize` | Live S&S read |
| `import` | POST `{styleIds≤20, category?}` | S&S read, then `ss_products` write |
| `products` | GET / PATCH / DELETE `?id` | PATCH fields: `isVisible, category, minimumOrderQuantity, embroiderySetupFee, nameOverride, tierMode, customTiers, seo, printOverrides, decorationMethods` |
| `settings` | GET / POST `{settings: partial}` | Saves only the sections it is sent |
| `payment-profiles` | GET `?email` | S&S read-only |
| `invoices` | POST `{from?, to?}` | S&S read; writes `ssInvoices` (production) |
| `invoices/[number]/pdf` | GET | PDF passthrough |
| `credentials` | GET / POST / DELETE | Used from Admin → Settings, not this page; keys are encrypted and never returned |

---

## 7. Every pop-up / modal / drawer

| Pop-up | Where | Steps | Close |
|---|---|---|---|
| `ApparelStatusDialog` | P "Change status" | pick → (shipment) → notify (ask → preview → done) | X / Cancel; no backdrop close |
| `ShipmentDetailsDialog` | SD stage 2 | fields → Save details / Skip for now | X |
| `NotifyCustomerDialog` | SD, P shippedNotify, AA email, AA TrackingCard | ask ("No, don't email" / "Yes, preview email") → preview (To/Subject, **Email / Plain text** toggle, sandboxed iframe, Back or Cancel, **Send email** disabled with no `to`) → done (sent / mock "logged only" / local "not sent") | X / Done |
| `EmailCustomerDialog` | P "Email customer" | write → preview (NotifyCustomerDialog) | X / Cancel |
| `BlanksOrderedDialog` | P "Blanks Ordered" | note → Mark | backdrop (unless busy) / Cancel |
| `SsBlankOrderModal` | P "Send blank order to S&S" | form → preview → confirm() → done | X; Back; Done |
| eShipper `ConfirmDialog` | ESC Generate Label | review → Create/Make test label | backdrop (unless busy) / Back |
| `BreakdownModal` (portal) | OPB "View full breakdown" | read-only | **Escape**, backdrop, X; locks body scroll |
| `AdminGarmentCalibration` | SAP print areas (type or product) | calibrate → save | its own close |
| `window.confirm` | Undo blanks (P:231), Cancel/clear shipment (ESC:574), S&S send (SBM:98), Remove S&S product (SS:259) | native | |
| `<details>` collapsibles | "Exactly what will be sent to eShipper", "Invoice lines", "Cancelled (N)" | | |

---

## 8. Keyboard, polling, local preview, query strings

- **Keyboard**
  - Code editor: Enter saves, Escape cancels (`AA:200`).
  - Blanks note: Enter saves (`P:145`).
  - Repeat-code input: Enter adds (`SBM:223`).
  - S&S search: Enter searches (`SBM:241`).
  - Breakdown modal: Escape closes (`OPB:358`).
  - Browse S&S: the search form submits on Enter (`SS:369`).
  - There are no global shortcuts.
- **Auto-refresh / polling**
  - Only the eShipper card's one-off `check-tracking {auto:true}`, when a label is due (2 h) (`ESC:413-428`).
  - Opening the S&S **Invoices** tab auto-imports (`SI:451`).
  - Nothing else polls. Pages refetch through `reloadKey` after actions.
- **Local-preview behaviour (must be kept)**
  - Local overlays for Blanks Ordered (`.data/blanks-ordered-local.json`) and eShipper shipments, status and tracking (`.data/eshipper-shipments-local.json`). The client lays them over the live order (`P:187-206,450-456`; `L:42-51`).
  - "(on this computer only)" wording throughout (OSS, ESC, P, SD).
  - S&S store local file `.data/ss-local-store.json`, shown by the "Local test storage" chip.
  - submit-ss and invoices **do not save** locally.
  - `NotifyCustomerDialog` done states for `local` and `mock` (`EF:104-106`).
- **Query strings**
  - `/admin/orders?type=apparel|print|all`, `&tab=abandoned`, `&days=N`, `&order=<id>` (redirects apparel to the detail page).
  - `/print/apparel-orders/<id>/label?boxes=1..20`.
  - eShipper label `?download=1`.
  - **The S&S Catalog has no `?tab=`**, so deep links always land on Browse.
- **Deep links into this area**
  - Dashboard → `/admin/orders/apparel/<id>` (`lib/admin-dashboard.js:209`).
  - S&S invoices → apparel order (`SI:491`).
  - Merchant, Sync and Apparel Taxonomy pages → `/admin/apparel/ss` (`admin/merchant/page.js:37`, `MerchantLiveStatus.js:20`, `SyncOverview.js:97`, `admin/apparel/categories/page.js:168`).
  - The detail page → the work sheet and label in new tabs.

---

## 9. Easy-to-lose / subtle items (read before redesigning)

1. **The prices-free contract on the print outputs.** The work sheet and label get their data only from dedicated APIs that build field by field and refuse with 500 if `containsPricingFields` finds money (`worksheet/route.js:20-25`, `label/route.js:24-28`). The label also has no contacts, street, PO, supplier or barcodes. A redesign must not feed these pages from the full order doc.
2. **The 4×6 label's box count, auto-fit and continuation logic** (`?boxes=`, `layoutLines`, "Box i of N", "continued"). The Boxes input sits next to the Print label button on the order header (`P:265-273`).
3. **Blanks Ordered rules.** The manual mark and website-sent orders **both** hide "Send blank order to S&S" and replace it with a green chip that has Undo (manual only). The server refuses re-sends with 409. Marked orders drop out of the "combine" list. The local overlay is read by both the list and the detail page, and both show a red notice if it fails.
4. **The S&S order modal's hidden powers**: combine unsent orders (forces ship-to-shop), Repeat a past order by code (even closed or already-sent), add by hand from the catalogue, the unticked-garments warning, the TEST/LIVE header, the "Pay with: Not set" guard, a `window.confirm` before sending, and the "Not saved to the order (local)" notice.
5. **The eShipper safety chain.** Edits clear prices. The signed `quoteToken` covers boxes, pickup, service, residential and insurance. `expectLive` must match the live switch. Live re-checks the price (1%) at create. The "Outcome unknown" state has link and clear actions. The collapsible "Exactly what will be sent to eShipper" request JSON. LIVE LABELS / TEST MODE chip.
6. **Mixed-cart (split order) handling.** SplitTag in list and detail. The "Same checkout" card. The code change is applied to every split part. One shared eShipper label kept on one part (`sharedWith`). Shared tracking across parts (`update-tracking`). Delivery notes about where shipping was paid (`shippingPaidOn`, `shippingApparel`, `shippingApparelSurcharge`). "Whole checkout" totals in pricing.
7. **Admin-only cost data.** Profit, card fee, "this label costs you $Y · left over", eShipper billing adjustments, and S&S cost columns in the catalogue. These come only from admin routes (`profit`, `charges`, `orderShipments` collection), never from the customer-readable order doc. `useAdminJson` hides the profit row on 403 (`OPB:93,520`). Note: the old "Show cost & profit breakdown" Settings switch was removed. The server forces `showCostsNow = true` (`eshipper-shipment/route.js:106-107`), but the `costsHidden` UI branch still exists in ESC. Keep both, or remove both deliberately.
8. **Test-mode switches that live elsewhere but are shown here.** "Live eShipper labels" (Settings → Integrations; drives the ESC chip and ConfirmDialog) and "Live S&S orders" (S&S Catalog → Ordering settings; drives SBM TEST/LIVE and blank-order records showing TEST/LIVE).
9. **Status history email states** (emailed / email failed with a tooltip / not emailed) and `previousOrderCodes` "was …" in the header.
10. **Customer files use a forced-download link** (`<a download>` to `downloadUrl`), and mockups are shown per side. Neither is a plain image link.
11. **Inconsistency to know about, not to copy blindly.** `[id]/status` and `[id]/code` decide "local" with `isLocalPreview()` (only `APEX_LOCAL_PREVIEW=1`). Every other route uses `isLocalMachine()`, which also covers `next dev`. So under plain `next dev`, **Change status and Change order number write the LIVE order**, while tracking, blanks and eShipper stay local. Also, `/notify` and `send-email` **send real customer emails from this computer** (the dialog warns "Careful: Send still emails the real customer from here", `P:373`). Decide with the owner before changing.
12. **Dormant or partly wired pieces.** Rebuild them or retire them consciously:
    - `TrackingCard` (`AA:217-259`) is exported but used nowhere (replaced by OSS `ManualTracking`).
    - `OrderSsInvoices` (`SI:410-430`) is exported and documented as "on each apparel order page", but `P` does not render it. The imported `order.ssInvoices` are therefore invisible on the order page today.
    - The `status` route supports `preview` and `notify:true`, but the UI always uses `/notify`.
    - The `ss-extras` error text refers to a "This is a repeat order" tick that no longer exists (`ss-extras/route.js:30`).
13. **Wording that points to other screens.** "S&S Catalog → Settings" (that tab is now "Ordering settings"), "Settings → Integrations", "Admin → Settings (S&S Activewear API)". Keep the target screens in sync if they move.
14. **Responsive rules**: the detail grid becomes one column under 900px (`P:432`), and the S&S filter grid under 760px (`SS:636-640`). The admin layout also turns tables into cards on phones (`layout.js:51-59`).
15. **SinaLite is untouched by apparel pages.** `submit-sinalite`, `approve-proof`, `update-shipping` and `shipping-methods` are Print-Orders-only. The shipping reason text "SinaLite ships this order from its warehouse" (`OSS:240`) and the class label "Print (SinaLite) rate" (`P:337`) are admin-facing only. Keep the SinaLite flows and data exactly as they are.

---

## 10. Counts

- **Pages: 5.** Apparel Orders list (view of `/admin/orders`), apparel order detail, work sheet, 4×6 label, S&S Catalog.
- **Tabs: 14.**
  - List: Active / Completed / All (3).
  - S&S Catalog: 7.
  - S&S product panel: Product details / Google Merchant (2).
  - Email preview: Email / Plain text (2).
- **Pop-ups: 9** custom modals/dialogs, 4 `window.confirm` prompts, and 3 `<details>` collapsibles.
- **User actions (buttons/links that do something): about 75.**
  - Detail page and its components: about 45.
  - S&S Catalog: about 30.
- **Editable settings/inputs that save: about 60.**
  - Order level: code, status, tracking (3 fields), shipping type, blanks note, email subject and message, S&S send form (about 10), eShipper form (5 box fields per row, residential, insurance type and value, 5 pickup fields).
  - S&S Catalog: about 35, including per-product fields, tiers, 8 print-pricing fields, decoration tables, print templates, and 18 ordering-settings fields.
- **API endpoints touched: 7 in `apparel-orders`, 15 routes / 21 actions in `orders`, 9 in `ss`.**
