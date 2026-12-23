"use client";

// Installed app + push alerts for the admin (docs/admin-redesign: AppMode, SetApp, PhoneInstall,
// PhoneAlerts, M-Notifications). Rendered once by AdminShell; draws nothing.
//
// - Registers /admin/sw.js with scope "/admin/" on admin pages only (the shop is never controlled;
//   served under /admin/, so the browser refuses any wider scope).
// - Catches Chrome's install prompt early (useInstallPrompt listens as soon as it is imported).
// - window.apexPush, for Settings › App and full screen:
//     supported                      this browser can get push alerts
//     enable(types?)                 call ONLY from a tap: asks permission, subscribes with the VAPID
//                                    public key from /api/admin/push/key, saves it with
//                                    POST /api/admin/push/subscribe → { ok, reason? }
//     disable()                      unsubscribes this device (DELETE /api/admin/push/subscribe)
//     status()                       → { supported, configured, permission, subscribed, standalone,
//                                       needsHomeScreen, types, typeList, localNoSend }
//     setTypes(types)                saves this device's alert switches
//     test()                         one sample alert to this device (POST /api/admin/push/test)
//   Changes fire window event "ax:push-changed".
// - App icon badge (Badging API): the bell's unread count, cleared as alerts are read; read alerts
//   are also closed in the notification list. Only on devices with alerts turned on.
// - Signing out turns alerts off on this device and deletes the worker's kept page copies.

import { useEffect, useRef } from "react";
import { useRouter } from "next/navigation";
import { useAuth } from "@/lib/auth-context";
import { adminFetch } from "@/lib/admin-fetch";
import { readAlertIds } from "./NotificationsPanel";
import "./useInstallPrompt";

const SW_URL = "/admin/sw.js";
const SCOPE = "/admin/";
const TYPES_KEY = "ax-push-types";
const ON_KEY = "ax-push-on";

const isAdminPage = () => typeof window !== "undefined" && /^\/admin(\/|$)/.test(window.location.pathname);
const pushSupported = () => typeof window !== "undefined" && "serviceWorker" in navigator && "PushManager" in window && "Notification" in window;
const isStandalone = () => typeof window !== "undefined" && (window.navigator.standalone === true || Boolean(window.matchMedia?.("(display-mode: standalone)").matches));
const isIos = () => typeof navigator !== "undefined" && (/iPad|iPhone|iPod/.test(navigator.userAgent) || (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1));
const changed = () => window.dispatchEvent(new Event("ax:push-changed"));

function savedTypes() {
  try { const t = JSON.parse(localStorage.getItem(TYPES_KEY) || "null"); return Array.isArray(t) ? t : null; } catch { return null; }
}
function setFlag(on, types) {
  try {
    if (on) localStorage.setItem(ON_KEY, "1"); else localStorage.removeItem(ON_KEY);
    if (types) localStorage.setItem(TYPES_KEY, JSON.stringify(types));
  } catch {}
}
const flagOn = () => { try { return localStorage.getItem(ON_KEY) === "1"; } catch { return false; } };

function keyBytes(b64) {
  const s = String(b64).replace(/-/g, "+").replace(/_/g, "/");
  const raw = atob(s + "=".repeat((4 - (s.length % 4)) % 4));
  return Uint8Array.from(raw, (c) => c.charCodeAt(0));
}

async function readJson(res) {
  return res.json().catch(() => ({}));
}

export default function PwaRegister() {
  const { user } = useAuth();
  const router = useRouter();
  const regRef = useRef(null); // Promise<ServiceWorkerRegistration|null>
  const keyRef = useRef(null); // Promise<{configured, publicKey, types, localNoSend}>
  const keyValue = useRef(null); // the answer, once known
  const hadUser = useRef(false);

  // Service worker: admin pages only, scope /admin/.
  useEffect(() => {
    if (!isAdminPage() || typeof navigator === "undefined" || !("serviceWorker" in navigator)) return undefined;
    regRef.current = navigator.serviceWorker.register(SW_URL, { scope: SCOPE }).catch(() => null);
    // A tap on an alert while the app is open on a page the worker doesn't control.
    const onMessage = (e) => {
      const url = e.data?.type === "apex-open" ? String(e.data.url || "") : "";
      if (/^\/admin(\/|\?|$)/.test(url)) router.push(url);
    };
    navigator.serviceWorker.addEventListener("message", onMessage);
    return () => navigator.serviceWorker.removeEventListener("message", onMessage);
  }, [router]);

  // window.apexPush
  useEffect(() => {
    if (!user) return undefined;
    const supported = pushSupported();
    const loadKey = () => {
      if (!keyRef.current) {
        keyRef.current = adminFetch("/api/admin/push/key")
          .then((r) => (r.ok ? r.json() : { configured: false, error: true }))
          .catch(() => ({ configured: false, error: true }));
        keyRef.current.then((k) => { if (k?.error) keyRef.current = null; else keyValue.current = k; });
      }
      return keyRef.current;
    };
    // Known before the tap, so enable() can ask for permission straight away (iPhone needs that).
    if (supported) loadKey();

    const registration = async () => (await regRef.current) || (await navigator.serviceWorker.getRegistration(SCOPE)) || null;
    const currentSub = async () => {
      const reg = await registration();
      return reg ? reg.pushManager.getSubscription() : null;
    };
    const save = (sub, types) => adminFetch("/api/admin/push/subscribe", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ subscription: sub.toJSON(), types }),
    });

    const api = {
      supported,
      async status() {
        const key = supported ? await loadKey() : null;
        const sub = supported ? await currentSub().catch(() => null) : null;
        return {
          supported,
          configured: Boolean(key?.configured),
          permission: supported ? Notification.permission : "unsupported",
          subscribed: Boolean(sub) && flagOn(),
          standalone: isStandalone(),
          needsHomeScreen: isIos() && !isStandalone(),
          types: savedTypes() || (key?.types || []).map((t) => t.id),
          typeList: key?.types || [],
          localNoSend: Boolean(key?.localNoSend),
        };
      },
      async enable(types) {
        if (!supported) return { ok: false, reason: isIos() && !isStandalone() ? "home-screen" : "unsupported" };
        if (keyValue.current && !keyValue.current.configured) return { ok: false, reason: "setup" };
        // Never ask on page load: only inside a tap (where the browser reports one).
        if (navigator.userActivation && !navigator.userActivation.isActive && Notification.permission !== "granted") return { ok: false, reason: "needs-tap" };
        // Ask first, while the tap still counts (iPhone allows the question only after a tap).
        const permission = Notification.permission === "granted" ? "granted" : await Notification.requestPermission();
        if (permission !== "granted") { changed(); return { ok: false, reason: "denied" }; }
        const key = await loadKey();
        if (!key?.configured || !key.publicKey) return { ok: false, reason: "setup" };
        const reg = await registration();
        if (!reg) return { ok: false, reason: "no-worker" };
        try {
          let sub = await reg.pushManager.getSubscription();
          if (!sub) sub = await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: keyBytes(key.publicKey) });
          const want = Array.isArray(types) ? types : savedTypes() || key.types.map((t) => t.id);
          let res = await save(sub, want);
          let data = await readJson(res);
          if (res.status === 409 && data.code === "owned") {
            // This browser's push address is saved for another admin: make a fresh one for us.
            await sub.unsubscribe().catch(() => {});
            sub = await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: keyBytes(key.publicKey) });
            res = await save(sub, want);
            data = await readJson(res);
          }
          if (!res.ok) return { ok: false, reason: "server", error: data.error || "" };
          setFlag(true, data.types || want);
          changed();
          return { ok: true, types: data.types || want };
        } catch (e) {
          return { ok: false, reason: "subscribe", error: String(e?.message || "") };
        }
      },
      async disable() {
        const sub = supported ? await currentSub().catch(() => null) : null;
        let ok = true;
        if (sub) {
          const res = await adminFetch("/api/admin/push/subscribe", { method: "DELETE", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ endpoint: sub.endpoint }) }).catch(() => null);
          ok = Boolean(res?.ok);
          await sub.unsubscribe().catch(() => {});
        }
        setFlag(false);
        navigator.clearAppBadge?.().catch(() => {});
        changed();
        return { ok };
      },
      async setTypes(types) {
        const list = Array.isArray(types) ? types : [];
        setFlag(flagOn(), list);
        const sub = supported && flagOn() ? await currentSub().catch(() => null) : null;
        if (!sub) { changed(); return { ok: true, saved: "device" }; }
        const res = await save(sub, list).catch(() => null);
        const data = res ? await readJson(res) : {};
        if (res?.ok && data.types) setFlag(true, data.types);
        changed();
        return { ok: Boolean(res?.ok), types: data.types || list, error: data.error || "" };
      },
      async test() {
        const sub = supported ? await currentSub().catch(() => null) : null;
        if (!sub) return { ok: false, reason: "off" };
        const res = await adminFetch("/api/admin/push/test", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ endpoint: sub.endpoint }) }).catch(() => null);
        const data = res ? await readJson(res) : {};
        return { ok: Boolean(res?.ok && data.ok), ...data };
      },
    };
    window.apexPush = api;
    changed();
    return () => { if (window.apexPush === api) delete window.apexPush; };
  }, [user]);

  // Signing out turns alerts off on this device (the server forgets it at the next send).
  useEffect(() => {
    if (user) { hadUser.current = true; return; }
    if (!hadUser.current) return;
    hadUser.current = false;
    keyRef.current = null;
    keyValue.current = null;
    const reg = (async () => (await regRef.current) || (await navigator.serviceWorker?.getRegistration(SCOPE)) || null)();
    // The kept admin page copies go too (the next person on this device gets nothing offline).
    reg.then((r) => r?.active?.postMessage({ type: "apex-signout" })).catch(() => {});
    if (!flagOn()) return;
    setFlag(false);
    navigator.clearAppBadge?.().catch(() => {});
    (async () => {
      const sub = await (await reg)?.pushManager.getSubscription();
      await sub?.unsubscribe();
    })().catch(() => {});
  }, [user]);

  // App icon badge = the bell's unread count; read alerts are closed in the notification list.
  useEffect(() => {
    if (!user || typeof navigator === "undefined" || !("setAppBadge" in navigator)) return undefined;
    let stop = false;
    const sync = async () => {
      if (!flagOn() || document.visibilityState !== "visible") return;
      try {
        const res = await adminFetch("/api/admin/nav-counts");
        if (!res.ok || stop) return;
        const ids = (await res.json())?.alertIds;
        if (!Array.isArray(ids)) return;
        const read = readAlertIds();
        const unread = ids.filter((id) => !read.has(id)).length;
        if (unread) await navigator.setAppBadge(unread); else await navigator.clearAppBadge();
        const reg = await regRef.current;
        reg?.active?.postMessage({ type: "apex-read", ids: ids.filter((id) => read.has(id)) });
      } catch { /* badges are a nicety */ }
    };
    sync();
    document.addEventListener("visibilitychange", sync);
    window.addEventListener("ax:counts-changed", sync);
    return () => { stop = true; document.removeEventListener("visibilitychange", sync); window.removeEventListener("ax:counts-changed", sync); };
  }, [user]);

  return null;
}
