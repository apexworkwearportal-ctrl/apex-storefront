// Garment sizes in the order people expect (XS, S, M, L, XL, 2XL …), safe for the browser.
// S&S sends a sizeOrder per size, but it isn't always a usable number, and then sizes came out in
// whatever order the colours listed them (XS, S, M, 3XL, 4XL, L, XL …). This ranks the names first.

const LETTER = ["XXXS", "XXS", "XS", "S", "M", "L", "XL", "XXL", "XXXL", "XXXXL", "XXXXXL", "XXXXXXL"];

/** "2XL", "2X", "XXL" all become "XXL"; returns the index in LETTER or -1. */
function letterRank(core) {
  let s = core.replace(/\s+/g, "");
  const n = s.match(/^(\d)X(L)?$/); // 2X, 3XL, 4X …
  if (n) s = "X".repeat(Number(n[1])) + "L";
  return LETTER.indexOf(s);
}

/**
 * Sort key for one size name: [group, rank, extra].
 *   group 0 youth / toddler, 1 adult letter sizes, 2 numbers (waist, 30x32), 3 one size, 4 unknown.
 *   Tall (LT, XLT, 2XLT) sorts right after its regular size.
 */
export function sizeSortKey(name) {
  const raw = String(name || "").trim().toUpperCase();
  if (!raw) return [4, 0, 0];
  if (/^(OSFA|OS|ONE ?SIZE|ADJ|ADJUSTABLE)$/.test(raw)) return [3, 0, 0];

  const youth = /^(Y|YOUTH\s*|TODDLER\s*|T(?=\d))/.test(raw);
  const toddler = /^(\d+)T$/.exec(raw); // 2T, 3T …
  if (toddler) return [0, Number(toddler[1]) - 10, 0];
  let core = raw.replace(/^(YOUTH\s*|Y)/, "");
  if (/^\d+(\.\d+)?$/.test(raw)) return [2, Number(raw), 0]; // waist / numeric sizes
  const combo = /^(\d+)\s*[X×]\s*(\d+)$/.exec(raw); // 32x30
  if (combo) return [2, Number(combo[1]), Number(combo[2])];

  const tall = /T$/.test(core) && letterRank(core.slice(0, -1)) !== -1;
  if (tall) core = core.slice(0, -1);
  const pair = /^([A-Z0-9]+)\s*[/-]\s*([A-Z0-9]+)$/.exec(core); // S/M, L-XL
  const rank = pair ? letterRank(pair[1]) + 0.5 : letterRank(core);
  if (rank < 0) return [4, 0, 0];
  return [youth ? 0 : 1, rank, tall ? 1 : 0];
}

/**
 * Sorts sizes. getName picks the name from an item (default: the item itself or item.name);
 * getFallback picks a supplier order used only between names this can't rank.
 */
export function sortSizes(items, getName = (s) => (typeof s === "string" ? s : s?.name), getFallback = (s) => s?.order) {
  return (items || [])
    .map((item, i) => ({ item, i, key: sizeSortKey(getName(item)), fb: Number(getFallback(item)) }))
    .sort((a, b) => {
      for (let k = 0; k < 3; k++) if (a.key[k] !== b.key[k]) return a.key[k] - b.key[k];
      const fa = Number.isFinite(a.fb) ? a.fb : Infinity;
      const fb = Number.isFinite(b.fb) ? b.fb : Infinity;
      return fa - fb || a.i - b.i;
    })
    .map((x) => x.item);
}
