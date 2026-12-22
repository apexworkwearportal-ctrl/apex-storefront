"use client";

// Street address box with Google address suggestions (cart shipping form). The Google key stays on
// the server: suggestions come from app/api/places/*. With no key set (or Google not answering)
// this is the plain input it always was; the customer can always type the address and edit every
// field after picking a suggestion.
//
// Keyboard: ↓ / ↑ move through the suggestions, Enter picks, Escape closes (ARIA combobox pattern).
import { useEffect, useId, useRef, useState } from "react";
import { AUTOCOMPLETE_MIN_CHARS } from "@/lib/places-address";
import { useT } from "@/components/I18nProvider";

const DEBOUNCE_MS = 250;

// A new Google session for each address: the typing and the pick are billed as one.
function newSessionToken() {
  if (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function") return crypto.randomUUID();
  return `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 12)}`.slice(0, 36);
}

/**
 * Props: value, onChange(text) (typing), onSelect(address) with { street, suite, city, province,
 * postalCode, country } when a suggestion is picked, plus the input's own props (className,
 * placeholder, required, id…).
 */
export default function AddressAutocomplete({ value, onChange, onSelect, ...inputProps }) {
  const t = useT();
  const [enabled, setEnabled] = useState(false);
  const [open, setOpen] = useState(false);
  const [suggestions, setSuggestions] = useState([]);
  const [active, setActive] = useState(-1);
  const [loading, setLoading] = useState(false);
  const listId = useId();
  const timer = useRef(null);
  const controller = useRef(null);
  // The full-address request for the last pick: a newer pick or new typing cancels it, so an older
  // pick's address never overwrites what the customer has now.
  const detailsController = useRef(null);
  const session = useRef("");

  // Is a Google key set? (One small request; no Google call.)
  useEffect(() => {
    let live = true;
    fetch("/api/places/autocomplete", { cache: "no-store" })
      .then((r) => (r.ok ? r.json() : { enabled: false }))
      .then((d) => { if (live) setEnabled(Boolean(d?.enabled)); })
      .catch(() => {});
    return () => {
      live = false;
      clearTimeout(timer.current);
      controller.current?.abort();
      detailsController.current?.abort();
    };
  }, []);

  const close = () => {
    setOpen(false);
    setActive(-1);
  };

  const lookUp = (text) => {
    clearTimeout(timer.current);
    controller.current?.abort();
    detailsController.current?.abort();
    if (text.trim().length < AUTOCOMPLETE_MIN_CHARS) {
      setSuggestions([]);
      setLoading(false);
      close();
      return;
    }
    timer.current = setTimeout(async () => {
      const ctrl = new AbortController();
      controller.current = ctrl;
      if (!session.current) session.current = newSessionToken();
      setLoading(true);
      try {
        const res = await fetch("/api/places/autocomplete", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ input: text.slice(0, 200), sessionToken: session.current }),
          signal: ctrl.signal,
        });
        const data = await res.json().catch(() => ({}));
        if (ctrl.signal.aborted) return;
        if (data.enabled === false) {
          setEnabled(false);
          close();
          return;
        }
        const list = res.ok && Array.isArray(data.suggestions) ? data.suggestions : [];
        setSuggestions(list);
        setActive(-1);
        setOpen(list.length > 0);
      } catch {
        // Aborted (newer typing) or offline: the plain box keeps working.
      } finally {
        if (!ctrl.signal.aborted) setLoading(false);
      }
    }, DEBOUNCE_MS);
  };

  const pick = async (s) => {
    close();
    clearTimeout(timer.current);
    controller.current?.abort();
    setLoading(false); // the suggestions request just stopped has nothing newer replacing it
    detailsController.current?.abort();
    const ctrl = new AbortController();
    detailsController.current = ctrl;
    // Show the suggestion's first line straight away; the full address follows.
    onChange(s.main);
    const token = session.current;
    session.current = ""; // the session ends with this pick
    try {
      const res = await fetch("/api/places/details", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ placeId: s.placeId, ...(token ? { sessionToken: token } : {}) }),
        signal: ctrl.signal,
      });
      const data = await res.json().catch(() => ({}));
      if (ctrl.signal.aborted) return;
      if (res.ok && data.address) onSelect?.(data.address);
    } catch {
      // Cancelled (newer pick or typing), or offline: the customer fills the rest in by hand.
    } finally {
      if (detailsController.current === ctrl) detailsController.current = null;
    }
  };

  const onKeyDown = (e) => {
    if (!open || !suggestions.length) {
      if (e.key === "ArrowDown" && suggestions.length) {
        e.preventDefault();
        setOpen(true);
        setActive(0);
      }
      return;
    }
    if (e.key === "ArrowDown") {
      e.preventDefault();
      setActive((i) => (i + 1) % suggestions.length);
    } else if (e.key === "ArrowUp") {
      e.preventDefault();
      setActive((i) => (i <= 0 ? suggestions.length - 1 : i - 1));
    } else if (e.key === "Enter") {
      if (active >= 0 && suggestions[active]) {
        // Pick the suggestion instead of submitting the form.
        e.preventDefault();
        pick(suggestions[active]);
      } else {
        close();
      }
    } else if (e.key === "Escape") {
      e.preventDefault();
      close();
    } else if (e.key === "Tab") {
      close();
    }
  };

  if (!enabled) {
    return <input {...inputProps} value={value} onChange={(e) => onChange(e.target.value)} />;
  }

  const optionId = (i) => `${listId}-opt-${i}`;

  return (
    <div style={{ position: "relative" }}>
      <input
        {...inputProps}
        value={value}
        onChange={(e) => {
          onChange(e.target.value);
          lookUp(e.target.value);
        }}
        onKeyDown={onKeyDown}
        onBlur={() => setTimeout(close, 120)}
        role="combobox"
        aria-autocomplete="list"
        aria-expanded={open}
        aria-controls={listId}
        aria-activedescendant={open && active >= 0 ? optionId(active) : undefined}
        aria-busy={loading || undefined}
        autoComplete="off"
      />
      <ul
        id={listId}
        role="listbox"
        aria-label={t("cart.address.suggestions")}
        hidden={!open}
        style={{
          position: "absolute", zIndex: 30, top: "calc(100% + 4px)", left: 0, right: 0, margin: 0, padding: "0.25rem 0",
          listStyle: "none", backgroundColor: "#FFFFFF", border: "1px solid hsl(var(--border-hsl))", borderRadius: 8,
          boxShadow: "0 8px 24px rgba(15, 23, 42, 0.12)", maxHeight: 280, overflowY: "auto",
        }}
      >
        {suggestions.map((s, i) => (
          <li
            key={s.placeId}
            id={optionId(i)}
            role="option"
            aria-selected={i === active}
            // mousedown, not click: picks before the input loses focus and closes the list.
            onMouseDown={(e) => {
              e.preventDefault();
              pick(s);
            }}
            onMouseEnter={() => setActive(i)}
            style={{
              padding: "0.55rem 0.85rem", cursor: "pointer", fontSize: "0.85rem", lineHeight: 1.35,
              backgroundColor: i === active ? "hsl(var(--accent-hsl) / 0.08)" : "transparent",
            }}
          >
            <span style={{ fontWeight: 600 }}>{s.main}</span>
            {s.secondary && <span style={{ color: "hsl(var(--muted-hsl))" }}>{` ${s.secondary}`}</span>}
          </li>
        ))}
        <li role="presentation" aria-hidden="true" style={{ padding: "0.3rem 0.85rem 0.15rem", fontSize: "0.68rem", color: "hsl(var(--muted-hsl))", textAlign: "right" }}>
          {t("cart.address.poweredBy")}
        </li>
      </ul>
    </div>
  );
}
