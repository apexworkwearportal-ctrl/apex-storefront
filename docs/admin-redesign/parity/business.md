# Parity checklist: business package (Tax report, Users and access, Sync)

Inventory: `inventory/shop-business.md` §0 (shared), §4 Sync, §5 Tax, §6 Users, §7 items 4-6, 11, 12, 15.
`T:` = `app/[lang]/(site)/admin/tax-report/page.js`, `U:` = `users/page.js`, `S:` = `sync/page.js`, `O:` = `components/admin/SyncOverview.js`.
Line numbers are the new code. Handler code (load/pickMonth/downloadCsv; fetchUsers/handleCreateUser/handleChangePasswordSubmit/handleSetDisabled/handleSetRole/filter;
fetchLogs/handleSyncNow/handleCalcPrices) is kept as it was. `S:16-170` is byte-identical to the old `sync/page.js:11-165` (checked with diff).
Only change inside handlers: the two `window.confirm` calls in Users now use the kit's `useConfirm` sheet with the same text.

## §5 Tax report

| # | Item | Status | Where |
|---|---|---|---|
| 1 | Header "Tax report" + long explainer (Toronto pay month, tests/unpaid out, cancelled separate, split checkout once, pre-Dec-20 older orders column, GST/HST total (CRA), QST/PST/RST filing) | KEPT / MOVED | T:142 PageHeader; explainer text unchanged in a Note at T:226-231 |
| 2 | Month field (type=month), defaults to current Toronto month; picking sets From/To and loads | KEPT | T:153-155, pickMonth T:94-100 |
| 3 | From / To dates; editing clears Month | KEPT | T:156-161 |
| 4 | Show report (loads range, spinner while loading) | KEPT | T:148 |
| 5 | Download CSV, disabled until report; `?format=csv` blob; file `apex-sales-tax-{from}-to-{to}.csv` | KEPT | T:147, T:102-123 |
| 6 | Auto-load current month on open | KEPT | T:87-92 |
| 7 | Error card (incl. server 400 message) | KEPT | T:164 Note bad |
| 8 | By month table: Month, Orders (tooltip "N saved order part(s)"), all 13 server columns, Cancelled/refunded orders, Their tax (not in totals), Total row | KEPT | TaxTable T:25-59 (columns come from `report.columns`), T:182-187; sticky first column + sideways scroll (page.module.css) |
| 9 | Empty "No paid orders in these dates." (both tables) | KEPT | T:185, T:192 |
| 10 | By province (paid orders) "{code} {name}" + Total | KEPT | T:189-194 |
| 11 | Cancelled / refunded list (only when any): Order (orderCode or id), Paid on, Status, Tax, Total | KEPT | T:196-218 |
| 12 | Footer excluded counts (test parts, unpaid, no date) | KEPT | T:220-222 |
| 13 | Presets This month / Last month / Date range (GAPS B, client only) | NEW | T:133-139, T:146 |
| 14 | KPI tiles Orders / Taxable sales / Tax collected / Provinces (server totals, no new maths) | NEW | T:176-181 |
| 15 | Loading skeleton on first load | NEW | T:166-171 |

## §6 Users and access

| # | Item | Status | Where |
|---|---|---|---|
| 1 | GET /api/admin/users (users, areas, readOnly) | KEPT | U:52-74 |
| 2 | Header (old eyebrow "Security & Administration" / "Customer & Admin Management") | MOVED | Renamed to the design's "Users and access" PageHeader U:276-292; subtitle keeps "assign roles and update passwords" |
| 3 | Add New User / Admin button, disabled when readOnly, clears error | KEPT | U:279-291 ("Add user or admin") |
| 4 | Localhost read-only notice (same text) | KEPT | U:287-289 |
| 5 | Success notice (auto-clear 4 s) and error notice | KEPT | U:290-291; timers unchanged in handlers |
| 6 | Metrics Total Accounts / Administrators / Registered Customers | KEPT | U:294-298 (staff count also shown as Total foot) |
| 7 | Search by email, name or UID | KEPT | U:301-309, filter U:235-244 |
| 8 | Role filter All (n) / Admins only (n) / Limited access (n) / Customers only (n) | MOVED | Select became chips (design) U:310-316, same values |
| 9 | Refresh button (title "Refresh Users") | KEPT | U:317 |
| 10 | Loading "Loading user accounts..." | MOVED | Skeleton card U:322 |
| 11 | Empty "No user accounts found matching your query." | KEPT | U:324 |
| 12 | Table User/Email, Role, UID, Actions (real thead) | KEPT | U:328-339, plus Access column per design |
| 13 | Name or email local-part + email | KEPT | U:349-354 |
| 14 | Badges Sign-in off, staff area label, Admin, Customer | KEPT | U:356-365 (Pills, tokens) |
| 15 | UID shown | KEPT | U:368-371 masked per design with a per-row Show/Hide reveal (GAPS B: "show it on reveal"); still searchable |
| 16 | Password button → Change Password modal (disabled readOnly) | KEPT | U:389-398 |
| 17 | Access select per row (aria-label "Access for {email}"), disabled readOnly/updating/own account, own-account title | KEPT | U:374-386 |
| 18 | Role change confirm (same text) → customer→admin/staff `window.prompt` new password → PATCH {uid,newRole,areas,newPassword?} | KEPT | handleSetRole U:180-234 (confirm now a kit sheet) |
| 19 | Switch off sign-in / Allow sign-in (disabled readOnly/self) → confirm (same text) → PATCH {uid,disabled} | KEPT | U:399-410, handleSetDisabled U:156-178; labels end in "…" |
| 20 | Create modal: Account Role (+ area description), Full Name, Email Address, Password (min 8/12, "with a number", new-password), Cancel, Create → POST | KEPT / MOVED | Sheet U:427-462; handleCreateUser unchanged |
| 21 | Confirm before creating (design "Create user…", "Confirm before saving") | NEW | confirmCreateUser U:108-118 |
| 22 | Change Password modal: "Updating password for: {email}", New Password (min by role), Cancel, Update Password → PATCH {uid,newPassword} | KEPT | Sheet U:465-490 |
| 23 | "Showing N of M" + Show more (client paging, 50 at a time; search/filter cover all) | NEW | U:420-425 |
| 24 | Server rules (§6.9) | KEPT | API untouched |
| 25 | Staff area list is data-driven (only "Google Merchant only" today); no new areas | KEPT | options from `areas` |

## §4 Sync operations

| # | Item | Status | Where |
|---|---|---|---|
| 1 | Header "Sync operations" + "Every supplier sync … Times are Toronto time." | KEPT | S:185-188 (design wording added) |
| 2 | Overview GET /api/admin/operations[?fresh=1] on refreshKey/own refresh | KEPT | O:51-63 unchanged |
| 3 | Error card with Try again | KEPT | O:65 ErrorState onRetry |
| 4 | "Loading sync status…" | MOVED | Skeleton cards with sr text O:66-72 |
| 5 | #sinalite-catalogue card: schedule, Last run, Result, Products processed (+failed), Took, state, link → #sinalite-sync | KEPT | O:85-93 |
| 6 | #price-check card: Last priced (+local note), with price, visible without, older than week, warn/stale, link → #starting-prices | KEPT | O:95-103 |
| 7 | #ss-catalogue card: Connected/No API keys, Products added (visible)+local, Oldest refresh, over a week, link Open S&S Catalog → /admin/apparel/ss | KEPT | O:105-113 |
| 8 | #ss-stock static card (Live, 15 min, told before paying) | KEPT | O:115-118 (pill "Live"; no fake "Running") |
| 9 | #catalogue-health tiles Products/Visible → ?type=synced, Need info → ?attention=true, Categories → ?tab=taxonomy | KEPT | O:121-140 |
| 10 | Need-info list (name, SKU, category), Add info → /admin/products/{id}, View all N → | KEPT | O:141-159 |
| 11 | Refresh figures | KEPT | O:125 (card header) |
| 12 | Per-part "Could not read this right now." | KEPT | rendered from server `*.error` O:87,97,107,127 |
| 13 | #sinalite-sync: text, Sync SinaLite now (spinner "Syncing catalogue...") → POST /api/admin/sync | KEPT | S:195-201, handleSyncNow S:57-89 |
| 14 | Confirm before Sync now (writes LIVE products/categories/syncLogs; inventory §7.4) | NEW | confirmSyncNow S:171-180, button "Sync SinaLite now…" |
| 15 | Result banner "Sync completed: {status}", processed/failed, scrollable Error Logs; reloads history + overview | KEPT | S:204-219 |
| 16 | Error card "Sync failed" | KEPT | S:221-223 |
| 17 | #starting-prices explainer + Run Price Calculation → POST /api/admin/sync-prices NDJSON stream (init/progress/complete/error) | KEPT | S:283-292, handleCalcPrices S:91-169 |
| 18 | Live progress text, %, bar, "Currently processing" | KEPT | S:294-310 |
| 19 | Price calc error line | KEPT | S:313 |
| 20 | Summary tiles Total Products / Updated / Skipped (manual) / Failed | KEPT | S:316-329 |
| 21 | Show/Hide per-product results (N) → Product · Status (+reason) · Base Cost · Markup % · Starting Price (admin only) | KEPT | S:331-367, marked with InternalTag |
| 22 | Run history: syncLogs order startedAt desc limit 5 | KEPT | fetchLogs S:32-51 |
| 23 | "Loading execution history...", "No historical run logs found." | KEPT | S:229-233 |
| 24 | Each run: status, ID, Started At, Duration (s), processed/failed, error list | KEPT / MOVED | "Recent runs" table S:236-276 |
| 25 | Recent runs shows only SinaLite runs (GAPS owner decision: only logged runs) | KEPT | no price-calc/S&S rows invented |
| 26 | Anchors #sinalite-sync, #starting-prices, #sinalite-catalogue, #price-check, #ss-catalogue, #ss-stock, #catalogue-health (scroll-margin 80px) | KEPT | S:195, S:283, O:85-121 |

## Shared (§0)

| Item | Status | Where |
|---|---|---|
| Tables keep real `<thead><th>` (shell adds data-label for phone stacked rows) | KEPT | all tables use `.ax-tbl` |
| No own tab bars (these pages have no ?tab=); shell renders sidebar/pills | KEPT | — |
| Dark mode: tokens only, no hard-coded colours | KEPT | three CSS modules use var(--…) |

## Counts

Kept 63 · Moved 9 (counted inside the rows marked MOVED or KEPT / MOVED) · New 9 · Missing 0.
