"use client";

// French pages: the French dictionary is a separate JS file loaded only here, so English visitors
// never download it (the root layout imports this component for both languages, and a static import
// would put the French text in every visitor's bundle).
//
// The load starts as early as possible and the promise records when it is done, so use() reads it
// without suspending once loaded. That matters on the server: a suspension there starts the response
// (status 200) before a page can call notFound(), and French 404 pages would answer 200.
import { use } from "react";
import I18nProvider from "@/components/I18nProvider";

let frDict = null;
function loadFr() {
  if (!frDict) {
    const p = import("@/lib/i18n/client-fr").then((m) => m.default);
    p.status = "pending";
    p.then((v) => { p.status = "fulfilled"; p.value = v; }, (e) => { p.status = "rejected"; p.reason = e; });
    frDict = p;
  }
  return frDict;
}
// Server: load it when this module is first imported (before any French page renders).
// Browser: start the download now on French pages only, before hydration gets to this component.
if (typeof document === "undefined" || document.documentElement.lang === "fr-CA") loadFr();

function WithFrench({ children }) {
  const dict = use(loadFr());
  return <I18nProvider lang="fr-CA" dict={dict}>{children}</I18nProvider>;
}

// No <Suspense> here on purpose: if the dictionary is still loading, the whole page waits for it
// (a boundary would send the page early with status 200, before a 404 is known).
export default function I18nProviderFr({ children }) {
  return <WithFrench>{children}</WithFrench>;
}
