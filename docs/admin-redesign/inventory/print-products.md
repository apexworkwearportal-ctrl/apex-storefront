# Admin feature inventory: print products, categories, pricing

Scope: `/admin/products`, `/admin/products/new`, `/admin/products/[id]`, `/admin/categories`, `/admin/pricing`, and the components they use (mega menu, homepage products, import, price steps, custom print costing, markups, option overrides, Google Merchant tab).

This list is the contract for the redesign. Every item must still exist afterwards, unless the owner removes it on purpose.

Paths are relative to the repo root. `P` = `app/[lang]/(site)/admin`. Line numbers are from the current working tree (2026-12-23).

**"Writes LIVE"** means the change goes straight to the production Firestore project from the browser or server, with no draft or confirm step unless one is noted. Only the Google Merchant tab has a local-only mode (on localhost).

---

## 0. Access and shell (applies to every page below)

| Item | Detail | Source |
|---|---|---|
| Route prefix | All pages sit under `app/[lang]/(site)/admin/...`, so they are reachable as `/admin/...` and with a language prefix. `useSitePathname` strips the language. | `P/layout.js:5,40` |
| Who can open | **Admins only.** `useAuth().isAdmin` (custom claim). Limited staff (`staffAreas`) may only open the paths in `lib/admin-areas.js`. Today that is only `/admin/merchant`, so none of the pages in this scope. Staff who land here are sent (`router.replace`) to `areaHome()`. | `P/layout.js:38-49`, `lib/admin-areas.js:8-16,25-28` |
| Not signed in | Sent to `/account/login`. | `P/layout.js:82-86` |
| Loading state | Full-screen "Verifying Apex Administrator Permissions..." with a spinner, plus `P/loading.js` (the `AdminSkeleton`) while the route loads. | `P/layout.js:88-105`, `P/loading.js` |
| Access denied state | Shield icon, "Access Denied", plus **Go to Account** and **Sign Out** buttons. | `P/layout.js:107-134` |
| Server-side gate | Every `/api/admin/*` route here calls `requireAdmin(req)`. Client Firestore writes rely on `firestore.rules` `isAdmin()`. **Note:** the rules in this tree still also accept `users/{uid}.role == 'admin'` (`firestore.rules:22-28`). Memory says the fix is "custom claim only", on a branch. The redesign must not widen this. | `firestore.rules:38-63` |
| Auth header | `adminFetch()` adds `Authorization: Bearer <Firebase ID token>` to `/api/admin/*` calls. | `lib/admin-fetch.js:6-12` |
| Sidebar deep links (in scope) | `PRICE CALCULATOR`: `/admin/pricing?tab=calculator`, `/admin/pricing?tab=markups`. `CATALOG & PRODUCTS`: `/admin/products?type=synced`, `?type=custom`, `/admin/categories?tab=taxonomy`, `?tab=megamenu`, `?tab=featured`, `/admin/products/new`. **There is no sidebar link** to `/admin/pricing?tab=custom-print` or `/admin/products?type=all`; those are reachable only from the tabs on the page. | `P/layout.js:151-168` |
| Active-link logic | `AdminNavList` highlights by `?type=` (products), `?tab=` (pricing, categories) and the exact `/admin/products/new` path. | `components/admin/AdminNavList.js:7-55` |
| Top bar | **+ Add Product** button (admins only) goes to `/admin/products/new`. A "Search catalog, products, SKUs, or orders..." box holds state, but nothing reads it. A static "System Operational" pill. | `P/layout.js:332-385` |
| Phone tables | A MutationObserver adds `data-label` from `thead th` to every `td` so that CSS can show rows as cards. Applies to all tables on these pages. | `P/layout.js:51-71` |
| Mobile drawer | Escape closes the nav drawer. | `P/layout.js:74-79` |
| Inbound deep links | `SyncOverview` (dashboard and sync): `/admin/products?type=synced`, `/admin/products?attention=true` ("Need info", "View all N"), `/admin/categories?tab=taxonomy`, and "Add info" links to `/admin/products/{id}`. Merchant page and `MerchantLiveStatus`: `/admin/products/{productId}` for print items. | `components/admin/SyncOverview.js:120-145`, `P/merchant/page.js:37`, `components/admin/MerchantLiveStatus.js:20` |

---

## 1. `/admin/products`: product catalog list

File: `P/products/page.js` (1422 lines). Client component wrapped in `Suspense`, with the fallback "Loading catalog interface..." (`:1416-1421`).

### 1.1 Query-string parameters
| Param | Effect | Line |
|---|---|---|
| `?type=synced\|custom\|all` | Active tab. Anything else, or missing, means `synced`. A tab change calls `router.push('/admin/products?type=<tab>')`. This **drops `?attention`**. | `:73,83-88` |
| `?attention=true` | Turns the **Needs Attention** filter on at first load. Deep-linked from SyncOverview. | `:72,79` |

### 1.2 Data loading
- Reads all of `categories` and all of `products` from the client Firestore (`getDocs`), then sorts by `name \|\| sinalite.name` (`:153-187`). There is no pagination and no server API; everything sits in memory.
- `fetchProducts()` reloads both after an import (`:120-151,489`).
- Loading state: "Loading products catalog..." (`:699-702`). Load errors only go to `console.error`; there is no UI error state.

### 1.3 Header
- Eyebrow "Store Catalog Management". The H1 and subtitle change per tab: "Synced Catalog (API)", "Custom In-House Products" or "All Store Products". The subtitle names SinaLite (`:504-523`). **Note:** the owner wants "SinaLite" hidden from customers only; it may stay in admin.
- **+ Add Custom Product** links to `/admin/products/new` (`:525-527`).
- **Export** downloads `apex-products-export-YYYY-MM-DD.json`: **every product** (not just the filtered or tab list) as a JSON data-URI download. Local, no server call (`:245-259,528-530`).
- **Advanced Import** opens the import modal (§1.7). **Hidden on the Custom tab** (`:531-539`).

### 1.4 Tabs (buttons with count chips)
| Tab | Filter | Count | Line |
|---|---|---|---|
| Synced API Products | `!isCustom` | `syncedCount` | `:552-581` |
| Custom In-House Products | `isCustom === true` | `customCount` | `:583-612` |
| All Products | none | `totalCount` | `:614-643` |

### 1.5 Filter toolbar
- **Search box**: case-insensitive match on name (or `sinalite.name`), SKU (or `sinalite.sku`), `shortDescription` and `longDescription`. Product **ID** matching is **case-sensitive** (`p.id.includes`). The placeholder changes on the Custom tab (`:218-232,649-664`).
- **Category select**: "All Categories" plus every category. It matches `categoryOverride \|\| categoryId \|\| sinalite.category` against the selected category id **or** its name, case-insensitive (`:236-240,667-680`).
- **Needs Attention toggle button**: shows only products where `needsAttention` is set (`:234,683-695`).
- No sort controls (always by name) and no pagination.

### 1.6 Table (columns change per tab)
Common: **PRODUCT INFO**, **VISIBILITY**, **ACTIONS** (`:724,747-748`).
- PRODUCT INFO: the display title; a **"Custom Title"** chip when a synced product's `name` differs from `sinalite.name`, plus the line "Original API: {sinalite.name}". Then `SKU: … • ID: …` (`:754-789`).
- Custom tab: **CUSTOM OPTIONS** ("N Option Groups" plus a chip per group with its choice count, or "Base pricing only"), **CATEGORY**, **BASE PRICE** (`pricing.startingPrice`, in CAD), and **STATUS** (always "Ready") (`:792-858`).
- Synced tab: **DESCRIPTIONS** (Short and Long previews, one line each), **CATEGORY**, **STARTING PRICE** (`startingPriceOverride \|\| startingPrice \|\| basePrice \|\| price`, else "—"), and **STATUS** ("Needs Info" in red if `needsAttention`, else "Synced") (`:859-930`).
- All tab: **TYPE** badge ("Custom In-House" or "SinaLite Synced"), **CATEGORY**, **STARTING PRICE**, and **STATUS** ("Needs Info" or "Active") (`:931-1026`).
- Category label resolution: category name by `categoryId`, then `categoryOverride`, then `sinalite.category`, then `categoryId`, then "Unassigned" (`:756`).
- **Visibility toggle** (Visible/Hidden): `updateDoc(products/{id}, {isVisible: !current})`. **Writes LIVE**, instantly, with no confirm (`:189-197,1029-1047`).
- **Edit** links to `/admin/products/{id}` (`:1052-1058`).
- **Delete** (trash icon, **custom products only**): a browser `confirm()`, then `deleteDoc(products/{id})`. **Permanent, LIVE.** On failure, `alert()` (`:199-210,1059-1077`).
- Empty state: "No {tab} products found." On the Custom tab it shows "You haven't created any custom in-house products yet." and a **Create Your First Custom Product** link. Other tabs say "Try adjusting your search or category filters." (`:703-718`).

### 1.7 Advanced Import modal (4 steps; "Product Import & Column Mapper")
Overlay with an X to close (`:1089-1131`). The stepper shows 3 labels: Upload File, Key & Mapping, Preview & Run (`:1134-1144`).
1. **Upload**: file input for `.csv,.json` (click or drop). CSV goes through the local `parseCSV` (handles quotes, commas, escaped quotes and CRLF; `:10-67`). JSON may be an array, `{products:[…]}` or a single object (`:273-285`). An empty file gives `alert()` (`:293-296`).
   - **Auto-mapping** by normalised header name. id: id, productid. sku: sku, skucode, productsku. name: name, productname, title. shortDescription: shortdescription, shortdesc, summary. longDescription: longdescription, longdesc, description, specs, details. categoryId: category, categoryid, cat. startingPrice: price, startingprice, baseprice. images: images, gallery, productimages, imageurls, photos, galleryimages. image: image, storefrontimage, mainimage, productimage, imageurl, img, photo, coverimage, thumbnail. isVisible: isvisible, visible, active. needsAttention: needsattention, attention. The match column and match target are picked automatically, SKU first, then ID, then name (`:317-336`).
2. **Key & Mapping**: a file summary (name and row count) with a **Change File** link. **Target System Key Field** (SKU, recommended / Product ID / Product Name). **Source Column to Match**. **Import Replacement Mode** (`update_and_create` / `update_only` / `create_only`). The **Map Column Headers** grid has 11 selects, each with "-- Do Not Import / Skip --". **Cancel**, and **Continue to Preview** (disabled until a match column is chosen) (`:1184-1271`).
3. **Preview & Run**: the first 3 rows (key, name, image thumbnail with URL, short and long descriptions, price; "Unchanged" when unmapped), a summary (row count, strategy, mode), **Back to Mapping**, and **Run Import Now** (`:1274-1342`).
4. **Results**: a spinner ("Importing Products into Database...") while it runs, then three counters (Products Updated, Created, Failed / Skipped), the **Execution Error Logs** list and **Close & Refresh View** (`:1345-1404`).
- **Execution, which writes LIVE row by row with no batching or undo** (`:347-490`):
  - Matching is case-insensitive on SKU or name, exact on id. It checks `p.sku \|\| p.sinalite.sku`.
  - **Update**: only non-empty mapped fields are written. `name`, `sku`, `shortDescription`, `longDescription`, `description` (long or short), `categoryOverride` (**not** `categoryId`), `pricing.startingPriceOverride`, `image` + `imageUrl` + `storefrontImage` (the main image), `images` (split on `, ; newline |`, or a JSON array; the main image goes first), `isVisible`, `needsAttention` (true/1/yes). Uses `updateDoc`.
  - **Create**: `setDoc` with `isCustom: true`, `id` (the mapped id or an auto id), and an SKU fallback of `SKU-<id6>`. `categoryId` falls back to the first category. `pricing.startingPrice`, all the image fields, `isVisible` (default true), `needsAttention` (default false), `createdAt`.
  - An empty match value counts as a failure ("Row N: Match column … is empty"). Skipped rows in `create_only` / `update_only` mode are **not counted**.

---

## 2. `/admin/products/new`: Add Custom Print Product

File: `P/products/new/page.js` (1382 lines). Creates **custom print products only**: `isCustom: true`, `isCustomPrint: true`.

### 2.1 Load
- Reads the `categories` collection (client) and `GET /api/admin/custom-print-settings` in parallel. The first category becomes the default selection (`:90-122`).
- If the settings call fails, the simulator uses the client defaults colour $0.08, B&W $0.02, ×2.0 (`:72-76`). **Note:** the server defaults are different: 0.05 / 0.02 / ×3.0 (`lib/custom-print-pricing.js:1-5`).
- Loading state: "Loading custom products creator..." (`:465-471`).

### 2.2 Header and states
- **Back to Catalog** links to `/admin/products?type=custom` (`:477`).
- The **Save Product** button sits in the header and submits the form (`:490-498`).
- On success: "Custom product created successfully! Redirecting...", then `router.push('/admin/products?type=custom')` after 1.5 s (`:451-456,501-505`).
- Error banner for validation or save errors (`:507-511`).

### 2.3 Sections and fields (all held in form state until saved)
| Section | Fields | Line |
|---|---|---|
| General Information | **Product Title** (required); **SKU** (optional, auto `print-<id6>`); **Category** (required select); **Fulfillment Eligibility** (Inherit from Category, recommended / Both / Courier only / Pickup only); **Base Price ($ CAD)\*** (default 10.00); note "Fulfillment options are enforced automatically during customer checkout."; **Short Description** (required); **Long Description / Specifications** (required) | `:517-589` |
| 1. Print Sizes Matrix (Auto-Added) | Rows: Size label (what the customer sees), Imposition (cuts per sheet), Paper cost per M ($). **+ Add Size** (default "New Size", 2, $30). A row can be deleted only while there are more than 1. Defaults: 8.5×11 (2, $40), 11×17 (1, $75), 4×6 (4, $25), 5.5×8.5 (4, $35) | `:36-41,185-207,591-690` |
| 1b. Quantity Presets | Rows: label and numeric value. Changing the value **auto-rewrites** the label to "N Units" and the id. **+ Add Quantity**. A row can be deleted while there are more than 1. Defaults: 50 / 100 / 250 / 500 / 1000 / 2500 / 5000 | `:58-66,162-183,~690-765` |
| 2. Sides / Pages | A **Sides \| Pages** switch. Switching **resets the list** (Sides gives 1 Sided / 2 Sided; Pages gives 8 to 36 in steps of 4). With Pages, an **"⚡ Auto-Fill Page Ranges"** bar: 8 to 36 (step 4), 40 to 400 (step 2), 8 to 64 (step 4). **+ Add** goes to the next value (+4 for pages, +1 for sides). Rows: name and "Val". Delete while more than 1 | `:43-47,209-260,~770-925` |
| Cover Paper Stock Matrix (Pages only) | "Optional / Separate Covers". Rows: paper type name, imposition, cost per M. **+ Add Cover Stock**. Rows can be deleted down to zero; empty state "No separate cover stocks configured…". Default 100lb Gloss Cover (1, $125.25) | `:48-50,338-360,~927-1015` |
| 3. Print Mode | "Determines Click Charge". Rows: name and a type select (Colour Rate / B&W Rate). **+ Add**. Delete while more than 1. Defaults: Colour, Black & White (Grayscale) | `:52-55,262-281,~1020-1060` |
| Live Backend Pricing Validator | The formula text "Cost = (Sides × Cost/M ÷ 1000) + (Clicks × Click Charge)". Test Quantity (500), Test Size, Test Sides/Pages, Test Mode (shows the click rate), and Test Cover (Self or Separate, Pages only). The result cards: flat = 1 Press Clicks, 2 Click Cost, 3 Paper Cost; pages = 1 Booklet Sheets, 2 Inside Clicks, 3 Paper Cost. Then 4 Total Job Cost and 5 Customer Selling Price (per unit, multiplier and base). **View Step-by-Step Breakdown Modal** opens §6.1. Computed locally with `calculateCustomPrintPrice` and no server call. The simulator uses **only the first cover stock** | `:362-378,~1075-1220` |
| Additional Custom Options (Optional) | **+ Add Option Group**. Per group: name (required), choices (name, required; `+$` upcharge), **Add Choice Row**, delete a choice (while more than 1), delete the group. Empty state: "No extra options. Only the standard Custom Print engine variants…" | `:283-336,~1225-1295` |
| Storefront Images (right column) | Grid; the first is labelled "Hero Image". A trash button removes from the list (local only). The **upload** input (`image/*`; the text says up to 5 MB, but **nothing enforces it**) calls `POST /api/admin/upload`, which goes to **Cloudinary** folder `apex-storefront` and **uploads immediately** to the live Cloudinary account, even if the product is never saved | `:124-160,1298-1370`, `app/api/admin/upload/route.js` |

### 2.4 Save: `setDoc(products/{autoId})`, **writes LIVE**
- Validation: a category is required; at least 1 size; option groups need a name and at least one choice, and every choice needs a name (`:386-412`).
- Payload: `id, isCustom, isCustomPrint, isVisible:true, name, sku, shortDescription, longDescription, description, categoryId, basePrice, pricing.startingPrice, images, customPrintSizes, quantityOptions, sidesPagesType, sidesPagesOptions, coverPaperOptions, printModeOptions, options, useCustomMarkup, markupPercent, fulfillmentOption, needsAttention, createdAt` (`:420-448`).
- `needsAttention` is set automatically when there are no images or both descriptions are empty (`:418`).
- **Hidden state:** `useCustomMarkup` (false) and `markupPercent` (35) are saved, but this page has **no UI** for them (`:86-88,443-444`). The markup and sale UI is only on the edit page.

---

## 3. `/admin/products/[id]`: Edit Product (synced SinaLite and custom)

File: `P/products/[id]/page.js` (1750 lines). One page, with two very different forms depending on `product.isCustom`.

### 3.1 Load
- `categories` (client) and `GET /api/admin/custom-print-settings` in parallel, then `getDoc(products/{id})` (`:107-203`).
- **Synced product**: also `fetch('/api/product/{id}/options')` (public route) to count the "Live Options" groups (roll labels: their group count + 1) (`:183-189`). This route reads the `sinaliteCatalog/{id}` Firestore cache. **If that cache is missing, it calls SinaLite `getProductDetails` and writes the cache** (`lib/sinalite-catalog.js:85-92`). So opening the page can call SinaLite (read-only).
- Field load rules: short and long descriptions fall back to `description`; `isVisible` defaults to true; `markupPercent` defaults to 35; `fulfillmentOption` defaults to `inherit`. Custom: `basePrice` or `pricing.startingPrice`, the custom print arrays (defaults when empty), and `sidesPagesType` (guessed as "pages" if any option name contains "page"). Synced: `name` (or `sinalite.name`), `categoryOverride`, `pricing.startingPriceOverride`, `optionOverrides` (`:134-190`).
- States: "Loading product details..." (`:553-559`). Not found: "Product not found in Firestore." with **Back to Catalog** (`:192,561-572`). Load error: "Failed to load product data." (`:196`).

### 3.2 Header
- Breadcrumb **Back to Custom Products** (`?type=custom`) or **Back to Product Catalog** (`?type=synced`) (`:577-580`).
- H1 "Edit Product". A sub-line with a "Custom Print Product" or "Synced API Product" badge, the name and the SKU (`:586-599`).
- **Save Product** button ("Saving Changes..." while it runs). Success: "Changes saved successfully!" Error banner (`:601-622`).

### 3.3 Tabs: `AdminProductTabs`
- **Product details** (`details`, the default) and **Google Merchant** (`merchant`). State only; **no query param** (`:25,624-625`, `components/admin/AdminProductTabs.js:6-9`).
- The details form is only **hidden** (`display:none`) while Merchant is open, so unsaved edits survive a tab switch (`:627`).

### 3.4 Details tab: left column
| Card | Shown for | Fields and actions | Line |
|---|---|---|---|
| Product Information | both | A badge ("Custom In-House Product" or "SinaLite Synced Product"). **Product Name** (custom: required; synced: "Storefront Title Override", with `sinalite.name` as the placeholder). Custom: **SKU** (required). Synced: read-only **API SKU**, **API Category**, **Live Options: N groups** | `:632-681` |
| Short Description (Summary) / Long Description (Detailed Specs) | both | Two textareas | `:684-708` |
| **Customer Options (Product Page)**: `OptionOverridesEditor` | synced only | See §3.6 | `:711-719` |
| 1. Print Sizes Matrix; 1b. Quantity Presets; 2. Sides/Pages (with Auto-Fill and Cover Paper Stock Matrix); 3. Print Mode; Live Backend Pricing Validator (with **View Step-by-Step Breakdown Modal**); Additional Custom Options | custom only | Same as §2.3 (same defaults, handlers and simulator). The page-range, add and remove rules are identical | `:722-1426` |
| Storefront Images | both | Grid ("Image N", the first "(Hero)"). Trash removes from the list (saved on **Save**). Upload goes to `POST /api/admin/upload` (**Cloudinary, immediate**). "Supports PNG, JPEG, WEBP files up to 5MB" (not enforced). Order = array order; there is **no reorder control** | `:205-241,1429-1502` |

### 3.5 Details tab: right column
| Card | Fields | Line |
|---|---|---|
| Storefront Settings | **Storefront Visibility** toggle ("Active Storefront Product" / "Hidden from Storefront"). **Storefront Category** select (custom: `categoryId`; synced: `categoryOverride`; "" = none). **Fulfillment Eligibility** (inherit / both / shipping_only / pickup_only). **Display Priority Order** (lower shows first). **Base Setup Price ($ CAD)\*** (custom) or **Starting Price Override ($ CAD)** (synced). The synced hint shows `pricing.auto.price`, the **automatic starting price** (cheapest combination, updated daily; used on cards and Google; the override is only a fallback) | `:1508-1611` |
| Pricing & Markup Settings | Checkbox **Enable Product Specific Markup Override**, then **Custom Markup Percentage (%)** (placeholder 35). Note "Overrides Category markup and Sitewise global markup." / "Currently following standard Category or Sitewise markup hierarchy." | `:1614-1647` |
| Sale Price | **Discount Percentage (% off selling price)**, 0 to 99, step 0.5. A **SALE ACTIVE** badge. A live **Regular → Sale** preview, worked out from `basePrice \|\| startingPriceOverride \|\| startingPrice` (a local estimate, not the real price engine). **Remove Sale** clears the field. Hierarchy text: product → category → sitewide | `:1650-1713` |
| SinaLite Details | synced only, read-only: SinaLite Category, SKU Prefix, Option Groups Count, **Last Synced At** (`lastSyncedAt`, as a Timestamp or a value) | `:1716-1738` |

### 3.6 `OptionOverridesEditor` (synced products): `components/admin/OptionOverridesEditor.js`
- Loads `GET /api/product/{id}/options?raw=1` (admin-gated: `requireAdmin` when `raw=1`), which returns `rawGroups` and `autoModel` (`:18-30`, `app/api/product/[id]/options/route.js:25-30`). Same SinaLite cache rule as §3.1.
- States: an error message, or "Loading supplier options…" (`:45-52`).
- Explanation: automatic rules run first (single-choice groups hidden, labels cleaned, long lists become dropdowns). Hidden groups keep their default, so pricing and orders still receive every option (`:58-61`).
- A live **"Customer sees:"** preview line: label (display type, option count) → … (`:63-68`, using `buildOptionModel`).
- One collapsible `<details>` per supplier group. Summary: eye or eye-off, the label, `supplier group "key" · N options`, plus "auto-hidden (single choice)" and "hidden by admin" (`:70-84`).
  - **Group label** (text). **Default option** select ("Automatic (…)" or any option). **Hide this group from customers** checkbox (`:86-101`).
  - A table per option: supplier name and `#id`, **Customer label**, **Hide**, **★ Recommended** (`:104-132`).
- Kept in form state. Saved by **Save Product** as `optionOverrides: sanitizeOverrides(...)` (`P/products/[id]/page.js:534`).
- Roll-label products: the API returns empty `rawGroups` and `autoModel.groups`, so the editor shows only the explanation.

### 3.7 Save (`updateDoc(products/{id})`, **writes LIVE**) (`:460-551`)
- `needsAttention` is recomputed: no images, or both descriptions empty (`:468`).
- **Custom**: validates option groups the same way as /new. Writes `name, sku, shortDescription, longDescription, description, categoryId, basePrice, pricing.startingPrice, displayOrder, isVisible, images, isCustomPrint:true, customPrintSizes, quantityOptions, sidesPagesType, sidesPagesOptions, coverPaperOptions, printModeOptions, options, useCustomMarkup, markupPercent, saleDiscountPercent (null when blank), fulfillmentOption, needsAttention` (`:488-515`).
- **Synced**: writes `name (null when blank, which falls back to the SinaLite name), shortDescription, longDescription, description, categoryOverride (null when blank), displayOrder, isVisible, images, useCustomMarkup, markupPercent, saleDiscountPercent, fulfillmentOption, needsAttention, pricing.startingPriceOverride (null when blank), optionOverrides` (`:519-537`).
- After saving, it re-reads the doc and refreshes `product` (`:541-544`).
- **Never touches** the `sinalite.*` fields, `pricing.auto`, `lastSyncedAt` or the SinaLite job transmission. Keep it that way (the SinaLite connection is critical).

### 3.8 Google Merchant tab: `components/admin/MerchantListingTab.js` (`source="print"`)
Saved **apart from the product**; saving here never changes `products/{id}` (`:3-5`).
- Load: `GET /api/admin/merchant/listing?source=print&id={id}`. States: an error message, or a spinner (`:39-54,85-86`).
- **Status**: "In website feed · N item(s)" or "Not in website feed". **Website feed** select (Default (included or not) / Include / Leave out). **Merchant Center item ID** (placeholder: the SKU). `GoogleStatus` shows live Merchant Center state (Approved, Pending, Disapproved, Not showing), 30-day clicks and impressions, per-item issues and fixes, checks, and Google's suggested price with the predicted change in clicks. Plus the hints "Connect Merchant Center in Admin → Settings" and "Not found in Merchant Center". A notice to remove the item from its old Merchant Center source before including it, so it is not listed twice (`:94-124,398-449`).
- **Title & description**: Title (with a /150 counter), Description (5000). The automatic values show as placeholders (`:147-160`).
- **Price**: print with an automatic start price shows "Automatic: $X · on sale $Y (Z% off)", the cheapest-combination labels and the **last checked** date (checked against SinaLite about once a week). Otherwise: a warning that the automatic price is missing ("Admin → Sync → Calculate Starting Prices"), plus **Google price**, **Sale price**, **Sale starts** and **Sale ends** (`:162-200`).
- **Product details for Google**: Brand, GTIN, MPN, Has a GTIN/MPN? (auto / yes / no), Google product category, Product type, Condition, Age group, Gender, Colour, Size, Material, Pattern/finish (`:203-239`).
- **Highlights & specifications**: highlights list (up to 10; **Add highlight**; **Start from automatic**) and specification rows (section, name, value; **Add specification**; **Start from automatic**, up to 20) (`:242-254,340-397`).
- **Images**: Main image URL, Lifestyle image URL, Extra image URLs (one per line) (`:256-268`).
- **Shipping & ads**: Shipping weight (kg), Handling days min and max (placeholders from settings), Multipack, **Custom label 0 to 4**, and a destination checkbox for each `DESTINATIONS` entry ("Show in …") (`:270-296`).
- **What Google receives** preview table: item ID, title (a link to the storefront page, domain stripped), price, and status ("Ready" or the list of problems). Up to 12 rows, then "…and N more" (`:298-328`).
- **Save Google Merchant details** calls `POST /api/admin/merchant/listing {source,id,listing}`. Message: "Saved. Google picks it up on the next feed fetch." or, on localhost, "**Saved (localhost: saved to the local test file only, not the live site)**" (`:62-81,330-334`). **This is the only local-only save path in this scope.**

---

## 4. `/admin/categories`: Categories, Mega Menu, Homepage Products

File: `P/categories/page.js` (1119 lines). `Suspense` fallback "Loading Categories..." (`:1113-1118`).

### 4.1 Query-string and tabs
- `?tab=taxonomy` (the default for anything else), `?tab=megamenu`, `?tab=featured`. Tab buttons call `router.push('/admin/categories?tab=…')` (`:33-34,366-444`).
- Tab labels: **Categories Taxonomy (N)**, **Header Mega Menu** (with a green "**Live**" chip), **Homepage Products** (`:386,409-419,443`).
- The header H1 and subtitle change per tab. **+ Create Category** shows only on the taxonomy tab and toggles the create form (`:330-356`).

### 4.2 Taxonomy tab: data
- `query(categories, orderBy('displayOrder','asc'))`, client side (`:131-146`). **Note:** categories without a `displayOrder` field are left out by Firestore `orderBy`. The other loaders (`getDocs` without order) include them.
- Loading: "Loading categories...". The error banner is shared by create and edit (`:454-458,726-729`).

### 4.3 Create Category form (inline card) (`:461-722`)
Fields: **Category Display Name** (required); **Category ID / Slug** (required, slugified `[^a-z0-9-_]` → `-`); **Parent Category** (None = top level); **Category Fulfillment Eligibility** (Both / Courier only / Pickup only; no "inherit" here); **Catalog Order Index**; **Home Page Order Index**; **Show on Home Page** checkbox; **Enable Category-Specific Custom Markup**, which reveals **Markup Type** (Flat Percentage / Quantity Tiers), **Category Markup %** and **Setup Charge ($ CAD)**; with Tiers, a **Quantity Tier Table** (min, max, %; **+ Add Tier** continues from the last max; delete while more than 1; defaults 1–25 at 45%, 26–100 at 35%, 101–500 at 25%, 501–99999 at 20%); **Category Description**; **Hero Banner Image** (upload goes to `POST /api/admin/upload` → Cloudinary immediately; preview with a trash button that clears it); **Category FAQs Accordion items** (**Add FAQ Item**, question and answer both required, delete).
- **Create Category** checks `getDoc` and refuses a duplicate id ("A category with ID … already exists."), then `setDoc(categories/{slug})`. **Writes LIVE** (`:261-323`). **Cancel** hides the form.
- **Bug to keep or fix knowingly:** after creating, `newQuantityTiers` is not reset (`:299-314`).

### 4.4 Category list cards (read mode) (`:1043-1100`)
Each card: name; **Slug: id**; **Parent: name**; **Catalog Order: N**; "Visible on Home" or "Hidden on Home"; **Category Markup: N% (Tiers or Flat)** or "Using Sitewise Default Markup"; **FAQs: N**; the description (or "No custom description provided yet."); a hero image thumbnail; and the **Edit Category** button. **There is no delete for categories** (by design today).

### 4.5 Edit Category (inline, replaces the card) (`:740-1042`)
Everything in the create form, except the slug (not editable) and with the parent list excluding itself. Plus a **"Landing page & Google"** block for `/print/<slug>` (`:861-909`):
- Note: "A page is indexed by Google once it has 4+ products or an intro. The FAQs also appear on the page, with FAQ structured data."
- **Intro text (under the heading)**, max 3000 → `introText`.
- **Search title (n/70)** → `seoTitle`. Placeholder "{name} | Custom Printing in Canada | Apex Workwear".
- **Search description (n/160)**, max 170 → `seoDescription`.
- Collapsible **"Main Category Template Overrides (optional)"**: **Eyebrow** (80), **Hero H1** (120; reads `h1 \|\| seoHeading`), **Hero Intro (2-3 lines)** (500 → `intro`), **Primary CTA Label** (60), **Secondary CTA Label** (60), **Secondary CTA URL / tel:** (200), **Shop-by-Type Tile Image URL** (500 → `tileImage`).
- **Save Category** calls `updateDoc(categories/{id}, {...all fields, trimmed and sliced})`. **Writes LIVE**, then closes and reloads (`:217-259`). **Cancel** closes without saving.
- Loading an existing category maps `fulfillmentOption` through `resolveFulfillment` (an unknown value becomes "both") (`:176`, `lib/fulfillment.js`).

### 4.6 Header Mega Menu tab: `components/admin/AdminMegaMenuManager.js` (801 lines)
- Load `GET /api/admin/mega-menu`. It returns `settings/megaMenu.items`, or a menu **auto-built** from the categories (`buildMegaMenuFromCategories`). On error, `DEFAULT_MEGA_MENU` (`:40-60`, `app/api/admin/mega-menu/route.js:5-40`). Loading: "Loading Mega Menu settings..." (`:239-246`).
- **Auto-Sync from Database**: a `confirm()` ("…custom spotlight banners will be reset…"), then the menu is regenerated from the categories **in the editor only**. Info message: "Click 'Save Changes' to apply." (`:87-93,273-290`).
- **Save Mega Menu** calls `POST /api/admin/mega-menu {items}`, which writes `settings/megaMenu {items, updatedAt}`. **Writes LIVE** to the storefront header (the `megaMenu` doc is publicly readable). Messages: success, error and info banners (`:63-84,292-333`). The API also supports `{resetToDefault:true}` (deletes the doc), but **no button uses it** (`route.js:52-56`).
- Per menu item (top-level header category) (`:337-745`):
  - **Move up / down** arrows (disabled at the ends); the moved item is expanded.
  - Icon (`getMegaMenuIcon`), name, a **badge** chip (HOT shows red), a **Hidden** chip.
  - **Active/Hidden toggle** (`enabled`) and **Remove** (`confirm()`).
  - The **Custom Apparel** item (`isApparelMenu`) is **not expandable**: "Dropdown is automatic: built from the apparel categories (Apparel Taxonomy)". It can only be moved, hidden or removed (`:339-343,425-428`).
  - Expand/collapse by clicking the row or the chevron (only one at a time; the first is expanded by default).
  - Expanded editor: **Display Name**, **Category Slug / ID**, **Destination URL** (default `/products?category=<id>`), **Badge** (forced to uppercase; e.g. HOT, POPULAR, NEW), **Icon** select (`AVAILABLE_ICONS`) (`:489-555`).
  - **Dropdown Subcategories (N)**: **Pull Subcategories from Database** (children plus grandchildren of this id; `alert()` if there are none), **+ Add Subcategory**, and rows of name, href and desc with a delete button (`:557-665`).
  - **Right-Side Spotlight Feature Card**: Banner Title, CTA Button Text (default "Explore Now"), CTA Destination Link, Accent Color (text, default `#f97316`), Banner Description. `bgGradient` is set when an item is added but **cannot be edited** (`:667-740,142-158`).
- **Add Category from Database**: a select of the root categories not yet in the menu. It adds an item with its children as subcategories and a default spotlight. Empty: "All database root categories are already in the mega menu." (`:236-237,747-797`).
- The `onCategoriesUpdated` prop is passed but not used.

### 4.7 Homepage Products tab: `components/admin/AdminHomepageFeaturedManager.js` (451 lines)
- Load: `GET /api/admin/homepage-products` (`settings/homepageFeatured.items`). Also, client side, all of `products` and `apparel_products` where `isVisible !== false`, for the picker (`:39-104`).
- **If nothing is saved yet**, it pre-fills the first 6 products with rotating default badges (Best Seller, Trending, Popular, Top Rated, Featured, Hot Pick, Commercial Choice, Customer Favorite). This is not saved until **Save** (`:21-30,83-97`).
- **+ Add Product Card** adds a placeholder card (an Unsplash image, `/products`) (`:133-144`).
- **Save Homepage Products** calls `POST /api/admin/homepage-products {items}`, which `set(merge)` `settings/homepageFeatured`. **Writes LIVE**. Success disappears after 4 s; errors stay (`:110-131`).
- Per card: **#N**, name, a badge chip; **Move Up / Move Down / Remove** (no confirm). **Sync from Catalog Product** select ("[Print]" or "[Apparel]" name), which fills id, name, category, price ("$x.xx"), image and href (`/products/{id}` or `/apparel/{id}`). Editable: **Display Title**, **Category Subtitle**, **Card Badge**, **Starting Price (or auto)** (free text), **Destination URL**, **Product Image URL** (with a thumbnail) (`:257-446`).
- Loading: "Loading homepage products configuration...". Load error banner (`:98-104,185-192`).

---

## 5. `/admin/pricing`: Costing & Revenue Engine

File: `P/pricing/page.js` (987 lines). `Suspense` fallback "Loading pricing tools..." (`:978-987`).

### 5.1 Query-string and tabs
- `?tab=calculator` (the default), `?tab=custom-print`, `?tab=markups`. A segmented control (`apple-segmented-control`) pushes `/admin/pricing?tab=…` (`:905,921-970`).
- The eyebrow "Costing & Revenue Engine" and the H1 and subtitle change per tab (`:929-947`).
- The page loads `settings/pricing` (client `getDoc`) for the Calculator tab (`:909-919`).

### 5.2 Calculator & Formulas tab: `CalculatorTab` (`:16-199`). **Local only; saves nothing.**
- Inputs: **Base Cost (API / Supplier Price) $ CAD** (10; hint "Raw cost from SinaLite or catalog API"), **Order Quantity** (50), **Setup / Fixed Charge** (sitewide `defaultSetupCharge`), **Test Against Category Markup** (only categories with `useCustomMarkup`, shown as "Name (N%)"), and **Manual Markup Override (%)**, which shows only when no category is selected.
- **Calculate Price**. Markup priority: chosen category, then manual override, then sitewide tiers (by quantity; falls back to the default) or the flat default. 30 is used when nothing else applies (`:42-83`).
- Results: **Markup Source** card (source and applied %); **Per-Unit Price Breakdown** (Base Cost, Markup, Setup Charge, **Selling Price**, **Gross Margin**); **Order Totals (N units)** (Total Revenue, Total Base Cost, **Estimated Profit**). Empty state: "Fill in the inputs and click Calculate Price…".
- Note: this calculator ignores category tiers and setup charges, and the product override.

### 5.3 Custom Print Costing tab: `CustomPrintCostingTab` (`:572-899`)
- Load: `GET /api/admin/custom-print-settings` (`settings/customPrint`, via `getCustomPrintSettings`). Loading: "Loading Custom Print Costing Settings..." (`:593-603,653-659`).
- **Global Custom Print Engine Parameters** form: **Click Colour Charge ($/click)\*** (step 0.001), **Grayscale Click Charge ($/click)\***, **Markup Multiplier\*** (step 0.05; "Price = Base Price + (Cost × Multiplier)").
- **Save Custom Print Settings** calls `POST /api/admin/custom-print-settings`, which writes `settings/customPrint {colorClickCharge, grayscaleClickCharge, markupMultiplier, updatedAt}` with merge. **Writes LIVE**, and the change applies to **every custom print product's price** at once. Success and error banners (`:605-633,663-671,675-745`; `app/api/admin/custom-print-settings/route.js:22-52`).
- **Live Formula Simulator & Validator** (local): Formula Type (Flat/Sides or Booklet/Pages), Test Qty (500), Imposition (2), Paper Cost/M ($67.50), Sides or Total Pages (2), Cover Style (Pages only), Print Mode (shows the rate to 3 decimals), Setup Fee / Base Price ($70). Results: sheets and clicks or booklet sheets, Paper Cost, **Total Job Cost**, **Customer Price**, $/unit and the multiplier. **View Steps Modal** opens §6.1 (`:747-896`).
- Simulator quirks: the unsaved inputs drive it. Its fallbacks are colour 0.05 and multiplier 3.0, with `Math.max(1, multiplier)` (`:635-651`).

### 5.4 Site & Category Markups tab: `MarkupsTab` (`:257-569`)
- Load: `settings/pricing` and all `categories` (client; sorted by `displayOrder`). Loading: "Loading markup settings...". Error: "Failed to load settings." (`:275-301,354-356`).
- **Global Formula Type** radio cards: **Flat Markup %** or **Quantity Tiers** (`:372-398`).
- **Default Values**: **Default Sitewise Markup (%)** (required; hint "30% → $10.00 base = $13.00") and **Fixed Setup Charge ($ CAD)** (`:400-419`).
- **Sitewide Promotional Sale**: **Sitewide Sale Discount (%)** (0 to 99, step 0.5), a **SALE ACTIVE: -N%** badge, **Clear Sale**. Text: product sale discounts override this; **apparel is never affected** (apparel discounts come only from its Volume Tiered Pricing); cards, product pages and checkout show strikethrough prices and red badges (`:421-480`).
- **Quantity Tier Table** (only when Tiers): min, max, markup %; **+ Add Tier**; delete while more than 1 (`:482-511`).
- **Save Sitewise Rules** calls `setDoc(settings/pricing, {globalMarkupType, defaultMarkupPercent, defaultSetupCharge, saleDiscountPercent (null unless between 0 and 100, exclusive), quantityTiers, updatedAt}, {merge:true})`. **Writes LIVE** (client SDK; `settings/pricing` is publicly readable). The success banner disappears after 3 s (`:315-337,360-367,513-516`).
- **Category Markup Overrides** (right column): one `CategoryMarkupRow` per category. A checkbox with the name, a "sub-cat" chip, a % input (shown while enabled) and its own **Save** button. It calls `setDoc(categories/{id}, {useCustomMarkup, markupPercent}, {merge:true})`. **Writes LIVE** per row; failure gives `alert()` (`:202-254,339-352,521-539`). It does **not** edit `markupType`, the tiers or the setup charge; those are only on the Categories page.
- **Pricing Hierarchy** info card: 1 Product Override, 2 Category Override, 3 Sitewise Default. **Sale Discount Resolution**: Product → Category → Sitewide; the first active one wins (`:541-564`). **Note:** the Categories page has no UI for a category sale percent.

---

## 6. Shared components

### 6.1 `HowPriceWasCalculatedModal`: `components/HowPriceWasCalculatedModal.js`
- Used by /new, /[id] and Pricing → Custom Print. Props: `isOpen`, `onClose`, `breakdown` (the `calculateCustomPrintPrice` result).
- `role="dialog" aria-modal`. **Escape closes it**, a backdrop click closes it, and body scroll is locked while it is open (`:11-23,31-38`).
- Content: "How this price was calculated". A numbered list of `steps[]` (number badge, formula, explanation). Footer: **Total Calculated Price $X CAD** and **Got it**.
- Step lists come from `lib/custom-print-pricing.js` (11 steps for flat, 8 for pages; `:190-290`).

### 6.2 `lib/custom-print-pricing.js` (engine, shared with the storefront)
`calculateCustomPrintPrice({quantity, size, sidesPages, sidesPagesType, hasSeparateCover, coverPaper, printMode, basePrice, settings})`. The admin simulators must keep calling the **same** function the storefront uses, so that previews match checkout.

### 6.3 Upload API: `app/api/admin/upload/route.js`
`POST multipart file` goes to Cloudinary (`folder: apex-storefront`, `resource_type: auto`) and returns `{url, public_id}`. Admin only. **No size or type check on the server** (the UI text claims 5 MB). Uploads are never cleaned up when an image is removed or a form is abandoned.

---

## 7. Firestore and API map (what each page touches)

| Target | Read by | Written by | Mode |
|---|---|---|---|
| `products/*` | list, new, [id], featured picker | list (visibility, delete, import), new (`setDoc`), [id] (`updateDoc`) | client SDK, LIVE |
| `categories/*` | all pages | categories create/edit; pricing markups row (merge) | client SDK, LIVE |
| `apparel_products/*` | featured picker (read) | — | client |
| `settings/pricing` | pricing (calculator, markups) | pricing markups | client SDK, LIVE |
| `settings/customPrint` | `/api/admin/custom-print-settings` GET (new, [id], pricing) | same route POST | Admin SDK, LIVE |
| `settings/megaMenu` | `/api/admin/mega-menu` GET | same route POST (`resetToDefault` unused) | Admin SDK, LIVE |
| `settings/homepageFeatured` | `/api/admin/homepage-products` GET | same route POST (merge) | Admin SDK, LIVE |
| `sinaliteCatalog/{id}` | `/api/product/{id}/options` ([id] page, overrides editor) | the same route on a cache miss (after a SinaLite call) | Admin SDK |
| Merchant listing store | `/api/admin/merchant/listing` GET | POST | LIVE in production; **local file on localhost** |
| Cloudinary | — | `/api/admin/upload` | external, immediate |

External services in scope: **Cloudinary** (uploads), **SinaLite** (option details through the catalog cache; read-only), **Google Merchant Center** (status, issues and insights in the Merchant tab). No Stripe, S&S, eShipper, B2 or email in this scope.

---

## 8. Easy to lose in a rewrite (checklist)

1. `?attention=true` deep link (SyncOverview "Need info", "View all") turns on the Needs Attention filter. Tab changes drop it (`P/products/page.js:72,87`).
2. The Advanced Import button is hidden on the Custom tab. An import **update writes `categoryOverride` and `pricing.startingPriceOverride`**, not `categoryId` or `startingPrice`. Created rows become `isCustom:true`. Images write `image`, `imageUrl`, `storefrontImage` and `images` together.
3. Export is **all products** as JSON, not the filtered view.
4. A delete button exists **only for custom products**, with a `confirm()`. Categories have no delete.
5. The edit page's details form stays mounted (hidden) while the Google Merchant tab is open, so unsaved edits survive.
6. `needsAttention` is recomputed on every product save (no images, or no descriptions). It drives "Needs Info" badges and the dashboard counts.
7. Synced products: a blank name or category or price saves as `null`, which falls back to the SinaLite values. "Custom Title" and "Original API" show in the list. The read-only SinaLite Details card shows `lastSyncedAt`. The hint shows the automatic starting price `pricing.auto.price`.
8. `OptionOverridesEditor`: per-group label, default, hide, and per-option label, hide, recommended, with a live "Customer sees" preview. The `?raw=1` admin-only API.
9. Quantity preset value edits **auto-rename** the label to "N Units". The Sides↔Pages switch **resets** the list. Page-range auto-fill buttons (8–36/4, 40–400/2, 8–64/4). The cover stock matrix shows only for Pages, and the simulator uses only the first cover stock.
10. The click-rate defaults differ between client (0.08/×2.0) and server (0.05/×3.0). Saving Custom Print settings changes every custom print price.
11. `/admin/products/new` silently saves `useCustomMarkup:false` and `markupPercent:35`, with no UI there. Sale and markup are only on the edit page.
12. Category edit: the "Landing page & Google" SEO block, including the collapsible Template Overrides (eyebrow, H1, hero intro, 2 CTAs, tile image) and the character limits 70/160/3000/80/120/500/60/200/500.
13. Category create form: no "inherit" fulfillment option (products have it). Duplicate-slug check. Slugify rule.
14. Mega menu: the Custom Apparel item is locked (move, hide, remove only). Auto-Sync and Pull Subcategories (including third level). Badges forced to uppercase. Spotlight card fields. Saving goes live immediately (a "Live" chip on the tab).
15. Homepage Products pre-fills 6 products when nothing is saved. Picking from the catalog sets the href `/products/{id}` or `/apparel/{id}`.
16. Pricing: the Custom Print tab has **no sidebar link**, only `?tab=custom-print`. Category markup rows each save separately (merge). The sitewide sale note says apparel is never affected.
17. Google Merchant tab: "localhost saves to the local test file only" message. The prompt to remove the old Merchant Center source before including an item. Google's suggested price and predicted clicks.
18. Phone card-table labelling (`data-label`) depends on every table having a real `<thead><th>`.
19. Image upload goes to Cloudinary at once, even if the form is never saved. The 5 MB limit is only in the UI text.
20. `orderBy('displayOrder')` on the Categories page hides categories that lack `displayOrder`. Other pages show them. Keep it or fix it knowingly.
