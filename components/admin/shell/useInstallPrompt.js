"use client";

// Chrome's "Install app" prompt for the admin (Settings › App and full screen › Install Apex Admin).
// Chrome fires `beforeinstallprompt` once, early, and only when the admin has a web app manifest and
// a service worker. The listener is added as soon as this module is first imported (import it from
// the admin shell to catch the event on any admin page), the event is kept here, and the Install
// button calls prompt() on it later. Nothing is sent anywhere: this is browser-only.
import { useCallback, useSyncExternalStore } from "react";

let deferred = null; // the saved BeforeInstallPromptEvent
let installedNow = false; // `appinstalled` fired during this visit
const subscribers = new Set();
const notify = () => subscribers.forEach((fn) => fn());

if (typeof window !== "undefined" && !window.__axInstallListening) {
  window.__axInstallListening = true;
  window.addEventListener("beforeinstallprompt", (e) => {
    e.preventDefault(); // keep it for our own button
    deferred = e;
    notify();
  });
  window.addEventListener("appinstalled", () => {
    deferred = null;
    installedNow = true;
    notify();
  });
}

const STANDALONE_QUERIES = ["(display-mode: standalone)", "(display-mode: window-controls-overlay)", "(display-mode: fullscreen)"];

function isStandalone() {
  if (typeof window === "undefined") return false;
  if (window.navigator?.standalone === true) return true; // iPhone Home Screen app
  return STANDALONE_QUERIES.some((q) => window.matchMedia?.(q).matches);
}

function subscribe(fn) {
  subscribers.add(fn);
  const lists = typeof window !== "undefined" && window.matchMedia ? STANDALONE_QUERIES.map((q) => window.matchMedia(q)) : [];
  lists.forEach((l) => l.addEventListener?.("change", fn));
  return () => {
    subscribers.delete(fn);
    lists.forEach((l) => l.removeEventListener?.("change", fn));
  };
}

// One string snapshot so React re-renders only when something changed.
const snapshot = () => `${deferred ? 1 : 0}${installedNow ? 1 : 0}${isStandalone() ? 1 : 0}`;
const serverSnapshot = () => "000";

/**
 * { canInstall, installed, standalone, install }
 * canInstall: Chrome offered the install prompt on this device.
 * installed: installed during this visit. standalone: the admin is running as an app right now.
 * install(): shows Chrome's prompt; resolves "accepted", "dismissed" or "unavailable".
 */
export default function useInstallPrompt() {
  const snap = useSyncExternalStore(subscribe, snapshot, serverSnapshot);
  const install = useCallback(async () => {
    const ev = deferred;
    if (!ev) return "unavailable";
    try {
      await ev.prompt();
      const choice = await ev.userChoice;
      return choice?.outcome || "dismissed";
    } catch {
      return "dismissed";
    } finally {
      deferred = null; // a prompt can only be shown once
      notify();
    }
  }, []);
  return { canInstall: snap[0] === "1", installed: snap[1] === "1", standalone: snap[2] === "1", install };
}
