"use client";

// Apex admin UI kit: React pieces for the design in docs/admin-redesign (styles: admin/admin.css).
// Presentation only. No data fetching and no business rules live here, so pages keep their own
// logic and every action still goes through the same API routes as before.

import { createContext, forwardRef, useCallback, useContext, useEffect, useId, useRef, useState } from "react";
import { createPortal } from "react-dom";
import Link from "next/link";
import { AlertTriangle, CheckCircle2, Info, Loader2, Lock, X, XCircle } from "lucide-react";

const cx = (...parts) => parts.filter(Boolean).join(" ");

/* ---------------- Page header ---------------- */
export function PageHeader({ title, subtitle, actions, children, className }) {
  return (
    <header className={cx("ax-page-head ax-rise", className)}>
      <div style={{ minWidth: 0 }}>
        <h1 className="ax-lt1">{title}</h1>
        {subtitle ? <p>{subtitle}</p> : null}
        {children}
      </div>
      {actions ? <div className="ax-page-actions">{actions}</div> : null}
    </header>
  );
}

/* ---------------- Cards ---------------- */
export function Card({ as: Tag = "section", className, pad, children, ...rest }) {
  return <Tag className={cx("ax-card", pad && "ax-card-pad", className)} {...rest}>{children}</Tag>;
}
export function CardHead({ title, sub, right, className }) {
  return (
    <div className={cx("ax-card-head", className)}>
      <div style={{ minWidth: 0 }}>
        {typeof title === "string" ? <h2 className="ax-t3">{title}</h2> : title}
        {sub ? <div className="ax-ter ax-small" style={{ marginTop: 2 }}>{sub}</div> : null}
      </div>
      {right ? <div className="ax-row">{right}</div> : null}
    </div>
  );
}
export function Stat({ label, value, foot, tone, className }) {
  return (
    <div className={cx("ax-card ax-lift ax-rise", className)} style={{ padding: "16px 18px", display: "flex", flexDirection: "column", gap: 6 }}>
      <span className="ax-cap">{label}</span>
      <span className="ax-num" style={{ fontSize: 28, lineHeight: "34px", fontWeight: 700, letterSpacing: "-.025em" }}>{value}</span>
      {foot ? <span className={cx("ax-small", tone === "up" ? "ax-ok" : tone === "down" ? "ax-bad" : "ax-ter")}>{foot}</span> : null}
    </div>
  );
}

/* ---------------- Buttons ---------------- */
const VARIANTS = { primary: "ax-btn-p", p: "ax-btn-p", tinted: "ax-btn-t", t: "ax-btn-t", ghost: "ax-btn-g", g: "ax-btn-g", plain: "ax-btn-pl", pl: "ax-btn-pl", danger: "ax-btn-d", d: "ax-btn-d", dangerSolid: "ax-btn-dp", ink: "ax-btn-ink", default: "" };

export const Button = forwardRef(function Button({ variant = "default", size, href, icon: Icon, iconRight: IconRight, loading, disabled, className, children, type = "button", external, ...rest }, ref) {
  const cls = cx("ax-btn", VARIANTS[variant] ?? "", size === "lg" && "ax-btn-lg", size === "sm" && "ax-btn-sm", !children && "ax-btn-icon", className);
  const inner = (
    <>
      {loading ? <Loader2 size={14} className="ax-spin" aria-hidden="true" /> : Icon ? <Icon size={size === "sm" ? 13 : 15} aria-hidden="true" /> : null}
      {children}
      {IconRight ? <IconRight size={14} aria-hidden="true" /> : null}
    </>
  );
  if (href && !disabled) {
    if (external) return <a ref={ref} href={href} className={cls} target="_blank" rel="noopener noreferrer" {...rest}>{inner}</a>;
    return <Link ref={ref} href={href} className={cls} {...rest}>{inner}</Link>;
  }
  return <button ref={ref} type={type} className={cls} disabled={disabled || loading} aria-busy={loading || undefined} {...rest}>{inner}</button>;
});

/* ---------------- Pills ---------------- */
// Order status -> design colour. Covers print + apparel ids and the older aliases.
const STATUS_CLASS = {
  pending_apparel_fulfillment: "s-received", received: "s-received", paid: "s-received", confirmed: "s-received",
  blanks_ordered: "s-blanks",
  in_production: "s-prod", processing: "s-prod", in_house: "s-prod", printing: "s-prod",
  ready_to_pickup: "s-ready", ready_for_pickup: "s-ready",
  shipped: "s-shipped", in_transit: "s-shipped",
  delivered: "s-done", completed: "s-done",
  pending: "s-pending", pending_submission: "s-pending", pending_payment: "s-pending", payment_pending: "s-pending", awaiting_artwork: "s-pending", unpaid: "s-pending",
  submitted: "s-sub", submitted_to_sinalite: "s-sub", sinalite: "s-sub",
  cancelled: "s-cancel", canceled: "s-cancel", refunded: "s-cancel", failed: "s-cancel",
};
export function statusClass(status) {
  return STATUS_CLASS[String(status || "").toLowerCase()] || "s-done";
}
export function Pill({ tone, status, dot = true, className, children, ...rest }) {
  return <span className={cx("ax-pill", dot && "dot", tone ? `s-${tone}` : status ? statusClass(status) : "", className)} {...rest}>{children}</span>;
}

export function Chip({ on, count, className, children, ...rest }) {
  return (
    <button type="button" className={cx("ax-chip", on && "on", className)} aria-pressed={on ? "true" : "false"} {...rest}>
      {children}{count != null ? <span className="n ax-num">{count}</span> : null}
    </button>
  );
}

/** Segmented control: options [{value,label}] */
export function Segmented({ options, value, onChange, label, className }) {
  return (
    <div className={cx("ax-seg", className)} role="radiogroup" aria-label={label}>
      {options.map((o) => (
        <button key={o.value} type="button" role="radio" aria-checked={value === o.value} className={value === o.value ? "on" : ""} onClick={() => onChange(o.value)}>{o.label}</button>
      ))}
    </div>
  );
}

/* ---------------- Form controls ---------------- */
export function Label({ label, help, children, className, htmlFor, style }) {
  return (
    <label className={cx("ax-label", className)} htmlFor={htmlFor} style={style}>
      {label ? <span>{label}</span> : null}
      {children}
      {help ? <small>{help}</small> : null}
    </label>
  );
}
export const Input = forwardRef(function Input({ className, invalid, ...rest }, ref) {
  return <input ref={ref} className={cx("ax-input", invalid && "invalid", className)} {...rest} />;
});
export const Select = forwardRef(function Select({ className, children, ...rest }, ref) {
  return <select ref={ref} className={cx("ax-select", className)} {...rest}>{children}</select>;
});
export const Textarea = forwardRef(function Textarea({ className, ...rest }, ref) {
  return <textarea ref={ref} className={cx("ax-textarea", className)} {...rest} />;
});
export function Switch({ checked, onChange, label, disabled, id, className }) {
  return (
    <button type="button" id={id} role="switch" aria-checked={checked ? "true" : "false"} aria-label={typeof label === "string" ? label : undefined} disabled={disabled} className={cx("ax-switch", className)} onClick={() => !disabled && onChange?.(!checked)} />
  );
}
export function SwitchRow({ title, sub, checked, onChange, disabled }) {
  const id = useId();
  return (
    <div className="ax-switch-row">
      <label htmlFor={id} style={{ display: "flex", flexDirection: "column", gap: 2, cursor: disabled ? "default" : "pointer", minWidth: 0 }}>
        <b style={{ fontSize: 13.5, fontWeight: 600 }}>{title}</b>
        {sub ? <span className="ax-ter ax-small">{sub}</span> : null}
      </label>
      <Switch id={id} checked={checked} onChange={onChange} disabled={disabled} label={typeof title === "string" ? title : undefined} />
    </div>
  );
}

/* ---------------- States ---------------- */
const NOTE_ICON = { ok: CheckCircle2, warn: AlertTriangle, bad: XCircle, info: Info, int: Lock };
export function Note({ tone = "info", title, children, className, action }) {
  const Icon = NOTE_ICON[tone] || Info;
  return (
    <div className={cx("ax-note", tone, className)} role={tone === "bad" ? "alert" : "status"}>
      <Icon size={16} aria-hidden="true" />
      <div style={{ flex: 1, minWidth: 0 }}>
        {title ? <b style={{ display: "block", marginBottom: children ? 2 : 0 }}>{title}</b> : null}
        {children}
      </div>
      {action}
    </div>
  );
}
export function Empty({ icon: Icon, title, children, action }) {
  return (
    <div className="ax-empty">
      {Icon ? <Icon size={28} aria-hidden="true" /> : null}
      {title ? <b>{title}</b> : null}
      {children ? <span className="ax-small" style={{ maxWidth: 420 }}>{children}</span> : null}
      {action}
    </div>
  );
}
export function ErrorState({ title = "Something went wrong", children, onRetry }) {
  return (
    <div className="ax-empty" role="alert">
      <XCircle size={28} style={{ color: "var(--red)" }} aria-hidden="true" />
      <b>{title}</b>
      {children ? <span className="ax-small" style={{ maxWidth: 460 }}>{children}</span> : null}
      {onRetry ? <Button variant="ghost" onClick={onRetry}>Try again</Button> : null}
    </div>
  );
}
export function Skeleton({ w = "100%", h = 14, r = 8, style }) {
  return <span className="ax-skel" aria-hidden="true" style={{ width: w, height: h, borderRadius: r, ...style }} />;
}
export function SkeletonCard({ rows = 4 }) {
  return (
    <div className="ax-card ax-card-pad" aria-busy="true" aria-label="Loading">
      <Skeleton w="40%" h={16} />
      <div style={{ display: "flex", flexDirection: "column", gap: 10, marginTop: 16 }}>
        {Array.from({ length: rows }, (_, i) => <Skeleton key={i} w={`${90 - i * 8}%`} />)}
      </div>
    </div>
  );
}
export function SkeletonPage({ cards = 3 }) {
  return (
    <div className="ax-col" style={{ gap: 16 }} aria-busy="true" aria-label="Loading">
      <Skeleton w={260} h={32} r={10} />
      <div className="ax-grid4">{Array.from({ length: 4 }, (_, i) => <Skeleton key={i} h={92} r={14} />)}</div>
      {Array.from({ length: cards }, (_, i) => <SkeletonCard key={i} />)}
    </div>
  );
}

/* ---------------- Production progress (internal) ---------------- */
// Staff only. Never render this on anything a customer sees (emails, portal, print outs for customers).
export function InternalTag() {
  return <span className="ax-internal"><Lock size={11} aria-hidden="true" />Internal · staff only</span>;
}
export function ProductionProgress({ steps, current, title = "Production progress", right }) {
  const idx = Math.max(0, steps.findIndex((s) => (s.id ?? s) === current));
  return (
    <section className="ax-card ax-card-pad ax-ptrack" aria-label={`${title} (internal, staff only)`}>
      <div className="ax-spread">
        <div className="ax-row"><h2 className="ax-t3">{title}</h2><InternalTag /></div>
        {right}
      </div>
      <div className="ax-ptrack-steps">
        {steps.map((s, i) => (
          <div key={s.id ?? s} className={cx("ax-ptrack-step", i < idx && "done", i === idx && "now")}>
            <div className="ax-ptrack-seg" />
            <span>{s.label ?? s}</span>
          </div>
        ))}
      </div>
      <div className="ax-ptrack-now">Step {idx + 1} of {steps.length}: {steps[idx]?.label ?? steps[idx]}</div>
    </section>
  );
}
export function Steps({ steps, current }) {
  return (
    <div className="ax-row" style={{ gap: 14 }}>
      {steps.map((s, i) => <span key={s} className={cx("ax-step", i < current && "done", i === current && "now")}><i>{i < current ? "✓" : i + 1}</i>{s}</span>)}
    </div>
  );
}

/* ---------------- Sheet (pop-up) ---------------- */
// Dialog with focus trap, Escape to close, page scroll lock; bottom sheet on phones (CSS).
// Open sheets, newest last: only the top one reacts to Escape and Tab (a confirm over a pop-up
// closes alone). onClose/busy are read through refs so an inline onClose never re-runs the setup.
const SHEET_STACK = [];
export function Sheet({ open, onClose, title, subtitle, icon: Icon, tone, footer, children, width, closeLabel = "Close", busy, labelledBy }) {
  const ref = useRef(null);
  const titleId = useId();
  const lastFocus = useRef(null);
  const onCloseRef = useRef(onClose);
  const busyRef = useRef(busy);
  useEffect(() => { onCloseRef.current = onClose; busyRef.current = busy; });
  useEffect(() => {
    if (!open) return undefined;
    const token = {};
    SHEET_STACK.push(token);
    lastFocus.current = document.activeElement;
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    const t = setTimeout(() => {
      const el = ref.current?.querySelector("[autofocus],input:not([type=hidden]):not([disabled]),select,textarea,button:not([disabled])");
      (el || ref.current)?.focus?.();
    }, 30);
    const onKey = (e) => {
      if (SHEET_STACK[SHEET_STACK.length - 1] !== token) return;
      if (e.key === "Escape" && !busyRef.current) { e.stopPropagation(); onCloseRef.current?.(); }
      if (e.key === "Tab" && ref.current) {
        const f = [...ref.current.querySelectorAll("a[href],button:not([disabled]),input:not([disabled]),select:not([disabled]),textarea:not([disabled]),[tabindex]:not([tabindex='-1'])")].filter((n) => n.offsetParent !== null);
        if (!f.length) return;
        const first = f[0], last = f[f.length - 1];
        if (e.shiftKey && document.activeElement === first) { e.preventDefault(); last.focus(); }
        else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus(); }
      }
    };
    document.addEventListener("keydown", onKey, true);
    return () => {
      clearTimeout(t);
      const i = SHEET_STACK.indexOf(token);
      if (i >= 0) SHEET_STACK.splice(i, 1);
      document.body.style.overflow = SHEET_STACK.length ? "hidden" : prev;
      document.removeEventListener("keydown", onKey, true);
      lastFocus.current?.focus?.();
    };
  }, [open]);
  if (!open || typeof document === "undefined") return null;
  const root = document.querySelector(".ax") || document.body;
  return createPortal(
    <div className="ax-sheet-back" onMouseDown={(e) => { if (e.target === e.currentTarget && !busy) onClose?.(); }}>
      <div ref={ref} className={cx("ax-sheet", width)} role="dialog" aria-modal="true" aria-labelledby={labelledBy || titleId} tabIndex={-1}>
        <span className="ax-grab" aria-hidden="true" />
        <div className="ax-sheet-head">
          {Icon ? <span className={cx("ax-sheet-ic", tone === "bad" && "bad")}><Icon size={18} aria-hidden="true" /></span> : null}
          <div className="ax-sheet-title"><b id={titleId}>{title}</b>{subtitle ? <span>{subtitle}</span> : null}</div>
          <Button variant="ghost" size="sm" icon={X} aria-label={closeLabel} onClick={onClose} disabled={busy} />
        </div>
        <div className="ax-sheet-body ax-sheet-scroll">{children}</div>
        {footer ? <div className="ax-sheet-foot">{footer}</div> : null}
      </div>
    </div>,
    root,
  );
}

/* ---------------- Confirm (promise based) ---------------- */
// const confirm = useConfirm(); if (!(await confirm({ title, body, confirmLabel, danger }))) return;
const ConfirmCtx = createContext(null);
export function ConfirmProvider({ children }) {
  const [state, setState] = useState(null);
  const ask = useCallback((opts) => new Promise((resolve) => setState({ ...opts, resolve })), []);
  const done = (v) => { state?.resolve(v); setState(null); };
  return (
    <ConfirmCtx.Provider value={ask}>
      {children}
      <Sheet
        open={!!state}
        onClose={() => done(false)}
        title={state?.title || "Are you sure?"}
        subtitle={state?.subtitle}
        icon={state?.danger ? AlertTriangle : Info}
        tone={state?.danger ? "bad" : undefined}
        width="narrow"
        footer={<>
          <Button variant="ghost" onClick={() => done(false)}>{state?.cancelLabel || "Cancel"}</Button>
          <Button variant={state?.danger ? "dangerSolid" : "primary"} onClick={() => done(true)}>{state?.confirmLabel || "Continue"}</Button>
        </>}
      >
        {typeof state?.body === "string" ? <p style={{ margin: 0, fontSize: 13.5 }}>{state.body}</p> : state?.body}
      </Sheet>
    </ConfirmCtx.Provider>
  );
}
export function useConfirm() {
  const ask = useContext(ConfirmCtx);
  // Outside the provider (should not happen in the admin) fall back to the browser's confirm.
  return ask || ((o) => Promise.resolve(window.confirm([o?.title, typeof o?.body === "string" ? o.body : ""].filter(Boolean).join("\n\n"))));
}

/* ---------------- Toast ---------------- */
const ToastCtx = createContext(null);
export function ToastProvider({ children }) {
  const [msg, setMsg] = useState(null);
  const timer = useRef(null);
  const show = useCallback((text, ms = 2600) => {
    clearTimeout(timer.current);
    setMsg(text);
    timer.current = setTimeout(() => setMsg(null), ms);
  }, []);
  useEffect(() => () => clearTimeout(timer.current), []);
  return (
    <ToastCtx.Provider value={show}>
      {children}
      {msg ? <div className="ax-toast" role="status" aria-live="polite">{msg}</div> : null}
    </ToastCtx.Provider>
  );
}
export const useToast = () => useContext(ToastCtx) || ((t) => console.info(t));

/* ---------------- Table helpers ---------------- */
// minWidth applies on wide screens only (admin.css reads --tbl-min at ≥861px); phones stack the rows.
export function Table({ head, children, className, minWidth }) {
  return (
    <div className="ax-tblwrap">
      <table className={cx("ax-tbl", className)} style={minWidth ? { "--tbl-min": typeof minWidth === "number" ? `${minWidth}px` : minWidth } : undefined}>
        {head ? <thead><tr>{head.map((h, i) => <th key={i} className={typeof h === "object" && h?.right ? "r" : undefined}>{typeof h === "object" && h !== null && "label" in h ? h.label : h}</th>)}</tr></thead> : null}
        <tbody>{children}</tbody>
      </table>
    </div>
  );
}

export { cx };
