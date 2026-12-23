# Parity checklist: pwa-push

Package: installable admin app + push alerts (BUILD-SPEC §4, GAPS B4, design AppMode / SetApp /
PhoneInstall / PhoneAlerts / M-Notifications). Nearly everything here is NEW. The only existing files
touched are `components/admin/shell/AdminShell.js` (one import + `<PwaRegister />`) and
`app/[lang]/(site)/admin/layout.js` (metadata + viewport only).

Counts: KEPT 9 · MOVED 0 · NEW 34 · MISSING 0

## Existing behaviour in touched files (frame-dashboard inventory §1.3 / shell)

| Item | Status | Where |
|---|---|---|
| Admin layout imports `./admin.css` | KEPT | layout.js:1 |
| Renders `<AdminShell>` around children | KEPT | layout.js (AdminLayout) |
| Theme script (light/dark before first paint, `ax-theme`) + `suppressHydrationWarning` | KEPT | layout.js THEME_SCRIPT, AdminLayout |
| `metadata.title` "Apex Admin" | KEPT | layout.js:10 |
| `metadata.robots` noindex / nofollow / nocache / googleBot | KEPT | layout.js:11 |
| AdminShell gate, sidebar, pill tabs, Full screen, bell, Dark mode, phone bars, ⌘K, data-label effect | KEPT (untouched; only 2 lines added) | AdminShell.js:23, 353 |
| Bell "read" marks stay on this device (`ax-read-alerts`) | KEPT (read via `readAlertIds`, never written by PwaRegister) | PwaRegister.js badge effect |
| `useInstallPrompt` (Install Apex Admin, beforeinstallprompt/appinstalled) | KEPT, now imported early by the shell | PwaRegister.js:28 |
| Notifications API `/api/admin/notifications` (requireAdmin, read-only) | KEPT, unchanged; the job uses the same `loadAlerts` helper | app/api/cron/admin-alerts/route.js |

## New

| Item | Status | Where |
|---|---|---|
| Manifest: name/short_name "Apex Admin", start_url `/admin`, scope `/admin`, standalone, display_override, theme `#14122A`, background `#F2F2F7` | NEW | public/admin.webmanifest |
| Icons 192, 512, maskable 512, Apple 180 from the real logo (unchanged, centred on white, sharp) | NEW | public/admin-icons/* |
| Manifest + Apple touch icon + Apple web app tags linked from admin layout only | NEW | layout.js:12-14 |
| Theme colour for the app title bar | NEW | layout.js:18 (`viewport`) |
| Service worker, registered with scope `/admin/`, admin pages only | NEW | PwaRegister.js:73; public/admin-sw.js |
| SW network-first for admin page loads, offline fallback page | NEW | admin-sw.js fetch handler |
| SW never caches `/api/`, requests with Authorization, non-GET, cross-origin, no-store/private, Set-Cookie | NEW | admin-sw.js `cacheable`, fetch handler |
| SW shows push alerts | NEW | admin-sw.js push handler |
| SW opens the alert's url on tap (same-site `/admin` only; focuses an open window) | NEW | admin-sw.js notificationclick, `safeUrl` |
| Page follows a tap when the window isn't controlled (`apex-open` message → router.push) | NEW | PwaRegister.js:76 |
| Badging API: SW sets badge to alerts showing; page sets it to the bell's unread count, clears as read, closes read alerts | NEW | admin-sw.js `syncBadge`, message handler; PwaRegister.js:209-226 |
| `window.apexPush.supported` | NEW | PwaRegister.js `api.supported` |
| `window.apexPush.enable(types?)`: tap-only permission ask (userActivation check), VAPID key from `/api/admin/push/key`, subscribe, POST `/api/admin/push/subscribe` | NEW | PwaRegister.js:127-152 |
| `window.apexPush.disable()`: DELETE `/api/admin/push/subscribe`, unsubscribe, clear badge | NEW | PwaRegister.js:154-165 |
| `window.apexPush.status()` (supported, configured, permission, subscribed, standalone, needsHomeScreen, types, typeList, localNoSend) | NEW | PwaRegister.js `api.status` |
| `window.apexPush.setTypes(types)` (per-device alert switches) | NEW | PwaRegister.js `api.setTypes` |
| `window.apexPush.test()` ("See how alerts look" on this device) | NEW | PwaRegister.js `api.test` |
| `ax:push-changed` event for the Settings page to refresh | NEW | PwaRegister.js `changed()` |
| Sign-out turns alerts off on this device | NEW | PwaRegister.js sign-out effect |
| iPhone: `needsHomeScreen` / reason `home-screen` when not in the Home Screen app | NEW | PwaRegister.js status/enable |
| `GET /api/admin/push/key` (requireAdmin; `{configured:false}` without keys; public key only) | NEW | app/api/admin/push/key/route.js |
| `POST /api/admin/push/subscribe` (full admin; stored against uid + areas; endpoint must be a real push service) | NEW | app/api/admin/push/subscribe/route.js |
| `DELETE /api/admin/push/subscribe` (only the owner's device) | NEW | app/api/admin/push/subscribe/route.js |
| `POST /api/admin/push/test` (own devices only, 3/min, no order data, no local send) | NEW | app/api/admin/push/test/route.js |
| Storage: local `.data/push-subscriptions-local.json` / Firestore `adminPushSubscriptions` | NEW | lib/admin-push.js save/remove/listSubscriptions |
| Sent ids: local `.data/push-sent-local.json` / Firestore `adminPushSent` | NEW | lib/admin-push.js sentIds/markSent |
| VAPID keys from `APEX_VAPID_PUBLIC_KEY` / `APEX_VAPID_PRIVATE_KEY` | NEW | lib/admin-push.js `vapidConfig` |
| VAPID ES256 JWT (RFC 8292) on node:crypto | NEW | lib/admin-push.js `vapidJwt` |
| aes128gcm payload encryption (RFC 8291/8188) on node:crypto | NEW | lib/admin-push.js `encryptPayload` |
| Lock-screen text = order code + first name only; amounts/emails scrubbed | NEW | lib/admin-push.js `pushPayloadOf` |
| Area filtering + per-type switches; access re-read from current claims each run | NEW | lib/admin-push.js `mayReceive`, `planDeliveries`; cron `accessFor` |
| Cron `/api/cron/admin-alerts` with the eShipper-tracking auth check (CRON_SECRET or dev token) | NEW | app/api/cron/admin-alerts/route.js `secretOk` |
| Local mode never sends unless `APEX_PUSH_LOCAL_SEND=1` (dry run) | NEW | lib/admin-push.js `pushSendAllowed`; cron + test routes |
| Cron in `vercel.json` (daily, like the other jobs) | NEW | vercel.json |
| Env docs | NEW | docs/admin-redesign/PUSH-SETUP.md |
| Tests: encryption round trip, wrong device, VAPID JWT shape + signature, area filtering, payload privacy, endpoint allowlist, delivery plan, send headers | NEW | tests/admin-push.test.mjs (in `npm test`) |

## Not in this package (for the Settings › App and full screen builder)

The SetApp screen's UI (Install Apex Admin card, Turn on alerts button, the six alert switches,
"See how alerts look", "Alerts need setting up" note) belongs to the Settings page. It should call
`window.apexPush` (listen for `ax:push-changed`); the switch list is `status().typeList`.
