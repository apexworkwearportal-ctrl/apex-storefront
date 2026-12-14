// Admin: accounts and who may use the admin panel (Admin → Users). Full admins only.
//
// Roles (the custom claims on the Firebase account are what the server trusts):
//   admin    → claim { admin: true }: everything.
//   staff    → claim { staff: [areas] }: only the admin areas listed (lib/admin-areas.js), e.g.
//              "merchant" = the Google Merchant page. Not an admin anywhere else.
//   customer → no claims.
// Safety rules: nobody changes their own role or disables themselves, the last admin can't be
// removed, and any change of role, password or sign-in status signs that account out everywhere
// (its sessions are revoked), so the change takes effect at once instead of when a token expires.
// On localhost nothing is written: these are the live accounts.
import { verifyAdmin } from "@/lib/admin-auth";
import { adminAuth, adminDb } from "@/lib/firebase-admin";
import { ADMIN_AREAS, cleanAreas } from "@/lib/admin-areas";
import { isLocalMachine } from "@/lib/local-preview";

const noStore = { "Cache-Control": "no-store" };
const json = (body, status = 200) => Response.json(body, { status, headers: noStore });
const ROLES = ["admin", "staff", "customer"];
const EMAIL = /^[^\s@<>"']{1,64}@[^\s@<>"']{1,190}\.[^\s@<>"']{2,}$/;
const UID = /^[A-Za-z0-9_-]{1,128}$/;
// Accounts that can open the admin panel need a long password; customers a reasonable one.
const MIN_PASSWORD = { admin: 12, staff: 12, customer: 8 };

/** The signed-in admin's token, or a Response to return. */
async function gate(req) {
  try {
    return { me: await verifyAdmin(req) };
  } catch (e) {
    return { denied: json({ error: e?.message || "Could not verify admin access." }, typeof e?.status === "number" ? e.status : 500) };
  }
}

const localBlock = () => (isLocalMachine()
  ? json({ error: "Local test site: accounts are the live ones, so creating or changing them is switched off here." }, 409)
  : null);

function roleOf(claims, firestoreRole) {
  if (claims?.admin === true || firestoreRole === "admin") return "admin";
  if (cleanAreas(claims?.staff).length) return "staff";
  return "customer";
}

function passwordProblem(password, role) {
  const p = String(password || "");
  const min = MIN_PASSWORD[role] || MIN_PASSWORD.customer;
  if (p.length < min) return `Password must be at least ${min} characters for this kind of account.`;
  if (p.length > 200) return "Password is too long.";
  if (role !== "customer" && !(/[a-z]/i.test(p) && /\d/.test(p))) return "Use letters and at least one number in the password.";
  return "";
}

async function listAllAuthUsers() {
  const users = [];
  let pageToken;
  do {
    const page = await adminAuth.listUsers(1000, pageToken);
    users.push(...page.users);
    pageToken = page.pageToken;
  } while (pageToken && users.length < 20000);
  return users;
}

async function adminCount() {
  const users = await listAllAuthUsers();
  const claimed = new Set(users.filter((u) => u.customClaims?.admin === true && !u.disabled).map((u) => u.uid));
  if (adminDb) {
    const snap = await adminDb.collection("users").where("role", "==", "admin").get();
    const enabled = new Set(users.filter((u) => !u.disabled).map((u) => u.uid));
    snap.forEach((d) => { if (enabled.has(d.id)) claimed.add(d.id); });
  }
  return claimed.size;
}

// GET: every account with its role.
export async function GET(req) {
  const { denied } = await gate(req);
  if (denied) return denied;
  if (!adminAuth) return json({ error: "Server auth is not configured." }, 500);
  try {
    const profiles = new Map();
    if (adminDb) (await adminDb.collection("users").get()).forEach((d) => profiles.set(d.id, d.data() || {}));
    const users = (await listAllAuthUsers()).map((u) => {
      const profile = profiles.get(u.uid) || {};
      const role = roleOf(u.customClaims, profile.role);
      return {
        uid: u.uid,
        email: u.email || profile.email || "",
        name: u.displayName || profile.name || (u.email || "").split("@")[0],
        role,
        areas: role === "staff" ? cleanAreas(u.customClaims?.staff) : [],
        disabled: u.disabled === true,
        createdAt: u.metadata?.creationTime || null,
        lastSignIn: u.metadata?.lastSignInTime || null,
      };
    });
    return json({ users, areas: ADMIN_AREAS.map(({ id, label, description }) => ({ id, label, description })), readOnly: isLocalMachine() });
  } catch (error) {
    console.error("GET /api/admin/users error:", error.message);
    return json({ error: "Could not load the accounts." }, 500);
  }
}

function claimsFor(role, areas) {
  if (role === "admin") return { admin: true, role: "admin" };
  if (role === "staff") return { staff: areas, role: "staff" };
  return null; // customer: no claims at all
}

async function writeProfileRole(uid, role, areas, extra = {}) {
  if (!adminDb) return;
  await adminDb.collection("users").doc(uid).set({ ...extra, role, areas: role === "staff" ? areas : [], updatedAt: new Date() }, { merge: true });
}

// POST: create an account.
export async function POST(req) {
  const { denied } = await gate(req);
  if (denied) return denied;
  const blocked = localBlock();
  if (blocked) return blocked;
  let body;
  try { body = await req.json(); } catch { return json({ error: "Invalid request body" }, 400); }
  try {
    const email = String(body?.email || "").trim().toLowerCase();
    const name = String(body?.name || "").replace(/[\u0000-\u001F<>]/g, "").trim().slice(0, 100) || email.split("@")[0];
    const role = ROLES.includes(body?.role) ? body.role : "customer";
    const areas = role === "staff" ? cleanAreas(body?.areas) : [];
    if (!EMAIL.test(email)) return json({ error: "Enter a valid email address." }, 400);
    if (role === "staff" && !areas.length) return json({ error: "Choose what this account may open." }, 400);
    const problem = passwordProblem(body?.password, role);
    if (problem) return json({ error: problem }, 400);

    let created;
    try {
      created = await adminAuth.createUser({ email, password: String(body.password), displayName: name });
    } catch (e) {
      if (e?.code === "auth/email-already-exists") return json({ error: "An account with this email already exists." }, 409);
      throw e;
    }
    try {
      const claims = claimsFor(role, areas);
      if (claims) await adminAuth.setCustomUserClaims(created.uid, claims);
      await writeProfileRole(created.uid, role, areas, { uid: created.uid, email, name, createdAt: new Date() });
    } catch (e) {
      // Don't leave a half-made account behind: the admin can simply try again.
      await adminAuth.deleteUser(created.uid).catch(() => {});
      throw e;
    }
    return json({ success: true, user: { uid: created.uid, email, name, role, areas } });
  } catch (error) {
    console.error("POST /api/admin/users error:", error.message);
    return json({ error: "Could not create the account." }, 500);
  }
}

// PATCH: change one account's role, password or sign-in status.
export async function PATCH(req) {
  const { me, denied } = await gate(req);
  if (denied) return denied;
  const blocked = localBlock();
  if (blocked) return blocked;
  let body;
  try { body = await req.json(); } catch { return json({ error: "Invalid request body" }, 400); }
  try {
    const uid = String(body?.uid || "");
    if (!UID.test(uid)) return json({ error: "Unknown account." }, 400);
    let target;
    try { target = await adminAuth.getUser(uid); } catch { return json({ error: "Unknown account." }, 404); }
    const profileRole = adminDb ? (await adminDb.collection("users").doc(uid).get()).data()?.role : undefined;
    const currentRole = roleOf(target.customClaims, profileRole);
    const isSelf = uid === me.uid;
    const wantsRole = body?.newRole !== undefined && body?.newRole !== null && body?.newRole !== "";
    const wantsDisabled = typeof body?.disabled === "boolean";

    // 1. Every check first, so nothing is half-applied when one of them says no.
    const role = wantsRole ? (ROLES.includes(body.newRole) ? body.newRole : null) : currentRole;
    if (!role) return json({ error: "Unknown role." }, 400);
    const areas = wantsRole && role === "staff" ? cleanAreas(body?.areas) : [];
    if (wantsRole && role === "staff" && !areas.length) return json({ error: "Choose what this account may open." }, 400);
    if (isSelf && wantsRole && role !== "admin") return json({ error: "You can't remove your own admin access. Ask another admin." }, 400);
    if (isSelf && wantsDisabled && body.disabled) return json({ error: "You can't switch off your own sign-in." }, 400);
    // An admin that can still sign in is being demoted or switched off: someone else must remain.
    const losesAdmin = currentRole === "admin" && !target.disabled && ((wantsRole && role !== "admin") || (wantsDisabled && body.disabled));
    if (losesAdmin && (await adminCount()) <= 1) return json({ error: "This is the only admin account. Make another admin first." }, 400);
    if (body?.newPassword) {
      if (currentRole === "admin" && !isSelf) return json({ error: "You can't set another admin's password. They can use \"Forgot password\" on the sign-in page." }, 403);
      const problem = passwordProblem(body.newPassword, role); // judged against the role the account ends up with
      if (problem) return json({ error: problem }, 400);
    }
    // A customer's password was chosen under the customer rules: panel access needs a stronger one.
    if (wantsRole && currentRole === "customer" && role !== "customer" && !body?.newPassword) {
      return json({ error: "Set a new password for this account when giving it admin access (12 or more characters, with a number).", needsPassword: true }, 400);
    }

    // 2. The changes. Whatever happens part-way, the account is signed out everywhere so nothing
    //    keeps running on old rights (verifyIdToken checks revocation).
    const touches = wantsRole || wantsDisabled || !!body?.newPassword;
    try {
      if (wantsRole) {
        const claims = claimsFor(role, areas);
        if (role === "admin") { await adminAuth.setCustomUserClaims(uid, claims); await writeProfileRole(uid, role, areas); }
        else { await writeProfileRole(uid, role, areas); await adminAuth.setCustomUserClaims(uid, claims); } // taking rights away: profile first
      }
      if (wantsDisabled) await adminAuth.updateUser(uid, { disabled: body.disabled });
      if (body?.newPassword) await adminAuth.updateUser(uid, { password: String(body.newPassword) });
    } finally {
      if (touches && !isSelf) await adminAuth.revokeRefreshTokens(uid).catch((e) => console.error("revokeRefreshTokens failed:", e.message));
    }
    return json({ success: true });
  } catch (error) {
    console.error("PATCH /api/admin/users error:", error.message);
    return json({ error: "Could not update the account." }, 500);
  }
}
