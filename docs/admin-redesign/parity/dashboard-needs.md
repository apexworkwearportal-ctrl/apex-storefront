# Parity checklist: package dashboard-needs

Contract: `inventory/frame-dashboard.md` §3 (Dashboard), §3.10 (Shipping adjustments), §5 deep links, §6 items 3–7, 12.
Shell items (§1, §2, §2.5 and the rest of §6) belong to the shell package and are not in these files.
Paths: D = `app/[lang]/(site)/admin/page.js`, SA = `components/admin/ShippingAdjustmentsCard.js`,
NA = `app/[lang]/(site)/admin/needs-action/page.js`, PR = `app/[lang]/(site)/admin/orders/proofs/page.js`,
WQ = `lib/admin-work-queue.js`.

## Dashboard (inv §3)
| # | Item | State | Where |
|---|---|---|---|
| 1 | h1 "Dashboard" | KEPT | D:184 (PageHeader) |
| 2 | Subtitle with server from/to + "Revenue is product sales after discounts, before shipping and tax." | KEPT (design wording "Nov 24 to Dec 23 · …") | D:185 |
| 3 | Period 7/30/90, default 30, sets loading, refetch `?days=N` | KEPT (Segmented, radiogroup "Period") | D:15, 147, 179, 187 |
| 4 | Refresh: freshRef=true, loading, reloadKey++ → dashboard `&fresh=1` + Search Console `&fresh=1` + Shipping adjustments reload; spinner; disabled while loading; aria-label "Refresh figures" | KEPT | D:178, 188, 84, 161, 279 |
| 5 | No period in URL, no polling | KEPT (unchanged) | D |
| 6 | First load "Loading sales figures…" | KEPT (skeleton + sr-only text) | D:194-200 |
| 7 | Reload dims KPI grid, old data stays | KEPT (opacity .6) | D:204, page.module.css .dim |
| 8 | Error card with server message / "Could not load the dashboard figures." (non-JSON safe) | KEPT | D:16-21, 161, 193 |
| 9 | Alive-guards on all fetches | KEPT | D:87, 165; SA:33 |
| 10 | KPI Revenue `money(revenue)` + Change | KEPT | D:205 |
| 11 | KPI Paid orders + Change | KEPT | D:206 |
| 12 | KPI Average order `money(aov,2)` + Change | KEPT | D:207 |
| 13 | KPI Print · Apparel + "Plus $X shipping and $Y tax collected" | KEPT | D:208 |
| 14 | Change: Up/Down X% vs previous N days (green/red, trend icon) / "No sales in the previous N days" | KEPT | D:35-44 |
| 15 | Revenue by day stacked SVG, print bottom / apparel top, 1px gap, gridlines 0/50/100% | KEPT (token colours ink/acc) | D:50-77 |
| 16 | Legend Print / Apparel | KEPT (+ period totals as in design) | D:229-232 |
| 17 | "$max a day" scale label | KEPT | D:68 |
| 18 | X labels first/middle/last | KEPT | D:70 |
| 19 | Hover dims others to 45%; aria-live readout; idle "Point at a day to see its sales."; role=img aria-label | KEPT (+ tap selects a day on phones: NEW) | D:55-73 |
| 20 | Chart with no sales renders bars at 0, `money(max(1,…))` | KEPT | D:52 |
| 21 | Needs you: Print orders pending → `/admin/orders?type=print` (todo.toSinalite) | KEPT | D:170 |
| 22 | Needs you: submitted to SinaLite (proofs) → `&tab=sinalite` (todo.proofs) | KEPT (label "Print orders at SinaLite", PLAN D1) | D:171 |
| 23 | Needs you: apparel waiting for blanks → `?type=apparel` (todo.blanks) | KEPT (label "Apparel waiting for blanks") | D:172 |
| 24 | Needs you: apparel open → `?type=apparel` | KEPT | D:173 |
| 25 | Needs you: abandoned, last N days → `?type=all&tab=abandoned&days=N` | KEPT | D:174 |
| 26 | Count accent when >0, arrow icon | KEPT | D:215-221 |
| 27 | Recent orders: "All orders" → `/admin/orders?type=print` | KEPT | D:240 |
| 28 | Columns Order (link o.href, o.code) / Customer / Type (+ " · done") / Total (right) / Placed (Today/Yesterday/Mon D Toronto) | KEPT (.ax-tbl, phone stacked rows via data-label) | D:242-251, 24-31 |
| 29 | Empty "No paid orders yet." | KEPT | D:241 |
| 30 | Recent-order link routing (print part → `?type=print&order=`, apparel-only → `/admin/orders/apparel/<id>`) | KEPT (server href unchanged) | D:245 |
| 31 | Best sellers top 5: name, Apparel/Print · N sold, revenue; not links | KEPT (+ rank number per design) | D:258-264 |
| 32 | Empty "No sales in this period." | KEPT | D:259 |
| 33 | Test-order footnote when > 0 | KEPT (under Recent orders, GAPS A1) | D:254 |
| 34 | "Search and visitors" heading + "Open Google Search →" | KEPT | D:273-274 |
| 35 | Google search card links to /admin/search-console; clicks, up/down %, times shown, position, last N vs N before | KEPT | D:93-105 |
| 36 | Badge "Not connected"; "Loading…"; "Couldn't load."; no_property text; other-reason text | KEPT | D:97-104 |
| 37 | Visitors card: always Not connected + GA text; no fake Connect button (GAPS B "Connect Google Analytics") | KEPT | D:107-115 |
| 38 | Every figure as computed today (server `summarizeDashboard`, `money`, `when`, `shortDay` byte-identical) | KEPT | D:23-31; lib/admin-dashboard.js untouched |
| 39 | Add product menu (custom print / apparel), hidden for staff | NEW (GAPS B, PLAN D1) | D:121-142, 189 |
| 40 | "N to do" pill on Needs you | NEW (design) | D:176, 213 |

## Shipping adjustments (inv §3.10)
| # | Item | State | Where |
|---|---|---|---|
| 41 | GET `/api/admin/shipping-adjustments`, reload on refreshKey | KEPT | SA:25-35 |
| 42 | Loading / error (amber) / hidden-state text / empty text | KEPT | SA:45-48 |
| 43 | Total signed (red more / green less), billed more/less (before tax), "N to check by hand (not in the total)" | KEPT (tokens ax-bad/ax-ok/ax-warn) | SA:52-54 |
| 44 | "N real labels watched · N invoiced · N not invoiced yet. Checked daily (3–60 days after each label)." | KEPT | SA:56 |
| 45 | Rows: order link last 14 chars → `/admin/orders?order=<id>`, carrier+service, eShipper id, "(cancelled label)", $orig → $billed, Check by hand reasons, adjustment reasons, signed difference / "?" | KEPT | SA:59-69 |
| 46 | "All clear" / "N to check" pill | NEW (design) | SA:43 |

## Needs action (`/admin/needs-action`, Orders.html / PhoneOrders.html) — NEW page
| # | Item | State | Where |
|---|---|---|---|
| 47 | Groups Send to SinaLite / Order blanks / In production / Ready for pickup / Shipped (rules: printTabOf, isClosedStatus, blanksOrderedVia + local overlay, isPaidForWork) | NEW | WQ WORK_GROUPS, workGroupOf; NA |
| 48 | Chips All/Print/Apparel with counts (`?kind=`), Active/Completed (`?show=completed`), search code/customer/email/garment | NEW | NA |
| 49 | "Review and send…" → print order page (`?type=print&order=`), its own SinaLite artwork confirm | NEW (existing flow) | WQ workActionOf |
| 50 | "Send blank order…" → `/admin/orders/apparel/<id>?open=ss` (SsBlankOrderModal on that page) | NEW (needs `?open=` support, see report) | WQ |
| 51 | "Print label…" → 4×6 package label `/print/apparel-orders/<id>/label?boxes=1` (never eShipper, GAPS C3) | NEW | WQ packageLabelHref |
| 52 | "Mark picked up…" / "Mark completed…" → apparel `?open=status` (status sheet: ask → preview → send), print → order page | NEW | WQ |
| 53 | Blanks-overlay read failure note; loading skeleton; error + retry; empty states | NEW | NA |

## Artwork proofs (`/admin/orders/proofs`, ProofReview.html / M-ProofReview.html) — NEW page
| # | Item | State | Where |
|---|---|---|---|
| 54 | Paid print orders with flagged artwork (same checks as the order page) or a supplier proof waiting; Needs a look / Accepted / All (`?show=`) | NEW | WQ proofStateOf, itemArtworkWarning, fileIssues, proofUrlOf; PR |
| 55 | Per file: name, side, (Admin), notices "title: message"; Open digital proof | NEW | PR ProofCard |
| 56 | Email customer for a new file… → editable draft (no supplier names) → existing preview/send dialog → `send-email {type:"custom"}`; empty message refused with the order page's text | NEW (same route + body) | PR |
| 57 | Approve proof… → useConfirm → `approve-proof {orderId}` with the order page's messages | NEW (confirm added) | PR approve |
| 58 | Replace file / Accept and continue → the print order page (its upload and Send steps); no new write route | NEW | PR |

## Read-only API routes — NEW
| # | Item | State | Where |
|---|---|---|---|
| 59 | `GET /api/admin/nav-counts` {needs, printPending, apparelOpen, abandoned (30 days, dashboard rule), printProducts, ssAdded, alertIds, system}; requireAdmin first; no-store; count() aggregates; cache 60 s / 5 min | NEW | app/api/admin/nav-counts/route.js |
| 60 | `GET /api/admin/notifications` {items:[{id,kind,title,body,href,at}]}: paid orders, artwork, S&S accepted, labels made / outcome unknown, abandoned per day, sync problems; first name + code only | NEW | app/api/admin/notifications/route.js, WQ buildNotifications |
| 61 | `GET /api/admin/search?q=` ≤20 results: orders (code, AWM-, id, SinaLite #, name, email), print/apparel/S&S products, users; 2–80 chars; rate limited; projections | NEW | app/api/admin/search/route.js, WQ searchOrders/searchNamed |
| 62 | Tests | NEW | tests/admin-work-queue.test.mjs (8 tests), added to package.json "test" |

## Counts
KEPT 44 · MOVED 0 (relabelled rows counted as KEPT) · NEW 18 · MISSING 0.

## Notes
- "S&S order failed" alerts can't be derived: a failed submit-ss is not saved anywhere (only accepted orders are). Not faked.
- Print "Send to SinaLite" excludes in-house pending work (it is in "In production"); the dashboard's "Print orders pending" still counts the whole Pending tab, exactly as before.
- Sidebar "Abandoned checkouts" badge = last 30 days (the dashboard default); the page itself still lists all.
