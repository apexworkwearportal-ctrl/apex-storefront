"use client";

// Bell panel (docs/admin-redesign: Notifications.html, M-Notifications.html). Alerts come from
// /api/admin/notifications (admin only, read-only: built from orders, checkouts and sync runs).
// "Read" marks are kept on this device only, so reading alerts never writes to the live store.

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { Bell, CheckCheck, X } from "lucide-react";
import { adminFetch } from "@/lib/admin-fetch";
import { Button, Chip, Empty, ErrorState, Skeleton } from "@/components/admin/ui";

const READ_KEY = "ax-read-alerts";
const FILTERS = [
  { id: "all", label: "All" },
  { id: "orders", label: "Orders" },
  { id: "artwork", label: "Artwork" },
  { id: "shipping", label: "Shipping" },
  { id: "system", label: "System" },
];

export function readAlertIds() {
  try { return new Set(JSON.parse(localStorage.getItem(READ_KEY) || "[]")); } catch { return new Set(); }
}
function saveRead(set) {
  try { localStorage.setItem(READ_KEY, JSON.stringify([...set].slice(-500))); } catch {}
  window.dispatchEvent(new Event("ax:counts-changed"));
}

const when = (iso) => {
  const t = Date.parse(iso || "");
  if (!Number.isFinite(t)) return "";
  const m = Math.round((Date.now() - t) / 60000);
  if (m < 1) return "Just now";
  if (m < 60) return `${m} min ago`;
  const h = Math.round(m / 60);
  if (h < 24) return `${h} h ago`;
  return new Date(t).toLocaleDateString("en-CA", { month: "short", day: "numeric" });
};

export default function NotificationsPanel({ onClose }) {
  const [data, setData] = useState(null);
  const [error, setError] = useState("");
  const [filter, setFilter] = useState("all");
  const [read, setRead] = useState(() => (typeof window === "undefined" ? new Set() : readAlertIds()));
  const ref = useRef(null);

  const load = useCallback(async () => {
    setError("");
    try {
      const res = await adminFetch("/api/admin/notifications");
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      setData(await res.json());
    } catch {
      setError("Alerts couldn’t be loaded.");
    }
  }, []);
  // eslint-disable-next-line react-hooks/set-state-in-effect -- initial fetch of alerts
  useEffect(() => { load(); }, [load]);

  useEffect(() => {
    const onKey = (e) => { if (e.key === "Escape") onClose(); };
    const onDown = (e) => { if (ref.current && !ref.current.contains(e.target) && !e.target.closest?.(".ax-bell")) onClose(); };
    document.addEventListener("keydown", onKey);
    document.addEventListener("pointerdown", onDown);
    ref.current?.focus();
    return () => { document.removeEventListener("keydown", onKey); document.removeEventListener("pointerdown", onDown); };
  }, [onClose]);

  const items = useMemo(() => (Array.isArray(data?.items) ? data.items : []).filter((n) => filter === "all" || n.kind === filter), [data, filter]);
  const unread = (Array.isArray(data?.items) ? data.items : []).filter((n) => !read.has(n.id)).length;

  const markAll = () => {
    const next = new Set(read);
    (data?.items || []).forEach((n) => next.add(n.id));
    setRead(next); saveRead(next);
  };
  const markOne = (id) => {
    if (read.has(id)) return;
    const next = new Set(read); next.add(id); setRead(next); saveRead(next);
  };

  return (
    <div ref={ref} className="ax-pop ax-pop-bell" role="dialog" aria-label="Notifications" tabIndex={-1}>
      <div className="ax-spread" style={{ padding: "14px 16px 10px", borderBottom: "1px solid var(--sep)" }}>
        <div className="ax-row"><b style={{ fontSize: 15 }}>Notifications</b>{unread ? <span className="ax-pill s-acc">{unread} new</span> : null}</div>
        <div className="ax-row" style={{ flexWrap: "nowrap" }}>
          <Button variant="plain" size="sm" icon={CheckCheck} onClick={markAll} disabled={!unread}>Mark all read</Button>
          <Button variant="ghost" size="sm" icon={X} aria-label="Close" onClick={onClose} />
        </div>
      </div>
      <div className="ax-row" style={{ padding: "10px 16px", gap: 6, overflowX: "auto", flexWrap: "nowrap" }}>
        {FILTERS.map((f) => <Chip key={f.id} on={filter === f.id} onClick={() => setFilter(f.id)}>{f.label}</Chip>)}
      </div>
      <div style={{ overflowY: "auto", flex: 1 }}>
        {error ? <ErrorState title="Alerts unavailable" onRetry={load}>{error}</ErrorState>
          : !data ? <div style={{ padding: 16, display: "flex", flexDirection: "column", gap: 12 }}>{[0, 1, 2].map((i) => <Skeleton key={i} h={44} r={10} />)}</div>
          : !items.length ? <Empty icon={Bell} title="You’re all caught up">New paid orders, artwork checks, S&amp;S and shipping problems, abandoned checkouts and sync problems show here.</Empty>
          : items.map((n) => (
            <Link key={n.id} href={n.href || "/admin"} className="ax-lrow" onClick={() => { markOne(n.id); onClose(); }} style={{ alignItems: "flex-start" }}>
              <span className="ax-unread" style={{ marginTop: 6, visibility: read.has(n.id) ? "hidden" : "visible" }} aria-label={read.has(n.id) ? undefined : "Unread"} />
              <span style={{ flex: 1, minWidth: 0, display: "flex", flexDirection: "column", gap: 2 }}>
                <b style={{ fontSize: 13.5, fontWeight: read.has(n.id) ? 500 : 650 }}>{n.title}</b>
                {n.body ? <span className="ax-sub ax-small">{n.body}</span> : null}
              </span>
              <span className="ax-ter ax-small" style={{ whiteSpace: "nowrap" }}>{when(n.at)}</span>
            </Link>
          ))}
      </div>
    </div>
  );
}
