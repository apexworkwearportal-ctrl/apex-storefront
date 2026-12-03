// The hero image a product card / search result should show.
// Admin-created products store their gallery in `images` (first = hero); imported and
// SinaLite products may also carry `image` / `imageUrl`; apparel falls back to the
// front garment view or the first colour's front photo.

const pick = (v) => {
  if (!v) return "";
  if (typeof v === "string") return v.trim();
  if (typeof v === "object") return String(v.url || v.src || v.image || "").trim();
  return "";
};

export function getProductImage(product, fallback = "") {
  if (!product) return fallback;
  const firstColour = Array.isArray(product.colors) ? product.colors.find((c) => c?.views?.front?.image) : null;
  const candidates = [
    Array.isArray(product.images) ? product.images[0] : null,
    product.heroImage,
    product.image,
    product.storefrontImage,
    product.imageUrl,
    product.thumbnail,
    product.garmentViews?.front?.image,
    product.apparelViews?.front?.image,
    firstColour?.views?.front?.image,
  ];
  for (const c of candidates) {
    const url = pick(c);
    if (url) return url;
  }
  return fallback;
}
