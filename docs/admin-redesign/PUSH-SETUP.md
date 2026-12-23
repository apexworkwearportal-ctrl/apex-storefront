# Apex Admin app and push alerts: set-up

The admin can be installed as its own app (Chrome "Install Apex Admin", iPhone Safari "Add to Home
Screen") and can send push alerts to the devices where an admin tapped **Turn on alerts**. The
customer shop is not affected: the manifest, the Apple tags and the service worker are linked from
admin pages only.

## Files

| What | Where |
|---|---|
| Web app manifest ("Apex Admin", `start_url /admin`, `scope /admin`, standalone, theme `#14122A`) | `public/admin.webmanifest` |
| Icons (192, 512, maskable 512, Apple 180): the real logo, unchanged, centred on white | `public/admin-icons/` |
| Manifest + Apple touch icon + Apple web app tags + theme colour | `app/[lang]/(site)/admin/layout.js` (metadata, viewport) |
| Service worker (scope `/admin/`; network first for admin pages; never caches `/api/` or anything with auth; clears its page copies on sign-out; shows alerts; badge) | `public/admin/sw.js`, served at `/admin/sw.js` |
| Registers the worker, `window.apexPush` for Settings › App and full screen | `components/admin/shell/PwaRegister.js` |
| Push logic (VAPID JWT, aes128gcm encryption, storage, who gets what) | `lib/admin-push.js` (tests: `tests/admin-push.test.mjs`) |
| APIs (full admins only) | `GET /api/admin/push/key`, `POST`/`DELETE /api/admin/push/subscribe`, `POST /api/admin/push/test` |
| Job that sends new alerts | `GET /api/cron/admin-alerts` (Vercel Cron in `vercel.json`, same `CRON_SECRET` check as the eShipper tracking job) |

The worker moved from `/admin-sw.js` to `/admin/sw.js` (2026-12-23). Served under the admin path,
no browser lets it be registered with a scope wider than `/admin/`, so a script on a shop page can't
put it in charge of the shop. (Scope `/admin/` doesn't include the bare `/admin` URL; that page
still works normally, it just loads without the worker's offline copy.)

Lock-screen text is a neutral word plus the order code (`New order AWM-…`, `Artwork check …`,
`Apparel order update …`, `Shipping update …`, `Abandoned checkouts`, `Catalogue sync problem`),
plus the customer's first name for new orders and artwork. No supplier name, amount or email. The bell
keeps the full text.

Each admin account can have alerts on at most 20 devices; a device saved by one admin is never
moved to another (the browser makes a fresh push address instead).

No npm package was added: `web-push` is not installed, so VAPID (RFC 8292) and the payload
encryption (RFC 8291 / RFC 8188) are written on `node:crypto`.

## Environment variables (Vercel › Project › Settings › Environment Variables)

| Name | Value | Notes |
|---|---|---|
| `APEX_VAPID_PUBLIC_KEY` | base64url, 65 bytes (starts with `B`) | Sent to browsers. |
| `APEX_VAPID_PRIVATE_KEY` | base64url, 32 bytes | **Secret.** Never commit it, never paste it in chat. |
| `APEX_VAPID_SUBJECT` | optional, e.g. `mailto:support@apexworkwear.ca` | Contact the push services see. Default: `mailto:support@apexworkwear.ca`. |
| `APEX_PUSH_LOCAL_SEND` | `1` only to test on this computer | Without it, nothing is ever sent to a real device from `next dev` / the local preview. |
| `CRON_SECRET` | already set | Used by every cron job, including this one. |

Without both VAPID keys, `/api/admin/push/key` answers `{ configured: false }`, the Settings page
says alerts need setting up, and the job does nothing.

Make a key pair once (on any computer with Node; prints the two values, keep the private one safe):

```
node --input-type=module -e "import('./lib/admin-push.js').then(m=>console.log(m.generateVapidKeys()))"
```

Changing the keys later turns alerts off on every device (each admin taps Turn on alerts again).

## Where things are stored

| | This computer (next dev / local preview) | Production |
|---|---|---|
| Device subscriptions `{ uid, areas, types, endpoint, keys, ua, createdAt, updatedAt }` | `.data/push-subscriptions-local.json` | Firestore `adminPushSubscriptions/<sha256(endpoint)>` |
| Alert ids already pushed (kept 30 days) | `.data/push-sent-local.json` | Firestore `adminPushSent/<sha256(id)>` (`expireAt` field; add a TTL policy on it in the Firebase console if wanted) |

Both collections are written by the server (Admin SDK) only; `firestore.rules` has no rule for them,
so browsers can't read or write them.

## Who gets which alert

- The alerts are the bell's alerts (`lib/admin-work-queue.js`): new paid order, artwork needs a look,
  S&S order accepted, label made or label needs a check, abandoned checkouts (one per day), sync
  problems. Each is a switch per device (`window.apexPush.setTypes`).
- Every one of them is a full-admin area. Before each run the job re-reads each admin's current
  account (custom claims, `users/{uid}.role`); an account that is no longer an admin, or is
  disabled, gets nothing. Limited staff (e.g. Google Merchant only) get no alerts.
- Only alerts from the last 26 hours, newer than the device's subscription and not yet pushed are
  sent. More than 5 for one device becomes one "N new alerts" push.
- Lock-screen text: the order code (in the title) and the customer's first name only. Never an
  amount, a cost, an email address or a supplier order number.
- A tap opens that alert's admin page (same-site `/admin` pages only).
- A device the push service reports gone (404/410) is removed.

## How often

`vercel.json` runs `/api/cron/admin-alerts` once a day (23:30 UTC), like the other jobs, because
Vercel's Hobby plan only allows daily cron jobs. On the Pro plan, change its schedule to e.g.
`*/5 * * * *` to get alerts within minutes. Any scheduler can also call it with
`Authorization: Bearer <CRON_SECRET>`.

## iPhone

iOS 16.4 or later, and only in the Home Screen app (Safari › Share › Add to Home Screen › keep Open as
Web App on › Add). Alerts are asked for only after a tap on Turn on alerts.

## Regenerating the icons

The icons were made with `sharp` (already in node_modules): the whole logo resized (84% of the
square width; 74% for the maskable icon, so it fits the safe circle) and centred on white. The logo
itself is not changed.
