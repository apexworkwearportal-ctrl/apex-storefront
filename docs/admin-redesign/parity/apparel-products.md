# Parity checklist: apparel-products (P5 Apparel catalog + editor, P7 Apparel categories)

Contract: `inventory/apparel-products.md`. Status per item: **KEPT** (file:line in new code) / **MOVED** (where) / **NEW**.

Files:
- **L** `app/[lang]/(site)/admin/apparel/page.js` (+ `page.module.css`)
- **E** `app/[lang]/(site)/admin/apparel/[id]/page.js`
- **N** `app/[lang]/(site)/admin/apparel/new/page.js`
- **ED** `components/admin/apparel/ApparelEditor.js` (+ `.module.css`): the shared form (presentation only; N and E pass their own state and handlers in, logic stays in each page)
- **G** `components/AdminGarmentCalibration.js` (+ `.module.css`): admin only (imported by N, E and `components/admin/SsAdminParts.js`)
- **C** `app/[lang]/(site)/admin/apparel/categories/page.js` (+ `page.module.css`)

Logic check: the state, effects, handlers and save code of N and E (everything from `DEFAULT_SIZES` through the end of `handleSave`) are **byte-identical** to the backup (checked with `diff`). L: the logic is byte-identical except the two `window.confirm` calls, which now use `useConfirm` with the same text. G: everything above `return` is byte-identical (only the unused icon imports and the `CHECKER` constant moved to CSS).

## 0. Access / shell
| Item | Status |
|---|---|
| Admin layout auth / Access denied / staff redirect / route skeleton | KEPT (shell, not touched) |
| `requireAdmin` on every API, `adminFetch` token | KEPT (no API change; same calls) |
| Sidebar active item for `/admin/apparel/<id>` | KEPT (lib/admin-nav.js "Apparel catalog" tab matches every `/admin/apparel/*` except ss/categories) |
| Pages no longer render their own section tabs | KEPT (no tab bar; shell pill tabs) |
| `data-label` on table cells for phone rows | KEPT (real `<thead>` on every table; AdminShell adds labels; cells also set `data-label`) |

## 1. Apparel catalog list (L)
| Item | Status |
|---|---|
| Suspense wrapper + loading fallback | KEPT L:505 (SkeletonPage) |
| No query params read (old `useSearchParams` was unused) | KEPT (unused hooks removed) |
| GET `/api/admin/apparel` primary | KEPT L:55 |
| Client-SDK fallback sorted by name | KEPT L:70 |
| `fetchApparelProducts` refresh after seeding | KEPT L:26, L:280 |
| Loading state | KEPT L:376 (skeleton rows, sr text "Loading apparel catalog...") |
| Load errors console-only | KEPT (quirk unchanged) |
| Header: Add apparel product → `/admin/apparel/new` | KEPT L:343 |
| Export JSON of all loaded products, `apex-apparel-export-YYYY-MM-DD.json`, alert on failure | KEPT L:289-303, button L:334 |
| Seed Sample Apparel only when `products.length === 0`, "Seeding..." | KEPT L:337 |
| Seed confirm text (says 5, seeds 3) | KEPT L:132 (now `useConfirm` sheet, same text) |
| Seed writes with client `setDoc`, 3 items, alert on error | KEPT L:277 |
| Search (name, SKU, short/long desc, case-sensitive ID) | KEPT L:306-322, input L:358 |
| Category filter TaxonomySelect "All Categories", Shop-By included, `pathWithin` | KEPT L:365-371 |
| Columns: product thumb/name/SKU/ID | KEPT L:403-418 |
| Calibration chips Front Calibrated ✓/Uncalibrated ✗, Back only if back image | KEPT L:420-429 |
| "Interactive 2D/3D Mockup Visualizer" static text | KEPT L:429 |
| Sizing & options from legacy `options[]`, "Base sizing only" | KEPT L:432-445 |
| Category `taxonomyLabel(...)` or "Uncategorized" | KEPT L:398 |
| Base price `$x.xx CAD` (startingPrice ‖ basePrice ‖ 0) | KEPT L:449 |
| MOQ `{n ‖ 12} units` | KEPT L:451 |
| Visibility toggle (PATCH, client fallback, optimistic, no confirm) | KEPT L:90-107, button L:455 |
| Edit link → `/admin/apparel/{id}` | KEPT L:467 (also the product name links there, L:405) |
| Delete (confirm text, DELETE `?id=`, client fallback, alert) | KEPT L:109-128 (confirm via `useConfirm`, danger), button L:473 |
| Empty state (filtered list empty) with Create + Seed Starter Apparel Items | KEPT L:380-394 |
| KPI cards (Hand-made products, Visible in shop, Calibrated) | NEW L:347-351 (from loaded list only; the design's "S&S garments added" card is left out: it needs a live S&S read and the meta route has no count) |
| Browse S&S header button | NEW L:342 (`/admin/apparel/ss?tab=browse`) |
| Client paging 25/page with "Showing x–y of z" | NEW L:15, L:478-493 (search, filter and Export still use the full list) |

## 2. Add / Edit apparel product (N, E, ED)
| Item | Status |
|---|---|
| Back link → `/admin/apparel` | KEPT E:657, N (same block) |
| N title/description; E title (product name) + subtitle with category and SKU | MOVED to PageHeader (E:659-661, N:566) |
| Preview on Storefront `/apparel/{id}` new tab (E only) | KEPT E:663 |
| Save button labels; E hides it on Merchant tab | KEPT E:664-670, N:568-570 |
| Discard (back to list, nothing saved) | NEW E:666, N:567 (link only) |
| Success banner (N redirect after 1.2 s; E auto-hide 3 s) | KEPT E:675, N:574 (logic unchanged) |
| Error banner | KEPT E:676, N:575 |
| Loading (E) "Loading apparel product..." | KEPT E:629-636 (skeleton + sr text) |
| Not found / load failure messages | KEPT E:203, E:207 |
| Product details / Google Merchant tabs (`pageTab`, not in URL) | KEPT E:679-686 (Segmented instead of the shared AdminProductTabs, which still has old colours) |
| Form hidden not unmounted on Merchant tab | KEPT E:689 (`hidden` → `display:none`), ED:34 |
| Load from `apparel_products`, fallback `products` | KEPT E:132 (logic unchanged) |
| All field mapping incl. legacy `options[]` sizes/colours | KEPT (logic unchanged) |
| Defaults (sizes, 6 colours, print locations, size chart rows, tiers, N price 28.00 / MOQ 12) | KEPT (logic unchanged) |
| Name (required) | KEPT ED:40 |
| SKU (required); N blank → `APX-APP-####` | KEPT ED:44, N:470 (+ NEW help text on N) |
| MOQ number min 1 required | KEPT ED:47 |
| Fit description | KEPT ED:62 |
| Sizes grid: name, +$ upcharge step .50 min 0, delete, Add Size | KEPT ED:59-92 |
| Load 12 Preset Colors / Add Color | KEPT ED:187-188 |
| Storefront Preview swatches with name(hex) tooltip | KEPT ED:193-197 |
| Colour row: picker, name, hex (mono), photo count, Color Pictures/Hide Pictures, delete | KEPT ED:205-246 |
| First colour expanded by default | KEPT (state unchanged) |
| Per-colour Front/Back: upload, "Defaults to main" note, Follows Main / Custom Calibrated, Override / Edit Override, Reset to Main, Replace, Remove, per-tile Uploading | KEPT ED:258-345 |
| Size chart: Table / Uploaded Image-PDF (pdf auto-type), editable table cells (no add/remove rows), upload, View current file | KEPT ED:100-176 (Segmented; re-picking "Uploaded" keeps a `pdf` type, as the old radio did) |
| Print locations: label, Upcharge (CAD) +$ step .50, delete, Add Placement Choice; id/sides not editable | KEPT ED:355-395 |
| Short / long descriptions | KEPT ED:399-417 |
| Category TaxonomySelect (no Shop-By, "Choose a category…", hint) | KEPT ED:428-437 |
| Fulfillment Eligibility (inherit / both / shipping_only / pickup_only) | KEPT ED:438-445 |
| Starting Base Unit Price step .01 required | KEPT ED:446-459 |
| Embroidery setup fee, purple state + badge "EMBROIDERY PRODUCT (+$x.xx)", rule text | MOVED into the Category & base price card (as in the design) ED:461-485 |
| E only: Catalog Display Order, Visible in Storefront Catalog | KEPT ED:487-494 (visible is a SwitchRow) |
| Apparel discounts info | KEPT ED:498-502 |
| Volume tiers: Min/Max (blank = Unlimited)/Discount clamp 0-90/Est. unit price/-d% pill/delete (not last)/Reset to Standard/smart Add tier | KEPT ED:504-624 (handlers byte-identical) |
| Garment views Front/Back: upload, chips Calibrated/Uncalibrated, Box W×H, Print Anywhere, Max N", Calibrate/Re-Calibrate, Remove | KEPT ED:626-682 |
| Front upload fills empty gallery | KEPT (logic unchanged) |
| Gallery: Add Photo, delete, empty text, 3-col grid | KEPT ED:684-714 |
| All four upload kinds → POST `/api/admin/upload` | KEPT (logic unchanged) |
| Shared `uploading` flag disables gallery + garment uploads | KEPT ED:672, ED:689 |
| Calibration staged until Save | KEPT (modal only calls `handleSaveCalibration`) |
| Validation (category, ≥1 size, ≥1 colour); HTML required only on Enter | KEPT (logic unchanged; form `onSubmit` ED:34, header Save calls `handleSave` directly) |
| Enter-to-submit | KEPT ED:34 (no submit button, as before) |
| Payload byte-compatible incl. hidden `useCustomMarkup`, `markupPercent`, `saleDiscountPercent`, category fields, duplicated price fields, `needsAttention` | KEPT (save code byte-identical) |
| POST `/api/admin/apparel {id, product}` + client fallback (E `updateDoc`, N `setDoc`) | KEPT E:609-614, N:522-527 |
| N pre-generated id | KEPT N:456 |
| Merchant tab `<MerchantListingTab source="apparel" productId>` | KEPT E:686 |
| N vs E differences (placeholders on N only) | KEPT via `isNew` in ED |
| Calibration wizard lazy-loaded | NEW (next/dynamic in N and E) |

## 2.7 Calibration wizard (G)
| Item | Status |
|---|---|
| Title "Calibrate photo scale — {side}", close X, Cancel | KEPT G:334, G:337, G:713 |
| No Escape / backdrop close | KEPT (own backdrop, no close handlers) |
| Step tabs clickable in any order, check marks | KEPT G:345-358 (ax-step buttons) |
| What are you measuring? + help, per-kind remembered lines | KEPT G:504 (logic unchanged) |
| Drag A/B (axis-locked), drag line, pointer handlers on the backdrop | KEPT G:328, G:383-405 |
| True length *, Size in photo | KEPT G:519, G:531 |
| Snap to edges, reset line | KEPT G:543-546 |
| Scale result card | KEPT G:550-556 |
| Next / Back step buttons | KEPT G:559, G:583, G:704 |
| Collar crosshair click/drag | KEPT G:411-418 |
| Print Anywhere vs Restricted box, drag/resize, label | KEPT G:420-455, G:592-615 |
| Box W/H inputs, presets Chest / Pocket / Full Front / Center | KEPT G:622-657 |
| Limit Maximum Logo Size + inches + warning | KEPT G:669-698 |
| 6" ruler, checkerboard, step hint | KEPT G:470-497 (checkerboard in CSS with tokens) |
| Save Calibration payload | KEPT (logic byte-identical) |
| Phone: bottom sheet, photo above controls, 44 px handles/steps | NEW (CSS module) |

## 4. Apparel categories (C)
| Item | Status |
|---|---|
| Counts from public `/api/apparel/menu?v=`, discarded on version mismatch | KEPT C:143-150 |
| Landing texts GET `/api/admin/apparel/category-pages` | KEPT C:158 |
| Loading: count placeholders while null | KEPT C:15 (skeleton chip instead of spinner) |
| Errors silently ignored | KEPT (quirk unchanged) |
| Title + subtitle with "{total} visible apparel products." | KEPT C:166-172 |
| Info card + link to S&S added | KEPT C:174-181 (link fixed to `/admin/apparel/ss?tab=added`, text "Apparel products › S&S added") |
| Department cards with sub and leaf rows | KEPT C:120-136, C:184 |
| Gender card (audience + Tops/Bottoms), Shop-By trees, What's New, Color with swatch | KEPT C:187-207 |
| Every row opens the storefront in a new tab; greyed when 0; count chip | KEPT C:28-31, C:14-17 |
| Pencil on dept/sub/leaf only, highlighted when text exists, aria-label | KEPT C:33-44 |
| Landing page editor: link `/apparel/{id}`, Google note, Intro (3000), Search title (70, counter, placeholder), Search description (160/170), FAQs Add / Question / Answer / Remove | KEPT C:72-117 (now a `<Sheet>`) |
| Save → POST `/api/admin/apparel/category-pages {id, page}`, cleaned page replaces state, "Saved." / error | KEPT C:57-69 |
| Confirm before the live save | NEW C:82-91 ("Save page text…" then "Save to live page", inline in the sheet footer) |
| "New subcategory" (design) | Left out per GAPS B3 (categories live in code); one-line note C:181 |
| "Page heading" (design) | Left out per GAPS B3 (needs a storefront change); FAQs kept |

## Counts
- KEPT: 101 · MOVED: 2 · NEW: 7 · Left out by decision (GAPS B3): 2 · MISSING: 0
