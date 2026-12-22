// Server-only helpers for customer-specific promo codes (used by the admin promo routes).
import { adminAuth, adminDb } from "@/lib/firebase-admin";
import { sendCustomerPromoEmail } from "@/lib/emails";

/**
 * Looks a customer up by uid in Firebase Auth (+ their profile). Returns { uid, email, name, locale }
 * or null. locale: the profile's site language (users/{uid}.locale, "fr-CA" = Quebec French site),
 * "en" when not set; the promo email is written in it.
 */
export async function resolvePromoCustomer(uid) {
  if (!uid || typeof uid !== "string" || !adminAuth) return null;
  let authUser;
  try {
    authUser = await adminAuth.getUser(uid);
  } catch {
    return null;
  }
  let profile = {};
  try {
    const snap = adminDb ? await adminDb.collection("users").doc(uid).get() : null;
    if (snap?.exists) profile = snap.data() || {};
  } catch {
    // Profile is optional.
  }
  const email = (authUser.email || profile.email || "").trim().toLowerCase() || null;
  const name = String(profile.name || authUser.displayName || (email ? email.split("@")[0] : "")).trim() || null;
  const locale = profile.locale === "fr-CA" ? "fr-CA" : "en";
  return { uid: authUser.uid, email, name, locale };
}

/**
 * Emails a saved promo to its customer and records when it was sent.
 * Returns { sent: true, to, fields } or { sent: false, error }.
 */
export async function emailPromoToCustomer(docRef, promo, customer, message = "") {
  if (!customer?.email) return { sent: false, error: "This customer has no email address on file." };
  const result = await sendCustomerPromoEmail({
    to: customer.email,
    promo,
    customerName: customer.name,
    message: String(message || "").slice(0, 2000),
    locale: customer.locale || "en",
  });
  if (!result.success) {
    const error = typeof result.error === "string" ? result.error : result.error?.message || "Email could not be sent.";
    return { sent: false, error };
  }
  if (process.env.APEX_LOCAL_PREVIEW === "1") return { sent: true, to: customer.email, fields: {}, mock: true, local: true };
  const fields = {
    lastEmailedAt: new Date().toISOString(),
    lastEmailedTo: customer.email,
    emailCount: (Number(promo.emailCount) || 0) + 1,
  };
  await docRef.update(fields);
  return { sent: true, to: customer.email, fields, mock: Boolean(result.mock) };
}
