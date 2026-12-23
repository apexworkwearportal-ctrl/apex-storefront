# Parity checklist: package "shop" (Promo codes, Google Merchant, Search Console)

Contract: `inventory/shop-business.md` §1 (Promo), §2 (Google Merchant), §3 (Google Search), §7 (easy-to-lose, items 1-3, 6-10, 13-16).
Sync, Tax report and Users (§4-6) belong to other packages.
Paths: `P:` = `app/[lang]/(site)/admin/`. Line numbers are in the NEW code.
Marks: **KEPT** = same behaviour, new look · **MOVED** = same behaviour, new place · **NEW** = from the design, client-side only.

Logic check: every `adminFetch` / `api` / `postAdmin` call (URL, method, body) in the 7 files is identical to the backup
(compared call by call). Handler bodies are byte-identical except where listed (window.confirm → useConfirm, same text).

## 1. Promo codes — `P:promos/page.js`, `components/admin/PromoCustomerPicker.js`, `P:promos/page.module.css`

| # | Item | Mark | Where (new) |
|---|---|---|---|
| 1.1a | `GET /api/admin/promos` on open, Refresh, after every save | KEPT | page.js:81, :115-117, :252 (fetchData unchanged) |
| 1.1b | Client reads `categories` + `apparel_categories` (" (Apparel)"), sorted; each `.catch` to empty | KEPT | page.js:88-95 |
| 1.1c | Client reads `products` + `apparel_products` (" (Apparel)", falls back to `sinalite.name`), sorted | KEPT | page.js:99-106 |
| 1.2 | Title + subtitle; **Create promo code** button | KEPT (design wording) | page.js:336-340 (PageHeader) |
| 1.3a | Green success banner, 5 s auto-clear, 3 messages incl. "created and emailed to" | KEPT | page.js:246-250 (logic), :342 (`<Note tone="ok">`) |
| 1.3b | Red load-error banner | KEPT | page.js:343 |
| 1.3c | `alert()`s: save failure, "Choose the customer…", email-on-create failure, toggle 409 / failures, delete failure | KEPT | page.js:195, :247, :255, :280, :300, :304 |
| 1.4 | Metric cards Total / Active (not expired) / Redemptions, same formulas | KEPT | page.js:327-329, :345-349 (3 across on phones, as M-Promos) |
| 1.5a | Search matches code, description, customerEmail, customerName | KEPT | page.js:310-314 (filter unchanged), input :354 |
| 1.5b | Scope filter All / Site-wide / Category-wise / Product-wise | KEPT | page.js:356-361 |
| 1.5c | Status filter All / Active / Inactive / Expired | KEPT | page.js:362-367 |
| 1.5d | **Refresh** → fetchData | KEPT | page.js:368 |
| 1.6a | Loading state | KEPT | page.js:372 (SkeletonCard instead of spinner text) |
| 1.6b | Empty: "No promo codes found" + filter / no-codes text + **Create first promo code** | KEPT | page.js:374-383 |
| 1.7a | Code (mono) + **Copy** (check icon 2 s) | KEPT | page.js:398-401 |
| 1.7b | "For {name/email}" badge (title = email) + " · emailed {Mon D}" | KEPT | page.js:403-406 |
| 1.7c | Description under code | KEPT | page.js:408 |
| 1.7d | Discount pill: Free shipping · {Custom Apparel/Print Products/All products} / {v}% off / ${v} CAD off; "Min order: $X" | KEPT (+"No minimum" from design) | page.js:413-423 |
| 1.7e | Scope: Entire site / {n} Categories + names / {n} Products + names (ids if not found) | KEPT | page.js:427-447 |
| 1.7f | Usage: 1 use / Max N / Multiple (unlimited); Max N total / No total site limit | KEPT | page.js:450-464 |
| 1.7g | Redemptions `usedCount` [/ max] orders | KEPT | page.js:467-471 |
| 1.7h | Status Expired (wins) / Active / Disabled; "Exp: {date}" / "No expiry" | KEPT | page.js:474-483 |
| 1.7i | **Disable / Enable** → `PATCH {id,isActive}`, optimistic update, 409 alert | KEPT | handler :267-285, button :500-502 |
| 1.7j | **Email** (customer codes only, spinner while sending) → preview dialog | KEPT | page.js:488-497 (label ends "…") |
| 1.7k | **Edit** → prefilled pop-up (manual mode, appliesTo default "all", sendEmail false) | KEPT | handler :167-189, button :499 |
| 1.7l | **Delete** → confirm with the same text → `DELETE ?id=` | KEPT (confirm now `useConfirm`, same text) | handler :287-307, button :503 |
| 1.8 | Create / edit pop-up | MOVED to `<Sheet>` (bottom sheet on phones) | page.js:514-747. Escape / backdrop close added by the kit, blocked while saving (`busy={submitting}`) |
| 1.8a | Create defaults (auto, APEX-XXXX{YY}, 15 %, apparel, site, one per customer, active, everyone, sendEmail true) | KEPT | page.js:136-165 (unchanged) |
| 1.8.1 | Code generation mode Auto (regenerates when chosen) / Manual | KEPT | page.js:531-546 (Segmented; re-click of the current mode does nothing, as a radio) |
| 1.8.2 | Code text, uppercase, required, placeholder; **Generate** (old "Regenerate") in auto mode | KEPT | page.js:547-558 |
| 1.8.3 | Campaign description (internal note) | KEPT | page.js:560-562 |
| 1.8.4 | `PromoCustomerPicker` hidden for Free Shipping | KEPT | page.js:566-576 |
| 1.8.4a | Everyone / One customer cards (role=radiogroup) | KEPT | Picker.js:57-75 (`ax-choice`) |
| 1.8.4b | Lazy `GET /api/admin/users` (email only), search, first 8, " · admin", loading / error / "No registered customer matches…" | KEPT | Picker.js:32-52, :88-116 |
| 1.8.4c | Chosen chip: initial, name, email, **X** "Choose a different customer" | KEPT | Picker.js:79-86 |
| 1.8.4d | Create only: "Email this code to {email} when I create it" + message (max 2000) | KEPT | Picker.js:121-136 |
| 1.8.5 | Discount type Percentage / Flat / Free shipping | KEPT | page.js:582-588 |
| 1.8.6 | Free shipping applies to (apparel/print/all) or value (1-100 % / ≤ 99999, required, % / CAD suffix) | KEPT | page.js:589-612 |
| 1.8.7 | Free Shipping explainer with banner text preview | KEPT | page.js:614-620 (`<Note>`) |
| 1.8.8 | Scope Site / Category / Product (hidden for Free Shipping) | MOVED from 3 radio cards to the design's "Applies to" select (same values) | page.js:625-633 |
| 1.8.8a | Category picker: count, **Select all**, **Deselect all**, filter, checkbox list | KEPT | page.js:635-666 |
| 1.8.8b | Product picker: count, **Clear selection**, search (name), 100 cap, id in brackets | KEPT | page.js:670-702 (+ hint that only 100 show) |
| 1.8.9 | One per customer / Multiple → optional Max uses per customer | KEPT | page.js:711-727 |
| 1.8.10 | Total max site redemptions | KEPT | page.js:729-731 |
| 1.8.11 | Minimum order subtotal; Free Shipping label "Free shipping from (minimum order value…)" | KEPT | page.js:732-737 |
| 1.8.12 | Expiry date | KEPT | page.js:740-742 |
| 1.8.13 | Enable & activate immediately | KEPT | page.js:744 (SwitchRow) |
| 1.8.14 | Submit label Update / Create and email code / Save and publish; spinner | KEPT | page.js:521-525 (footer, `form="promo-form"`) |
| 1.8s | Save: POST / PUT, Free Shipping forcing, no sendEmail on edit | KEPT | page.js:191-259 (unchanged) |
| 1.10 | Email preview → send (`NotifyCustomerDialog startAt="preview"`, preview:true, merge `email.fields`) | KEPT | page.js:749-764 (unchanged) |
| 7.16 | `codePrefix` state (no input), `startDate` API-only | KEPT (as before) | page.js:44, :205 |

## 2. Google Merchant — `P:merchant/page.js`, `components/admin/{MerchantLiveStatus,MerchantMockups}.js`, `P:merchant/merchant.module.css`

| # | Item | Mark | Where (new) |
|---|---|---|---|
| 2.1a | Tabs status / design / items / settings; staff get design + items only | KEPT | page.js:32-37, :61 |
| 2.1b | `?tab=` read from the URL; unknown / forbidden → first allowed (admin status, staff design) | KEPT, now reacts to URL changes (`useSearchParams`) | page.js:62-66 |
| 2.1c | Page's own tab bar (`role=tablist`, `merchant-tab-{id}`) | MOVED to the shell's pill tabs (lib/admin-nav.js) | — ; page.js:67-74 rewrites an invalid ?tab= (or staff on the bare page) to the tab shown, so the pills highlight it |
| 2.1d | Header hint: product details live on each product's "Google Merchant" tab | MOVED into the Feed items subtitle | page.js:42, :202 |
| 2.2a | `GET /api/admin/merchant/settings` on mount | KEPT | page.js:88-90 |
| 2.2b | Feed loaded lazily the first time Feed items opens | KEPT | page.js:92-98 |
| 2.3a | Status `GET /status[?refresh=1]`; **Refresh** forces refresh | KEPT | MLS.js:44-56, :117 (button in PageHeader) |
| 2.3b | Not connected: reason + link to upload the key | KEPT | MLS.js:121-130 (Note + **Open integrations** → `/admin/settings?tab=integrations`) |
| 2.3c | "Account … · updated … · clicks for … to …" | KEPT | MLS.js:141-143 |
| 2.3d | Error alert; "Some details couldn't be loaded" (except products) | KEPT | MLS.js:145-155 |
| 2.3e | Tiles In Merchant Center, Approved, Pending, Disapproved (+ demoted), Clicks + impressions, Price tips, Not in Google yet (>0) | KEPT | MLS.js:159-167 (Stat cards) |
| 2.3f | Link banner + **Link all N** → `POST {action:"linkAll"}` + reload refresh + note | KEPT | MLS.js:58-79, :169-180 |
| 2.3g | Data sources line | MOVED into the table card's sub-title | MLS.js:185 |
| 2.3h | Filter chips (7, with counts) + "Search title or ID"; sort by clicks then impressions | KEPT | MLS.js:104-118, :188-194 |
| 2.3i | 400-row cap + "Showing 400 of N…"; "No items match." | KEPT | MLS.js:197, :275-276 |
| 2.3j | Row: image, expand chevron + title, offerId · dataSource, "N issues: first", status badge, clicks, impr., price + Google suggestion (tooltip), website match ("{Source}: edit", "page", "matched by", **Link to this product** → `useId`) / "No matching page" | KEPT | MLS.js:199-236, handler :84-102 |
| 2.3k | Expanded row: destinations, issues (severity bar, attribute, context, detail, Fix:, Google's help), checks, price sentence, "No issues reported." | KEPT | MLS.js:238-270 (`data-label=""` keeps phone rows clean) |
| 2.4a | `GET /mockups` load | KEPT | MM.js:274-281 |
| 2.4b | Cloudinary-missing warning | KEPT | MM.js:323 |
| 2.4c | Switch "Send these images to Google as the main image", disabled for staff with "only a full admin can change this" | KEPT | MM.js:324-330 (SwitchRow) |
| 2.4d | Defaults by garment type: NumFields Size 40-250/5, Left/right & Up/down ±40/0.5, clear-and-retype, settle on blur, counts | KEPT | MM.js:79-97 (NumField), :344-356 (`<details open>`) |
| 2.4e | **Save design image settings** (only when dirty) → `POST {action:"settings"}`, "Not saved yet.", local note, `onSettingsSaved` | KEPT | MM.js:283-293, :335-342 |
| 2.4f | Filter chips All / kinds / Off / Adjusted by hand / Not checked yet + "Find a product"; reset page | KEPT | MM.js:359-367 |
| 2.4g | Tiles (live preview, name, kind · colours · adjusted · checked · not in feed), 48 per page, Previous / Page X of Y / Next, "No products match." | KEPT | MM.js:16, :369-389 (2 across on phones) |
| 2.4h | Editor remembers the filtered order for Previous/Next | KEPT | MM.js:371, :391-409 |
| 2.4i | Editor header: name (· checked), "X of N", Previous, Next, X; Escape / X / backdrop close with "Discard the changes…?" when dirty; focus in and back | MOVED to `<Sheet>` (kit handles Escape, backdrop, focus); dirty confirm kept | MM.js:150-180 |
| 2.4j | Drag artwork (±40, step 0.5) | KEPT | MM.js:28-45 (Preview, unchanged logic) |
| 2.4k | Colour swatches with own-placement / plain-photo dots + legend | KEPT | MM.js:186-198 |
| 2.4l | Placement select Automatic / kinds / Off | KEPT | MM.js:201-207 |
| 2.4m | Size and position apply to All / Only {colour} (forced when own placement) | KEPT | MM.js:210-217 |
| 2.4n | Model-photo notice + **Place the artwork on it by hand** | KEPT | MM.js:219-223 |
| 2.4o | Sliders Size / Left-right / Up-down; **Remove {colour}'s own placement** | KEPT | MM.js:224-229 |
| 2.4p | Artwork colour all / only this colour chips; "No artwork on {colour}" | KEPT | MM.js:230-248 |
| 2.4q | Hints: lifestyle image, unsaved type defaults, hand-made photo | KEPT | MM.js:251-253 |
| 2.4r | **Save and mark checked**, **Save**, **Mark not checked**, **Reset to automatic**, **Open final image** (`action:"link"`, new tab) | KEPT (moved to the pop-up footer) | MM.js:131-149, :167-173 |
| 2.4s | Product save → `onProductSaved` clears feed cache | KEPT | MM.js:407, page.js:196 |
| 2.4t | "Localhost: saves to a local test file only." | KEPT | MM.js:255, :340 |
| 2.4u | `#design-images` anchor | KEPT | MM.js:312 |
| 2.5a | `GET /feed`; **Refresh**; error; loading | KEPT | page.js:77-87, :203-204, :263 |
| 2.5b | Chips All / S&S apparel / Print / Apparel Catalog / Problems (counts) | KEPT | page.js:115-120, :209-211 |
| 2.5c | Table image · Item ID · Title + source + **Edit** (admin only) + **View** (domain stripped, new tab) · Price · Status (problems / Ready); 500 cap "Showing 500 of N." | KEPT | page.js:219-244 |
| 2.5d | "Not in the feed (N)" details; edit link admin only | KEPT | page.js:247-259 |
| 2.5e | Search item ID or title | NEW (design, client only) | page.js:122-126, :212-215 |
| 2.6a | Feed links (print `?source=print`, apparel **`?source=ss,apparel`** from code, Part C9), **Copy** → "Copied" 1.5 s, setup text, "Google fetches them once a day" | KEPT | page.js:20-30, :145-158 |
| 2.6b | Settings: logo width / height (0.5-20/0.5), handling min / max (0-60), `printDefaultInFeed`, live "W″ × H″" sentence | KEPT | page.js:161-185 |
| 2.6c | **Save settings** → `POST /settings` (admin), saved / local messages, reload feed if loaded; local hint | KEPT | page.js:100-113, :141, :187-188 (+ message Note :143) |
| 7.2 | Staff view: no status / settings tabs, no Edit links, switch disabled, no Add product buttons | KEPT | page.js:61, :229, :254; MM.js:326 |
| 7.9 | Caps: Feed items 500, status 400, promo products 100, Search Console +50 | KEPT | page.js:220; MLS.js:197; promos :681; SC :304 |

## 3. Google Search — `P:search-console/page.js`, `P:search-console/page.module.css`

| # | Item | Mark | Where (new) |
|---|---|---|---|
| 3.1a | Title + subtitle + **Refresh** (reload with fresh=1) | KEPT (title "Search Console" per design) | page.js:375-379 |
| 3.1b | `GET ?part=full[&fresh=1]`; error; loading | KEPT | page.js:352-370, :380-381 |
| 3.1c | Sections Search (always), Product pages (when a property is saved), Settings (always) | KEPT | page.js:382-387 |
| 3.2a | Not connected: no_property → message with button that smooth-scrolls to Settings; other → red notice | KEPT (button now says "Property", the section's new name) | page.js:63-71, :384 |
| 3.2b | "Google Search, last N days" + range · property · newest days can change | KEPT | page.js:74-77 |
| 3.2c | KPIs Clicks, Impressions ("Times shown"), Click rate, Average position with Up/Down vs previous / "No earlier figures" | KEPT | page.js:23-28, :78-83 |
| 3.2d | Clicks by day chart, hover / keyboard-focusable bars, aria-live readout | KEPT | page.js:30-58, :84-87 |
| 3.2e | Top searches / "No searches yet."; Top pages (domain stripped, new tab) / "No pages yet." | KEPT | page.js:88-110 |
| 3.2f | Clicks by device with share % | KEPT | page.js:112-117 |
| 3.3a | `GET ?part=index[&fresh=1]`; loading text | KEPT | page.js:201-211, :234 |
| 3.3b | "Last check … Clicks …" + **Check now** (`action:"check"`), "Checking… about a minute" also while `running`, result message | KEPT | page.js:219-224, :248-257 |
| 3.3c | Count cards On / Not on / Not checked (clickable filters, aria-pressed, %) + Clicks to product pages | KEPT | page.js:142-151, :259-264 |
| 3.3d | clicksError notice | KEPT | page.js:265 |
| 3.3e | Why pages aren't on Google (+ via Shopping) | KEPT | page.js:267-273 |
| 3.3f | Sitemaps box: own / old sitemaps, **Send sitemaps…** and **Remove from Google's list…** with confirm (same text), live-only / permission / Full-access notices | KEPT (confirms now `useConfirm`) | page.js:153-183, :225-232 |
| 3.3g | Filters All / On / Not on / Not checked; Product type; Sort by; "Find a product…"; row count | KEPT | page.js:276-289 |
| 3.3h | Table Product · In Google (pill + help, "Shown via Google Shopping") · reason ("Google uses:") · last visited · Clicks · Shown · Position | KEPT | page.js:290-301 |
| 3.3i | **Show N more** (+50); instant-indexing footnote | KEPT | page.js:303-306 |
| 3.4a | Property input, **Find properties the site can read** (`?part=sites`) with fill buttons / none notice | KEPT | page.js:312-341 |
| 3.4b | **Save** (old "Save") → `POST {searchConsoleSite}` → reload fresh; messages | KEPT (label "Save property" per design) | page.js:320-328, :342-346 |

## 4. `components/admin/GoogleMerchantCard.js` (rendered by Settings › Integrations)

| Item | Mark | Where |
|---|---|---|
| `GET /connection?check=1` on mount; Test re-runs it | KEPT | :24, :56, :160 |
| Key file pick (≤ 20 KB, service_account check), account ID digits only, **Check & save** POST | KEPT | :59-97, :149-157 |
| **Remove** key with confirm (same text) → DELETE | KEPT (useConfirm) | :99-113, :161 |
| Status pill Key saved / Key unreadable / Not connected; service account; Merchant Center ID; unreadable note; local test mode note | KEPT | :129-147 |
| Registration panel (steps, optional developer email, **Register this Cloud project** → `/register`) | KEPT | :35-53, :173-191 |
| Security footnote | KEPT | :194-196 |

## Counts

- Rows: 125 · KEPT: 118 · MOVED: 6 · NEW: 1 · MISSING: 0 (some KEPT rows also note a moved control, e.g. the scope select, Sheet pop-ups)
- Not built (need API or owner changes; see report): Promo sheet "Starts" date (adds `startDate` to the live save body), Search Console 7 / 28 / 90 day chips (needs `?days=` on the API).
