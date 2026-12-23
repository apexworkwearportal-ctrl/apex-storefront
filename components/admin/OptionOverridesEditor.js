"use client";

import { useEffect, useMemo, useState } from "react";
import { Loader2, Eye, EyeOff, Star, ChevronDown } from "lucide-react";
import { buildOptionModel } from "@/lib/product-options";
import { adminFetch } from "@/lib/admin-fetch";
import { Input, Label, Note, Pill, Select, Table } from "@/components/admin/ui";
import s from "./OptionOverridesEditor.module.css";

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

  if (loadError) return <Note tone="bad">{loadError}</Note>;
  if (!autoModel) {
    return (
      <p className="ax-row ax-sub ax-small" style={{ margin: 0 }} aria-busy="true">
        <Loader2 size={14} className="ax-spin" style={{ animation: "ax-spin 1s linear infinite" }} aria-hidden="true" /> Loading supplier options…
      </p>
    );
  }

  return (
    <div className="ax-col" style={{ gap: 12 }}>
      <p className="ax-ter ax-small" style={{ margin: 0 }}>
        Automatic rules run first (single-choice groups hidden, labels cleaned, long lists as dropdowns). These overrides are applied after them.
        Hidden groups stay selected with their default, so pricing and orders still receive every option.
      </p>

      {preview && (
        <Note tone="info">
          <strong>Customer sees: </strong>
          {preview.groups.filter((g) => g.visible).map((g) => `${g.label} (${g.display}, ${g.options.length})`).join(" → ") || "no option groups"}
        </Note>
      )}

      {autoModel.groups.map((g) => {
        const ov = overrides.groups[g.key] || {};
        const optOv = ov.options || {};
        const previewGroup = preview?.groups.find((p) => p.key === g.key);
        return (
          <details key={g.key} className={s.group}>
            <summary className={s.summary}>
              {previewGroup?.visible ? <Eye size={14} aria-label="Shown to customers" /> : <EyeOff size={14} className="ax-ter" aria-label="Hidden from customers" />}
              <b>{previewGroup?.label || g.label}</b>
              <span className="ax-ter ax-small">
                supplier group “{g.key}” · {g.options.length} options
              </span>
              {g.hiddenReason === "single-choice" ? <Pill tone="done" dot={false}>auto-hidden (single choice)</Pill> : null}
              {ov.hidden ? <Pill tone="prod" dot={false}>hidden by admin</Pill> : null}
              <ChevronDown size={15} className={s.chev} aria-hidden="true" />
            </summary>
            <div className={s.body}>
              <div className="ax-grid3" style={{ alignItems: "end" }}>
                <Label label="Group label">
                  <Input value={ov.label || ""} placeholder={g.label} onChange={(e) => setGroup(g.key, { label: e.target.value })} />
                </Label>
                <Label label="Default option">
                  <Select value={ov.defaultOptionId || ""} onChange={(e) => setGroup(g.key, { defaultOptionId: e.target.value || undefined })}>
                    <option value="">Automatic ({g.options.find((o) => o.id === g.defaultOptionId)?.label})</option>
                    {g.options.map((o) => <option key={o.id} value={o.id}>{o.label}</option>)}
                  </Select>
                </Label>
                <label className="ax-check" style={{ paddingBottom: 9 }}>
                  <input type="checkbox" checked={!!ov.hidden} onChange={(e) => setGroup(g.key, { hidden: e.target.checked })} />
                  Hide this group from customers
                </label>
              </div>
              <div className={s.tableBox}>
                <Table head={["Supplier name", "Customer label", "Hide", "★ Recommended"]}>
                  {g.options.map((o) => {
                    const oov = optOv[o.id] || {};
                    return (
                      <tr key={o.id}>
                        <td data-label="Supplier name">{o.name} <span className="ax-ter ax-code">#{o.id}</span></td>
                        <td data-label="Customer label">
                          <Input aria-label={`Customer label for ${o.name}`} value={oov.label || ""} placeholder={o.label} onChange={(e) => setOption(g.key, o.id, { label: e.target.value })} />
                        </td>
                        <td data-label="Hide">
                          <input type="checkbox" className={s.box} aria-label={`Hide ${o.label}`} checked={!!oov.hidden} onChange={(e) => setOption(g.key, o.id, { hidden: e.target.checked })} />
                        </td>
                        <td data-label="Recommended">
                          <span className="ax-row" style={{ gap: 4 }}>
                            <input type="checkbox" className={s.box} aria-label={`Recommend ${o.label}`} checked={!!oov.recommended} onChange={(e) => setOption(g.key, o.id, { recommended: e.target.checked })} />
                            <Star size={12} className="ax-ter" aria-hidden="true" />
                          </span>
                        </td>
                      </tr>
                    );
                  })}
                </Table>
              </div>
            </div>
          </details>
        );
      })}
    </div>
  );
}
