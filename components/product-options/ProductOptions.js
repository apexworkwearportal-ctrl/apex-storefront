"use client";

import { useEffect, useId, useRef, useState } from "react";
import { Loader2, Check, AlertTriangle, ChevronDown } from "lucide-react";
import { parseQuantity } from "@/lib/product-options";
import { useLang, useT } from "@/components/I18nProvider";
import { localizeOptionLabel } from "@/lib/i18n/sinalite-glossary";

/**
 * Display text for option/group labels in the active language (lib/i18n/sinalite-glossary.js).
 * Display only: the option model, cart lines and orders keep the English labels.
 */
export function useOptionLabel() {
  const lang = useLang();
  return (label) => localizeOptionLabel(label, lang);
}

const money = (n) => `$${Number(n || 0).toFixed(2)}`;
const unitMoney = (n) => {
  const v = Number(n || 0);
  return v >= 0.01 ? `$${v.toFixed(2)}` : `$${v.toFixed(3)}`;
};
const payPrice = (a) => (a ? (a.salePrice ?? a.price) : null);

/** Small line icons for option cards. */
function OptionIcon({ name }) {
  const common = { width: 40, height: 40, viewBox: "0 0 40 40", fill: "none", stroke: "currentColor", strokeWidth: 2, "aria-hidden": true };
  switch (name) {
    case "corner-square":
      return (
        <svg {...common} strokeLinecap="square">
          <path d="M9 15V9h6M25 9h6v6M31 25v6h-6M15 31H9v-6" />
        </svg>
      );
    case "corner-round":
      return (
        <svg {...common} strokeLinecap="round">
          <path d="M9 16v-1a6 6 0 0 1 6-6h1M24 9h1a6 6 0 0 1 6 6v1M31 24v1a6 6 0 0 1-6 6h-1M16 31h-1a6 6 0 0 1-6-6v-1" />
        </svg>
      );
    case "sides-one":
      return (
        <svg {...common} strokeLinejoin="round">
          <rect x="7" y="11" width="26" height="18" rx="2" />
          <path d="M11 17h10M11 21h7" strokeLinecap="round" />
        </svg>
      );
    case "sides-two":
      return (
        <svg {...common} strokeLinejoin="round">
          <rect x="12" y="7" width="22" height="15" rx="2" />
          <rect x="6" y="17" width="22" height="15" rx="2" fill="#fff" />
          <path d="M10 23h9M10 27h6" strokeLinecap="round" />
        </svg>
      );
    case "shape-circle":
      return <svg {...common}><circle cx="20" cy="20" r="12" /></svg>;
    case "shape-oval":
      return <svg {...common}><ellipse cx="20" cy="20" rx="14" ry="9" /></svg>;
    case "shape-square":
      return <svg {...common} strokeLinejoin="round"><rect x="9" y="9" width="22" height="22" rx="1.5" /></svg>;
    case "shape-rectangle":
      return <svg {...common} strokeLinejoin="round"><rect x="6" y="12" width="28" height="16" rx="1.5" /></svg>;
    case "shape-custom":
      return (
        <svg {...common} strokeLinejoin="round">
          <path d="M20 7l3.6 8 8.4.7-6.4 5.6 2 8.2L20 25.2l-7.6 4.3 2-8.2L8 15.7l8.4-.7z" />
        </svg>
      );
    default:
      return null;
  }
}

/** "+$4.20" / "−$3.00" relative to the selected option; null when equal or unknown. */
function priceDelta(prices, optionId, selectedId) {
  if (!prices || optionId === selectedId) return null;
  const here = payPrice(prices[optionId]);
  const base = payPrice(prices[selectedId]);
  if (here === null || base === null || here === undefined || base === undefined) return null;
  const d = Math.round((here - base) * 100) / 100;
  if (Math.abs(d) < 0.005) return null;
  return d > 0 ? `+${money(d)}` : `−${money(-d)}`;
}

/**
 * One option group: big tappable cards for short lists, a simple dropdown list for long ones.
 * `prices` (optional): { [optionId]: { price, salePrice, unitPrice } | null } at the current selection.
 *   Cards show the difference to the selected option; null greys an option out.
 */
export function OptionGroup({ group, value, onChange, prices, disabled = false }) {
  const t = useT();
  const label = useOptionLabel();
  const selectedId = String(value ?? "");

  if (group.display === "dropdown") {
    return <SimpleListPicker group={group} value={value} onChange={onChange} prices={prices} localize />;
  }

  const withIcons = group.options.some((o) => o.icon);
  return (
    <fieldset className="po-group" disabled={disabled}>
      <legend className="po-label">{label(group.label)}</legend>
      <div className={`po-cards po-cards-${Math.min(group.options.length, 4)}${withIcons ? " has-icons" : ""}`} role="radiogroup" aria-label={label(group.label)}>
        {group.options.map((opt) => {
          const unavailable = prices && prices[opt.id] === null;
          const selected = selectedId === opt.id;
          const delta = priceDelta(prices, opt.id, selectedId);
          return (
            <button
              key={opt.id}
              type="button"
              role="radio"
              aria-checked={selected}
              disabled={unavailable}
              onClick={() => onChange(group.key, opt.id)}
              className={`po-card${selected ? " is-selected" : ""}${unavailable ? " is-unavailable" : ""}`}
              title={unavailable ? t("options.notAvailableWithCurrent") : undefined}
            >
              {withIcons && (
                <span className="po-card-icon">{opt.icon ? <OptionIcon name={opt.icon} /> : null}</span>
              )}
              <span className="po-card-text">
                {opt.recommended && <span className="po-badge">{t("options.recommended")}</span>}
                <span className="po-card-label">{label(opt.label)}</span>
                {unavailable ? (
                  <span className="po-card-sub">{t("options.notAvailable")}</span>
                ) : delta ? (
                  <span className={`po-card-delta${delta.startsWith("+") ? "" : " is-less"}`}>{delta}</span>
                ) : null}
              </span>
              {selected && <Check size={14} className="po-card-check" aria-hidden />}
            </button>
          );
        })}
      </div>
    </fieldset>
  );
}

/**
 * A dropdown list (listbox) shared by the quantity and size pickers.
 * Keyboard: ↑/↓, Home/End, Enter/Space to choose, Esc to close, type to jump.
 *   renderValue(option) → trigger content; renderRow(option, { selected }) → row content;
 *   isDisabled(option) → row can't be chosen; matchText(option) → text used for type-to-jump.
 */
function ListPicker({ group, value, onChange, className = "", header, renderValue, renderRow, isDisabled, matchText, groupLabel }) {
  const t = useT();
  const uid = useId();
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(0);
  const rootRef = useRef(null);
  const listRef = useRef(null);
  const typed = useRef({ text: "", at: 0 });
  // Time of the last keyboard choice: the same Enter/Space press must not "click" the trigger and reopen the list.
  const choseAt = useRef(-Infinity);
  const options = group.options;
  const selectedIndex = Math.max(0, options.findIndex((o) => o.id === String(value)));
  const selected = options[selectedIndex];
  const disabledAt = (i) => Boolean(isDisabled?.(options[i]));

  useEffect(() => {
    if (!open) return;
    const onDoc = (e) => { if (!rootRef.current?.contains(e.target)) setOpen(false); };
    document.addEventListener("mousedown", onDoc);
    return () => document.removeEventListener("mousedown", onDoc);
  }, [open]);

  useEffect(() => {
    if (!open) return;
    listRef.current?.focus();
    listRef.current?.querySelector(`[data-index="${active}"]`)?.scrollIntoView({ block: "nearest" });
  }, [open, active]);

  const focusTrigger = () => rootRef.current?.querySelector("button.po-qty-trigger")?.focus();
  const openList = () => { setActive(selectedIndex); setOpen(true); };
  const choose = (i, e) => {
    const o = options[i];
    if (!o || disabledAt(i)) return;
    if (e) choseAt.current = e.timeStamp;
    onChange(group.key, o.id);
    setOpen(false);
    focusTrigger();
  };

  const onTriggerKey = (e) => {
    if (["ArrowDown", "ArrowUp", "Enter", " "].includes(e.key)) { e.preventDefault(); openList(); }
  };
  const onListKey = (e) => {
    if (e.key === "ArrowDown") { e.preventDefault(); setActive((i) => Math.min(options.length - 1, i + 1)); }
    else if (e.key === "ArrowUp") { e.preventDefault(); setActive((i) => Math.max(0, i - 1)); }
    else if (e.key === "Home") { e.preventDefault(); setActive(0); }
    else if (e.key === "End") { e.preventDefault(); setActive(options.length - 1); }
    else if (e.key === "Enter" || e.key === " ") { e.preventDefault(); choose(active, e); }
    else if (e.key === "Escape") { e.preventDefault(); setOpen(false); focusTrigger(); }
    else if (e.key === "Tab") { setOpen(false); }
    else if (e.key.length === 1 && /[\w.]/.test(e.key)) {
      const now = e.timeStamp;
      typed.current = { text: (now - typed.current.at < 800 ? typed.current.text : "") + e.key.toLowerCase(), at: now };
      const text = (o) => String(matchText ? matchText(o) : o.label).toLowerCase();
      const i = options.findIndex((o) => text(o).startsWith(typed.current.text));
      if (i !== -1) setActive(i);
    }
  };

  const labelId = `${uid}-label`;

  return (
    <div className={`po-group po-qty ${className}`} ref={rootRef}>
      <span className="po-label" id={labelId}>{groupLabel ?? group.label}</span>
      <button
        type="button"
        className={`input po-qty-trigger${open ? " is-open" : ""}`}
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-labelledby={`${labelId} ${uid}-value`}
        onClick={(e) => {
          if (e.timeStamp - choseAt.current < 400) return;
          if (open) setOpen(false); else openList();
        }}
        onKeyDown={onTriggerKey}
      >
        <span id={`${uid}-value`} className="po-qty-trigger-main">{selected ? renderValue(selected) : t("options.select")}</span>
        <ChevronDown size={18} className="po-qty-chevron" aria-hidden />
      </button>

      {open && (
        <div className="po-qty-pop">
          {header ? <div className="po-qty-min">{header}</div> : null}
          <ul
            ref={listRef}
            role="listbox"
            tabIndex={-1}
            aria-labelledby={labelId}
            aria-activedescendant={`${uid}-opt-${active}`}
            className="po-qty-list"
            onKeyDown={onListKey}
          >
            {options.map((o, i) => (
              <li
                key={o.id}
                id={`${uid}-opt-${i}`}
                data-index={i}
                role="option"
                aria-selected={i === selectedIndex}
                aria-disabled={disabledAt(i) || undefined}
                className={`po-qty-row${i === selectedIndex ? " is-selected" : ""}${i === active ? " is-active" : ""}${disabledAt(i) ? " is-disabled" : ""}`}
                onMouseEnter={() => setActive(i)}
                onMouseDown={(e) => e.preventDefault()}
                onClick={() => choose(i)}
              >
                {renderRow(o, { selected: i === selectedIndex })}
              </li>
            ))}
          </ul>
        </div>
      )}
    </div>
  );
}

/**
 * Quantity picker in the style of a pricing list: each row shows the quantity, an optional
 * "Recommended" badge, the total price and the price per unit.
 * `prices`: { [optionId]: { price, salePrice, unitPrice } | null } (null = needs another production time)
 */
export function QuantityPicker({ group, value, onChange, prices, loading = false }) {
  const t = useT();
  const label = useOptionLabel();
  const qtyText = (o) => {
    const n = Number(o.value) || parseQuantity(o.name);
    return Number.isFinite(n) ? n.toLocaleString("en-CA") : label(o.label);
  };
  const minQty = group.options.length ? qtyText(group.options[0]) : "";
  return (
    <ListPicker
      group={group}
      groupLabel={label(group.label)}
      value={value}
      onChange={onChange}
      header={t("options.minimum", { qty: minQty })}
      matchText={(o) => String(parseQuantity(o.name))}
      renderValue={(o) => {
        const p = prices?.[o.id];
        return (
          <>
            <span className="po-qty-value">{qtyText(o)}</span>
            {p && <span className="po-qty-each">{t("options.each", { price: unitMoney(p.unitPrice) })}</span>}
          </>
        );
      }}
      renderRow={(o) => {
        const p = prices ? prices[o.id] : undefined;
        return (
          <>
            <span className="po-qty-q">
              {qtyText(o)}
              {o.recommended && <span className="po-qty-badge">{t("options.recommended")}</span>}
            </span>
            {p ? (
              <>
                <span className="po-qty-price">{money(payPrice(p))}</span>
                <span className="po-qty-unit">{t("options.each", { price: unitMoney(p.unitPrice) })}</span>
              </>
            ) : p === null ? (
              <span className="po-qty-note">{t("options.longerProduction")}</span>
            ) : (
              <span className="po-qty-note">{loading ? <Loader2 size={14} className="po-spin" aria-label={t("options.loadingPrice")} /> : ""}</span>
            )}
          </>
        );
      }}
    />
  );
}

/**
 * A plain list for long option groups (sizes, etc.): one line per option, a check on the
 * selected one, "Not available" on options that can't be made with the other choices.
 * localize: show print option labels in the active language (lib/i18n/sinalite-glossary.js);
 * off by default, so other lists (apparel sorting, filters) show their labels as given.
 */
export function SimpleListPicker({ group, value, onChange, prices, localize = false }) {
  const t = useT();
  const optionLabel = useOptionLabel();
  const label = localize ? optionLabel : (s) => s;
  const unavailable = (o) => Boolean(prices) && prices[o.id] === null;
  return (
    <ListPicker
      group={group}
      groupLabel={label(group.label)}
      value={value}
      onChange={onChange}
      className="po-simple"
      isDisabled={unavailable}
      matchText={localize ? (o) => label(o.label) : undefined}
      renderValue={(o) => <span className="po-qty-value">{label(o.label)}</span>}
      renderRow={(o, { selected }) => (
        <>
          <span className="po-simple-label">
            {label(o.label)}
            {o.recommended && <span className="po-qty-badge">{t("options.recommended")}</span>}
          </span>
          {unavailable(o) ? (
            <span className="po-simple-note">{t("options.notAvailable")}</span>
          ) : selected ? (
            <Check size={18} className="po-simple-check" aria-hidden />
          ) : null}
        </>
      )}
    />
  );
}

/**
 * The single price block.
 * status: "loading" | "ok" | "unavailable" | "finding" | "error" | "incomplete"
 */
export function PriceBlock({ status, price, salePrice, saleDiscountPercent, quantity, unitPrice, turnaroundLabel, message }) {
  const t = useT();
  const label = useOptionLabel();
  const hasSale = salePrice !== null && salePrice !== undefined && Number(salePrice) < Number(price);
  return (
    <div className="po-price" aria-live="polite">
      {status === "ok" ? (
        <>
          <div className="po-price-row">
            <span className={`po-price-main${hasSale ? " is-sale" : ""}`}>{money(hasSale ? salePrice : price)}</span>
            <span className="po-price-cad">CAD</span>
            {hasSale && <span className="po-price-was">{money(price)}</span>}
            {hasSale && saleDiscountPercent ? <span className="po-price-off">{t("options.percentOff", { pct: saleDiscountPercent })}</span> : null}
          </div>
          <p className="po-price-meta">
            {quantity ? t("options.units", { count: Number(quantity), qty: Number(quantity).toLocaleString("en-CA") }) : null}
            {unitPrice ? ` · ${t("options.each", { price: unitMoney(unitPrice) })}` : null}
            {turnaroundLabel ? ` · ${label(turnaroundLabel)}` : null}
          </p>
        </>
      ) : status === "unavailable" || status === "error" ? (
        <div className="po-price-alert">
          <AlertTriangle size={16} aria-hidden />
          <span>{message || t("options.comboUnavailable")}</span>
        </div>
      ) : status === "incomplete" ? (
        <p className="po-price-meta">{t("options.chooseToSeePrice")}</p>
      ) : (
        <div className="po-price-loading">
          <Loader2 size={16} className="po-spin" aria-hidden />
          {status === "finding" ? t("options.findingOption") : t("options.updatingPrice")}
        </div>
      )}
    </div>
  );
}

/** Mobile-only sticky bar with the current price and a Continue button. */
export function StickyPriceBar({ visible, status, price, salePrice, onContinue, label }) {
  const t = useT();
  if (!visible) return null;
  const hasSale = salePrice !== null && salePrice !== undefined && Number(salePrice) < Number(price);
  return (
    <div className="po-sticky" role="region" aria-label={t("options.priceSummary")}>
      <div className="po-sticky-price">
        {status === "ok" ? (
          <>
            <strong className={hasSale ? "is-sale" : ""}>{money(hasSale ? salePrice : price)}</strong>
            <span>CAD</span>
          </>
        ) : status === "unavailable" || status === "error" ? (
          <span className="po-sticky-muted">{t("options.notAvailable")}</span>
        ) : (
          <span className="po-sticky-muted"><Loader2 size={14} className="po-spin" aria-hidden /> {t("options.pricing")}</span>
        )}
      </div>
      <button type="button" className="btn btn-primary po-sticky-btn" onClick={onContinue} disabled={status !== "ok"}>
        {label ?? t("options.continue")}
      </button>
    </div>
  );
}
