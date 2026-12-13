"use client";
// Local preview only (npm run preview): shows when the copy of this page being viewed was built, so
// the cache can be seen working. Never rendered on the live site (see app/layout.js).
import { useEffect, useState } from "react";

function ago(ms) {
  const s = Math.max(0, Math.round(ms / 1000));
  if (s < 60) return `${s}s ago`;
  const m = Math.round(s / 60);
  return m < 60 ? `${m} min ago` : `${Math.round(m / 60)} h ago`;
}

export default function CacheBadge({ builtAt }) {
  const [now, setNow] = useState(null);
  useEffect(() => {
    setNow(Date.now());
    const t = setInterval(() => setNow(Date.now()), 5000);
    return () => clearInterval(t);
  }, []);
  const built = new Date(builtAt);
  return (
    <div style={{ position: "fixed", left: 12, bottom: 12, zIndex: 9999, background: "#0f172a", color: "#fff", font: "12px/1.4 system-ui, sans-serif", padding: "6px 10px", borderRadius: 8, boxShadow: "0 2px 8px rgba(0,0,0,.25)", pointerEvents: "none" }}>
      Cached copy{now ? ` · built ${built.toLocaleTimeString()} (${ago(now - built.getTime())})` : ""}
    </div>
  );
}
