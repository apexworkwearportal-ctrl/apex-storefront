"use client";
// A small upload progress bar for artwork uploads (lib/upload-artwork.js), plus a hook that runs
// the upload and keeps its state, so a page wires it in a few lines:
//
//   const up = useArtworkUpload({ purpose: "artwork" });
//   const onPick = async (e) => {
//     const file = e.target.files?.[0]; e.target.value = "";
//     if (!file) return;
//     const art = await up.upload(file);          // null when it failed or was cancelled
//     if (art) setArtworkFiles((f) => [...f, { name: art.name, url: art.url }]);
//   };
//   <input type="file" accept={ARTWORK_ACCEPT} onChange={onPick} disabled={up.busy} />
//   <UploadProgress {...up} />
//
// Shows "Uploading… 42%", then "Checking file…", then "Uploaded ✓", or the error, with Cancel.
// Inline styles only (no global CSS).
import { useCallback, useEffect, useRef, useState } from "react";
import { UploadArtworkError, uploadArtwork, UPLOAD_FAILED_MESSAGE } from "@/lib/upload-artwork";

export { ARTWORK_ACCEPT } from "@/lib/upload-artwork";

/**
 * { upload(file, extra?) → Promise<result | null>, percent, phase, error, fileName, busy, cancel, reset }
 * phase: "idle" | "uploading" | "verifying" | "done" | "error" | "cancelled".
 * options: { purpose, fetch } (fetch: adminFetch for admin uploads), passed to uploadArtwork.
 */
export function useArtworkUpload(options = {}) {
  const [state, setState] = useState({ percent: 0, phase: "idle", error: "", fileName: "" });
  const ctrl = useRef(null);
  const opts = useRef(options);
  useEffect(() => { opts.current = options; });
  useEffect(() => () => ctrl.current?.abort(), []);

  const upload = useCallback(async (file, extra = {}) => {
    ctrl.current?.abort();
    const c = new AbortController();
    ctrl.current = c;
    setState({ percent: 0, phase: "uploading", error: "", fileName: String(file?.name || "") });
    try {
      const art = await uploadArtwork(file, {
        ...opts.current,
        ...extra,
        signal: c.signal,
        onProgress: (percent, info) => {
          if (ctrl.current !== c) return;
          setState((s) => ({ ...s, percent, phase: info?.phase || "uploading" }));
        },
      });
      if (ctrl.current === c) setState((s) => ({ ...s, percent: 100, phase: "done" }));
      return art;
    } catch (e) {
      if (ctrl.current === c) {
        const cancelled = e instanceof UploadArtworkError && e.code === "cancelled";
        setState((s) => ({ ...s, phase: cancelled ? "cancelled" : "error", error: cancelled ? "" : (e instanceof UploadArtworkError ? e.message : UPLOAD_FAILED_MESSAGE) }));
      }
      return null;
    } finally {
      if (ctrl.current === c) ctrl.current = null;
    }
  }, []);

  const cancel = useCallback(() => ctrl.current?.abort(), []);
  const reset = useCallback(() => {
    ctrl.current?.abort();
    ctrl.current = null;
    setState({ percent: 0, phase: "idle", error: "", fileName: "" });
  }, []);

  return { ...state, busy: state.phase === "uploading" || state.phase === "verifying", upload, cancel, reset };
}

const ACCENT = "hsl(var(--accent-hsl, 24 95% 53%))";
const GREEN = "#16A34A";
const RED = "#B91C1C";

/** The bar. Renders nothing while idle (or after a cancel). Pass the hook's result: <UploadProgress {...up} />. */
export default function UploadProgress({ percent = 0, phase = "idle", error = "", fileName = "", cancel, reset, compact = false, style }) {
  if (phase === "idle" || phase === "cancelled") return null;
  const busy = phase === "uploading" || phase === "verifying";
  const pct = Math.max(0, Math.min(100, Math.round(phase === "done" || phase === "verifying" ? 100 : percent)));
  const color = phase === "error" ? RED : phase === "done" ? GREEN : ACCENT;
  const label = phase === "uploading" ? `Uploading… ${pct}%` : phase === "verifying" ? "Checking file…" : phase === "done" ? "Uploaded ✓" : error || UPLOAD_FAILED_MESSAGE;
  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 4, fontSize: compact ? "0.72rem" : "0.8rem", width: "100%", ...style }}>
      <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 8 }}>
        <span role="status" aria-live="polite" style={{ color: phase === "error" ? RED : phase === "done" ? GREEN : "inherit", fontWeight: 600, overflow: "hidden", textOverflow: "ellipsis" }}>
          {fileName && busy ? <span style={{ fontWeight: 400, opacity: 0.75 }}>{fileName.length > 40 ? `${fileName.slice(0, 37)}…` : fileName} · </span> : null}
          {label}
        </span>
        {busy && typeof cancel === "function" && (
          <button type="button" onClick={cancel} style={{ background: "none", border: "none", padding: 0, color: "inherit", textDecoration: "underline", cursor: "pointer", fontSize: "inherit", flexShrink: 0 }}>
            Cancel
          </button>
        )}
        {phase === "error" && typeof reset === "function" && (
          <button type="button" onClick={reset} aria-label="Dismiss" style={{ background: "none", border: "none", padding: 0, color: "inherit", cursor: "pointer", fontSize: "inherit", flexShrink: 0 }}>
            ✕
          </button>
        )}
      </div>
      {phase !== "error" && (
        <div
          role="progressbar"
          aria-label="Upload progress"
          aria-valuemin={0}
          aria-valuemax={100}
          aria-valuenow={pct}
          aria-valuetext={label}
          style={{ height: compact ? 4 : 6, borderRadius: 999, background: "rgba(100,116,139,0.18)", overflow: "hidden" }}
        >
          <div style={{ width: `${pct}%`, height: "100%", background: color, borderRadius: 999, transition: "width 0.2s ease, background-color 0.2s ease" }} />
        </div>
      )}
    </div>
  );
}
