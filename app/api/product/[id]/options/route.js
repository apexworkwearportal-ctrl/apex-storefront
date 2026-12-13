import { getRawGroups, getRollLabelModel } from "@/lib/sinalite-catalog";
import { buildOptionModel } from "@/lib/product-options";
import { productOptionModel } from "@/lib/product-page-config";
import { requireAdmin } from "@/lib/admin-auth";

// Returns the customer-facing option model for a SinaLite product.
// `optionGroups` / `defaultSelections` keep their previous shape (every group, including
// hidden single-choice ones, so pricing and the cart always receive every option id);
// `groups` adds display info: label, kind, cards/dropdown, visible, recommended.
//
// `?raw=1` (used by the admin overrides editor) returns the supplier groups and the
// automatic model *before* admin overrides, so hidden options can still be edited.
export async function GET(req, { params }) {
  const { id } = await params;
  if (!id) {
    return Response.json({ error: "Missing product ID" }, { status: 400 });
  }

  try {
    // Roll labels (typed-in width/height, different SinaLite format): see lib/roll-labels.js.
    const rollLabel = await getRollLabelModel(id);
    if (rollLabel) {
      return Response.json({ kind: "roll-label", rollLabel, optionGroups: {}, groups: [], defaultSelections: rollLabel.defaults, rawGroups: {}, autoModel: { groups: [], optionGroups: {}, defaultSelections: {} } });
    }
    if (new URL(req.url).searchParams.get("raw") === "1") {
      const authError = await requireAdmin(req);
      if (authError) return authError;
      const rawGroups = await getRawGroups(id);
      return Response.json({ rawGroups, autoModel: buildOptionModel(rawGroups, {}) });
    }
    // Opens on the cheapest combination: the one the "starting from" price was worked out from.
    const model = await productOptionModel(id);
    return Response.json(model);
  } catch (error) {
    console.error(`Failed to load options for product ${id}:`, error.message);
    return Response.json({ error: "Failed to load product specifications. Please try again." }, { status: 502 });
  }
}

