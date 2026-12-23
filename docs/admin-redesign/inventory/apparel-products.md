# Admin inventory: Apparel Catalog products (in-house apparel)

Scope: the Apparel Catalog list, Add / Edit apparel product, Apparel Taxonomy (category landing-page text), and the
components they use (garment calibration wizard, taxonomy picker, product tabs, Google Merchant tab hook-up).
Out of scope (other inventories): `/admin/apparel/ss` (S&S Catalog), Merchant page itself, Apparel Orders.

Abbreviations used for file:line references
- **L** = `app/[lang]/(site)/admin/apparel/page.js` (list, 616 lines)
- **N** = `app/[lang]/(site)/admin/apparel/new/page.js` (create, 1648 lines)
- **E** = `app/[lang]/(site)/admin/apparel/[id]/page.js` (edit, 1770 lines)
- **C** = `app/[lang]/(site)/admin/apparel/categories/page.js` (taxonomy + landing text, 206 lines)
- **G** = `components/AdminGarmentCalibration.js` (calibration wizard modal, 928 lines)
- **TS** = `components/admin/TaxonomySelect.js`, **PT** = `components/admin/AdminProductTabs.js`, **MT** = `components/admin/MerchantListingTab.js`
- **API-A** = `app/api/admin/apparel/route.js`, **API-CP** = `app/api/admin/apparel/category-pages/route.js`,
  **API-U** = `app/api/admin/upload/route.js`, **API-M** = `app/api/apparel/menu/route.js`

N and E are ~95% the same form (copy-pasted). Differences are listed in section 3.

---

## 0. Access / permissions (applies to every page here)

| Layer | Rule | Ref |
|---|---|---|
| Admin layout (client) | Waits for auth (`loading`) and shows "Verifying Apex Administrator Permissions..." spinner; signed-out -> `router.push("/account/login")`; not admin and not an allowed staff path -> full-page **Access Denied** (ShieldAlert, "Go to Account", "Sign Out") | `admin/layout.js:82-136` |
| Staff areas | Only area defined is `merchant` (paths `/admin/merchant`). Staff opening any apparel page is `router.replace`d to their area home. Sidebar items are filtered to the staff's areas, so apparel items disappear for staff | `lib/admin-areas.js:8-16`, `admin/layout.js:45-49,203-205` |
| API gate | Every apparel API route calls `requireAdmin` (admin only; staff never pass). Admin = ID token claim `admin: true` **or** `users/{uid}.role == "admin"` (token verified with `checkRevoked=true`) | `lib/admin-auth.js:24-48,63-72`; API-A:5,34,69,96; API-CP:13,21; API-U:6 |
| Firestore rules (client-SDK fallbacks) | `apparel_products`: read public, write `isAdmin()` (same claim-or-role rule). `settings/*`: read only `pricing`/`megaMenu` publicly, write admin | `firestore.rules:22-27,53-56,60-63` |
| Token attach | `adminFetch` waits `auth.authStateReady()` and adds `Authorization: Bearer <idToken>` | `lib/admin-fetch.js` |
| Route loading skeleton | `admin/loading.js` renders `<AdminSkeleton/>` instantly while any admin page loads (sidebar stays) | `admin/loading.js:1-6` |
| Public menu API used by C | `/api/apparel/menu` is **public**, no auth | API-M:11-17 |

Sidebar entries (section "APPAREL & EMBROIDERY"): Apparel Catalog `/admin/apparel`, S&S Catalog `/admin/apparel/ss`,
Apparel Taxonomy `/admin/apparel/categories`, Add Apparel Product `/admin/apparel/new` (`admin/layout.js:169-176`).
Active-item logic: product edit pages `/admin/apparel/<id>` light up "Apparel Catalog"; ss/categories/new light only their own item (`components/admin/AdminNavList.js:15-21`).

Mobile: the admin layout auto-adds `data-label` to every `<td>` from its `<th>` (MutationObserver) so the list table renders as cards on phones (`admin/layout.js:51-71`). The list table relies on a real `<thead>`.

Deep links INTO this scope from elsewhere:
- Google Merchant page "edit" link -> `/admin/apparel/${id}` for source `apparel` (`admin/merchant/page.js:37`)
- Merchant live status -> `/admin/apparel/${productId}` (`components/admin/MerchantLiveStatus.js:20`)
- From C: link to `/admin/apparel/ss` ("S&S Catalog -> Added products") (C:168)

---

## 1. Apparel Catalog list - `/admin/apparel` (L)

Wrapped in `<Suspense>` with fallback "Loading apparel catalog..." (L:606-616). Imports `useSearchParams`/`useRouter` but **no query-string params are read** (L:14-15). No tabs, no sort control, no pagination (all rows rendered).

### 1.1 Data loading
| Item | Behaviour | Ref |
|---|---|---|
| Primary source | `GET /api/admin/apparel` -> `{success, products}`; server reads all of `apparel_products`, sorts **createdAt desc, then name** | L:48-63; API-A:4-31 |
| Fallback | If API fails / not ok: client SDK `getDocs(collection(db,"apparel_products"))`, sorted by **name** | L:65-80 |
| Refresh after seeding | `fetchApparelProducts()` = client SDK read sorted by name | L:23-46, 277 |
| Loading state | Centered "Loading apparel catalog..." (min-height 300px) | L:389-392 |
| Errors | Only `console.error`; no on-screen error for load failure | L:41-43,76-78 |

### 1.2 Header
- Eyebrow "Dedicated Apparel Module", H1 "Apparel & Garments Catalog", subtitle (L:324-335).
- **Add Apparel Product** link -> `/admin/apparel/new` (L:337-339).
- **Export** button: downloads all loaded products (unfiltered `products`, not the filtered list) as JSON file `apex-apparel-export-YYYY-MM-DD.json` via data-URI anchor; local only, no server call; alert on failure (L:286-300, 340-342).
- **Seed Sample Apparel** button: shown **only when `products.length === 0`** (L:343-352). See 1.5.

### 1.3 Filter toolbar
| Control | Behaviour | Ref |
|---|---|---|
| Search box (placeholder "Search apparel by name, SKU, descriptions, or ID...") | Client-side, case-insensitive on name, sku, shortDescription, longDescription; ID match is **case-sensitive** `p.id.includes(q)` | L:359-374, 303-312 |
| Category filter (TaxonomySelect, leading option "All Categories" = `all`, includes Shop-By groups) | Parses key with `parseTaxonomyKey`; product matches if **any** of `apparelCategoryPaths(p)` is within the chosen path (so a product shows under several nodes; old category ids/names mapped onto the tree) | L:377-385, 314-316 |

### 1.4 Table (columns, per row)
| Column | Content / data source | Ref |
|---|---|---|
| APPAREL PRODUCT | Thumb `images[0]` (42px) or Shirt placeholder; `name`; "SKU: {sku or N/A} • ID: {id}" | L:435-457 |
| GARMENT VIEWS & CALIBRATION | Chip "Front Calibrated ✓ / Uncalibrated ✗" from `garmentViews.front.calibration.isCalibrated`; Back chip **only if `garmentViews.back.image`** ("Back ✓/–"); static text "Interactive 2D/3D Mockup Visualizer" | L:429-430, 460-490 |
| SIZING & OPTIONS | From legacy `options[]`: "{n} Option Matrix Group(s)" + chips "{group.name} ({choices.length})"; else "Base sizing only". NOTE: reads `options`, not the newer `sizes`/`colors` fields the editor writes | L:493-518 |
| CATEGORY | `taxonomyLabel(apparelCategoryPaths(product)[0])` or "Uncategorized" | L:428, 521-533 |
| BASE PRICE | `pricing.startingPrice || pricing.basePrice || 0` formatted "$x.xx CAD" | L:536-538 |
| MOQ | `minimumOrderQuantity || 12` + " units" | L:541-543 |
| VISIBILITY | Toggle button Visible (Eye, green) / Hidden (EyeOff) | L:546-564 |
| ACTIONS | **Edit** link -> `/admin/apparel/{id}`; **Delete** (Trash2, title "Delete apparel product") | L:567-594 |

### 1.5 Actions (all write LIVE Firestore `apparel_products`)
| Action | What it does | Ref |
|---|---|---|
| Visibility toggle | `PATCH /api/admin/apparel {id, isVisible: !current}` -> server `update({isVisible, updatedAt ISO})`. If not ok: **client-SDK fallback** `updateDoc(apparel_products/{id}, {isVisible})`. Optimistic local update after success. No confirm. Errors console-only | L:86-104; API-A:68-93 |
| Delete | `confirm('Are you sure you want to delete apparel product "{name}"? This action cannot be undone.')` -> `DELETE /api/admin/apparel?id=` -> server `doc.delete()`. If not ok: **client fallback** `deleteDoc`. Alert on thrown error. Hard delete, no trash. Does not touch Cloudinary images or merchant listing | L:106-125; API-A:95-118 |
| Seed Sample Apparel / Seed Starter Apparel Items | `confirm("This will seed standard apparel items (Hoodie, T-Shirt, Polo, Jacket, Cap)...")` (text says 5, code seeds **3**: `apparel-heavyweight-hoodie`, `apparel-performance-polo`, `apparel-classic-tee`, all `isVisible: true`, Unsplash images, legacy `options` Size/Color, `garmentViews` with simple calibration). Writes **directly with client SDK `setDoc`** (no API), then reloads. Button label "Seeding..." while running | L:128-284, 343-352, 406-408 |

### 1.6 Empty state
Card with Shirt icon, "No apparel products found.", hint, **Create New Apparel Product** link and **Seed Starter Apparel Items** button. Shown when the *filtered* list is empty (so also when a search has no match - seed button still visible there) (L:393-410).

---

## 2. Add / Edit apparel product - `/admin/apparel/new` (N) and `/admin/apparel/{id}` (E)

### 2.1 Page shell
| Item | N | E |
|---|---|---|
| Back link "Back to Apparel Catalog" -> `/admin/apparel` | yes | E:658-662 |
| Eyebrow / title | "Add New Apparel Product" + description (N:573-581) | "Dedicated Apparel Engine" / "Edit Apparel Product" / "{name} ({sku})" (E:665-676) |
| **Preview on Storefront** link -> `/apparel/{productId}` new tab | no | E:678-685 |
| Header Save button | "Save Apparel Product" / "Creating Product..." (N:583-591) | "Save Changes" / "Saving Changes...", **hidden when Merchant tab is active** (E:686-694) |
| Success banner | "Apparel product created successfully! Redirecting to catalog..." then `router.push("/admin/apparel")` after 1.2 s (N:551-552,596) | "Apparel product updated successfully!" auto-hides after 3 s (E:634-637, 698-702) |
| Error banner | red card with `error` text (both) | E:704-708 |
| Loading | none (`loading` fixed false, N:86-87) | Spinner "Loading apparel product..." (E:646-653) |
| Not found | n/a | "Apparel product not found in database." (E:219-221); load failure "Failed to load apparel product data." (E:222-225) |
| Tabs (PT) | none | **Product details** / **Google Merchant** (`pageTab` state, not in URL) (E:88, 710-711; PT:38-41) |

Layout: 2-column grid form `1.5fr 1fr` (E:713, N:606). Form is hidden via `display:none` (not unmounted) on the Merchant tab, so unsaved edits survive tab switches (E:713).

### 2.2 Loading an existing product (E only) - data mapping
Reads `apparel_products/{id}` with the client SDK; **if missing, falls back to `products/{id}`** (print catalog) (E:145-151). Save always writes to `apparel_products/{id}`, so saving a product loaded from `products` creates it in `apparel_products` (silent migration path).
Field mapping (E:154-218):
- `shortDescription || description`, `longDescription || description`, `displayOrder || 0`, `isVisible` (default true)
- category: first of `apparelCategoryPaths(data)` -> taxonomy key ("" if "all")
- `basePrice` from `pricing.startingPrice || pricing.basePrice || basePrice || "28.00"`
- `saleDiscountPercent`, `embroiderySetupFee` (string or "")
- `tieredPricing` (or defaults), `minimumOrderQuantity || 12`, `fulfillmentOption || "inherit"`, `images`
- `fit || "Semi-fitted"`; `sizes` or **legacy** `options[]` group whose name contains "size"
- `colors` or **legacy** options group containing "color"/"colour" -> hex looked up in the 12-colour preset else `#1E293B`
- `sizeChart.type/url/tableData`, `printLocations`, `useCustomMarkup`, `markupPercent` (default 35), `garmentViews` (merged over empty front/back)

### 2.3 Defaults (both)
- Sizes S, M, L, XL (+$0), 2XL +$3.50, 3XL +$5.00 (E:36-43)
- Colours: first 6 of 12-colour preset (White, Black, Navy Blue, Heather Grey, Royal Blue, Forest Green; full list adds Crimson Red, Maroon, Charcoal, Sand/Khaki, Pastel Pink, Sky Blue) (E:45-58, 117)
- Print locations: Front $0 `["front"]`, Back $0 `["back"]`, Front + Back +$5.00 `["front","back"]` (E:60-64)
- Size chart table rows S-3XL with chest/length/sleeve (E:66-73)
- Volume tiers: 1-24 0%, 25-49 20%, 50+ 30% (E:75-79)
- N: base price "28.00", MOQ 12 (N:100,105)

### 2.4 Left column cards and every field

**Garment Identification** (E:718-751, N:612-646)
- Apparel Product Name (required attr) -> `name`
- SKU (required attr) -> `sku`. N: blank SKU becomes `APX-APP-<last 4 of timestamp>` (N:489)
- Minimum Order Quantity (MOQ) number min 1 -> `minimumOrderQuantity` (saved `parseInt || 12`)

**Sizing & Fit Matrix** (E:754-817)
- Fit Description text -> `fit` (shown under the Size header on the product page; saved default "Semi-fitted")
- Sizes grid: each = name input + "+$" upcharge (step 0.50, min 0) + delete; **Add Size** button. Saved `sizes` with empty names dropped (E:603). Handlers E:354-372

**Color Palette & Swatches** (E:820-1109)
- **Load 12 Preset Colors** - replaces the whole list with the 12 presets (drops per-colour photos) (E:392-394, 831-833)
- **Add Color** - adds "Custom Color" `#3B82F6` (E:375-377)
- "Storefront Preview:" row of round swatches with tooltip name(hex) (E:841-859)
- Per colour row: native colour picker (`hex`), name input, hex text input (monospace), photo-count badge "📷 n photos", **Color Pictures / Hide Pictures** expand toggle (first colour expanded by default, E:139), delete colour (E:879-945)
- Expanded panel "Pictures for "{name}"" with Front View / Back View cards (E:948-1104):
  - Not uploaded: dashed **Upload Front/Back View** (file input png/jpeg/webp), note "(Defaults to main {side} photo)"
  - Uploaded: thumb, status chip "✓ Custom Calibrated" or "⚡ Follows Main (Calibrated/Uncalibrated)"; **Override Calibration / Edit Override** (opens calibration wizard for that colour photo, initial = colour's own calibration or main side calibration); **Reset to Main** (only when overridden; deletes `views[side].calibration`); **Replace** (file input); **Remove** (deletes `views[side]`)
  - Data: `colors[i].views.{front|back}.{image, calibration?}`. A colour photo without its own calibration inherits the main garment calibration (E:460 comment)
  - Upload key `${colorIndex}-${side}` drives per-tile "Uploading..." (E:426-471)

**Size Chart Modal Configuration** (E:1112-1232) - opens when customer clicks "Size chart" on the product page (`components/ApparelSizeChartModal.js`)
- Radio: Formatted Measurement Table (`type:"table"`) / Uploaded Image / PDF Chart (`type:"image"`; becomes `"pdf"` automatically if the uploaded file is a PDF) (E:1124-1143, 340-344)
- Table mode: editable cells Size / Chest (Pit to Pit) / Body Length / Sleeve for existing rows. **No add/remove row buttons** (row count fixed to what was loaded / the 6 defaults) (E:1145-1207)
- File mode: **Upload Size Chart (PDF or Image)** (.pdf, png, jpeg, webp) + "View Current Size Chart File" link (new tab) (E:1208-1231)
- Saved as `sizeChart: {type, url, tableData}` - tableData is saved even in file mode (E:606-610)

**Print Locations & Decoration Options** (E:1235-1283)
- **Add Placement Choice** adds `{id: "custom_<timestamp>", label: "Custom Print Placement", priceUpcharge: 4.50, sides: ["front"]}` (E:397-402)
- Each row: label input, "Upcharge (CAD): +$" (step 0.50), delete. `id` and `sides` are **not editable in the UI** but are saved and used by the customizer (front_back = both sides) (E:1251-1281)
- Saved `printLocations` with empty labels dropped (E:612)

**Descriptions** (E:1286-1308)
- Short Description (Catalog Summary) -> `shortDescription`
- Detailed Specifications & Fabric Breakdown -> `longDescription`; `description` = long || short (E:583)

### 2.5 Right column cards

**Category & Base Price** (E:1315-1387, N:1216-1263)
- Category: TaxonomySelect with `includeShopBy={false}` (no Personal Protection / Responsible groups) and leading "Choose a category…"; hint that Gender, colour, Hi-Vis, UV, Responsible are added automatically from the name/colours (E:1317-1329)
- **Fulfillment Eligibility** select -> `fulfillmentOption`: `inherit` (Inherit from Category, Recommended), `both`, `shipping_only`, `pickup_only` (E:1331-1346). Consumed by `/apparel/[id]` and cart
- Starting Base Unit Price (CAD) step 0.01, required attr -> `pricing.startingPrice`, `pricing.basePrice`, `basePrice` (E:1348-1364, 591-595)
- **E only**: Catalog Display Order -> `displayOrder` (E:1366-1374); **Visible in Storefront Catalog** checkbox -> `isVisible` (E:1376-1386). N always saves `displayOrder: 0`, `isVisible: true` (N:478,506-507)

**Apparel discounts** info card (read-only): apparel is discounted only through Volume Tiered Pricing; site-wide/category/product sales do not apply; product cards show 1-piece price crossed out by best tier price (E:1389-1399)

**Embroidery Setup Fee** (E:1402-1440)
- Setup & Digitizing Fee (CAD) step 0.50 -> `embroiderySetupFee` (0 if blank)
- When > 0: card turns purple and badge "EMBROIDERY PRODUCT (+$x.xx)". Rule text: product shows as **Embroidery** and charges the fee **once per embroidered location** (front+back = 2x); 0/empty = **DTF Print**, no setup charge. Consumed by `lib/apparel-pricing.js`, checkout, cart, customizer, dashboard

**Volume Tiered Pricing** (E:1443-1552) - per-product volume pricing
- Header columns Min Qty / Max Qty / Discount % / Est. Unit Price
- Per tier: Min (int, min 1), Max (blank = "Unlimited (+)" -> `null`), Discount % clamped 0-90, live "Est. Unit Price" = base x (1 - d%) with green "-d%" pill, delete (disabled when only 1 tier)
- **Reset to Standard Tiers** (1-24 0 / 25-49 20 / 50+ 30)
- **Add Volume Tier**: next min = last max + 1 (or last min + 50), max null, discount = last + 10 capped at 60
- Discount is on total quantity across all sizes. Saved `tieredPricing` (E:598). Consumed by `lib/apparel-pricing.js`, `/apparel/[id]`, customizer
- No validation of overlapping/out-of-order tiers

**Garment Views & Calibration** ("High-Precision Setup") (E:1555-1696)
- Front View and Back View cards (subtitle mentions sleeves but only front/back exist)
- Not uploaded: dashed **Upload Front/Back View Photo** (png/jpeg/webp). Uploading the **front** when the gallery is empty also puts it in `images` (E:303-305)
- Uploaded: thumb; chips "✓ Calibrated" / "⚠ Uncalibrated"; when calibrated: "📦 Box: W" × H"" (restricted print area) or "Print Anywhere"; "⚡ Max: N"" (logo size limit); **Calibrate / Re-Calibrate** (opens wizard), **Remove** (resets side to `{image:"", calibration:{isCalibrated:false}}`)
- Saved `garmentViews.{front|back}.{image, calibration}`

**Gallery Photos** (E:1699-1736)
- **Add Photo** (png/jpeg/webp, one file at a time) appends URL to `images`; per-image delete (x) button; 3-col grid
- Empty: "No extra gallery images uploaded. (Front garment view will be used by default)." On save, empty gallery falls back to `[garmentViews.front.image]` (E:600)
- No reorder control; first image = list thumbnail and main image

### 2.6 Uploads (all four upload kinds)
`POST /api/admin/upload` (multipart `file`) -> Cloudinary `upload_stream` folder `apex-storefront`, `resource_type: auto` -> `{url, public_id}` (API-U:5-44). Used by gallery (E:233-265), garment side (E:271-312), size chart (E:314-351), colour photos (E:426-471).
- **Uploads go to Cloudinary (external, LIVE) immediately**, but the product only references them after Save. Removing an image never deletes it from Cloudinary.
- Errors shown in the red banner ("Image upload failed." etc.). Shared `uploading` flag disables gallery + garment uploads together.

### 2.7 Garment calibration wizard modal (G) - "Calibrate photo scale — {side}"
Opened from main view Calibrate (title "Front View (Main)") or colour Override (title "{colour} — {side} View") (E:1741-1767). Full-screen overlay z-index 1100, close X, Cancel. No Escape-key / backdrop close. **Result only goes into page state; nothing is saved until the page's Save button.**

Step tabs (clickable, any order) with check marks when done (G:367-440):
1. **Measure the scale** (G:680-749)
   - "What are you measuring?" select: Chest width (pit to pit, horizontal), Body length HPS to hem (vertical), Shoulder to shoulder (horizontal), Sleeve tip to sleeve tip (horizontal), Something else (free axis) with help text (G:6-12)
   - Per-kind remembered lines when switching kinds (G:48-56,155-167); defaults per kind (G:14-20)
   - Drag handle A/B (axis-locked for horizontal/vertical kinds), drag whole line (G:170-239)
   - True length (in) * (step 0.5), Size in photo (default "M")
   - **Snap to edges** (5%-95% on the axis), reset (RotateCcw to kind default)
   - Result card "Scale: X px per inch", "Garment in photo measures W" wide × H" tall"
   - "Next: mark the collar →"
2. **Mark the collar** (G:751-777): click or drag red crosshair onto high point of shoulder/collar centre (anchor for presets like "Left Chest 8" down"); Next / Back
3. **Printable area & limits** (G:779-906)
   - Radio **Print Anywhere** vs **Restricted Printable Area Box** (drag to move, corner handle to resize, label "Print Area: W" × H"")
   - Box Width/Height (in) inputs; presets **Chest (12"×14")**, **Pocket (4.5"×4.5")**, **Full Front (14"×18")**, **Center Horizontally**
   - Checkbox **Limit Maximum Logo / Artwork Size** + inches (0.5-30, default 5); warning text that the storefront will constrain larger logos
- Always-on overlay: 6-inch verification ruler drawn at the computed scale (G:640-664); checkerboard background; helper hint per step (G:667-675)
- **Save Calibration** payload (G:271-315): `isCalibrated:true, scaleUnitsPerInch, pxPerInch, garmentWidthIn, garmentHeightIn, referenceInches, refKind, calSize, lineStart, lineEnd, anchor, anchorX, anchorY (0-1), hasPrintArea, printArea{x,y,width,height (%), widthIn,heightIn}|null, hasMaxLogoSize, maxLogoSizeIn, maxLogoWidthIn, maxLogoHeightIn, calibratedAt ISO`. Consumed by `components/ApparelVisualCustomizer.js`, `lib/apparel-print-templates.js`, `components/admin/SsAdminParts.js` (same shape for S&S)
- Uses Pointer events + ResizeObserver; image aspect from `naturalHeight/naturalWidth`

### 2.8 Save (both) - writes LIVE Firestore `apparel_products/{id}`
Validation (E:550-566): category must parse (else "Please select a category."), at least one size, at least one colour. HTML `required` on name/SKU/MOQ/price only applies when the form is submitted with **Enter** inside an input (the form has no submit button; the header Save button calls `handleSave` directly and skips HTML validation) (E:686-687, 713).

Payload (E:578-620; N:485-535):
`name, sku, shortDescription, longDescription, description, displayOrder, isVisible, categoryId (taxonomy key), category (category name or "Custom Apparel"), categoryLabel, categoryOverride (= category name), subCategory (leaf label), pricing{startingPrice, basePrice}, basePrice, saleDiscountPercent (kept only if 0<x<100 else null), embroiderySetupFee, tieredPricing, minimumOrderQuantity, images, fit, sizes, colors (with views), sizeChart, printLocations, useCustomMarkup, markupPercent, fulfillmentOption (|| "both"), garmentViews, needsAttention, updatedAt` (+ N: `id, isApparel:true, createdAt`).
- `needsAttention` = no images OR no descriptions OR front not calibrated (E:571-572) - flag used by dashboard/sync overviews.
- **Hidden fields with no UI** that are still loaded and re-saved: `useCustomMarkup`, `markupPercent` (default 35), `saleDiscountPercent` (E:107,126-127,165,210-211,596,614-615). A rewrite that drops them from the payload would reset them (merge write keeps fields only if omitted entirely).
- Path: `POST /api/admin/apparel {id, product}` -> server `set(payload, {merge:true})` with `updatedAt` ISO (and `createdAt` if no id) (API-A:33-66; server needs `product.name` else 400). If the API response is not ok, **client-SDK fallback**: E `updateDoc`, N `setDoc` on the pre-generated doc id (E:629-632, N:544-546).
- N pre-generates the id client-side with `doc(collection(db,"apparel_products"))` (N:474-475).
- No emails, no external services on save. Storefront picks changes up through `/api/apparel/menu` (60 s private cache) and product pages.

### 2.9 Google Merchant tab (E only; component shared with print and S&S products)
`<MerchantListingTab source="apparel" productId={id}/>` (E:711). Loads `GET /api/admin/merchant/listing?source=apparel&id=` and saves `POST /api/admin/merchant/listing {source, id, listing}` - stored apart from the product; saving never changes the product (MT:1-5, 39-82). Sections: status (Website feed default/include/leave out, Merchant Center item ID, Google status), Title & description, Price (Google price, sale price, dates), Product details (brand, GTIN, MPN, identifier, Google category, product type, condition, age group, gender, colour, size, material, pattern), Highlights & specifications, Images (main, lifestyle, extra), Shipping & ads (weight, handling days, multipack, custom labels 0-4, destinations), "What Google receives" preview with problem count. **Local-only behaviour**: on localhost the save goes to a local test file ("Saved (localhost: saved to the local test file only, not the live site).") else "Saved. Google picks it up on the next feed fetch." (MT:75). Full detail belongs to the Merchant inventory.

---

## 3. Differences New (N) vs Edit (E) - keep these
| Topic | N | E |
|---|---|---|
| Merchant tab, Preview link, Back link | no tab / no preview | yes |
| Display order + Visible checkbox | not shown; saved 0 / true | shown |
| Blank SKU | auto `APX-APP-####` | saved blank-trimmed |
| After save | redirect to list after 1.2 s | stays, banner 3 s |
| Write fallback | `setDoc` | `updateDoc` |
| Loads from | nothing | `apparel_products` then `products` |
| Placeholders | example text in name, SKU, size, colour, option, description fields (N:619,630,685,798,1155,1191,1203) | none |

---

## 4. Apparel Taxonomy + category landing-page text - `/admin/apparel/categories` (C)

Purpose text: one category tree (lives in code, `lib/apparel-taxonomy.js`) used by the Custom Apparel menu, `/apparel` filters, S&S Catalog and the Apparel Catalog editor. **The tree itself is not editable here**; products are placed automatically (C:1-6, 153-172).

### 4.1 Data
| Data | Source | Ref |
|---|---|---|
| Product counts per node | `fetch("/api/apparel/menu?v=" + TAXONOMY_VERSION, {cache:"no-store"})` (public). If response `v` != current version, counts are treated as empty `{}`. `total` = visible apparel products (S&S customer form + Apparel Catalog) | C:125-136; API-M:11-40 |
| Landing page text | `GET /api/admin/apparel/category-pages` -> `settings/apparel_category_pages.pages` map `{[categoryId]: {introText, seoTitle, seoDescription, faqs, updatedAt}}` | C:139-143; API-CP:12-18 |
| Loading | spinner next to subtitle while counts are null; count chips hidden while loading | C:160, 15-16 |
| Errors | silently ignored (`.catch(() => {})`) | C:134,142 |

### 4.2 Layout
- H1 "Apparel Taxonomy" + subtitle with "{total} visible apparel products." (C:152-162)
- Info card "Products are placed automatically." with link to **S&S Catalog -> Added products** (`/admin/apparel/ss`); explains multi-placement, that Gender/age, colour, What's new come from the product, and that greyed rows are dimmed in the menu (C:164-172)
- Grid of department cards (`APPAREL_DEPARTMENTS`): department row (bold), sub-category rows (depth 1), leaf rows (depth 2) (C:103-119, 174-176)
- "Gender & Shop By" grid (C:178-202):
  - Gender card: per audience a row linking `/apparel?audience={id}` + Tops/Bottoms rows `/apparel?audience={id}&category={dept}` with counts `aud:{id}` and `aud:{id}|{dept}`
  - Shop-By trees (`APPAREL_SHOP_BY`, e.g. Personal Protection / Responsible) as TreeCards
  - "What's New (added in the last 60 days)" -> `/apparel?new=1` count `new`; Color list with swatch dot, `/apparel?color={id}` count `color:{id}`

Every row (C:26-46): name is a link to the storefront page **in a new tab** (`/apparel/{id}`), greyed when count is 0; count chip (blue when >0, grey 0). Count keys: `dept`, `dept/sub`, `dept/sub/leaf`.

### 4.3 Landing page text editor (modal) - writes LIVE `settings/apparel_category_pages`
- Pencil button on **department, sub-category and leaf rows only** (not Gender, Color, What's New). Pencil is blue when that page already has intro text or FAQs, grey otherwise. aria-label "Edit {name} page text" (C:36-41, 28)
- Page id passed is the node's own id (leaf id alone, not the full path) (C:106,110,112); server accepts only ids known to `isApparelCategoryId` (`lib/landing-pages.js:270`)
- Modal `role=dialog` "{name}: landing page" with link `/apparel/{id}` (new tab), close X (no Escape/backdrop close) (C:69-75)
- Note: "Indexed by Google once the page has 4+ products or an intro. Empty fields use the defaults." (C:76)
- Fields: **Intro text** (textarea, max 3000); **Search title** with live counter /70 (max 70, placeholder "Custom {name} with Your Logo | Apex Workwear"); **Search description** counter /160 (input maxLength 170); **FAQs** list with **Add FAQ**, Question / Answer, **Remove** (C:77-93)
- **Save page text** -> `POST /api/admin/apparel/category-pages {id, page}`; server strips HTML tags, trims to 3000/70/170, FAQ question 300 / answer 2000, drops FAQs missing either part, max 20, stamps `updatedAt`, writes `set({pages:{[id]: page}}, {merge:true})`; returns cleaned page which replaces local state. Status text "Saved." or the error (C:54-68, 94-97; API-CP:20-41)
- Consumers: `lib/landing-pages.js:274-282` (storefront `/apparel/{category}` pages, index/noindex + sitemap), French translations keyed `apparelCategory` -> `settings/apparel_category_pages` with translatable fields introText/seoTitle/seoDescription (`lib/i18n/content.js:18,22`)

---

## 5. Things that are easy to lose in a rewrite
1. **Calibration is staged, not saved**: the wizard only edits page state; the product's Save button persists it. Same for every upload (already on Cloudinary, but not on the product). Leaving the page loses it - there is no unsaved-changes warning today (adding one would be fine).
2. **Per-colour photos with inherit-or-override calibration** (`colors[].views.{side}.image/calibration`, "Follows Main" vs "Custom Calibrated", Reset to Main) - nested inside the colour accordion, easy to flatten away.
3. **Hidden round-tripped fields**: `useCustomMarkup`, `markupPercent`, `saleDiscountPercent`, print-location `id`/`sides`, size-chart `tableData` in file mode, `needsAttention` computation, the five category fields (`categoryId, category, categoryLabel, categoryOverride, subCategory`) and duplicated price fields (`pricing.startingPrice`, `pricing.basePrice`, `basePrice`).
4. **Legacy data reading**: edit page falls back to the `products` collection, and maps legacy `options[]` Size/Color groups into sizes/colours; the list's "Sizing & Options" column still reads legacy `options`.
5. **Embroidery vs DTF switch is implicit**: `embroiderySetupFee > 0` turns the product into an Embroidery product charged per location; there is no separate toggle.
6. **Front garment photo auto-fills an empty gallery** (on upload and on save) and becomes the list thumbnail.
7. **Category landing-page text lives on the Taxonomy page** (pencil per node), not on a product or category edit screen; also drives Google indexing and French translations.
8. **Volume tier helpers**: Reset to Standard, smart Add Tier (next min, +10% capped 60), discount clamp 0-90, last tier cannot be deleted, live estimated unit price.
9. **Calibration wizard details**: per-kind remembered lines, axis-locked handles, Snap to edges, 6" ruler overlay, print-area presets (Chest / Pocket / Full Front / Center), max logo size.
10. **Client-SDK fallbacks** on every write (toggle, delete, save) and the **Seed** button that writes directly with the client SDK, shown only when the catalog is empty. The seed confirm text says 5 items but seeds 3.
11. **Merchant tab** on edit hides the Save Changes button and keeps the details form mounted (edits survive tab switches); its save is separate and local-file-only on localhost.
12. **Enter-to-submit** in any details input triggers save (form `onSubmit`), with HTML `required` checks only on that path.
13. Taxonomy counts are discarded when the menu API's `v` differs from `TAXONOMY_VERSION`; rows open the **storefront** in a new tab (they are not admin links).
14. Export downloads all loaded products (ignores the current search/filter).

## 6. Known quirks (current behaviour, for the redesign to decide on - not features to copy blindly)
- List load errors, toggle errors and taxonomy fetch errors are console-only.
- Header Save skips HTML `required` validation; if the API rejects (e.g. missing name, 400) the client fallback still writes.
- List sort differs by source (API: newest first; fallback/after seed: by name).
- Search ID match is case-sensitive.
- Size chart table has no add/remove row.
- "Interactive 2D/3D Mockup Visualizer" in the list is static text; card subtitle mentions sleeves but only front/back exist.
- Upload helper sets the `Authorization` header twice (manual + adminFetch); harmless.
