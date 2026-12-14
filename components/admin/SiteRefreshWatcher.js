"use client";
// Runs inside the admin panel: watches the documents that change what customers see (products,
// categories, pricing / menu / homepage / in-house print settings) and, a moment after a save, asks
// the server to clear and rebuild the cached pages they affect (POST /api/cache/refresh,
// lib/site-refresh.js). Only real changes after the panel opened count; nothing is written here.
import { useEffect } from "react";
import { collection, doc, onSnapshot } from "firebase/firestore";
import { db } from "@/lib/firebase";
import { adminFetch } from "@/lib/admin-fetch";

const SETTINGS = ["pricing", "megaMenu", "homepageFeatured", "customPrint"];
const WAIT_MS = 2500; // several quick saves become one refresh

export default function SiteRefreshWatcher() {
  useEffect(() => {
    const pending = { productIds: new Set(), everything: false };
    let timer = null;
    const send = () => {
      timer = null;
      const body = pending.everything ? { everything: true } : { productIds: [...pending.productIds] };
      pending.productIds.clear();
      pending.everything = false;
      adminFetch("/api/cache/refresh", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) })
        .then((r) => { if (!r.ok) console.warn("[site refresh] failed:", r.status); })
        .catch((e) => console.warn("[site refresh] failed:", e.message));
    };
    const queue = (fn) => { fn(); if (timer) clearTimeout(timer); timer = setTimeout(send, WAIT_MS); };
    // The first snapshot of each listener is what's already there, not a change.
    const watch = (ref, onChange) => {
      let first = true;
      return onSnapshot(ref, (snap) => {
        if (first) { first = false; return; }
        if (snap.metadata?.hasPendingWrites) return; // wait for the server to confirm the save
        onChange(snap);
      }, (e) => console.warn("[site refresh] watch failed:", e.message));
    };
    const stops = [
      watch(collection(db, "products"), (snap) => queue(() => snap.docChanges().forEach((c) => pending.productIds.add(c.doc.id)))),
      watch(collection(db, "categories"), () => queue(() => { pending.everything = true; })),
      ...SETTINGS.map((id) => watch(doc(db, "settings", id), () => queue(() => { pending.everything = true; }))),
    ];
    return () => {
      stops.forEach((stop) => stop());
      if (timer) { clearTimeout(timer); send(); }
    };
  }, []);
  return null;
}
