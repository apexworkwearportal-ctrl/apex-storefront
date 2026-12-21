"use client";
// Site-wide tracking helpers, mounted once in app/layout.js:
//  - saves ad click / campaign tags (gclid, gbraid, wbraid, utm_*) from ANY landing page, for every
//    campaign type (Search, Shopping, Performance Max…), and again after in-app navigation;
//  - click_call for every tel: link on the site (one delegated listener);
//  - ?tracking_test=1 / =0 reached by in-app navigation: reloads so the boot script switches mode.
import { useEffect } from "react";
import { usePathname } from "next/navigation";
import { captureAttribution, isTrackingTest, trackClickCall } from "@/lib/analytics";

export default function TrackingRoot() {
  const pathname = usePathname();

  useEffect(() => {
    const q = new URLSearchParams(window.location.search).get("tracking_test");
    if ((q === "1" && !isTrackingTest()) || (q === "0" && isTrackingTest())) {
      window.location.reload();
      return;
    }
    captureAttribution();
  }, [pathname]);

  useEffect(() => {
    const onClick = (e) => {
      const a = e.target?.closest?.("a[href^='tel:']");
      if (!a) return;
      trackClickCall(window.location.pathname, (a.getAttribute("href") || "").replace(/^tel:/, ""));
    };
    document.addEventListener("click", onClick, true);
    return () => document.removeEventListener("click", onClick, true);
  }, []);

  return null;
}
