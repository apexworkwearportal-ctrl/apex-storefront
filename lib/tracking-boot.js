// The first script on every page (inline in app/layout.js, before anything else runs). It decides,
// per browser tab, between:
//   live       window.gtag queues into dataLayer, then config for Google Ads and the Merchant
//              Center Google tag; components/GoogleTags.js loads gtag.js ONCE and Clarity.
//   test mode  ?tracking_test=1 (until ?tracking_test=0 or the tab is closed; sessionStorage).
//              The address alone turns it on, so a browser that blocks storage is still in test
//              mode on that page (and components/TrackingRoot.js never reloads it in a loop).
//              window.gtag only records the call for the on-screen panel
//              (components/TrackingTestPanel.js); no Google tag and no Clarity is loaded, and no
//              dataLayer exists, so nothing reaches Google.
// Plain JS, no imports (also read by the tests).
import { DEFAULT_GOOGLE_ADS_ID, MERCHANT_TAG_ID } from "./ad-conversion.js";

export const TRACKING_TEST_KEY = "apex_tracking_test";
export const TRACKING_LOG_EVENT = "apex-tracking-log";

export function trackingBootScript({ adsId = DEFAULT_GOOGLE_ADS_ID, merchantTagId = MERCHANT_TAG_ID } = {}) {
  const ids = JSON.stringify([adsId, merchantTagId]);
  return `(function(){
var w=window,k=${JSON.stringify(TRACKING_TEST_KEY)},on=false,q=null;
try{q=new URLSearchParams(w.location.search).get("tracking_test");}catch(e){}
if(q==="1")on=true;
try{if(q==="1")w.sessionStorage.setItem(k,"1");else if(q==="0")w.sessionStorage.removeItem(k);
else on=w.sessionStorage.getItem(k)==="1";}catch(e){}
w.__apexTrackingTest=on;
if(on){w.__apexTrackingLog=[];
w.gtag=function(){var a=Array.prototype.slice.call(arguments),e;
try{e={at:new Date().toISOString(),args:JSON.parse(JSON.stringify(a))};}catch(x){e={at:new Date().toISOString(),args:[String(a[0]),String(a[1])]};}
w.__apexTrackingLog.push(e);try{w.dispatchEvent(new CustomEvent(${JSON.stringify(TRACKING_LOG_EVENT)},{detail:e}));}catch(x){}};
w.clarity=function(){};return;}
w.dataLayer=w.dataLayer||[];w.gtag=function(){w.dataLayer.push(arguments);};
w.gtag("js",new Date());${ids}.forEach(function(id){w.gtag("config",id);});
})();`;
}
