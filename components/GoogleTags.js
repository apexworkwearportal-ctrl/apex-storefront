"use client";
// Loads gtag.js ONCE (the config commands for Google Ads and the Merchant Center Google tag are
// already queued by the boot script in app/layout.js, lib/tracking-boot.js) and Microsoft Clarity.
// In tracking test mode neither is loaded at all, and the test panel is shown instead.
import { useSyncExternalStore } from "react";
import Script from "next/script";
import TrackingTestPanel from "@/components/TrackingTestPanel";
import { DEFAULT_GOOGLE_ADS_ID } from "@/lib/ad-conversion";

const subscribe = () => () => {};
// null on the server and during hydration; then "live" or "test" (fixed for the page's life).
const modeNow = () => (window.__apexTrackingTest === true ? "test" : "live");
const modeOnServer = () => null;

export default function GoogleTags({ adsId = DEFAULT_GOOGLE_ADS_ID }) {
  const mode = useSyncExternalStore(subscribe, modeNow, modeOnServer);
  if (mode === "test") return <TrackingTestPanel />;
  if (mode !== "live") return null;
  return (
    <>
      <Script src={`https://www.googletagmanager.com/gtag/js?id=${adsId}`} strategy="afterInteractive" />
      {/* Microsoft Clarity */}
      <Script id="microsoft-clarity" strategy="afterInteractive">{`
          (function(c,l,a,r,i,t,y){
              c[a]=c[a]||function(){(c[a].q=c[a].q||[]).push(arguments)};
              t=l.createElement(r);t.async=1;t.src="https://www.clarity.ms/tag/"+i;
              y=l.getElementsByTagName(r)[0];y.parentNode.insertBefore(t,y);
          })(window, document, "clarity", "script", "z7z21d37p2");
        `}</Script>
    </>
  );
}
