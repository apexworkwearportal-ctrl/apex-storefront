# Admin redesign build log (for Claude, to continue after context loss)

Owner request 2026-12-23: build the designer handoff (docs/admin-redesign/BUILD-SPEC.md + design/) overnight. Every feature wired, tested, working; no rollback wanted. Backup made first.

## Setup (done)
- Backup: E:/Claude Projects/apex-storefront-backup-dec23-beforeAdminRedesign (copy of wt-eshipper incl. uncommitted work, .env.local, .data; no node_modules/.next).
- Redesign worktree: E:/Claude Projects/apex-storefront-master/wt-admin-redesign, branch feat/admin-redesign (from fix/eshipper-pickup-insurance HEAD + its uncommitted work copied in). NOTHING COMMITTED (owner: no commit/push before they test locally).
- Dev server: launch config "apex-redesign-3000" (port 3000, browser tab-14, signed in as admin). wt-eshipper server stopped.
- Design pack unzipped to docs/admin-redesign/.

## Rules (owner + spec)
- No feature/setting may disappear; restyle + reorganize only; new features OK.
- Public storefront design untouched (only the customer account area changes; site navbar stays).
- Speed first; clean code.
- Security top notch: admin = custom claim, server-checked; never weaker.
- Costs/profit/supplier names admin-only. Production progress strip "Internal · staff only".
- Confirm/preview before emails, S&S orders, eShipper labels, live store saves, deletes.
- Real logo unchanged.
- Live-data safety: no live Firestore writes from testing, no checkouts, no SinaLite placeOrder, no eShipper PUT /ship, no customer emails, no Stripe/SinaLite webhook/key changes. Push subscriptions etc. local-only on this computer.

## Owner follow-up (mid-build, 2026-12-23)
- Use a whole team of agents: builders, testers, UI checks, responsiveness, security, ethical hacking, dead-code removal (anything without a purpose is out), old-vs-new feature parity check for EVERY function.
- "Everything needs to work so that money is never lost": prices, markups, formulas, shipping (SinaLite, eShipper, Huuneh). -> money golden-master tests (tests/money-golden.test.mjs, tests/golden/money-golden.json) generated from the pre-redesign code; must stay green.
- Live eShipper booking fails: live master (c2261f7) does NOT contain the local eShipper fixes (uncommitted on wt-eshipper). Tell owner; developers need the branch.

- Owner (later): "Once done, make a branch and push. Only 1 branch with all changes we did since last branch we made. I do not want multiple branches." -> at the very end: commit everything in wt-admin-redesign on feat/admin-redesign (contains the uncommitted wt-eshipper work too) and push ONLY that branch. Never master. Do not push wt-eshipper's fix/eshipper-pickup-insurance.

- Owner: "Make sure all pricing works the same, all tests are done, all options are checked for costs, markups, prices... This is strictly a UI redesign." -> HARD RULE: no edits to money/shipping/tax/pricing lib files or the logic of existing API routes. New APIs are read-only helpers (search, needs-action counts, notifications) that never compute prices. Prove at end: diff vs backup of every lib/ + app/api file (only additive, listed), money-golden tests green, every price option exercised in the UI against old values.

## Progress
- [x] admin.css design system written (app/[lang]/(site)/admin/admin.css, all .ax-scoped)
- [x] Shell: lib/admin-nav.js, components/admin/ui/index.js, components/admin/shell/{AdminShell,CommandPalette,NotificationsPanel,icons}.js, admin layout (server, theme script on .ax-theme-root), loading.js. Old layout saved at docs/admin-redesign/old-admin-layout.js.txt.
- Team workflow wf_420c084e-575 (script: scratchpad team-build.js): 12 builders -> gate -> 16 verifiers -> fixers -> recheck. Money golden agent running separately (tests/money-golden.test.mjs).
- [x] Money golden master: 7,146 cases / 119 groups (tests/money-golden.test.mjs, regenerate: node scripts/money-golden/generate.mjs, --check). npm test 428/428. Baseline = current local state (incl. approved price-by-address work, identical to wt-eshipper). Pre-existing note for owner: lib/promo-validation.js expiry uses server-local midnight (fine on UTC servers like Vercel; on Toronto-time server a code expires a day early). Not fixed (money logic, out of scope).
- GAPS.md Part C decided: keep today's behaviour everywhere (strictly UI).
- [x] Inventory + plan (workflow wf_95c023b1-e25 -> docs/admin-redesign/inventory/*.md, PLAN.md, GAPS.md)
- [ ] Baseline storefront screenshots (docs/admin-redesign/baseline/)
- [ ] 1 Shell  - [ ] 2 Orders  - [ ] 3 Products/pricing  - [ ] 4 Shop/Google  - [ ] 5 Reports/users/settings  - [ ] 6 Portal  - [ ] 7 Phone  - [ ] 8 Full screen/PWA/push
- [ ] Security review  - [ ] Full feature check vs inventory  - [ ] Storefront unchanged check

## 2026-12-23: team build finished, verified, NOT committed yet (waiting for owner's local test)
- Team run wf_420c084e-575: 45 agents (12 builders, gate, 16 checkers, fixers, recheck). Parity: docs/admin-redesign/parity/FINAL.md → 1,953 old features checked, 0 missing.
- My checks after: npm test 449/449 (incl. 7,146 money golden cases), i18n 0 errors, production build OK, lint has no new problems (20 already in the old code).
- lib/ + app/api vs backup: identical except new admin files and 4 unused helpers removed (inProofReview, awaitingSinalite, TONE_STYLES, describeSizes). Reverted the two non-UI route changes (checkout/resume rate limit, contact form limits) to keep "strictly UI".
- Fixes done by me: stacked pop-ups (Escape closes only the top one, no focus jump), S&S old tab names light the right menu tab, phone tables never too wide, Merchant "Register" asks first, dark mode remembered by cookie (no console warning), page content never see-through while sliding in.
- Browser: all 39 admin routes load without errors; phone 390px + dark mode checked; storefront home + product page match the baseline screenshots.
- Open owner decisions: (1) Print pricing simulator now uses the real checkout engine (the old Settings simulator used a rougher formula); (2) new sidebar layout (5 groups) replaces the original one; (3) firestore rules: customers can read supplier fields on their own order doc (pre-existing, not changed); (4) SinaLite webhook fails open if its secret is missing (note-only per scan decisions).
- Next: owner tests on localhost:3000/admin → then ONE branch feat/admin-redesign, commit everything, push only that branch.
