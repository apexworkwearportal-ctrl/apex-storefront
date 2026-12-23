// Job (Vercel Cron, see vercel.json): pushes the bell's new alerts to the admins' installed apps.
// Reads the same alerts the bell shows (lib/admin-work-queue.js loadAlerts, READ ONLY: orders,
// unfinished checkouts, eShipper records, sync runs), skips the ones already pushed, and sends each
// to the devices whose admin may see that area now (claims re-read for every run) and whose alert
// switches allow it. Lock-screen text: order code + first name only (lib/admin-push.js).
// It never writes to an order. It writes only its own records: which alert ids were pushed, and the
// removal of devices the push service says are gone.
// On this computer (next dev / local preview) it is a dry run that sends nothing to a real device,
// unless APEX_PUSH_LOCAL_SEND=1; its records go to the local files in .data/.
// Vercel calls it with "Authorization: Bearer <CRON_SECRET>"; on this computer the dev job token works.
import crypto from "crypto";
import { devTokenOk } from "@/lib/local-preview";
import { adminAuth, adminDb } from "@/lib/firebase-admin";
import { cleanAreas } from "@/lib/admin-areas";
import { loadAlerts } from "@/lib/admin-work-queue";
import { applyBlanksOverlay } from "@/lib/blanks-ordered-store";
import { listShipmentRecords } from "@/lib/eshipper-shipments-store";
import { areasFor, deliver, listSubscriptions, markSent, planDeliveries, pushSendAllowed, sentIds, vapidConfig } from "@/lib/admin-push";

export const maxDuration = 120;

// Alerts older than this are never pushed (the job runs at least once a day).
const LOOKBACK_MS = 26 * 60 * 60 * 1000;
const noStore = { "Cache-Control": "no-store" };

function secretOk(req) {
  const auth = req.headers.get("authorization") || "";
  const provided = auth.toLowerCase().startsWith("bearer ") ? auth.slice(7).trim() : "";
  const expected = process.env.CRON_SECRET || "";
  if (expected.length < 24 || !provided) return false;
  const a = Buffer.from(provided);
  const b = Buffer.from(expected);
  return a.length === b.length && crypto.timingSafeEqual(a, b);
}

// What each admin may see right now (an account that lost admin since subscribing gets nothing).
async function accessFor(uids) {
  const out = {};
  for (const uid of uids) {
    try {
      const user = await adminAuth.getUser(uid);
      if (user.disabled) { out[uid] = []; continue; }
      const claims = user.customClaims || {};
      let isAdmin = claims.admin === true;
      if (!isAdmin) {
        const snap = await adminDb.collection("users").doc(uid).get();
        isAdmin = snap.exists && snap.data()?.role === "admin";
      }
      out[uid] = areasFor({ isAdmin, staff: cleanAreas(claims.staff) });
    } catch {
      out[uid] = [];
    }
  }
  return out;
}

export async function GET(req) {
  if (!secretOk(req) && !(await devTokenOk(req))) return Response.json({ error: "Unauthorized" }, { status: 401 });
  try {
    const vapid = vapidConfig();
    if (!vapid) return Response.json({ skipped: "Push alerts are not set up (APEX_VAPID_PUBLIC_KEY / APEX_VAPID_PRIVATE_KEY)." }, { headers: noStore });
    if (!adminDb || !adminAuth) return Response.json({ skipped: "The database is not set up on this server." }, { headers: noStore });

    const subs = await listSubscriptions(adminDb);
    if (!subs.length) return Response.json({ skipped: "No device has alerts turned on." }, { headers: noStore });

    const { items } = await loadAlerts(adminDb, {
      listShipments: () => listShipmentRecords(),
      overlay: applyBlanksOverlay,
      pricesStale: Boolean(globalThis.__apexOperations?.body?.prices?.stale),
      fresh: true,
    });
    const sinceMs = Date.now() - LOOKBACK_MS;
    const candidates = items.filter((a) => Date.parse(a.at || "") >= sinceMs).map((a) => a.id);
    const already = await sentIds(adminDb, candidates);
    const accessByUid = await accessFor([...new Set(subs.map((s) => s.uid))]);
    const { plan, ids } = planDeliveries({ alerts: items, subs, already, accessByUid, sinceMs });

    if (!pushSendAllowed()) {
      const r = { dryRun: true, alerts: ids.length, devices: plan.length, pushes: plan.reduce((n, p) => n + p.payloads.length, 0) };
      console.log("[cron admin-alerts]", JSON.stringify(r));
      return Response.json(r, { headers: noStore });
    }
    const r = plan.length ? await deliver(adminDb, plan, { vapid }) : { sent: 0, failed: 0, removed: 0 };
    await markSent(adminDb, ids);
    const out = { alerts: ids.length, devices: plan.length, ...r };
    console.log("[cron admin-alerts]", JSON.stringify(out));
    return Response.json(out, { headers: noStore });
  } catch (e) {
    console.error("[cron admin-alerts] failed:", e?.message || e);
    return Response.json({ error: "The alert job failed." }, { status: 500 });
  }
}
