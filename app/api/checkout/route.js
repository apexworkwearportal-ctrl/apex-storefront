import stripe, { getStripeConfig } from "@/lib/stripe";
import { adminDb } from "@/lib/firebase-admin";
import { FieldValue } from "firebase-admin/firestore";
import { sendOrderConfirmationEmail } from "@/lib/emails";
import { splitOrderIfNeeded } from "@/lib/order-splitter";
import { assignOrderCode } from "@/lib/order-finalize";
import { validatePromo, getVerifiedUid } from "@/lib/promo-validation";
import { isLocalMachine } from "@/lib/local-preview";
import { priceCart } from "@/lib/checkout-pricing";
import { promoDiscountMatches } from "@/lib/price-check";
import { freeShippingWaived } from "@/lib/free-shipping-rules";
import { computeShippingRates } from "@/lib/shipping-rates";
import { APPAREL_SHIPPING_SOURCES } from "@/lib/shipping-rules";
import { STORE_ADDRESS_LINE } from "@/lib/store-address";
import { checkoutProfitRecord } from "@/lib/order-profit-server";
import { saveOrderCosts } from "@/lib/order-costs-store";
import { checkCartUploads } from "@/lib/upload-promote";
import { uploadSetup } from "@/lib/upload-store";
import { cleanOrderLink } from "@/lib/upload-token";
import { schedulePaidOrderUploads } from "@/lib/upload-promote-server";
import { FILE_EXPIRED_MESSAGE } from "@/lib/upload-rules";
import { checkoutTotals, taxDestination, taxLinesSignature } from "@/lib/tax";
import { getTaxRegistration, getTaxSettings } from "@/lib/tax-settings-server";
import { stripeCustomTextFor, stripeLineItemsFor, stripeLineNames, stripeLocaleFor } from "@/lib/checkout-stripe-lines";
import { langFromCookieString } from "@/lib/i18n";

// Staff-only profit for the checkout (costs, margins), kept apart from the order document that
// customers can read (lib/order-costs-store.js). A failure here never stops the checkout.
async function recordOrderCosts(checkoutId, priced, order, paidByCard) {
  try {
    await saveOrderCosts(checkoutId, await checkoutProfitRecord({ priced, order, paidByCard }));
  } catch (e) {
    console.error("[order-costs] could not work out the order profit:", e.message);
  }
}

async function recordPromoUsage(order) {
  if (!order.promoCode || !order.promoCode.code || !adminDb) return;
  try {
    const promoCode = String(order.promoCode.code).trim().toUpperCase();
    const promoId = order.promoCode.id;
    const customerEmail = (order.shippingAddress?.ShipEmail || order.shippingAddress?.email || order.userEmail || "").trim().toLowerCase();
    const userId = order.userId && order.userId !== "guest" ? order.userId : null;

    const existing = await adminDb.collection("promoUsages")
      .where("orderId", "==", order.id)
      .limit(1)
      .get();

    if (existing.empty) {
      await adminDb.collection("promoUsages").add({
        promoCodeId: promoId || null,
        promoCode: promoCode,
        orderId: order.id,
        userId: userId,
        customerEmail: customerEmail,
        discountAmount: parseFloat(order.promoCode.discountAmount || 0),
        ...(order.promoCode.freeShipping ? { shippingWaived: parseFloat(order.promoCode.shippingWaived || 0) } : {}),
        usedAt: new Date()
      });

      if (promoId) {
        await adminDb.collection("promoCodes").doc(promoId).update({
          usedCount: FieldValue.increment(1),
          updatedAt: new Date().toISOString()
        });
      } else {
        const pQuery = await adminDb.collection("promoCodes").where("code", "==", promoCode).limit(1).get();
        if (!pQuery.empty) {
          await pQuery.docs[0].ref.update({
            usedCount: FieldValue.increment(1),
            updatedAt: new Date().toISOString()
          });
        }
      }
      console.log(`✓ Recorded promo usage for ${promoCode} on order ${order.id}`);
    }
  } catch (err) {
    console.warn("Could not record promo usage:", err.message);
  }
}

// Sales tax: the flat Ontario HST (13%) on every order (owner decision, 2026-12-17) was replaced by
// per-province tax (owner decision 2026-12-20): GST / PST / RST / QST / HST by the shipping
// province, pickup = Ontario, every line saved on the order as taxBreakdown (lib/tax.js).

async function saveAddressToUserIfNeeded(userId, shippingAddress) {
  if (!userId || userId === "guest" || !adminDb) return;
  try {
    const userRef = adminDb.collection("users").doc(userId);
    const userDoc = await userRef.get();
    let addresses = [];
    if (userDoc.exists && Array.isArray(userDoc.data()?.addresses)) {
      addresses = userDoc.data().addresses;
    }

    const addrStr = `${shippingAddress.ShipAddr} ${shippingAddress.ShipCity} ${shippingAddress.ShipZip}`.toLowerCase().trim().replace(/\s+/g, "");
    const exists = addresses.some(a => {
      const existingStr = `${a.addressLine1} ${a.city} ${a.zip}`.toLowerCase().trim().replace(/\s+/g, "");
      return existingStr === addrStr;
    });

    if (!exists) {
      const newAddress = {
        id: "addr_" + Date.now(),
        name: `${shippingAddress.ShipFName || ""} ${shippingAddress.ShipLName || ""}`.trim() || "Saved Shipping Address",
        addressLine1: shippingAddress.ShipAddr,
        addressLine2: shippingAddress.ShipAddr2 || "",
        city: shippingAddress.ShipCity,
        state: shippingAddress.ShipState,
        zip: shippingAddress.ShipZip,
        country: shippingAddress.ShipCountry || "CA",
        phone: shippingAddress.ShipPhone || "",
        isDefault: addresses.length === 0
      };

      addresses.push(newAddress);
      await userRef.set({ addresses, updatedAt: new Date() }, { merge: true });
      console.log(`✓ Auto-saved address '${newAddress.name}' for user ${userId}`);
    }
  } catch (err) {
    console.warn("Failed to auto-save address to user profile:", err);
  }
}

// The customer's site language on their profile (users/{uid}.locale), so emails sent outside an
// order (customer-specific promo codes, lib/promo-customers.js) use it too. Written only when it
// changes (no value = English); a failure never stops the checkout.
async function saveLocaleToUserIfNeeded(userId, locale) {
  if (!userId || userId === "guest" || !adminDb) return;
  try {
    const userRef = adminDb.collection("users").doc(userId);
    const snap = await userRef.get();
    const current = snap.exists && snap.data()?.locale === "fr-CA" ? "fr-CA" : "en";
    if (current !== locale) await userRef.set({ locale, updatedAt: new Date() }, { merge: true });
  } catch (err) {
    console.warn("Failed to save the site language to the user profile:", err?.message || err);
  }
}

export async function POST(req) {
  try {
    const { items: cartItems, shippingAddress, selectedShippingRate, promoCode, isPickup, fulfillmentMethod, expectedTax } = await req.json();
    // Whose order this is: the signed-in customer (verified ID token), otherwise a guest. A userId
    // sent in the request is not trusted, so nobody can attach orders or addresses to someone else.
    const userId = (await getVerifiedUid(req)) || "guest";
    // The site language (apex_lang cookie): saved on the order as locale, so the customer's emails
    // and Stripe page are in French for the Quebec French site. No cookie = English.
    const locale = langFromCookieString(req.headers.get("cookie")) === "fr-CA" ? "fr-CA" : "en";

    const pickupOrder = isPickup || fulfillmentMethod === "pickup";

    if (!Array.isArray(cartItems) || cartItems.length === 0 || cartItems.length > 50 || !shippingAddress || (!pickupOrder && !selectedShippingRate)) {
      return Response.json({ error: "Missing required checkout fields", code: "cart_missing_fields" }, { status: 400 });
    }

    // Sales tax goes by the shipping province (pickup = Ontario). A missing or unknown province, or
    // an address outside Canada, is never guessed: nothing is charged and the customer is told why.
    // The postal code must belong to the province picked (a Toronto postal code is never taxed as
    // Alberta because the list was left on the wrong province).
    const taxWhere = taxDestination({ isPickup: pickupOrder, country: shippingAddress.ShipCountry, province: shippingAddress.ShipState, postalCode: String(shippingAddress.ShipZip ?? "") });
    if (!taxWhere.ok) return Response.json({ error: taxWhere.message, code: taxWhere.code }, { status: 400 });

    // 0. Prices are worked out here, never taken from the browser (lib/checkout-pricing.js). If an
    //    item's price is not what the cart shows, nothing is charged: the cart gets today's prices
    //    and the customer checks out again, so they always pay exactly the price they saw.
    const priced = await priceCart(cartItems);
    if (priced.problems.length) {
      const p = priced.problems[0];
      return Response.json({ error: `${p.name}: ${p.message}`, code: "cart_item_problem", params: { name: p.name, message: p.message }, problems: priced.problems }, { status: 409 });
    }
    if (priced.changed.length) {
      return Response.json({
        error: priced.changed.length === 1
          ? `The price of ${priced.changed[0].name} has been updated. Please review your cart and check out again.`
          : "Some prices in your cart have been updated. Please review your cart and check out again.",
        // One code for both texts: the cart refreshes its prices on cart_prices_changed.
        code: "cart_prices_changed",
        ...(priced.changed.length === 1 ? { params: { name: priced.changed[0].name } } : {}),
        changes: priced.changed,
      }, { status: 409 });
    }
    const items = priced.items;

    // Uploaded files (B2) are deleted 30 days after upload unless an order is paid: make sure none
    // in this cart has expired before charging.
    const filesSetup = await uploadSetup().catch(() => null);
    const filesCheck = await checkCartUploads(cartItems, filesSetup);
    // itemIndex: which cart line (in the order sent) holds the expired file, so the cart can point at it.
    if (!filesCheck.ok) return Response.json({ error: FILE_EXPIRED_MESSAGE(filesCheck.product), code: "upload_expired", itemIndex: filesCheck.index ?? null }, { status: 409 });

    // Shipping: the chosen rate is worked out again here (same code as /api/shipping). A live
    // eShipper rate comes back with a signed quote token: while it is valid for this address and
    // these parcels, its price stands (live prices can move); otherwise eShipper is asked again.
    let effectiveShippingRate = { serviceName: "Store Pickup (Free)", price: 0 };
    if (!pickupOrder) {
      const shippingResult = await computeShippingRates(items, shippingAddress, { selectedRate: selectedShippingRate, priced: true });
      if (shippingResult.error) return Response.json({ error: shippingResult.error, code: "shipping_changed", ...(shippingResult.code ? { reasonCode: shippingResult.code } : {}) }, { status: 409 });
      const wantName = String(selectedShippingRate?.serviceName || "");
      const wantClass = selectedShippingRate?.classId || null;
      const serverRate = shippingResult.rates.find((r) => r.serviceName === wantName && (r.classId || null) === wantClass);
      const shownPrice = parseFloat(selectedShippingRate?.price);
      if (!serverRate || !Number.isFinite(shownPrice) || Math.abs(serverRate.price - shownPrice) > 0.01) {
        return Response.json({
          error: serverRate
            ? `Shipping for ${wantName} is now ${serverRate.price.toFixed(2)}. Please calculate shipping again and check out.`
            : "Shipping options have changed. Please calculate shipping again and check out.",
          code: "shipping_changed",
          ...(serverRate ? { params: { service: wantName, price: `$${serverRate.price.toFixed(2)}` } } : {}),
        }, { status: 409 });
      }
      effectiveShippingRate = serverRate;
    }

    // Auto-save shipping address into user document if logged in (for non-pickup orders)
    if (!pickupOrder) {
      await saveAddressToUserIfNeeded(userId, shippingAddress);
    }
    await saveLocaleToUserIfNeeded(userId, locale);

    // 1. Re-check the promo code on the server. The discount is worked out here and never
    //    taken from the browser; customer-specific codes need the customer's verified sign-in.
    let verifiedPromo = null;
    if (promoCode && promoCode.code) {
      const promoItems = items.map(i => ({
        productId: i.productId,
        price: parseFloat(i.price) || 0,
        quantity: parseInt(i.quantity) || 1,
        categoryId: i.categoryId || i.category || null,
        category: i.category || null,
        isApparel: Boolean(i.isApparel),
        // What priceCart priced it as: a free-shipping code covers apparel or print by this.
        priceKind: i.priceKind || null,
        lineTotal: Math.round((Number(i.serverTotal) || 0) * 100) / 100,
      }));
      const result = await validatePromo({
        db: adminDb,
        code: String(promoCode.code),
        items: promoItems,
        email: shippingAddress.ShipEmail || "",
        uid: await getVerifiedUid(req),
      });
      if (!result.valid) {
        // code / params: the promo's own reason (errors.promo_*), for the Quebec French site.
        return Response.json({ error: `Promo code: ${result.error} Please remove it and try again.`, ...(result.code ? { code: result.code } : {}), ...(result.params ? { params: result.params } : {}) }, { status: 400 });
      }
      verifiedPromo = result.promo;
      // The cart sends the discount it showed. If today's discount for this cart is different
      // (e.g. the cart changed after the code was applied), nothing is charged: the cart shows
      // the right discount and the customer checks out again, paying exactly what they see.
      if (!promoDiscountMatches(promoCode.discountAmount, verifiedPromo.discountAmount)) {
        return Response.json({
          error: `The discount for promo code ${verifiedPromo.code} on your cart is $${Number(verifiedPromo.discountAmount).toFixed(2)}. Please review your total and check out again.`,
          code: "promo_changed",
          params: { code: verifiedPromo.code, amount: `$${Number(verifiedPromo.discountAmount).toFixed(2)}` },
          promo: verifiedPromo,
        }, { status: 409 });
      }
    }

    // 2. Calculate Totals, in integer cents (lib/tax.js): tax per province on the products after
    //    the discount + shipping, and grandTotal = discountedSubtotal + shipping + tax exactly.
    const subtotal = Math.round(items.reduce((acc, item) => acc + item.serverTotal, 0) * 100) / 100;
    const discountAmount = verifiedPromo ? verifiedPromo.discountAmount : 0;
    const ratePrice = pickupOrder ? 0 : (parseFloat(effectiveShippingRate.price || 0) || 0);
    // A Free Shipping code takes the shipping it covers off here, before the totals, so the tax on
    // that shipping goes too (lib/free-shipping-rules.js; the rate itself was checked above as quoted).
    // Pickup orders have no shipping to take off.
    const shippingWaiver = verifiedPromo?.freeShipping && !pickupOrder
      ? freeShippingWaived({ rate: effectiveShippingRate, items, appliesTo: verifiedPromo.freeShippingAppliesTo })
      : null;
    const shippingWaived = shippingWaiver ? shippingWaiver.waived : 0;
    // A Free Shipping code that takes nothing off this order (store pickup, or none of the shipping
    // is for the products it covers) isn't applied: it isn't saved on the order or used up.
    if (verifiedPromo?.freeShipping && !(shippingWaived > 0)) verifiedPromo = null;
    const shipping = Math.max(0, Math.round((ratePrice - shippingWaived) * 100) / 100);
    const calc = checkoutTotals({
      subtotalCents: Math.round(subtotal * 100),
      discountCents: Math.round((parseFloat(discountAmount) || 0) * 100),
      shippingCents: Math.round(shipping * 100),
      isPickup: pickupOrder,
      country: shippingAddress.ShipCountry,
      province: shippingAddress.ShipState,
      postalCode: String(shippingAddress.ShipZip ?? ""),
      settings: await getTaxSettings(),
    });
    if (!calc.ok) return Response.json({ error: calc.message, code: calc.code }, { status: 400 });

    // The cart sends the tax lines it showed (province + each line's code and rate). If the rates or
    // the collect switches changed since the cart read them (Admin → Settings), nothing is charged:
    // the cart reloads today's rates, shows them, and the customer checks out again.
    if (expectedTax && typeof expectedTax === "object" && String(expectedTax.lines || "") !== taxLinesSignature(calc.taxBreakdown)) {
      return Response.json({
        error: "The sales tax for your order has been updated. Please review your total and check out again.",
        code: "tax_changed",
        taxBreakdown: calc.taxBreakdown,
      }, { status: 409 });
    }

    const orderData = {
      userId: userId || "guest",
      status: "payment_pending",
      paymentStatus: "pending",
      isPickup: pickupOrder,
      fulfillmentMethod: pickupOrder ? "pickup" : "shipping",
      pickupAddress: pickupOrder ? STORE_ADDRESS_LINE : null,
      items: items.map(i => {
        const cleanImages = (i.images || []).filter(img => typeof img === "string" && !img.startsWith("data:image/"));
        // File links staff will open: our links become "/api/upload/file?f=…&sig=…" (signature
        // checked, our own origin), other links only from known hosts; anything else is dropped.
        const linkSecret = filesSetup?.secret || "";
        const cleanArtworkFiles = (Array.isArray(i.artworkFiles) ? i.artworkFiles : []).map(af => ({
          ...af,
          url: cleanOrderLink(af?.url, linkSecret) || cleanOrderLink(af?.thumbnail, linkSecret) || "",
        })).filter(af => af.url);
        const cleanArtworkUrl = cleanOrderLink(i.artworkUrl, linkSecret) || (cleanArtworkFiles[0] ? cleanArtworkFiles[0].url : null); // null = ordered without artwork

        return {
          productId: i.productId,
          name: i.name,
          isCustom: Boolean(i.isCustom),
          isApparel: Boolean(i.isApparel || i.apparelViews || i.garmentViews || i.selectedSizes || i.embroiderySetupFee > 0 || i.isEmbroidery),
          images: cleanImages,
          categoryId: i.categoryId || null,
          optionSummary: i.optionSummary || "",
          selectedOptionMap: i.selectedOptionMap || null,
          rollLabelSelection: i.rollLabelSelection || null,
          price: parseFloat(i.price || 0),
          quantity: parseInt(i.quantity || 1),
          // The line total actually charged (worked out on the server); a split order shares the
          // checkout by these, so its parts add up to the amount charged (lib/order-splitter.js).
          lineTotal: Math.round((Number(i.serverTotal) || 0) * 100) / 100,
          embroiderySetupFee: parseFloat(i.embroiderySetupFee || 0),
          isEmbroidery: Boolean(i.isEmbroidery),
          artworkFiles: cleanArtworkFiles,
          artworkUrl: cleanArtworkUrl,
          mockupLayers: i.mockupLayers || null,
          garmentViews: i.garmentViews || i.apparelViews || null,
          selectedSide: i.selectedSide || "front",
          logoUrl: cleanOrderLink(i.logoUrl, linkSecret),
          // Apparel details (S&S blanks are ordered by colour + size from the admin order page).
          supplier: i.supplier === "ss" ? "ss" : null,
          colorName: (i.color && typeof i.color === "object" ? i.color.name : i.colorName) || null,
          sizeBreakdown: i.sizeBreakdown && typeof i.sizeBreakdown === "object"
            ? Object.fromEntries(Object.entries(i.sizeBreakdown).map(([s, q]) => [String(s).slice(0, 20), parseInt(q, 10) || 0]).filter(([, q]) => q > 0))
            : null,
          printMethod: i.printMethod || null,
          // S&S decoration: method, ink colours (screen print), setup fee and per-location details
          // (colours / estimated stitches only; no per-piece prices).
          decorationMethod: ["dtf", "screen", "embroidery"].includes(i.decorationMethod) ? i.decorationMethod : null,
          inkColors: i.decorationMethod === "screen" ? Math.min(Math.max(parseInt(i.inkColors, 10) || 1, 1), 4) : null,
          setupFee: Number.isFinite(Number(i.setupFee)) && Number(i.setupFee) > 0 ? Math.round(Number(i.setupFee) * 100) / 100 : 0,
          decorationDetails: Array.isArray(i.decorationDetails)
            ? i.decorationDetails.slice(0, 6).map((d) => ({
                side: String(d?.side || "").slice(0, 20),
                colors: d?.colors ? Math.min(Math.max(parseInt(d.colors, 10) || 1, 1), 4) : null,
                stitches: d?.stitches ? Math.min(Math.max(parseInt(d.stitches, 10) || 0, 0), 200000) : null,
              }))
            : null,
          printLocationLabel: i.printLocation?.label || null,
          colorHex: (i.color && typeof i.color === "object" && typeof i.color.hex === "string" ? i.color.hex.slice(0, 20) : null),
          fit: typeof i.fit === "string" ? i.fit.slice(0, 80) : null,
          customerNotes: typeof i.internalNotes === "string" && i.internalNotes.trim() ? i.internalNotes.slice(0, 2000) : null,
          mockupSnapshots: i.mockupSnapshots && typeof i.mockupSnapshots === "object"
            ? Object.fromEntries(Object.entries(i.mockupSnapshots).map(([side, u]) => [String(side).slice(0, 20), cleanOrderLink(u, linkSecret)]).filter(([, u]) => u && u.length <= 600).slice(0, 6))
            : null,
        };
      }),
      shippingAddress: {
        ShipFName: shippingAddress.ShipFName,
        ShipLName: shippingAddress.ShipLName,
        ShipPhone: shippingAddress.ShipPhone,
        ShipEmail: shippingAddress.ShipEmail,
        ShipAddr: shippingAddress.ShipAddr,
        ShipAddr2: shippingAddress.ShipAddr2 || "",
        ShipCity: shippingAddress.ShipCity,
        ShipState: shippingAddress.ShipState,
        ShipZip: shippingAddress.ShipZip,
        ShipCountry: shippingAddress.ShipCountry,
        ShipMethod: effectiveShippingRate.serviceName,
      },
      // Which shipping the customer picked: a SinaLite rate, local next-day delivery ("local") or a
      // live eShipper rate ("eshipper") for apparel / in-house print, or (older orders) one of the
      // in-house shipping classes. Labels only; amounts are in totals.
      shippingMethod: String(effectiveShippingRate.serviceName || "").slice(0, 120) || null,
      shippingClassId: pickupOrder ? null : (typeof effectiveShippingRate.classId === "string" ? effectiveShippingRate.classId.slice(0, 60) : null),
      shippingClassType: pickupOrder ? "pickup" : (["apparel", "custom_print", "sinalite", "local", "eshipper"].includes(effectiveShippingRate.classType) ? effectiveShippingRate.classType : null),
      // Part of the shipping price that covers the apparel in a print + apparel cart (admin only):
      // in a SinaLite cart the apparel's by-address shipping (any amount, never more than the rate).
      // A Free Shipping code covering the apparel takes that part off (lib/free-shipping-rules.js).
      shippingApparelSurcharge: pickupOrder ? 0 : Math.max(0, Math.min(shippingWaiver ? shippingWaiver.apparelSurcharge : (parseFloat(effectiveShippingRate.apparelSurcharge) || 0), ratePrice)),
      // How the apparel in a SinaLite cart was priced (admin only; built from the server's own rate,
      // never the browser's): "local_flat" (local courier), "eshipper" (live rate: its service) or
      // "fallback_flat" (no live price). amount is before any Free Shipping code. Older orders: none.
      shippingApparel: !pickupOrder && effectiveShippingRate.classType === "sinalite" && effectiveShippingRate.apparelShipping ? {
        source: APPAREL_SHIPPING_SOURCES.includes(effectiveShippingRate.apparelShipping.source) ? effectiveShippingRate.apparelShipping.source : null,
        amount: Math.max(0, Math.min(parseFloat(effectiveShippingRate.apparelSurcharge) || 0, ratePrice)),
        serviceName: effectiveShippingRate.apparelShipping.serviceName ? String(effectiveShippingRate.apparelShipping.serviceName).slice(0, 120) : null,
        serviceId: /^eshipper-[A-Za-z0-9_-]{1,40}$/.test(String(effectiveShippingRate.apparelShipping.classId || "")) ? String(effectiveShippingRate.apparelShipping.classId).slice("eshipper-".length) : null,
        classId: typeof effectiveShippingRate.apparelShipping.classId === "string" ? effectiveShippingRate.apparelShipping.classId.slice(0, 60) : null,
        deliveryDays: effectiveShippingRate.apparelShipping.deliveryDays ? String(effectiveShippingRate.apparelShipping.deliveryDays).slice(0, 40) : null,
        boxes: parseInt(effectiveShippingRate.apparelShipping.boxes, 10) || null,
      } : null,
      shippingDeliveryDays: pickupOrder ? null : (effectiveShippingRate.deliveryDays ? String(effectiveShippingRate.deliveryDays).slice(0, 40) : null),
      promoCode: verifiedPromo ? {
        id: verifiedPromo.id || null,
        code: verifiedPromo.code,
        discountType: verifiedPromo.discountType,
        discountValue: verifiedPromo.discountValue,
        discountAmount: discountAmount,
        scope: verifiedPromo.scope || "site",
        customerSpecific: Boolean(verifiedPromo.customerSpecific),
        // Free Shipping codes: what they cover and the shipping they took off (totals.shipping is after it).
        ...(verifiedPromo.freeShipping ? {
          freeShipping: true,
          freeShippingAppliesTo: verifiedPromo.freeShippingAppliesTo || "all",
          shippingWaived,
          shippingBeforeWaiver: ratePrice,
          // The rate's apparel add-on before the code (shippingApparelSurcharge is after it).
          apparelSurchargeBeforeWaiver: Math.max(0, Math.min(parseFloat(effectiveShippingRate.apparelSurcharge) || 0, ratePrice)),
        } : {}),
      } : null,
      totals: calc.totals,
      // Every tax line charged (GST / PST / RST / QST / HST): rate, base, amount, federal and
      // provincial parts. totals.tax = taxBreakdown.total.
      taxBreakdown: calc.taxBreakdown,
      // "en" | "fr-CA": the language of the customer's emails and Stripe page (older orders have none = English).
      locale,
      createdAt: new Date(),
    };

    // 2. Check Stripe Configuration dynamically
    const stripeConfig = await getStripeConfig();
    const activeStripe = stripeConfig.stripe || stripe;

    if (!stripeConfig.enabled || !activeStripe) {
      // The stand-in "paid" order below is for testing on this computer only. On the live site, no
      // Stripe means no checkout: never an order marked paid without a payment.
      if (!isLocalMachine()) {
        console.error("Checkout refused: Stripe is not configured or is switched off.");
        return Response.json({ error: "Checkout is temporarily unavailable. Please try again shortly or contact us.", code: "checkout_unavailable" }, { status: 503 });
      }
      console.warn("Stripe is not configured or disabled in Admin Settings. Creating mock completed order.");
      
      if (!adminDb) {
        return Response.json({ error: "Firestore Admin is not configured" }, { status: 500 });
      }

      const mainOrderId = adminDb.collection("orders").doc().id;
      const baseOrder = {
        ...orderData,
        id: mainOrderId,
        orderCode: await assignOrderCode(mainOrderId).catch(() => null),
        status: "submitted",
        paymentStatus: "paid",
        paymentMethod: "mock_stripe",
      };

      // Split order on backend if mixed cart items (Print + Apparel)
      const splitOrders = splitOrderIfNeeded(baseOrder);

      for (const ord of splitOrders) {
        await adminDb.collection("orders").doc(ord.id).set(ord);
        try {
          await sendOrderConfirmationEmail(ord);
        } catch (emailErr) {
          console.error("Failed to send order email:", emailErr);
        }
      }

      // Record promo code usage
      await recordPromoUsage(baseOrder);
      await recordOrderCosts(mainOrderId, priced, baseOrder, false);
      schedulePaidOrderUploads(baseOrder, { source: "mock_stripe" });

      return Response.json({ url: `/checkout/success?orderId=${mainOrderId}` });
    }

    // 3. Create Stripe Checkout Session
    const pendingRef = adminDb.collection("pendingOrders").doc();
    const origin = req.nextUrl.origin;
    
    // Construct Line Items for Stripe: products after the discount (as before), shipping, then one
    // line per tax, e.g. "GST 5%" + "PST 7% (British Columbia)" (lib/checkout-stripe-lines.js).
    // They add up to totals.grandTotal to the cent.
    // French names for a French order (order.locale), English otherwise (same text as before).
    const lineItems = stripeLineItemsFor(orderData, {
      ...stripeLineNames({
        lang: locale,
        promoCode: verifiedPromo ? verifiedPromo.code : "",
        isPickup: pickupOrder,
        serviceName: effectiveShippingRate.serviceName,
        items,
        discount: verifiedPromo && calc.cents.discount > 0 ? calc.totals.discount : null,
        freeShippingCode: shippingWaived > 0 ? verifiedPromo.code : "",
      }),
      lang: locale,
    });

    const customerEmail = shippingAddress.ShipEmail || shippingAddress.email || undefined;

    // The staff-only cost record is saved while Stripe makes the session, so it adds no wait.
    // It never throws (recordOrderCosts catches), and it is awaited below before the reply.
    const costsSaved = recordOrderCosts(pendingRef.id, priced, orderData, true);
    // Apex's GST/HST number under the Pay button, when set (Admin → Settings → Sales tax).
    const customText = stripeCustomTextFor(await getTaxRegistration(), locale);
    const session = await activeStripe.checkout.sessions.create({
      ...(customText ? { custom_text: customText } : {}),
      // French site only; English sends no locale, so Stripe keeps following the browser (as before).
      ...(locale === "fr-CA" ? { locale: stripeLocaleFor(locale) } : {}),
      payment_method_types: ["card"],
      customer_email: customerEmail,
      line_items: lineItems,
      mode: "payment",
      success_url: `${origin}/checkout/success?session_id={CHECKOUT_SESSION_ID}&orderId=${pendingRef.id}`,
      cancel_url: `${origin}/cart`,
      metadata: {
        pendingOrderId: pendingRef.id,
        userId: userId || "guest",
        promoCode: verifiedPromo ? verifiedPromo.code : "",
      },
    });

    // 4. Save Pending Order with Stripe Checkout URL and Payment Pending Status
    await pendingRef.set({
      ...orderData,
      id: pendingRef.id,
      status: "payment_pending",
      paymentStatus: "pending",
      stripeSessionId: session.id,
      stripeCheckoutUrl: session.url,
      createdAt: new Date(),
    });
    await costsSaved;

    return Response.json({ url: session.url, orderId: pendingRef.id });
  } catch (error) {
    console.error("Stripe Checkout Session creation failed:", error);
    // The real error stays in the server log: it can name a supplier or the payment provider.
    return Response.json({ error: "Failed to initialize checkout.", code: "checkout_failed" }, { status: 500 });
  }
}
