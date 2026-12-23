# Apex admin redesign: handoff for Claude Code

This folder holds the approved Apex Workwear admin redesign, ready for Claude Code to build from.

- `BUILD-SPEC.md`: what to build. Rules, design tokens, the sidebar, phone and app notes, every screen, and where each old admin page went.
- `design/index.html`: every screen as plain HTML. Open it in Chrome or Safari, no internet needed (fonts fall back to the system font offline). Links between screens work, and the Dark mode switch is remembered across pages.
- `design/screens/`: the screens themselves. `M-*.html` and `Phone*.html` are the phone versions. `apex.css` holds all colours, type and components.

## How to use it

1. Unzip and copy the whole `admin-redesign-handoff` folder into your website's code folder, for example as `docs/admin-redesign`.
2. Open Claude Code in that code folder. Plan mode is a good start, so it shows you the plan before changing anything.
3. Paste the prompt below. If you put the folder somewhere else, change the path in the first line.
4. Let it work one section at a time, and check each section in the browser before saying go on to the next.

## Prompt to paste into Claude Code

```
Read docs/admin-redesign/BUILD-SPEC.md fully, then open docs/admin-redesign/design/index.html and look at the screens it links to, desktop and phone.

Rebuild the Apex Workwear admin panel (/admin) to match this design. Rules:
- Keep every existing feature, page, field, setting and action working. Section 6 of the spec maps each old page to its new place. If you find something in the code the spec doesn't cover, keep it and ask me where it should go.
- Don't change the customer-facing website or its navbar. In the customer portal, only redesign the account area under the navbar.
- The production progress on order pages is internal and staff only. Customers only ever see the status set with Change status.
- Costs, profit and supplier names stay admin-only.
- Keep the confirm or preview step before emails, S&S orders, eShipper labels, live store saves and deletes.
- Use the real Apex logo from the codebase, unchanged, wherever the design shows the text placeholder.

Work in this order, one section at a time:
1. Shell: sidebar (5 groups, 17 items), pill tabs, top bar with Full screen, bell and Dark mode, light and dark themes.
2. Orders: Needs action, print orders, apparel orders, artwork proofs, abandoned checkouts, both order pages and their pop-ups.
3. Print and apparel products, categories and pricing.
4. Shop: storefront, promo codes, Google.
5. Reports, users and settings.
6. Customer portal account area.
7. Phone layouts.
8. Full screen, installable app for Chrome and iPhone, and push alerts.

Before each section, tell me your plan and which files you'll change. After each section, run the site and compare it with the matching HTML screen, then stop so I can check it.
```

## Notes

- The logo in the design is a text placeholder. The real logo must be used unchanged.
- Figures in [brackets] are unknown values in the design. Use the real data.
- Artwork proofs is a best guess, because the screen document didn't show the current Print Proof Review page.
