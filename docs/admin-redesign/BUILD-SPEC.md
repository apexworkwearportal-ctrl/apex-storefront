# Apex Workwear admin redesign: build spec

For the developer or AI coder rebuilding the Apex Workwear admin (apexworkwear.ca). The screens are in `design/` as plain HTML: open `design/index.html`. This spec says what to build; the HTML shows how it looks. Where they disagree, the HTML wins for looks and this spec wins for rules.

## 1. Rules that must hold

- **Keep every existing feature.** Every page, tab, field, button, pop-up and setting in the current admin stays. This redesign only reorganizes and restyles. Section 6 maps all 68 old menu items, tabs and pop-ups to their new place. If something in the current code isn't listed, keep it anyway and put it in the closest section.
- **Internal progress vs customer status.** The Production progress strip on an order page (Received, Blanks ordered, In production, Ready, Shipped or Completed, and the print steps) is internal and staff only. It is never shown to customers, in emails or in the portal. The customer only ever sees the status set with **Change status**. Label the strip "Internal · staff only" everywhere, desktop and phone.
- **Customer portal navbar stays as it is.** On the customer portal pages, the website navbar (top bar with phone number, Help Center & Contact, Instant logo preview banner, Track Order, CAD, EN/FR; the logo, search, Mockup Builder, account, FR and cart row; the category menu from Custom Apparel to 3 Hour Printing) is the live site navbar. Do not rebuild, restyle or replace it. Only the account area below it is new. The striped note above it on the design boards is a design note, not part of the page.
- **Admin-only data.** Costs, profit, supplier names (SinaLite, S&S), supplier order numbers and invoices are admin only. Never show them on anything a customer sees.
- **Confirm before anything that leaves the building.** Sending emails, placing S&S orders, making eShipper labels, saving to the live store (header menu, homepage, settings) and deleting keep a confirm or preview step. Buttons that open one end in "…".
- **Limited staff** see only the sidebar items for their area and no Add product buttons (see Frame and system states).
- **Logo.** Every screen uses a text placeholder for the logo. Replace it with the real Apex Workwear logo, unchanged. The Apex peak icon must look exactly like the real logo wherever it is shown whole; cropping is fine, redrawing or altering it is not.
- **Sample data.** Names, emails and addresses are placeholders. Values in square brackets like [cost] or [price] are unknown figures; use the real data.

## 2. Design tokens

Stylesheet: `design/screens/apex.css` (all tokens and components). Light is the default; the `.dk` class switches to dark. Font: SF Pro on Apple devices, Inter elsewhere (`--f`).

| Token | Light | Dark | Use |
|---|---|---|---|
| `--bg` | `#F2F2F7` | `#0B0A16` | Page background |
| `--surf` | `#FFFFFF` | `#17162A` | Cards, top bars |
| `--surf2` | `#F6F6F9` | `#211F37` | Inputs, soft fills |
| `--side` | `#F7F7FA` | `#100F1F` | Sidebar |
| `--elev` | `#FFFFFF` | `#25233D` | Raised controls |
| `--l1` | `#14122A` | `#F5F5FA` | Main text |
| `--l2` | `#5F5E70` | `#B3B2C4` | Secondary text |
| `--l3` | `#737285` | `#9897AB` | Tertiary text |
| `--sep` | `#E4E4EC` | `#2C2B45` | Lines and borders |
| `--ctl` | `#E9E9EF` | `#2A2943` | Controls, switches off |
| `--acc` | `#F97316` | `#FB8A3C` | Accent (Apex orange), primary buttons |
| `--acc-t` | `#C2410C` | `#FDA868` | Accent text |
| `--acc-soft` | `#FFF1E6` | `#3A2516` | Accent tint |
| `--ink` | `#14122A` | `#F5F5FA` | Navy, selected chips and pills |
| `--blue` | `#0062CC` | `#5AA9FF` | Received |
| `--green` | `#1A7F37` | `#4ADE80` | Ready, success |
| `--orange` | `#B45309` | `#FDB04F` | Warnings, in production |
| `--red` | `#C9001A` | `#FF7A70` | Errors, destructive |
| `--indigo` | `#4B48C9` | `#9C9BFF` | Blanks ordered, internal label |
| `--teal` | `#0B7A85` | `#55D6E6` | Shipped |
| `--gray` | `#636366` | `#A1A1A8` | Completed |
| `--yellow` | `#8A5A00` | `#FFD866` | Pending |
| `--purple` | `#8E3AB8` | `#D99BFF` | Submitted to SinaLite |
| `--sh` | `0 1px 2px rgba(20,18,42,.05),0 6px 18px rgba(20,18,42,.05)` | `0 0 0 1px rgba(255,255,255,.06)` | Card shadow |
| `--sh2` | `0 14px 40px rgba(20,18,42,.14)` | `0 18px 50px rgba(0,0,0,.5)` | Raised shadow |
| `--glass` | `rgba(255,255,255,.72)` | `rgba(23,22,42,.72)` | Frosted bars |

**Type:** large title 30/36 bold (`.lt1`), title 20/26 (`.t2`), section 16/22 semibold (`.t3`), body 14/20, small 12.5, caption 11 uppercase tracking .06em (`.cap`). Numbers use tabular figures (`.num`). Codes and IDs use the mono font (`.code`).

**Shape:** cards radius 14 (sheets 22, big headers 18), buttons 10 (large 12), inputs 9, pills and chips fully round. Spacing steps 4, 6, 8, 10, 12, 14, 16, 20, 24, 32. Page padding 20–32 desktop, 16 phone.

**Motion:** cards rise in on load (0.55 s, cubic-bezier(.2,.8,.2,1), 10 px up, staggered 50 ms with `.d1`–`.d6`). Buttons press to 96 % scale. Hover lift on cards 2 px. Dark mode switch slides 0.35 s with a slight overshoot. The current step pulses softly (2.4 s). Everything respects reduced motion: turn animations off when the user asks for it.

**Status colours (pills):** Received blue, Blanks ordered indigo, In production orange, Ready for pickup green, Shipped teal, Completed gray, Pending yellow, Submitted to SinaLite purple, Cancelled red.

## 3. Layout and navigation

Desktop: left sidebar (220–260 px) plus main area. Top row of every page: the section's **pill tabs** on the left; **Full screen**, the **bell** (notifications, with a count) and the **Dark mode** switch on the right. Sidebar footer: signed-in admin, status dot "All systems running", sign out, and "Apex Workwear Suite". Search with ⌘K sits at the top of the sidebar (the old top-bar search did nothing; make this one work).

### Sidebar: 5 groups, 17 items, pill tabs inside each

**Top**

- Dashboard (`Dashboard.html`)
- Needs action (`Orders.html`)

**Print**

- Print orders (`PrintOrders.html`): pill tabs All print orders (`PrintOrders.html`), Artwork proofs (`ProofReview.html`)
- Print products (`Products.html`): pill tabs Products (`Products.html`), Categories (`Categories.html`)
- Print pricing (`Pricing.html`): pill tabs Calculator (`Pricing.html`), In-house formula (`Costing.html`), Markups and sale (`Markups.html`)

**Apparel**

- Apparel orders (`ApparelOrders.html`): pill tabs All apparel orders (`ApparelOrders.html`), S&S invoices (`SSInvoices.html`)
- Apparel products (`Apparel.html`): pill tabs Apparel catalog (`Apparel.html`), S&S added (`SSAdded.html`), Browse S&S (`SSCatalog.html`), Print areas (`PrintAreas.html`)
- Apparel categories (`ApparelCats.html`)
- Apparel pricing (`VolumePricing.html`): pill tabs Volume pricing (`VolumePricing.html`), Decoration prices (`Decoration.html`)
- S&S ordering (`SetSSOrdering.html`)

**Shop**

- Storefront (`MegaMenu.html`): pill tabs Header menu (`MegaMenu.html`), Homepage products (`Homepage.html`)
- Abandoned checkouts (`Abandoned.html`)
- Promo codes (`Promos.html`)
- Google (`Google.html`): pill tabs Merchant status (`Google.html`), Design images (`GoogleImages.html`), Feed items (`GoogleFeed.html`), Feed settings (`GoogleFeedSettings.html`), Search Console (`GoogleSearch.html`)

**Business**

- Tax report (`Tax.html`)
- Users and access (`Users.html`)
- Settings (`Settings.html`): pill tabs Payments (`Settings.html`), Suppliers (`SetSuppliers.html`), Sales tax (`SetTax.html`), Delivery and shipping (`SetDelivery.html`), Integrations (`SetIntegrations.html`), Sync (`Sync.html`), App and full screen (`SetApp.html`)

Print and Apparel each get their own heading because their orders work differently: print goes to SinaLite or the in-house press, apparel needs blanks from S&S and decoration in-house.

## 4. Phone and installed app

- Every admin page and pop-up has a phone version (`M-*.html`, plus `Phone*.html` for dashboard, needs action, apparel order and the menu). Width 390.
- Phone navigation: a frosted top bar (menu button, group and page name, bell, dark mode) with the section's pill tabs scrolling sideways under it, and a bottom tab bar: Home, Print, Apparel, Shop, Menu. Menu lists all 17 items and App and alerts.
- Phone rules: tables turn into stacked rows with each value labelled; grids become one column (figure cards two across); side panels move under the main content; pop-ups open as bottom sheets with a grab handle and full-width buttons; touch targets at least 44 px.
- Production progress on phone: one thin row of 5 segments with "Step N of 5: …" under it, still labelled Internal · staff only.
- **Full screen:** the Full screen button in the desktop top bar uses the browser Fullscreen API on the whole page. Esc or the button again leaves. Hidden on phone.
- **Install as an app (Chrome and iPhone):** a web app manifest scoped to `/admin` only (name "Apex Admin", `start_url` `/admin`, `display` `standalone`, theme `#14122A`, icons 192 and 512 px plus maskable, made from the real logo). Link it only from admin pages, so the customer shop is unaffected. Add a small service worker on `/admin`. Catch Chrome's install prompt and show it as Install Apex Admin in Settings › App and full screen. Add the Apple touch icon and Apple web app tags so iPhone Add to Home Screen gives the same icon and its own window.
- **iPhone install:** Safari › Share › Add to Home Screen › keep Open as Web App on › Add (see `PhoneInstall.html`).
- **Push alerts:** Web Push with VAPID keys; the service worker shows each alert; the server sends one on these events: new paid order, artwork needs a look, S&S order accepted or failed, label made or shipping problem, abandoned checkout (daily), sync problems. Each is a switch in Settings › App and full screen. Ask for permission only after a tap on Turn on alerts. Store each device's subscription against the admin who allowed it and only send alerts for areas that person can see. On iPhone alerts need iOS 16.4 or later and only work from the Home Screen app, not a Safari tab. Set the icon badge with the Badging API and clear it as alerts are read. Tapping an alert opens that order or page (see `PhoneAlerts.html`, `M-Notifications.html`).
- The bell panel (`Notifications.html`) lists the same alerts in the admin, with filters, mark all read and unread dots.

## 5. Every screen

Grouped as on the design canvas. Sections and actions are read straight from each screen; open the HTML for fields and layout. Phone versions share the same content.

### Overview and map

- **theme and directions** (`Main.html`): One SwiftUI-style theme, in light and dark. Every admin screen from today’s panel, the order pop-ups, the customer portal and phone layouts, built from the real fields in today’s admin. Each canvas page holds one area. Open a screen and press Play to click through, and use the Dark mode switch at the top right.
  - Sections: Colour · Light; Colour · Dark; Type; Components; Motion
  - Actions: Send blank order to S&S; Change status; Mark blanks ordered; Work sheet; View all
- **Where everything went** (`Map.html`): Every menu item, tab, pop-up and state from the current admin, and where it lives now. 70 rows. Nothing was dropped.
  - Sections: Sidebar · Overview; Sidebar · Price calculator; Sidebar · Catalog and products; Sidebar · Apparel and embroidery; Sidebar · Orders and fulfillment; Sidebar · Marketing and promotions; Sidebar · System and integrations; Frame; Order pages and pop-ups; Catalog pop-ups; Phone; Added since
  - Actions: Open
- **Dashboard** (`Dashboard.html`): Nov 24 to Dec 23 · Revenue is product sales after discounts, before shipping and tax.
  - Sections: Needs you; Revenue by day; Recent orders; Best sellers
  - Actions: Add product; All orders; Open; Connect Google Analytics
- **Orders** (`Orders.html`): Print and apparel in one list, grouped by what happens next. Each button opens a short confirm sheet first.
  - Sections: Send to SinaLite; Order blanks; In production; Ready for pickup; Shipped
  - Actions: Review and send…; Send blank order…; Print label…; Mark picked up…; Mark completed…
- **Notifications** (`Notifications.html`)
  - Actions: Mark all read
- **App window** (`AppMode.html`): Installed from Chrome, or added to an iPhone Home Screen from Safari, it opens in its own window with no address bar or tabs, and can send alerts.
  - Sections: Dashboard; Install, step by step; What the build needs
  - Actions: iPhone steps; iPhone alerts; App settings

### Print

- **Print orders** (`PrintOrders.html`): Business cards, flyers, signs and other print. Sent to SinaLite, printed in-house, or custom in-house jobs.
  - Actions: View
- **Artwork proofs** (`ProofReview.html`): Print artwork that needs a look before it goes to SinaLite or the press.
  - Actions: Email customer for a new file; Replace file; Accept and continue
- **Print order** (`PrintOrder.html`)
  - Sections: Production progress; Order items · 2; Pricing and payment; Order facts; Customer; Shipping and fulfillment; Shipping; Status history
  - Actions: Change status; Email customer; Work sheet; Change status…; Replace; Add or replace file; Email; Call; Save details; Save and notify customer…; Mark delivered…
- **Products** (`Products.html`): 192 synced from SinaLite with Apex’s markup, 11 custom in-house.
  - Actions: Export; Advanced import; Add custom product; Edit
- **Print categories** (`Categories.html`): 92 print categories: slug, parent, order, home visibility, markup, description and hero image.
  - Actions: New category; Edit
- **Edit product** (`EditProduct.html`): Synced from SinaLite · Flyers · visible in shop
  - Sections: Product information; Options customers choose; Shop images; Shop settings; Pricing and markup; Sale price; SinaLite details
  - Actions: Discard; Save changes
- **Custom product** (`CustomProduct.html`): Custom in-house product · priced by Apex’s own formula
  - Sections: Print sizes; Quantity presets; Sides and print mode; Extra options; Live pricing check
  - Actions: Discard; Save product; Add size
- **Pricing calculator** (`Pricing.html`): Test selling prices with the real markup formulas before you apply them.
  - Sections: Simulator inputs; Result
  - Actions: Calculate price
- **In-house print formula** (`Costing.html`): Click charges and the markup multiplier used for every custom in-house print product.
  - Sections: Formula settings; Live simulator
  - Actions: Save formula…; Show each step
- **Markups and sale** (`Markups.html`): Set the sitewide markup, run a sale, and override the markup for any category.
  - Sections: How the sitewide markup works; Sitewide sale; How the rules stack; Category markup overrides
  - Actions: Save sitewide rules; Clear sale; Save

### Apparel

- **Apparel orders** (`ApparelOrders.html`): Printed or embroidered garments. Each has an AWM- code; blanks come from S&S, decoration is done in-house.
  - Actions: View
- **S&S invoices** (`SSInvoices.html`): Imported from S&S and matched to apparel orders by PO or AWM- code. Supplier costs, admins only.
  - Actions: Import from S&S; PDF
- **Order AWM-XHqQFb8** (`Order.html`)
  - Sections: Production progress; Garment; Pricing and payment; Customer; Delivery; Shipping; Blank orders (S&S); Status history
  - Actions: Change status; Email customer; Work sheet; Print label · 1 box; Change status…; Download; Email; Call; Add a box size; Check live prices; Ordered by phone or web; Send blank order to S&S…
- **Apparel catalog** (`Apparel.html`): Garments set up by hand in the Apparel catalog. Most apparel comes from S&S.
  - Actions: Browse S&S; Add apparel product; Edit
- **S&S added products** (`SSAdded.html`): 471 S&S garments in the shop. Pick one to edit it on the right. Cost stays admin-only.
  - Actions: Add from S&S; Show in shop; Hide; Refresh from S&S; Remove…; View in shop; Refresh; Save
- **S&S catalog** (`SSCatalog.html`): Pick garments from S&S Activewear Canada and add them to the shop. Customers pay your sell price; S&S cost stays admin-only.
  - Actions: Add selected; Refresh from S&S; Quick add
- **Print areas** (`PrintAreas.html`): Default print boxes for each garment type. Every S&S product of that type uses them, scaled by its own size chart.
  - Sections: T-shirts, polos, crewnecks and shirts; Hoodies; Jackets, vests and outerwear; Caps and headwear; Bags; Pants and shorts; Aprons and accessories
  - Actions: Reset to default; Adjust front; Adjust back
- **Edit apparel product** (`EditApparel.html`): Apparel catalog · Tops · T-shirts
  - Sections: Sizes; Colours; Print locations; Volume pricing; Garment views
  - Actions: Discard; Save product
- **Apparel categories** (`ApparelCats.html`): One tree for all apparel: the Custom Apparel menu, shop filters, the S&S catalog and the Apparel catalog use it.
  - Sections: Tops 264; Outerwear 61; Bottoms 42; Headwear 72; Accessories 29; Gender and Shop By
  - Actions: New subcategory
- **Apparel volume pricing** (`VolumePricing.html`): Quantity discounts and print pricing for every S&S garment. Customers only ever see the final price.
  - Sections: Volume tiers; Print pricing
  - Actions: Save pricing…; Add tier
- **Decoration prices** (`Decoration.html`): Which methods each garment type offers, and the screen print and embroidery price grids.
  - Sections: Methods by category; Screen printing; Embroidery
  - Actions: Save decoration settings…
- **Settings · S&S ordering** (`SetSSOrdering.html`): Used by Send blank order to S&S on apparel orders. Blanks ship to this address for decoration.
  - Sections: Default shipping address; Default billing address; Payment
  - Actions: Save settings…; Same as shipping; Find saved cards

### Shop

- **Header menu** (`MegaMenu.html`): The storefront’s top menu: order, badges, icons, dropdown subcategories and spotlight banners.
  - Actions: Auto-sync from database; Save menu to the live store…; Add to menu
- **Homepage products** (`Homepage.html`): The 6 spotlight cards in the Featured products and best sellers grid on the home page.
  - Sections: #1 3-Hour 12pt Postcards and Rack Cards; #2 Standard Business Cards; #3 16pt Gloss Laminated Business Cards; #4 Foam Board Signs; #5 13oz Gloss Vinyl Banner; #6 13oz Matte Vinyl Banner
  - Actions: Add product card; Save homepage…
- **Abandoned checkouts** (`Abandoned.html`): Started but never paid on Stripe. These are not production orders.
  - Actions: View; Email offer
- **Abandoned checkout** (`AbandonedDetail.html`): Hayden Baker · started Dec 18, 2026 · never paid
  - Sections: Cart; Customer files; Customer; Delivery; Stripe
  - Actions: Delete checkout; Email offer…
- **Promo codes** (`Promos.html`): Site-wide, category or product discounts, with limits per customer.
  - Actions: Create promo code; Disable
- **Google Merchant status** (`Google.html`): Live status of every product in Google Merchant Center, with the reason when one is held back.
  - Actions: Refresh; Open integrations; Edit product
- **Google design images** (`GoogleImages.html`): The “Your design here” photos sent to Google for apparel listings.
  - Sections: Default logo placement by garment type; Edit image
  - Actions: Use default; Save image
- **Google feed items** (`GoogleFeed.html`): Everything the product feed sends to Google. Each product’s own Google details are on its Google Merchant tab.
  - Actions: Refresh
- **Google feed settings** (`GoogleFeedSettings.html`): The feed links to give Google, and how the feed is built.
  - Sections: Feed links; Settings
  - Actions: Save settings; Copy
- **Google Search Console** (`GoogleSearch.html`): How the site and its product pages show in Google Search.
  - Sections: Top product pages; Sitemaps; Property
  - Actions: Save property

### Business and settings

- **Tax report** (`Tax.html`): Sales tax collected, by month and by province. Sample figures for layout.
  - Sections: By month; By province
  - Actions: Download CSV; Show report
- **Users and access** (`Users.html`): Store admins, staff and customer accounts. Staff with limited access only see their own area.
  - Actions: Add user or admin; Password; Switch off sign-in…
- **Settings · Payments** (`Settings.html`): Stripe card payments for apparel and print checkouts.
  - Sections: Mode; Live keys; Webhooks
  - Actions: Save payment settings…; Replace…; Test Stripe connection; Copy link
- **Settings · Suppliers** (`SetSuppliers.html`): How print orders go to SinaLite, and the S&S Activewear connection for apparel blanks.
  - Sections: SinaLite: how orders are sent; SinaLite API keys; S&S Activewear API; Ordering blanks
  - Actions: Save supplier settings…; Replace…; Check and save; Open S&S ordering
- **Settings · Sales tax** (`SetTax.html`): Charged by the shipping province (store pickup is Ontario) on products sold after checkout.
  - Sections: Registration numbers
  - Actions: Reset to official rates…; Save tax settings…
- **Settings · Delivery and shipping** (`SetDelivery.html`): Local courier area, live rate markup, and the shipping classes shown at checkout.
  - Sections: Local delivery and live rates; In-house print shipping classes; Apparel shipping classes
  - Actions: Save shipping settings…; Add class
- **Settings · Integrations** (`SetIntegrations.html`): Shipping labels, address lookup, file storage and Google Merchant Center.
  - Sections: eShipper and Google Places; Google Merchant Center; Backblaze B2 · customer uploads
  - Actions: Save integrations…; Turn off (test mode)…; Clear…; Test eShipper sign-in; Choose key file; Check and save; Test; Test B2 connection
- **Sync** (`Sync.html`): Supplier catalogues, stock and prices, and when they last ran.
  - Sections: Print catalogue; Recent runs
  - Actions: Sync now; Run price calculation
- **Settings · App and full screen** (`SetApp.html`): Run the admin like an app on your computer or iPhone, with alerts, or fill the whole screen in Chrome.
  - Sections: Open as an app; Full screen; On iPhone; Alerts; Preview
  - Actions: Save…; Install Apex Admin; How to do it in Chrome; See the iPhone steps; Turn on alerts on this device; See how alerts look; See the app window

### Pop-ups and states

- **Change status · AWM-XHqQFb8** (`StatusSheet1.html`)
  - Actions: Cancel; Continue
- **Change status · Shipped** (`StatusSheet2.html`)
  - Actions: Back; Continue
- **Notify the customer?** (`StatusSheet3.html`)
  - Actions: Save without email; Save and send email
- **Email customer** (`EmailSheet.html`)
  - Actions: Cancel; Preview email
- **Full breakdown · AWM-XHqQFb8** (`Breakdown.html`)
  - Actions: Export CSV; Done
- **Blanks ordered another way** (`BlanksSheet.html`)
  - Actions: Cancel; Mark blanks ordered
- **Send blank order to S&S** (`SSOrderSheet.html`)
  - Actions: Repeat a past order; Add a garment by hand; Cancel; Review order
- **Review and send to S&S** (`SSReviewSheet.html`)
  - Actions: Back; Send to S&S
- **S&S accepted the order** (`SSResultSheet.html`)
  - Actions: Back to order
- **eShipper live prices** (`LivePrices.html`)
  - Actions: Cancel; Make label…
- **Make a UPS Standard label?** (`LabelConfirm.html`)
  - Actions: Back; Make label · $19.83
- **Change shipping method** (`ShippingMethodSheet.html`)
  - Actions: Cancel; Save shipping method
- **Send a recovery offer** (`RecoverySheet.html`)
  - Actions: Cancel; Preview email
- **Print: work sheet AWM-XHqQFb8** (`WorkSheet.html`)
- **Print: 4 × 6 package label** (`Label4x6.html`)
- **Advanced import** (`ImportSheet.html`)
  - Actions: Back; Preview
- **Garment calibration · front** (`CalibrationSheet.html`)
  - Actions: Back; Save calibration
- **New category** (`CategorySheet.html`)
  - Actions: Cancel; Save category
- **Landing page text · Hoodies** (`LandingSheet.html`)
  - Actions: Cancel; Save text
- **How this price was worked out** (`PriceSteps.html`)
  - Actions: Done
- **Create promo code** (`PromoSheet.html`)
  - Actions: Generate; Cancel; Save and publish
- **Add user or admin** (`UserSheet.html`)
  - Actions: Cancel; Create user…
- **eShipper card states** (`EShipperStates.html`): The Shipping card on the order page, after Check live prices and Make label.
  - Sections: Label created; Label created · test; Outcome unknown; Cancelled history; Not eligible
  - Actions: Label PDF; Cancel label…; Check again
- **Frame and system states** (`FrameStates.html`): Sign-in checks, limited staff, loading, empty, error and confirm states shared by every page.
  - Actions: Sign out; Cancel; Remove; Try again; Back to orders

### Customer portal

- **Customer portal: dashboard** (`PortalHome.html`)
  - Sections: Your orders; Proofs to approve; Saved addresses
  - Actions: Remove; Finish checkout; Launch apparel designer
- **Customer portal: order AWM-XHqQFb8** (`PortalOrder.html`)
  - Sections: Order status; Delivery; Payment; Need help?
  - Actions: Receipt; Order again; Contact us; Download; Message about this order

### Phone app

- **Phone · Dashboard** (`PhoneDashboard.html`)
- **Phone · Orders** (`PhoneOrders.html`)
  - Actions: Send blank order…; Print label…; Mark picked up…
- **Phone · Order** (`PhoneOrder.html`)
  - Actions: Email; Call
- **Phone · Menu** (`PhoneMenu.html`)
- **Phone · Notifications** (`M-Notifications.html`): 4 new. Tap one to open it.
  - Actions: Mark all read
- **Install on iPhone** (`PhoneInstall.html`): For your own phone only. Customers never see an install option. Works in Safari on iOS 16.4 or later.
- **Alerts on iPhone** (`PhoneAlerts.html`): Asked once, inside the installed app, after you tap Turn on alerts. iPhone only allows the question after a tap.

## 6. Where everything went

All 70 items from the current admin (sidebar items, tabs, pop-ups and states) and where each lives now. Nothing was dropped.

**Sidebar · Overview**

| Before | Now | Screen |
|---|---|---|
| Dashboard | Dashboard | `Dashboard.html` |

**Sidebar · Price calculator**

| Before | Now | Screen |
|---|---|---|
| Calculator and Formulas | Print pricing › Calculator | `Pricing.html` |
| Its Custom print costing tab | Print pricing › In-house formula | `Costing.html` |
| Site and Category Markups | Print pricing › Markups and sale | `Markups.html` |

**Sidebar · Catalog and products**

| Before | Now | Screen |
|---|---|---|
| Synced Catalog (API) | Print products › Products, Synced from SinaLite filter | `Products.html` |
| Custom In-House Products | Print products › Products, Custom in-house filter | `Products.html` |
| Its All products tab and Needs Attention | Print products › Products, All filter and Needs attention chip | `Products.html` |
| Categories Taxonomy | Print products › Categories | `Categories.html` |
| Header Mega Menu | Storefront › Header menu | `MegaMenu.html` |
| Homepage Products | Storefront › Homepage products | `Homepage.html` |
| Add Custom Product | Print products › Add custom product button | `CustomProduct.html` |

**Sidebar · Apparel and embroidery**

| Before | Now | Screen |
|---|---|---|
| Apparel Catalog | Apparel products › Apparel catalog | `Apparel.html` |
| S&S Catalog › Browse | Apparel products › Browse S&S | `SSCatalog.html` |
| S&S Catalog › Added products | Apparel products › S&S added | `SSAdded.html` |
| S&S Catalog › Volume pricing | Apparel pricing › Volume pricing | `VolumePricing.html` |
| S&S Catalog › Decoration | Apparel pricing › Decoration prices | `Decoration.html` |
| S&S Catalog › Print areas | Apparel products › Print areas | `PrintAreas.html` |
| S&S Catalog › Ordering settings | Apparel › S&S ordering | `SetSSOrdering.html` |
| S&S Catalog › Invoices | Apparel orders › S&S invoices | `SSInvoices.html` |
| Apparel Taxonomy | Apparel › Apparel categories | `ApparelCats.html` |
| Add Apparel Product | Apparel products › Add apparel product button | `EditApparel.html` |

**Sidebar · Orders and fulfillment**

| Before | Now | Screen |
|---|---|---|
| Print Orders, with Pending, Submitted to SinaLite, Shipped and Completed tabs | Print orders › All print orders, same 4 tabs. Open ones also show in Needs action | `PrintOrders.html` |
| Apparel Orders, with Active, Completed and All tabs | Apparel orders › All apparel orders, same 3 tabs. Open ones also show in Needs action | `ApparelOrders.html` |
| Print Proof Review | Print orders › Artwork proofs | `ProofReview.html` |
| Abandoned Checkouts, and checkout detail | Shop › Abandoned checkouts, View opens the detail | `Abandoned.html` |
| Tax Report | Business › Tax report | `Tax.html` |

**Sidebar · Marketing and promotions**

| Before | Now | Screen |
|---|---|---|
| Promo Codes and Discounts | Shop › Promo codes | `Promos.html` |
| Google Merchant › Google status | Google › Merchant status | `Google.html` |
| Google Merchant › Design images | Google › Design images | `GoogleImages.html` |
| Google Merchant › Feed items | Google › Feed items | `GoogleFeed.html` |
| Google Merchant › Feed links and settings | Google › Feed settings | `GoogleFeedSettings.html` |
| Google Search | Google › Search Console | `GoogleSearch.html` |

**Sidebar · System and integrations**

| Before | Now | Screen |
|---|---|---|
| Sync operations | Settings › Sync | `Sync.html` |
| Users and Admin Access | Business › Users and access | `Users.html` |
| Admin Settings › Stripe and webhook links | Settings › Payments | `Settings.html` |
| Admin Settings › SinaLite mode and keys, S&S API | Settings › Suppliers | `SetSuppliers.html` |
| Admin Settings › Google Merchant Center, eShipper, Google Places, Backblaze B2, live labels | Settings › Integrations | `SetIntegrations.html` |
| Admin Settings › Custom print pricing engine | Print pricing › In-house formula (one place now, not two) | `Costing.html` |
| Admin Settings › Sales tax and registration numbers | Settings › Sales tax | `SetTax.html` |
| Admin Settings › Local delivery and both shipping class lists | Settings › Delivery and shipping | `SetDelivery.html` |

**Frame**

| Before | Now | Screen |
|---|---|---|
| Top bar quick search (did nothing) | Search with ⌘K at the top of the sidebar | `Dashboard.html` |
| System Operational pill | Sidebar footer: All systems running | `Dashboard.html` |
| + Add Product button | Add custom product on Print products, Add apparel product on Apparel products | `Products.html` |
| Sidebar footer: name, email, Apex Workwear Suite, Exit | Sidebar footer, with sign out | `Dashboard.html` |
| Verifying permissions, Access denied, loading skeleton, limited staff | Frame and system states | `FrameStates.html` |

**Order pages and pop-ups**

| Before | Now | Screen |
|---|---|---|
| Print order detail, all 5 kinds | Print order page | `PrintOrder.html` |
| Apparel order detail, with code rename pencil | Apparel order page | `Order.html` |
| Full breakdown, print and apparel | Full breakdown pop-up | `Breakdown.html` |
| Send email to customer | Email customer pop-up | `EmailSheet.html` |
| Change status, notify customer, shipment details | Change status, 3 steps | `StatusSheet1.html` |
| Blanks ordered | Blanks ordered another way | `BlanksSheet.html` |
| Send blank order to S&S, form, review and result | S&S order pop-ups | `SSOrderSheet.html` |
| eShipper live prices, label confirm, card states | eShipper pop-ups and states | `EShipperStates.html` |
| Change Shipping Method panel | Change shipping method pop-up | `ShippingMethodSheet.html` |
| Recovery offer email | Recovery offer pop-up | `RecoverySheet.html` |
| Work sheet and 4 × 6 label | Print layouts | `WorkSheet.html` |

**Catalog pop-ups**

| Before | Now | Screen |
|---|---|---|
| Edit product, synced, with its Google Merchant tab | Edit product, tabs across the top | `EditProduct.html` |
| Edit and add custom print product | Custom product editor | `CustomProduct.html` |
| How this price was calculated | Price steps pop-up | `PriceSteps.html` |
| Advanced import, and import progress | Import pop-up | `ImportSheet.html` |
| Create category, expanded category editor | Category pop-up | `CategorySheet.html` |
| Edit and add apparel product | Apparel product editor | `EditApparel.html` |
| Garment calibration and print area adjust | Calibration pop-up | `CalibrationSheet.html` |
| Landing page text for apparel categories | Landing page pop-up | `LandingSheet.html` |
| Create, edit and one-customer promo code | Promo code pop-up | `PromoSheet.html` |
| Create user or admin, change password | User pop-up | `UserSheet.html` |
| Delete and access-change confirmations | Frame and system states | `FrameStates.html` |

**Phone**

| Before | Now | Screen |
|---|---|---|
| Dashboard, menu, print orders, apparel orders, apparel order | Phone page | `PhoneMenu.html` |

**Added since**

| Before | Now | Screen |
|---|---|---|
| Full screen and open as an app | Settings › App and full screen, and the Full screen button in every top bar | `SetApp.html` |
| iPhone app, alerts and phone layouts | Every admin page and pop-up has a phone version, plus iPhone install and alerts | `PhoneInstall.html` |

## 7. Open items

- **Print Proof Review:** the current sidebar has it but the screen document doesn't show it, so Artwork proofs (`ProofReview.html`) is a guess built from the artwork checks on print orders. Match it to what the current page does.
- **Logo:** swap the text placeholder for the real Apex Workwear logo everywhere, unchanged (sidebar, portal, app icon, print layouts).
- **Figures in [brackets]** are unknown values; wire them to real data.
- **Google Merchant and Search Console** screens were designed before those accounts were connected, so their figures are placeholders.
- The phone layouts were made by adapting the desktop screens. Check each on a real phone and tidy spacing where needed.
