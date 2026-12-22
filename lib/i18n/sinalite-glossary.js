// Display-only French (Québécois) for generic print option words: SinaLite option groups and values,
// the cleaned labels from lib/product-options.js / lib/roll-labels.js and the in-house option names
// from lib/custom-product-options.js.
//
// Rules:
//  - Translate only at render time. The option model, cart lines (optionSummary), orders and anything
//    sent to SinaLite keep the English values.
//  - Unknown text (stock names such as "14pt Profit Maximizer", sizes, quantities) is returned as is.
//  - English (any lang other than fr-CA) always returns the label unchanged.
//
// Pure module: safe on the server and in the browser.

const FR = "fr-CA";

// Whole labels, matched case-insensitively after trimming and collapsing spaces (en dash = hyphen).
const EXACT = {
  // Group labels (lib/product-options.js)
  "size": "Format",
  "paper": "Papier",
  "stock": "Papier",
  "quantity": "Quantité",
  "qty": "Quantité",
  "production time": "Délai de production",
  "turnaround": "Délai de production",
  "turnaround time": "Délai de production",
  "corners": "Coins",
  "round corners": "Coins arrondis",
  "rounded corners": "Coins arrondis",
  "printing": "Impression",
  "options": "Options",
  "coating": "Enduit",
  "finishing": "Finition",
  "finish": "Fini",
  "lamination": "Laminage",
  "grommets": "Œillets",
  "hemming": "Ourlets",
  "pole pockets": "Fourreaux",
  "folding": "Pliage",
  "fold": "Pliage",
  "scoring": "Rainage",
  "perforation": "Perforation",
  "drilling": "Perçage",
  "hole drilling": "Perçage",
  "binding": "Reliure",
  "colour": "Couleur",
  "color": "Couleur",
  "sides": "Côtés",
  "pages": "Pages",
  "sides / pages": "Côtés / pages",
  "paper type": "Type de papier",
  "paper stock": "Papier",
  "cover": "Couverture",
  "cover style": "Type de couverture",
  "print mode": "Mode d'impression",
  "mode": "Mode",
  "material": "Matériau",
  "ink": "Encre",
  "shape": "Forme",
  "diameter": "Diamètre",
  "orientation": "Orientation",
  "envelope": "Enveloppe",
  "envelopes": "Enveloppes",
  "stand": "Support",
  "accessories": "Accessoires",
  "bundling": "Regroupement",
  "shrink wrap": "Emballage sous film",
  "shrink wrapping": "Emballage sous film",
  "mounting": "Montage",
  "spot uv": "Vernis UV sélectif",
  "foil": "Dorure",
  "foil colour": "Couleur de dorure",
  "foil color": "Couleur de dorure",
  "die cut": "Découpe à l'emporte-pièce",
  "labels per roll": "Étiquettes par rouleau",
  "unwind direction": "Sens de déroulement",
  "perforation between labels": "Perforation entre les étiquettes",
  "will these labels be used on food products?": "Ces étiquettes seront-elles utilisées sur des produits alimentaires?",
  "what type of food contact will the label have?": "Quel type de contact alimentaire l'étiquette aura-t-elle?",
  "food label": "Étiquette alimentaire",
  "food contact": "Contact alimentaire",

  // Option values
  "yes": "Oui",
  "no": "Non",
  "none": "Aucun",
  "standard": "Standard",
  "rounded": "Arrondis",
  "front only": "Recto seulement",
  "front & back": "Recto verso",
  "front and back": "Recto verso",
  "1 sided": "Recto seulement",
  "2 sided": "Recto verso",
  "single sided": "Recto seulement",
  "double sided": "Recto verso",
  "matte": "Mat",
  "gloss": "Lustré",
  "glossy": "Lustré",
  "satin": "Satiné",
  "uncoated": "Non couché",
  "uv": "UV",
  "uv coating": "Vernis UV",
  "gloss uv": "Vernis UV lustré",
  "uv (gloss)": "UV (lustré)",
  "high gloss uv": "Vernis UV très lustré",
  "matte finish": "Fini mat",
  "gloss finish": "Fini lustré",
  "no coating": "Sans enduit",
  "aqueous coating": "Enduit aqueux",
  "matte lamination": "Laminage mat",
  "gloss lamination": "Laminage lustré",
  "soft touch": "Toucher doux",
  "soft touch lamination": "Laminage toucher doux",
  "no lamination": "Sans laminage",
  "colour (full colour)": "Couleur (pleine couleur)",
  "full colour": "Pleine couleur",
  "full color": "Pleine couleur",
  "black & white": "Noir et blanc",
  "black and white": "Noir et blanc",
  "black & white (grayscale)": "Noir et blanc (niveaux de gris)",
  "grayscale": "Niveaux de gris",
  "self-cover (same paper as inside)": "Couverture intégrée (même papier que l'intérieur)",
  "self-cover": "Couverture intégrée",
  "self cover": "Couverture intégrée",
  "plus cover": "Couverture séparée",
  "horizontal": "Horizontal",
  "vertical": "Vertical",
  "landscape": "Paysage",
  "portrait": "Portrait",
  "no folding": "Sans pliage",
  "half fold": "Pli en deux",
  "tri fold": "Pli en trois",
  "tri-fold": "Pli en trois",
  "z fold": "Pli en Z",
  "z-fold": "Pli en Z",
  "gate fold": "Pli fenêtre",
  "double parallel fold": "Pli parallèle double",
  "roll fold": "Pli roulé",
  "accordion fold": "Pli accordéon",
  "no hole": "Sans trou",
  "no holes": "Sans trous",
  "all 4 corners": "Aux 4 coins",
  "top 2 corners": "Aux 2 coins du haut",
  "every 2-3 feet all around": "Aux 2 à 3 pieds sur tout le pourtour",
  "every 2-3 feet on sides": "Aux 2 à 3 pieds sur les côtés",
  "every 2-3 feet on top and bottom": "Aux 2 à 3 pieds en haut et en bas",
  "2 longest sides": "2 côtés les plus longs",
  "2 shortest sides": "2 côtés les plus courts",
  "all 4 sides": "Les 4 côtés",
  "right and left": "Droite et gauche",
  "top and bottom": "Haut et bas",
  "top": "Haut",
  "bottom": "Bas",
  "left": "Gauche",
  "right": "Droite",
  "top only": "Haut seulement",
  "bottom only": "Bas seulement",
  "does not matter": "Peu importe",
  "rectangle": "Rectangle",
  "square": "Carré",
  "circle": "Cercle",
  "oval": "Ovale",
  "custom": "Personnalisée",
  "white": "Blanc",
  "clear": "Transparent",
  "cmyk": "CMJN",
  "cmyk + white": "CMJN + blanc",
  "cmyk + white ink": "CMJN + encre blanche",
  "direct food contact": "Contact alimentaire direct",
  "indirect food contact": "Contact alimentaire indirect",
  "direct": "Direct",
  "indirect": "Indirect",
  "next business day": "Jour ouvrable suivant",
  "next day": "Jour ouvrable suivant",
  "same day": "Le jour même",
  "with envelopes": "Avec enveloppes",
  "without envelopes": "Sans enveloppes",
  "no envelopes": "Sans enveloppes",
  "with stand": "Avec support",
  "without stand": "Sans support",
};

// Patterns for labels with numbers in them. Each: [regex on the normalized label, replacement fn].
const PATTERNS = [
  // "2–4 business days" / "3 Business Days" / "1 business day"
  [/^(\d+(?:\s*[-–]\s*\d+)?)\s*business days?$/i, (m) => `${m[1].replace(/\s*[-–]\s*/, "–")} jour${/[-–]/.test(m[1]) || Number(m[1]) > 1 ? "s" : ""} ouvrable${/[-–]/.test(m[1]) || Number(m[1]) > 1 ? "s" : ""}`],
  // "2 days" / "1–2 days"
  [/^(\d+(?:\s*[-–]\s*\d+)?)\s*days?$/i, (m) => `${m[1].replace(/\s*[-–]\s*/, "–")} jour${/[-–]/.test(m[1]) || Number(m[1]) > 1 ? "s" : ""}`],
  // "50 Units" / "1,000 units" / "1 unit"
  [/^([\d,]+)\s*units?$/i, (m) => `${m[1]} unité${m[1] === "1" ? "" : "s"}`],
  // "500 per roll"
  [/^([\d,]+)\s*per roll$/i, (m) => `${m[1]} par rouleau`],
  // "12 pages"
  [/^(\d+)\s*pages?$/i, (m) => `${m[1]} page${m[1] === "1" ? "" : "s"}`],
  // "Every 2 - 3 Feet ..." variants not in EXACT
  [/^every\s*(\d+)\s*-\s*(\d+)\s*feet\s*(.*)$/i, (m) => `Aux ${m[1]} à ${m[2]} pieds${m[3] ? ` ${localizeTail(m[3])}` : ""}`],
];

const SIDE_SUFFIX = { "front only": "Recto seulement", "front & back": "Recto verso" };

function key(s) {
  return String(s ?? "").replace(/\s+/g, " ").replace(/\s*[-–]\s*/g, "-").trim().toLowerCase();
}

function localizeTail(s) {
  const k = key(s);
  if (k === "all around") return "sur tout le pourtour";
  if (k === "on sides") return "sur les côtés";
  if (k === "on top and bottom") return "en haut et en bas";
  return s;
}

/**
 * French display text for an option or group label; the label unchanged in English or when unknown.
 * @param {string} label English label (as in the option model)
 * @param {string} lang "en" | "fr-CA"
 */
export function localizeOptionLabel(label, lang) {
  if (lang !== FR || label === null || label === undefined) return label;
  const raw = String(label);
  const k = key(raw);
  if (!k) return raw;
  const hit = EXACT[k];
  if (hit) return hit;
  const trimmed = raw.replace(/\s+/g, " ").trim();
  for (const [re, fn] of PATTERNS) {
    const m = trimmed.match(re);
    if (m) return fn(m);
  }
  // "<stock>, Front Only" / "<stock>, Front & Back" (lib/product-options.js): the stock name stays English.
  const comma = trimmed.lastIndexOf(", ");
  if (comma > 0) {
    const tail = SIDE_SUFFIX[trimmed.slice(comma + 2).toLowerCase()];
    if (tail) return `${trimmed.slice(0, comma)}, ${tail}`;
  }
  // A trailing "?" question that we know (roll-label food questions are in EXACT).
  return raw;
}

/** True when the glossary has a French text for this label. */
export function hasOptionTranslation(label) {
  return localizeOptionLabel(label, FR) !== label;
}

/** Bound helper: label => display text for one language. */
export function optionLabelFor(lang) {
  return (label) => localizeOptionLabel(label, lang);
}
