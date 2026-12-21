# Google Ads conversion tracking (Apex Workwear)

Last updated 2026-12-20. This explains how purchase tracking works on the site, what to set up in
Google Ads, and how to test without sending anything to Google.

## Why it changed

- Before, the only Google Ads conversion was a rule in the Ads account: "page view of a URL that
  starts with `https://www.apexworkwear.ca/checkout/success`". Every view of that page counted:
  refreshes, the back button, a bookmarked link, a different phone. It also carried no order value,
  so "Maximize conversion value" bidding had nothing to work with. (Dec 13: 20 conversions and 1 paid order.)
- gtag.js was loaded twice (once per tag id).
- Ad-click ids (gclid) were kept only in the browser and never reached the order.

## How it works now

1. **One Google tag loader.** The first script in `app/layout.js` (`lib/tracking-boot.js`) sets up
   `gtag` and queues `config` for `AW-18524779255` (Google Ads) and `GT-578B9MQH` (the Merchant Center
   Google tag). `components/GoogleTags.js` then loads `gtag.js` once, plus Microsoft Clarity.
2. **Ad clicks are saved on every page.** `components/TrackingRoot.js` reads `gclid`, `gbraid`,
   `wbraid` and `utm_source/medium/campaign/term/content` from ANY landing page (Search, Shopping,
   Performance Max, display, email…), with the landing path and time. They are kept in the browser
   for 90 days (a new ad click replaces the old one). `proxy.js`, the category redirects and the
   `/checkout/success` redirect keep these tags (and `tracking_test`) on redirects.
3. **The checkout carries them.** The cart sends them with the checkout request. The server checks
   them (`sanitizeAttribution` in `lib/ad-conversion.js`: known keys, strings, length caps, safe
   characters, not older than 90 days) and saves them as `adAttribution` on the pending order; they
   are copied onto the order(s). Admin order screens show "Came from Google Ads" plus source / campaign.
4. **The thank-you page moved** to `/order/confirmed`. `/checkout/success` redirects there (307,
   query string kept), so the old page-view rule can never match again. The page shows
   "Confirming your payment..." and shows the confirmation only after the server confirms the
   order. If the payment went through but the order is still being saved (the Stripe webhook is
   busy), it says "Payment received, finishing your order..." and keeps checking for up to 3
   minutes (`lib/confirm-polling.js`); a paid order never shows "not found". Unknown ids, and
   unpaid ones after 3 minutes, show "We couldn't find this order" and send no tracking at all.
   If the server has marked the conversion, the browser sends it even if the customer has
   already clicked away from the page.
5. **The server decides, once.** The page calls `GET /api/checkout/confirm`. When the order is paid,
   the server (`lib/ad-conversion-server.js`) reports it only if ALL of these hold:
   - Stripe confirmed the payment (the existing checks; every part of a split order is paid);
   - the payment was less than 24 hours ago, by Stripe's own payment time (the charge time read from
     Stripe), not the time the order was saved (which can be days later after webhook retries);
     if Stripe's time can't be read, nothing is reported;
   - it is not a test: Stripe session id starting `cs_test`, payment method `mock_stripe`, or the
     site running on localhost / this computer;
   - it was not placed by, and the page was not opened by, a staff or admin account (Firebase custom
     claim `admin`, a `staff` claim, or `users/{uid}.role == "admin"`); if that check fails
     (Firebase error), nothing is reported;
   - `GOOGLE_ADS_PURCHASE_LABEL` is set;
   - it was not reported before. The server marks it with `create()` of `adConversions/{checkoutId}`
     (fails if it exists), so 10 refreshes, the back button or another phone give exactly one
     conversion. Order documents are not changed for this.
6. **The browser sends what the server said.** When the answer is `report: true` the page sends
   `gtag("event", "conversion", { send_to: "AW-18524779255/<label>", value, currency: "CAD", transaction_id })`
   and a `purchase` event to `GT-578B9MQH` with the same `transaction_id` (the order code, e.g. `AWM-1234567`).
   - **Value** = products after discounts, without tax and shipping, for the whole checkout (a print +
     apparel order split in two is ONE conversion with the whole value).
   - `transaction_id` also lets Google drop duplicates on its side.
   - If only the label is missing, no Ads conversion is sent and nothing is marked; the Merchant
     Center `purchase` event is still sent once per browser.
7. **Funnel events** (`lib/analytics.js`): `view_item` (print and apparel product pages), `view_cart`,
   `add_to_cart`, `begin_checkout` (checkout clicked, before payment), `click_call` (every `tel:`
   link), plus the existing `view_item_list` / `select_item` on category pages.

## What the developers must do in Google Ads (in this order)

1. **Create the purchase conversion.** Google Ads → Goals → Conversions → New conversion action →
   Website → "Add a conversion action manually" (set up with code, not by URL):
   - Category: **Purchase**
   - Value: **"Use different values for each conversion"** (default value e.g. 1 CAD is only a fallback)
   - Count: **"One"** (one conversion per click)
   - Click-through window: 30 days or more; attribution: data-driven (Google's default)
   - Save, then open "Tag setup" → "Install the tag yourself" → Event snippet. It shows
     `send_to: 'AW-18524779255/XXXXXXXXXXXX'`. The part after the slash is the **label**.
   - Do not paste the snippet into the site; the site sends the event itself.
2. **Put the label on the server.** Vercel → Project → Settings → Environment Variables (Production):
   - `GOOGLE_ADS_PURCHASE_LABEL` = the label only (e.g. `AbCdEfGhIjKl12`), no `AW-…/` part.
   - `GOOGLE_ADS_ID` = optional. Leave it unset to use `AW-18524779255`.
   - **Redeploy** (environment variables only apply to new deployments).
3. **Deploy the label and this code together.** Without the label the new code reports no
   purchase conversions to Ads (Admin → Conversion Tracking shows it in red).
4. **Retire the old conversion.** Set the old "page view of /checkout/success" conversion action
   (label `ZRxQCM_WzKodEPflpoFF`) to **Secondary** (Goals → Conversions → the action → "Goal and
   action optimization" → Secondary), so it no longer drives bidding. It cannot fire any more
   (the URL redirects), but keep it for history rather than deleting it.
5. Make sure the new action is **Primary** and is in the account goal that "Maximize conversion
   value" uses. Google can take a few hours to show the first conversion, and up to a day to mark
   the action "Recording conversions".
6. **Search ads:** nothing extra is needed on the site. Keep **auto-tagging ON** (Admin → Account
   settings → Auto-tagging) so every ad click carries a `gclid`. Adding UTM tags in the final URL
   suffix (e.g. `utm_source=google&utm_medium=cpc&utm_campaign={campaignid}&utm_term={keyword}`) is
   optional; they show on admin orders.
7. Optional, later: Enhanced conversions, and uploading offline conversions with the `gclid` saved
   on each order (`adAttribution.gclid`) for customers who close the tab before the thank-you page.

## How to test without sending anything to Google

Test mode is per browser tab and sends nothing:

- Start from the home page with **`?tracking_test=1`**: `https://www.apexworkwear.ca/?tracking_test=1`,
  and **check that the test panel is showing** before you click anything. No panel = live mode
  (real events go to Google): close the tab and start again.
  In that tab: the Google tag and Clarity are **not loaded at all**, `window.gtag` only records the
  call, and a panel at the bottom says **"Tracking test mode - nothing is sent to Google"** and lists
  every event with its parameters (`view_item`, `add_to_cart`, `view_cart`, `begin_checkout`,
  `click_call`, `conversion`, `purchase`…). It stays on for that tab until **`?tracking_test=0`** or
  the tab is closed.
- In test mode the order confirmation page asks the server for a **dry run**: the answer says what it
  WOULD do (`wouldReport`, `reasons`, `payload`) and the server writes no `adConversions` doc.
  The panel shows a `tracking_dry_run` entry with the reasons, then the `conversion` / `purchase`
  events it would send. (Confirming a pending checkout still finishes that order as normal: that
  is the order itself, not tracking.)
- **Admin → Conversion Tracking** (`/admin/tracking`, full admins only):
  - status: Ads id, whether the label is set (**MISSING in red** means Ads receives no purchase
    conversions), the tag ids;
  - "Open the site in test mode";
  - **"Simulate a purchase (dry run)"**: runs the server decision and the exact browser event builder
    on a made-up split order ($150 of products, $15 off, $12 shipping, HST) and shows the events.
    The value must be **$135.00**. Nothing is saved or sent;
  - the last 50 conversions reported (time, order code, value, had gclid).
- Stripe **test** orders (`cs_test_…`), stand-in orders and anything on localhost are never reported,
  even outside test mode, and neither are orders placed by staff accounts. So a staff member
  checking the live site does not create conversions either.
- After going live, check in Google Ads → Goals → Conversions → the new action → "Diagnostics", and
  Google Tag Assistant (tagassistant.google.com) on a normal (not test mode) tab: one Google tag
  with two destinations, `AW-18524779255` and `GT-578B9MQH`.

## Files

- `lib/ad-conversion.js` – rules: decision, value, attribution sanitizer, browser event builder (pure, tested)
- `lib/ad-conversion-server.js` – staff check, `adConversions` create(), dry run
- `app/api/checkout/confirm/route.js` – returns `adConversion` with the order
- `app/order/confirmed/page.js` – the thank-you page; `next.config.mjs` – the redirect
- `lib/tracking-boot.js`, `components/GoogleTags.js`, `components/TrackingRoot.js`, `components/TrackingTestPanel.js`
- `lib/analytics.js` – events; `app/cart/page.js` sends `adAttribution` and `begin_checkout`
- `app/admin/tracking/page.js`, `app/api/admin/tracking/route.js`, `lib/tracking-sample.js`
- `components/admin/OrderAdSource.js` – "Came from Google Ads" on admin order screens
- `firestore.rules` – `adConversions`: no browser access (Admin SDK only). **Deploy the rules too.**
- `tests/ad-conversion.test.mjs`
