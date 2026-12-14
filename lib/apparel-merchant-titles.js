// Google Merchant titles and product types for apparel (safe for the browser: no server imports).
// Title formula: Custom/Personalized + product type & key search terms + brand & model + attributes, e.g.
//   "Custom Printed T-Shirt - Gildan 5000 Heavy Cotton T-Shirt, White - Personalized Logo Shirt"
// The product type is Google's category plus our own last level, e.g.
//   "Apparel & Accessories > Clothing > Shirts & Tops > Custom T-Shirts"

// [pattern tested on "product type + name", noun for the title, short noun, our product-type level]. First match wins.
const KINDS = [
  [/tank/i, "Tank Top", "Tank", "Custom Tank Tops"],
  [/long sleeve/i, "Long Sleeve T-Shirt", "Shirt", "Custom Long Sleeve T-Shirts"],
  [/hood/i, "Hoodie", "Hoodie", "Custom Hoodies"],
  [/quarter.?zip|1\/4.?zip/i, "Quarter-Zip Pullover", "Pullover", "Custom Quarter-Zips"],
  [/half.?zip/i, "Half-Zip Pullover", "Pullover", "Custom Quarter-Zips"],
  [/full.?zip/i, "Full-Zip Sweatshirt", "Sweatshirt", "Custom Zip Sweatshirts"],
  [/crew|sweatshirt|fleece/i, "Crewneck Sweatshirt", "Sweatshirt", "Custom Sweatshirts"],
  [/sweater/i, "Sweater", "Sweater", "Custom Sweaters"],
  [/polo/i, "Polo Shirt", "Polo", "Custom Polo Shirts"],
  [/jacket|coat|vest|outerwear/i, "Jacket", "Jacket", "Custom Jackets"],
  [/woven|dress shirt|button/i, "Button-Up Shirt", "Shirt", "Custom Button-Up Shirts"],
  [/t-?shirt|tee|short sleeve/i, "T-Shirt", "Shirt", "Custom T-Shirts"],
  [/hat|cap|beanie|headwear/i, "Hat", "Hat", "Custom Hats"],
  [/bag|tote|backpack/i, "Bag", "Bag", "Custom Bags"],
];

/** { noun, short, level } for a garment, from its product type and name. */
export function apparelKind(productType, name) {
  const find = (text) => KINDS.find(([re]) => re.test(text));
  // The category decides ("Jackets" stays a jacket even when its name says Full-Zip); the name only
  // splits a mixed category ("Quarter & Full-Zips") or fills in when there is no category match.
  const pt = String(productType || "").split(">").pop();
  let hit = /quarter\s*&\s*full/i.test(pt) ? find(String(name || "")) || find(pt) : find(pt) || find(String(name || ""));
  if (!hit) return { noun: "Apparel", short: "Apparel", level: "Custom Apparel" };
  const [, noun, short, level] = hit;
  return { noun, short, level };
}

/** Full product type: Google's category + our level. */
export function apparelProductType(googleCategory, kind) {
  return [googleCategory || "Apparel & Accessories > Clothing", kind.level].join(" > ");
}

/** Title within Google's 150 characters: the trailing "Personalized Logo …" goes first if it doesn't fit. */
export function apparelTitle({ embroideredOnly = false, kind, fullName, color }) {
  const head = `${embroideredOnly ? "Custom Embroidered" : "Custom Printed"} ${kind.noun} - ${fullName}${color ? `, ${color}` : ""}`;
  const full = `${head} - Personalized Logo ${kind.short}`;
  if (full.length <= 150) return full;
  return head.length <= 150 ? head : `${head.slice(0, 149).trimEnd()}…`;
}
