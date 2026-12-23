# Admin feature inventory: shop & business pages

Scope: Promo Codes, Google Merchant, Google Search, Sync operations, Tax report, Users & Admin Access,
plus their components and APIs (`/api/admin/{promos,merchant,search-console,sync,sync-prices,tax-report,users,operations}`).
Paths are relative to the repo root. `P:` = `app/[lang]/(site)/admin/`. Line numbers are from the 2026-12-23 worktree.

This list is the contract for the redesign: every item must survive.

---

## 0. Shared rules (apply to every page below)

| Item | Where |
|---|---|
| All pages are client components under the admin layout. Layout shows "Verifying Apex Administrator Permissions..." spinner while auth loads | `P:layout.js:88-106` |
| Not signed in → `router.push("/account/login")` | `P:layout.js:82-86` |
| Not admin and not allowed staff → "Access Denied" screen with **Go to Account** link and **Sign Out** button | `P:layout.js:108-137` |
| Limited staff (`staff` claim, `lib/admin-areas.js`): only area today is `merchant` (label "Google Merchant only", paths `/admin/merchant`, home `/admin/merchant`). Staff on any other admin path is `router.replace(areaHome())` | `lib/admin-areas.js:8-16`, `P:layout.js:45-49` |
| Sidebar hides items staff can't open (filters by `areaAllowsPath`) | `P:layout.js:203-205` |
| Sidebar entries for this scope: ORDERS & FULFILLMENT → "Tax Report"; MARKETING & PROMOTIONS → "Promo Codes & Discounts", "Google Merchant", "Google Search"; SYSTEM & INTEGRATIONS → "Sync operations", "Users & Admin Access" | `P:layout.js:184-200` |
| Phone layout: every admin `<table>` gets `admin-card-table` class and `data-label` per cell from its `<thead>` (MutationObserver). Any redesign table must keep real `<thead><th>` or provide its own mobile cards | `P:layout.js:51-71` |
| Mobile nav drawer closes on Escape | `P:layout.js:73-79` |
| All API calls go through `adminFetch` (adds `Authorization: Bearer <Firebase ID token>`) | `lib/admin-fetch.js` |
| Server gates: `requireAdmin` = custom claim `admin:true` **or** Firestore `users/{uid}.role=="admin"`; `requireAccess(req,"merchant")` also admits staff whose **claim** lists the area (never Firestore). Tokens verified with `checkRevoked=true` | `lib/admin-auth.js:24-75` |
| "Local machine" = `NODE_ENV!=="production"` or `APEX_LOCAL_PREVIEW=1` | `lib/local-preview.js:9-12` |

---

## 1. Promo Codes & Discounts — `/admin/promos`

File `P:promos/page.js` (1288 lines). Components: `components/admin/PromoCustomerPicker.js`, `components/admin/EmailFlow.js` (`NotifyCustomerDialog`, `postAdmin`).
API: `app/api/admin/promos/route.js`, `app/api/admin/promos/email/route.js`. Access: **full admin only** (every handler `requireAdmin`; staff are redirected by layout).

### 1.1 Data loaded on open (`fetchData`, :89-126; also on Refresh and after every save)
- `GET /api/admin/promos` → Firestore `promoCodes` ordered by `createdAt desc` (route :27-50).
- Client Firestore reads (rules allow admin): `categories` (type print) + `apparel_categories` (name suffixed " (Apparel)"), sorted by name (:100-108).
- Client Firestore reads: `products` + `apparel_products` (name suffixed " (Apparel)"; falls back to `sinalite.name`), sorted (:111-119). Used for scope pickers and to print names in the table.
- Each read `.catch`es to empty so one missing collection doesn't break the page.

### 1.2 Header
- Title "Promo Codes & Discounts", subtitle (:348-354).
- **Create Promo Code** button → opens create modal (:357-374).

### 1.3 Notices
- Green success banner, auto-clears after 5 s (:262-263, :378-383). Messages: "Promo code updated successfully!", "Promo code created successfully!", or "Promo code {CODE} created and emailed to {email}." (:257-259).
- Red error banner (load errors) (:385-390).
- `alert()` used for: save failures (:268), "Choose the customer this code is for." (:208), email-on-create failure "…created, but the email could not be sent: … You can try again with the Email button in the list." (:260), toggle failures incl. the 409 free-shipping conflict (:291-293), delete failure (:308).

### 1.4 Metric cards (:393-411) — computed client-side
| Card | Formula |
|---|---|
| Total Coupons ("Created campaigns") | `promos.length` |
| Active Codes ("Ready to redeem in checkout") | `isActive && (!expiryDate || expiry >= now)` |
| Total Redemptions ("Orders completed with discounts") | sum of `usedCount` |

### 1.5 Filter bar (:414-472)
- Search box "Search code or description..." — matches `code`, `description`, **`customerEmail`, `customerName`** (case-insensitive) (:317-321).
- **Scope** select: All Scopes / Site-wide / Category-wise / Product-wise (`p.scope`).
- **Status** select: All Statuses / Active Only (active & not expired) / Inactive Only (`!isActive`) / Expired Only (expiry < now) (:325-329).
- **Refresh** button → `fetchData` (:464-470).
- No pagination, no sort control (list order = server `createdAt desc`).

### 1.6 States
- Loading: spinner card "Loading promo codes..." (:475-479).
- Empty: "No promo codes found" + context text (filters active → "No promo codes match your current filters…"; else "You haven't created any…") + **Create First Promo Code** button (:480-492).

### 1.7 Table (:496-729) — columns: Promo Code · Discount · Scope · Usage Limit & Rules · Redemptions · Status / Expiry · Actions
- **Promo Code**: monospace code; **Copy** button (clipboard; check icon for 2 s) (:132-136, :533-539); if `customerUid` a badge "For {customerName||customerEmail}" (title = email) plus " · emailed {Mon D}" from `lastEmailedAt` (:541-546); `description` underneath (:547-551).
- **Discount** pill: Free shipping → "FREE SHIPPING · {Custom Apparel|Print Products|All products}" (from `freeShippingAppliesTo`, purple); percentage → "{v}% OFF" (blue); flat → "${v} CAD OFF" (green) (:556-574). "Min order: $X" when `minOrderSubtotal` (:575-579).
- **Scope**: "Entire Site" / "{n} Categories" + resolved names / "{n} Products" + resolved names (ids shown if not found) (:583-612).
- **Usage**: "1 use per customer" / "Max N per customer" / "Multiple per customer (unlimited)"; "Max N total site uses" / "No total site limit" (:615-636).
- **Redemptions**: `usedCount` [/ `maxSiteUses`] "orders" (:639-649).
- **Status / Expiry**: Expired (wins) / Active / Disabled; "Exp: {date}" or "No expiry" (:652-672).
- **Actions** (:675-722):
  - **Disable / Enable** → `PATCH /api/admin/promos {id,isActive}`; optimistic local update on success; 409 alert when a 2nd Free Shipping code would be active (:280-298; route :306-343).
  - **Email** (Mail icon, only for customer-specific codes; spinner while sending) → opens email preview dialog (§1.10) (:694-704).
  - **Edit** (pencil) → edit modal prefilled (:180-202).
  - **Delete** (trash) → `confirm('Are you sure you want to permanently delete promo code "X"?')` → `DELETE /api/admin/promos?id=` (hard delete) (:300-314; route :345-370).

### 1.8 Create / Edit modal (:733-1267) — fixed overlay, max 700 px, scrolls; close "×" or Cancel. No Escape handler, no backdrop close.
Create defaults (:149-178): auto mode, prefix APEX, code pre-generated `APEX-XXXX{YY}` (alphabet without I/O/0/1), 15 % percentage, applies-to apparel, scope site, one per customer, active, audience everyone, sendEmail **true**.
Edit (:180-202): code mode switches to manual, `freeShippingAppliesTo` defaults "all", audience from `customerUid`, sendEmail false.

Fields:
1. **Promo Code Generation Mode** radio: Auto-Generate (regenerates immediately) / Manual Entry (:776-805).
2. **Code** text, forced uppercase, required, placeholder "e.g. APEX-SAVE20"; **Regenerate** button in auto mode (:809-835). Note: `codePrefix` state exists but has no input (prefix always APEX).
3. **Campaign Description (Internal Note)** (:839-849).
4. **Who can use this code?** — `PromoCustomerPicker` (hidden when type = Free Shipping) (:854-864):
   - Cards **Everyone** ("Any customer with the code") / **One customer** ("Only works on their account") (`PromoCustomerPicker.js:50-71`, role=radiogroup).
   - One customer + none chosen: lazily loads `GET /api/admin/users` (only users with email) (:24-36); search "Search customers by name or email"; shows first 8 matches; labels admins " · admin"; states: "Loading customers…", load error, "No registered customer matches “q”. The customer needs an account first." (:88-117).
   - Chosen customer chip with avatar initial, name, email, **X** "Choose a different customer" (:76-85).
   - Create only: checkbox "Email this code to {email} when I create it" + optional personal message textarea (max 2000, "shown above the code") (:120-137).
5. **Discount Calculation** select: Percentage Discount (% OFF) / Flat Dollar Amount ($ CAD OFF) / Free Shipping (:877-886).
6. Free Shipping → **Free Shipping applies to**: Custom Apparel / Print Products / All products (:889-904). Otherwise **value** number (percentage 1-100 or flat ≤ 99999, required) with "%"/"CAD" suffix (:905-926).
7. Free Shipping explainer: only one active at a time, fills site banner "🚚 FREE SHIPPING on {X} orders over $… | Use code {code}" (:929-936).
8. **Promo Code Scope** (hidden for Free Shipping): Site-Wide / Category-Wise / Product-Wise cards (:940-1014).
   - Category picker: "{n} selected", **Select All**, **Deselect All**, filter box, checkbox list of all print+apparel categories (:1017-1073).
   - Product picker: "{n} selected", **Clear Selection**, search "product name or SKU" (actually matches name only), list capped at **100** results, shows id in brackets (:1076-1126).
9. **Customer Usage Limit** radio: One per customer (1 order per email) / Multiple per customer → optional "Max uses per customer" (:1137-1180).
10. **Total Max Site Redemptions** (blank = unlimited) (:1185-1197).
11. **Minimum Order Subtotal (CAD)** — label changes for Free Shipping to "Free shipping from (minimum order value…)" (:1200-1213).
12. **Expiry Date** (date) (:1219-1229).
13. **Enable & Activate Code Immediately** checkbox (:1232-1240).
14. Submit label: "Update Promo Code" / "Create & Email Code" (customer + sendEmail) / "Save & Publish Promo Code"; spinner while submitting (:1255-1263).

Save (:204-272): create = `POST /api/admin/promos`, edit = `PUT /api/admin/promos {id,...}`. Free Shipping forces value 0, scope site, no category/product ids, no customer. Edit never sends `sendEmail`.

### 1.9 Server rules (`app/api/admin/promos/route.js`) — must stay
- Free Shipping: needs applies-to (400), can't be tied to a customer (400), **only one active** → 409 `{code:"free_shipping_active", conflictId, conflictCode}` (:7-15, :85-94, :231-242, :326-330).
- After any write/delete touching a Free Shipping code: `syncFreeShippingPromo()` writes the banner summary to `settings/freeShippingPromo` (**live**) or, on local machine, `.data/free-shipping-promo-local.json` (`lib/free-shipping-promo.js:33-52`). Header banner reads it via `/api/header/announcement`.
- Customer codes: customer resolved server-side from Firebase Auth + `users/{uid}` (never trusts typed email); saves `customerUid/customerEmail/customerName` (:96-103, :171-173, :262-273).
- Code uniqueness (create & on code change in edit), auto-generation retries 5× (:105-128, :252-260).
- Validation: value > 0, % ≤ 100, category/product scope needs ≥ 1 selection (:130-152).
- Stored fields: `code, description, discountType, discountValue, scope, applicableCategoryIds, applicableProductIds, usageType, perCustomerLimit, maxSiteUses, usedCount(0), minOrderSubtotal, freeShippingAppliesTo, startDate, expiryDate, isActive, customer*, createdAt, updatedAt` (:154-176). `startDate` is accepted by API but has **no UI field**.
- PUT whitelist (:219-221). Switching away from Free Shipping clears `freeShippingAppliesTo` and needs value > 0 (:243-250).
- **Writes LIVE Firestore `promoCodes` even from localhost** (no local guard on the promo docs themselves; only the banner summary is local).

### 1.10 Email a customer code (preview → send)
- `NotifyCustomerDialog startAt="preview"` (:1269-1285): builds preview with `POST /api/admin/promos/email {id, preview:true}` → `{to, subject, html, text}` (route :27-30).
- Dialog (`EmailFlow.js:33-136`): "Email preview" title, To/Subject, toggle **Email** (sandboxed iframe) / **Plain text**, **Cancel**, **Send email** (disabled without `to`). Done stage messages: local preview not sent / "Email logged only (no email key…)" / "Email sent to …"; **Done**.
- Send: `POST /api/admin/promos/email {id}` → `emailPromoToCustomer` → Resend (`lib/emails.js:716-720`), email in customer's locale (`users/{uid}.locale` fr-CA/en). On success writes `lastEmailedAt, lastEmailedTo, emailCount+1` to the promo (**live**), page merges those fields into the row (:1277). 502 on send failure.
- `APEX_LOCAL_PREVIEW=1`: email not sent, nothing written. **Plain `next dev` with a Resend key DOES send real email and write live** (`lib/emails.js:29-36`, `lib/promo-customers.js:48`).
- Create-with-email does the same in one call (`route.js:183-188`).

---

## 2. Google Merchant — `/admin/merchant`

File `P:merchant/page.js` (270). Components: `components/admin/MerchantLiveStatus.js` (299), `components/admin/MerchantMockups.js` (428). Related outside scope but same APIs: `components/admin/GoogleMerchantCard.js` (Admin → Settings: connection/register), `components/admin/MerchantListingTab.js` (product edit "Google Merchant" tab: listing).
**Access: admin AND limited staff "merchant"** (the only page in the whole admin open to staff).

### 2.1 Tabs (`TABS`, :30-35) — `role=tablist`, ids `merchant-tab-{id}`
| Tab id | Label | Who |
|---|---|---|
| `status` | Google status | admin only |
| `design` | Design images | admin + staff |
| `items` | Feed items | admin + staff |
| `settings` | Feed links & settings | admin only |
- Tab kept in URL **`?tab=status|design|items|settings`** via `history.replaceState`; read on mount; unknown/forbidden tab falls back to first allowed (admin → status, staff → design) (:57-70).
- Header "Google Merchant" + hint that product-level details live in each product's "Google Merchant" tab (:126-130).

### 2.2 On mount
- `GET /api/admin/merchant/settings` (staff allowed) → `settings`, `storeMode` (:84-86).
- Feed is loaded lazily the first time **Feed items** opens (big list, real Google images) (:87-94).

### 2.3 Tab "Google status" — `MerchantLiveStatus`
- `GET /api/admin/merchant/status[?refresh=1]` on mount (cached 5 min server-side, `lib/merchant-status.js:10`); **Refresh** forces `refresh=1` (:54-67, :155-157). Read-only from Google Merchant API.
- Not connected: "Live status from Merchant Center" + reason + link **Admin → Settings** to upload the Google key (:129-139).
- Header line: "Account {merchantId} · updated {time} · clicks for {from} to {to}" (:153).
- Errors: alert box; collapsible "Some details couldn't be loaded" listing per-part errors except `products` (:160-168).
- Tiles: In Merchant Center, Approved, Pending, Disapproved (+ "N demoted"), Clicks (30 days) + impressions, Price tips, Not in Google yet (only if > 0) (:173-179).
- Link banner: "X of Y Google items are matched to products on this website (by SKU, feed or page link)" + needs-link count; **Link all N** → `POST /status {action:"linkAll"}` then reload with refresh; note "Linked N products…" (:69-87, :181-192). Server links print/apparel only (skips `ss`), one Google item per product, saves `offerId` and Google price (if none) into the product's listing (`status/route.js:27-60`). **Admin only** (POST is `requireAdmin`). Nothing changes at Google.
- "Data sources:" line (name, type, input) (:193-195).
- Filter chips: All / Disapproved / Pending / With issues / Price tips / Getting clicks / Not linked (with counts) + search "Search title or ID" (:142-146, :197-202). Sorted by clicks then impressions (:125). Capped at **400** rows ("Showing 400 of N. Use the filters or search.") (:214, :292); "No items match." (:293).
- Table: image · Product (expand chevron, title, offerId · dataSource, "N issues: first") · Status badge (Approved/Pending/Disapproved/Not showing) · Clicks · Impr. · Price (+ Google suggested price with predicted click change, tooltip with clicks/impressions/conversions %) · Website (match link "{Source}: edit" → `/admin/products/{id}` | `/admin/apparel/{id}` | `/admin/apparel/ss`, "page" external link, "matched by {how}", **Link to this product** button → `POST {action:"useId", source, productId, offerId, price}`) or "No matching page" (:205-254).
- Expanded row: per-destination status badges, every issue (severity colour bar, attribute, context, detail, "Fix:", "Google's help" link), checks list, price suggestion sentence with confidence, or "No issues reported." (:255-287).

### 2.4 Tab "Design images" — `MerchantMockups` (Your Design Here hero images for S&S)
API `app/api/admin/merchant/mockups/route.js` (staff allowed). Storage `lib/merchant-store.js` (`merchant_listings/{key}.mockup` and `settings/google_merchant.mockup`); **local file `.data/merchant-local.json` unless production or forced** (`merchantStoreMode`, :19-24).
- Load `GET /mockups` → `{settings, configured, storeMode, products}`; products = S&S products with front photos (name brand+style+title, autoKind, printArea, mockup, inFeed, handMade, colors) (route :31-57).
- Warning when Cloudinary not configured (:336).
- **Switch** "Send these images to Google as the main image" (on/off text); disabled for staff with "only a full admin can change this"; server also forces old value for non-admins (:337-341; route :65-72).
- `<details>` **Defaults by garment type**: table per `MOCKUP_KINDS` (label, hint, count) with NumFields Size % (40-250 step 5), Left/right (-40..40 step 0.5), Up/down (-40..40 step 0.5); fields can be cleared/retyped and settle on blur (:343-365; NumField :82-99).
- **Save design image settings** (disabled unless dirty) → `POST {action:"settings", mockup}`; "Not saved yet." while dirty; saved message notes local test file; calls parent `onSettingsSaved` so the Settings tab's copy of `settings.mockup` stays in step (page :201) (:295-304, :367-374).
- Filter chips: All / each kind / Off / Adjusted by hand / Not checked yet (counts); search "Find a product"; both reset page (:376-384).
- Grid of product tiles (live CSS preview, name, kind · N colours · adjusted · checked · not in feed); **pagination 48 per page** Previous / "Page X of Y" / Next (:386-404). "No products match."
- Clicking a tile opens the **Editor dialog** (:102-271) and remembers the filtered order for Previous/Next ("Not checked yet" becomes a to-do list) (:388, :407-425):
  - Header: product name (· checked), "X of N", **Previous**, **Next**, **X**. Closing via Escape, X, or backdrop click (mousedown+click on backdrop); asks "Discard the changes to this product?" when dirty; focus moves into panel and back on close (:152-166, :168-171).
  - Big preview: drag the artwork with the pointer (clamped ±40, step 0.5) (:31-69); caption colour name · own placement · plain photo.
  - Colour swatches (mini previews), orange dot = own placement, grey dot = plain photo (:189-201).
  - **Placement** select: Automatic ({autoKind}) / each kind / "Off: plain photo, no artwork" (:204-211).
  - **Size and position apply to**: All colours / Only {colour} (forced to colour when it has its own placement) (:213-221).
  - Model-photo notice + **Place the artwork on it by hand** (:222-227).
  - Sliders Size (40-250 %), Left/right, Up/down (:228-230); **Remove {colour}'s own placement** (:231-233).
  - **Artwork colour, all colours** chips: Automatic / Navy text / White text; **Only for {colour}**: Same as the rest / Navy / White; checkbox "No artwork on {colour} (send the plain photo)" (:234-252).
  - Hints: model photo goes as lifestyle image; unsaved type defaults warning; hand-made logo photo note (:255-257).
  - Buttons: **Save and mark checked** (`reviewed:true`), **Save**, **Mark not checked** (when reviewed), **Reset to automatic** (keeps reviewed; needs Save), **Open final image** → `POST {action:"link", id, color, mockup}` → opens Cloudinary URL in new tab (rate-limit 40/min/user, 429; 503 if Cloudinary missing; "off" returns the plain/model photo) (:259-264; route :18-28, :83-99).
  - Product save → `POST {action:"product", id, mockup}`; parent clears feed cache so Feed items reloads (page :201).
  - Local note "Localhost: saves to a local test file only." (:266).

### 2.5 Tab "Feed items"
- `GET /api/admin/merchant/feed` (staff allowed) → items `{source, productId, productName, id, title, price, availability, link, image, color, problems}` + `skipped` (`feed/route.js`).
- **Refresh** button (:206-208). Error text; spinner while not loaded (:210, :266).
- Chips: All / S&S apparel / Print / Apparel Catalog / Problems (counts) (:214-218).
- Table: image (36×45) · Item ID · Title + source tag + **Edit** (admin only) + **View** (site link with domain stripped, new tab) · Price · Status ("problem list" or "Ready") (:221-249). Capped **500** ("Showing 500 of N.").
- `<details>` "Not in the feed (N)": each skipped product with reason, name is an edit link for admins only (:252-263).

### 2.6 Tab "Feed links & settings" (admin only)
- **Feed links** card: two fixed URLs with **Copy** (shows "Copied" 1.5 s) and setup instructions: print supplemental feed `https://www.apexworkwear.ca/api/feeds/google-merchant?source=print`, apparel feed `…?source=ss,apparel`; note "Google fetches them once a day" (:13-25, :144-159).
- **Settings** card (:161-198): S&S Google price logo width (in) and height (0.5-20 step 0.5), Handling days min/max (0-60), checkbox "Include print products without an automatic starting price … in the website feed by default" (`printDefaultInFeed`), live sentence "S&S items are priced on Google as one piece with a W″ × H″ front logo".
- **Save settings** → `POST /api/admin/merchant/settings {settings}` (**admin only**), message "Saved (localhost: local test file only, not the live site)." / "Saved."; reloads feed if it was loaded (:96-109). "Localhost: saves to a local test file only." hint (:195).

### 2.7 Other merchant APIs (used from other pages, keep)
- `GET/POST/DELETE /api/admin/merchant/connection` (admin) — Google service-account key upload (validated, ≤20 KB, encrypted at rest via `lib/secret-box`), account ID 5-20 digits, `?check=1` access test; DELETE removes key; never returns the key (`connection/route.js`). Used by `GoogleMerchantCard` in Admin → Settings. **Saves to `settings/google_merchant_connection` or local file per store mode.**
- `POST /api/admin/merchant/register` (admin) — one-time Google developer registration of the Cloud project, optional developer email (not a service account). Changes Merchant Center registration only.
- `GET /api/admin/merchant/listing?source=print|apparel|ss&id=` (staff allowed) / `POST` (admin) — product "Google Merchant" tab; POST preserves stored `mockup` so old tabs can't overwrite design placement (`listing/route.js:101-104`). Reads print starting price/SinaLite pricing context (read only).

---

## 3. Google Search — `/admin/search-console`

File `P:search-console/page.js` (407). API `app/api/admin/search-console/route.js` (**admin only**, `maxDuration 300`). Also used by Dashboard card (`P:page.js:114` `?part=summary`, link to `/admin/search-console`).

### 3.1 Page shell (:364-406)
- Title "Google Search", subtitle; **Refresh** button → reload with `fresh=1` (:392-394).
- Loads `GET ?part=full` (server cache 30 min; `fresh=1` bypasses) (:372-381; route :24, :47-58).
- Error Notice; "Loading…" spinner.
- Sections: Search (always), Product pages (only when a property is saved), Settings (always).

### 3.2 Google Search section (`SearchSection`, :87-138)
- Not connected: `reason=no_property` → "Not connected yet. Choose your Search Console property in **Settings** below." (button smooth-scrolls to Settings) ; other error → red Notice.
- Heading "Google Search, last {days} days", "{from} to {to} · {property} · newest days can still change".
- KPIs: Clicks, Impressions, Click rate, Average position, each with "Up/Down X% vs previous period" (position in "places", lower is better) or "No earlier figures" (:22-27, :105-108).
- **Clicks by day** SVG bar chart, hover/focus per day (keyboard focusable bars), aria-live readout "Point at a day to see its figures." (:39-68).
- **Top searches** table (Search, Clicks, Shown, Position) / "No searches yet."; **Top pages** table (Page link with live-domain stripped, new tab) / "No pages yet." (:115-129).
- **Clicks by device** with share % (:130-135).

### 3.3 Product pages in Google (`ProductPagesSection`, :205-325)
- `GET ?part=index[&fresh=1]` (cache 10 min) — counts, every product page row, clicks, sitemaps, permission level (route :29-45, :68-72). Loading text "Loading product pages… (asks Google for clicks on every page)".
- Header "Last check: {Toronto time}. Clicks: {from} to {to}." + **Check now** → `POST {action:"check"}` asks Google URL Inspection about next **150** pages (`BUTTON_CHECK_LIMIT`, `lib/search-index.js:20`); button shows "Checking… about a minute" also while the daily job is running (`running`) (:237-241, :271-273). Result message counts checked / still to check / failed / time stop.
- Count cards (clickable filters, aria-pressed): On Google, Not on Google, Not checked yet (% of total) + "Clicks to product pages" card (28 days) (:277-284).
- clicksError Notice (:286).
- **Why pages aren't on Google** card: per-status count + help text; "N … still get shown through Google Merchant listings (Shopping results)" (:287-293).
- **Sitemaps** box (`SitemapBox`, :169-203): own sitemaps with submitted pages / sent / read / errors / pending, or "Google doesn't have this one yet"; **Send sitemaps to Google** / "Send sitemaps again" (confirm dialog) → `POST {action:"sendSitemaps"}`; old sitemaps listed with **Remove from Google's list** (confirm) → `POST {action:"removeSitemap", path}` (server refuses own sitemaps / unknown paths). Notices: not allowed from this computer (`sendFromHere=false` in local mode → server 403), permission lookup error, needs "Full" access (explains Search Console → Users and permissions, shows service-account email). **These two are the only actions that change anything at Google, and they run only on the live site.**
- Filters: All / On Google / Not on Google / Not checked yet buttons; **Product type** select (Print and apparel / Print / Apparel); **Sort by** (Most clicks / Most shown / Name); search "Find a product…"; row count (:295-308).
- Table: Product (live link + path · kind) · In Google (status pill with help tooltip; "Shown via Google Shopping") · Google's reason (coverage; "Google uses: {canonical}" when different) · Google last visited · Clicks · Shown · Position (:309-319).
- Pagination: **Show N more** (+50) (:152, :320).
- Footnote about no instant-indexing API (:321).

### 3.4 Settings (`SettingsSection`, :327-362)
- Input **Search Console property** (e.g. `https://www.apexworkwear.ca/` or `sc-domain:apexworkwear.ca`).
- **Find properties the site can read** → `GET ?part=sites` → buttons per property (with permission level) that fill the input; none → Notice how to add the service-account email with Restricted access.
- Note: uses the Google key saved for Google Merchant; read only.
- **Save** → `POST {searchConsoleSite}` (validated by `cleanSiteProperty`, 400 message) → clears caches, reloads page fresh. Storage `settings/<search console doc>` or **local `.data/search-console-local.json` unless production** (`lib/search-console-store.js:15-20`).

---

## 4. Sync operations — `/admin/sync`

File `P:sync/page.js` (474). Component `components/admin/SyncOverview.js` (154). APIs `/api/admin/operations` (GET), `/api/admin/sync` (POST), `/api/admin/sync-prices` (POST stream). **Admin only.**

### 4.1 Header (:168-174)
"Sync operations" — "Every supplier sync, when it runs and how it last went. Times are Toronto time."

### 4.2 Overview cards (`SyncOverview`) — `GET /api/admin/operations[?fresh=1]` (server cache 2 min; fresh after any run or Refresh)
- Error card with **Try again**; "Loading sync status…" (:63-64).
- Card `#sinalite-catalogue` **SinaLite catalogue** — "Every week · next {Sun 00:00 UTC in Toronto time}"; Last run, Result, Products processed (+failed), Took; state colour good/warn/bad; anchor link "Sync now and run history ↓" → `#sinalite-sync` (:76-84). Source: latest `syncLogs` doc.
- Card `#price-check` **Print prices (daily check)** — "Every day · next {08:00 UTC}"; Last priced (+ "(this computer: local test file)"), Products with a starting price, Visible products without one, Cheapest option searched over a week ago; warn when missing or stale (>2 days); link "Run price calculation ↓" → `#starting-prices` (:86-94; route :179-194).
- Card `#ss-catalogue` **S&S apparel (costs, colours, sizes)** — "Not automatic…"; S&S account Connected / No API keys, Products added (visible) (+local note), Oldest refresh, Not refreshed for over a week; link **Open S&S Catalog** → `/admin/apparel/ss` (:96-104).
- Card `#ss-stock` **S&S stock** — static text: Live, reused 15 minutes, customer told before paying (:106-109).
- Section `#catalogue-health` **Print catalogue** ("Moved here from the dashboard"): four link tiles — Products ({synced} synced · {custom} custom) → `/admin/products?type=synced`; Visible ({hidden} hidden) → same; Need info (% complete) → `/admin/products?attention=true`; Categories (top/sub/third level counts) → `/admin/categories?tab=taxonomy`; list of up to 8 products needing info (name, SKU, category) with **Add info** → `/admin/products/{id}`, "View all N →" (:112-150; route :142-169).
- **Refresh figures** button (:151).
- Every part degrades separately to "Could not read this right now." (route :223-243).

### 4.3 SinaLite catalogue sync (`#sinalite-sync`, :178-264)
- Text "Runs by itself every week. Sync now to pull new and changed SinaLite products straight away."
- **Sync SinaLite now** (spinner "Syncing catalogue...") → `POST /api/admin/sync` → server calls internal `POST {origin}/api/sync` with `CRON_SECRET` (`sync/route.js:9-27`). `/api/sync` pulls SinaLite products/details/prices and **writes LIVE Firestore `products`, `categories`, `syncLogs` — there is no local guard** (`app/api/sync/route.js:69,153,170,194`). No confirm step today.
- Result banner: "Sync completed: {status}", processed / failed, scrollable error list (:206-247). Error card "Sync failed" (:249-265).
- After run: reloads history and overview.

### 4.4 Calculate Starting Prices (`#starting-prices`, :268-389)
- Explainer (cheapest option combo, SinaLite prices + markup, saved as "Starting from" on cards and Google; daily auto job).
- **Run Price Calculation** → `POST /api/admin/sync-prices` (optional body `{productIds:[…]}` supported by API but not used by UI), reads NDJSON stream: `init {total}`, `progress {current,total,product}`, `complete {summary,results}`, `error` (:86-164; route :1-108).
- Live progress: "Calculating prices (X of N products completed)", %, progress bar, "Currently processing: {name}" (:289-318).
- Error line (:320-324).
- Summary tiles: Total Products, Updated, Skipped (manual) [hidden/disabled products], Failed (:329-339).
- **Show/Hide per-product results (N)** → table Product · Status (+reason/labels) · **Base Cost** · **Markup %** · Starting Price (admin-only cost data) (:342-386).
- Storage: `products/{id}.pricing` in production; **local `.data/starting-prices.json` in dev/preview** (`lib/starting-prices.js:18,45,57-60`). Calls SinaLite pricing.

### 4.5 SinaLite catalogue run history (:392-471)
- Client Firestore read `syncLogs` order `startedAt desc` limit **5** (:27-46).
- States: "Loading execution history...", "No historical run logs found."
- Each run card: status icon, "Run {status}", ID, Started At, Duration (s), "N processed / M failed", scrollable error list.

---

## 5. Tax report — `/admin/tax-report`

File `P:tax-report/page.js` (209). API `app/api/admin/tax-report/route.js` (**admin only, read only**). Rules `lib/tax-report.js`.

- Header "Tax report" + long explainer (paid orders by Toronto pay month; tests and unpaid excluded; cancelled/refunded separate; split print+apparel checkout counted once; pre-Dec-20-2026 single GST/HST "Older orders" column; GST/HST total (CRA) definition; QST/PST/RST filing note) (:128-136).
- Controls card (:139-158): **Month** (`type=month`, defaults to current Toronto month; picking one sets From/To and loads); **From** / **To** dates (editing clears Month); **Show report** (loads range); **Download CSV** (disabled until a report is loaded) → `GET ?from&to&format=csv` blob → file `apex-sales-tax-{from}-to-{to}.csv` (:95-117).
- Auto-loads current month on open (:80-85). Error card. Server 400 "Choose a start date on or before the end date." (`lib/tax-report.js:104`).
- **By month** table: Month · Orders (tooltip "N saved order part(s)") · 13 tax columns (Taxable sales, GST, HST, HST federal part, HST provincial part, BC PST, SK PST, MB RST, QST, Older orders (GST/HST, one line), GST/HST total (CRA), Total tax, Total charged) · Cancelled / refunded orders · Their tax (not in totals) · Total row (:164-169; `lib/tax-report.js:26-40`). Empty "No paid orders in these dates."
- **By province (paid orders)** table: "{code} {name}" rows + Total (:171-176).
- **Cancelled / refunded orders** list (only when any): Order (orderCode or id), Paid on, Status, Tax, Total (:178-200).
- Footer: excluded counts — test parts, unpaid, paid with no date (:202-204).
- Test detection: `paymentMethod==="mock_stripe"` or `stripeSessionId` starts `cs_test_` (`lib/tax-report.js:46-48`). Unpaid: `paymentStatus pending`, `status payment_pending`, `isPendingCollection`.
- Reads Firestore `orders` with a field projection only (no items/artwork/addresses beyond province) (route :10-26).
- CSV layout: title row, note row, months, provinces, cancelled list (`lib/tax-report.js:177-196`).

---

## 6. Users & Admin Access — `/admin/users`

File `P:users/page.js` (544). API `app/api/admin/users/route.js` (**admin only**, custom `gate` via `verifyAdmin`). Also feeds the promo customer picker (§1.8).

### 6.1 Data
- `GET /api/admin/users` → every Firebase Auth user (paged up to 20 000) merged with Firestore `users/{uid}`: `uid, email, name, role (admin|staff|customer), areas, disabled, createdAt, lastSignIn` + `areas` list (`ADMIN_AREAS` id/label/description) + `readOnly` (= local machine) (route :75-102). `createdAt`/`lastSignIn` are returned but **not displayed** today.

### 6.2 Header & notices
- Eyebrow "Security & Administration", title "Customer & Admin Management", subtitle (:250-258).
- **Add New User / Admin** (disabled when readOnly) (:261-271).
- Read-only notice on localhost: "Local test site: this list shows the live accounts, so creating or changing them is switched off here." (:274-277). Server also returns 409 for POST/PATCH on local machine (route :34-36).
- Success card (auto-clears 4 s), error card (:279-289).

### 6.3 Metrics (:292-322): Total Accounts, Administrators, Registered Customers (staff counted separately, not shown as a card; staff count appears in filter).

### 6.4 Filter bar (:325-350)
- Search "Search by email, name, or UID..." (also matches UID).
- **Filter Role** select: All Roles (n) / Admins Only (n) / Limited access (n) / Customers Only (n).
- **Refresh** icon button.
- No pagination / sort.

### 6.5 States: "Loading user accounts..." ; "No user accounts found matching your query." (:353-360).

### 6.6 Table — User / Email · Role · UID · Actions (:364-450)
- Name (or email local-part) + email; badges "Sign-in off", "{area label}" for staff, "Admin", "Customer"; UID shown.
- **Password** button → Change Password modal (disabled readOnly).
- **Access** select per row (aria-label "Access for {email}"): Customer (no admin access) / Limited: {area} / Administrator (full access). Disabled when readOnly, updating, or **own account** ("You can't change your own access") (:421-433).
  - Change → `confirm('Change X to "…"? They will be signed out and need to sign in again.')`; customer → admin/staff additionally `window.prompt` for a new password (12+ chars, letters + number) (:183-226) → `PATCH {uid, newRole, areas, newPassword?}`.
- **Switch off sign-in / Allow sign-in** (disabled readOnly / self) → confirm (signed out everywhere) → `PATCH {uid, disabled}` (:164-181, :434-442).

### 6.7 Create User / Admin modal (:455-503)
- **Account Role** select (Customer / Limited: area / Administrator); staff shows the area description.
- **Full Name** (required), **Email Address** (required), **Password** (min 8 customer, 12 admin/staff "with a number"; `autoComplete=new-password`).
- **Cancel**, **Create Account** → `POST {email,password,name,role,areas}`; success "{email} created: {role label}." No email is sent.

### 6.8 Change Password modal (:506-540)
- "Updating password for: {email}", New Password (min by role), **Cancel**, **Update Password** → `PATCH {uid,newPassword}`.

### 6.9 Server safety rules (route) — must stay
- Roles from custom claims (`admin:true` / `staff:[areas]`) or Firestore role "admin"; claims set with Admin SDK only (:38-42, :104-108).
- Password policy: 12+ with letter & number for admin/staff, 8+ customer, ≤200 (:22-23, :44-51).
- Can't change own role away from admin, can't disable self, **last enabled admin can't be demoted/disabled** (:180-184).
- **Can't set another admin's password** (403, use Forgot password) (:186).
- Customer → admin/staff requires new password (`needsPassword`) (:191-193).
- Order of writes: granting = claims then profile; removing = profile then claims (:199-203).
- Every change revokes the target's refresh tokens (signed out everywhere) unless self (:206-208).
- Create rolls back the Auth user if claims/profile write fails (:140-148). Email/UID regex validation, name sanitised.
- Writes LIVE Firebase Auth + Firestore `users` in production; **fully blocked on localhost**.

---

## 7. Easy-to-lose items (checklist)

1. **`?tab=` deep link on Google Merchant** (`status|design|items|settings`), replaceState, and per-role default tab (staff land on Design images). `P:merchant/page.js:57-70`.
2. **Staff "Google Merchant only" view**: tabs Google status + Feed links & settings hidden; Edit links hidden in Feed items and skipped list; design switch disabled with "only a full admin can change this"; staff save of settings keeps old `enabled` server-side. Breaking `requireAccess` vs `requireAdmin` split leaks or blocks staff.
3. **Free Shipping promo special-case**: one active only (409), hides customer picker + scope, label change on min-order field, banner text preview, and `syncFreeShippingPromo` after every write (banner summary local-file on dev).
4. **Promo writes and promo emails are LIVE even from `next dev`** (only `APEX_LOCAL_PREVIEW=1` suppresses email). **Sync SinaLite now writes LIVE products/categories/syncLogs with no local guard and no confirm.** A redesign must not add "test" buttons that call these casually.
5. **Hidden-from-customers cost data** in Sync → per-product results (Base Cost, Markup %).
6. Anchors used by in-page links: `#sinalite-sync`, `#starting-prices`, `#sinalite-catalogue`, `#price-check`, `#ss-catalogue`, `#ss-stock`, `#catalogue-health` (SyncOverview links), `#design-images` (MerchantMockups section).
7. Deep links out: `/admin/products?type=synced`, `/admin/products?attention=true`, `/admin/categories?tab=taxonomy`, `/admin/products/{id}`, `/admin/apparel/{id}`, `/admin/apparel/ss`, `/admin/settings` (Merchant key upload).
8. Merchant Design editor: drag-to-move, Escape/backdrop close with dirty confirm, Previous/Next walk of the filtered list, per-colour placement/tone/off, "Open final image" (Cloudinary, 40/min limit), "Save and mark checked" review workflow, 48-per-page pagination.
9. Merchant list caps: Feed items 500, Google status 400, promo product picker 100, Search Console "Show 50 more".
10. Search Console: Check now (150 pages, shows daily-job "running"), sitemap send/remove confirm dialogs and **live-only** guard, property finder, smooth-scroll to Settings, keyboard-focusable chart bars.
11. Tax report: Month vs From/To interplay (editing dates clears Month), CSV filename, test-order exclusion rules, cancelled columns excluded from totals, orders-vs-parts tooltip.
12. Users: self-protection (own row select/disable locked), last-admin guard, prompt for new password when promoting a customer, revocation sign-out, localhost read-only banner, filter "Limited access" count, UID searchable.
13. Promo: search also matches customer name/email; "For {customer} · emailed {date}" badge; Email button only on customer codes; preview → send dialog with HTML/Plain text toggle and local/mock outcomes; create-and-email in one step with personal message.
14. `PromoCustomerPicker` depends on `GET /api/admin/users` (admin-only) — keep that API shape (`users[].uid,email,name,role`).
15. Mobile card-tables rely on `<thead><th>` text (layout MutationObserver).
16. API capabilities with no UI today (keep in API): promos `startDate`, sync-prices `productIds`, `codePrefix` state.
