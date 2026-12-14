"use client";

import { useEffect, useMemo, useState } from "react";
import { Loader2, Eye, EyeOff, Star } from "lucide-react";
import { buildOptionModel } from "@/lib/product-options";
import { adminFetch } from "@/lib/admin-fetch";

/**
 * Per-product overrides for the customer option configurator (products/{id}.optionOverrides).
 * value: { groups: { [groupName]: { hidden?, label?, defaultOptionId?, options?: { [optionId]: { hidden?, label?, recommended? } } } } }
 * Changes are only kept in the form until the product is saved.
 */
export default function OptionOverridesEditor({ productId, value, onChange }) {
  const [rawGroups, setRawGroups] = useState(null);
  const [autoModel, setAutoModel] = useState(null);
  const [loadError, setLoadError] = useState("");

  useEffect(() => {
    let cancelled = false;
    adminFetch(`/api/product/${productId}/options?raw=1`)
      .then((r) => r.json().then((d) => ({ ok: r.ok, d })))
      .then(({ ok, d }) => {
        if (cancelled) return;
        if (!ok) throw new Error(d.error || "Failed to load supplier options");
        setRawGroups(d.rawGroups);
        setAutoModel(d.autoModel);
      })
      .catch((e) => !cancelled && setLoadError(e.message));
    return () => { cancelled = true; };
  }, [productId]);

  const overrides = value && value.groups ? value : { groups: {} };
  const preview = useMemo(() => (rawGroups ? buildOptionModel(rawGroups, overrides) : null), [rawGroups, overrides]);

  const setGroup = (groupKey, patch) => {
    const prev = overrides.groups[groupKey] || {};
    onChange({ groups: { ...overrides.groups, [groupKey]: { ...prev, ...patch } } });
  };
  const setOption = (groupKey, optionId, patch) => {
    const prev = overrides.groups[groupKey] || {};
    const prevOpts = prev.options || {};
    setGroup(groupKey, { options: { ...prevOpts, [optionId]: { ...(prevOpts[optionId] || {}), ...patch } } });
  };

  if (loadError) return <p style={{ color: "hsl(var(--destructive-hsl))", fontSize: "0.85rem" }}>{loadError}</p>;
  if (!autoModel) {
    return (
      <p style={{ display: "flex", alignItems: "center", gap: "0.4rem", fontSize: "0.85rem", color: "hsl(var(--muted-hsl))" }}>
        <Loader2 size={14} className="po-spin" /> Loading supplier options…
      </p>
    );
  }

  const cell = { padding: "0.35rem 0.5rem", borderBottom: "1px solid hsl(var(--border-hsl))", fontSize: "0.8rem", verticalAlign: "middle" };

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: "1rem" }}>
      <p style={{ fontSize: "0.8rem", color: "hsl(var(--muted-hsl))", margin: 0 }}>
        Automatic rules run first (single-choice groups hidden, labels cleaned, long lists as dropdowns). These overrides are applied after them.
        Hidden groups stay selected with their default, so pricing and orders still receive every option.
      </p>

      {preview && (
        <div style={{ fontSize: "0.8rem", background: "hsl(var(--secondary-hsl) / 0.4)", borderRadius: 8, padding: "0.6rem 0.8rem" }}>
          <strong>Customer sees: </strong>
          {preview.groups.filter((g) => g.visible).map((g) => `${g.label} (${g.display}, ${g.options.length})`).join(" → ") || "no option groups"}
        </div>
      )}

      {autoModel.groups.map((g) => {
        const ov = overrides.groups[g.key] || {};
        const optOv = ov.options || {};
        const previewGroup = preview?.groups.find((p) => p.key === g.key);
        return (
          <details key={g.key} style={{ border: "1px solid hsl(var(--border-hsl))", borderRadius: 8 }}>
            <summary style={{ cursor: "pointer", padding: "0.6rem 0.8rem", fontWeight: 700, fontSize: "0.88rem", display: "flex", gap: "0.5rem", alignItems: "center", flexWrap: "wrap" }}>
              {previewGroup?.visible ? <Eye size={14} /> : <EyeOff size={14} style={{ color: "hsl(var(--muted-hsl))" }} />}
              {previewGroup?.label || g.label}
              <span style={{ fontWeight: 500, color: "hsl(var(--muted-hsl))" }}>
                supplier group “{g.key}” · {g.options.length} options
                {g.hiddenReason === "single-choice" ? " · auto-hidden (single choice)" : ""}
                {ov.hidden ? " · hidden by admin" : ""}
              </span>
            </summary>
            <div style={{ padding: "0 0.8rem 0.8rem", display: "flex", flexDirection: "column", gap: "0.6rem" }}>
              <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(200px, 1fr))", gap: "0.6rem" }}>
                <label className="label" style={{ fontSize: "0.78rem" }}>
                  Group label
                  <input className="input" value={ov.label || ""} placeholder={g.label} onChange={(e) => setGroup(g.key, { label: e.target.value })} />
                </label>
                <label className="label" style={{ fontSize: "0.78rem" }}>
                  Default option
                  <select className="input" value={ov.defaultOptionId || ""} onChange={(e) => setGroup(g.key, { defaultOptionId: e.target.value || undefined })}>
                    <option value="">Automatic ({g.options.find((o) => o.id === g.defaultOptionId)?.label})</option>
                    {g.options.map((o) => <option key={o.id} value={o.id}>{o.label}</option>)}
                  </select>
                </label>
                <label style={{ display: "flex", alignItems: "center", gap: "0.4rem", fontSize: "0.8rem", fontWeight: 600, alignSelf: "end", paddingBottom: "0.6rem" }}>
                  <input type="checkbox" checked={!!ov.hidden} onChange={(e) => setGroup(g.key, { hidden: e.target.checked })} />
                  Hide this group from customers
                </label>
              </div>
              <div style={{ maxHeight: 320, overflow: "auto", border: "1px solid hsl(var(--border-hsl))", borderRadius: 6 }}>
                <table style={{ width: "100%", borderCollapse: "collapse" }}>
                  <thead>
                    <tr style={{ background: "hsl(var(--secondary-hsl) / 0.5)", textAlign: "left" }}>
                      <th style={cell}>Supplier name</th>
                      <th style={cell}>Customer label</th>
                      <th style={{ ...cell, textAlign: "center" }}>Hide</th>
                      <th style={{ ...cell, textAlign: "center" }}><Star size={12} /> Recommended</th>
                    </tr>
                  </thead>
                  <tbody>
                    {g.options.map((o) => {
                      const oov = optOv[o.id] || {};
                      return (
                        <tr key={o.id}>
                          <td style={cell}>{o.name} <span style={{ color: "hsl(var(--muted-hsl))" }}>#{o.id}</span></td>
                          <td style={cell}>
                            <input className="input" style={{ padding: "0.3rem 0.5rem", fontSize: "0.8rem" }} value={oov.label || ""} placeholder={o.label} onChange={(e) => setOption(g.key, o.id, { label: e.target.value })} />
                          </td>
                          <td style={{ ...cell, textAlign: "center" }}>
                            <input type="checkbox" aria-label={`Hide ${o.label}`} checked={!!oov.hidden} onChange={(e) => setOption(g.key, o.id, { hidden: e.target.checked })} />
                          </td>
                          <td style={{ ...cell, textAlign: "center" }}>
                            <input type="checkbox" aria-label={`Recommend ${o.label}`} checked={!!oov.recommended} onChange={(e) => setOption(g.key, o.id, { recommended: e.target.checked })} />
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </div>
          </details>
        );
      })}
    </div>
  );
}
