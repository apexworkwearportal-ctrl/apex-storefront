// Admin → Settings → Sales tax. Full admins only.
//   GET  → { form, official, effective, store, updatedAt, updatedBy, hasDocument }
//   POST { gstRatePercent, provinces: { BC: { ratePercent, collect }, ON: { ratePercent }, … },
//          registration: { gstHst, qst, bcPst, skPst, mbRst } }
// Checked strictly (lib/tax-admin.js) and saved as the one settings/tax document (on this computer:
// .data/tax-settings-local.json, never the live database; lib/tax-settings-server.js).
import { verifyAdmin, requireAdmin } from "@/lib/admin-auth";
import { DEFAULT_TAX_SETTINGS, publicTaxRates, resolveTaxSettings } from "@/lib/tax";
import { officialTaxForm, taxSettingsForm, validateTaxSettingsInput } from "@/lib/tax-admin";
import { readTaxSettingsDoc, saveTaxSettingsDoc, taxSettingsStoreMode } from "@/lib/tax-settings-server";

const noStore = { "Cache-Control": "no-store" };

function view(doc) {
  const settings = doc ? resolveTaxSettings(doc) : DEFAULT_TAX_SETTINGS;
  return {
    form: taxSettingsForm(settings, doc?.registration),
    official: officialTaxForm(),
    effective: publicTaxRates(settings),
    store: taxSettingsStoreMode(),
    hasDocument: Boolean(doc),
    updatedAt: typeof doc?.updatedAt === "string" ? doc.updatedAt : null,
    updatedBy: typeof doc?.updatedBy === "string" ? doc.updatedBy : null,
  };
}

export async function GET(req) {
  const authError = await requireAdmin(req);
  if (authError) return authError;
  try {
    // Strict: a failed read is an error, never a form of defaults someone might save over the real ones.
    return Response.json(view(await readTaxSettingsDoc()), { headers: noStore });
  } catch (e) {
    console.error("[tax-settings] read failed:", e.message);
    return Response.json({ error: "Couldn't read the tax settings. Please try again." }, { status: 500, headers: noStore });
  }
}

export async function POST(req) {
  let admin;
  try {
    admin = await verifyAdmin(req);
  } catch (e) {
    const known = e && typeof e.status === "number";
    if (!known) console.error("Admin auth check failed:", e);
    return Response.json({ error: known ? e.message : "Could not verify admin access." }, { status: known ? e.status : 500, headers: noStore });
  }
  const body = await req.json().catch(() => null);
  const checked = validateTaxSettingsInput(body);
  if (checked.error) return Response.json({ error: checked.error }, { status: 400, headers: noStore });
  try {
    const doc = {
      ...checked.doc,
      updatedAt: new Date().toISOString(),
      updatedBy: String(admin.email || admin.uid || "admin").slice(0, 120),
    };
    await saveTaxSettingsDoc(doc);
    return Response.json({ ok: true, ...view(doc) }, { headers: noStore });
  } catch (e) {
    console.error("[tax-settings] save failed:", e.message);
    return Response.json({ error: "Couldn't save the tax settings. Please try again." }, { status: 500, headers: noStore });
  }
}
