"use client";

// Tab bar for a product's admin page: the product's own settings, and its Google Merchant tab.
// Pages may pass their own `tabs` ([{ id, label }]); the default is the original two tabs, so
// every page that used this before keeps working unchanged. Arrow keys move between tabs.
import { useRef } from "react";
import s from "./AdminProductTabs.module.css";

const TABS = [
  { id: "details", label: "Product details" },
  { id: "merchant", label: "Google Merchant" },
];

export default function AdminProductTabs({ value, onChange, tabs = TABS, label = "Product sections" }) {
  const ref = useRef(null);
  const onKey = (e) => {
    if (e.key !== "ArrowRight" && e.key !== "ArrowLeft") return;
    const i = tabs.findIndex((t) => t.id === value);
    const next = tabs[(i + (e.key === "ArrowRight" ? 1 : -1) + tabs.length) % tabs.length];
    if (!next) return;
    e.preventDefault();
    onChange(next.id);
    ref.current?.querySelector(`[data-tab="${next.id}"]`)?.focus();
  };
  return (
    <div ref={ref} role="tablist" aria-label={label} className={`${s.tabs} ax-rise d1`} onKeyDown={onKey}>
      {tabs.map(({ id, label: text }) => {
        const active = value === id;
        return (
          <button
            key={id}
            type="button"
            role="tab"
            data-tab={id}
            aria-selected={active}
            tabIndex={active ? 0 : -1}
            onClick={() => onChange(id)}
            className={active ? `${s.tab} ${s.on}` : s.tab}
          >
            {text}
          </button>
        );
      })}
    </div>
  );
}
