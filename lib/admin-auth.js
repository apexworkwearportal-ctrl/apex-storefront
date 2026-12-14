// Server-side admin gate for /api/admin/* route handlers.
//
// An admin is a signed-in Firebase user whose ID token carries the custom claim
// `admin: true` (set only with the Admin SDK), or whose users/{uid} document has
// role "admin" (that field can only be written by an admin under firestore.rules).
// Email addresses and email domains are NOT trusted: anyone can register an
// account with any address, and admin emails here are not verified.
//
// Usage inside a route handler:
//   const authError = await requireAdmin(req);
//   if (authError) return authError;
import { adminAuth, adminDb } from "@/lib/firebase-admin";
import { cleanAreas } from "@/lib/admin-areas";

function deny(status, error) {
  return Response.json({ error }, { status, headers: { "Cache-Control": "no-store" } });
}

/**
 * Verify the request's Bearer ID token. Returns the decoded admin token or throws {status, message}.
 * With `area`, a staff account whose `staff` claim lists that area is let in too (lib/admin-areas.js);
 * without it, only full admins pass.
 */
export async function verifyAdmin(req, area = null) {
  if (!adminAuth) throw { status: 500, message: "Server auth is not configured." };

  const header = req?.headers?.get("authorization") || "";
  const match = header.match(/^Bearer\s+(.+)$/i);
  if (!match) throw { status: 401, message: "Sign in as an admin to continue." };

  let decoded;
  try {
    // checkRevoked=true: a disabled account or a revoked session is rejected immediately.
    decoded = await adminAuth.verifyIdToken(match[1], true);
  } catch {
    throw { status: 401, message: "Your session has expired. Sign in again." };
  }

  if (decoded.admin === true) return decoded;

  if (adminDb) {
    const snap = await adminDb.collection("users").doc(decoded.uid).get();
    if (snap.exists && snap.data()?.role === "admin") return decoded;
  }
  // Limited staff: the claim only (never Firestore), and only for the area this route names.
  if (area && cleanAreas(decoded.staff).includes(area)) return decoded;
  throw { status: 403, message: "Admin access required." };
}

/** Like requireAdmin, but also lets in staff who were given this one area (e.g. "merchant"). */
export async function requireAccess(req, area) {
  try {
    await verifyAdmin(req, area);
    return null;
  } catch (e) {
    if (e && typeof e.status === "number") return deny(e.status, e.message);
    console.error("Admin auth check failed:", e);
    return deny(500, "Could not verify admin access.");
  }
}

/** Returns null when the caller is an admin, otherwise a 401/403 Response to return as-is. */
export async function requireAdmin(req) {
  try {
    await verifyAdmin(req);
    return null;
  } catch (e) {
    if (e && typeof e.status === "number") return deny(e.status, e.message);
    console.error("Admin auth check failed:", e);
    return deny(500, "Could not verify admin access.");
  }
}
