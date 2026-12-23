// Shared pieces of the customer emails (pure strings, safe anywhere): the Apex header and footer,
// the pickup and tracking boxes, and tracking links per carrier. Same look as the print emails.
// Each builder takes an optional lang ("en" default, unchanged; "fr-CA" for orders placed on the
// Quebec French site, see lib/email-i18n.js). Address, phone and email stay as they are.
import { emailT } from "./email-i18n.js";
import { CARRIERS, customerCarrierName, customerTrackingUrl, trackingLinkFor } from "./customer-display.js";
export const esc = (v) => String(v ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));

export const SHOP = {
  name: "Apex Workwear & Print",
  address: "1515 Britannia Rd E, Unit 15",
  city: "Mississauga, ON L4W 4K1",
  phone: "(647) 570-1249",
  tel: "6475701249",
  email: "support@apexworkwear.ca",
  hours: "Mon – Fri: 9:00 AM – 6:00 PM | Sat: 10:00 AM – 4:00 PM",
};

/** Header + body + footer, 600px wide, inline styles only (what email apps support). */
export function emailShell({ subtitle, body, lang = "en" }) {
  const t = emailT(lang);
  const phoneLink = `<a href="tel:${SHOP.tel}" style="color: #2563eb; text-decoration: none;">${SHOP.phone}</a>`;
  const emailLink = `<a href="mailto:${SHOP.email}" style="color: #2563eb; text-decoration: none;">${SHOP.email}</a>`;
  return `
    <div style="font-family: Arial, sans-serif; max-width: 600px; margin: 0 auto; border: 1px solid #e5e7eb; border-radius: 8px; overflow: hidden; background-color: #ffffff;">
      <div style="background-color: #0f172a; color: #ffffff; padding: 24px; text-align: center;">
        <h1 style="margin: 0; font-size: 22px; font-weight: 800; letter-spacing: -0.5px;">APEX WORKWEAR &amp; PRINT</h1>
        <p style="margin: 4px 0 0; color: #94a3b8; font-size: 13px;">${esc(subtitle)}</p>
      </div>
      <div style="padding: 24px; color: #334155; font-size: 15px; line-height: 1.6;">
        ${body}
      </div>
      <div style="background-color: #f8fafc; border-top: 1px solid #e2e8f0; padding: 20px; text-align: center; color: #64748b; font-size: 12px;">
        <p style="margin: 0 0 4px;">Apex Workwear &amp; Print &bull; ${esc(SHOP.address)}, ${esc(SHOP.city)}</p>
        <p style="margin: 0;">${t("email.common.html.needHelp", { phone: phoneLink, email: emailLink })}</p>
      </div>
    </div>`;
}

/** Green "ready for pickup" box with the shop address and hours. */
export function pickupCalloutHtml(ref, lang = "en") {
  const t = emailT(lang);
  return `
    <div style="background-color: #f0fdf4; border: 2px solid #22c55e; border-radius: 8px; padding: 20px; margin: 20px 0;">
      <div style="font-size: 16px; font-weight: 800; color: #15803d; margin-bottom: 8px;">${t("email.pickup.title")}</div>
      <p style="margin: 0 0 12px 0; color: #166534; font-size: 14px; line-height: 1.5;">${t("email.pickup.body")}</p>
      <div style="background-color: #ffffff; border: 1px solid #bbf7d0; border-radius: 6px; padding: 14px; font-size: 14px; color: #0f172a; line-height: 1.6;">
        <div><strong>${esc(SHOP.name)}</strong></div>
        <div>${esc(SHOP.address)}</div>
        <div>${esc(SHOP.city)}</div>
        <div style="margin-top: 4px;"><strong>${t("email.pickup.phone")}</strong> ${SHOP.phone}</div>
        <div style="margin-top: 8px; font-size: 13px; color: #475569;"><strong>${t("email.pickup.hours")}</strong> ${esc(t("email.common.hours"))}</div>
      </div>
      <p style="margin: 12px 0 0 0; font-size: 12.5px; color: #166534;">${t("email.pickup.showRef", { ref: `<strong>${esc(ref)}</strong>` })}</p>
    </div>`;
}

/** Blue courier box: carrier, tracking number and a "Track your package" button. */
export function trackingCalloutHtml({ carrier: rawCarrier = "", number = "", url = "", lang = "en" }) {
  if (!number && !url) return "";
  const t = emailT(lang);
  // Customers never see a supplier / service-provider name: the local courier shows as "Local courier".
  const carrier = customerCarrierName(rawCarrier, t("email.tracking.localCourier"));
  // A provider's own tracking page becomes the carrier's public page (or no button).
  url = customerTrackingUrl(url, rawCarrier, number);
  return `
    <div style="background-color: #eff6ff; border: 1px solid #bfdbfe; border-radius: 8px; padding: 18px; margin: 20px 0;">
      <div style="font-size: 14px; font-weight: 800; color: #1e40af; margin-bottom: 8px;">${t("email.tracking.title")}</div>
      ${carrier ? `<div style="font-size: 13px; color: #1e3a8a; margin-bottom: 4px;"><strong>${t("email.tracking.carrier")}</strong> ${esc(carrier)}</div>` : ""}
      ${number ? `<div style="font-size: 13.5px; color: #1e3a8a;"><strong>${t("email.tracking.number")}</strong> <code style="background-color: #ffffff; padding: 2px 6px; border-radius: 4px; border: 1px solid #cbd5e1;">${esc(number)}</code></div>` : ""}
      ${url ? `<div style="margin-top: 14px;"><a href="${esc(url)}" target="_blank" rel="noopener noreferrer" style="display: inline-block; background-color: #2563eb; color: #ffffff; font-weight: 700; font-size: 14px; padding: 10px 20px; border-radius: 6px; text-decoration: none;">${t("email.tracking.html.button")}</a></div>` : ""}
    </div>`;
}

// Carrier → tracking page per carrier (kept in customer-display.js, shared with the account page).
export { CARRIERS, trackingLinkFor };
