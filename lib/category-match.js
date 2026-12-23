// Exact category membership for print products (used by /products and its sidebar counts).
//
// A product belongs to a category when one of its own category references resolves EXACTLY
// (by id, slug or name; never by partial text) to that category or to one of its
// subcategories. This is what makes "Folded Business Cards" show only folded business cards,
// while "Business Cards & Stationery" still shows everything underneath it.
//
// Where a product's category comes from, in priority order:
//   1. categoryOverride (set by an admin): used on its own when it resolves
//   2. categoryId, category, subCategory, categoryIds[]
//   3. sinalite.category (the print supplier's category name, e.g. "Folded Business Cards"), or
//      printCategory, the same value on the cut-down cards sent to the browser (lib/print-catalog.js)
//   4. categoryName

export const normalizeCategoryKey = (v) =>
  String(v ?? "")
    .toLowerCase()
    .replace(/&/g, " and ")
    .replace(/[^a-z0-9]+/g, " ")
    .trim();

export function buildCategoryIndex(categories = []) {
  const byId = new Map();
  const byKey = new Map(); // normalised id / slug / name -> [category ids]
  const children = new Map();
  const addKey = (key, id) => {
    const k = normalizeCategoryKey(key);
    if (!k) return;
    if (!byKey.has(k)) byKey.set(k, []);
    if (!byKey.get(k).includes(id)) byKey.get(k).push(id);
  };
  for (const c of categories) {
    if (!c?.id) continue;
    const id = String(c.id);
    byId.set(id, c);
    addKey(id, id);
    if (c.slug) addKey(c.slug, id);
    if (c.name) addKey(c.name, id);
  }
  for (const c of categories) {
    if (!c?.id || !c.parentId) continue;
    const pid = String(c.parentId);
    if (!children.has(pid)) children.set(pid, []);
    children.get(pid).push(String(c.id));
  }
  return { byId, byKey, children };
}

/** Category ids a reference (id, slug or name) points to: exact matches only. */
export function resolveCategoryRef(ref, index) {
  if (ref === null || ref === undefined || ref === "") return [];
  const raw = String(ref);
  if (index.byId.has(raw)) return [raw];
  return index.byKey.get(normalizeCategoryKey(raw)) || [];
}

/** The category plus every subcategory below it. */
export function categoryWithDescendants(ref, index) {
  const out = new Set();
  const stack = [...resolveCategoryRef(ref, index)];
  while (stack.length) {
    const id = stack.pop();
    if (out.has(id)) continue;
    out.add(id);
    for (const child of index.children.get(id) || []) stack.push(child);
  }
  return out;
}

/** Every category id this product is filed under (exact resolution only). */
export function productCategoryIds(product, index) {
  const override = resolveCategoryRef(product?.categoryOverride, index);
  if (override.length) return new Set(override);
  const refs = [
    product?.categoryId,
    product?.category,
    product?.subCategory,
    ...(Array.isArray(product?.categoryIds) ? product.categoryIds : []),
    product?.sinalite?.category,
    product?.printCategory,
    product?.categoryName,
  ];
  const ids = new Set();
  for (const ref of refs) for (const id of resolveCategoryRef(ref, index)) ids.add(id);
  return ids;
}

/** True when the product sits in the selected category or any of its subcategories. */
export function productInCategory(product, selectedRef, index, selectedSet = null) {
  const targets = selectedSet || categoryWithDescendants(selectedRef, index);
  if (!targets.size) return false;
  for (const id of productCategoryIds(product, index)) if (targets.has(id)) return true;
  return false;
}
