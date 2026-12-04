import { getPricingContext, getProductModel, getRawGroups, getRollLabelModel } from "@/lib/sinalite-catalog";
import { getStartingPrice } from "@/lib/starting-prices";
import { buildOptionModel } from "@/lib/product-options";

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
      const rawGroups = await getRawGroups(id);
      return Response.json({ rawGroups, autoModel: buildOptionModel(rawGroups, {}) });
    }
    const model = await getProductModel(id);
    // Open on the cheapest combination: the one the "starting from" price was worked out from.
    try {
      const ctx = await getPricingContext(id);
      const auto = await getStartingPrice(id, ctx.product || {});
      if (auto?.kind === "sinalite" && auto.selection) applyCheapestDefaults(model, auto.selection);
    } catch (e) {
      console.warn("[options] starting-price defaults skipped:", e.message);
    }
    return Response.json(model);
  } catch (error) {
    console.error(`Failed to load options for product ${id}:`, error.message);
    return Response.json({ error: "Failed to load product specifications. Please try again." }, { status: 502 });
  }
}

/** Use the saved cheapest selection as the defaults, only where every option still exists. */
function applyCheapestDefaults(model, selection) {
  const ok = model.groups.every((g) => !g.options.length || g.options.some((o) => o.id === String(selection[g.key])));
  if (!ok) return;
  for (const g of model.groups) {
    if (!g.options.length) continue;
    g.defaultOptionId = String(selection[g.key]);
    model.defaultSelections[g.key] = g.defaultOptionId;
  }
}
