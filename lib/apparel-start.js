// What the apparel designer (components/ApparelVisualCustomizer.js) starts with, shared with the
// server so it can price that same starting order for the first page load (lib/seo-server.js):
// the price area then arrives with its final numbers and nothing moves when the live quote lands.
// Pure: browser, server and node --test.
import { sortSizes } from "./size-order.js";

/**
 * Starting quantities: the first size gets half the minimum (all of it when the colour has one
 * size), the second the other half, the rest 0. Only sizes the colour is made in (S&S).
 * sizes: the product's sizes in display order; color: the chosen colour; moq: the minimum.
 */
export function defaultSizeQuantities({ sizes, color, moq, isSs }) {
  const inColor = (name) => !isSs || !Array.isArray(color?.availableSizes) || color.availableSizes.includes(name);
  const list = (Array.isArray(sizes) ? sizes : []).filter((s) => inColor(s?.name));
  const out = {};
  list.forEach((s, idx) => {
    if (idx === 0) out[s.name] = list.length === 1 ? moq : Math.ceil(moq / 2);
    else if (idx === 1) out[s.name] = Math.floor(moq / 2);
    else out[s.name] = 0;
  });
  return out;
}

/** The S&S quote request body, as the exact string the designer sends (it is also the quote's key). */
export function ssQuoteBodyString({ productId, colorName, sizeQuantities, logos = [], method, inkColors = 1 }) {
  const sizes = Object.fromEntries(Object.entries(sizeQuantities || {}).filter(([, q]) => (parseInt(q) || 0) > 0));
  return JSON.stringify({
    productId,
    colorName,
    sizeQuantities: sizes,
    logos,
    method,
    ...(method === "screen" ? { inkColors } : {}),
  });
}

/**
 * The designer's opening S&S order for a product (no ?color, ?method or cart edit): first method,
 * first colour, the default quantities, no logo yet. → the quote body string, or "" when it can't
 * be worked out (not an S&S product, no colours or sizes).
 */
export function ssStartQuoteBody(product) {
  if (!product || product.source !== "ss") return "";
  const colors = Array.isArray(product.colors) ? product.colors : [];
  const sizes = Array.isArray(product.sizes) && product.sizes.length ? sortSizes(product.sizes) : [];
  if (!colors.length || !sizes.length) return "";
  const methods = Array.isArray(product.decorationMethods) && product.decorationMethods.length ? product.decorationMethods : ["dtf"];
  const method = methods[0];
  const moq = Math.max(1, parseInt(product.decorationRules?.[method]?.minQty || product.minimumOrderQuantity || 1));
  const color = colors[0];
  return ssQuoteBodyString({
    productId: product.id,
    colorName: color?.name,
    sizeQuantities: defaultSizeQuantities({ sizes, color, moq, isSs: true }),
    logos: [],
    method,
    inkColors: 1,
  });
}
