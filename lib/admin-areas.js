// Limited admin access ("staff"): areas of the admin panel a non-admin account may be given.
// Shared by the server gate (lib/admin-auth.js), the Users page and the admin layout.
//
// A staff account carries the custom claim `staff: ["merchant", …]` (set only with the Admin SDK by
// /api/admin/users). It is NOT an admin: every route that calls requireAdmin still refuses it, and
// firestore.rules gives it nothing beyond what a customer has. Only the routes that call
// requireAccess(req, "<area>") let it in.
export const ADMIN_AREAS = [
  {
    id: "merchant",
    label: "Google Merchant only",
    description: "Sees and edits the Google Merchant page (design images, feed settings, feed items). Nothing else: no orders, customers, products, prices, users or settings.",
    paths: ["/admin/merchant"],
    home: "/admin/merchant",
  },
];
const IDS = ADMIN_AREAS.map((a) => a.id);

/** The valid areas in a claim value (anything else is dropped). */
export function cleanAreas(value) {
  return Array.isArray(value) ? [...new Set(value.filter((a) => IDS.includes(a)))] : [];
}

/** May an account with these areas open this admin path? */
export function areaAllowsPath(areas, pathname) {
  const path = String(pathname || "");
  return ADMIN_AREAS.some((a) => areas.includes(a.id) && a.paths.some((p) => path === p || path.startsWith(`${p}/`)));
}

export function areaHome(areas) {
  return ADMIN_AREAS.find((a) => areas.includes(a.id))?.home || "/account";
}
