"use client";
// A thin orange bar across the top of the window from the moment a link to another page is clicked
// until that page is on screen, so a click never looks ignored while a page loads.
import { useEffect, useRef, useState } from "react";
import { useSearchParams } from "next/navigation";
import { useSitePathname } from "@/lib/use-site-pathname";
import { setNavTarget } from "@/lib/nav-target";

export default function NavigationProgress() {
  const pathname = useSitePathname();
  const search = useSearchParams()?.toString() || "";
  const here = `${pathname}?${search}`;
  // The address the click was made on. Still on it: loading. Moved on: finished.
  const [from, setFrom] = useState(null);
  const safety = useRef(null);

  // Finished: let the bar run to the end and fade, then remove it.
  useEffect(() => {
    if (from === null || from === here) return undefined;
    setNavTarget(null); // arrived: back/forward and redirects use the address again
    const t = setTimeout(() => setFrom(null), 400);
    return () => clearTimeout(t);
  }, [from, here]);

  useEffect(() => {
    const onClick = (e) => {
      if (e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
      const a = e.target.closest?.("a[href]");
      if (!a || (a.target && a.target !== "_self") || a.hasAttribute("download")) return;
      let url;
      try { url = new URL(a.href, window.location.href); } catch { return; }
      if (url.origin !== window.location.origin) return;
      // Same page (or only a #section on it): nothing to load.
      if (url.pathname === window.location.pathname && url.search === window.location.search) return;
      setNavTarget(url.pathname);
      setFrom(`${window.location.pathname}?${window.location.search.slice(1)}`);
      // Never leave the bar stuck if the click didn't navigate after all.
      clearTimeout(safety.current);
      safety.current = setTimeout(() => setFrom(null), 20000);
    };
    document.addEventListener("click", onClick, true);
    return () => { document.removeEventListener("click", onClick, true); clearTimeout(safety.current); };
  }, []);

  if (from === null) return null;
  const state = from === here ? "loading" : "done";
  return <div className={`nav-progress nav-progress--${state}`} aria-hidden="true" />;
}
