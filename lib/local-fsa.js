// Local delivery area by postal code (pure data + functions, no database: tests import this file).
//
// "Local" (the store's own shipping classes, and staff skipping eShipper labels) used to be
// decided by the typed city name plus any L/M/N postal code, so typing "Toronto" with a Windsor
// postal code (N9A) got local rates. Now it is decided by the postal code's first three
// characters (the FSA, e.g. "M5V"): an address is local when its FSA belongs to one of the
// cities in Admin → Settings → Local delivery. If the typed city disagrees with the postal
// code, the postal code wins (rural FSAs, below, also need a matching local city).
//
// CITY_FSAS is kept by hand (Canada Post FSAs). A one-letter entry means every FSA that starts
// with it ("M" = all of Toronto). A city added in admin that isn't in this table gets no local
// postal codes (live rates there) until it is added here; the admin page lists such cities.
//
// Rural FSAs (a 0 in the middle, e.g. N0B, L0R) cover many villages, most of them not on the
// admin's list (N0B is Ayr and Erin but also Elora and Wellesley; L0R is rural Hamilton but also
// reaches into Niagara). So a rural FSA alone is not enough: it counts only when the typed city
// is a local city that the FSA is listed for, or one of that city's own villages in RURAL_PLACES
// (e.g. "Binbrook" for Hamilton's L0R). Elora with N0B, or Tottenham with L0G, is not local.
// For every other FSA the typed city is ignored and the postal code wins.
// No imports: the admin page (browser) uses this file too.

/**
 * A city name reduced to a plain form for comparing: no accents, no case, no punctuation, hyphens
 * as spaces, "Saint"/"St."/"St" all as "st", and no trailing ", ON" / ", Ontario" / ", Canada".
 */
export function normalizeCity(value) {
  let s = String(value || "")
    .normalize("NFD").replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/[‐-―_/]/g, "-")
    .trim();
  // Trailing province / country, e.g. "Toronto, ON", "Toronto ON", "Toronto, Ontario, Canada".
  for (let i = 0; i < 3; i++) {
    const next = s.replace(/(?:[\s,]+)(?:on|ont|ontario|canada|ca)\.?\s*$/, "").trim();
    if (next === s || !next) break;
    s = next;
  }
  s = s
    .replace(/-/g, " ")
    .replace(/[^a-z0-9\s]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
  return s.split(" ").map((w) => (w === "saint" ? "st" : w)).join(" ");
}


export const CITY_FSAS = {
  "acton": ["L7J"],
  "ajax": ["L1S", "L1T", "L1Z"],
  "ancaster": ["L9G", "L9K"],
  "aurora": ["L4G"],
  "ayr": ["N0B"],
  "baden": ["N3A"],
  "bolton": ["L7E"],
  "bowmanville": ["L1B", "L1C"],
  "bradford": ["L3Z"],
  "brampton": ["L6P", "L6R", "L6S", "L6T", "L6V", "L6W", "L6X", "L6Y", "L6Z", "L7A"],
  "burlington": ["L7L", "L7M", "L7N", "L7P", "L7R", "L7S", "L7T"],
  "caledon": ["L7C", "L7E", "L7K", "L0N"],
  "cambridge": ["N1R", "N1S", "N1T", "N3C", "N3E", "N3H"],
  "campbellville": ["L0P"],
  "dundas": ["L9H"],
  "east gwillimbury": ["L9N", "L0G"],
  "east york": ["M4B", "M4C", "M4G", "M4H", "M4J"],
  "elmira": ["N3B"],
  "erin": ["N0B"],
  "etobicoke": ["M8V", "M8W", "M8X", "M8Y", "M8Z", "M9A", "M9B", "M9C", "M9P", "M9R", "M9V", "M9W"],
  "fergus": ["N1M"],
  "georgetown": ["L7G"],
  "guelph": ["N1C", "N1E", "N1G", "N1H", "N1K", "N1L"],
  "halton hills": ["L7G", "L7J"],
  "hamilton": ["L8E", "L8G", "L8H", "L8J", "L8K", "L8L", "L8M", "L8N", "L8P", "L8R", "L8S", "L8T", "L8V", "L8W", "L9A", "L9B", "L9C", "L9G", "L9H", "L9K", "L0R"],
  "toronto": ["M"],
  "vaughan": ["L4H", "L4J", "L4K", "L4L", "L6A", "L0J"],
  "waterdown": ["L8B", "L0R"],
  "whitby": ["L1M", "L1N", "L1P", "L1R"],
  "whitchurch stouffville": ["L4A"],
  "woodbridge": ["L4H", "L4L"],
  "king city": ["L7B"],
  "kitchener": ["N2A", "N2B", "N2C", "N2E", "N2G", "N2H", "N2K", "N2M", "N2N", "N2P", "N2R"],
  "markham": ["L3P", "L3R", "L3S", "L3T", "L6B", "L6C", "L6E", "L6G"],
  "unionville": ["L3R", "L6G"],
  "milton": ["L9T", "L9E"],
  "mississauga": ["L4T", "L4V", "L4W", "L4X", "L4Y", "L4Z", "L5A", "L5B", "L5C", "L5E", "L5G", "L5H", "L5J", "L5K", "L5L", "L5M", "L5N", "L5P", "L5R", "L5S", "L5T", "L5V", "L5W"],
  "newmarket": ["L3X", "L3Y"],
  "north york": ["M2H", "M2J", "M2K", "M2L", "M2M", "M2N", "M2P", "M2R", "M3A", "M3B", "M3C", "M3H", "M3J", "M3K", "M3L", "M3M", "M3N", "M4A", "M6A", "M6L", "M9L", "M9M"],
  "oakville": ["L6H", "L6J", "L6K", "L6L", "L6M"],
  "orangeville": ["L9W"],
  "oshawa": ["L1G", "L1H", "L1J", "L1K", "L1L"],
  "pickering": ["L1V", "L1W", "L1X", "L1Y"],
  "puslinch": ["N0B"],
  "richmond hill": ["L4B", "L4C", "L4E", "L4S"],
  "rockwood": ["N0B"],
  "scarborough": ["M1B", "M1C", "M1E", "M1G", "M1H", "M1J", "M1K", "M1L", "M1M", "M1N", "M1P", "M1R", "M1S", "M1T", "M1V", "M1W", "M1X"],
  "st jacobs": ["N0B"],
  "stoney creek": ["L8E", "L8G", "L8J"],
  "thornhill": ["L3T", "L4J"],
};

/** The FSA (first three characters, upper case, e.g. "M5V") of a Canadian postal code, or "". */
export function fsaOf(zip) {
  const s = String(zip || "").toUpperCase().replace(/[^A-Z0-9]/g, "");
  const fsa = s.slice(0, 3);
  return /^[A-Z]\d[A-Z]$/.test(fsa) ? fsa : "";
}

/**
 * The postal-code areas that count as local for the admin's city list:
 *   { fsas: ["L4T", ..., "M"], unmapped: ["Some Town"] } (unmapped: cities not in CITY_FSAS).
 */
export function localFsasFor(cities) {
  const fsas = new Set();
  const unmapped = [];
  for (const city of Array.isArray(cities) ? cities : []) {
    const list = CITY_FSAS[normalizeCity(city)];
    if (list) list.forEach((f) => fsas.add(f));
    else if (String(city || "").trim()) unmapped.push(String(city).trim());
  }
  return { fsas: [...fsas].sort(), unmapped };
}

/**
 * Villages inside a local city that share its rural FSA, so a customer who types the village
 * name (as their address says) still counts. Only used with that city's rural FSAs.
 */
export const RURAL_PLACES = {
  "hamilton": ["mount hope", "binbrook", "glanbrook", "flamborough", "greensville", "freelton", "carlisle", "lynden"],
  "caledon": ["palgrave", "caledon east", "caledon village", "alton", "inglewood", "cheltenham"],
  "east gwillimbury": ["mount albert", "queensville", "sharon", "holland landing"],
  "vaughan": ["kleinburg"],
  "puslinch": ["morriston", "aberfoyle"],
  "erin": ["hillsburgh"],
};

/** True for a rural FSA (a 0 as its second character, e.g. "N0B"). */
export const isRuralFsa = (fsa) => /^[A-Z]0[A-Z]$/.test(String(fsa || ""));

/**
 * True when the postal code's FSA is in the local area of the admin's city list. For a rural FSA
 * the typed city must also be a local city listed for that FSA (or one of its RURAL_PLACES); for
 * every other FSA the typed city is not used.
 */
export function isLocalPostalCode(zip, cities, typedCity = "") {
  const fsa = fsaOf(zip);
  if (!fsa) return false;
  if (isRuralFsa(fsa)) {
    const typed = normalizeCity(typedCity);
    if (!typed) return false;
    return (Array.isArray(cities) ? cities : []).some((c) => {
      const key = normalizeCity(c);
      if (!(CITY_FSAS[key] || []).includes(fsa)) return false;
      return typed === key || (RURAL_PLACES[key] || []).includes(typed);
    });
  }
  const { fsas } = localFsasFor(cities);
  return fsas.some((f) => (f.length === 1 ? fsa.charAt(0) === f : fsa === f));
}
