"use client";

// One category picker for every apparel admin screen, built from the same tree as the Custom
// Apparel menu (lib/apparel-taxonomy.js): Department › Category › Subcategory.
// Values are taxonomy keys: "tops", "tops/t-shirts", "tops/t-shirts/short-sleeves".
import { APPAREL_TAXONOMY } from "@/lib/apparel-taxonomy";

const NBSP = " ";

/**
 * leading: options shown first, e.g. [{ value: "", label: "All categories" }]
 * includeShopBy: also list Personal Protection / Responsible Products
 */
export default function TaxonomySelect({ value, onChange, leading = [], includeShopBy = true, style, className, ...rest }) {
  const tree = APPAREL_TAXONOMY.filter((d) => includeShopBy || !d.shopBy);
  return (
    <select className={className ? `ax-select ${className}` : "ax-select"} value={value ?? ""} onChange={(e) => onChange(e.target.value)} style={{ minWidth: 200, ...style }} {...rest}>
      {leading.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
      {tree.map((top) => (
        <optgroup key={top.id} label={top.shopBy ? `Shop by: ${top.name}` : top.name}>
          <option value={top.id}>{top.name} (all)</option>
          {top.children.flatMap((sub) => [
            <option key={sub.id} value={`${top.id}/${sub.id}`}>{NBSP}{NBSP}{sub.name}{sub.children?.length ? " (all)" : ""}</option>,
            ...(sub.children || []).map((leaf) => (
              <option key={leaf.id} value={`${top.id}/${sub.id}/${leaf.id}`}>{NBSP.repeat(6)}{sub.name} › {leaf.name}</option>
            )),
          ])}
        </optgroup>
      ))}
    </select>
  );
}
