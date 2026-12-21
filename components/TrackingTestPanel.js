"use client";
// Tracking test mode panel (?tracking_test=1; turn off with ?tracking_test=0). Lists every event
// the site would send to Google, with its parameters. Google tags and Clarity are not loaded in
// this mode and window.gtag only records calls (lib/tracking-boot.js), so nothing is sent.
import { useEffect, useState } from "react";
import { TRACKING_LOG_EVENT } from "@/lib/tracking-boot";

const box = {
  position: "fixed", left: 12, bottom: 12, zIndex: 2147483000, width: "min(420px, calc(100vw - 24px))",
  maxHeight: "45vh", display: "flex", flexDirection: "column", background: "#0F172A", color: "#F8FAFC",
  borderRadius: 10, boxShadow: "0 10px 30px rgba(0,0,0,0.35)", fontSize: 12, fontFamily: "ui-monospace, Menlo, Consolas, monospace",
  border: "2px solid #F59E0B",
};

const eventsOf = (log) => log.filter((e) => e.args?.[0] === "event");

export default function TrackingTestPanel() {
  const [log, setLog] = useState(() => [...(window.__apexTrackingLog || [])]);
  const [open, setOpen] = useState(true);

  useEffect(() => {
    const onLog = () => setLog([...(window.__apexTrackingLog || [])]);
    window.addEventListener(TRACKING_LOG_EVENT, onLog);
    return () => window.removeEventListener(TRACKING_LOG_EVENT, onLog);
  }, []);

  const events = eventsOf(log);
  return (
    <div style={box} role="status" aria-live="polite" data-tracking-test-panel="">
      <div style={{ display: "flex", alignItems: "center", gap: 8, padding: "8px 10px", background: "#F59E0B", color: "#111827", fontWeight: 800, borderRadius: "7px 7px 0 0" }}>
        <span style={{ flex: 1 }}>Tracking test mode - nothing is sent to Google</span>
        <button type="button" onClick={() => setOpen((o) => !o)} style={{ background: "transparent", border: "1px solid #111827", borderRadius: 4, padding: "1px 6px", cursor: "pointer", fontWeight: 700 }}>
          {open ? "Hide" : `Show (${events.length})`}
        </button>
      </div>
      {open && (
        <div style={{ overflowY: "auto", padding: "6px 10px 10px" }}>
          {events.length === 0 && <p style={{ margin: "6px 0", color: "#CBD5E1" }}>No events yet. Browse, add to cart or check out to see them here.</p>}
          {events.slice().reverse().map((e, idx) => (
            <div key={`${e.at}-${idx}`} style={{ borderBottom: "1px solid #334155", padding: "6px 0" }}>
              <div style={{ display: "flex", gap: 8 }}>
                <strong style={{ color: e.args[1] === "conversion" ? "#4ADE80" : e.args[1] === "tracking_dry_run" ? "#FBBF24" : "#93C5FD" }}>{String(e.args[1])}</strong>
                <span style={{ color: "#94A3B8" }}>{new Date(e.at).toLocaleTimeString()}</span>
              </div>
              <pre style={{ margin: "4px 0 0", whiteSpace: "pre-wrap", wordBreak: "break-word", color: "#E2E8F0" }}>{JSON.stringify(e.args[2] ?? {}, null, 1)}</pre>
            </div>
          ))}
          <p style={{ margin: "8px 0 0", color: "#94A3B8" }}>Turn off: add ?tracking_test=0 to any page address, or close this tab.</p>
        </div>
      )}
    </div>
  );
}
