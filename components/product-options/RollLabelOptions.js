"use client";

// Options for SinaLite roll labels (see lib/roll-labels.js): shape cards, a typed-in size
// (or a diameter list for circles), then material, ink, finish, quantity and roll details.
// The selection lives in the page's `selectedOptions`; every change goes through onChange(key, value).

import { useState } from "react";
import { OptionGroup, QuantityPicker, SimpleListPicker } from "@/components/product-options/ProductOptions";
import { useT } from "@/components/I18nProvider";
import { isBlockedCombination, parseInches, shapeValue } from "@/lib/roll-labels";

function SizeInput({ id, label, value, onChange, error, size }) {
  const t = useT();
  // Keep what the customer types (e.g. "2." or "1 1/2") while it is being typed.
  const [text, setText] = useState(value ?? "");
  const [seen, setSeen] = useState(value);
  if (seen !== value) {
    // The value changed from outside (e.g. Square copies the width): show it unless it is what was typed.
    setSeen(value);
    if (parseInches(text) !== parseInches(value)) setText(value ?? "");
  }
  return (
    <label className="rl-size-field" htmlFor={id}>
      <span className="rl-size-label">{label}</span>
      <span className={`rl-size-box${error ? " has-error" : ""}`}>
        <input
          id={id}
          className="rl-size-input"
          type="text"
          inputMode="decimal"
          autoComplete="off"
          value={text}
          aria-invalid={Boolean(error)}
          aria-describedby={error ? `${id}-error` : `${id}-hint`}
          onChange={(e) => {
            setText(e.target.value);
            onChange(e.target.value.trim());
          }}
          onBlur={() => {
            const n = parseInches(text);
            if (Number.isFinite(n)) setText(String(Math.round(n * 1000) / 1000));
          }}
        />
        <span className="rl-size-unit" aria-hidden>{t("options.roll.inchUnit")}</span>
      </span>
      {error ? (
        <span id={`${id}-error`} className="rl-size-error" role="alert">{error}</span>
      ) : (
        <span id={`${id}-hint`} className="rl-size-hint">{t("options.roll.sizeRange", { min: size.min, max: size.max })}</span>
      )}
    </label>
  );
}

export default function RollLabelOptions({ model, value, onChange, issues = {} }) {
  const t = useT();
  const shape = shapeValue(model, value);
  const stockGroup = model.groups.find((g) => g.supplierName === "stock");
  const colorGroup = model.groups.find((g) => g.supplierName === "color");
  const foodGroup = model.groups.find((g) => g.supplierName === "foodlabel");
  const foodYes = foodGroup?.options.find((o) => o.id === String(value?.[foodGroup.key]))?.value === "Yes";

  // Ink options that can't be printed on the chosen material are shown as "Not available".
  const colorPrices = colorGroup && stockGroup
    ? Object.fromEntries(colorGroup.options.filter((o) => isBlockedCombination(model, value?.[stockGroup.key], o.id)).map((o) => [o.id, null]))
    : undefined;

  const changeStock = (key, id) => {
    onChange(key, id);
    // Switch away from an ink that the new material doesn't allow.
    if (colorGroup && isBlockedCombination(model, id, value?.[colorGroup.key])) {
      const ok = colorGroup.options.find((o) => !isBlockedCombination(model, id, o.id));
      if (ok) onChange(colorGroup.key, ok.id);
    }
  };

  const changeShape = (key, id) => {
    onChange(key, id);
    const next = model.groups.find((g) => g.key === key)?.options.find((o) => o.id === id)?.value;
    if (next === "square" && value?.width) onChange("length", value.width);
  };

  const stockInfo = stockGroup ? model.stockInfo?.[String(value?.[stockGroup.key])] : null;

  const sizeBlock = shape === "circle" && model.diameter ? (
    <SimpleListPicker
      group={{ key: model.diameter.key, label: t("options.roll.diameter"), options: model.diameter.options }}
      value={value?.[model.diameter.key]}
      onChange={onChange}
    />
  ) : model.hasWidthLength && shape ? (
    <fieldset className="po-group">
      <legend className="po-label">{t("options.roll.sizeInches")}</legend>
      <div className="rl-size-row">
        <SizeInput
          id="rl-width"
          label={shape === "square" ? t("options.roll.widthHeight") : t("options.roll.width")}
          value={value?.width}
          size={model.size}
          error={issues.width}
          onChange={(v) => {
            onChange("width", v);
            if (shape === "square") onChange("length", v);
          }}
        />
        {shape !== "square" && (
          <>
            <span className="rl-size-x" aria-hidden>×</span>
            <SizeInput id="rl-length" label={t("options.roll.height")} value={value?.length} size={model.size} error={issues.length} onChange={(v) => onChange("length", v)} />
          </>
        )}
      </div>
    </fieldset>
  ) : null;

  return (
    <div className="rl-options">
      {model.groups.map((group) => {
        if (group.supplierName === "foodcontact" && !foodYes) return null;
        let control;
        if (group.supplierName === "qty") {
          control = <QuantityPicker group={group} value={value?.[group.key]} onChange={onChange} />;
        } else if (group.supplierName === "stock") {
          control = (
            <>
              <SimpleListPicker group={group} value={value?.[group.key]} onChange={changeStock} localize />
              {stockInfo?.best_uses && <p className="po-note rl-stock-note">{stockInfo.best_uses}</p>}
            </>
          );
        } else {
          const g = {
            ...group,
            options: group.options.filter((o) => !o.placeholder),
            display: group.display === "dropdown" ? "dropdown" : "cards",
          };
          control = (
            <OptionGroup
              group={g}
              value={value?.[group.key]}
              onChange={group.supplierName === "shape" ? changeShape : onChange}
              prices={group.supplierName === "color" ? colorPrices : undefined}
            />
          );
        }
        return (
          <div key={group.key} className="rl-group">
            {control}
            {issues[group.key] && group.supplierName !== "shape" && (
              <p className="rl-issue" role="alert">{issues[group.key]}</p>
            )}
            {group.supplierName === "shape" && sizeBlock}
            {group.supplierName === "shape" && issues.size && <p className="rl-issue" role="alert">{issues.size}</p>}
          </div>
        );
      })}
    </div>
  );
}
