# Customer uploads on Backblaze B2: setup

Every new customer artwork upload (PDF, PNG, JPG/JPEG or SVG, up to 500 MB; SVG up to 20 MB) goes straight from the browser into a private Backblaze B2 bucket. Admin replacements on the order page go there too. Our server never carries the file bytes. It does four things: it hands out short-lived upload links, checks each file after it arrives, keeps paid orders' files permanently, and serves files through permanent signed links.

Existing Cloudinary and Firebase links on old orders and carts are left as they are. Nothing migrates them, and nothing deletes them.

## How it works

| Step | Route | What happens |
|---|---|---|
| 1 | `POST /api/upload/start` | The server checks the name, size and type, then creates the key itself. Customers get `pending/<yyyy-mm>/<id>/<name>`. Admins, who must be signed in, get `orders/…`. It returns one presigned PUT (files up to 25 MB, valid 15 min, locked to the exact Content-Type and Content-Length) or presigned 16 MB part URLs (valid 60 min, each locked to its length), plus a signed token. |
| 2 | browser → B2 | The file is sent with an upload progress bar. Parts go 3 at a time, and each part is retried up to 3 times. |
| 3 | `POST /api/upload/complete` | The server asks B2 about the file: HeadObject (size), the first 4 KB (magic bytes), and for SVG and PDF the whole file (safety scan). If anything is wrong, the file is deleted and a plain message is shown. |
| 4 | `GET /api/upload/file?f=…&sig=…` | The permanent link saved on carts and orders. PNG, JPEG and PDF get a 302 to a fresh 10-minute B2 download link (a PDF always as a download). SVG is streamed through our server with a sandboxing CSP. |
| 5 | when an order is paid | Its files are copied from `pending/` to `orders/`. The link stays the same. |

## 1. Create the bucket (B2 web console)

1. Go to **B2 Cloud Storage → Buckets → Create a Bucket**.
2. Name it, for example `apex-customer-artwork`.
3. Set **Files in Bucket are: Private**. Never make it public.
4. Default encryption: **Enable** (SSE-B2).
5. Object Lock: off.
6. Note the bucket's **Endpoint**, for example `s3.us-west-004.backblazeb2.com`. The region is the middle part: `us-west-004`.

## 2. Create an application key limited to that bucket

1. Go to **Application Keys → Add a New Application Key**.
2. **Allow access to Bucket(s):** choose only the artwork bucket. Never use "All".
3. **Type of access:** Read and Write.
4. **Allow List All Bucket Names:** leave unticked.
5. The key needs these capabilities, which "Read and Write" on one bucket gives you: `listFiles`, `readFiles`, `writeFiles`, `deleteFiles`. The B2 CLI can create exactly that:
   ```
   b2 key create --bucket apex-customer-artwork apex-uploads listFiles,readFiles,writeFiles,deleteFiles
   ```
6. Copy the **keyID** and the **applicationKey**. The application key is shown only once.

## 3. Paste the keys in the admin (the normal way)

**Admin → Settings → Integrations → Backblaze B2 (customer uploads)**

| Field | Example |
|---|---|
| B2 Key ID | `004a1b2c3d4e5f60000000001` |
| B2 Application Key | `K004…` (write-only: after saving, the page only shows "ending in ••••abcd") |
| B2 bucket name | `apex-customer-artwork` |
| B2 S3 endpoint | `https://s3.us-west-004.backblazeb2.com` |
| B2 region | `us-west-004` |

- Click **Save integrations**, then **Test B2 connection**. The test makes one read-only HeadBucket call and writes nothing.
- The values are stored encrypted, like the eShipper login: `lib/integration-secrets-store.js` with `lib/secret-box.js`, AES-256-GCM, key `SETTINGS_ENCRYPTION_KEY` or the Firebase key.
- On the live site they are kept in Firestore `settings/integration_credentials`. On a developer's computer they go to `.data/integration-secrets-local.json`.
- The server caches them in memory for 60 seconds.
- B2 is used only when **all five** are saved here. Otherwise all five come from the environment variables below, never a mix.
- The endpoint must be exactly `https://s3.<region>.backblazeb2.com` for the same region. Anything else is refused, so a saved setting can't point the server at another host (SSRF).

> **A developer's computer with keys saved in its local admin uploads to the real bucket.** Without keys, `next dev` uses a local fake bucket in `.data/uploads/` (git-ignored) with the same flow, so the progress bar and checks can be tried without B2.

### Environment variables (optional fallback, Vercel → Settings → Environment Variables)

```
B2_KEY_ID=
B2_APPLICATION_KEY=
B2_BUCKET=
B2_ENDPOINT=https://s3.us-west-004.backblazeb2.com
B2_REGION=us-west-004
UPLOAD_SIGNING_SECRET=   # required in practice: a long random string (see below)
```

**`UPLOAD_SIGNING_SECRET` signs the permanent file links.** Set it once, to at least 32 random characters, and **never change it**: changing it breaks every saved link. On the live site it is **required** (uploads answer "not set up" without it, or when it is shorter than 32 characters); only on a developer's own computer do the links fall back to `SHIPPING_QUOTE_SECRET` / `CRON_SECRET` / a random key.

## 4. Bucket CORS rules (B2 console or b2 CLI)

The browser uploads straight to B2, so the bucket must allow our sites. **CORS rules are set in the B2 web console** (Bucket Settings → CORS Rules → "Use custom CORS rules") **or with the b2 CLI**. They are not set from our code.

`ExposeHeaders: ETag` is **required**: multipart uploads (files over 25 MB) need each part's ETag.

`cors.json`:
```json
[
  {
    "corsRuleName": "apexUploads",
    "allowedOrigins": [
      "https://www.apexworkwear.ca",
      "https://apexworkwear.ca",
      "https://apex-storefront-*.vercel.app",
      "http://localhost:3000"
    ],
    "allowedOperations": ["s3_put", "s3_get", "s3_head"],
    "allowedHeaders": ["content-type", "content-length", "range"],
    "exposeHeaders": ["ETag"],
    "maxAgeSeconds": 3600
  }
]
```
```
b2 bucket update --cors-rules "$(cat cors.json)" apex-customer-artwork allPrivate
```
- B2 accepts one `*` wildcard per origin. **Never list `https://*.vercel.app`**: that is every Vercel project on the internet, an attacker's included. Use this project's own preview pattern (Vercel → the project → Deployments shows it, for example `https://apex-storefront-git-*-team.vercel.app`) and change `apex-storefront-*` above to match.
- Take `http://localhost:3000` out once local testing against the real bucket is no longer needed.

## 5. Lifecycle rule: delete unused uploads after 30 days

**Owner summary:** a file a customer uploads but never orders with is kept **30 days**, then deleted automatically. As soon as an order is **paid**, its files move to the permanent area and are **never deleted**. Files an admin uploads on the order page are permanent at once. Old Cloudinary and Firebase files are not touched.

In the B2 console, go to **Buckets → (bucket) → Lifecycle Settings → "Use custom lifecycle rules"** and add **two** rules:

| File name prefix | Days from uploading to hiding | Days from hiding to deleting |
|---|---|---|
| `pending/` | `30` | `1` |
| `incoming/` | `1` | `1` |
| `orders/` | *(empty: never)* | `1` |

`incoming/` holds files for a few seconds while they upload: the server copies each one to its real key, checks that copy, and removes the incoming copy. The rule only clears leftovers, for example from an abandoned upload.

Or with the CLI:
```
b2 bucket update --lifecycle-rules '[{"fileNamePrefix":"pending/","daysFromUploadingToHiding":30,"daysFromHidingToDeleting":1,"daysFromStartingToCancelingUnfinishedLargeFiles":7},{"fileNamePrefix":"incoming/","daysFromUploadingToHiding":1,"daysFromHidingToDeleting":1},{"fileNamePrefix":"orders/","daysFromUploadingToHiding":null,"daysFromHidingToDeleting":1}]' apex-customer-artwork allPrivate
```

- **The `orders/` rule never hides a file:** "days from uploading to hiding" stays **empty**, so paid orders' files stay forever. It only purges versions that are already hidden (B2 keeps every version, and a plain delete only hides a file), for example a refused admin upload. Never put a number in its first column, and make sure no bucket-wide rule (an empty prefix) exists.
- Our code only ever deletes three kinds of files:
  - a file that failed its check at upload (that exact version is deleted for good, so a refused file doesn't linger as a hidden version);
  - the `incoming/` copy of a cancelled or finished upload;
  - the `pending/` copy right after it has been copied to `orders/`.

  A file that passed its check is never deleted by the code, and nothing deletes a paid order's file.
- **Why the key has `deleteFiles`:** deleting a refused file's exact version needs it (hiding needs only `writeFiles`). Keep the key secret: it could delete stored files. If you prefer, turn on **Object Lock** for `orders/` files in the B2 console, so even a leaked key can't delete paid orders' artwork.
- Unfinished multipart uploads (a closed tab) on `pending/` are cancelled after 7 days by `daysFromStartingToCancelingUnfinishedLargeFiles`, if your B2 account offers that lifecycle field. If it doesn't, run `b2 file large unfinished cancel` from a monthly job. Unfinished admin uploads under `orders/` are rare: cancel them the same way by hand.
- Optional cleanup idea: a monthly report of `pending/` files older than 25 days that a cart still references. Today the checkout simply refuses an expired file with: "Your uploaded file for {product} has expired. Please upload it again."

### How paid files are kept (promotion)
- `lib/order-finalize.js` (Stripe webhook and success page) and the local `mock_stripe` checkout call `schedulePaidOrderUploads(order)` once an order is paid. This runs after the reply has been sent, so it never delays or blocks the payment.
- Every `/api/upload/file?f=…` link anywhere on the order is promoted: item artwork, apparel logos, mockup snapshots and admin replacements. A promotion is a server-side copy (`pending/x` to `orders/x`), checked by size. The pending copy is deleted only after that check. Running it twice is safe.
- Failures are logged and saved to a retry list: Firestore `uploadPromotions/{orderId}`, or `.data/upload-promotions-local.json` on a developer's computer. A **daily cron** at 09:30 UTC (`/api/cron/promote-uploads`, protected by `CRON_SECRET`) retries the list and re-checks paid orders from the last 3 days.
- Admins can run the same retry, or promote one order, with `POST /api/admin/uploads/promote` `{ orderId? }`.

## 6. What it costs (B2 pricing, late 2026; check backblaze.com/cloud-storage/pricing)
- **Storage:** about **US$6 per TB per month**, and the first 10 GB are free. For example, 2,000 orders a year at 50 MB each adds about 100 GB a year, roughly **US$0.60 a month** after the first year. Pending files cost almost nothing because they are deleted after 30 days.
- **Uploads (ingress):** free.
- **Downloads (egress):** free up to 3× the stored amount each month. Admins and print shops opening files stay well inside that.
- **API calls:** uploads and deletes are free (class A). HEAD, GET and copy (class B/C) cost $0.004 per 10,000 beyond a daily free allowance. That is cents a month at our volume.

## SECURITY

What protects the upload feature, layer by layer:

1. **Private bucket, narrow key.** The bucket is private. The key is limited to that one bucket and cannot list other buckets. It is stored encrypted, is write-only in the admin (only the last 4 characters are ever shown), and is never logged or returned. Errors are logged only as `ErrorName (status)`.
2. **No SSRF.** The server only talks to `https://s3.<region>.backblazeb2.com`, with the region checked against the endpoint.
3. **Server-made keys.** The browser never chooses a key, a prefix or a folder. Keys are `pending|orders/<yyyy-mm>/<24 random chars>/<safe name>`. Safe names allow only letters, digits, `.`, `_` and `-`, at most 100 characters. The extension always follows the verified type, never the uploaded name.
4. **Customers can't write to `orders/`.** Only a request with `purpose: "admin"` from a signed-in admin (`requireAdmin`: Firebase ID token with the admin claim) gets an `orders/` key.
5. **Signed tokens.** The start token is an HMAC (SHA-256) over the key, size, type, multipart upload id, mode and expiry (3 h). `complete` and `abort` refuse any tampered or expired token, or one made for another store. Each token kind (upload, local part, file link) has its own signing prefix, so one can't be replayed as another.
6. **Locked uploads.** Presigned PUTs sign Content-Type and Content-Length, and each part URL signs its own length. They expire after 15 or 60 minutes.
   - A single PUT goes to `incoming/`. On `complete`, the server copies it to the real key, which no upload link can write, and checks **that** copy. The real key is written only once, so re-using a still-valid link can't swap a checked file for another.
   - Multipart part links stop working once the upload is completed.
   - `abort` never deletes anything in `orders/`.
7. **Verified after upload, before anything uses the file** (`/api/upload/complete`):
   - the size equals the declared size;
   - the magic bytes match the declared type: `%PDF-`, the PNG signature, `FF D8 FF`, or an SVG start;
   - **SVG** (`lib/svg-safety.js`) is checked by a strict allow-list XML tokenizer that fails closed. It refuses:
     - any element that is not a plain graphics element, such as `script`, `foreignObject`, `iframe`, `embed`, `object`, `a`, `animate*`, `set` or `feImage`;
     - any `on…=` attribute, and any href that isn't `#local` (except an inline PNG or JPEG data image);
     - `javascript:`, `vbscript:` and `data:`, even after decoding `&#…;` and removing whitespace;
     - a DOCTYPE with an internal subset, any `<!ENTITY>` (XXE, billion laughs), and `xml-stylesheet` and other processing instructions;
     - CSS with `url()` other than `url(#id)`, `@import`, `expression()`, escapes or `-moz-binding`;
     - namespaces other than SVG, xlink and inert editor ones (Inkscape, Sodipodi, RDF, CC, DC, Adobe, Serif, Sketch);
     - invalid UTF-8, NUL bytes, files over 20 MB, nesting deeper than 50 and more than 100,000 elements.
   - **PDF** (`lib/pdf-safety.js`) is streamed through once with bounded memory and time (2 minutes). It refuses scripts, launch and remote go-to actions (including opening an attachment), rich media, 3D scripts, movies and sounds, form submit / import, additional actions (`/AA`) and an `/OpenAction` that is anything but "go to a page", including `#xx`-escaped names, names inside strings and comments, and names inside compressed object streams (decoded with caps: Flate, LZW, ASCIIHex, ASCII85, RunLength, PNG / TIFF predictors). It follows the file's structure the way pdf.js does and refuses anything a reader would have to guess at (an object or stream starting inside a string or inside another stream, stray brackets, an object stream it can't decode). It also refuses encrypted PDFs. Attached files inside a PDF are allowed (owner decision, 2026-12-18): they cannot run by themselves and PDFs are always downloaded.
   - Anything that fails is **deleted** and the customer sees a plain message. Uploaded content is never echoed back.
8. **Served safely** (`/api/upload/file`). The link is HMAC-signed and has no path input. The Content-Type is ours, taken from the verified extension, never B2's or the uploader's. Headers:
   - `X-Content-Type-Options: nosniff`, `Referrer-Policy: no-referrer`, `Cache-Control: private`.
   - `Content-Security-Policy: default-src 'none'; img-src data:; style-src 'unsafe-inline'; sandbox`.
   - `Cross-Origin-Resource-Policy: same-origin` on files we stream.
   - Content-Disposition uses an RFC 5987 `filename*`.
   - PNG and JPEG open inline (`?download=1` makes them an attachment). **PDF is always an attachment**: a PDF viewer runs actions and links, so a customer file is never opened in a browser tab on the storage host. They are served from B2's own domain, never ours, with `response-content-type` and `response-content-disposition` set on the presigned link.
   - SVG is an attachment unless the link has `?inline=1` (for an `<img>` preview). It is streamed through our server with the sandbox CSP, so even in a new tab it can't run script or act as our site.
   - A polyglot, such as a PNG header followed by HTML, is only ever served as `image/png` with nosniff.
9. **Rate limits per IP:** 30 upload starts (tokens) per 10 minutes, 5 GB of uploads per hour, 120 complete/abort calls per 10 minutes and 600 file-link opens per 10 minutes. Over the limit, a friendly JSON message is returned.
10. **Admin-only tooling.** The Integrations page, the B2 test (read-only HeadBucket) and the promote route all require a full admin.

What remains, and what to add if needed:
- **Rate limits are per server instance** (in memory). Vercel runs many instances, so a determined attacker gets more than the numbers above. Recommended: a shared limiter (Upstash Ratelimit or Vercel KV) on `/api/upload/start`.
- **Bots:** if abuse shows up, add Cloudflare Turnstile (or reCAPTCHA) to `/api/upload/start`.
- **Malware scanning:** PNG, JPEG and PDF can still carry exploits for buggy viewers (we check structure, not every byte). As an optional extra, scan `pending/` files with ClamAV (for example a small worker or a B2 event notification) or VirusTotal before staff open them, and keep Acrobat and other viewers updated. Prefer the browser's built-in PDF viewer for customer files.
- **SVG strictness:** some older Illustrator "SVG 1.1 with Illustrator data" exports (with `<!ENTITY>` declarations or `<switch><foreignObject>`) are refused. Customers can re-export as plain SVG ("Export As → SVG") or send a PDF.
- **The old `/api/upload` route** (Cloudinary, through the server) is gone: every customer upload (product page, cart, apparel designer logos and mockup snapshots) uses `lib/upload-artwork.js`. Old Cloudinary links on existing carts and orders keep working as they are.
- **Keep `UPLOAD_SIGNING_SECRET` secret.** Anyone who has it could mint links to any stored file.
