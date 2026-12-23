import resend from "./resend.js";
import { artworkNeededNote, artworkUrlOf, itemHasArtwork, itemsWithoutArtwork } from "@/lib/artwork";
import { orderKind } from "./order-splitter.js";
import { orderCodeOf } from "./apparel-orders.js";
import { esc as escHtml } from "./email-layout.js";
import { customerCarrierName, customerOrderNumber, customerTrackingUrl } from "./customer-display.js";
// Customer emails follow the order's language (order.locale, lib/email-i18n.js); staff alerts stay English.
import { customerNameFor, emailDate, emailT, isFrenchLocale, localizeRegistrations, orderLocale, statusWords } from "./email-i18n.js";
import { orderTaxLines, taxPlaceNote } from "./tax-display.js";
import { registrationNumbersFor } from "./tax-admin.js";
import { getTaxRegistration } from "@/lib/tax-settings-server";
import { normalizeRecoveryTemplate, recoveryOffer } from "./recovery-offer.js";

/** The order number customers see: AWM-… for apparel, #first 8 of the id for print. */
export const customerOrderRef = (order) => (orderKind(order) === "apparel" ? orderCodeOf(order) : `#${String(order?.id || "").substring(0, 8)}`);

// Every email the website sends to staff (new orders, contact form, alerts) goes to this one
// inbox (owner decision, 2026-12-18). It is fixed here on purpose, so a server setting or an
// admin account's own address can't send alerts anywhere else.
export const STAFF_EMAIL = "support@apexworkwear.ca";
const PREFERRED_FROM_EMAIL = process.env.RESEND_FROM_EMAIL || "info@notification.apexworkwear.ca";
const FALLBACK_FROM_EMAIL = "onboarding@resend.dev";

/** Where staff alerts go: support@ only (see STAFF_EMAIL). Kept async for existing callers. */
export async function getAllAdminEmails() {
  return [STAFF_EMAIL];
}

export async function sendEmailWithFallback({ to, subject, html, text }) {
  const apiKey = process.env.RESEND_API_KEY;
  // Local preview (npm run preview) never emails real customers: it logs instead.
  if (process.env.APEX_LOCAL_PREVIEW === "1") {
    console.log(`[Email Local Preview] Not sent. TO: ${to} | SUBJECT: ${subject}`);
    return { success: true, mock: true, local: true };
  }
  if (!apiKey || apiKey === "mock_resend_key" || !resend) {
    console.warn("[Email Mock] Resend API key not configured. Logging email body to console.");
    console.log(`TO: ${to}\nSUBJECT: ${subject}\nTEXT:\n${text}`);
    return { success: true, mock: true };
  }

  // Attempt 1: Preferred from address
  try {
    const res = await resend.emails.send({
      from: `Apex Workwear <${PREFERRED_FROM_EMAIL}>`,
      to,
      subject,
      html,
      text,
    });

    if (res.error) {
      // Check if domain validation error (403 unverified domain)
      if (res.error.statusCode === 403 || res.error.message?.includes("domain")) {
        console.warn(`[Email Warning] Domain ${PREFERRED_FROM_EMAIL} unverified. Retrying with ${FALLBACK_FROM_EMAIL}...`);
        const fallbackRes = await resend.emails.send({
          from: `Apex Workwear <${FALLBACK_FROM_EMAIL}>`,
          to,
          subject,
          html,
          text,
        });
        return { success: !fallbackRes.error, data: fallbackRes.data, error: fallbackRes.error };
      }
      return { success: false, error: res.error };
    }

    return { success: true, data: res.data };
  } catch (err) {
    console.error("Resend Sending Error:", err);
    // Attempt fallback on exception
    try {
      const fallbackRes = await resend.emails.send({
        from: `Apex Workwear <${FALLBACK_FROM_EMAIL}>`,
        to,
        subject,
        html,
        text,
      });
      return { success: !fallbackRes.error, data: fallbackRes.data, error: fallbackRes.error };
    } catch (fErr) {
      return { success: false, error: fErr.message };
    }
  }
}

/** "Next step: send us your artwork" box for items ordered without artwork, in the email's language. */
function artworkNoteFor(items, lang) {
  if (!isFrenchLocale(lang)) return artworkNeededNote(items);
  const t = emailT(lang);
  const names = itemsWithoutArtwork(items).map((i) => i?.name || t("email.artwork.itemFallback"));
  if (!names.length) return { html: "", text: "" };
  return {
    html: `
        <div style="background-color: #fffbeb; border: 1px solid #fcd34d; border-radius: 6px; padding: 16px; margin: 20px 0; font-size: 14px; color: #78350f;">
          <div style="font-weight: 800; margin-bottom: 6px;">${t("email.artwork.title")}</div>
          <div>${t("email.artwork.html", { email: `<a href="mailto:support@apexworkwear.ca" style="color: #2563eb;">support@apexworkwear.ca</a>` })}</div>
          <ul style="margin: 8px 0 0; padding-left: 20px;">${names.map((n) => `<li>${escHtml(n)}</li>`).join("")}</ul>
        </div>`,
    text: `${t("email.artwork.title")}\n${t("email.artwork.text")}\n${names.map((n) => `• ${n}`).join("\n")}\n\n`,
  };
}

/**
 * The customer's order confirmation (not sent): { to, subject, html, text }, in the order's
 * language (order.locale "fr-CA" = French; older orders English). opts.registration: the tax
 * registration numbers (getTaxRegistration()).
 */
export function buildOrderConfirmationEmail(order, { registration = null } = {}) {
  const lang = orderLocale(order);
  const t = emailT(lang);
  const addr = order.shippingAddress || {};
  const isPickup = order.isPickup || order.fulfillmentMethod === "pickup" || String(addr.ShipMethod || "").toLowerCase().includes("pickup");
  const customerEmail = addr.ShipEmail || addr.email || order.userEmail || "customer@example.com";
  const customerName = customerNameFor(addr, lang);
  const total = parseFloat(order.totals?.grandTotal || 0).toFixed(2);
  const orderId = order.id || "N/A";
  const shortId = orderId.substring(0, 8);
  const items = order.items || [];
  const artworkNote = artworkNoteFor(items, lang);
  // Every tax line charged (GST / PST / RST / QST / HST, or the one GST/HST line of older orders),
  // and the registration numbers: GST/HST when set, a provincial number only when that tax was charged.
  const taxLines = orderTaxLines(order, { lang });
  const taxPlace = taxPlaceNote(order, lang);
  const regNumbers = localizeRegistrations(registrationNumbersFor(order, registration), lang);
  const taxLinesHtml = taxLines.map((l) => `<div><span style="color: #64748b;">${t("email.common.labelColon", { label: escHtml(l.label) })}</span> $${l.amount.toFixed(2)} CAD</div>`).join("");
  const taxLinesText = taxLines.map((l) => `${t("email.common.labelColon", { label: l.label })} $${l.amount.toFixed(2)} CAD`).join("\n");
  const regHtml = regNumbers.length
    ? `<div style="margin-top: 8px; font-size: 12px; color: #64748b;">${regNumbers.map((r) => `${escHtml(r.label)} ${escHtml(r.number)}`).join(" &middot; ")}</div>`
    : "";
  const regText = regNumbers.map((r) => `${r.label} ${r.number}`).join("\n");

  const itemsHtml = items.map(item => `
    <tr>
      <td style="padding: 12px; border-bottom: 1px solid #e5e7eb; font-weight: 600;">
        ${item.name}
        ${item.optionSummary ? `<div style="font-size: 12px; color: #6b7280; font-weight: normal; margin-top: 4px;">${item.optionSummary}</div>` : ""}
      </td>
      <td style="padding: 12px; border-bottom: 1px solid #e5e7eb; text-align: center;">${item.quantity}</td>
      <td style="padding: 12px; border-bottom: 1px solid #e5e7eb; text-align: right; font-weight: 600;">$${(parseFloat(item.price || 0) * parseInt(item.quantity || 1)).toFixed(2)} CAD</td>
    </tr>
  `).join("");

  const itemsText = items.map(i => `• ${i.name} (x${i.quantity}) - $${(parseFloat(i.price || 0) * parseInt(i.quantity || 1)).toFixed(2)} CAD`).join("\n");

  const fulfillmentSectionHtml = isPickup ? `
    <div style="background-color: #f0fdf4; border: 1px solid #86efac; border-radius: 6px; padding: 16px; margin: 20px 0;">
      <div style="font-weight: 800; font-size: 14px; color: #166534; border-bottom: 1px solid #bbf7d0; padding-bottom: 8px; margin-bottom: 12px; display: flex; align-items: center; gap: 6px;">
        ${t("email.confirmation.pickupTitle")}
      </div>
      <div style="font-size: 14px; color: #15803d; line-height: 1.5;">
        <div><strong>${t("email.confirmation.pickupLocation")}</strong></div>
        <div>Apex Workwear & Print</div>
        <div>1515 Britannia Rd E, Unit 15, Mississauga, ON L4W 4K1</div>
        <div><strong>${t("email.confirmation.phone")}</strong> (647) 570-1249</div>
        <div style="margin-top: 8px; font-size: 13px; color: #166534;">
          ⏰ <strong>${t("email.confirmation.pickupHours")}</strong> ${t("email.common.hours")}
        </div>
        <div style="margin-top: 8px; font-style: italic; font-size: 13px; color: #14532d;">
          ${t("email.confirmation.pickupNotice")}
        </div>
      </div>
    </div>
  ` : `
    <div style="background-color: #f8fafc; border: 1px solid #e2e8f0; border-radius: 6px; padding: 16px; margin: 20px 0;">
      <div style="font-weight: 700; font-size: 14px; color: #0f172a; border-bottom: 1px solid #e2e8f0; padding-bottom: 8px; margin-bottom: 12px;">${t("email.confirmation.deliveryTitle")}</div>
      <div><strong>${t("email.confirmation.orderRef")}</strong> ${customerOrderNumber(orderId)}</div>
      <div><strong>${t("email.confirmation.method")}</strong> ${addr.ShipMethod || t("email.confirmation.methodFallback")}</div>
      <div><strong>${t("email.confirmation.shippingAddress")}</strong> ${addr.ShipAddr || ""}${addr.ShipAddr2 ? ", " + addr.ShipAddr2 : ""}, ${addr.ShipCity || ""}, ${addr.ShipState || ""} ${addr.ShipZip || ""}, ${addr.ShipCountry || "CA"}</div>
    </div>
  `;

  const customerHtml = `
    <div style="font-family: Arial, sans-serif; max-width: 600px; margin: 0 auto; border: 1px solid #e5e7eb; border-radius: 8px; overflow: hidden; background-color: #ffffff;">
      <div style="background-color: #0f172a; color: #ffffff; padding: 24px; text-align: center;">
        <h1 style="margin: 0; font-size: 22px; font-weight: 800; letter-spacing: 0.5px;">APEX WORKWEAR & PRINT</h1>
        <p style="margin: 6px 0 0 0; color: #94a3b8; font-size: 14px;">${t("email.confirmation.subtitle", { id: shortId })}</p>
      </div>

      <div style="padding: 24px; color: #334155; font-size: 15px; line-height: 1.6;">
        <p>${t("email.common.dear", { name: `<strong>${customerName}</strong>` })}</p>
        <p>${t("email.confirmation.thanks")}</p>
        ${artworkNote.html}
        ${fulfillmentSectionHtml}

        <table style="width: 100%; border-collapse: collapse; margin: 20px 0; font-size: 14px;">
          <thead>
            <tr style="background-color: #f1f5f9; text-align: left; font-size: 12px; text-transform: uppercase; color: #475569;">
              <th style="padding: 10px 12px;">${t("email.confirmation.item")}</th>
              <th style="padding: 10px 12px; text-align: center;">${t("email.confirmation.qty")}</th>
              <th style="padding: 10px 12px; text-align: right;">${t("email.confirmation.total")}</th>
            </tr>
          </thead>
          <tbody>
            ${itemsHtml}
          </tbody>
        </table>

        <div style="margin-top: 16px; border-top: 1px solid #e2e8f0; padding-top: 12px; font-size: 14px; display: flex; flex-direction: column; gap: 4px; text-align: right;">
          ${order.totals?.subtotal ? `<div><span style="color: #64748b;">${t("email.confirmation.subtotal")}</span> $${parseFloat(order.totals.subtotal).toFixed(2)} CAD</div>` : ""}
          ${(order.promoCode || parseFloat(order.totals?.discount || 0) > 0) ? `<div style="color: #16a34a; font-weight: 700;"><span>${t("email.confirmation.promoDiscount", { code: order.promoCode?.code || "PROMO" })}</span> -$${parseFloat(order.totals?.discount || order.promoCode?.discountAmount || 0).toFixed(2)} CAD</div>` : ""}
          <div><span style="color: #64748b;">${isPickup ? t("email.confirmation.pickupLine") : t("email.confirmation.shipping")}</span> ${isPickup ? t("email.common.free") : `$${parseFloat(order.totals?.shipping || 0).toFixed(2)} CAD`}</div>
          ${taxPlace ? `<div style="font-size: 12px; color: #94a3b8;">${t("email.confirmation.taxFor", { place: escHtml(taxPlace) })}</div>` : ""}
          ${taxLinesHtml}
          <div style="font-size: 16px; font-weight: 800; color: #0f172a; margin-top: 6px; border-top: 1px dashed #cbd5e1; padding-top: 6px;">
            ${t("email.confirmation.grandTotal")} <span style="color: #2563eb;">$${total} CAD</span>
          </div>
          ${regHtml}
        </div>

        <hr style="border: 0; border-top: 1px solid #e2e8f0; margin: 24px 0;" />

        <p style="font-size: 13px; color: #64748b;">
          ${isPickup ? t("email.confirmation.notifyPickup") : t("email.confirmation.notifyShipping")} ${t("email.confirmation.questions", { phone: `<a href="tel:6475701249" style="color: #2563eb;">(647) 570-1249</a>`, email: `<a href="mailto:support@apexworkwear.ca" style="color: #2563eb;">support@apexworkwear.ca</a>` })}
        </p>
      </div>

      <div style="background-color: #f8fafc; padding: 16px; text-align: center; font-size: 12px; color: #94a3b8; border-top: 1px solid #e2e8f0;">
        © ${new Date().getFullYear()} Apex Workwear & Print. 1515 Britannia Rd E, Unit 15, Mississauga, ON L4W 4K1
      </div>
    </div>
  `;

  const pickupAddressLine = "1515 Britannia Rd E, Unit 15, Mississauga, ON L4W 4K1";
  const customerText = `${t("email.common.dear", { name: customerName })}

${t("email.confirmation.text.received", { id: shortId })}

${t("email.confirmation.text.orderId", { id: customerOrderNumber(orderId) })}
${taxLinesText ? `${taxLinesText}\n` : ""}${t("email.confirmation.text.grandTotal", { total: `$${total} CAD` })}
${regText ? `${regText}\n` : ""}${t("email.confirmation.text.fulfillment", { method: isPickup ? t("email.confirmation.text.storePickup", { address: pickupAddressLine }) : t("email.confirmation.text.courier") })}

${t("email.confirmation.text.itemsOrdered")}
${itemsText}

${artworkNote.text}${isPickup ? `${t("email.confirmation.text.pickupAddress")}\n${pickupAddressLine}\n${t("email.confirmation.text.phone", { phone: "(647) 570-1249" })}` : `${t("email.confirmation.text.shippingAddress")}\n${addr.ShipAddr || ""}${addr.ShipAddr2 ? ", " + addr.ShipAddr2 : ""}, ${addr.ShipCity || ""}, ${addr.ShipState || ""} ${addr.ShipZip || ""}`}

${t("email.common.thanksChoosing")}
`;

  return {
    to: customerEmail,
    subject: t("email.confirmation.subject", { id: shortId }),
    html: customerHtml,
    text: customerText,
  };
}

/**
 * The staff "new order" alert (not sent): { subject, html, text }. Always English, whatever the
 * order's language (staff emails stay English).
 */
export function buildStaffOrderAlertEmail(order, { registration = null } = {}) {
  const addr = order.shippingAddress || {};
  const customerEmail = addr.ShipEmail || addr.email || order.userEmail || "customer@example.com";
  const customerName = `${addr.ShipFName || "Valued"} ${addr.ShipLName || "Customer"}`.trim();
  const total = parseFloat(order.totals?.grandTotal || 0).toFixed(2);
  const orderId = order.id || "N/A";
  const shortId = orderId.substring(0, 8);
  const items = order.items || [];
  const taxLines = orderTaxLines(order);
  const taxPlace = taxPlaceNote(order);
  const regNumbers = registrationNumbersFor(order, registration);
  const taxLinesText = taxLines.map((l) => `${l.label}: $${l.amount.toFixed(2)} CAD`).join("\n");
  const regHtml = regNumbers.length
    ? `<div style="margin-top: 8px; font-size: 12px; color: #64748b;">${regNumbers.map((r) => `${escHtml(r.label)} ${escHtml(r.number)}`).join(" &middot; ")}</div>`
    : "";
  const regText = regNumbers.map((r) => `${r.label} ${r.number}`).join("\n");
  const itemsText = items.map(i => `• ${i.name} (x${i.quantity}) - $${(parseFloat(i.price || 0) * parseInt(i.quantity || 1)).toFixed(2)} CAD`).join("\n");

  const adminHtml = `
    <div style="font-family: Arial, sans-serif; max-width: 600px; margin: 0 auto; border: 1px solid #e5e7eb; border-radius: 8px; overflow: hidden; background-color: #ffffff;">
      <div style="background-color: #2563eb; color: #ffffff; padding: 20px; text-align: center;">
        <h2 style="margin: 0; font-size: 20px;">[NEW ORDER ALERT] #${shortId}</h2>
        <p style="margin: 4px 0 0 0; opacity: 0.9; font-size: 13px;">Customer: ${customerName} (${customerEmail})</p>
      </div>

      <div style="padding: 20px; color: #334155; font-size: 14px;">
        <p>A new order has been paid and received on Apex Storefront.</p>
        
        <div><strong>Order ID:</strong> ${orderId}</div>
        <div><strong>SinaLite Ref ID:</strong> ${order.sinaliteOrderId || "Pending / Manual Submission Required"}</div>
        <div><strong>Fulfillment Type:</strong> ${order.fulfillmentType || "Standard Print / Custom"}</div>
        ${(order.promoCode || parseFloat(order.totals?.discount || 0) > 0) ? `<div style="color: #16a34a; font-weight: 700;"><strong>Promo Discount Applied:</strong> ${order.promoCode?.code || "DISCOUNT"} (-$${parseFloat(order.totals?.discount || order.promoCode?.discountAmount || 0).toFixed(2)} CAD)</div>` : ""}
        <div><strong>Sales tax${taxPlace ? ` (${escHtml(taxPlace)})` : ""}:</strong> ${taxLines.length ? taxLines.map((l) => `${escHtml(l.label)} $${l.amount.toFixed(2)}`).join(", ") : "none"}</div>
        <div><strong>Grand Total:</strong> $${total} CAD</div>
        ${regHtml}
        <div><strong>Customer Phone:</strong> ${addr.ShipPhone || "N/A"}</div>${orderLocale(order) === "fr-CA" ? `
        <div><strong>Customer language:</strong> French (Québec)</div>` : ""}

        <h3 style="margin-top: 20px; border-bottom: 1px solid #e2e8f0; padding-bottom: 6px;">Items Ordered</h3>
        <ul>
          ${items.map(i => `<li><strong>${i.name}</strong> (x${i.quantity}) - $${(parseFloat(i.price || 0) * parseInt(i.quantity || 1)).toFixed(2)} CAD ${artworkUrlOf(i) ? `<br/><a href="${artworkUrlOf(i)}">View Artwork File</a>` : itemHasArtwork(i) ? "" : "<br/><strong style=\"color:#b45309;\">No artwork yet: customer will send it</strong>"}</li>`).join("")}
        </ul>
      </div>
    </div>
  `;

  const adminText = `[NEW ORDER ALERT] Order #${shortId}
Customer: ${customerName} (${customerEmail})
${taxLinesText ? `Sales tax${taxPlace ? ` (${taxPlace})` : ""}:\n${taxLinesText}\n` : ""}Grand Total: $${total} CAD
${regText ? `${regText}\n` : ""}SinaLite Ref: ${order.sinaliteOrderId || "Pending"}

Items:
${itemsText}
`;

  return {
    subject: `[New Order Alert] #${shortId} - ${customerName} ($${total} CAD)`,
    html: adminHtml,
    text: adminText,
  };
}

/**
 * Sends the customer confirmation (in the order's language) and the staff alert (English).
 * Same return as before: { success, customer, admin, adminRecipients }.
 */
export async function sendOrderConfirmationEmail(order) {
  const registration = await getTaxRegistration();

  // 1. Send Customer Confirmation Email
  const customerResult = await sendEmailWithFallback(buildOrderConfirmationEmail(order, { registration }));

  // 2. Send Admin Notification Email to ALL Admins
  const staff = buildStaffOrderAlertEmail(order, { registration });
  const adminEmailList = await getAllAdminEmails();

  const adminResults = await Promise.all(
    adminEmailList.map(adminEmail =>
      sendEmailWithFallback({
        to: adminEmail,
        subject: staff.subject,
        html: staff.html,
        text: staff.text,
      })
    )
  );

  return {
    success: true,
    customer: customerResult,
    admin: adminResults[0] || { success: true },
    adminRecipients: adminEmailList
  };
}

export async function sendOrderStatusUpdateEmail(order, statusText, trackingNumber = "", trackingUrl = "", carrier = "") {
  const email = buildOrderStatusUpdateEmail(order, statusText, trackingNumber, trackingUrl, carrier);
  if (!email.to) return { success: false, error: "No customer email found" };
  return sendEmailWithFallback(email);
}

/** The print status email (not sent): { to, subject, html, text }, in the order's language. */
export function buildOrderStatusUpdateEmail(order, statusText, trackingNumber = "", trackingUrl = "", carrier = "") {
  const lang = orderLocale(order);
  const t = emailT(lang);
  const addr = order.shippingAddress || {};
  const customerEmail = addr.ShipEmail || addr.email || order.userEmail || "";
  // Customers never see a supplier / service-provider name (the local courier shows as "Local courier").
  const carrierName = customerCarrierName(carrier || order.carrier || "", t("email.tracking.localCourier"));

  const customerName = customerNameFor(addr, lang);
  const shortId = (order.id || "").substring(0, 8);
  const normalizedStatus = String(statusText || "").toLowerCase().trim();
  const isReadyForPickup = normalizedStatus === "ready_to_pickup" || normalizedStatus.includes("ready for pickup") || normalizedStatus.includes("ready to pickup");
  // The status as words ("ready to pickup" / "prête pour le ramassage"); upper case where it always was.
  const statusShown = statusWords(statusText, lang);
  const statusUpper = isFrenchLocale(lang) ? statusShown.toLocaleUpperCase("fr-CA") : statusShown.toUpperCase();

  const effectiveTrackingNum = trackingNumber || order.trackingNumber || order.shippingTrackingNumber || order.sinaliteTrackingNumber || "";
  // A provider's own tracking page becomes the carrier's public page (or no button).
  const effectiveTrackingUrl = customerTrackingUrl(trackingUrl || order.trackingUrl || "", carrier || order.carrier || "", effectiveTrackingNum);

  let statusCalloutHtml = "";
  if (isReadyForPickup) {
    statusCalloutHtml = `
      <div style="background-color: #f0fdf4; border: 2px solid #22c55e; border-radius: 8px; padding: 20px; margin: 20px 0;">
        <div style="font-size: 16px; font-weight: 800; color: #15803d; margin-bottom: 8px; display: flex; align-items: center; gap: 8px;">
          ${t("email.status.readyTitle")}
        </div>
        <p style="margin: 0 0 12px 0; color: #166534; font-size: 14px; line-height: 1.5;">
          ${t("email.status.readyBody")}
        </p>
        <div style="background-color: #ffffff; border: 1px solid #bbf7d0; border-radius: 6px; padding: 14px; font-size: 14px; color: #0f172a; line-height: 1.6;">
          <div><strong>Apex Workwear & Print</strong></div>
          <div>1515 Britannia Rd E, Unit 15</div>
          <div>Mississauga, ON L4W 4K1</div>
          <div style="margin-top: 4px;"><strong>${t("email.status.facilityPhone")}</strong> (647) 570-1249</div>
          <div style="margin-top: 8px; font-size: 13px; color: #475569;">
            <strong>${t("email.status.hours")}</strong> ${t("email.common.hours")}
          </div>
        </div>
        <p style="margin: 12px 0 0 0; font-size: 12.5px; color: #166534;">
          ${t("email.status.showId", { id: `<strong>#${shortId}</strong>` })}
        </p>
      </div>
    `;
  } else if (effectiveTrackingNum || effectiveTrackingUrl) {
    statusCalloutHtml = `
      <div style="background-color: #eff6ff; border: 1px solid #bfdbfe; border-radius: 8px; padding: 18px; margin: 20px 0;">
        <div style="font-size: 14px; font-weight: 800; color: #1e40af; margin-bottom: 8px;">
          ${t("email.tracking.title")}
        </div>
        ${carrierName ? `<div style="font-size: 13px; color: #1e3a8a; margin-bottom: 4px;"><strong>${t("email.tracking.carrier")}</strong> ${escHtml(carrierName)}</div>` : ""}
        ${effectiveTrackingNum ? `<div style="font-size: 13.5px; color: #1e3a8a;"><strong>${t("email.tracking.number")}</strong> <code style="background-color: #ffffff; padding: 2px 6px; border-radius: 4px; border: 1px solid #cbd5e1;">${effectiveTrackingNum}</code></div>` : ""}
        ${effectiveTrackingUrl ? `
          <div style="margin-top: 14px;">
            <a href="${effectiveTrackingUrl}" target="_blank" rel="noopener noreferrer" style="display: inline-block; background-color: #2563eb; color: #ffffff; font-weight: 700; font-size: 14px; padding: 10px 20px; border-radius: 6px; text-decoration: none;">
              ${t("email.tracking.html.button")}
            </a>
          </div>
        ` : ""}
      </div>
    `;
  }

  const emailSubject = isReadyForPickup
    ? t("email.status.subjectPickup", { id: shortId })
    // A delivered (or completed) order says so in the subject, even when it has tracking.
    : (normalizedStatus === "shipped" || (effectiveTrackingNum && !["delivered", "completed", "cancelled"].includes(normalizedStatus)))
      ? t("email.status.subjectShipped", { id: shortId })
      : t("email.status.subjectUpdate", { id: shortId, status: statusUpper });

  const html = `
    <div style="font-family: Arial, sans-serif; max-width: 600px; margin: 0 auto; border: 1px solid #e5e7eb; border-radius: 8px; overflow: hidden; background-color: #ffffff;">
      <div style="background-color: #0f172a; color: #ffffff; padding: 24px; text-align: center;">
        <h1 style="margin: 0; font-size: 22px; font-weight: 800; letter-spacing: -0.5px;">APEX WORKWEAR &amp; PRINT</h1>
        <p style="margin: 4px 0 0; color: #94a3b8; font-size: 13px;">${t("email.status.subtitle", { id: shortId })}</p>
      </div>
      <div style="padding: 24px; color: #334155; font-size: 15px; line-height: 1.6;">
        <p>${t("email.common.dear", { name: `<strong>${customerName}</strong>` })}</p>
        <p>${t("email.status.updatedTo", { status: `<strong style="color: #2563eb; text-transform: uppercase;">${statusShown}</strong>` })}</p>
        
        ${statusCalloutHtml}

        <p style="margin-top: 16px;">${t("email.common.html.thanksChoosing")}</p>
      </div>
      <div style="background-color: #f8fafc; border-top: 1px solid #e2e8f0; padding: 20px; text-align: center; color: #64748b; font-size: 12px;">
        <p style="margin: 0 0 4px;">Apex Workwear &amp; Print &bull; 1515 Britannia Rd E, Unit 15, Mississauga, ON L4W 4K1</p>
        <p style="margin: 0;">${t("email.common.html.needHelp", { phone: `<a href="tel:6475701249" style="color: #2563eb; text-decoration: none;">(647) 570-1249</a>`, email: `<a href="mailto:support@apexworkwear.ca" style="color: #2563eb; text-decoration: none;">support@apexworkwear.ca</a>` })}</p>
      </div>
    </div>
  `;

  return {
    to: customerEmail,
    subject: emailSubject,
    html,
    text: `${t("email.common.dear", { name: customerName })}\n\n${t("email.status.text.statusNow", { id: shortId, status: statusUpper })}\n${isReadyForPickup ? `\n${t("email.status.text.pickupLocation", { address: "1515 Britannia Rd E, Unit 15, Mississauga, ON L4W 4K1", phone: "(647) 570-1249" })}\n` : ""}${effectiveTrackingNum ? "\n" + t("email.status.text.trackingNumber", { number: effectiveTrackingNum }) : ""}${effectiveTrackingUrl ? "\n" + t("email.status.text.trackUrl", { url: effectiveTrackingUrl }) : ""}\n\n${t("email.status.text.thanks")}`,
  };
}

export async function sendCustomOrderEmail(order, subject, messageText) {
  const email = buildCustomOrderEmail(order, subject, messageText);
  if (!email.to) return { success: false, error: "No customer email found" };
  return sendEmailWithFallback(email);
}

/**
 * A free-form email about an order (not sent): { to, subject, html, text }. The frame (greeting,
 * reference, footer, default subject) is in the order's language; the message is staff's own text.
 */
export function buildCustomOrderEmail(order, subject, messageText) {
  const lang = orderLocale(order);
  const t = emailT(lang);
  const addr = order.shippingAddress || {};
  const customerEmail = addr.ShipEmail || addr.email || order.userEmail || "";
  const customerName = escHtml(customerNameFor(addr, lang));
  const ref = customerOrderRef(order);

  const formattedMessage = escHtml(messageText || "").replace(/\n/g, "<br/>");

  const html = `
    <div style="font-family: Arial, sans-serif; max-width: 600px; margin: 0 auto; border: 1px solid #e5e7eb; border-radius: 8px; overflow: hidden;">
      <div style="background-color: #0f172a; color: #ffffff; padding: 24px; text-align: center;">
        <h1 style="margin: 0; font-size: 22px; font-weight: 800; letter-spacing: -0.5px;">APEX WORKWEAR &amp; PRINT</h1>
        <p style="margin: 4px 0 0; color: #94a3b8; font-size: 13px;">${t("email.custom.subtitle", { ref: escHtml(ref) })}</p>
      </div>
      <div style="padding: 24px; color: #334155; font-size: 15px; line-height: 1.6;">
        <p>${t("email.common.dear", { name: `<strong>${customerName}</strong>` })}</p>
        <div style="margin: 16px 0; color: #1e293b; font-size: 15px; line-height: 1.6;">
          ${formattedMessage}
        </div>
        <div style="margin-top: 24px; padding-top: 16px; border-top: 1px solid #e2e8f0; font-size: 13px; color: #64748b;">
          ${t("email.custom.reference", { ref: `<strong>${escHtml(ref)}</strong>` })}
        </div>
      </div>
      <div style="background-color: #f8fafc; border-top: 1px solid #e2e8f0; padding: 20px; text-align: center; color: #64748b; font-size: 12px;">
        <p style="margin: 0 0 4px;">${t("email.custom.html.tagline")}</p>
        <p style="margin: 0;">${t("email.custom.html.needHelp", { email: `<a href="mailto:support@apexworkwear.ca" style="color: #2563eb; text-decoration: none;">support@apexworkwear.ca</a>` })}</p>
      </div>
    </div>
  `;

  const plainName = customerNameFor(addr, lang);
  return {
    to: customerEmail,
    subject: subject || t("email.custom.subject", { ref }),
    html,
    text: `${t("email.common.dear", { name: plainName })}\n\n${messageText}\n\n${t("email.custom.text.reference", { ref })}\n\nApex Workwear & Print`,
  };
}

export async function sendAbandonedCheckoutRecoveryEmail(args) {
  const email = buildAbandonedCheckoutRecoveryEmail(args);
  if (!email.to) return { success: false, error: "No customer email found on this abandoned order." };
  return sendEmailWithFallback(email);
}

/**
 * The abandoned-checkout reminder (not sent): { to, subject, html, text }, in the pending order's
 * language (pendingOrders.locale). A subject or message typed by staff is used as typed.
 * templateId "discount" (older: "discount_10") or "free_shipping" needs `promo`: the promoCodes record
 * staff picked ({ code, discountType, discountValue, minOrderSubtotal, freeShippingAppliesTo, expiryDate },
 * checked by /api/admin/orders/send-recovery-email); the offer is worked out from it (lib/recovery-offer.js).
 * Without a promo the help template is used. Anything else is the help template.
 */
export function buildAbandonedCheckoutRecoveryEmail({ order, templateId, promo = null, customSubject, customMessage }) {
  const lang = orderLocale(order);
  const t = emailT(lang);
  const addr = order.shippingAddress || {};
  const customerEmail = addr.ShipEmail || addr.email || order.userEmail || "";

  const customerName = customerNameFor(addr, lang);
  const checkoutUrl = order.stripeCheckoutUrl || "https://apexworkwear.ca/cart";
  const template = normalizeRecoveryTemplate(templateId);
  const offer = promo && (template === "discount" || template === "free_shipping") ? recoveryOffer(promo, lang) : null;
  const effectiveCode = escHtml(offer ? offer.code : "");
  // Minimum order and expiry of the promo, under the code (only when set).
  const offerNotes = offer && (offer.minLine || offer.expiresLine)
    ? `<span style="font-size: 12px; color: #475569; display: block; margin-top: 6px;">${[offer.minLine, offer.expiresLine].filter(Boolean).join(" ")}</span>`
    : "";

  let defaultSubject = t("email.recovery.subjectDefault");
  let contentHtml = "";

  if (offer?.template === "discount") {
    defaultSubject = offer.subject;
    contentHtml = `
      <p>${t("email.recovery.discount.intro")}</p>
      <div style="background-color: #FEF3C7; border: 1.5px dashed #F59E0B; border-radius: 8px; padding: 16px; margin: 20px 0; text-align: center;">
        <span style="font-size: 13px; text-transform: uppercase; font-weight: 700; color: #92400E; display: block; margin-bottom: 4px;">${t("email.recovery.discount.badge")}</span>
        <div style="font-size: 26px; font-weight: 900; color: #B45309; letter-spacing: 2px;">${effectiveCode}</div>
        <span style="font-size: 13px; color: #78350F; display: block; margin-top: 4px;">${t("email.recovery.discount.use", { code: `<strong>${effectiveCode}</strong>`, off: `<strong>${offer.off}</strong>` })}</span>
        ${offerNotes}
      </div>
      <p>${t("email.recovery.discount.saved")}</p>
    `;
  } else if (offer?.template === "free_shipping") {
    defaultSubject = offer.subject;
    contentHtml = `
      <p>${t("email.recovery.freeShipping.intro")}</p>
      <div style="background-color: #EFF6FF; border: 1.5px dashed #3B82F6; border-radius: 8px; padding: 16px; margin: 20px 0; text-align: center;">
        <span style="font-size: 13px; text-transform: uppercase; font-weight: 700; color: #1E40AF; display: block; margin-bottom: 4px;">${t("email.recovery.freeShipping.badge")}</span>
        <div style="font-size: 26px; font-weight: 900; color: #1D4ED8; letter-spacing: 2px;">${effectiveCode}</div>
        <span style="font-size: 13px; color: #1E3A8A; display: block; margin-top: 4px;">${t("email.recovery.freeShipping.use", { code: `<strong>${effectiveCode}</strong>`, scope: offer.scope })}</span>
        ${offerNotes}
      </div>
      <p>${t("email.recovery.freeShipping.lockIn")}</p>
    `;
  } else {
    // Assistance / Personal Help template
    defaultSubject = t("email.recovery.help.subject");
    contentHtml = `
      <p>${t("email.recovery.help.intro")}</p>
      <div style="background-color: #F8FAFC; border: 1px solid #E2E8F0; border-radius: 8px; padding: 16px; margin: 20px 0;">
        <p style="margin: 0 0 8px; font-weight: 700; color: #0F172A;">${t("email.recovery.help.title")}</p>
        <ul style="margin: 0; padding-left: 20px; color: #475569; font-size: 14px; line-height: 1.6;">
          <li>${t("email.recovery.help.point1")}</li>
          <li>${t("email.recovery.help.point2")}</li>
          <li>${t("email.recovery.help.point3")}</li>
        </ul>
      </div>
      <p>${t("email.recovery.help.reply", { phone: "<strong>(647) 570-1249</strong>" })}</p>
    `;
  }

  if (customMessage && customMessage.trim()) {
    contentHtml += `
      <div style="margin-top: 16px; padding: 12px 16px; background-color: #F1F5F9; border-left: 4px solid #2563EB; border-radius: 4px;">
        <p style="margin: 0; font-size: 14px; color: #1E293B; line-height: 1.5;">${escHtml(customMessage.trim()).replace(/\n/g, "<br/>")}</p>
      </div>
    `;
  }

  // Items summary preview
  let itemsHtml = "";
  if (Array.isArray(order.items) && order.items.length > 0) {
    itemsHtml = `
      <div style="margin-top: 20px; border: 1px solid #E2E8F0; border-radius: 6px; overflow: hidden;">
        <div style="background-color: #F8FAFC; padding: 8px 12px; font-size: 12px; font-weight: 700; color: #64748B; text-transform: uppercase;">
          ${t("email.recovery.itemsTitle")}
        </div>
        ${order.items.map(item => `
          <div style="padding: 10px 12px; border-top: 1px solid #F1F5F9; display: flex; justify-content: space-between; font-size: 13px;">
            <div>
              <strong style="color: #0F172A;">${item.name || t("email.recovery.itemFallback")}</strong>
              ${item.optionSummary ? `<div style="font-size: 11px; color: #64748B;">${item.optionSummary}</div>` : ""}
            </div>
            <div style="text-align: right; color: #334155; font-weight: 700;">
              ${t("email.recovery.qty", { qty: item.quantity || 1 })} &bull; $${(parseFloat(item.price || 0) * (item.quantity || 1)).toFixed(2)} CAD
            </div>
          </div>
        `).join("")}
      </div>
    `;
  }

  const finalSubject = customSubject && customSubject.trim() ? customSubject.trim() : defaultSubject;
  // The offer in the plain-text version too.
  const offerText = !offer ? "" : [
    offer.template === "discount"
      ? t("email.recovery.discount.use", { code: offer.code, off: offer.off })
      : t("email.recovery.freeShipping.use", { code: offer.code, scope: offer.scope }),
    offer.minLine,
    offer.expiresLine,
  ].filter(Boolean).join(" ");

  const html = `
    <div style="font-family: Arial, sans-serif; max-width: 600px; margin: 0 auto; border: 1px solid #e5e7eb; border-radius: 8px; overflow: hidden; background-color: #ffffff;">
      <div style="background-color: #0f172a; color: #ffffff; padding: 24px; text-align: center;">
        <h1 style="margin: 0; font-size: 22px; font-weight: 800; letter-spacing: -0.5px;">APEX WORKWEAR &amp; PRINT</h1>
        <p style="margin: 4px 0 0; color: #94a3b8; font-size: 13px;">${t("email.recovery.subtitle")}</p>
      </div>
      <div style="padding: 24px; color: #334155; font-size: 15px; line-height: 1.6;">
        <p>${t("email.common.hi", { name: `<strong>${customerName}</strong>` })}</p>
        ${contentHtml}
        ${itemsHtml}
        <div style="margin-top: 24px; text-align: center;">
          <a href="${checkoutUrl}" style="display: inline-block; background-color: #2563eb; color: #ffffff; padding: 12px 28px; font-weight: 800; font-size: 15px; text-decoration: none; border-radius: 6px; box-shadow: 0 2px 4px rgba(37,99,235,0.25);">
            ${t("email.recovery.button")}
          </a>
        </div>
      </div>
      <div style="background-color: #f8fafc; border-top: 1px solid #e2e8f0; padding: 20px; text-align: center; color: #64748b; font-size: 12px;">
        <p style="margin: 0 0 4px;">Apex Workwear &amp; Print &bull; 1515 Britannia Rd E, Unit 15, Mississauga, ON L4W 4K1</p>
        <p style="margin: 0;">${t("email.recovery.questions", { phone: `<a href="tel:6475701249" style="color: #2563eb; text-decoration: none;">(647) 570-1249</a>` })}</p>
      </div>
    </div>
  `;

  return ({
    to: customerEmail,
    subject: finalSubject,
    html,
    text: `${t("email.common.hi", { name: customerName })}\n\n${offerText ? `${offerText}\n\n` : ""}${t("email.recovery.text", { url: checkoutUrl })}\n\n${t("email.recovery.textHelp")}`
  });
}

// ---------------------------------------------------------------------------
// Customer-specific promo code email
// ---------------------------------------------------------------------------
const escapeHtml = (v) => String(v ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));

/** Short human description of a promo's discount, e.g. "15% off your order" ("fr-CA": "15 % de rabais sur votre commande"). */
export function describePromoOffer(promo, lang = "en") {
  const t = emailT(lang);
  const value = Number(promo.discountValue) || 0;
  const amount = promo.discountType === "flat" ? t("email.promo.offerFlat", { value: value.toFixed(2) }) : t("email.promo.offerPercent", { value });
  const where = promo.scope === "category" ? t("email.promo.whereCategory") : promo.scope === "product" ? t("email.promo.whereProduct") : t("email.promo.whereSite");
  return t("email.promo.offer", { amount, where });
}

/**
 * Builds (but does not send) the promo email. Exported so it can be previewed and tested offline.
 * locale: the customer's language (users/{uid}.locale; "fr-CA" = French, otherwise English).
 */
export function buildCustomerPromoEmail({ promo, customerName, message = "", siteUrl = "https://apexworkwear.ca", locale = "en" }) {
  const lang = orderLocale({ locale });
  const fr = isFrenchLocale(lang);
  const t = emailT(lang);
  const name = escapeHtml(customerName || t("email.common.there"));
  const code = escapeHtml(promo.code);
  const offerText = describePromoOffer(promo, lang);
  const offer = escapeHtml(offerText);
  const notes = [];
  if (promo.minOrderSubtotal) notes.push(t("email.promo.minimum", { amount: `$${Number(promo.minOrderSubtotal).toFixed(2)}` }));
  if (promo.expiryDate) {
    const when = `${promo.expiryDate}T12:00:00`;
    notes.push(t("email.promo.expires", { date: fr ? emailDate(new Date(when), lang) : new Date(when).toLocaleDateString("en-CA", { year: "numeric", month: "long", day: "numeric" }) }));
  }
  if (promo.usageType === "multiple_per_customer" && promo.perCustomerLimit) notes.push(t("email.promo.usesLimit", { count: promo.perCustomerLimit }));
  else if (promo.usageType !== "multiple_per_customer") notes.push(t("email.promo.oneTime"));
  notes.push(t("email.promo.signIn"));
  const personal = String(message || "").trim();
  // French with no name: "Bonjour," (no "Bonjour à vous").
  const greetingHtml = fr && !customerName ? t("email.common.helloNoName") : t("email.common.hi", { name: `<strong>${name}</strong>` });
  const greetingText = fr && !customerName ? t("email.common.helloNoName") : t("email.common.hi", { name: customerName || t("email.common.there") });

  const subject = t("email.promo.subject", { code: promo.code, offer: offerText });
  const html = `
    <div style="font-family: Arial, sans-serif; max-width: 600px; margin: 0 auto; border: 1px solid #e5e7eb; border-radius: 8px; overflow: hidden; background-color: #ffffff;">
      <div style="background-color: #0f172a; color: #ffffff; padding: 24px; text-align: center;">
        <h1 style="margin: 0; font-size: 22px; font-weight: 800; letter-spacing: -0.5px;">APEX WORKWEAR &amp; PRINT</h1>
        <p style="margin: 4px 0 0; color: #94a3b8; font-size: 13px;">${t("email.promo.subtitle")}</p>
      </div>
      <div style="padding: 24px; color: #334155; font-size: 15px; line-height: 1.6;">
        <p>${greetingHtml}</p>
        ${personal ? `<p>${escapeHtml(personal).replace(/\n/g, "<br/>")}</p>` : `<p>${t("email.promo.intro")}</p>`}
        <div style="background-color: #FFF7ED; border: 1.5px dashed #F97316; border-radius: 8px; padding: 18px; margin: 20px 0; text-align: center;">
          <span style="font-size: 13px; text-transform: uppercase; font-weight: 700; color: #9A3412; display: block; margin-bottom: 4px;">${offer}</span>
          <div style="font-size: 28px; font-weight: 900; color: #C2410C; letter-spacing: 2px;">${code}</div>
        </div>
        <p style="font-size: 13px; color: #64748B; margin: 0 0 20px;">${notes.map(escapeHtml).join(" ")}</p>
        <div style="text-align: center;">
          <a href="${siteUrl}" style="display: inline-block; background-color: #F97316; color: #ffffff; text-decoration: none; font-weight: 700; padding: 12px 28px; border-radius: 8px;">${t("email.promo.shopNow")}</a>
        </div>
        <p style="margin-top: 24px; font-size: 13px; color: #64748B;">${t("email.promo.questions", { phone: `<a href="tel:6475701249" style="color: #2563eb;">(647) 570-1249</a>` })}</p>
      </div>
    </div>`;
  const text = `${greetingText}\n\n${personal || t("email.promo.intro")}\n\n${t("email.promo.text.yourCode", { code: promo.code, offer: offerText })}\n${notes.join(" ")}\n\n${t("email.promo.text.shop", { url: siteUrl })}\n\nApex Workwear & Print`;
  return { subject, html, text };
}

export async function sendCustomerPromoEmail({ to, promo, customerName, message, locale = "en" }) {
  if (!to) return { success: false, error: "This customer has no email address." };
  const { subject, html, text } = buildCustomerPromoEmail({ promo, customerName, message, locale });
  return sendEmailWithFallback({ to, subject, html, text });
}
