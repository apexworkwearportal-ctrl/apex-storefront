"use client";
// Loads a page in the background the moment the visitor shows they are about to open it: the
// pointer rests on a link (or a finger rests on or taps it, or the keyboard focuses it). By the time the
// click lands, the whole page (with live prices) is usually already here, so it opens at once
// instead of showing the loading placeholder.
//
// Next.js already prefetches links in view, but for pages built per visit (all shop pages) that
// only covers the loading placeholder; this asks for the full page, only for the link the visitor
// is reaching for. The browser keeps it for about 30 seconds (next.config staleTimes), so a
// price is never older than that. Prefetching only runs on the live site (not in development).
import { useEffect } from "react";
import { useRouter } from "next/navigation";

// Pages that are private, change state or have nothing to gain.
const SKIP = /^\/(admin|api|account|checkout|login|register|print\/apparel-orders)(\/|$)/;
const HOVER_DELAY_MS = 60; // ignore a pointer just passing over a link on its way somewhere else
const TOUCH_HOLD_MS = 120; // a finger resting on a link (not one scrolling past it)

export default function IntentPrefetch() {
  const router = useRouter();

  useEffect(() => {
    const done = new Map(); // path -> time asked
    let timer = null;

    const pathOf = (target) => {
      const a = target?.closest?.("a[href]");
      if (!a || a.target === "_blank" || a.hasAttribute("download")) return null;
      let url;
      try { url = new URL(a.href, window.location.href); } catch { return null; }
      if (url.origin !== window.location.origin || SKIP.test(url.pathname)) return null;
      if (url.pathname === window.location.pathname && url.search === window.location.search) return null;
      return url.pathname + url.search;
    };
    const go = (path) => {
      const last = done.get(path);
      if (last && Date.now() - last < 25_000) return; // still fresh in the browser
      done.set(path, Date.now());
      // kind "full": the whole page, not only its loading placeholder. Not in the public docs for
      // router.prefetch (Next 16.3.0 documents only onInvalidate); checked against
      // next/dist/client/components/app-router-instance.js, where "full" is PrefetchKind.FULL. If a
      // later Next drops it, an unknown kind falls back to the normal prefetch: re-check on upgrade.
      try { router.prefetch(path, { kind: "full" }); } catch { /* prefetching is only a speed-up */ }
    };

    const onOver = (e) => {
      if (e.pointerType && e.pointerType !== "mouse" && e.pointerType !== "pen") return; // touch: see below
      const path = pathOf(e.target);
      clearTimeout(timer);
      if (path) timer = setTimeout(() => go(path), HOVER_DELAY_MS);
    };
    const onNow = (e) => {
      const path = pathOf(e.target);
      if (path) go(path);
    };
    // Touch: only a finger that stays on a link (held a moment, or lifted without scrolling) asks
    // for the page, so scrolling a phone grid doesn't build every page a finger brushes past.
    let touchPath = null;
    let touchTimer = null;
    const onTouchStart = (e) => {
      clearTimeout(touchTimer);
      touchPath = pathOf(e.target);
      if (touchPath) { const path = touchPath; touchTimer = setTimeout(() => go(path), TOUCH_HOLD_MS); }
    };
    const onTouchMove = () => { clearTimeout(touchTimer); touchPath = null; };
    const onTouchEnd = () => {
      clearTimeout(touchTimer);
      if (touchPath) go(touchPath);
      touchPath = null;
    };

    document.addEventListener("pointerover", onOver, { passive: true });
    document.addEventListener("touchstart", onTouchStart, { passive: true });
    document.addEventListener("touchmove", onTouchMove, { passive: true });
    document.addEventListener("touchend", onTouchEnd, { passive: true });
    document.addEventListener("touchcancel", onTouchMove, { passive: true });
    document.addEventListener("focusin", onNow);
    return () => {
      clearTimeout(timer);
      clearTimeout(touchTimer);
      document.removeEventListener("pointerover", onOver);
      document.removeEventListener("touchstart", onTouchStart);
      document.removeEventListener("touchmove", onTouchMove);
      document.removeEventListener("touchend", onTouchEnd);
      document.removeEventListener("touchcancel", onTouchMove);
      document.removeEventListener("focusin", onNow);
    };
  }, [router]);

  return null;
}
