// SEO and Google Merchant Center text for apparel products (no AI needed: built from the
// product's own data). S&S products get generated titles and descriptions on import; an admin
// can override any field in S&S Catalog → Added products. Existing Apparel Catalog products
// use their own name / description with the same metadata rules.
import { apparelCategoryPaths, googleCategoryFor, taxonomyCategoryName, taxonomyLabel } from "@/lib/apparel-taxonomy";

export const SITE_NAME = "Apex Workwear";
export const SITE_URL = "https://www.apexworkwear.ca"; // live host (apexworkwear.ca redirects here)

const clean = (s) => String(s || "")
  .replace(/[™®©]/g, "")
  .replace(/&trade;|&reg;|&copy;/gi, "")
  .replace(/\s+/g, " ")
  .trim();

function clip(text, max) {
  const t = clean(text);
  if (t.length <= max) return t;
  const cut = t.slice(0, max - 1);
  const at = cut.lastIndexOf(" ");
  return `${(at > max * 0.6 ? cut.slice(0, at) : cut).replace(/[\s,.;:–-]+$/, "")}…`;
}

function fitSentences(sentences, max) {
  let out = "";
  for (const s of sentences.map(clean).filter(Boolean)) {
    const next = out ? `${out} ${s}` : s;
    if (next.length > max) break;
    out = next;
  }
  return out || clip(sentences[0], max);
}

function sizeRange(sizes) {
  const names = (sizes || []).map((s) => (typeof s === "string" ? s : s?.name)).filter(Boolean);
  if (!names.length) return "";
  if (names.length === 1) return names[0];
  return `${names[0]}–${names[names.length - 1]}`;
}

// Short noun for copy: "T-Shirt", "Hoodie", "Polo", "Cap"...
function productNoun(title, path) {
  const t = clean(title).toLowerCase();
  if (/hood/.test(t)) return "hoodie";
  if (/crew.*sweat|sweatshirt/.test(t)) return "sweatshirt";
  if (/polo/.test(t)) return "polo";
  if (/quarter-zip|1\/4/.test(t)) return "quarter-zip";
  if (/vest/.test(t)) return "vest";
  if (/jacket|shell|parka|coat/.test(t)) return "jacket";
  if (/tank/.test(t)) return "tank top";
  if (/beanie/.test(t)) return "beanie";
  if (/cap|hat|trucker|snapback/.test(t)) return "cap";
  if (/tote|bag|backpack|duffel/.test(t)) return "bag";
  if (/pant|jogger|short/.test(t)) return t.match(/pants|joggers|shorts/)?.[0] || "pants";
  if (/shirt/.test(t) && !/t-shirt|tee/.test(t)) return "shirt";
  if (/t-shirt|tee/.test(t)) return "t-shirt";
  const name = taxonomyCategoryName(path);
  return name ? name.toLowerCase().replace(/s$/, "") : "garment";
}

function decorationPhrase(isEmbroidery, noun, printedOnly = false) {
  if (isEmbroidery) return "embroidered with your logo";
  if (printedOnly) return "printed with your logo";
  if (/cap|beanie/.test(noun)) return "embroidered or printed with your logo";
  return "printed or embroidered with your logo";
}

/** Plain-text facts from an S&S feature list: fabric line etc. */
function featureLines(longText) {
  return String(longText || "").split("\n").map((l) => l.replace(/^•\s*/, "").trim()).filter(Boolean);
}

/**
 * Generated SEO copy for an S&S product (stored product, before admin overrides).
 * Returns { seoTitle, metaDescription, shortDescription, longDescription, merchantTitle }.
 */
export function generateSsSeo(p) {
  const brand = clean(p.brandName);
  const style = clean(p.styleName);
  const title = clean(p.title) || clean(p.name);
  const path = apparelCategoryPaths(p)[0] || null;
  const noun = productNoun(title, path);
  // Methods offered (resolved by the caller from product / category ticks; default all three).
  const methods = Array.isArray(p.resolvedMethods) && p.resolvedMethods.length ? p.resolvedMethods : ["dtf", "screen", "embroidery"];
  const isEmbroidery = methods.length === 1 && methods[0] === "embroidery";
  const printedOnly = !methods.includes("embroidery");
  const methodNames = { dtf: "DTF printing", screen: "screen printing", embroidery: "embroidery" };
  const methodText = methods.map((m) => methodNames[m]);
  const methodSentence = methodText.length > 1 ? `${methodText.slice(0, -1).join(", ")} or ${methodText.at(-1)}` : methodText[0];
  const colors = (p.colors || []).length;
  const sizes = sizeRange(p.sizes);
  const moq = parseInt(p.minimumOrderQuantity, 10) || 1;
  const moqText = moq > 1 ? `Minimum ${moq} pieces, with lower prices per piece as your quantity grows.` : "Order from a single piece, with lower prices per piece as your quantity grows.";
  const fullName = [brand, style, title].filter(Boolean).join(" ");
  const features = featureLines(p.ssFeatures || p.longDescription);
  const fabric = features.find((l) => /cotton|polyester|nylon|spandex|fleece|oz|blend|rayon|acrylic/i.test(l)) || "";

  // <title>: keyword first, brand last; ~60 characters is what Google shows.
  const base = `Custom ${fullName}`;
  const seoTitle = `${base} | ${SITE_NAME}`.length <= 65 ? `${base} | ${SITE_NAME}` : clip(base, 65);

  // Whole sentences only, as many as fit in 160 characters (Google's snippet length).
  const metaDescription = fitSentences([
    `Custom ${fullName} ${decorationPhrase(isEmbroidery, noun, printedOnly)}.`,
    `${colors > 1 ? `${colors} colours` : "Classic colour"}${sizes ? `, sizes ${sizes}` : ""}.`,
    moq > 1 ? "Live design preview and bulk pricing." : "No minimum, live design preview and bulk pricing.",
    "Decorated in Canada.",
  ], 160);

  const shortDescription = clip(
    `The ${fullName}${fabric ? ` (${fabric.replace(/\.$/, "")})` : ""}, ${decorationPhrase(isEmbroidery, noun, printedOnly)} for your team, business or event.`,
    240,
  );

  const intro = `Put your brand on the ${fullName}. ${fabric ? `${fabric.replace(/\.$/, "")}. ` : ""}Upload your logo, place it on the front, back or both, and see a true-to-scale preview before you order. ${moqText}`;
  const featureBlock = features.length ? `Features\n${features.map((l) => `• ${l}`).join("\n")}` : "";
  const colourNames = (p.colors || []).map((c) => c.name).slice(0, 12);
  const availability = [
    colors ? `Available in ${colors} colour${colors === 1 ? "" : "s"}${colourNames.length ? ` including ${colourNames.slice(0, 8).join(", ")}${colors > 8 ? " and more" : ""}` : ""}.` : "",
    sizes ? `Sizes ${sizes}.` : "",
  ].filter(Boolean).join(" ");
  const decoration = `Decoration\n${methodSentence.charAt(0).toUpperCase() + methodSentence.slice(1)} with your logo, text or artwork${methods.includes("dtf") && methods.length > 1 ? " (DTF from a single piece; screen printing and embroidery for larger runs, with a one-time setup fee)" : methods.includes("dtf") ? "" : ", with a one-time setup fee"}. Every order is decorated by Apex Workwear in Mississauga, Ontario and shipped across Canada.`;
  const longDescription = [intro, featureBlock, availability, decoration].filter(Boolean).join("\n\n");

  // Merchant Center: brand + product type + key attributes, up to 150 characters.
  const merchantTitle = clip(`${fullName} - Custom ${isEmbroidery ? "Embroidered" : printedOnly ? "Printed" : "Printed or Embroidered"} with Your Logo`, 150);

  return { seoTitle, metaDescription, shortDescription, longDescription, merchantTitle };
}

/** Effective SEO fields: admin overrides (p.seo) over generated values. */
export function ssSeoFields(p) {
  const generated = generateSsSeo(p);
  const o = p.seo || {};
  const pick = (k) => (typeof o[k] === "string" && o[k].trim() ? o[k].trim() : generated[k]);
  return {
    seoTitle: pick("seoTitle"),
    metaDescription: pick("metaDescription"),
    shortDescription: pick("shortDescription"),
    longDescription: pick("longDescription"),
    merchantTitle: pick("merchantTitle"),
  };
}

/** Metadata for any apparel product page (S&S public product or Apparel Catalog product). */
export function apparelPageSeo(product) {
  const name = clean(product?.name) || "Custom Apparel";
  const title = product?.seoTitle || `Custom ${name} | ${SITE_NAME}`;
  const description = clip(
    product?.metaDescription || product?.shortDescription || product?.description
      || `Custom ${name} printed or embroidered with your logo. Live design preview and bulk pricing from ${SITE_NAME}.`,
    160,
  );
  return { title: clip(title, 70), description };
}

/** Google product category, gender and age group for structured data and the feed. */
export function merchantAttributes(product) {
  const path = apparelCategoryPaths(product)[0] || null;
  const audience = product?.audience || [];
  const ageGroup = audience.includes("Infants") ? "infant"
    : audience.includes("Toddlers") ? "toddler"
    : audience.includes("Youth") && !audience.includes("Mens & Unisex") ? "kids"
    : "adult";
  const gender = audience.includes("Womens") && !audience.includes("Mens & Unisex") ? "female"
    : /\bwomen'?s|ladies\b/i.test(product?.name || "") ? "female"
    : "unisex";
  return {
    googleProductCategory: googleCategoryFor(path),
    productType: path ? `Custom Apparel > ${taxonomyLabel(path).split(" › ").join(" > ")}` : "Custom Apparel",
    ageGroup,
    gender,
  };
}
