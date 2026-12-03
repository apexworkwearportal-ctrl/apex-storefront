# SinaLite fixtures

Read-only responses from `GET /product/{id}/en_ca` on the live SinaLite API, saved on 2026-12-03
with `node --env-file=.env.local scripts/fetch-sinalite-fixtures.mjs 1 102`.

| File | Product |
|---|---|
| `product-1.json` | 1: Business cards 14pt (Profit Maximizer) |
| `product-102.json` | 102: Banners 13oz Matte Vinyl |
| `products.json` | `GET /product` catalog list (192 products) |

The response is `[options, pricingTable, metadata]`:

- `details[0]` lists every option as `{ id, group, name, hidden }`. This is what the storefront uses.
- `details[1]` holds `{ hash, value, markup }` rows. The hashes are not md5 of option ids, names or
  group/id pairs in any order or with any separator we tried. They're probably salted, so this table
  **can't** be used to find valid option combinations. Availability is decided by pricing
  combinations instead (`lib/sinalite-catalog.js` → `resolveAvailability`).
  In `product-102.json` this table is trimmed to its first 200 of 36,765 rows to keep the repo small.
- `details[2]` holds metadata flags, for example `plus` and `custom_size`.

Pricing quirks seen on the live API:

- An unavailable combination returns HTTP 200 with `{"error":"N/A"}` and no price.
- A request that leaves out a group still gets priced using SinaLite's own default. `/api/price` now
  rejects incomplete selections for that reason.
- `price` is the total for the job, not per unit.

`scripts/test-product-options.mjs` runs offline checks of the option rules against these files.
