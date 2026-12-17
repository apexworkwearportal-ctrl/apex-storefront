// The picture a cart line shows (mini cart in the header, cart page).
//
// Apparel: the customer's design mockup (front) when there is one, else the garment colour's
// photo, else the product picture. Print: the product picture. Big data: URLs are never used (they
// don't belong in the saved cart), nor files a browser can't show as a picture (PDF, AI, EPS, PSD,
// TIFF artwork). null when the line has no picture at all (show the logo).

const NOT_A_PICTURE = /\.(pdf|ai|eps|psd|tiff?)(\?|#|$)/i;

const usable = (src) => typeof src === "string" && src.trim() !== "" && !src.startsWith("data:") && !NOT_A_PICTURE.test(src.trim());

export function cartItemImage(item) {
  if (!item || typeof item !== "object") return null;
  const color = item.color && typeof item.color === "object" ? item.color : null;
  // Older saved carts had their data: mockups swapped for the customer's first artwork file. That
  // is their logo, not a picture of the garment, so it only comes after the garment photos.
  const artworkUrls = new Set((Array.isArray(item.artworkFiles) ? item.artworkFiles : []).map((a) => a?.url).filter(Boolean));
  const firstSide = ["front", "back"].find((side) => usable(item.mockupSnapshots?.[side]) && !artworkUrls.has(item.mockupSnapshots[side]));
  const garmentPhotos = (Array.isArray(item.images) ? item.images : []).filter((src) => !artworkUrls.has(src));
  const candidates = [
    item.image,
    firstSide ? item.mockupSnapshots[firstSide] : null,
    ...garmentPhotos,
    color?.views?.front?.image,
    color?.views?.back?.image,
    color?.image,
    item.mockupUrl,
    item.thumbnail,
    ...artworkUrls,
  ];
  return candidates.find(usable) || null;
}
