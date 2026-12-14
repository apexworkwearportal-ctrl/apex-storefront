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
    // Top centre, over the announcement strip: clear of sticky price bars and buttons at the bottom.
    <div style={{ position: "fixed", left: "50%", top: 0, transform: "translateX(-50%)", zIndex: 9999, background: "rgba(15,23,42,.85)", color: "#fff", font: "11px/1.4 system-ui, sans-serif", padding: "3px 9px", borderRadius: "0 0 8px 8px", whiteSpace: "nowrap", pointerEvents: "none" }}>
      Cached copy{now ? ` · built ${built.toLocaleTimeString()} (${ago(now - built.getTime())})` : ""}
    </div>
  );
}
