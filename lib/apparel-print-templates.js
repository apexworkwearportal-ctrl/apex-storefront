// Print areas for S&S products without per-product calibration.
//
// S&S photographs every garment of a type the same way (1000×1250 flat shots), so one
// calibration per garment type fits every product of that type. A template is the same
// calibration object the High-Precision Setup saves (components/AdminGarmentCalibration.js):
// garment width in inches across the photo, collar point and printable box as percentages.
//
// Each product is then scaled by its own S&S size chart: if a template was set up on a
// 20" chest tee and a product's chest is 22", the photo shows 10% more inches, so logos
// render 10% smaller and the box's inch labels grow 10%. Admins can adjust any template in
// S&S Catalog → Print areas, or override a single product.

export const PRINT_TEMPLATE_GROUPS = [
  { key: "tees", label: "T-Shirts, Polos, Crewnecks & Shirts", sample: { front: "https://cdn.ssactivewear.com/Images/Color/16787_f_fl.jpg", back: "https://cdn.ssactivewear.com/Images/Color/16787_b_fl.jpg", chestIn: 20, name: "Gildan 5000 (Black, M)" } },
  { key: "hoodies", label: "Hoodies", sample: { front: "https://cdn.ssactivewear.com/Images/Color/19728_f_fl.jpg", back: "https://cdn.ssactivewear.com/Images/Color/19728_b_fl.jpg", chestIn: 22, name: "Gildan 18500 (Black, M)" } },
  { key: "outerwear", label: "Jackets, Vests & Outerwear", sample: null },
  { key: "headwear", label: "Caps & Headwear", sample: { front: "https://cdn.ssactivewear.com/Images/Color/51140_f_fl.jpg", back: "https://cdn.ssactivewear.com/Images/Color/51140_b_fl.jpg", chestIn: null, name: "Richardson 112 (Black)" } },
  { key: "bags", label: "Bags", sample: null },
  { key: "bottoms", label: "Pants & Shorts", sample: null },
  { key: "accessories", label: "Aprons & Accessories", sample: null },
];

/** Which template a category path uses. */
export function printTemplateKeyFor(path) {
  const top = path?.top;
  const sub = path?.sub;
  const leaf = path?.leaf;
  if (sub === "sweatshirts-fleece" && (leaf === "hooded" || leaf === "fleece-zips")) return "hoodies";
  if (top === "outerwear") return "outerwear";
  if (top === "headwear") return "headwear";
  if (top === "accessories") return sub === "bags" ? "bags" : "accessories";
  if (top === "bottoms") return "bottoms";
  return "tees";
}

const r1 = (n) => Math.round(n * 10) / 10;

// Build a calibration object in the AdminGarmentCalibration format.
//   widthIn: inches across the full photo width; chest: [left%, right%, y%] of the chest line
//   anchor: collar point (%); box: printable area (%), boxIn: its real-world size label
function cal({ widthIn, aspect = 1.25, chest = null, chestIn = null, anchor, box, boxIn, calSize = "M" }) {
  const line = chest
    ? { lineStart: { x: chest[0], y: chest[2] }, lineEnd: { x: chest[1], y: chest[2] }, referenceInches: chestIn, refKind: "chest" }
    : { lineStart: { x: 5, y: 50 }, lineEnd: { x: 95, y: 50 }, referenceInches: r1(widthIn * 0.9), refKind: "fullWidth" };
  return {
    isCalibrated: true,
    isTemplate: true,
    garmentWidthIn: widthIn,
    garmentHeightIn: r1(widthIn * aspect),
    calSize,
    ...line,
    anchor,
    anchorX: anchor.x / 100,
    anchorY: anchor.y / 100,
    hasPrintArea: true,
    printArea: { x: box.x, y: box.y, width: box.w, height: box.h, widthIn: boxIn[0], heightIn: boxIn[1] },
    hasMaxLogoSize: false,
    maxLogoSizeIn: null,
  };
}

// Measured on S&S photos (see the samples above). S&S flat shots are drawn a little taller
// than life, so logos are scaled by chest width and box labels use the size chart.
export const BUILT_IN_PRINT_TEMPLATES = {
  tees: {
    sampleChestIn: 20,
    front: cal({ widthIn: 38.5, chest: [24, 76, 46], chestIn: 20, anchor: { x: 50, y: 12.5 }, box: { x: 31.8, y: 19.5, w: 36.4, h: 45 }, boxIn: [14, 16] }),
    back: cal({ widthIn: 41.7, chest: [26, 74, 46], chestIn: 20, anchor: { x: 50, y: 9 }, box: { x: 33.2, y: 13.2, w: 33.6, h: 45 }, boxIn: [14, 16] }),
  },
  hoodies: {
    sampleChestIn: 22,
    front: cal({ widthIn: 40, chest: [22.5, 77.5, 40], chestIn: 22, anchor: { x: 50, y: 24 }, box: { x: 33.8, y: 30, w: 32.5, h: 34 }, boxIn: [13, 12] }),
    back: cal({ widthIn: 40, chest: [22.5, 77.5, 40], chestIn: 22, anchor: { x: 50, y: 22 }, box: { x: 33.8, y: 34, w: 32.5, h: 42 }, boxIn: [13, 15] }),
  },
  outerwear: {
    sampleChestIn: 23,
    front: cal({ widthIn: 42, chest: [22.6, 77.4, 42], chestIn: 23, anchor: { x: 50, y: 13 }, box: { x: 31, y: 19.5, w: 38, h: 22 }, boxIn: [16, 8] }),
    back: cal({ widthIn: 42, chest: [22.6, 77.4, 42], chestIn: 23, anchor: { x: 50, y: 10 }, box: { x: 33.3, y: 15, w: 33.3, h: 42 }, boxIn: [14, 15] }),
  },
  headwear: {
    sampleChestIn: null,
    front: cal({ widthIn: 11, anchor: { x: 50, y: 30 }, box: { x: 32, y: 32, w: 36, h: 18 }, boxIn: [4, 2.5] }),
    back: cal({ widthIn: 11, anchor: { x: 50, y: 40 }, box: { x: 38, y: 46, w: 24, h: 13 }, boxIn: [2.5, 1.75] }),
  },
  bags: {
    sampleChestIn: null,
    front: cal({ widthIn: 20, anchor: { x: 50, y: 25 }, box: { x: 25, y: 30, w: 50, h: 50 }, boxIn: [10, 12.5] }),
    back: cal({ widthIn: 20, anchor: { x: 50, y: 25 }, box: { x: 25, y: 30, w: 50, h: 50 }, boxIn: [10, 12.5] }),
  },
  bottoms: {
    sampleChestIn: null,
    front: cal({ widthIn: 30, anchor: { x: 50, y: 10 }, box: { x: 22, y: 25, w: 20, h: 12 }, boxIn: [6, 4.5] }),
    back: cal({ widthIn: 30, anchor: { x: 50, y: 10 }, box: { x: 22, y: 25, w: 20, h: 12 }, boxIn: [6, 4.5] }),
  },
  accessories: {
    sampleChestIn: null,
    front: cal({ widthIn: 30, anchor: { x: 50, y: 20 }, box: { x: 25, y: 28, w: 50, h: 40 }, boxIn: [15, 15] }),
    back: cal({ widthIn: 30, anchor: { x: 50, y: 20 }, box: { x: 25, y: 28, w: 50, h: 40 }, boxIn: [15, 15] }),
  },
};

/** Template for a key: the admin's saved version (settings.printTemplates) or the built-in one. */
export function getPrintTemplate(key, savedTemplates = {}) {
  const builtIn = BUILT_IN_PRINT_TEMPLATES[key] || BUILT_IN_PRINT_TEMPLATES.tees;
  const saved = savedTemplates?.[key];
  return {
    sampleChestIn: saved?.sampleChestIn ?? builtIn.sampleChestIn,
    front: saved?.front?.isCalibrated ? saved.front : builtIn.front,
    back: saved?.back?.isCalibrated ? saved.back : builtIn.back,
    isCustom: Boolean(saved?.front?.isCalibrated || saved?.back?.isCalibrated),
  };
}

// "34 1/2" -> 34.5, "22" -> 22
export function parseInches(value) {
  const m = String(value ?? "").trim().match(/^(\d+(?:\.\d+)?)(?:\s+(\d+)\/(\d+))?/);
  if (!m) return null;
  const n = parseFloat(m[1]) + (m[2] ? parseInt(m[2], 10) / parseInt(m[3], 10) : 0);
  return Number.isFinite(n) && n > 0 ? n : null;
}

/** Chest width (laid flat) for a size from an S&S size chart ({columns, tableData}). */
export function chestFromSizeChart(sizeChart, size = "M") {
  const rows = sizeChart?.tableData;
  if (!Array.isArray(rows) || !rows.length) return null;
  const col = (sizeChart.columns || []).find((c) => /chest/i.test(c) && !/tolerance/i.test(c));
  if (!col) return null;
  const row = rows.find((r) => String(r.size).toUpperCase() === String(size).toUpperCase())
    || rows[Math.floor(rows.length / 2)];
  const value = parseInches(row?.[col]);
  // "1/2 chest" charts are already laid flat; full-circumference charts are halved.
  if (value && /circumference|around/i.test(col)) return value / 2;
  return value;
}

/** Scale a template calibration to a product whose chest differs from the template's sample. */
export function scaleCalibration(calibration, ratio) {
  if (!calibration) return null;
  const r = Number.isFinite(ratio) && ratio > 0.6 && ratio < 1.6 ? ratio : 1;
  if (r === 1) return calibration;
  return {
    ...calibration,
    garmentWidthIn: r1(calibration.garmentWidthIn * r),
    garmentHeightIn: r1((calibration.garmentHeightIn || calibration.garmentWidthIn * 1.25) * r),
    referenceInches: calibration.referenceInches ? r1(calibration.referenceInches * r) : calibration.referenceInches,
    printArea: calibration.printArea
      ? { ...calibration.printArea, widthIn: r1(calibration.printArea.widthIn * r), heightIn: r1(calibration.printArea.heightIn * r) }
      : calibration.printArea,
  };
}

/**
 * Calibrations for a product's front and back views.
 *   overrides: product.printOverrides ({front, back} calibrations set for this product only)
 */
export function resolveProductPrintCalibration({ path, sizeChart, savedTemplates, overrides }) {
  const key = printTemplateKeyFor(path);
  const template = getPrintTemplate(key, savedTemplates);
  const chest = chestFromSizeChart(sizeChart, template.front?.calSize || "M");
  const ratio = chest && template.sampleChestIn ? chest / template.sampleChestIn : 1;
  return {
    key,
    front: overrides?.front?.isCalibrated ? overrides.front : scaleCalibration(template.front, ratio),
    back: overrides?.back?.isCalibrated ? overrides.back : scaleCalibration(template.back, ratio),
  };
}

// Keep only known calibration fields with sane numbers (admin input is still checked).
const num = (v, min, max) => {
  const n = Number(v);
  return Number.isFinite(n) ? Math.min(Math.max(n, min), max) : null;
};
const pt = (p) => (p && num(p.x, 0, 100) !== null && num(p.y, 0, 100) !== null ? { x: num(p.x, 0, 100), y: num(p.y, 0, 100) } : null);

export function sanitizeCalibration(c) {
  if (!c || c.isCalibrated !== true) return null;
  const garmentWidthIn = num(c.garmentWidthIn, 2, 120);
  if (!garmentWidthIn) return null;
  const anchor = pt(c.anchor) || { x: 50, y: 15 };
  const pa = c.printArea;
  const printArea = c.hasPrintArea && pa ? {
    x: num(pa.x, 0, 100) ?? 25, y: num(pa.y, 0, 100) ?? 20,
    width: num(pa.width, 1, 100) ?? 50, height: num(pa.height, 1, 100) ?? 50,
    widthIn: num(pa.widthIn, 0.5, 60) ?? 12, heightIn: num(pa.heightIn, 0.5, 60) ?? 14,
  } : null;
  const maxLogo = c.hasMaxLogoSize ? num(c.maxLogoSizeIn, 0.5, 40) : null;
  return {
    isCalibrated: true,
    garmentWidthIn,
    garmentHeightIn: num(c.garmentHeightIn, 2, 160) ?? r1(garmentWidthIn * 1.25),
    referenceInches: num(c.referenceInches, 0.5, 120),
    refKind: ["chest", "length", "shoulder", "fullWidth", "custom"].includes(c.refKind) ? c.refKind : "chest",
    calSize: String(c.calSize || "M").slice(0, 8),
    lineStart: pt(c.lineStart),
    lineEnd: pt(c.lineEnd),
    anchor,
    anchorX: anchor.x / 100,
    anchorY: anchor.y / 100,
    hasPrintArea: Boolean(printArea),
    printArea,
    hasMaxLogoSize: Boolean(maxLogo),
    maxLogoSizeIn: maxLogo,
    maxLogoWidthIn: maxLogo,
    maxLogoHeightIn: maxLogo,
    calibratedAt: new Date().toISOString(),
  };
}
