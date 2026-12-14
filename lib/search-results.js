// How one search result shows in the header dropdown. Safe for the browser.
// When the search names one of an apparel product's colours ("white hoodie"), that colour's photo
// leads the result and the link opens the product in that colour.
import { searchedColor } from "@/lib/catalog-search";
import { getProductImage } from "@/lib/product-image";

export function searchResultView(product, query, categories = []) {
  const color = product.isApparel ? searchedColor(product, query) : null;
  const href = product.isApparel
    ? `/apparel/${product.id}${color ? `?color=${encodeURIComponent(color.name)}` : ""}`
    : `/products/${product.id}`;
  const title = product.isApparel
    ? [product.brand, product.sku, product.name].filter(Boolean).join(" ")
    : product.name;
  let category;
  if (product.isApparel) category = product.categoryLabel || "Custom Apparel";
  else {
    const cat = categories.find((c) => c.id === product.categoryId || c.id === product.categoryOverride || c.id === product.category);
    category = cat?.name || product.categoryName || "Print";
  }
  return {
    href,
    title,
    category,
    colorName: color?.name || "",
    image: color?.image || getProductImage(product, "/Apex-Workwear-Logo-Horizontal.webp"),
  };
}
