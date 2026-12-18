// The site search engine: the header search box (desktop bar and the mobile menu) and the /search
// page. Pure logic (no database), so it can be tested on its own (tests/site-search.test.mjs); the
// server builds the index from the live lists in lib/site-search-server.js and answers
// POST /api/search (app/api/search/route.js).
//
// How it works
//   - Every visible product becomes one search document (searchDoc) with its words sorted into
//     fields: name, brand, model / style number, category, colour names, colour families, sizes,
//     specs (fabric, weight, fit, paper, finishes, print sizes...), tags / features, description.
//   - buildSearchIndex turns the documents into a word list (word -> which products have it, and in
//     which fields), so a search only looks at the products that have the words typed.
//   - Words are lower case, without accents, plurals folded ("hoodies" = "hoodie"), with a few
//     synonyms (tee = t-shirt, cap = hat, hoodie = hooded...), sizes written together ("4 x 6" =
//     "4x6", "16 pt" = "16pt"), one typo allowed on words of 5 letters or more ("hodie"), and the
//     last word may be unfinished while typing ("busi" -> business).
//   - Style numbers and SKUs match with or without spaces, dashes or capitals ("SP 12" = "sp-12" =
//     "SP12").
//   - EVERY word must match somewhere in the product. Words the shop has nowhere are left out (and
//     reported); when no product has every word, the products with the most words are shown, flagged
//     "partial" (tier 0). Single letters are ignored. A word that is in a product's name or brand
//     ("canvas" in BELLA+CANVAS) never picks a colour of it.
//
// Ranking (best first)
//   5. a style number or SKU matched exactly ("sp12", "gildan 5000")
//   4. every word is in the name / brand / style number
//   3. a colour the product comes in + the product type ("white hoodie")
//   2. every word is in the name, colours or category
//   1. anything else (specs, tags, sizes, description)
// Inside a tier: better word matches first (exact > synonym > unfinished word > typo, name >
// colour > category > description), then the shop's own order (popularity / display order).
//
// When the search names a colour the product comes in, the result carries that colour (its photo
// leads, and the product page opens in it). Exact colour names win over colour families ("white"
// picks White before Arctic White, and a "Whites" family colour only when no name says white).

// Field bits (a word can be in several fields of one product).
export const F = {
  NAME: 1, BRAND: 2, MODEL: 4, CAT: 8, COLOR: 16, FAMILY: 32, SIZE: 64, SPEC: 128, TAG: 256, DESC: 512,
};
const WEIGHT = { 1: 10, 2: 9, 4: 12, 8: 6, 16: 7, 32: 5, 64: 3, 128: 4, 256: 4, 512: 1.5 };
const FIELD_BITS = Object.values(F);
const NAMEISH = F.NAME | F.BRAND | F.MODEL;
const COLORISH = F.COLOR | F.FAMILY;

const STOPWORDS = new Set(["a", "an", "and", "the", "for", "of", "with", "in", "on", "to", "my", "your", "our", "custom", "customized", "personalized", "printed", "printing", "print", "buy", "cheap", "best", "online", "near", "me"]);

// One spelling for words that mean the same thing (both the products and the search use it).
const CANON = {
  hoody: "hoodie", beany: "beanie", tee: "tshirt", tshirt: "tshirt", colour: "color", grey: "gray", flier: "flyer",
  embroidered: "embroidery", embroider: "embroidery", hivis: "visibility", vis: "visibility", toq: "toque",
  sweatpant: "sweatpant", jogger: "jogger", visor: "visor",
  // Who it is for: kids / children -> kid, ladies / woman -> women, man -> men.
  child: "kid", children: "kid", lady: "women", woman: "women", womens: "women", man: "men", mens: "men",
};

// Close words a search also finds (weight < 1 so the word itself ranks first).
const SYNONYMS = {
  // Not "pullover": quarter-zip pullovers are not hoodies ("champion hoodie" leads with hoodies).
  hoodie: ["hooded"],
  hooded: ["hoodie"],
  sweatshirt: ["crewneck", "fleece"],
  sweater: ["sweatshirt", "crewneck"],
  jumper: ["sweatshirt", "hoodie"],
  pullover: ["hoodie", "sweatshirt"],
  crewneck: ["sweatshirt"],
  crew: ["crewneck"],
  hat: ["cap", "beanie", "toque"],
  cap: ["hat"],
  toque: ["beanie"],
  beanie: ["toque"],
  shirt: ["tshirt", "polo"], // "polo shirt", "golf shirt"
  golf: ["polo"],
  vest: ["visibility"], // "hi vis vest", "safety vest": the hi-vis garments
  safety: ["visibility"],
  kid: ["youth", "toddler", "infant"],
  youth: ["kid"],
  women: ["lady"],
  flyer: ["leaflet"],
  sign: ["signage"],
  sticker: ["label", "decal"],
  label: ["sticker"],
  decal: ["sticker"],
  jacket: ["coat"],
  coat: ["jacket"],
  bag: ["tote", "backpack"],
  tote: ["bag"],
};

/** Text -> one plain spelling: lower case, no accents, sizes and units written together. */
export function normalizeText(text) {
  return String(text ?? "")
    .toLowerCase()
    .normalize("NFKD").replace(/[̀-ͯ]/g, "")
    .replace(/[×✕]/g, "x")
    .replace(/(\d)\s*(?:"|''|”|″|inch(?:es)?\b|in\b)/g, "$1")
    .replace(/(\d)\.(\d)/g, "$1p$2") // 8.5 -> 8p5 (the dot would split the number)
    .replace(/(\d[\dp]*)\s*(?:x|by)\s*(?=\d)/g, "$1x") // 4 x 6 -> 4x6, 8.5 by 11 -> 8p5x11
    .replace(/(\d)\s+(pt|oz|mil|gsm|mm|cm|ft|lb|lbs|ml)\b/g, "$1$2") // 16 pt -> 16pt
    .replace(/\bq[\s-]?tees\b/g, "qtees") // the brand Q-Tees is not a t-shirt
    .replace(/\bt[\s-]?shirts?\b/g, "tshirt")
    .replace(/\bhi(?:gh)?[\s-]?vis(?:ibility)?\b/g, "visibility")
    .replace(/\bcrew[\s-]necks?\b/g, "crewneck")
    .replace(/\b(?:quarter|1\/4)[\s-]?zips?\b/g, "quarterzip")
    .replace(/\bhalf[\s-]?zips?\b/g, "halfzip")
    .replace(/\bfull[\s-]?zips?\b/g, "fullzip")
    .replace(/&/g, " and ")
    .replace(/[^a-z0-9]+/g, " ")
    .trim();
}

/** One word in its plain singular form ("hoodies" -> "hoodie", "cards" -> "card", "boxes" -> "box"). */
export function stem(word) {
  let w = String(word || "");
  if (/^\d/.test(w)) return CANON[w] || w; // numbers and sizes ("16pt", "4x6") stay as typed
  if (w.length > 4 && w.endsWith("ies")) w = `${w.slice(0, -3)}y`;
  else if (w.length > 4 && /(s|x|z|ch|sh)es$/.test(w)) w = w.slice(0, -2);
  else if (w.length > 3 && w.endsWith("s") && !/(ss|us|is)$/.test(w)) w = w.slice(0, -1);
  return CANON[w] || w;
}

/** The words of a text, each in its plain form. */
export function words(text) {
  const out = [];
  for (const w of normalizeText(text).split(" ")) if (w) out.push(stem(w));
  return out;
}

/** A style number / SKU in its compact form: "SP-12" / "sp 12" -> "sp12". */
export const compact = (text) => normalizeText(text).replace(/ /g, "");

const list = (v) => (Array.isArray(v) ? v : v === undefined || v === null || v === "" ? [] : [v]);
const textOf = (v) => list(v).flatMap((x) => (typeof x === "string" || typeof x === "number" ? [String(x)] : x && typeof x === "object" ? [String(x.name || x.label || x.value || "")] : [])).join(" ");

/**
 * One product as a search document.
 *   id, kind ("apparel" | "print"), order (the shop's own order; lower first)
 *   name, brand, models (style numbers), skus (exact SKUs), categories (names), scopes (category ids)
 *   colors: [{ name, family, image, skus }]
 *   sizes, specs, tags, description: texts or lists of texts
 *   result: what a result shows (title, category, image, href, card); never searched
 */
export function searchDoc(p) {
  const fields = new Map(); // word -> field bits
  const add = (text, bit) => { for (const w of words(text)) fields.set(w, (fields.get(w) || 0) | bit); };
  add(p.name, F.NAME);
  add(p.brand, F.BRAND);
  const models = list(p.models).map(String).filter(Boolean);
  for (const m of models) {
    add(m, F.MODEL);
    const c = compact(m);
    if (c) fields.set(c, (fields.get(c) || 0) | F.MODEL);
  }
  add(textOf(p.categories), F.CAT);
  add(textOf(p.sizes), F.SIZE);
  add(textOf(p.specs), F.SPEC);
  add(textOf(p.tags), F.TAG);
  add(textOf(p.description), F.DESC);
  const colors = list(p.colors).filter((c) => c && c.name).map((c) => {
    const nameWords = new Set(words(c.name));
    const familyWords = new Set(words(c.family));
    for (const w of nameWords) fields.set(w, (fields.get(w) || 0) | F.COLOR);
    for (const w of familyWords) fields.set(w, (fields.get(w) || 0) | F.FAMILY);
    return { name: String(c.name), image: c.image || "", nameWords, familyWords, size: nameWords.size };
  });
  const skuColors = new Map(); // compact SKU -> colour name ("" = the product itself)
  for (const s of list(p.skus)) { const c = compact(s); if (c) skuColors.set(c, ""); }
  for (const m of models) { const c = compact(m); if (c) skuColors.set(c, ""); }
  for (const c of list(p.colors)) for (const s of list(c?.skus)) { const k = compact(s); if (k && !skuColors.has(k)) skuColors.set(k, String(c.name)); }
  return {
    id: String(p.id),
    kind: p.kind === "print" ? "print" : "apparel",
    order: Number.isFinite(p.order) ? p.order : 1e9,
    nameNorm: normalizeText(p.name),
    nameLen: words(p.name).length,
    scopes: new Set(list(p.scopes).map(String)),
    fields,
    colors,
    skuColors,
    result: p.result || null,
  };
}

/** The word list for a set of search documents. */
export function buildSearchIndex(docs) {
  const postings = new Map(); // word -> [[doc number, field bits], ...]
  const skus = new Map(); // compact SKU / style number -> [[doc number, colour name]]
  docs.forEach((d, i) => {
    for (const [w, bits] of d.fields) {
      let p = postings.get(w);
      if (!p) postings.set(w, (p = []));
      p.push([i, bits]);
    }
    for (const [k, color] of d.skuColors) {
      let s = skus.get(k);
      if (!s) skus.set(k, (s = []));
      s.push([i, color]);
    }
  });
  const vocab = [...postings.keys()].sort();
  const byLength = new Map(); // word length -> words (for the one-typo check)
  for (const w of vocab) {
    if (w.length < 4) continue;
    if (!byLength.has(w.length)) byLength.set(w.length, []);
    byLength.get(w.length).push(w);
  }
  return { docs, postings, skus, vocab, byLength };
}

/** True when a and b differ by at most one letter (added, missing, changed, or two swapped). */
export function oneEditApart(a, b) {
  if (a === b) return true;
  const la = a.length, lb = b.length;
  if (Math.abs(la - lb) > 1) return false;
  let i = 0;
  while (i < la && i < lb && a[i] === b[i]) i++;
  if (la === lb) {
    if (a.slice(i + 1) === b.slice(i + 1)) return true; // one changed
    return a[i] === b[i + 1] && a[i + 1] === b[i] && a.slice(i + 2) === b.slice(i + 2); // two swapped
  }
  return la > lb ? a.slice(i + 1) === b.slice(i) : a.slice(i) === b.slice(i + 1);
}

function prefixWords(index, prefix, max = 300) {
  const { vocab } = index;
  let lo = 0, hi = vocab.length;
  while (lo < hi) { const mid = (lo + hi) >> 1; if (vocab[mid] < prefix) lo = mid + 1; else hi = mid; }
  const out = [];
  for (let i = lo; i < vocab.length && out.length < max && vocab[i].startsWith(prefix); i++) if (vocab[i] !== prefix) out.push(vocab[i]);
  return out;
}

/**
 * What the customer typed, as search words: [{ word, alts: Map(index word -> quality), model }].
 * Neighbouring words that together make a style number or SKU ("sp 12") become one word.
 */
export function parseQuery(index, query, { live = false } = {}) {
  const raw = normalizeText(query).split(" ").filter(Boolean);
  const out = [];
  const typingLast = live && !/\s$/.test(String(query || ""));
  for (let i = 0; i < raw.length;) {
    let merged = null;
    for (let len = Math.min(3, raw.length - i); len >= 1 && !merged; len--) {
      const key = raw.slice(i, i + len).join("");
      if (index.skus.has(key) && (len > 1 || /\d/.test(key))) merged = { key, len };
    }
    if (merged) {
      // The style number itself first; related styles that start with it ("3001" -> 3001CVC,
      // 3001Y) follow in a lower tier instead of disappearing.
      const alts = new Map([[merged.key, 1]]);
      for (const p of prefixWords(index, merged.key, 40)) if (!alts.has(p)) alts.set(p, 0.75);
      out.push({ word: merged.key, raw: merged.key, alts, model: true });
      i += merged.len;
      continue;
    }
    // Letters + a number that make no known style number ("PC 54" when the shop has no PC54): one
    // style-number word, matched by the start of a style number, else nothing (not "pc" + "54").
    // ("box 500", "card 16" stay two words: the letters are a real word of a name or category.)
    const pair = i + 1 < raw.length && /^[a-z]{1,3}$/.test(raw[i]) && /^\d{2,}$/.test(raw[i + 1])
      && !STOPWORDS.has(raw[i]) && !(index.postings.get(stem(raw[i])) || []).some(([, bits]) => bits & (F.NAME | F.CAT | F.COLOR));
    if (pair) {
      const key = raw[i] + raw[i + 1];
      const alts = new Map();
      for (const p of prefixWords(index, key, 40)) alts.set(p, 0.75);
      out.push({ word: key, raw: key, alts, model: true });
      i += 2;
      continue;
    }
    const word = stem(raw[i]);
    out.push({ word, raw: raw[i], last: i === raw.length - 1, alts: null, model: false });
    i += 1;
  }
  // Filler words are dropped when real words remain. Single letters ("white h" while typing, "a")
  // are dropped too: a lone letter matches odd things, never what the customer meant.
  const lone = (w) => !w.model && /^[a-z]$/.test(w.word);
  const real = out.filter((w) => w.model || (!STOPWORDS.has(w.word) && !lone(w)));
  const chosen = real.length ? real : out.filter((w) => !lone(w) && w.word.length > 2);
  for (const w of chosen) {
    if (w.alts) continue;
    const alts = new Map();
    const known = (x) => index.postings.has(x);
    if (known(w.word)) alts.set(w.word, 1);
    for (const s of SYNONYMS[w.word] || []) if (known(s) && !alts.has(s)) alts.set(s, 0.9);
    const exact = alts.size > 0;
    // The word still being typed (or a word the shop doesn't have): it may be the start of one.
    if (w.last && w.word.length >= 2 && (typingLast || !exact)) {
      for (const p of prefixWords(index, w.word)) if (!alts.has(p)) alts.set(p, 0.75);
      if (w.word !== w.raw) for (const p of prefixWords(index, w.raw)) if (!alts.has(p)) alts.set(p, 0.75);
    }
    // One typo on longer words the shop doesn't have ("hodie" -> hoodie). Tried on what was typed
    // as well as its singular ("busines" would otherwise become "busine", two letters off).
    if (!exact && w.word.length >= 5) {
      for (const typed of new Set([w.word, w.raw])) {
        for (const len of [typed.length - 1, typed.length, typed.length + 1]) {
          for (const cand of index.byLength.get(len) || []) if (!alts.has(cand) && oneEditApart(typed, cand)) alts.set(cand, 0.7);
        }
      }
      // ...and the close words of what it was meant to be ("hodie" -> hoodie -> hooded).
      for (const [cand, q] of [...alts]) {
        if (q !== 0.7) continue;
        for (const s of SYNONYMS[cand] || []) if (known(s) && !alts.has(s)) alts.set(s, 0.65);
      }
    }
    w.alts = alts;
  }
  return chosen.map(({ word, alts, model }) => ({ word, alts, model }));
}

const bestWeight = (bits) => {
  let best = 0;
  for (const b of FIELD_BITS) if (bits & b && WEIGHT[b] > best) best = WEIGHT[b];
  return best;
};

/**
 * The colour of a document the search names (exact colour names first, then families).
 *   colorWords: the search words that matched this product only as a colour (a word that is also
 *   in its name or brand, like "canvas" in BELLA+CANVAS, is not asking for a colour).
 * A colour must cover every colour word ("neon yellow" needs a colour that is neon AND yellow);
 * when none does, no colour is picked rather than one the customer didn't ask for.
 */
function pickColor(doc, colorWords, skuColor) {
  if (skuColor) {
    const c = doc.colors.find((x) => x.name === skuColor);
    if (c) return c;
  }
  if (!colorWords.length) return null;
  let best = null;
  doc.colors.forEach((c, at) => {
    let hits = 0, family = 0;
    for (const q of colorWords) {
      if ([...q.alts.keys()].some((a) => c.nameWords.has(a))) hits++;
      else if ([...q.alts.keys()].some((a) => c.familyWords.has(a))) family++;
    }
    if (hits + family < colorWords.length) return;
    // Every word of the colour's name was searched for ("White" for "white"): an exact colour.
    const exact = hits > 0 && hits >= c.size;
    const score = hits * 10 + family * 4 + (exact ? 6 : 0) - c.size * 0.5 - at * 0.001;
    if (!best || score > best.score) best = { c, score };
  });
  return best ? best.c : null;
}

/**
 * Search the index.
 *   options: { scope: category id ("all" = everything; an apparel menu id = apparel only),
 *              live: the customer is still typing (the last word may be unfinished) }
 * Returns [{ doc, tier, score, color }] best first (every match; the caller cuts the list).
 */
export function runSearch(index, query, options = {}) {
  return searchDetailed(index, query, options).results;
}

/**
 * runSearch with what happened to the words:
 *   { results, ignored: words the shop has nowhere (left out), partial: true when no product has
 *     every word and the closest matches (most words) are shown instead }
 */
export function searchDetailed(index, query, { scope = "all", live = false } = {}) {
  const none = { results: [], ignored: [], partial: false };
  const qwords = parseQuery(index, query, { live });
  if (!qwords.length || !index.docs.length) return none;
  // A whole query that is a SKU ("SS-01087", a print product's code) also finds that product.
  const whole = compact(query);
  const wholeSku = whole && index.skus.get(whole);

  // Words nobody has at all are left out when other words still find something ("white xyzzy
  // hoodie"); the results page says so.
  let active = qwords.filter((q) => q.alts.size > 0);
  const ignored = qwords.filter((q) => q.alts.size === 0).map((q) => q.word);
  if (!active.length) {
    if (!wholeSku) return { ...none, ignored };
    active = [];
  }

  // Per word: doc number -> { score, bits }
  const perWord = active.map((q) => {
    const m = new Map();
    for (const [alt, quality] of q.alts) {
      for (const [di, bits] of index.postings.get(alt) || []) {
        const s = bestWeight(bits) * quality;
        const cur = m.get(di);
        if (!cur) m.set(di, { score: s, bits, exactModel: q.model && (bits & F.MODEL) !== 0 && quality === 1, quality });
        else {
          if (s > cur.score) { cur.score = s; cur.quality = quality; }
          cur.bits |= bits;
          if (q.model && (bits & F.MODEL) && quality === 1) cur.exactModel = true;
        }
      }
    }
    // A merged style number / SKU also matches products that list it as a size or colour SKU.
    if (q.model) {
      for (const [di] of index.skus.get(q.word) || []) {
        const cur = m.get(di);
        if (!cur) m.set(di, { score: WEIGHT[F.MODEL], bits: F.MODEL, exactModel: true, quality: 1 });
        else { cur.exactModel = true; cur.bits |= F.MODEL; cur.score = Math.max(cur.score, WEIGHT[F.MODEL]); }
      }
    }
    return m;
  });

  // Products that have every word (smallest list first).
  const order = perWord.map((m, i) => i).sort((a, b) => perWord[a].size - perWord[b].size);
  let candidates = order.length ? [...perWord[order[0]].keys()] : [];
  for (const i of order.slice(1)) candidates = candidates.filter((d) => perWord[i].has(d));
  // No product has every word ("golf shirt xl" style searches): the products with the most words
  // (at least half of them) are shown instead, below any real match, and the page says so.
  let partial = false;
  if (!candidates.length && perWord.length > 1) {
    const counts = new Map();
    for (const m of perWord) for (const di of m.keys()) counts.set(di, (counts.get(di) || 0) + 1);
    const most = Math.max(0, ...counts.values());
    if (most >= Math.ceil(perWord.length / 2)) {
      candidates = [...counts].filter(([, n]) => n === most).map(([di]) => di);
      partial = candidates.length > 0;
    }
  }
  if (wholeSku) for (const [di] of wholeSku) if (!candidates.includes(di)) candidates.push(di);

  const scopeKey = String(scope || "all");
  const apparelOnly = scopeKey !== "all" && /apparel/i.test(scopeKey);
  const scopeKnown = scopeKey === "all" || apparelOnly || index.docs.some((d) => d.scopes.has(scopeKey));
  const inScope = (d) => scopeKey === "all" || !scopeKnown || (apparelOnly ? d.kind === "apparel" : d.scopes.has(scopeKey));

  const qNorm = normalizeText(query);
  const out = [];
  for (const di of candidates) {
    const doc = index.docs[di];
    if (!inScope(doc)) continue;
    const hitByWord = perWord.map((m) => m.get(di));
    const hits = hitByWord.filter(Boolean);
    let score = hits.reduce((s, h) => s + h.score, 0);
    const skuHit = wholeSku ? wholeSku.find(([d]) => d === di) : null;
    const modelWord = hits.some((h) => h.exactModel) || !!skuHit;
    const all = (mask) => hits.every((h) => (h.bits & mask) !== 0);
    let tier;
    if (partial && !skuHit) tier = 0;
    else if (modelWord) tier = 5;
    else if (all(NAMEISH)) tier = 4;
    else if (all(NAMEISH | COLORISH | F.CAT)
      && hits.some((h, i) => (h.bits & COLORISH) && hits.some((o, j) => j !== i && (o.bits & (NAMEISH | F.CAT))))) tier = 3;
    else if (all(NAMEISH | COLORISH | F.CAT)) tier = 2;
    else tier = 1;
    // The name reads like the search ("vinyl banner" in "13oz Gloss Vinyl Banner").
    if (qNorm && doc.nameNorm === qNorm) score += 15;
    else if (qNorm && ` ${doc.nameNorm} `.includes(` ${qNorm} `)) score += 8;
    else if (qNorm && doc.nameNorm.startsWith(qNorm)) score += 4;
    score -= doc.nameLen * 0.05; // shorter (closer) names first
    // The words that ask for a colour of this product: matched as a colour, not in its name / brand.
    const colorWords = active.filter((q, i) => {
      const h = hitByWord[i];
      return h && (h.bits & COLORISH) && !(h.bits & NAMEISH);
    });
    const color = doc.colors.length ? pickColor(doc, colorWords, skuHit ? skuHit[1] : "") : null;
    // An exact colour beats a colour family; a colour asked for that the product lacks ranks lower.
    if (color && [...color.nameWords].every((w) => active.some((q) => q.alts.has(w)))) score += 2;
    if (!color && colorWords.length) score -= 5;
    out.push({ doc, tier, score, color });
  }
  out.sort((a, b) => b.tier - a.tier || b.score - a.score || a.doc.order - b.doc.order || a.doc.nameNorm.localeCompare(b.doc.nameNorm));
  return { results: out, ignored, partial: partial && out.length > 0 };
}
