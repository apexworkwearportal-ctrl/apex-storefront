"use client";

// Tab bar for a product's admin page: the product's own settings, and its Google Merchant tab.
import { Settings2, ShoppingBag } from "lucide-react";

const TABS = [
  { id: "details", label: "Product details", Icon: Settings2 },
  { id: "merchant", label: "Google Merchant", Icon: ShoppingBag },
];

export default function AdminProductTabs({ value, onChange }) {
  return (
    <div role="tablist" aria-label="Product sections" style={{ display: "flex", gap: "0.25rem", borderBottom: "1px solid #E2E8F0", marginBottom: "1.5rem" }}>
      {TABS.map(({ id, label, Icon }) => {
        const active = value === id;
        return (
          <button
            key={id}
            type="button"
            role="tab"
            aria-selected={active}
            onClick={() => onChange(id)}
            style={{
              display: "inline-flex", alignItems: "center", gap: "0.4rem", padding: "0.65rem 1rem", fontSize: "0.9rem", fontWeight: 700,
              border: "none", background: "transparent", cursor: "pointer", marginBottom: -1,
              borderBottom: active ? "2px solid #2563EB" : "2px solid transparent", color: active ? "#1D4ED8" : "#64748B",
            }}
          >
            <Icon size={16} /> {label}
          </button>
        );
      })}
    </div>
  );
}
