# Feature inventory: Admin Settings + Customer Portal

Scope: `app/[lang]/(site)/admin/settings/page.js`, the settings API routes
(`app/api/admin/{stripe-settings,integrations,tax-settings,shipping-zones,apparel-shipping,custom-shipping,custom-print-settings,fulfillment-settings,shipping-adjustments}`),
the card components the settings page mounts, and the customer portal
(`app/[lang]/(site)/account/**`, `app/[lang]/(site)/checkout/success/page.js`).

This is the contract a redesign must keep. Every item is cited as `file:line`. Paths are from the repo root.

Terms used below:
- **writes LIVE**: saves straight to the production Firestore through `adminDb` (`lib/firebase-admin.js` has no local or emulator switch), **even when run on this computer**.
- **local-only on this computer**: the store module checks `isLocalMachine()` / `APEX_LOCAL_PREVIEW` and writes a `.data/*.json` file instead of Firestore when running locally; in production it writes Firestore.

---

## 0. Access and gating (applies to all of `/admin/settings`)

| Item | Where | Detail |
|---|---|---|
| Route | `app/[lang]/(site)/admin/settings/page.js` | URL `/admin/settings` (also `/fr/admin/settings` through the `[lang]` segment). Client component (`"use client"`, line 1). |
| Sidebar entry | `app/[lang]/(site)/admin/layout.js:200` | "Admin Settings" under **SYSTEM & INTEGRATIONS**, CreditCard icon. |
| Not signed in | `layout.js:82-86` | `router.push("/account/login")`. |
| Auth loading state | `layout.js:88-106` | Spinner: "Verifying Apex Administrator Permissions...". |
| Not admin and not an allowed staff path | `layout.js:108-137` | "Access Denied" screen with buttons **Go to Account** (`/account`) and **Sign Out** (`logout()`). |
| Limited staff | `lib/admin-areas.js:8-16`, `layout.js:45-49` | The only area is `merchant` (`/admin/merchant`). A staff account opening `/admin/settings` is redirected with `router.replace(areaHome(...))` to `/admin/merchant`. Settings is **full-admin only**. The sidebar hides items that staff cannot open (`layout.js:203-205`). |
| Client admin flag | `lib/auth-context.js:143` | `isAdmin = adminClaim OR userData.role === "admin"`. This is only for the look of the UI. The server checks the custom claim. |
| Server gate | `lib/admin-auth.js:24-72` | Each settings route calls `requireAdmin(req)`, which verifies the Bearer ID token with `checkRevoked=true` (`admin-auth.js:34`) and requires the admin claim. `requireAccess(req, area)` (`:51`) is the staff gate; no settings route uses it. |
| Token attach | `lib/admin-fetch.js:6-11` | `adminFetch` waits for `auth.authStateReady()` and sets `Authorization: Bearer <idToken>`. Every settings call goes through it. |
| Layout chrome kept around the page | `layout.js:207-393` | Mobile drawer (Escape closes it, `:74-79`; the backdrop click closes it, `:315`), table→card labelling MutationObserver for phones (`:52-71`), top bar search box (`:332-350`, local state only, not wired to search), "System Operational" pulse (`:355-370`), "Add Product" button for admins only (`:372-384`), footer user badge + **Exit** (logout → `/`, `:139-142, 296-311`). |
| Inbound deep links to Settings | `app/[lang]/(site)/admin/apparel/ss/page.js:347` (S&S keys missing), `components/admin/MerchantLiveStatus.js:134` (upload Google key), `components/admin/ShippingAdjustmentsCard.js:40` and `components/admin/EshipperShipmentCard.js:115` (refer to a "Show cost & profit breakdown on orders" setting, see §15). | All link to `/admin/settings` with no hash or query. The settings page reads **no query string** and has **no tabs, filters, search, sort or pagination**. It is one long scroll of cards. |

### Card order on the page (render order, `page.js:237-727`)
1. Page header + Stripe Gateway Status toggle (`:240-288`)
2. Alert message banner (`:291-307`)
3. `<form onSubmit=handleSaveSettings>` (`:310-704`), which contains:
   - Environment Mode (`:313-377`)
   - Test/Live API Credentials (`:380-486`)
   - Webhook Listener Setup (Stripe) (`:489-519`)
   - SinaLite Order & Proof Webhook URL (`:522-555`)
   - SinaLite API Submission Mode + OAuth credentials (`:559-681`)
   - **Save Stripe Settings** submit (`:684-703`)
4. `SsApiKeysCard` (`:707`)
5. `GoogleMerchantCard` (`:708`)
6. `CustomPrintPricingManager` (`:711`, defined `:731-1017`)
7. `TaxSettingsCard` (`:714`)
8. `ShippingZonesCard` (`:717`)
9. `IntegrationsCard` (`:720`)
10. `CustomPrintShippingManager` (`:723`, defined `:1192-1363`)
11. `ApparelShippingManager` (`:726`, defined `:1019-1190`)

Order matters: copy in cards 8, 10 and 11 says "see Local delivery & live rates **above**" and "Integrations card **below**" (`page.js:1090, 1263`; `ShippingZonesCard.js:96-97`).

### Whole-page loading state
- `page.js:226-233`: while **Stripe** settings load, the whole page shows a spinner: "Loading Stripe Gateway Settings...". No other card renders until Stripe GET returns. A Stripe GET failure sets the red banner (`:160-162`) and the page still renders.

---

## 1. Page header: Stripe Gateway Status toggle

| Item | Where | Detail |
|---|---|---|
| Eyebrow / title / subtitle | `page.js:242-250` | "Payment Gateways & Checkout" / "Stripe Integration Settings" / "Connect your Stripe account…". |
| ENABLED / DISABLED pill button | `page.js:267-286` | Local toggle of `settings.enabled`. It does **not** save on click. It is saved only by **Save Stripe Settings**. Green with a check icon when on, grey with an alert icon when off. |
| Saves to | `app/api/admin/stripe-settings/route.js:108-109` | `settings/stripe.enabled` (defaults to `true` if missing). **writes LIVE**. |

## 2. Shared message banner (Stripe + SinaLite)
- `page.js:54-55, 291-307`: one `message` state `{type, text}` shared by the Stripe save/load and the SinaLite toggle and credentials save. Green for success, red for error. It never auto-dismisses.

## 3. Environment Mode card
| Item | Where | Detail |
|---|---|---|
| Segmented buttons **Test Mode (Sandbox)** / **Live Mode (Production)** | `page.js:324-358` | Set `settings.mode` to `"test"` or `"live"` locally. Saved on submit to `settings/stripe.mode` (`route.js:110`). **writes LIVE**. |
| Active-mode info strip | `page.js:361-376` | "Active Mode: LIVE PRODUCTION — Real credit cards will be charged." or "TEST SANDBOX — Transactions use Stripe test card numbers." |
| Mode drives the next card | `page.js:235` | `isModeLive` switches which key set the credentials card shows and edits. |

## 4. API Credentials card (Test or Live, depending on mode)
| Field | Where | Data source | Saves to |
|---|---|---|---|
| Heading "Live API Credentials" / "Test API Credentials" | `page.js:383-385` | mode | none |
| Publishable Key (`pk_test_…` / `pk_live_…`), text, monospace | `page.js:389-407` | GET `testPublishableKey` / `livePublishableKey` (`route.js:40,42`); if there is no doc, it falls back to env `NEXT_PUBLIC_STRIPE_PUBLISHABLE_KEY` (`route.js:26`) | `settings/stripe.testPublishableKey` / `livePublishableKey` (`route.js:111-112`). Always overwritten. |
| Secret Key (`sk_…`), password input | `page.js:410-439` | Pre-filled with the **masked** value `sk_xxxx...abcd` (`page.js:156-157`; mask `route.js:5-10`) | `settings/stripe.testSecretKey` / `liveSecretKey`. Only saved if non-empty **and the value does not contain `"..."`** (`route.js:117-122`), so the masked placeholder never overwrites the real key. |
| **Show Key / Hide Key** | `page.js:415-422` | Toggles `showSecretKey`. It also unmasks the webhook secret input (`:447`). It only shows the masked text, never the real secret. | none |
| Stripe Webhook Signing Secret (`whsec_…`) | `page.js:442-457` | masked `webhookSecretMasked` | `settings/stripe.webhookSecret`, same "..." guard (`route.js:123-125`). |
| Helper copy "Stored encrypted in Firestore" | `page.js:437` | **Note:** the route stores the secret keys in **plain text** in `settings/stripe` (`route.js:117-127`). The copy is inaccurate. Do not copy the claim into a redesign without fixing either side. |
| **Test Stripe Connection** button | `page.js:461-470`, handler `:193-216` | POST `/api/admin/stripe-settings` `{action:"test", secretKey}` using the **currently shown** secret for the active mode. | No write. Server (`route.js:70-91`): rejects a value not starting with `sk_` (400; **the masked value `sk_test...abcd` passes this check but then fails at Stripe**, so Test only works after typing a real key); calls **Stripe** `balance.retrieve()` with apiVersion `2023-10-16`. Result pill (`page.js:472-484`): "Connected! Currency: CAD" or the error text. Spinner text "Verifying Keys...". |
| GET fields not shown in the UI | `route.js:45-49` | `hasTestSecretKey`, `hasLiveSecretKey`, `hasWebhookSecret`, `hasEnvKeys`, `lastUpdated` are returned and kept in state, but **not rendered**. If there is no doc, `enabled:false` plus the env-masked keys (`route.js:22-33`). |

## 5. Stripe Webhook Listener Setup card
- `page.js:489-519`: instructions ("Stripe Dashboard → Developers → Webhooks", event `checkout.session.completed`).
- The URL is built client-side: `${window.location.origin}/api/webhooks/stripe` (`page.js:218`).
- **Copy URL** button (`:509-517`, handler `:220-224`): `navigator.clipboard.writeText`. The label shows "Copied!" with a check icon for 2 s.

## 6. SinaLite Order & Proof Webhook URL card
- `page.js:522-555`: shows `${origin}/api/webhooks/sinalite` and explains it carries proof `reviewURL`, tracking numbers and status.
- **Copy SinaLite Webhook URL** (`:542-553`): clipboard + `alert("SinaLite Webhook URL copied to clipboard!")`.
- The SinaLite connection is business-critical (owner instruction): keep this card and the next one exactly as functional as they are now.

## 7. SinaLite API Submission Mode + OAuth credentials
Data: GET `/api/admin/fulfillment-settings` on mount (`page.js:65-86`). The card has its own `loadingFulfillment` state (it is not part of the page spinner).

| Item | Where | Detail |
|---|---|---|
| Eyebrow "Print Wholesale Fulfillment Settings", title "SinaLite API Submission Mode" | `page.js:562-570` | |
| Toggle **AUTOMATIC SUBMISSION (ENABLED)** / **MANUAL REVIEW MODE (DISABLED)** | `page.js:573-595`, handler `:88-116` | **Saves immediately on click** (unlike the Stripe toggle). Optimistic flip; on failure it reverts and shows `alert("Failed to update setting: …")`. POST body includes all four fields (autoSubmit, clientId, clientSecret (masked unless edited), useLiveApi). Disabled while saving or loading. |
| Mode explainer | `page.js:598-615` | Automatic: "Print orders will automatically post directly to SinaLite…". Manual (recommended): orders enter **Pending Submission**; admin clicks **"Send Order to SinaLite"** in Admin Orders. |
| SinaLite Client ID (text) | `page.js:624-634` | GET `clientId` (Firestore, else env `SINALITE_CLIENT_ID`, `fulfillment-settings/route.js:23,35`). |
| SinaLite Client Secret (password) | `page.js:636-646` | Pre-filled with the mask `abcd••••••••wxyz` (`route.js:28,37`). Server saves only if non-empty and **not containing `••••`** (`route.js:73-75`). |
| API Endpoint Target toggle | `page.js:649-668` | Local toggle: "🔴 LIVE API (liveapi.sinalite.com)" / "🧪 TEST SANDBOX (api.sinaliteuppy.com)". Not saved until **Save SinaLite Credentials** (or the auto-submit toggle, which sends it too). Without a doc, the GET default comes from env `SINALITE_USE_LIVE === "true"` (`route.js:40`). |
| **Save SinaLite Credentials** | `page.js:670-678`, handler `:118-144` | POST `/api/admin/fulfillment-settings`. Success shows the banner "SinaLite API credentials and settings saved!" and reloads. Failure shows `alert(...)`. |
| Saves to | `fulfillment-settings/route.js:62-77` | `settings/fulfillment` `{autoSubmitSinalite, useLiveApi, clientId (trimmed, if sent), clientSecret (if real), updatedAt}`, merge. **writes LIVE**. |
| Response fields not shown | `route.js:14-15, 30-31` | `hasClientId`, `hasClientSecret` are unused by the UI. |
| GET error | `route.js:45-48` | Returns `{autoSubmitSinalite:false}` with 200 on error, so the UI silently shows defaults. |
| Note | | There is no "Test SinaLite connection" button. The SinaLite credentials that pricing reads live in Firestore (memory note: "creds from Firestore"). |

## 8. Save Stripe Settings (form submit)
- `page.js:684-703`, handler `:168-191`: POST `/api/admin/stripe-settings` with the **entire `settings` state** (enabled, mode, both publishable keys, both secret fields (masked or new), webhook secret).
- Server merge-writes `settings/stripe` (`route.js:104-127`). **writes LIVE**.
- Success: banner "Stripe connection settings saved successfully!" and a re-fetch. Failure: red banner with the error.
- Pressing **Enter** in any input inside the form (including the SinaLite Client ID / Secret inputs, which are **inside** the Stripe `<form>`) submits **Save Stripe Settings**, not SinaLite. Easy to change accidentally in a rewrite. Decide deliberately.

## 9. S&S Activewear API (Canada) card — `components/admin/SsApiKeysCard.js`
API: `app/api/admin/ss/credentials/route.js` (GET `:37`, POST `:47`, DELETE `:74`). Store: `lib/ss-store.js:75-80`. **Local-only on this computer** (local unless `NODE_ENV=production`, or `SS_STORE` forces it; `APEX_LOCAL_PREVIEW=1` is always local).

| Item | Where | Detail |
|---|---|---|
| Status pill Connected / Not connected | `SsApiKeysCard.js:87-91` | `status.configured` |
| Keys source line | `:96, 9-14` | settings, "Saved here (encrypted)"; env, "Using the server's .env keys…"; none; unreadable, "encryption key changed — enter them again". |
| Account mask line | `:97` | `accountMasked` + "· API key saved". |
| Local test mode notice | `:98-102` | When `storeMode === "local"`. |
| Input: S&S account number (required) | `:107-110` | Placeholder = current mask. Cleared after a save. |
| Input: API key (password) + eye **Show/Hide** button | `:111-119` | "(leave empty to keep)" when saved here. `aria-label` Show/Hide API key. |
| **Check & save** | `:121-123`, handler `:36-57` | POST `{accountNumber, apiKey}`. The server checks the keys with **S&S** (`https://api-ca.ssactivewear.com/v2`, one read-only call, `credentials/route.js:10,24`) and then saves them encrypted (AES-256). |
| **Remove** (trash icon, only when source=settings) | `:124-128`, handler `:59-73` | `window.confirm("Remove the saved S&S keys? The S&S Catalog stops working…")` → DELETE. |
| Messages | `:132-136` | `role=alert` / `role=status`. |
| Footer note | `:137-139` | "Checked with S&S before saving, stored encrypted (AES-256), never sent back to the browser." |
| Used by | | `/admin/apparel/ss` (S&S Catalog) and S&S blank ordering for apparel orders (AWM PO). |

## 10. Google Merchant Center card — `components/admin/GoogleMerchantCard.js`
API: `app/api/admin/merchant/connection/route.js` (GET `:36`, POST `:52`, DELETE `:90`) and `app/api/admin/merchant/register/route.js:12`. Store: `lib/merchant-store.js:19-24` (**local-only on this computer**, same rule as S&S).

| Item | Where | Detail |
|---|---|---|
| On mount, GET `?check=1` | `GoogleMerchantCard.js:21-31, 53-55` | Loads the status and **runs a live access check with Google** each time the page opens (when a key is saved). The check result shows in the message line; `reason === "registration"` reveals the registration panel. |
| Link to `/admin/merchant` | `:123` | "Google Merchant dashboard". |
| Status pill | `:128-132` | Key saved / Key unreadable / Not connected. |
| Details | `:135-141` | Service account email, Merchant Center ID, unreadable warning. |
| Local test mode notice | `:142-146` | |
| Input: Merchant Center account ID (digits only; non-digits stripped as you type; required) | `:149-152` | |
| Input: Key file (.json) file picker | `:153-156`, `pickFile :57-71` | Client-side checks: size ≤ 20000 bytes, JSON with `type === "service_account"` and `client_email`. Shows the "filename · client_email" chip (`:173-177`). |
| **Check & save** | `:158-160`, `save :73-95` | Disabled unless connected or a file is picked. POST `{merchantId, keyFile?}`. The server signs in to **Google**, saves the key encrypted, then checks read access. Message: "Key saved. …" or "Key saved, but: …". The file input is reset afterwards. |
| **Test** (only when connected) | `:163-165` | Re-runs GET `?check=1`. |
| **Remove** (trash, only when connected) | `:166-168`, `remove :97-111` | `confirm("Remove the saved Google key? … (The website feed keeps working.)")` → DELETE. |
| Registration panel (only when connected and the check says registration is needed) | `:184-205` | A 3-step guide, an optional email input "Your Google account email for API notices", and the **Register this Cloud project** button. POST `/api/admin/merchant/register` `{developerEmail}`. This is a one-time **write to Google** (developer registration). |
| Footer note | `:207-209` | Read-only connection, except the one-time registration. |

## 11. Custom Print Product Pricing Engine — `page.js:731-1017`
API: `app/api/admin/custom-print-settings/route.js`. GET uses `getCustomPrintSettings()` (`lib/custom-print-pricing-server`). POST writes `settings/customPrint` `{colorClickCharge, grayscaleClickCharge, markupMultiplier, updatedAt}` merge (`route.js:35-42`). **writes LIVE**. A value that is invalid or 0 falls back to `DEFAULT_CUSTOM_PRINT_SETTINGS` (`route.js:31-33`). The client also falls back: 0.08 / 0.02 / 2.0 (`page.js:770-772`).

| Item | Where | Detail |
|---|---|---|
| Loading | `page.js:805` | Renders **nothing** (`return null`) until loaded. There is no error state; a fetch error only goes to `console.error`. |
| **Save Pricing Settings** (top-right) | `page.js:822-831`, `handleSave :760-787` | POST. Inline success/error message (`:834-850`). |
| Colour Click Charge ($/click), step 0.001 | `:854-872` | |
| Grayscale Click Charge ($/click), step 0.001 | `:874-892` | |
| Markup Multiplier (x), step 0.05 | `:894-912` | |
| **Interactive Backend Calculation Simulator** (local only, never saved) | `:916-1014` | Inputs: Test Qty (500), Imposition (2), Paper Cost/M ($40), Sides/Pages (2), Print Mode select Colour/B&W (the option labels show the current charges, `:961-962`), Base Price ($10). |
| Simulator math | `:790-803` | clicks = qty/imposition; paper = sides × (cost/M ÷ 1000) × clicks; click cost = clicks × charge; total = paper + click; final = base + total × max(1, multiplier); unit = final/qty. |
| Breakdown rows 1-5 | `:982-1012` | Press Clicks, Click Cost, Paper Cost, Total Job Cost, Final Customer Price (CAD) + per unit + multiplier. Updates live as the settings fields are typed (before saving). |

## 12. Sales tax card — `components/admin/TaxSettingsCard.js`
API: `app/api/admin/tax-settings/route.js` (GET `:27`, POST `:39`). Validation is strict (`lib/tax-admin.js`, `validateTaxSettingsInput`). Store `lib/tax-settings-server.js:26-28`: **local-only on this computer** (`.data/tax-settings-local.json`), Firestore `settings/tax` in production. The cache is 60 s, so checkout uses a change within a minute.

| Item | Where | Detail |
|---|---|---|
| Explainer | `TaxSettingsCard.js:84-89` | Taxed by shipping province (pickup = ON), after discount, plus shipping. 0-20 % with up to 3 decimals. Changes apply to new checkouts only. |
| Info line | `:92-99` | "Last saved <time Toronto> by <email>. Rates version: X." or "Using the official rates built into the site…" plus the local notice. |
| Loading / error | `:101, 181` | "Loading…" spinner. The GET error is strict: an error is shown and **no default form** appears, so nobody can save defaults over the real rates (`route.js:31`). |
| Federal GST rate (%) | `:105-108` | `form.gstRatePercent`, required. |
| Province table (every `PROVINCE_CODES`, `lib/tax.js:47`) | `:110-148` | Columns: Province/territory (code + name), Official (e.g. "HST 13%", "GST + PST 7%", "GST only"), Rate (%) input (HST or provincial; none for GST-only), Collect provincial tax checkbox (only for `gst+` kinds: BC PST, MB RST, QC QST, SK PST), labelled "Collect X" or "Off: GST only". |
| Registration numbers | `:150-164`, fields `lib/tax-admin.js:19-25` | GST/HST number (`123456789 RT0001`), Quebec QST, BC PST, Saskatchewan PST, Manitoba RST. The GST/HST number shows in the **site footer, order emails and the Stripe payment page**. |
| **Reset to official rates** | `:171-173`, `resetRates :43-48` | Local only. It fills the official rates and keeps the typed registration numbers; it says "Press Save tax settings to use them." Nothing is saved. |
| **Save tax settings** | `:174-176`, `save :50-69` | POST the whole form. The server adds `updatedAt` / `updatedBy` (admin email) (`route.js:52-56`). Message: "Saved on this computer only (not the live site)." or "Saved. Checkout uses the new settings within a minute." |
| Consumers | | Checkout, cart, emails, footer, Stripe page, Tax Report (`/admin/tax-report`), `/api/checkout/resume` (it refuses stale tax lines, `resume/route.js:43-46`). |

## 13. Local delivery & live rates card — `components/admin/ShippingZonesCard.js`
API: `app/api/admin/shipping-zones/route.js` (GET `:17`, POST `:34`). Store `lib/shipping-zones-store.js:18-21`: **local-only on this computer** (`.data/shipping-zones-local.json`); Firestore `settings/shipping_zones` in production (`SHIPPING_ZONES_STORE=local` forces local). Defaults are in `lib/shipping-zones.js:20-27` (markup 10 %, courier cost $7).

| Item | Where | Detail |
|---|---|---|
| Explainer | `ShippingZonesCard.js:85-90` | SinaLite print carts keep **SinaLite's own rates**; pickup is unchanged. Local Ontario FSAs get the shipping classes (cards 15/16); everywhere else gets **two live eShipper rates** (cheapest + fastest) plus the markup. |
| eShipper account status line | `:93-99` | From `eshipperConfigured` (yes/no only; credentials never leave the server). |
| Loading / error | `:101, 170` | |
| Live rate markup (%) 0-100, step 0.1, required | `:106-109` | `markupPercent` |
| Local courier cost per delivery ($) 0-500 | `:110-114` | `localCourierCost`. **Admin-only cost**, "for order profit only (never shown to customers)". Validated `lib/shipping-zones.js:155-156`. |
| Box weight limits (kg): Small 12×9×3, Medium 12×9×9, Large 12×18×9 (0.1-70, required) | `:117-136` | `boxLimitsKg.{small,medium,large}`. Heavier carts: several large boxes, at most 32. |
| Local cities textarea (one per line, live count) | `:138-140` | `localCities` (sent as text; the server splits it). |
| Read-only derived "Local postal codes (N)" | `:74-77, 144-152` | Computed client-side by `localFsasFor()` (`lib/local-fsa.js`). It lists FSAs ("every X code" for one-letter areas) and warns about cities with no known postal codes ("ask your developer"). |
| Rural FSA rule explainer | `:141-143` | Second character 0 counts as local only when the typed city matches. |
| Last saved line | `:160-163` | "Last saved …" or "Using the default settings (not saved yet)", plus "· this computer only". |
| **Save shipping settings** | `:164-166`, `save :47-72` | POST. The server validates with `cleanShippingZones` (`route.js:41`). Message "Saved on this computer only (not the live site)." or "Saved." |

## 14. Integrations card — `components/admin/IntegrationsCard.js`
API: `app/api/admin/integrations/route.js` (GET `:20`, POST `:31`, DELETE `:77`), `integrations/eshipper-test/route.js`, `integrations/b2-test/route.js`. Store `lib/integration-secrets-store.js:43-46`: **local-only on this computer** (`.data/integration-secrets-local.json`); Firestore `settings/integration_credentials` in production. Secrets are encrypted (`lib/secret-box.js`) and never returned (only `ending ••••abcd`; the password is just `••••`). The server cache is 60 s. All responses are `Cache-Control: no-store`. The POST body is capped at 4000 chars (`route.js:18,35`), and unknown keys are rejected (`:41-42`).

| Field (`FIELDS`, `IntegrationsCard.js:13-22`) | Type | Group |
|---|---|---|
| eShipper username | text | eShipper |
| eShipper password | password | eShipper |
| Google Places API key (cart address suggestions) | password | — |
| B2 Key ID | text | Backblaze B2 (customer uploads) |
| B2 Application Key (write-only) | password | B2 |
| B2 bucket name | text | B2 |
| B2 S3 endpoint | text | B2 |
| B2 region | text | B2 |

| Item | Where | Detail |
|---|---|---|
| B2 sub-header and status | `:179-187` | "Where customers' artwork files are stored…"; `b2 === "invalid"`: uploads are off; `"none"`: customers are asked to email files. |
| Per-field input | `:188-201` | maxLength 200, spellCheck off. The placeholder becomes "Leave empty to keep the saved value" when configured. |
| Per-field **Clear** (only when source=settings) | `:202-206`, `clear :85-100` | `confirm("Clear the saved <label>?")` → DELETE `?field=<key>`. Clearing an eShipper field resets the eShipper token (`route.js:84`). |
| Per-field status line | `:208-210`, `statusText :28-36` | Saved here (encrypted) ending in …; From the server's environment; unreadable; Not set; "Saved here, but not used until … both/all five saved here" (`ignored`). |
| **Live eShipper labels** switch block | `:215-230`, `setLiveLabels :133-152` | Shows "ON" (with a warning icon) or "OFF (test mode)" and explains what Generate Label does. **Turning ON asks `window.confirm`** ("creates a REAL eShipper shipment that eShipper charges your account for, and books a real pickup"). Turning OFF has no confirm. POST `{eshipperLiveLabels: bool}`, which **must be sent alone** (`route.js:44-56`). The server records who changed it (`verifyAdmin` email). Local note: "a live label is still a real eShipper shipment" (`:224`). |
| Last saved line | `:237-240` | |
| **Test B2 connection** | `:242-244`, `testB2 :118-130` | Enabled only when `b2` is settings or env. POST `/api/admin/integrations/b2-test`: one read-only **Backblaze B2** HeadBucket. Rate limit 5/min per server (`b2-test/route.js:12-23`, 429 "Too many tests"). Friendly messages for 401/403/404 (`:40-47`). |
| **Test eShipper login** | `:245-247`, `testLogin :103-115` | Enabled only when `eshipperLogin` is settings or env; the tooltip says which. POST `/api/admin/integrations/eshipper-test`: one **eShipper** `POST /api/v2/authenticate` (no quote, no shipment). Rate limit 5/min (`eshipper-test/route.js:11-22`). |
| **Save integrations** (submit) | `:248-250`, `save :58-83` | Sends only the non-empty fields; it says "Enter a value to save." if all are empty. A saved eShipper credential resets the token (`route.js:69`). The form is cleared after the save. |
| Consumers | | Cart/checkout live rates (`lib/eshipper.js`), address autocomplete (`lib/google-places.js`), uploads (`lib/upload-store.js`), Generate Label on the admin order page (live vs test). |

## 15. Custom Products Shipping Classes (In-House Print) — `page.js:1192-1363`
API: `app/api/admin/custom-shipping/route.js`. GET `settings/customShipping` (defaults if no doc: Standard $14.99 + $2.00, Express $24.99 + $3.50, Rush $39.99 + $5.00, `route.js:16-22`). POST `{classes}` (must be an array; **no per-field validation**) → `settings/customShipping {classes, updatedAt}` merge. **writes LIVE**.

| Item | Where | Detail |
|---|---|---|
| Loading | `page.js:1250` | `return null`. Fetch errors only go to the console. |
| Explainer | `:1259-1264` | Used for local cities and for carts that also have apparel; non-local addresses get eShipper; also **offered when re-shipping an order from the orders page**. |
| **+ Add Shipping Class** | `:1267-1274`, `addClass :1228-1240` | Adds `{id:"class-custom-<ts>", name:"New Custom Print Shipping Class", basePrice:14.99, perItemPrice:2.00, deliveryDays:"3-5 days", active:true}` locally. |
| Row fields | `:1292-1336` | Class Title, Base Rate ($), Per Addl Box ($), Delivery Estimate. |
| Row **✕** remove | `:1338-1345` | Local removal, **no confirm**; it persists only on Save. |
| **Save Custom Print Shipping Classes** | `:1350-1360`, `handleSave :1207-1226` | POST; `alert()` on success and on error. |
| `active` flag | `:1237` | Each class has `active`, and consumers check "when any is active" (`ShippingZonesCard.js:88`), but **the UI has no control for `active`**. It is kept as-is from the stored data. A redesign must keep the field (and may add a switch). |

## 16. Custom Apparel Shipping Classes — `page.js:1019-1190`
API: `app/api/admin/apparel-shipping/route.js`. GET `settings/apparelShipping` (defaults: Standard $9.99 + $1.50, Express $19.99 + $3.00, **Apparel Storefront Pickup $0** `pickup-apparel`, `route.js:17-21`). POST the same way as §15 → `settings/apparelShipping`. **writes LIVE**.
- Same UI as §15: add (`:1055-1067`, defaults `class-<ts>`, "New Apparel Shipping Class", 12.99/2.00/"3-5 days"), the 4 row fields (`:1119-1163`), ✕ remove (`:1165-1172`), **Save Apparel Shipping Classes** (`:1177-1187`), alerts.
- The explainer has two paragraphs (`:1086-1091`). The first says "If Print products are in cart, SinaLite print shipping rates apply and apparel shipping is free". This is **out of date** compared with the owner's 2026-12 decision (mixed carts: apparel priced by address, Huuneh +$10 / eShipper +10 %, $25 fallback, promo threshold). It is the second paragraph that describes the current behaviour. Fix the copy, do not lose the card.

## 17. Shipping adjustments API (not on the settings page)
- `app/api/admin/shipping-adjustments/route.js`: GET only, admin only, `no-store`. It returns `adjustmentsOverview()` (`lib/eshipper-billing.js`): `{rows,total,more,less,watched,billed,awaiting,review?,hidden?}`. Read-only (no eShipper call).
- UI: `components/admin/ShippingAdjustmentsCard.js` on the **Admin Dashboard** (`app/[lang]/(site)/admin/page.js:10`), not on Settings. Rows link to `/admin/orders?order=<id>` (`ShippingAdjustmentsCard.js:18,52`). States: loading, error, `hidden`, empty "No eShipper label has been billed differently…", and the totals/rows with a "check by hand" flag. It accepts a `refreshKey` prop for re-fetching.
- **Dangling setting:** the card and `EshipperShipmentCard.js:25,115` refer to "Admin → Settings → **Show cost & profit breakdown on orders**", but **no such control exists on the settings page**. The server hard-codes it: `const showCostsNow = async () => true;` (`app/api/admin/orders/eshipper-shipment/route.js:109`). The redesign should either add this switch (new feature) or drop the references. It is not a lost feature today.

---

## 18. Settings save-target summary

| Card | Route + method | Storage | Live vs local |
|---|---|---|---|
| Stripe (enabled, mode, pk/sk test+live, whsec) | `/api/admin/stripe-settings` POST (GET, POST `action:test`) | `settings/stripe` | **writes LIVE** (no local switch) |
| SinaLite auto-submit, clientId/secret, useLiveApi | `/api/admin/fulfillment-settings` GET/POST | `settings/fulfillment` | **writes LIVE** |
| S&S keys | `/api/admin/ss/credentials` GET/POST/DELETE | encrypted, ss-store | local-only on this computer (prod = Firestore) |
| Google Merchant key + ID; register | `/api/admin/merchant/connection` GET(?check=1)/POST/DELETE; `/api/admin/merchant/register` POST | encrypted, merchant-store | local-only on this computer; register writes to **Google** |
| Custom print pricing | `/api/admin/custom-print-settings` GET/POST | `settings/customPrint` | **writes LIVE** |
| Sales tax | `/api/admin/tax-settings` GET/POST | `settings/tax` / `.data/tax-settings-local.json` | local-only on this computer |
| Shipping zones | `/api/admin/shipping-zones` GET/POST | `settings/shipping_zones` / `.data/shipping-zones-local.json` | local-only on this computer |
| Integrations (eShipper, Places, B2, live labels) | `/api/admin/integrations` GET/POST/DELETE(?field=), `/eshipper-test` POST, `/b2-test` POST | `settings/integration_credentials` (encrypted) / `.data/integration-secrets-local.json` | local-only on this computer (but live labels create real shipments even locally) |
| In-house print shipping classes | `/api/admin/custom-shipping` GET/POST | `settings/customShipping` | **writes LIVE** |
| Apparel shipping classes | `/api/admin/apparel-shipping` GET/POST | `settings/apparelShipping` | **writes LIVE** |

Testing a redesign locally: **do not press Save** on the five "writes LIVE" cards against the real project (memory rule: read-only against live Firestore).

## 19. Settings: confirms, alerts, external calls (quick list)
- `window.confirm`: Remove S&S keys (`SsApiKeysCard.js:60`), Remove Google key (`GoogleMerchantCard.js:98`), Clear integration field (`IntegrationsCard.js:86`), Turn ON live eShipper labels (`IntegrationsCard.js:134`).
- `alert()`: SinaLite webhook copied (`page.js:547`), SinaLite toggle and save failures (`:108,112,137,140`), both shipping-class saves, success and error (`:1044-1049, 1217-1222`).
- No confirm (easy to miss if the redesign adds them, or loses them): Stripe mode switch to Live, Stripe enable toggle, SinaLite auto-submit toggle (**saves at once**), SinaLite LIVE endpoint toggle, ✕ on shipping-class rows.
- External services touched from this page: **Stripe** (balance test), **S&S** (key check), **Google Merchant** (check on every page load + save + register), **eShipper** (login test), **Backblaze B2** (HeadBucket). There is no SinaLite call from this page.
- Keyboard: Enter submits the enclosing form (Stripe form covers the SinaLite inputs; S&S, Merchant, Tax, Zones and Integrations each have their own form). There are no other shortcuts on the page. Escape closes the mobile admin drawer (layout).
- No polling or auto-refresh on Settings. There is one automatic external call: the Merchant `?check=1` on mount.

---

# Customer portal

## 20. Header vs account area (what must not change)

`components/Header.js` is the **site navbar**. It must stay untouched. The account pages render it themselves (`account/page.js:4,399`; `checkout/success/page.js:4,158`). There is no `(site)/layout.js`; each page imports Header and Footer. **login / register / forgot render no Header or Footer at all** (a standalone glass panel), and that is part of their current design.

Account-related pieces **inside Header.js** (navbar, do not change):
- Top bar link "Track order" → `/account` (`Header.js:354-356`).
- Signed-in avatar button (email initial + chevron) toggling `accountMenuOpen` (`:660-692`), with a dropdown (`:695-778`) showing name/email (`:714-717`), **Admin Portal** → `/admin` for `isAdmin` (`:721-737`), My Orders → `/account` (`:742-756`), Sign out → `logout()` (`:760-777`).
- Signed-out "Sign in" link → `/account/login` (`:786-801`).
- Language toggle `LanguageSwitchToggle` next to login (`:808`); mobile menu Admin Portal (`:1224-1226`) and `LanguageSwitchRow` (`:1236`).

Everything below the `<Header />` and above the `<Footer />` in `account/page.js` (`:401-1505`) is the **account area**.

## 21. `/account` — `app/[lang]/(site)/account/page.js`

**Access:** any signed-in user (`useAuth`). Not signed in → `router.push("/account/login")` (`:179-183`). Loading → full-height spinner `t("account.loading")` (`:273-288`). `account/loading.js` shows `RouteSkeleton` instantly on navigation.

**Query string:** `?tab=overview|orders|addresses|profile` and `?filter=all|paid|pending`, read once on mount (`:164-176`). Unknown values are ignored. These are deep-link targets (e.g. a "Track order" or email link). There is no `?order=` param; you cannot deep-link to one order.

**i18n:** all text goes through `t()` (`useT`) with EN/FR (`:50-52`). French gets extra wrapping styles via `fr()` (`:54`). Dates: EN uses the browser locale, FR uses `fmtDate(... dateStyle medium)` (`:56-58`). Status words come from `account.status.<key>`, falling back to `statusAsWords` ("IN_PRODUCTION" → "In production") (`:61-65`; `lib/customer-display.js:31-37`).

### Data loading (`:197-271`)
Four client Firestore queries, merged by id, and sorted by `createdAt` descending:
1. `orders` where `userId == uid`
2. `orders` where `shippingAddress.ShipEmail == email`
3. `pendingOrders` where `userId == uid` (flag `isPendingCollection: true`)
4. `pendingOrders` where `shippingAddress.ShipEmail == email`
A failure in one query is logged and does not block the others. **The orders re-fetch every time the tab changes** (dependency `[user, activeTab]`, `:271`); that is the only "refresh".

Paid vs pending (`:383-390`): pending if it came from `pendingOrders`, or `paymentStatus === "pending"`, or `status === "payment_pending"`.
KPIs (`:393-395`): active = paid and not completed/shipped/delivered; completed; total spent = the sum of `totals.grandTotal || grandTotal` over paid orders.

### Hero banner (`:402-534`)
- Avatar initial, "Welcome, <name or email prefix>", "Commercial account" badge, email • company.
- KPI tiles: Confirmed orders (paid count), **Pending** (only if > 0; **clickable**: goes to the Orders tab with filter=pending, `:491-507`), In progress, **Total volume $** (`:529`).

### Side menu (`:537-662`)
- Tabs: Overview, Orders (with a badge "N pending" when pending > 0, plus the paid count bubble, `:578-604`), Addresses, Profile.
- **Sign out** → `logout()` then `router.push("/")` (`:290-297, 648-661`).
- Responsive: `.account-grid` becomes 1 column at ≤ 900px (`:1509-1516`).

### Tab: Overview (`:668-802`)
- Promo card "designer" (eyebrow/title/text) with CTA → `/products?category=apparel-promotional-wear` (`:671-695`).
- Recent orders (the first 4) (`:698-800`): "View all" → Orders tab. States: loading text, empty (Package icon + text). Each row shows **order number `order.id.slice(0, 8)`** (`:735`). **Note:** this differs from the Orders tab, which uses `customerOrderNumber(order.id)`. Owner item: "order number not matching your AWM code" may still apply here. The row also shows an "Unpaid" chip, "N items • date", a status pill (payment pending / status words / processing), the total, and **Pay Now** (resume payment) or **Details** (→ Orders tab).

### Tab: Orders (`:805-1230`)
- Title/subtitle. Filter pills **All (n) / Paid (n) / Pending (n)** (`:816-865`).
- States: loading spinner; empty per filter (pending / paid / all texts) with **Browse products** → `/products` (`:873-891`).
- Per order card (`:894-1226`):
  - **Payment pending banner** with **Complete payment** (`:917-967`): POST `/api/checkout/resume {orderId}` (`:73-93`), then a redirect to the returned Stripe URL; "Opening Stripe…" while busy; alert on failure (localised `apiErrorText`). The server reuses an open Stripe session or creates a new one, and **refuses checkouts whose tax lines are stale** (`app/api/checkout/resume/route.js:43-75`). Note: the route takes only an `orderId` and has no user check (pre-existing).
  - Header: "Checkout #X" (unpaid) or "Order #X", using `customerOrderNumber(id)` (`-SINALITE` suffix shown as `-PRINT`, `lib/customer-display.js:28`), placed date, status pill (Ready for pickup / status words / processing), total + "CAD" (`:969-1017`).
  - **Store pickup banner** if `isPickup || fulfillmentMethod === "pickup" || ShipMethod` contains "pickup" (`:1020-1068`). When paid and the status is READY_TO_PICKUP / READY_FOR_PICKUP, a green "ready" box shows the **store address and phone hard-coded** (1515 Britannia Rd E, Unit 15, Mississauga, ON L4W 4K1 • (647) 570-1249) and a **Map directions** link (Google Maps, new tab). Otherwise, a line "Fulfillment: Store pickup (address) • will notify when ready / picked up / completed" (hidden when cancelled or refunded).
  - **Tracking banner** if any of `trackingNumber`, `shippingTrackingNumber` or `sinaliteTrackingNumber` is set, or there is a tracking URL (`:1071-1101`). The carrier name passes through `customerCarrierName` (Huuneh → "Local courier"; SinaLite / eShipper / S&S / Stripe names are **hidden**, `lib/customer-display.js:7-20`). The **Track package** button uses `customerTrackingUrl()`, which rewrites a provider's own tracking page to the carrier's public page, or shows no button.
  - **Items** (`:1105-1186`): image (`image || mockupUrl ||` logo fallback), name, qty • optionSummary, **Review proof** link (`item.reviewURL`, new tab; comes from the SinaLite webhook; the owner plans to move proofing in-house), **uploaded artwork links** (`item.artworkFiles[].url`, new tab), line total = price × qty.
  - **Money breakdown** (`:1188-1222`): Subtotal; Promo discount (`promoCode.code`, `totals.discount || promoCode.discountAmount`); Shipping or Pickup "Free"; **per-province tax lines** via `orderTaxLines(order,{lang})` (`lib/tax-display`); **"Total paid" vs "Total due"** depending on paid status.
- Provider names must never reach the customer. This is an owner rule (SinaLite must be invisible to customers). The redesign must keep using the `lib/customer-display.js` helpers everywhere.

### Tab: Addresses (`:1233-1366`)
- **Add address** toggles an inline form (`:1242-1291`): Label (required), Phone (required), Address line 1 (required), Line 2, City (required), Province (required, free text), Postal code (required), "Set as default" checkbox. Country is fixed to `"CA"` (state only, no input, `:159`).
- Save (`handleAddAddress :325-365`): writes **`users/{uid}.addresses`** (the full array) with the client Firestore `updateDoc`. A new id comes from `crypto.randomUUID()`. The first address is automatically the default, and setting a new default clears the others. **writes LIVE** (client SDK, Firestore rules apply). Errors are only logged to the console (no UI error).
- **Cancel** closes the form.
- Empty state (MapPin, text) (`:1293-1298`). Cards show the Default badge, name, lines, city/province/postal, country • phone.
- **Delete** (`:1344-1359`, `:367-380`): **no confirm**. If the default is removed, the first remaining address becomes the default. Writes `users/{uid}.addresses`.
- There is no edit of an existing address and no "make default" on an existing one (not features today).

### Tab: Profile & security (`:1369-1503`)
- View mode: Full name, Email, Company ("Not specified"), Phone.
- **Edit profile** → form: Full name (required), Company, Phone, Email (disabled, read-only). **Save changes** → `updateDoc(users/{uid}, {name, phone, company, updatedAt})` and a local `setUserData`. The success notice shows for 4 s. Failure → `alert`. **Cancel**.
- **Change password** form (`:1448-1500`): New + Confirm (minLength 6), client checks mismatch and < 6 (`:115-123`), then `updatePassword(auth.currentUser, …)` (Firebase Auth). Errors: `auth/requires-recent-login` → "sign in again" text; FR `auth/weak-password`; otherwise the Firebase message (EN) or a generic one (FR). The success notice shows for 4 s.
- Note: register requires ≥ 8 characters (`register/page.js:37`), but change-password allows ≥ 6. This inconsistency exists today.

## 22. `/account/login` — `app/[lang]/(site)/account/login/page.js`
- No Header or Footer. Glass panel with a framer-motion fade/scale (`:56-60`), logo, subtitle.
- Signed in already → `router.push("/account")` (`:22-25`). **Admins are also sent to `/account`, not `/admin`.**
- Fields: Email (type email, Mail icon), Password (Lock icon), link **Forgot password?** → `/account/forgot` (`:129-136`).
- Submit → `login(email,password)` (Firebase Auth, `lib/auth-context`), then `/account`. Errors: invalid credential / user not found / wrong password → one "invalid" message (no account enumeration); too-many-requests; generic.
- Link "No account? Create one" → `/account/register`.

## 23. `/account/register` — `app/[lang]/(site)/account/register/page.js`
- Same shell. Already signed in → `/account`.
- Fields: Full name, Email, Password, Confirm password. Client checks: mismatch; length < 8.
- Submit → `register(name,email,password)` (creates the Firebase Auth user plus the `users/{uid}` doc in auth-context), then `/account`. Errors: email-already-in-use, weak-password, generic.
- Link → `/account/login`.

## 24. `/account/forgot` — `app/[lang]/(site)/account/forgot/page.js`
- Same shell. The logo links home (`aria-label`).
- Email input → `resetPassword(address, lang)`. Firebase sends the email; in French it uses Firebase's FR template (`:3-6`).
- **Always shows the same "sent" message whether or not the account exists** (`auth/user-not-found` is treated as success, `:35-36`). This is anti-enumeration; keep it.
- Errors: invalid/missing email, too many requests, generic. `role=status` / `role=alert`.
- Link **Back to login**.

## 25. `/checkout/success` — `app/[lang]/(site)/checkout/success/page.js`
- Renders Header + Footer. `Suspense` fallback "loading" text (`:159-163`).
- Query params: **`orderId`** and **`session_id`** (Stripe) (`:20-21`).
- On mount: **`clearCart()` always** (`:27`). Then GET `/api/checkout/confirm?orderId=…&session_id=…`. That route finishes the order if the Stripe webhook has not yet, but only after Stripe confirms payment (`app/api/checkout/confirm/route.js:4-6`).
- **Polling:** on HTTP 202 (Stripe still settling) it retries every 3 s, at most 6 tries (`:43`). Cleanup on unmount (`:48`).
- On success: **`trackPurchase(orderId || sessionId, orders)`**, the Google Ads / GA purchase event, sent once (owner rule: once-only value conversions; `lib/analytics`). Then it shows `OrderSummary`.
- `OrderSummary` (`:115-152`): "Order number" or "Order numbers" (a **mixed cart is split into parts**, e.g. a print part `-PRINT` and an apparel part), each `#customerOrderNumber(id)`; up to 6 items "name × qty", plus "+N more"; **total = sum of the parts' grandTotal** in CAD.
- Fallback when confirm hasn't returned orders yet but `orderId` exists: "Tracking ID" box with `customerOrderNumber(orderId)` (`:84-99`).
- Buttons: **View order** → `/account`; **Continue shopping** → `/`.

## 26. Portal: easy-to-lose details
1. `?tab=` / `?filter=` deep links on `/account` (`account/page.js:164-176`) and the clickable Pending KPI tile (`:491-507`).
2. The success page's 202 retry loop, the one-time `trackPurchase`, `clearCart` on mount, and multi-part order numbers.
3. Provider-name scrubbing (`customerCarrierName`, `customerTrackingUrl`, `customerOrderNumber` `-SINALITE`→`-PRINT`) on every customer-visible order field.
4. Four-query order merge (by uid **and** by ship email, across `orders` and `pendingOrders`), so guest-checkout orders show up after the customer registers with the same email.
5. Resume payment for pending checkouts (both the Overview "Pay Now" and the Orders "Complete payment").
6. Pickup ready box with the hard-coded store address, phone and Maps link; both status spellings READY_TO_PICKUP / READY_FOR_PICKUP.
7. Per-province tax lines (`orderTaxLines`) and "Total paid" vs "Total due".
8. Proof review link (`item.reviewURL`) and artwork file links per item.
9. Forgot-password anti-enumeration behaviour; login's single "invalid" message.
10. FR/EN: every string via `t()`; FR date formatting; FR-only wrapping styles.

---

## 27. Counts
- Pages/routes in scope: **6 pages** (`/admin/settings`, `/account`, `/account/login`, `/account/register`, `/account/forgot`, `/checkout/success`), plus **11 API route files** (stripe-settings, fulfillment-settings, custom-print-settings, tax-settings, shipping-zones, integrations, integrations/eshipper-test, integrations/b2-test, apparel-shipping, custom-shipping, shipping-adjustments), plus 3 related routes used by settings cards (ss/credentials, merchant/connection, merchant/register).
- Settings cards: **14** (Stripe header toggle, Environment mode, API credentials, Stripe webhook, SinaLite webhook, SinaLite submission + OAuth, S&S, Google Merchant, Custom print pricing, Sales tax, Local delivery & live rates, Integrations, In-house print shipping classes, Apparel shipping classes).
- Editable settings (distinct persisted keys): Stripe 7, SinaLite 4, S&S 2, Merchant 2, custom print 3, tax 1 GST + 13 province rates + 4 collect switches + 5 registration numbers, zones 6, integrations 8 + live-labels switch, shipping classes 2 arrays × 4 fields (+ hidden `active`). That is about **70**.
- Settings action buttons: **25** (Stripe enable, Test mode, Live mode, Show key, Test Stripe, Copy Stripe URL, Copy SinaLite URL, SinaLite auto-submit, SinaLite endpoint, Save SinaLite, Save Stripe, S&S save, S&S remove, S&S eye, Merchant save, Merchant test, Merchant remove, Merchant register, Save pricing, Tax reset, Tax save, Zones save, Integrations: Clear (per field) / Live labels / Test B2 / Test eShipper / Save, Add/remove/save × 2 shipping managers).
- Account tabs: **4** (+ 3 order filters). Portal actions: about **20**.
