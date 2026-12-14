// Stable key for a product-page selection object ({ [group]: optionId }), used by the page to tell
// whether a price belongs to the current selection. Shared by the server render and the browser.
export function selectionKeyOf(sel, omit = []) {
  return JSON.stringify(Object.keys(sel || {}).filter((k) => !omit.includes(k)).sort().map((k) => [k, String(sel[k])]));
}
