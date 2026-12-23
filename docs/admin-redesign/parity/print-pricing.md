# Parity checklist: print-pricing (`/admin/pricing`)

New code: `app/[lang]/(site)/admin/pricing/page.js` (P) + `page.module.css` (layout helpers, tokens only).
Old code: backup `app/[lang]/(site)/admin/pricing/page.js` and backup `settings/page.js:731-1017`.
Sources: `inventory/print-products.md` §5, §6.1-6.2, notes 10; `inventory/settings-portal.md` §11; GAPS A4, C4, C6.

Money logic was checked with a script against the backup (CRLF-normalised): the following blocks are **byte-identical**:
`calculate()`, the Calculator state + `fetchCategories`, `MarkupsTab` state + `load()`, `addTierRow`, `removeTierRow`,
`handleTierChange`, Markups `handleSave` (setDoc body), `handleSaveCategory`, `CategoryMarkupRow` state,
custom-print state, custom-print `.then(data => …)` loader, custom-print `handleSave` (POST body),
`activeClickCharge` / `activeMultiplier` / `calculateCustomPrintPrice({...})` call, and the page-level `settings/pricing` loader.

## Page / routing
| # | Item | Status | Where |
|---|---|---|---|
| 1 | `?tab=calculator` (default when no tab) | KEPT | P:805, P:822 |
| 2 | `?tab=custom-print` | KEPT | P:805, P:823 |
| 3 | `?tab=markups` | KEPT | P:805, P:824 |
| 4 | Segmented tab bar pushing `/admin/pricing?tab=…` | MOVED | shell pill tabs from `lib/admin-nav.js:46-49` (page no longer renders a tab bar; `useRouter` removed) |
| 5 | Eyebrow + per-tab H1 + subtitle | MOVED | per-tab `PageHeader` (design wording): P:108, P:354, P:652 |
| 6 | Page loads `settings/pricing` for the Calculator | KEPT | P:808-818 |
| 7 | Suspense fallback "Loading pricing tools..." | KEPT | P:832 (skeleton + sr text) |

## Calculator (`?tab=calculator`), local only, saves nothing
| # | Item | Status | Where |
|---|---|---|---|
| 8 | Base cost input (10, step 0.01) + hint "Raw cost from SinaLite or catalog API" | KEPT | P:113-115 |
| 9 | Order quantity (50) | KEPT | P:116-118 |
| 10 | Setup / fixed charge (initial = sitewide `defaultSetupCharge`) | KEPT | P:40, P:119-121 |
| 11 | Test against category markup (only `useCustomMarkup` categories, "Name (N%)"), resets override | KEPT | P:123-134 |
| 12 | "Loading categories..." while loading | KEPT | P:125 |
| 13 | Manual markup override (%) only when no category chosen | KEPT | P:135-141 |
| 14 | Calculate price button + markup priority/30 fallback math | KEPT | P:63-104 (identical), P:142 |
| 15 | Markup source card (source + applied %) | KEPT | P:149-153 (inside Result card) |
| 16 | Per-unit breakdown: Base cost, Markup (N%) +$, Setup charge +$, Selling price $ CAD, Gross margin (green >20% else orange) | KEPT | P:155-169 |
| 17 | Order totals (N units): Total revenue, Total base cost -$, Estimated profit | KEPT | P:171-180 |
| 18 | Empty state "Fill in the inputs and click Calculate price…" | KEPT | P:183-188 |
| 19 | GAPS C4: no sale line (calculator does not use checkout engine) | KEPT | no sale row; note at P:181 |

## In-house formula (`?tab=custom-print`) = old Pricing tab + old Settings card (§11)
| # | Item | Status | Where |
|---|---|---|---|
| 20 | Load `GET /api/admin/custom-print-settings` (same URL, adminFetch) | KEPT | P:572 |
| 21 | Loading "Loading Custom Print Costing Settings..." | KEPT | P:662-664 (skeleton + sr text) |
| 22 | GAPS C6: on load error show an error, not the client defaults | NEW | P:574-586 (non-OK / `{error}` -> error), P:667-676 `ErrorState` + Try again; form and simulator hidden so client defaults can never be saved or shown |
| 23 | Colour click charge* (step 0.001, required) | KEPT | P:692-696 |
| 24 | Grayscale click charge* (step 0.001, required) | KEPT | P:697-701 |
| 25 | Markup multiplier* (step 0.05, required) + "Price = Base Price + (Cost × Multiplier)" | KEPT | P:702-706 |
| 26 | Settings-card hints ("per colour pass", "per B&W pass", "2.0 = 2x Cost") | MOVED | merged into the help text P:692, P:697, P:702 |
| 27 | Save Custom Print Settings / Settings "Save Pricing Settings" (both: POST same URL, same body `{colorClickCharge‖0.08, grayscaleClickCharge‖0.02, markupMultiplier‖2.0}`) | KEPT | `handleSave` P:592-618 (identical); button "Save formula…" P:654-657 (form submit, `required` validation kept) |
| 28 | Confirm before saving ("changes every custom print price") | NEW | P:621-630 (useConfirm, PLAN P4) |
| 29 | Success "Custom Print pricing engine settings saved successfully!" / error banner | KEPT | P:683-684 (Note) |
| 30 | Live simulator: Formula type (sides/pages) | KEPT | P:723-728 |
| 31 | Test qty (500) | KEPT | P:729-731 |
| 32 | Imposition (2) | KEPT | P:732-734 |
| 33 | Paper cost/M ($67.50) | KEPT | P:735-737 |
| 34 | Sides (1 or 2) / Total pages label switch | KEPT | P:738-740 |
| 35 | Cover style Self/Separate (pages only) | KEPT | P:741-747 |
| 36 | Print mode with rates to 3 decimals (unsaved values, 0.05/0.02 label fallbacks) | KEPT | P:749-754 |
| 37 | Setup fee / base price ($70) | KEPT | P:755-757 |
| 38 | Simulator uses unsaved inputs, fallbacks 0.05 / ×3.0, `Math.max(1, …)`, same `calculateCustomPrintPrice` as checkout | KEPT | P:632-650 (identical) |
| 39 | Results flat: sheets needed (qty ÷ imp), clicks (sheets × sides) + click cost, paper cost | KEPT | P:768-771 |
| 40 | Results pages: sheets per booklet (total), inside clicks cost, paper cost | KEPT | P:761-766 |
| 41 | Total job cost, Customer price $ CAD, $/unit, markup multiplier | KEPT | P:774-785 |
| 42 | Settings card formula text "Price = Base + [(Paper Cost + Click Cost) × Multiplier]" | MOVED | P:720 |
| 43 | Settings card "Interactive Backend Calculation Simulator" (Test Qty, Imposition, Paper Cost/M, Sides/Pages, Print Mode, Base Price; rows 1 Press clicks, 2 Click cost, 3 Paper cost, 4 Total job cost, 5 Final customer price + per unit + multiplier) | MOVED | every input and row exists in the Live simulator above (#30-41). Its separate in-browser math (no rounding up of sheets) was **not** copied: it disagrees with the checkout engine, and C6 requires the preview to match checkout. Same fields saved, so nothing is lost. |
| 44 | View Steps Modal (steps[], number, formula, explanation, Total Calculated Price, Got it, Escape + backdrop close) | MOVED | "Show each step" P:787 opens `PriceStepsSheet` P:513-541 (`<Sheet>`, same `simResult.steps`, Done). `components/HowPriceWasCalculatedModal.js` is untouched (storefront still uses it) and is no longer imported here |
| 45 | Design note "now lives only here, Settings links to it" | NEW | P:709-711 |

## Markups and sale (`?tab=markups`)
| # | Item | Status | Where |
|---|---|---|---|
| 46 | Load `settings/pricing` + all `categories`, sorted by `displayOrder` | KEPT | P:250-276 (identical) |
| 47 | Loading "Loading markup settings..." | KEPT | P:341-343 |
| 48 | Error "Failed to load settings." | KEPT | P:271, shown P:365 |
| 49 | Global formula type radio: Flat markup % / Quantity tiers | KEPT | P:370-384 (`ax-choice`) |
| 50 | Default sitewide markup (%) required + hint "30% … $13.00" | KEPT | P:387-391, P:397 |
| 51 | Fixed setup charge ($ CAD) | KEPT | P:392-396 |
| 52 | Quantity tier table (only when Tiers): min, max, markup % (step 0.1 / 1) | KEPT | P:401-428 (`Table`, data-label for phones) |
| 53 | + Add tier (continues from last max) | KEPT | P:406, `addTierRow` identical |
| 54 | Delete tier while more than 1 | KEPT | P:421-425 |
| 55 | Sitewide sale discount % (0-99, step 0.5, placeholder) | KEPT | P:441-450 |
| 56 | SALE ACTIVE badge when > 0 | KEPT | P:435 ("Sale on · N% off" pill, design wording); "No sale" pill otherwise (NEW) |
| 57 | Red card/input while a sale value is set | KEPT | P:433 (`saleOn`), P:449 |
| 58 | Clear Sale (only while set) | KEPT | P:452-454 |
| 59 | Text: product sale overrides; apparel never affected; strikethrough + red badges | KEPT | P:437-439, P:456 |
| 60 | Save Sitewise Rules -> `setDoc(settings/pricing, {...}, {merge:true})`, sale null unless 0<x<100 | KEPT | P:289-311 (identical); button P:357-360 |
| 61 | Confirm before saving sitewide rules (live store prices) | NEW | P:315-325 (rule 7) |
| 62 | Success "Sitewise pricing rules saved!" auto-hides after 3 s | KEPT | P:306, P:364 |
| 63 | Category markup overrides: one row per category, checkbox + name | KEPT | P:196-223, P:487-492 |
| 64 | "sub-cat" chip when `parentId` | KEPT | P:205 |
| 65 | % input while enabled ("% markup for all products in this category") | KEPT | P:206-214 (text as aria-label; "Sitewide" shown when off, design) |
| 66 | Per-row Save -> `setDoc(categories/{id}, {useCustomMarkup, markupPercent}, {merge:true})`, spinner, `alert()` on failure; does not touch tiers/setup | KEPT | P:327-339 (identical), P:217-219 |
| 67 | "No categories found." | KEPT | P:488 |
| 68 | Category search | NEW | P:478-485 (client only; Enter does not submit) |
| 69 | Category paging (25 a page) | NEW | P:343-348, P:496-505; rows are hidden, not unmounted, so unsaved row edits survive search/paging |
| 70 | Pricing hierarchy: 1 Product override, 2 Category override, 3 Sitewide default | KEPT | P:459-466 ("How the rules stack") |
| 71 | Sale discount resolution Product -> Category -> Sitewide, first active wins | KEPT | P:467-468 |

## Cross-cutting
| # | Item | Status | Where |
|---|---|---|---|
| 72 | Dark mode: no hard-coded colours (old #DC2626/#166534/#2563EB/white etc. removed) | NEW | tokens only in P and page.module.css |
| 73 | 390 px: ax-grid2 collapses, side column wraps under main, tables stack, Sheet is a bottom sheet, buttons 44 px | NEW | page.module.css `.split/.side/.touch` |
| 74 | Supplier name "SinaLite" only on admin calculator hint (admin-only page) | KEPT | P:113 |

Counts: KEPT 60 · MOVED 6 · NEW 8 (#22, 28, 45, 61, 68, 69, 72, 73; #56 partly new) · MISSING 0.
