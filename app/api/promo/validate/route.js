import { adminDb } from "@/lib/firebase-admin";
import { validatePromo, getVerifiedUid } from "@/lib/promo-validation";

export async function POST(req) {
  try {
    const { code, items = [], subtotal = 0, email } = await req.json();
    // The customer's identity comes from their verified sign-in token, never from the request body.
    const uid = await getVerifiedUid(req);
    const result = await validatePromo({ db: adminDb, code, items, subtotal, email, uid });
    if (!result.valid) {
      return Response.json({ valid: false, error: result.error, ...(result.code ? { code: result.code } : {}), ...(result.params ? { params: result.params } : {}) }, { status: result.status || 400 });
    }
    return Response.json({
      valid: true,
      message: `Promo code "${result.promo.code}" applied!`,
      promo: result.promo,
    });
  } catch (error) {
    console.error("Promo validation error:", error);
    return Response.json({ valid: false, error: "Failed to validate promo code.", code: "promo_check_failed" }, { status: 500 });
  }
}
