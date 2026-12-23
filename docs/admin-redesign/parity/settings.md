# Parity checklist: Settings (package `settings`)

Contract: `docs/admin-redesign/inventory/settings-portal.md` §0–19 (the portal §20–27 is not in this package).
Files: `app/[lang]/(site)/admin/settings/page.js` (P), `page.module.css`, `components/admin/TaxSettingsCard.js` (TAX),
`components/admin/ShippingZonesCard.js` (ZON), `components/admin/IntegrationsCard.js` (INT), new
`components/admin/shell/useInstallPrompt.js` (HOOK). Line numbers are in the new code.

Handler check (scripted, old backup vs new, text compared): `fetchFulfillmentSettings`, `handleToggleAutoSubmit`,
`handleSaveFulfillmentCredentials`, `fetchStripeSettings`, `handleSaveSettings`, `handleTestConnection`,
`handleCopyWebhook`, both shipping managers' load effects, `handleSave`, `addClass`, `updateClass`, `deleteClass`;
TAX `take/setRate/setCollect/setReg/resetRates/save/official`; ZON `load/set/save/toForm`; INT `load/set/save/testLogin/testB2`
are **byte-identical**. INT `clear` and `setLiveLabels` differ only in `window.confirm` → `useConfirm` (same question, same
cancel = nothing happens) plus a new confirm on live labels OFF. Every URL, method and body is unchanged.

Legend: KEPT (new file:line) · MOVED (where) · NEW.

## §0 Access, routing, page shape
| Item | Status |
|---|---|
| Route `/admin/settings` (+ `/fr/…`), client component | KEPT P:1 |
| Gating (sign-in, admin only, staff redirect, server `requireAdmin`, `adminFetch` token) | KEPT (shell + routes untouched; every call still `adminFetch`) |
| Page was one long scroll, no query string | MOVED → `?tab=payments|suppliers|tax|delivery|integrations|app` P:27, P:75-76; unknown/missing tab → payments (matches `lib/admin-nav.js` default). Shell draws the pill tabs; the page renders none. |
| Inbound links `/admin/settings` (no query) | KEPT (land on Payments). Better targets suggested in report (S&S keys → `?tab=suppliers`, Merchant key → `?tab=integrations`). |
| Whole-page loading "Loading Stripe Gateway Settings..." | KEPT as skeleton on Payments P:339 (other tabs no longer wait for Stripe) |
| Suspense for `useSearchParams` | NEW P:611 |
| Copy that said "above/below" between cards | MOVED: now names the tab ("Settings › Integrations", "on this page") ZON:117-125 |

## §1 Stripe Gateway Status
| Item | Status |
|---|---|
| ENABLED/DISABLED toggle, local only, saved with Save | KEPT P:350-353 (Pill + Switch in the Payments header; same setter `setSettings(prev => ({...prev, enabled: !prev.enabled}))`) |
| Eyebrow/title/subtitle | MOVED → PageHeader "Payments" / design subtitle P:29, P:345 |

## §2 Shared message banner
| Item | Status |
|---|---|
| One `message` state for Stripe + SinaLite, green/red, never auto-dismiss | KEPT P:335 (Note), shown on Payments P:357 and Suppliers P:467 |

## §3 Environment Mode
| Item | Status |
|---|---|
| Test / Live buttons → `settings.mode` | KEPT P:363-371 (radio choices, same setters) |
| Active-mode strip text | KEPT P:373-376 |
| Mode picks which key set is shown | KEPT P:340-343, P:385-418 |

## §4 API credentials
| Item | Status |
|---|---|
| Heading Live/Test | KEPT P:381 ("Live keys"/"Test keys") |
| Publishable key input (live/test, monospace, placeholder, helper) | KEPT P:385-396 (behind Replace…; same value/onChange) |
| Secret key input, prefilled mask, password type | KEPT P:398-410 (Replace…; select-on-focus added, value/onChange same) |
| Show Key / Hide Key (also unmasks whsec) | KEPT P:382 |
| Webhook signing secret input | KEPT P:412-422 |
| "Stored encrypted in Firestore" (inaccurate) | Replaced with accurate copy P:398 help ("never sent to customers' browsers") per inventory note |
| Test Stripe Connection + spinner text "Verifying Keys..." | KEPT P:425 |
| Result pill "Connected! Currency: X" / error | KEPT P:426-430 |
| Unrendered GET fields (`has*`, `lastUpdated`) kept in state | KEPT (state object unchanged) |
| "Replace…" pattern | NEW P:43-58 (`KeyRow`, display only) |

## §5 Stripe webhook
| Item | Status |
|---|---|
| Instructions + URL `${origin}/api/webhooks/stripe` | KEPT P:272, P:440-446 |
| Copy URL, "Copied!" 2 s | KEPT P:274-278, P:60-71 (`CopyLink`) |

## §6 SinaLite order & proof webhook
| Item | Status |
|---|---|
| Card + URL `/api/webhooks/sinalite` | MOVED → Suppliers P:543-554 (hydration-safe origin P:79) |
| Copy + `alert("SinaLite Webhook URL copied to clipboard!")` | KEPT P:547-552 |

## §7 SinaLite submission mode + OAuth credentials
| Item | Status |
|---|---|
| GET on mount, own `loadingFulfillment` | KEPT P:216-220 (effect unchanged, moved below the functions it calls) |
| Auto-submit toggle, saves immediately, optimistic + revert + alerts | KEPT P:477-492 → `pickSubmitMode` P:306 → unchanged `handleToggleAutoSubmit` |
| Confirm when turning Automatic ON (GAPS C11) | NEW P:308-316 |
| Disabled while saving/loading | KEPT P:479, P:486 |
| Mode explainer (Manual recommended / Automatic) | KEPT P:481-490, warning note P:493 |
| Client ID input | KEPT P:501-509 |
| Client Secret (masked, password) | KEPT P:511-521 |
| Endpoint target LIVE/TEST toggle, local until Save | KEPT P:524-533 (Segmented → `pickEndpoint` P:321 → same `setSinaliteUseLive(!sinaliteUseLive)`) |
| Confirm when switching endpoint to LIVE (GAPS C11) | NEW P:323-331 |
| Save SinaLite Credentials (banner, reload, alerts) | KEPT P:463-465 (header "Save supplier settings…") + P:536-538; confirm NEW P:294-303 |
| Enter in SinaLite inputs submitted the Stripe form (quirk) | FIXED as GAPS says: own form `ax-sinalite-form` P:496 |
| No "Test SinaLite" button | unchanged (none) |

## §8 Save Stripe Settings
| Item | Status |
|---|---|
| POST whole `settings` | KEPT (`handleSaveSettings` identical) |
| Submit + "Saving Configuration..." | KEPT P:354, P:449 ("Save payment settings…") |
| Confirm before saving to the live store | NEW P:283-292 |
| Enter in a Stripe input submits | KEPT (form P:359 → confirm) |

## §9 S&S Activewear API card
| Item | Status |
|---|---|
| `<SsApiKeysCard />` as-is (status, source, mask, local note, inputs, eye, Check & save, Remove + confirm, messages) | MOVED → Suppliers P:559 (file untouched) |
| Link to S&S ordering | NEW P:561-565 → `/admin/apparel/ss?tab=settings` |

## §10 Google Merchant Center card
| Item | Status |
|---|---|
| `<GoogleMerchantCard />` as-is (GET ?check=1, ID, key file, Check & save, Test, Remove, Register) | MOVED → Integrations P:599 (only mounted on that tab, so the live check runs only there, as GAPS A7 asks) |

## §11 Custom Print Pricing Engine
| Item | Status |
|---|---|
| Whole card (3 settings, Save, simulator) | MOVED → Print pricing › In-house formula (`/admin/pricing?tab=custom-print`, owned by the pricing builder; it already has `CustomPrintCostingTab` with the same API). Settings shows a link card P:566-570. Old code removed from this file. |

## §12 Sales tax (TAX)
| Item | Status |
|---|---|
| Explainer | KEPT TAX:121-125 |
| Info line (last saved / official rates / rates version / local notice) | KEPT TAX:192-199 |
| Loading | KEPT TAX:114 (skeleton) |
| Strict GET error, no default form | KEPT TAX:115 |
| GST rate input (required) | KEPT TAX:126-131 |
| Province table: code+name, Official, Rate (HST / provincial; GST-only text), collect checkbox labels | KEPT TAX:133-170 (.ax-tbl with data-label) |
| Registration numbers (5 fields, help copy) | KEPT TAX:179-189 |
| Reset to official rates (local only, keeps reg numbers, info message) | KEPT TAX:45-50, button TAX:103; confirm NEW TAX:74-81 |
| Save tax settings (POST whole form, local/live messages) | KEPT TAX:52-71, buttons TAX:104; confirm NEW TAX:82-92 |
| Messages | KEPT TAX:108, shown TAX:120 |

## §13 Local delivery & live rates (ZON)
| Item | Status |
|---|---|
| Explainer | KEPT ZON:114-120 |
| eShipper account status line | KEPT ZON:122-128 |
| Loading / error | KEPT ZON:108-109 |
| Live rate markup % (0-100, 0.1, required) | KEPT ZON:130-132 |
| Local courier cost $ (admin-only note) | KEPT ZON:133-135 |
| Box weight limits **kg**, real sizes 12×9×3 / 12×9×9 / 12×18×9 (Part C1) | KEPT ZON:138-150 |
| Heavier-carts note | KEPT ZON:151 |
| Local cities textarea + live count | KEPT ZON:153-155 |
| Rural FSA explainer | KEPT ZON:156-158 |
| Derived local postal codes + unmapped warning | KEPT ZON:159-167 |
| Last saved line + "this computer only" | KEPT ZON:172-175 |
| Save shipping settings (same body) | KEPT ZON:56-81, buttons ZON:101, ZON:176; confirm NEW ZON:84-95 |

## §14 Integrations (INT)
| Item | Status |
|---|---|
| 8 FIELDS (eShipper ×2, Places, B2 ×5) | KEPT INT:16-25 |
| B2 sub-header + invalid / none status | KEPT INT:258-263 |
| Per-field input (maxLength 200, spellCheck off, keep placeholder) | KEPT INT:176-201 |
| Per-field Clear (only source=settings) + confirm → DELETE ?field= | KEPT INT:102-117, INT:194 |
| Per-field status line incl. "ignored" | KEPT INT:31-39, INT:197-199 |
| Live eShipper labels block, confirm on ON, local note, sent alone | KEPT INT:151-174, INT:216-233; confirm on OFF NEW (button ends in "…") |
| Last saved line | KEPT INT:272-275 |
| Test B2 connection (enabled rule, tooltip) | KEPT INT:135-148, INT:266-268 |
| Test eShipper login (enabled rule, tooltip) | KEPT INT:120-132, INT:248-250 ("Test eShipper sign-in") |
| Save integrations (only non-empty, "Enter a value to save.", form cleared) | KEPT INT:62-87, buttons INT:204, INT:269; confirm NEW INT:90-100 (skipped when nothing typed so the old message still shows) |
| One Save for all fields | KEPT: the eShipper and B2 cards are two forms with the same submit (INT:239, INT:257) |

## §15 In-house print shipping classes (P)
| Item | Status |
|---|---|
| GET defaults / fetch errors to console | KEPT P:763-773 |
| Loading | KEPT (skeleton) P:621 |
| Explainer (both paragraphs) | KEPT P:825-826 |
| Add class (same defaults) | KEPT P:799-811, button P:626 |
| Row fields (title, base, per addl box, estimate) | KEPT P:648-660 (.ax-tbl) |
| ✕ remove, no confirm, local | KEPT P:661-663 |
| Save + alerts (success/error) | KEPT P:775-797, button P:671; confirm NEW P:817-820 |
| `active` flag kept as-is in the payload | KEPT (no control added; `updateClass` only touches edited fields) |
| Empty list | NEW P:632 |

## §16 Apparel shipping classes (P)
| Item | Status |
|---|---|
| Same as §15 (GET, add `class-<ts>` 12.99/2.00, fields, ✕, Save + alerts) | KEPT P:677-756; confirm NEW P:736-739 |
| Out-of-date first paragraph | FIXED P:744 (mixed carts: apparel priced by address); second paragraph KEPT P:745 |

## §17 Shipping adjustments API
Not on Settings (Dashboard). Untouched.

## §19 Confirms / alerts / external calls
| Item | Status |
|---|---|
| Confirm: Remove S&S keys, Remove Google key | KEPT (cards untouched) |
| Confirm: Clear integration field, Live labels ON | KEPT (now `useConfirm` sheets) |
| Alerts: SinaLite copy, SinaLite toggle/save failures, both class saves | KEPT (handlers identical) |
| No confirm before: Stripe mode, Stripe enable, auto-submit, LIVE endpoint, ✕ rows | Stripe mode/enable are covered by the new Save confirm; auto-submit ON and LIVE endpoint get the GAPS C11 confirms; ✕ rows still no confirm (local until Save) |
| External calls (Stripe test, S&S, Merchant ?check=1, eShipper test, B2 test) | KEPT, unchanged; Merchant check now only when Integrations opens |
| Keyboard: Enter submits each card's own form | KEPT (Stripe, SinaLite, Tax, Zones, Integrations ×2, S&S, Merchant) |

## App and full screen (NEW tab, SetApp.html)
| Item | Status |
|---|---|
| Open as an app card, real logo, Installed / Running as an app / Not installed pill | NEW P:980-999 |
| Install Apex Admin (Chrome `beforeinstallprompt`, hidden when standalone/installed) | NEW P:990, HOOK |
| How to do it in Chrome (sheet) | NEW P:991, sheet P:1049 |
| Full screen explanation + button (Fullscreen API, Esc) | NEW P:1002-1014 |
| Show the Full screen button / Start in full screen (per device) | NEW P:1010-1011 (saved to localStorage `ax-app-prefs`; shell must read them, see report) |
| On iPhone steps + See the iPhone steps (sheet) | NEW P:1018-1023 |
| Alerts: status pill, Turn on alerts on this device (`window.apexPush?.enable({types})`), per-event switches per device, privacy note | NEW P:1025-1035, P:949-965 |
| See how alerts look (sheet; order code + first name only, no amounts/emails, GAPS C10) | NEW P:1034, P:1058-1070 |
| Preview + See the app window (sheet) | NEW P:1037-1045, P:1071-1082 |
| Save on this device | NEW P:926-938, header P:975 |

## Counts
107 rows: KEPT 81 (incl. 1 copy corrected, 1 "unchanged: none", 1 confirm-coverage row) · MOVED 7 · FIXED 2 (SinaLite Enter-key quirk, out-of-date apparel copy; both as GAPS says) · NEW 17 rows (whole App tab, Replace… pattern, link cards, added confirms) · MISSING 0.
