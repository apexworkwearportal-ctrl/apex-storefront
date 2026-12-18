// Admin → Settings → Integrations: eShipper login, Google Places API key and the Backblaze B2
// settings for customer uploads (b2KeyId, b2ApplicationKey, b2Bucket, b2Endpoint, b2Region). Full admins only.
//   GET    → status: per secret { configured, source, ending: "••••abcd" (the password: just "••••"), ignored }, plus eshipperLogin (never the values)
//   POST   { eshipperUsername?, eshipperPassword?, googlePlacesKey? } → saves the values given
//          (encrypted); empty or missing values keep what is saved
//   POST   { eshipperLiveLabels: true | false } → the "Live eShipper labels" switch (off = Generate
//          Label runs in test mode; on = real, billed eShipper shipments). May be sent on its own.
//   DELETE ?field=eshipperUsername|eshipperPassword|googlePlacesKey → clears that one secret
// On this computer the secrets are saved to a local file, never the live database
// (lib/integration-secrets-store.js).
import { requireAdmin, verifyAdmin } from "@/lib/admin-auth";
import {
  INTEGRATION_FIELDS, cleanIntegrationValue, integrationStatus, saveIntegrationSecrets, setEshipperLiveLabels,
} from "@/lib/integration-secrets-store";
import { resetEshipperToken } from "@/lib/eshipper";

const noStore = { "Cache-Control": "no-store" };
const MAX_BODY = 4000;

export async function GET(req) {
  const authError = await requireAdmin(req);
  if (authError) return authError;
  try {
    return Response.json(await integrationStatus(), { headers: noStore });
  } catch (e) {
    console.error("[integrations] read failed:", e.message);
    return Response.json({ error: "Couldn't read the integration settings. Please try again." }, { status: 500, headers: noStore });
  }
}

export async function POST(req) {
  const authError = await requireAdmin(req);
  if (authError) return authError;
  const text = await req.text().catch(() => "");
  if (!text || text.length > MAX_BODY) return Response.json({ error: "Nothing to save." }, { status: 400, headers: noStore });
  let body;
  try { body = JSON.parse(text); } catch { body = null; }
  if (!body || typeof body !== "object" || Array.isArray(body)) {
    return Response.json({ error: "Nothing to save." }, { status: 400, headers: noStore });
  }
  const unknown = Object.keys(body).filter((k) => !INTEGRATION_FIELDS.includes(k) && k !== "eshipperLiveLabels");
  if (unknown.length) return Response.json({ error: "Unknown setting." }, { status: 400, headers: noStore });

  // The live-labels switch: only a real true / false is taken.
  if (Object.prototype.hasOwnProperty.call(body, "eshipperLiveLabels")) {
    if (typeof body.eshipperLiveLabels !== "boolean") return Response.json({ error: "Live eShipper labels must be on or off." }, { status: 400, headers: noStore });
    if (Object.keys(body).length > 1) return Response.json({ error: "Save the live-labels switch on its own." }, { status: 400, headers: noStore });
    try {
      const admin = await verifyAdmin(req).catch(() => null);
      await setEshipperLiveLabels(body.eshipperLiveLabels, admin?.email || admin?.uid || "admin");
      return Response.json({ ok: true, ...(await integrationStatus()) }, { headers: noStore });
    } catch (e) {
      console.error("[integrations] live-labels switch failed:", e.message);
      return Response.json({ error: "Couldn't save the switch. Please try again." }, { status: 500, headers: noStore });
    }
  }

  const changes = {};
  for (const field of INTEGRATION_FIELDS) {
    const raw = body[field];
    if (raw === undefined || raw === null || raw === "") continue; // keep what is saved
    const checked = cleanIntegrationValue(field, raw);
    if (checked.error) return Response.json({ error: checked.error }, { status: 400, headers: noStore });
    changes[field] = checked.value;
  }
  if (!Object.keys(changes).length) return Response.json({ error: "Enter a value to save." }, { status: 400, headers: noStore });
  try {
    await saveIntegrationSecrets(changes);
    if (changes.eshipperUsername || changes.eshipperPassword) resetEshipperToken();
    return Response.json({ ok: true, ...(await integrationStatus()) }, { headers: noStore });
  } catch (e) {
    console.error("[integrations] save failed:", e.message);
    return Response.json({ error: "Couldn't save. Please try again." }, { status: 500, headers: noStore });
  }
}

export async function DELETE(req) {
  const authError = await requireAdmin(req);
  if (authError) return authError;
  const field = new URL(req.url).searchParams.get("field") || "";
  if (!INTEGRATION_FIELDS.includes(field)) return Response.json({ error: "Unknown setting." }, { status: 400, headers: noStore });
  try {
    await saveIntegrationSecrets({ [field]: null });
    if (field.startsWith("eshipper")) resetEshipperToken();
    return Response.json({ ok: true, ...(await integrationStatus()) }, { headers: noStore });
  } catch (e) {
    console.error("[integrations] clear failed:", e.message);
    return Response.json({ error: "Couldn't clear it. Please try again." }, { status: 500, headers: noStore });
  }
}
