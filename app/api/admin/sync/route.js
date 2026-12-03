import { requireAdmin } from "@/lib/admin-auth";
import { adminAuth, adminDb } from "@/lib/firebase-admin";
import { headers } from "next/headers";

export async function POST(req) {
  const authError = await requireAdmin(req);
  if (authError) return authError;

  try {
    // 2. Fetch the sync API route internally using the secret
    const origin = req.nextUrl.origin;
    const cronSecret = process.env.CRON_SECRET || "";
    
    console.log(`Internal admin-triggered sync starting. Origin: ${origin}`);
    
    const syncRes = await fetch(`${origin}/api/sync`, {
      method: "POST",
      headers: { Authorization: `Bearer ${cronSecret}` },
      cache: "no-store",
    });

    const data = await syncRes.json();
    return Response.json(data, { status: syncRes.status });
  } catch (error) {
    console.error("Admin sync trigger failed:", error);
    return Response.json({ error: error.message }, { status: 500 });
  }
}
