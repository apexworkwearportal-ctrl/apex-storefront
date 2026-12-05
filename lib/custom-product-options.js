// In-house ("custom") print products: option groups and price, shared by the product page (browser)
// and the starting-price job (server), so both always agree. Moved unchanged from
// app/products/[id]/page.js; the maths is lib/custom-print-pricing.js.
import { calculateCustomPrintPrice } from "@/lib/custom-print-pricing";
import { buildOptionModel } from "@/lib/product-options";

/** Settings as the product page has always read them from /api/custom-print-settings. */
export function normalizeCustomPrintSettings(data) {
  return {
    colorClickCharge: parseFloat(data?.colorClickCharge) || 0.08,
    grayscaleClickCharge: parseFloat(data?.grayscaleClickCharge) || 0.02,
    markupMultiplier: parseFloat(data?.markupMultiplier) || 2.0,
  };
}

/** Option groups for an in-house product (product doc fields, with the old defaults). */
export function buildCustomGroups(data) {
  const customGroups = {};

  // 1. Quantity Choices — use admin-configured presets if available, else defaults
  const qtyPresets = Array.isArray(data.quantityOptions) && data.quantityOptions.length > 0
    ? data.quantityOptions
    : [
        { id: "50", name: "50 Units", value: 50 },
        { id: "100", name: "100 Units", value: 100 },
        { id: "250", name: "250 Units", value: 250 },
        { id: "500", name: "500 Units", value: 500 },
        { id: "1000", name: "1,000 Units", value: 1000 },
        { id: "2500", name: "2,500 Units", value: 2500 },
        { id: "5000", name: "5,000 Units", value: 5000 },
      ];
  customGroups["Quantity"] = qtyPresets.map((q) => ({
    id: String(q.id || q.value),
    name: q.name || `${q.value} Units`,
    value: parseFloat(q.value) || 0,
  }));

  // 2. Size Choices (Customer sees only name, backend uses imposition and costPerM)
  const sizesList = Array.isArray(data.customPrintSizes) && data.customPrintSizes.length > 0
    ? data.customPrintSizes
    : [
        { id: "sz_1", name: '8.5" x 11"', imposition: 2, costPerM: 40.00 },
        { id: "sz_2", name: '11" x 17"', imposition: 1, costPerM: 75.00 },
        { id: "sz_3", name: '4" x 6"', imposition: 4, costPerM: 25.00 },
        { id: "sz_4", name: '5.5" x 8.5"', imposition: 4, costPerM: 35.00 },
      ];
  customGroups["Size"] = sizesList.map((s) => ({
    id: s.name,
    name: s.name,
    imposition: parseFloat(s.imposition) || 1,
    costPerM: parseFloat(s.costPerM) || 0,
  }));

  // 3. Sides or Pages Choices
  const isPagesType = data.sidesPagesType === "pages" ||
    (Array.isArray(data.sidesPagesOptions) && data.sidesPagesOptions.some((s) => (s.name || "").toLowerCase().includes("page")));
  const sidesGroupLabel = isPagesType ? "Pages" : "Sides";
  const sidesList = Array.isArray(data.sidesPagesOptions) && data.sidesPagesOptions.length > 0
    ? data.sidesPagesOptions
    : [
        { id: "1_sided", name: "1 Sided", value: 1 },
        { id: "2_sided", name: "2 Sided", value: 2 },
      ];
  customGroups[sidesGroupLabel] = sidesList.map((s) => ({
    id: s.name,
    name: s.name,
    value: parseFloat(s.value) || 1,
  }));

  // When product is configured with Pages, ask the customer if they want a separate cover
  if (isPagesType) {
    const adminCoverOptions = Array.isArray(data.coverPaperOptions) && data.coverPaperOptions.length > 0
      ? data.coverPaperOptions
      : [{ id: "cov_1", name: "100lb Gloss Cover", imposition: 1, costPerM: 125.25 }];
    customGroups["Cover"] = [
      { id: "self_cover", name: "Self-Cover (Same paper as inside)", isSelfCover: true },
      ...adminCoverOptions.map((cov) => ({
        id: cov.id || cov.name,
        name: cov.name,
        imposition: parseFloat(cov.imposition) || 1,
        costPerM: parseFloat(cov.costPerM) || 0,
        isSeparateCover: true,
      })),
    ];
  }

  // 4. Print Mode Choices
  const modesList = Array.isArray(data.printModeOptions) && data.printModeOptions.length > 0
    ? data.printModeOptions
    : [
        { id: "color", name: "Colour", type: "color" },
        { id: "bw", name: "Black & White (Grayscale)", type: "bw" },
      ];
  customGroups["Print Mode"] = modesList.map((m) => ({
    id: m.name,
    name: m.name,
    type: m.type || "color",
  }));

  // 5. Additional custom option groups (e.g. Finishing, Coating)
  (data.options || []).forEach((group) => {
    if (group.name && group.choices?.length > 0) {
      customGroups[group.name] = group.choices.map((choice) => ({
        id: `${group.name}:${choice.name}`,
        name: choice.name,
        priceUpcharge: parseFloat(choice.priceUpcharge || 0),
      }));
    }
  });
  return customGroups;
}

/** Option model (same components as SinaLite products; admin overrides apply). */
export function buildCustomModel(data) {
  return buildOptionModel(buildCustomGroups(data), { groups: { ...(data.optionOverrides?.groups || {}) } });
}

const QTY_KEYS = ["Quantity", "quantity", "Qty"];
const SIZE_KEYS = ["Size", "size"];
const SIDES_KEYS = ["Sides / Pages", "Pages", "Sides", "sides", "pages"];
const COVER_KEYS = ["Cover Style", "Cover", "coverStyle"];
const MODE_KEYS = ["Print Mode", "printMode", "Mode"];
const BUILT_IN = [...QTY_KEYS, ...SIZE_KEYS, ...SIDES_KEYS, ...COVER_KEYS, ...MODE_KEYS];
const firstOf = (obj, keys) => keys.map((k) => obj[k]).find((v) => v !== undefined);

/** Price of one selection: { price, unitPrice, quantity, breakdown } or null. */
export function computeCustomPrice(product, optionGroups, selectedOptions, settings) {
  if (!product?.isCustom) return null;

  const selectedQtyId = firstOf(selectedOptions, QTY_KEYS);
  const qtyOpt = (firstOf(optionGroups, QTY_KEYS) || []).find((o) => o.id === selectedQtyId);
  const quantity = qtyOpt?.value || parseInt(selectedQtyId, 10) || 500;

  const selectedSizeId = firstOf(selectedOptions, SIZE_KEYS);
  const sizeOpt = (firstOf(optionGroups, SIZE_KEYS) || []).find((o) => o.id === selectedSizeId);

  const selectedSidesId = firstOf(selectedOptions, SIDES_KEYS);
  const sidesOpt = (firstOf(optionGroups, SIDES_KEYS) || []).find((o) => o.id === selectedSidesId);

  // Cover style (Self-Cover vs Separate Cover for booklet/multipage items)
  const selectedCoverId = firstOf(selectedOptions, COVER_KEYS);
  const coverChoices = optionGroups["Cover"] || optionGroups["Cover Style"] || [];
  const selectedCoverChoice = coverChoices.find((c) => c.id === selectedCoverId);
  const hasSeparateCover = selectedCoverChoice
    ? !selectedCoverChoice.isSelfCover && selectedCoverChoice.id !== "self_cover"
    : Boolean(selectedCoverId && selectedCoverId !== "self_cover" && !String(selectedCoverId).toLowerCase().includes("self"));
  const coverPaper = hasSeparateCover ? selectedCoverChoice : null;

  const selectedModeId = firstOf(selectedOptions, MODE_KEYS);
  const modeOpt = (firstOf(optionGroups, MODE_KEYS) || []).find((o) => o.id === selectedModeId);

  // Additional options upcharges (if any)
  let additionalUpcharges = 0;
  Object.entries(selectedOptions).forEach(([groupName, selectedId]) => {
    if (BUILT_IN.includes(groupName)) return;
    const choice = (optionGroups[groupName] || []).find((c) => c.id === selectedId);
    if (choice) additionalUpcharges += parseFloat(choice.priceUpcharge || 0);
  });

  const basePrice = parseFloat(product.basePrice !== undefined ? product.basePrice : (product.pricing?.startingPrice || 0));
  const isPagesType = product?.sidesPagesType === "pages" ||
    (sidesOpt && (sidesOpt.type === "pages" || (sidesOpt.name || "").toLowerCase().includes("page")));

  const result = calculateCustomPrintPrice({
    quantity,
    size: sizeOpt,
    sidesPages: sidesOpt,
    sidesPagesType: isPagesType ? "pages" : "sides",
    hasSeparateCover,
    coverPaper,
    printMode: modeOpt,
    basePrice,
    settings,
    additionalUpcharges,
  });
  return { price: result.finalPrice, unitPrice: result.unitPrice, quantity, breakdown: result };
}

const MAX_COMBINATIONS = 200000; // about 0.1 s of local maths at most

/**
 * Cheapest selection of an in-house product (all local maths, no network).
 * Returns { selection, price, quantity, labels, specs } or null.
 */
export function cheapestCustomSelection(product, settings, model = buildCustomModel(product)) {
  const groups = model.groups.filter((g) => g.options.length);
  const total = groups.reduce((n, g) => n * g.options.length, 1);
  if (!groups.length || total > MAX_COMBINATIONS) return null;
  let best = null;
  const walk = (i, sel) => {
    if (i === groups.length) {
      const r = computeCustomPrice(product, model.optionGroups, sel, settings);
      // Lower price wins; on a tie the first (supplier/admin order) is kept.
      if (r && r.price > 0 && (!best || r.price < best.price - 0.0001)) best = { ...r, selection: { ...sel } };
      return;
    }
    for (const o of groups[i].options) {
      if (String(o.id).toLowerCase() === "custom") continue; // typed-in quantity
      sel[groups[i].key] = o.id;
      walk(i + 1, sel);
    }
    delete sel[groups[i].key];
  };
  walk(0, {});
  if (!best) return null;
  const labels = {};
  const specs = [];
  for (const g of groups) {
    const o = g.options.find((x) => x.id === best.selection[g.key]);
    const name = (x) => x.label || x.name;
    if (o) labels[g.label || g.key] = name(o);
    specs.push({ kind: g.kind, label: g.label || g.key, count: g.options.length, first: name(g.options[0]), last: name(g.options[g.options.length - 1]), picked: o ? name(o) : "", choices: g.options.length <= 8 ? g.options.map(name) : [] });
  }
  return { selection: best.selection, price: best.price, quantity: best.quantity, labels, specs };
}
