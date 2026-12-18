// Browser only: what the site search hands to the next page without putting it in the address
// (the address can carry Google Ads tags, and the owner wants searches out of it altogether).
//
//   The search words: the header search box saves them here, then opens /search (no ?query). The
//   /search page reads them on arrival; they stay for the tab (sessionStorage), so a refresh of
//   /search shows the same search. A copy in memory covers browsers that block sessionStorage.
//
//   The colour a search picked ("white hoodie" -> White): saved for that one product right before
//   its page opens (a plain click only: a link opened in a new tab gets no colour), and taken by the
//   product page (app/apparel/[id]/page.js), which opens in it. Once taken it is kept only so a
//   refresh of that product page keeps the colour; any other later visit opens normally.
const QUERY_KEY = "apex:search";
const COLOR_PREFIX = "apex:search-color:";
const COLOR_KEY = (id) => `${COLOR_PREFIX}${id}`;
const COLOR_MS = 30 * 1000; // a colour pick is only good for the click that made it

let memory = null; // { q, scope, scopeName }
let hydrated = false; // the app has started in this tab (set by the header after its first draw)
let lastTaken = null; // { id, name, at }: the same answer if asked twice at once (React dev mode)
let reloadUsed = false; // the refresh keeps the colour for the first draw of that page only

const storage = () => {
  try { return typeof window !== "undefined" ? window.sessionStorage : null; } catch { return null; }
};

/** Remember a search for /search: { q, scope (category id or "all"), scopeName (shown on the page) }. */
export function saveSearch(q, scope = "all", scopeName = "") {
  const sc = String(scope || "all");
  memory = { q: String(q || ""), scope: sc, scopeName: sc === "all" ? "" : String(scopeName || "") };
  try { storage()?.setItem(QUERY_KEY, JSON.stringify(memory)); } catch {}
  try { window.dispatchEvent(new CustomEvent("apex-search-run", { detail: memory })); } catch {}
}

/** The last search of this tab: { q, scope, scopeName } (empty q when none). */
export function readSearch() {
  if (memory) return memory;
  try {
    const saved = JSON.parse(storage()?.getItem(QUERY_KEY) || "null");
    if (saved && typeof saved.q === "string") return (memory = { q: saved.q, scope: String(saved.scope || "all"), scopeName: String(saved.scopeName || "") });
  } catch {}
  return { q: "", scope: "all", scopeName: "" };
}

/** True for a plain left click (no new tab / window / download). Keyboard picks pass no event. */
export function isPlainClick(e) {
  return !e || (e.button === 0 && !e.metaKey && !e.ctrlKey && !e.shiftKey && !e.altKey);
}

/** Forget every colour hand-off except `keepId`'s. */
function sweepColors(keepId = null) {
  const s = storage();
  if (!s) return;
  try {
    for (let i = s.length - 1; i >= 0; i--) {
      const k = s.key(i);
      if (k && k.startsWith(COLOR_PREFIX) && k !== COLOR_KEY(keepId)) s.removeItem(k);
    }
  } catch {}
}

/**
 * The product page for `productId` should open in `colorName` (set right before opening it).
 * Pass the click event: nothing is handed over for ctrl / middle / shift clicks.
 */
export function handOffColor(productId, colorName, event = null) {
  if (!productId || !colorName || !isPlainClick(event)) return;
  sweepColors();
  try { storage()?.setItem(COLOR_KEY(productId), JSON.stringify({ name: String(colorName), at: Date.now() })); } catch {}
}

/** The app has started in this tab: later pages may read hand-offs while they first draw. */
export function markHydrated() {
  hydrated = true;
}
export const isHydrated = () => hydrated;

// This page was opened by the browser's reload of this very address (not a click from elsewhere).
const isReloadHere = () => {
  try {
    const nav = performance.getEntriesByType("navigation")[0];
    return nav?.type === "reload" && new URL(nav.name).pathname === window.location.pathname;
  } catch {
    return false;
  }
};

/**
 * The colour handed to this product's page ("" when none). The first read takes it (it is kept,
 * marked taken, only for a refresh of this page); a hand-off older than a click is dropped.
 */
export function takeHandedColor(productId) {
  const s = storage();
  if (!s || !productId) return "";
  const id = String(productId);
  if (lastTaken && lastTaken.id === id && Date.now() - lastTaken.at < 1000) return lastTaken.name;
  try {
    const raw = s.getItem(COLOR_KEY(id));
    if (!raw) return "";
    const v = JSON.parse(raw);
    const name = v && typeof v.name === "string" ? v.name : "";
    let ok = false;
    if (name && !v.taken && Date.now() - (Number(v.at) || 0) < COLOR_MS) {
      ok = true;
      s.setItem(COLOR_KEY(id), JSON.stringify({ name, at: v.at, taken: true }));
    } else if (name && v.taken && !reloadUsed && isReloadHere()) {
      ok = true;
      reloadUsed = true;
    }
    if (!ok) { s.removeItem(COLOR_KEY(id)); return ""; }
    lastTaken = { id, name, at: Date.now() };
    return name;
  } catch {
    return "";
  }
}

/** The customer chose another colour on the product page: a refresh no longer goes back to the searched one. */
export function dropHandedColor(productId) {
  try { storage()?.removeItem(COLOR_KEY(String(productId))); } catch {}
  if (lastTaken && lastTaken.id === String(productId)) lastTaken = null;
}
