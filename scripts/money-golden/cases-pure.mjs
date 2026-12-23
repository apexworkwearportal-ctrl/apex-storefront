// Golden-master cases for the pure money functions (no database, no network): every price,
// markup, formula, shipping and tax rule called directly with many inputs.
import { cartesian, sample, group } from "./util.mjs";

export function pureGroups({ L, F }) {
  const g = [];
  const {
    markup, customPrint, customOptions, decoration, ssCatalog, apparel, orderProfit, charge, shipRules, zones, fsa, boxes,
    freeShip, tax, taxAdmin, taxReport, splitter, stripeLines, priceCheck, eshipShip, rollLabels, catalog, starting, merchantFeed, recovery,
  } = L;

  // ── lib/markup-engine.js ─────────────────────────────────────────────────────────────────
  const tiersRule = { globalMarkupType: "tiers", quantityTiers: F.SITEWIDE_PRICING.quantityTiers };
  const rules = [
    {}, { defaultMarkupPercent: 40 }, { markupPercent: "22.5" }, { defaultMarkupPercent: null, markupPercent: 0 },
    tiersRule, { ...tiersRule, setupCharge: 5 }, { markupType: "tiers", quantityTiers: [{ minQty: "10", maxQty: "20", markupPercent: "12" }], markupPercent: 33 },
    { defaultMarkupPercent: "abc" }, { defaultMarkupPercent: -10 },
  ];
  g.push(group("lib/markup-engine.js#applyMarkupRule",
    cartesian([0, 0.01, 1, 9.99, 10.005, 123.456, 9999.99], [1, 25, 26, 100, 101, 500, 501, 99999, 100000], [0, 2.5], rules),
    (base, qty, setup, rule) => markup.applyMarkupRule(base, qty, setup, rule)));

  const products = [null, { useCustomMarkup: false, markupPercent: 99 }, { useCustomMarkup: true, markupPercent: 60 }, { saleDiscountPercent: 10 },
    { useCustomMarkup: true, markupType: "tiers", quantityTiers: [{ minQty: 1, maxQty: 100, markupPercent: 80 }, { minQty: 101, maxQty: 99999, markupPercent: 50 }], saleDiscountPercent: 100 }];
  const cats = [null, { useCustomMarkup: true, markupPercent: 45, setupCharge: 3 }, { saleDiscountPercent: "12.5" }];
  const parents = [null, { useCustomMarkup: true, markupPercent: 25, saleDiscountPercent: 5 }];
  const sitewides = [markup.DEFAULT_SITEWISE_SETTINGS, { globalMarkupType: "percentage", defaultMarkupPercent: 30, saleDiscountPercent: 20, setupCharge: 2 }, { ...F.SITEWIDE_PRICING, saleDiscountPercent: 0 }];
  const sellArgs = cartesian(products, cats, parents, sitewides, [0, 12.34, 250.5, "17.89"], [1, 26, 501]);
  g.push(group("lib/markup-engine.js#calculateSellingPrice", sellArgs,
    (product, category, parentCategory, sitewiseSettings, baseCost, quantity) => markup.calculateSellingPrice({ baseCost, quantity, product, category, parentCategory, sitewiseSettings })));
  g.push(group("lib/markup-engine.js#resolveSaleDiscount", cartesian(products, cats, parents, sitewides),
    (product, category, parentCategory, sitewiseSettings) => markup.resolveSaleDiscount({ product, category, parentCategory, sitewiseSettings })));

  // ── lib/custom-print-pricing.js ──────────────────────────────────────────────────────────
  g.push(group("lib/custom-print-pricing.js#parseQuantity", [[1], [0], [-5], [2.6], ["1,000"], [" 250 "], ["abc"], [null], [undefined], [{ value: "5,000" }], [{ value: 12 }], [NaN]].map((a) => a), customPrint.parseQuantity));
  g.push(group("lib/custom-print-pricing.js#parseSidesOrPages", [[1], [2], ["2 Sided"], ["2-sided"], ["Double"], ["Front Only"], ["single"], ["8 Pages"], ["16pp"], ["none"], [""], [null], [0], [-3]], customPrint.parseSidesOrPages));
  const settingsList = [customPrint.DEFAULT_CUSTOM_PRINT_SETTINGS, { colorClickCharge: 0.08, grayscaleClickCharge: 0.02, markupMultiplier: 2 }, { colorClickCharge: "0.06", grayscaleClickCharge: "0.015", markupMultiplier: 0.5 }];
  const flat = cartesian(
    [1, 49, 50, 250, 1000, 2501, "1,000", { value: 500 }, 0, -5, "abc"],
    [null, { imposition: 2, costPerM: 40, paperName: "100lb Gloss" }, { impositions: 4, paperCostPerM: 25.5 }, { imposition: 0, costPerM: -3 }, { imposition: 21, cost_per_m: 110 }],
    [1, 2, "2 Sided", "Front Only", { name: "2 Sided", value: 2 }, { label: "1 Sided" }],
    ["color", "bw", { type: "bw" }, "Grayscale", { name: "Colour" }],
    settingsList, [0, 15, "7.5"], [0, 3.5],
  );
  g.push(group("lib/custom-print-pricing.js#calculateCustomPrintPrice (flat)", sample(flat, 220, 101),
    (quantity, size, sidesPages, printMode, settings, basePrice, additionalUpcharges) => customPrint.calculateCustomPrintPrice({ quantity, size, sidesPages, printMode, settings, basePrice, additionalUpcharges })));
  const pages = cartesian(
    [1, 25, 100, 1000],
    [{ imposition: 2, costPerM: 67.5 }, { imposition: 4, costPerM: 0 }, null],
    ["8 Pages", "12 Pages", { name: "20 Pages", value: 20 }, { name: "4 pages", value: 4, type: "pages" }, "6 Pages", 16],
    [false, true, "separate_cover", "Separate Cover", "self"],
    [null, { name: "100lb Gloss Cover", costPerM: 125.25 }],
    ["color", "bw"], settingsList, [0, 40],
  );
  g.push(group("lib/custom-print-pricing.js#calculateCustomPrintPrice (pages)", sample(pages, 200, 202),
    (quantity, size, sidesPages, hasSeparateCover, coverPaper, printMode, settings, basePrice) => customPrint.calculateCustomPrintPrice({ quantity, size, sidesPages, sidesPagesType: typeof sidesPages === "number" ? "pages" : null, hasSeparateCover, coverPaper, printMode, settings, basePrice })));

  // ── lib/custom-product-options.js ────────────────────────────────────────────────────────
  g.push(group("lib/custom-product-options.js#normalizeCustomPrintSettings", [[null], [{}], [{ colorClickCharge: "0.06", grayscaleClickCharge: 0, markupMultiplier: "3" }], [{ colorClickCharge: 0.1, grayscaleClickCharge: 0.03, markupMultiplier: 1.2 }]], customOptions.normalizeCustomPrintSettings));
  const cps = customOptions.normalizeCustomPrintSettings({ colorClickCharge: 0.06, grayscaleClickCharge: 0.015, markupMultiplier: 2.5 });
  const customCases = [];
  for (const [id, p0] of [...Object.entries(F.CUSTOM_PRODUCTS), ["custom-defaults", { isCustom: true, name: "Defaults only", basePrice: 9.99 }]]) {
    const p = { ...p0, id };
    const model = customOptions.buildCustomModel(p);
    const keys = Object.keys(model.optionGroups);
    const combos = cartesian(...keys.map((k) => model.optionGroups[k].map((o) => o.id)));
    for (const combo of sample(combos, 45, id.length * 31)) customCases.push([p, Object.fromEntries(keys.map((k, i) => [k, combo[i]]))]);
    customCases.push([p, {}]);
  }
  g.push(group("lib/custom-product-options.js#computeCustomPrice", customCases, (p, sel) => {
    const model = customOptions.buildCustomModel(p);
    const r = customOptions.computeCustomPrice(p, model.optionGroups, sel, cps);
    return r && { price: r.price, unitPrice: r.unitPrice, quantity: r.quantity, totalCost: r.breakdown.totalCost, setupFee: r.breakdown.setupFee, markupCost: r.breakdown.markupCost, additionalUpcharges: r.breakdown.additionalUpcharges };
  }));
  g.push(group("lib/custom-product-options.js#cheapestCustomSelection",
    [...Object.entries(F.CUSTOM_PRODUCTS).map(([id, p]) => [{ ...p, id }]), [{ isCustom: true, basePrice: 9.99 }], [{ isCustom: false }]],
    (p) => customOptions.cheapestCustomSelection(p, cps)));

  // ── lib/decoration-pricing.js ────────────────────────────────────────────────────────────
  g.push(group("lib/decoration-pricing.js#cleanScreenPrint", [[{}], [{ setupPerScreen: 35, markup: 2.5, minQty: 12 }], [{ markup: 0, setupPerScreen: -1, minQty: "x" }], [{ tiers: [{ minQty: 10, costs: [1, 2, 3, 4] }, { minQty: 5, costs: ["1.111", -2] }] }]], decoration.cleanScreenPrint));
  g.push(group("lib/decoration-pricing.js#cleanEmbroidery", [[{}], [{ setupFee: 60, markup: 2.2, minStitches: 7000, contactFromQty: 300 }], [{ qtyBreaks: [1, 2], rows: [] }], [{ rows: [{ maxStitches: 5000, costs: [9, 8, 7, 6, 5] }], extraPer1000: 0.55 }]], decoration.cleanEmbroidery));
  const sp = decoration.cleanScreenPrint({});
  const em = decoration.cleanEmbroidery({});
  g.push(group("lib/decoration-pricing.js#screenCostPerPiece",
    cartesian([0, 24, 25, 50, 51, 99, 100, 250, 251, 499, 500, 999, 1000, 2500, 2501, 5000, 5001, 100000], [0, 1, 2, 3, 4, 5, "2"]),
    (q, c) => decoration.screenCostPerPiece(sp, q, c)));
  g.push(group("lib/decoration-pricing.js#embroideryCostPerPiece",
    cartesian([1, 10, 11, 50, 51, 100, 101, 250, 251, 499, 500, 1000], [0, 100, 3000, 3001, 5000, 9000, 9001, 10000, 14000, 14001, 15000, 20500, 50000]),
    (q, s) => decoration.embroideryCostPerPiece(em, q, s)));
  g.push(group("lib/decoration-pricing.js#estimateStitches+chargedStitches", cartesian([0, 1, 3.5, 4, 10], [0, 2, 2.5, 4, 12]),
    (w, h) => { const s = decoration.estimateStitches(w, h, em); return { estimated: s, charged: decoration.chargedStitches(s, em) }; }));
  const logoSets = [
    [], [{ side: "front", widthIn: 3.5, heightIn: 2, colors: 1 }],
    [{ side: "front", widthIn: 10, heightIn: 10, colors: 4 }, { side: "back", widthIn: 12, heightIn: 14, colors: 2 }],
    [{ side: "front", widthIn: 3, heightIn: 3, colors: 2 }, { side: "front", widthIn: 4, heightIn: 2, colors: 3 }, { side: "sleeve", widthIn: 3, heightIn: 1 }],
    [{ side: "front", widthIn: 16, heightIn: 20, colors: 9 }], [{ widthIn: "5", heightIn: "4", colors: "2" }],
  ];
  const decoSettings = [{}, { screen: { markup: 2.5, setupPerScreen: 35 }, embroidery: { setupFee: 45, markup: 2.4 } }];
  g.push(group("lib/decoration-pricing.js#decorationCharges",
    cartesian(["screen", "embroidery", "dtf"], logoSets, [1, 10, 24, 25, 51, 100, 499, 500, 1000], decoSettings),
    (m, logos, qty, s) => decoration.decorationCharges(m, logos, qty, s)));

  // ── lib/ss-catalog.js ────────────────────────────────────────────────────────────────────
  g.push(group("lib/ss-catalog.js#cleanTiers", [[null], [[]], [[{ minQty: 12, discountPercent: 5 }, { minQty: 12, discountPercent: 9 }, { minQty: 1, discountPercent: 50 }, { minQty: 48, discountPercent: 75.55 }, { minQty: "24", discountPercent: "7.25" }]]], ssCatalog.cleanTiers));
  g.push(group("lib/ss-catalog.js#cleanPrintPricing", [[{}], [F.SS_SETTINGS_DOC.printPricing], [{ costPerSqIn: 5, frontMarkup: 0, smallOrderMaxQty: -1, includedSqIn: 1000, oversizeRatePerSqIn: "0.123456" }]], ssCatalog.cleanPrintPricing));
  const ppLive = ssCatalog.cleanPrintPricing(F.SS_SETTINGS_DOC.printPricing);
  const ppDefault = ssCatalog.cleanPrintPricing({});
  const placedLogos = [
    [], [{ side: "front", widthIn: 10, heightIn: 10 }], [{ side: "front", widthIn: 11, heightIn: 10 }],
    [{ side: "front", widthIn: 4, heightIn: 4, placement: { offsetXIn: -3, offsetYIn: 0 } }, { side: "front", widthIn: 4, heightIn: 4, placement: { offsetXIn: 3, offsetYIn: 0 } }],
    [{ side: "front", widthIn: 6, heightIn: 2, rotationDeg: 45, placement: { offsetXIn: 0, offsetYIn: 0 } }, { side: "front", widthIn: 6, heightIn: 2, placement: { offsetXIn: 0, offsetYIn: 8 } }],
    [{ side: "back", widthIn: 12, heightIn: 14 }], [{ side: "back", widthIn: 8, heightIn: 8 }, { side: "back", widthIn: 8, heightIn: 8 }],
    [{ side: "front", widthIn: 3.5, heightIn: 2 }, { side: "back", widthIn: 12, heightIn: 12 }, { side: "sleeve", widthIn: 3, heightIn: 3 }],
    [{ side: "front", widthIn: 25, heightIn: 25, placement: { offsetXIn: 99, offsetYIn: -99 } }],
  ];
  g.push(group("lib/ss-catalog.js#sidePrintArea", placedLogos.map((l) => [l]), ssCatalog.sidePrintArea));
  g.push(group("lib/ss-catalog.js#ssPrintCharges", cartesian(placedLogos, [ppLive, ppDefault], [false, true]), ssCatalog.ssPrintCharges));
  g.push(group("lib/ss-catalog.js#cleanQuoteLogo", [[{}, null], [{ side: "front", widthIn: 3, heightIn: 2, colors: 9 }, null], [{ side: "back", colors: 2 }, 3], [{ widthIn: "x", rotationDeg: 400, placement: { offsetXIn: "1", offsetYIn: 2 } }, "0"]], ssCatalog.cleanQuoteLogo));

  const ssSettingsA = { ...F.SS_SETTINGS_DOC };
  const ssSettingsB = { tiers: [{ minQty: 6, discountPercent: 4 }, { minQty: 72, discountPercent: 12 }], printPricing: { ...F.SS_SETTINGS_DOC.printPricing, smallOrderMaxQty: 0, frontMarkup: 2.5 }, defaultMinimumQty: 3, screenPrint: { markup: 2.2 }, embroidery: { setupFee: 55 } };
  const ssProducts = Object.entries(F.SS_PRODUCTS).map(([id, p]) => ({ id, ...p }));
  g.push(group("lib/ss-catalog.js#effectiveSsMinimum+effectiveSsTiers", cartesian(ssProducts, [ssSettingsA, ssSettingsB, null]),
    (p, s) => ({ minimum: ssCatalog.effectiveSsMinimum(p, s), tiers: ssCatalog.effectiveSsTiers(p, s), screenMin: ssCatalog.decorationMinimum("screen", s), embMin: ssCatalog.decorationMinimum("embroidery", s) })));
  // Size mixes from each colour's own sizes, around every tier / minimum / small-order boundary.
  const qtys = [1, 5, 9, 10, 11, 12, 24, 25, 47, 48, 51, 100, 143, 144, 499, 500, 2500];
  const sizeSetsFor = (c) => {
    const names = Object.keys(c.sizes);
    const [a, b = a] = names;
    const big = names.at(-1);
    return [...qtys.map((n) => ({ [a]: n })), { [a]: 5, [b]: 7 }, { [a]: 40, [big]: 8 }, { [a]: 9, [big]: 3 }, { [a]: 100, [b]: 44, [big]: 1 }, { [a]: "26", [b]: 0 }, { XS: 1 }, { [a]: 10001 }, {}];
  };
  const quoteLogoSets = [[], [{ side: "front", widthIn: 3.5, heightIn: 2 }], [{ side: "front", widthIn: 11, heightIn: 11 }, { side: "back", widthIn: 12, heightIn: 14 }], [{ side: "back", widthIn: 10, heightIn: 10 }]];
  const quoteArgs = [];
  for (const p of ssProducts) {
    for (const c of p.colors) {
      for (const [sizes, method, logos, ink, settings] of sample(cartesian(sizeSetsFor(c), [undefined, "dtf", "screen", "embroidery", "bogus"], quoteLogoSets, [1, 3], ["A", "B"]), 70, p.id.length * 7 + c.name.length)) {
        quoteArgs.push([p.id, c.name, sizes, method, logos, ink, settings]);
      }
    }
  }
  quoteArgs.push(["ss-5000", "Purple", { M: 1 }, "dtf", [], 1, "A"]);
  quoteArgs.push(["ss-5000", "Black", { M: 12 }, "dtf", Array.from({ length: 13 }, () => ({ side: "front", widthIn: 1, heightIn: 1 })), 1, "A"]);
  quoteArgs.push(["ss-5000", "Black", { M: 12 }, undefined, [], 1, "A", "embroidery"]);
  quoteArgs.push(["ss-5000", "Black", { M: 30 }, undefined, [], 1, "A", "screenprint"]);
  const settingsOf = (k) => (k === "A" ? ssSettingsA : ssSettingsB);
  g.push(group("lib/ss-catalog.js#quoteSsItem", quoteArgs, (id, colorName, sizeQuantities, method, logos, inkColors, sk, printMethod) =>
    ssCatalog.quoteSsItem({ id, ...F.SS_PRODUCTS[id] }, { colorName, sizeQuantities, method, logos, inkColors, printMethod }, settingsOf(sk), { withChargeParts: true })));
  g.push(group("lib/ss-catalog.js#toPublicSsProduct (prices)", cartesian(Object.keys(F.SS_PRODUCTS), ["A", "B"]), (id, sk) => {
    const p = ssCatalog.toPublicSsProduct({ id, ...F.SS_PRODUCTS[id] }, settingsOf(sk));
    return { basePrice: p.basePrice, pricing: p.pricing, minimumOrderQuantity: p.minimumOrderQuantity, decorationMethods: p.decorationMethods, decorationRules: p.decorationRules, tieredPricing: p.tieredPricing, tieredPricingByMethod: p.tieredPricingByMethod, printIncluded: p.printIncluded, colorPrices: p.colors.map((c) => ({ name: c.name, tierPrices: c.tierPrices, tierPricesByMethod: c.tierPricesByMethod })) };
  }));
  g.push(group("lib/ss-catalog.js#ssPriceFromCost", [[0], [2.55], [3.1], [4.625], ["3.335"], [1e-9]], ssCatalog.ssPriceFromCost));

  // ── lib/merchant-feed.js (prices sent to Google) ─────────────────────────────────────────
  g.push(group("lib/merchant-feed.js#ssGooglePrices", cartesian(Object.keys(F.SS_PRODUCTS), ["A", "B"], [null, { standardLogo: { widthIn: 10, heightIn: 12 } }]),
    (id, sk, ms) => merchantFeed.ssGooglePrices({ id, ...F.SS_PRODUCTS[id] }, settingsOf(sk), ms)));

  // ── lib/apparel-pricing.js ───────────────────────────────────────────────────────────────
  const inHouse = [...Object.entries(F.APPAREL_PRODUCTS).map(([id, p]) => ({ id, ...p })),
    { id: "polo-apparel", name: "Pique Polo", isApparel: true, basePrice: 22, minimumOrderQuantity: 1, twoSidedUpcharge: 4 },
    { id: "plain", price: "19.5" }, { id: "zero" }, { id: "ss", source: "ss", embroiderySetupFee: 50, tieredPricing: [{ minQty: 2, discountPercent: 10 }] },
    { id: "tiers-messy", basePrice: 10, tieredPricing: [{ minQty: "50", maxQty: "", discountPercent: "120" }, { minQty: 0, maxQty: "49", discountPercent: -5 }, { minQty: 10, maxQty: 49, discountPercent: 7.5 }] },
    { id: "ss-tiers", basePrice: 14, tieredPricing: [{ minQty: 1, unitPrice: 15.2 }, { minQty: 12, unitPrice: 13.1 }, { minQty: 48, unitPrice: "11.735" }] }];
  g.push(group("lib/apparel-pricing.js#card+tiers", inHouse.map((p) => [p]), (p) => ({
    base: apparel.getApparelBasePrice(p), embroidered: apparel.isEmbroideredInHouse(p), tiers: apparel.getApparelTiers(p), card: apparel.getApparelCardPricing(p),
    setupPerLocation: apparel.apparelSetupFeePerLocation(p),
  })));
  g.push(group("lib/apparel-pricing.js#getApparelTierForQuantity", cartesian(inHouse, [0, 1, 9, 10, 11, 12, 23, 24, 49, 50, 1000, "12", -3]), apparel.getApparelTierForQuantity));
  const art = [undefined, [], [{ side: "front" }], [{ side: "front" }, { side: "back" }], [{ side: "back" }, { side: "back" }], [{ side: "sleeve" }], [{ side: "front", widthIn: 3, heightIn: 2, rotationDeg: 10, placement: { offsetXIn: 1, offsetYIn: 2 } }]];
  const locs = [undefined, { id: "front" }, { id: "back" }, { id: "front_back" }, { id: "nonsense" }];
  g.push(group("lib/apparel-pricing.js#apparelSetup", cartesian(inHouse.slice(0, 4), art, locs), (p, artworkFiles, printLocation) => apparel.apparelSetup(p, { artworkFiles, printLocation })));
  g.push(group("lib/apparel-pricing.js#apparelLocationUpcharge", cartesian(inHouse.slice(0, 5), ["front", "back", "front_back", "other"]), apparel.apparelLocationUpcharge));
  const sizeBreakdowns = [{}, { S: 5, M: 7 }, { M: 11 }, { M: 12 }, { M: 6, L: 6, "2XL": 4, "3XL": 8 }, { OS: 6 }, { OS: 12 }, { XS: 12 }, { L: "24", XL: "x" }, { M: 1 }, { S: 500 }];
  g.push(group("lib/apparel-pricing.js#quoteInHouseApparel", cartesian(inHouse.slice(0, 5), sizeBreakdowns, art.slice(0, 5), locs.slice(0, 4)).filter((_, i) => i % 3 === 0),
    (p, sizeBreakdown, artworkFiles, printLocation) => apparel.quoteInHouseApparel(p, { sizeBreakdown, artworkFiles, printLocation })));
  g.push(group("lib/apparel-pricing.js#ssQuoteRequest", [
    [{ productId: "ss-5000", color: { name: "Black" }, sizeBreakdown: { M: 3, L: 0, XL: "2" }, artworkFiles: [{ side: "front", widthIn: 4, heightIn: 3 }, { url: "x.png" }], decorationMethod: "dtf", inkColors: "2" }],
    [{ productId: 5000, colorName: "White", sizeBreakdown: null, artworkFiles: null }],
  ], (item) => apparel.ssQuoteRequest(item)));
  g.push(group("lib/apparel-pricing.js#ssQuoteErrorInfo", [["Please choose an available colour."], ["Quantity is too large."], ["Up to 12 logos per order."], ["For 500+ embroidered pieces, please contact us for a quote."], ["XS isn't available in Black."], ["other"]].map(([m]) => [{ message: m }]), apparel.ssQuoteErrorInfo));

  // ── lib/order-profit.js ──────────────────────────────────────────────────────────────────
  g.push(group("lib/order-profit.js#stripeFeeEstimate", [[0], [0.01], [1], [10], [55.5], [99.99], [100], [1234.56], [-5], ["20"], [null], [1e6]], orderProfit.stripeFeeEstimate));
  g.push(group("lib/order-profit.js#dtfPrintAreas+dtfSideCount", [[[]], [[{ side: "front", widthIn: 10, heightIn: 4 }]], [[{ side: "front", widthIn: 3.5, heightIn: 2 }, { side: "back", widthIn: 10, heightIn: 10 }, { side: "back", widthIn: 4, heightIn: 2.5 }]], [[{ side: "sleeve" }, { url: "a" }]], [null]],
    (files) => ({ areas: orderProfit.dtfPrintAreas(files), sides: orderProfit.dtfSideCount(files) })));
  const ssLine = (over) => ({ name: "Tee", method: "dtf", sizes: [{ size: "M", qty: 5, cost: 3 }], garmentMarkup: 2, tierDiscountPercent: 0, surchargePerGarment: 0, oversize: [], printSides: 1, printAreas: [{ side: "front", areaSqIn: 40 }], printPricing: ppLive, total: 55.5, ...over });
  const ssLineCases = [
    ssLine({}), ssLine({ printAreas: [] }), ssLine({ printSides: 2, printAreas: [{ side: "front", areaSqIn: 7 }, { side: "back", areaSqIn: 110 }] }),
    ssLine({ sizes: [{ size: "M", qty: 30, cost: 3.1 }, { size: "2XL", qty: 20, cost: 4.62 }], tierDiscountPercent: 10, total: 612.4 }),
    ssLine({ surchargePerGarment: 0.84, oversize: [{ side: "front", areaSqIn: 121, extraSqIn: 21 }], printAreas: [], total: 70 }),
    ssLine({ sizes: [{ size: "M", qty: 5, cost: null }], total: 40 }),
    ssLine({ method: "screen", decoration: [{ side: "front", colors: 2 }, { side: "back", colors: 1 }], screen: {}, sizes: [{ size: "L", qty: 48, cost: 3.1 }], setupFee: 120, total: 900 }),
    ssLine({ method: "screen", decoration: [], sizes: [{ size: "L", qty: 48, cost: 3.1 }], total: 500 }),
    ssLine({ method: "embroidery", decoration: [{ side: "front", stitches: 4200, chargedStitches: 9000 }], embroidery: {}, sizes: [{ size: "OS", qty: 24, cost: 4.25 }], setupFee: 50, total: 500 }),
    ssLine({ method: "embroidery", decoration: [{ side: "front", stitches: 12000 }], embroidery: {}, sizes: [{ size: "OS", qty: 600, cost: 4.25 }], total: 9000 }),
    ssLine({ method: "laser", total: 10 }), ssLine({ total: 5 }), ssLine({ printPricing: {}, total: 30 }),
  ];
  g.push(group("lib/order-profit.js#ssLineProfit", ssLineCases.map((x) => [x]), orderProfit.ssLineProfit));
  g.push(group("lib/order-profit.js#simpleLineProfit", cartesian(["print", "custom", "apparel"], [1, 3], [0, 19.99, 1234.567], [0, 25], [null, 0, 12.3456, -1], ["print", "garments"]),
    (kind, quantity, total, setupFee, cost, costPart) => orderProfit.simpleLineProfit({ name: "Line", kind, quantity, total, setupFee, cost, costPart, note: "n" })));
  const shipCostArgs = cartesian(
    ["eshipper", "local", "apparel", "custom_print", "sinalite", "apparel_addon", "pickup", "mystery", undefined],
    [0, 12, 33.33], [0, 10, 25, 40], [null, "eshipper", "local_flat", "fallback_flat"],
  ).filter((_, i) => i % 2 === 0);
  g.push(group("lib/order-profit.js#shippingCostFor", [
    ...shipCostArgs.map(([classType, charged, apparelSurcharge, apparelSource]) => [{ classType, charged, apparelSurcharge, apparelSource, markupPercent: 10, localCourierCost: 7 }]),
    [{ classType: "eshipper", charged: 22, labelCharges: [18.4, 3.1], labelsBilled: 1 }], [{ classType: "eshipper", charged: 22, labelCharges: [-1, "x"] }],
    [{ classType: "sinalite", charged: 30, recordedCost: 17.25 }], [{ classType: "eshipper", charged: 30, recordedCost: "" }], [{ classType: "eshipper", charged: 30, markupPercent: 12.5, inferred: true }],
    [{ isPickup: true, classType: "eshipper", charged: 10 }], [{ classType: "local", charged: 15, localCourierCost: 0 }],
  ], (o) => orderProfit.shippingCostFor(o)));
  const lineA = orderProfit.ssLineProfit(ssLineCases[3]);
  const lineB = orderProfit.simpleLineProfit({ name: "Cards", kind: "print", quantity: 1, total: 48.75, cost: 31.2 });
  const lineC = orderProfit.simpleLineProfit({ name: "Unknown", kind: "print", quantity: 2, total: 20, cost: null });
  g.push(group("lib/order-profit.js#orderProfit", [
    [{ lines: [lineA, lineB], discount: 25, shipping: { charged: 18.5, cost: 16.82, source: "s" }, tax: 85.2 }],
    [{ lines: [lineB], discount: 100, shipping: { charged: 0, cost: 0, source: "pickup" }, tax: 0, paidByCard: false }],
    [{ lines: [lineB, lineC], shipping: { charged: 10, cost: null, source: "Unknown" }, tax: 3.9, cardFee: 1.23, cardFeeNote: "real" }],
    [{ lines: [], shipping: {} }], [{ lines: [lineA], discount: -5, shipping: { charged: "12.5", cost: 9 }, tax: "8.1" }],
  ], (o) => orderProfit.orderProfit(o)));

  // ── lib/charge-breakdown.js ──────────────────────────────────────────────────────────────
  const quotes = [
    ssCatalog.quoteSsItem({ id: "ss-5000", ...F.SS_PRODUCTS["ss-5000"] }, { colorName: "Black", sizeQuantities: { M: 3, "2XL": 2 }, logos: [{ side: "front", widthIn: 11, heightIn: 11 }] }, ssSettingsA, { withChargeParts: true }),
    ssCatalog.quoteSsItem({ id: "ss-5000", ...F.SS_PRODUCTS["ss-5000"] }, { colorName: "Black", sizeQuantities: { M: 30, L: 20 }, logos: [{ side: "front", widthIn: 4, heightIn: 4 }, { side: "back", widthIn: 10, heightIn: 12 }] }, ssSettingsA, { withChargeParts: true }),
    ssCatalog.quoteSsItem({ id: "ss-1717", ...F.SS_PRODUCTS["ss-1717"] }, { colorName: "Pepper", sizeQuantities: { M: 30 }, method: "screen", inkColors: 3, logos: [{ side: "front", widthIn: 10, heightIn: 10 }] }, ssSettingsA, { withChargeParts: true }),
    ssCatalog.quoteSsItem({ id: "ss-8800", ...F.SS_PRODUCTS["ss-8800"] }, { colorName: "Navy", sizeQuantities: { OS: 24 }, logos: [{ side: "front", widthIn: 4, heightIn: 2.5 }] }, ssSettingsA, { withChargeParts: true }),
  ];
  g.push(group("lib/charge-breakdown.js#ssChargeLine", quotes.flatMap((q) => [[{ ...q.chargeParts, name: "S&S", total: q.grandTotal }], [{ ...q.chargeParts, name: "S&S off by a cent", total: Math.round(q.grandTotal * 100 + 1) / 100 }]]), charge.ssChargeLine));
  g.push(group("lib/charge-breakdown.js#inHouseApparelChargeLine", [
    [{ name: "Hoodie", quantity: 16, basePrice: 35, locationUpcharge: 7.5, sizeUpcharges: 32, discountPercent: 5, setupFee: 0, total: 734.4 }],
    [{ name: "Beanie", quantity: 12, basePrice: 18, setupFee: 50, setupLabel: "2 locations × $25.00", total: 266 }],
    [{ name: "Odd", quantity: 3, basePrice: 9.99, locationUpcharge: 0, sizeUpcharges: 0, discountPercent: 0, total: 29.98 }],
  ], charge.inHouseApparelChargeLine));
  g.push(group("lib/charge-breakdown.js#simpleChargeLine", [[{ name: "Cards", kind: "print", quantity: 2, total: 97.5, options: [{ label: "Qty", value: "500" }] }], [{ name: "Tee", kind: "apparel", quantity: 10, total: 150, setupFee: 40 }], [{ name: "Zero", quantity: 0, total: 0 }]], charge.simpleChargeLine));
  g.push(group("lib/charge-breakdown.js#chargedForLine+itemOptions", [
    [{ serverTotal: 123.456, price: 1, quantity: 1 }], [{ lineTotal: "45.5", price: 9, quantity: 9 }], [{ price: 12.3456, quantity: 250 }], [{ price: "x" }],
    [{ price: 5, quantity: 2, optionSummary: "Size: 2x3.5 | Qty: 500", selectedOptionMap: { Size: "1001" } }],
  ], (it) => ({ charged: charge.chargedForLine(it), options: charge.itemOptions(it) })));
  g.push(group("lib/charge-breakdown.js#orderChargeBreakdown", [
    [{ lines: [charge.ssChargeLine({ ...quotes[0].chargeParts, name: "S&S", total: quotes[0].grandTotal }), charge.simpleChargeLine({ name: "Cards", quantity: 1, total: 48.75 })], totals: { subtotal: "130.41", discount: "13.04", shipping: "18.50", tax: "17.66", grandTotal: "153.53" } }],
    [{ lines: [], totals: {} }],
  ], charge.orderChargeBreakdown));

  // ── lib/shipping-rules.js ────────────────────────────────────────────────────────────────
  const pi = [{ price: 10, quantity: 1 }];
  g.push(group("lib/shipping-rules.js#mixedCartApparelSurcharge", [
    [[], [{ price: 10, quantity: 1 }]], [pi, []], [pi, [{ price: 149.99, quantity: 1 }]], [pi, [{ price: 150, quantity: 1 }]], [pi, [{ price: 75, quantity: 2 }]],
    [pi, [{ price: "74.995", quantity: "2" }]], [pi, [{ price: 10, quantity: 0 }]], [null, null], [pi, [{ price: 12.5, quantity: 11 }, { price: 7.49, quantity: 1 }]],
  ], shipRules.mixedCartApparelSurcharge));
  g.push(group("lib/shipping-rules.js#cheapestOption", [[[]], [null], [[{ price: 20 }, { price: "19.99" }, { price: 19.99 }]], [[{ price: "x" }, { price: 5 }]], [[{ price: 0 }, { price: -1 }]]], shipRules.cheapestOption));
  const sRates = [{ serviceName: "UPS Standard", classType: "sinalite", price: 15.35, deliveryDays: "5" }, { serviceName: "UPS Express Saver", classType: "sinalite", price: "38.60", deliveryDays: "2" }];
  g.push(group("lib/shipping-rules.js#combineSinaliteWithApparel", [
    [sRates, { source: "local_flat", price: 10 }], [sRates, { source: "fallback_flat", price: 25, boxes: 2, token: "t" }],
    [sRates, { source: "eshipper", price: 21.835, serviceName: "Purolator Ground", classId: "eshipper-101", deliveryDays: "4 business days", boxes: "1" }],
    [sRates, { source: "weird", price: 5 }], [sRates, { source: "eshipper", price: 0 }], [sRates, null], [null, { price: 10 }],
  ], shipRules.combineSinaliteWithApparel));
  g.push(group("lib/shipping-rules.js#apparelShippingAdminNote", [[null], [{ source: "local_flat" }], [{ source: "fallback_flat" }], [{ source: "eshipper", serviceName: "Purolator Ground", deliveryDays: "4 business days" }], [{ source: "eshipper" }], [{ source: "x" }]], shipRules.apparelShippingAdminNote));

  // ── lib/shipping-zones.js + lib/local-fsa.js ─────────────────────────────────────────────
  const addresses = [
    ["CA", "ON", "Toronto", "M5V 2T6"], ["CA", "ON", "Toronto", "m5v2t6"], ["CA", "ON", "Mississauga", "L5B 1M2"], ["CA", "ON", "Ottawa", "K1A 0B1"],
    ["CA", "ON", "Toronto", "N9A 1A1"], ["CA", "ON", "Windsor", "M5V 2T6"], ["CA", "ON", "Ayr", "N0B 1E0"], ["CA", "ON", "Morriston", "N0B 2C0"],
    ["CA", "ON", "Guelph", "N0B 2C0"], ["CA", "ON", "", "N0B 2C0"], ["CA", "ON", "Kleinburg", "L0J 1C0"], ["CA", "QC", "Montreal", "H2X 1Y4"],
    ["CA", "QC", "Toronto", "M5V 2T6"], ["US", "ON", "Toronto", "M5V 2T6"], ["CA", "ON", "Brampton", "L6P 0A1"], ["CA", "ON", "Hamilton", "L8P 4R5"],
    ["CA", "ON", "Oshawa", "L1G 0A1"], ["CA", "ON", "Kitchener", "N2G 1A1"], ["CA", "ON", "Barrie", "L4M 1A1"], ["CA", "ON", "Scarborough", "M1B 1A1"],
    ["ca", "on", "toronto", "M4W1A5"], ["CA", "ON", "Toronto", ""], ["CA", "ON", "Toronto", "M5"], ["CA", "BC", "Vancouver", "V6B 1A1"],
  ];
  const cityLists = [zones.DEFAULT_LOCAL_CITIES, ["Toronto"], ["Puslinch", "Hamilton"], []];
  g.push(group("lib/shipping-zones.js#isLocalDelivery", cartesian(addresses, [0, 1, 2, 3]),
    ([country, province, city, zip], li) => zones.isLocalDelivery({ country, province, city, zip }, cityLists[li])));
  g.push(group("lib/local-fsa.js#isLocalPostalCode+fsaOf", addresses.map((a) => [a[3], a[2]]), (zip, city) => ({ fsa: fsa.fsaOf(zip), local: fsa.isLocalPostalCode(zip, zones.DEFAULT_LOCAL_CITIES, city) })));
  const cls = {
    custom: [{ id: "c1", name: "Print A", basePrice: 12.5, perItemPrice: 3, deliveryDays: "1-2 days" }, { id: "c2", name: "Print B", basePrice: "25", perItemPrice: "5.55" }],
    apparel: [{ id: "a1", name: "App A", basePrice: 9.5, perItemPrice: 2.25 }],
  };
  g.push(group("lib/shipping-zones.js#classShippingRates", cartesian([[], cls.custom], [[], cls.apparel], [false, true], [false, true], [undefined, 0, 1, 2, 5, 32, "3"]),
    (customClasses, apparelClasses, hasCustomPrint, hasApparel, boxesN) => zones.classShippingRates({ customClasses, apparelClasses, hasCustomPrint, hasApparel, boxes: boxesN })));
  g.push(group("lib/shipping-zones.js#classShippingRates (totalQty)", [[{ hasApparel: true, totalQty: 4 }], [{}], [{ customClasses: [{ basePrice: 0.1, perItemPrice: 0.2 }], hasCustomPrint: true, boxes: 3 }]], (o) => zones.classShippingRates(o)));
  g.push(group("lib/shipping-zones.js#cleanShippingZones", [
    [{ ...zones.DEFAULT_SHIPPING_ZONES }], [{ localCities: "Toronto\nToronto\n  Mississauga ", boxLimitsKg: { small: "1.234", medium: 5, large: 12 }, markupPercent: "12.345", localCourierCost: "" }],
    [{ localCities: ["Toronto"], boxLimitsKg: { small: 5, medium: 5, large: 12 }, markupPercent: 10 }], [{ localCities: ["Toronto"], boxLimitsKg: { small: 1, medium: 5, large: 12 }, markupPercent: 101 }],
    [{ localCities: ["Toronto"], boxLimitsKg: { small: 1, medium: 5, large: 12 }, markupPercent: 0, localCourierCost: 501 }], [{}], [{ localCities: ["<b>"], boxLimitsKg: {}, markupPercent: 1 }],
  ], zones.cleanShippingZones));
  g.push(group("lib/shipping-zones.js#withZoneDefaults", [[null], [{ markupPercent: 15 }], [{ markupPercent: 500 }], [{ boxLimitsKg: { small: 2 } }]], zones.withZoneDefaults));
  const q = (o) => ({ serviceId: "1", carrierName: "UPS", serviceName: "Ground", transitDays: 3, currency: "CAD", ...o });
  const eshipQuotes = [
    q({ totalCharge: 20, baseCharge: 17, fuelSurcharge: 3 }), q({ totalCharge: 22.6, baseCharge: 17, fuelSurcharge: 3, taxes: [{ amount: 2.6 }] }),
    q({ totalCharge: 25, baseCharge: 17, fuelSurcharge: 3 }), q({ totalCharge: 20, taxes: [{ amount: 2.6 }], totalChargedAmount: 22.6 }),
    q({ totalCharge: 22.6, taxes: [{ amount: 2.6 }], totalChargedAmount: 22.6 }), q({ totalCharge: 20, taxes: [{ amount: 2.6 }] }), q({ totalCharge: "18.40" }),
    q({ totalCharge: 18.4, baseCharge: "15", fuelSurcharge: null, surcharges: [{ amount: "3.40" }] }), q({ totalCharge: "abc" }), q({ totalCharge: 0 }),
    q({ totalCharge: 20.01, baseCharge: 17, fuelSurcharge: 3 }), q({ totalCharge: 20.03, baseCharge: 17, fuelSurcharge: 3 }), null,
  ];
  g.push(group("lib/shipping-zones.js#preTaxCharge", eshipQuotes.map((x) => [x]), zones.preTaxCharge));
  const quoteLists = [
    eshipQuotes.filter(Boolean),
    [q({ serviceId: "a", totalCharge: 30, transitDays: 1 }), q({ serviceId: "b", totalCharge: 15, transitDays: 5 }), q({ serviceId: "c", totalCharge: 15, transitDays: 3 }), q({ serviceId: "d", totalCharge: 30, transitDays: 1 })],
    [q({ serviceId: "only", totalCharge: 9.99, transitDays: "x" })], [q({ currency: "USD", totalCharge: 5 }), q({ currency: " cad ", serviceId: "z!@#", totalCharge: 12.34 })],
    [q({ serviceId: null, totalCharge: 5 })], [], null,
    [q({ serviceId: "x", carrierName: "Purolator", serviceName: "Purolator Express", totalCharge: 33.335, transitDays: 1 })],
  ];
  g.push(group("lib/shipping-zones.js#ratesFromEshipperQuotes", cartesian(quoteLists, [0, 10, 12.5, 100, undefined, "15"]), (ql, m) => zones.ratesFromEshipperQuotes(ql, m)));
  const where = { zip: "K1A 0B1", country: "CA", province: "ON", fp: "fp1" };
  const tokenPayload = { serviceName: "Purolator Ground", classId: "eshipper-101", price: 24.53, deliveryDays: "4 business days", ...where };
  const tok = zones.signQuoteToken(tokenPayload, F.QUOTE_SECRET, F.FIXED_NOW);
  const appTok = zones.signApparelQuoteToken({ source: "eshipper", serviceName: "Purolator Ground", classId: "eshipper-101", price: 21.84, deliveryDays: "4 business days", ...where }, F.QUOTE_SECRET, F.FIXED_NOW);
  const sel = { serviceName: "Purolator Ground", classId: "eshipper-101", price: 24.53, quoteToken: tok };
  g.push(group("lib/shipping-zones.js#rateFromQuoteToken", [
    [sel, where, 0], [{ ...sel, price: 24.54 }, where, 0], [{ ...sel, price: "24.5305" }, where, 0], [sel, { ...where, zip: "K1A0B1" }, 0], [sel, { ...where, zip: "K1A 0B2" }, 0],
    [sel, { ...where, fp: "fp2" }, 0], [sel, where, 60 * 60 * 1000 + 1], [{ ...sel, classId: null }, where, 0], [{ ...sel, quoteToken: `${tok}x` }, where, 0], [{ ...sel, quoteToken: appTok }, where, 0],
  ], (s, w, later) => zones.rateFromQuoteToken(s, w, F.QUOTE_SECRET, F.FIXED_NOW + later)));
  g.push(group("lib/shipping-zones.js#apparelOptionFromToken", [
    [{ apparelSurcharge: 21.84, apparelQuoteToken: appTok }, where], [{ apparelSurcharge: 21.85, apparelQuoteToken: appTok }, where], [{ apparelSurcharge: 21.84, apparelQuoteToken: tok }, where],
    [{ apparelSurcharge: 21.84, apparelQuoteToken: appTok }, { ...where, province: "QC" }],
  ], (s, w) => zones.apparelOptionFromToken(s, w, F.QUOTE_SECRET, F.FIXED_NOW)));
  g.push(group("lib/shipping-zones.js#signApparelQuoteToken (sources)", [["eshipper"], ["fallback_flat"], ["local_flat"], ["other"]], (source) => zones.signApparelQuoteToken({ source, price: 25, ...where }, F.QUOTE_SECRET, F.FIXED_NOW)));
  g.push(group("lib/shipping-zones.js#transitText", [[0], [1], [3], ["2"], [null], [-1]], (d) => zones.transitText(d)));

  // ── lib/shipping-boxes.js ────────────────────────────────────────────────────────────────
  g.push(group("lib/shipping-boxes.js#packByWeight", cartesian([0, 0.05, 0.3, 1, 1.0000001, 3.6, 5, 5.01, 12, 12.01, 24.5, 100, 384, 384.01, 1000, -3, "x"], [undefined, { small: 2, medium: 8, large: 20 }]), boxes.packByWeight));
  g.push(group("lib/shipping-boxes.js#apparelPieces+printJobs", [[{ sizeBreakdown: { S: 2, M: "3", L: -1 } }], [{ selectedSizes: { M: 4 } }], [{ quantity: 7 }], [{ quantity: 0 }], [{ sizeBreakdown: {}, quantity: "5" }], [{}]], (i) => ({ pieces: boxes.apparelPieces(i), jobs: boxes.printJobs(i) })));
  g.push(group("lib/shipping-boxes.js#printBoxes", [[[]], [[{ units: 500, jobs: 1 }, { units: 500, jobs: 1 }]], [[{ units: 1000, jobs: 1 }, { units: 1, jobs: 1 }]], [[{ units: 100, jobs: 1, businessCards: true }, { units: 100, jobs: 1 }]],
    [[{ units: 5000, jobs: 2, businessCards: true }]], [[{ units: 2500, jobs: 13 }]], [[{ units: 0, jobs: 0 }]], [[{ units: "x" }]]], boxes.printBoxes));
  g.push(group("lib/shipping-boxes.js#printPackages", [[0], [1], [3], ["2"], [-1]], boxes.printPackages));
  g.push(group("lib/shipping-boxes.js#printUnitsPerJob", [[[{ id: "500", value: 500 }, { id: "5000", value: 5000 }], { Quantity: "5000" }], [[], { Quantity: "250" }], [[], {}], [[{ id: "x", value: 0 }], { qty: "x" }], [null, null]], boxes.printUnitsPerJob));

  // ── lib/free-shipping-rules.js ───────────────────────────────────────────────────────────
  const fsItems = {
    print: { productId: "101", price: 48.75, quantity: 1, priceKind: "print" },
    custom: { productId: "custom-postcards", price: 61.2, quantity: 2, priceKind: "custom", serverTotal: 122.4 },
    ss: { productId: "ss-5000", price: 11.1, quantity: 12, priceKind: "ss", lineTotal: 133.2 },
    apparel: { productId: "hoodie-inhouse", price: 40, quantity: 12, isApparel: true },
    cartApparel: { productId: "x", price: 5, quantity: 2, category: "Apparel" },
  };
  const fsCarts = [[fsItems.print], [fsItems.ss], [fsItems.print, fsItems.ss], [fsItems.custom, fsItems.apparel], [fsItems.print, fsItems.custom, fsItems.ss, fsItems.cartApparel], []];
  g.push(group("lib/free-shipping-rules.js#freeShippingEligibility", cartesian(fsCarts, ["all", "apparel", "print", "bogus"]), (items, appliesTo) => freeShip.freeShippingEligibility({ items, appliesTo })));
  const fsRates = [{ price: 15.35, classType: "sinalite" }, { price: 25.35, classType: "sinalite", apparelSurcharge: 10 }, { price: 63.35, classType: "sinalite", apparelSurcharge: 48 }, { price: 24.53, classType: "eshipper" }, { price: 14.5, classType: "custom_print", apparelSurcharge: 10 }, { price: 0 }, { price: "19.999", classType: "apparel" }];
  g.push(group("lib/free-shipping-rules.js#freeShippingWaived", cartesian(fsRates, fsCarts.slice(0, 5), ["all", "apparel", "print"]), (rate, items, appliesTo) => freeShip.freeShippingWaived({ rate, items, appliesTo })));
  g.push(group("lib/free-shipping-rules.js#promoLiveNow", [[{ isActive: true }], [{ isActive: false }], [{ isActive: true, expiryDate: "2026-12-23" }], [{ isActive: true, expiryDate: "2026-12-22" }], [{ isActive: true, startDate: "2026-12-24" }], [{ isActive: true, maxSiteUses: 2, usedCount: 2 }]], (p) => freeShip.promoLiveNow(p, new Date(F.FIXED_NOW))));
  g.push(group("lib/free-shipping-rules.js#promoMoney", [[0, "en"], [5, "en"], [12.5, "en"], [12.5, "fr-CA"], [1234.5, "fr-CA", { cents: true }], [100, "en", { cents: true }]], freeShip.promoMoney));

  // ── lib/recovery-offer.js (promo value shown in recovery emails) ─────────────────────────
  g.push(group("lib/recovery-offer.js#discountValueText+recoveryOffer", cartesian(Object.values(F.PROMOS).slice(0, 6).concat([F.PROMOS.p_fs_apparel]), ["en", "fr-CA"]), (p, lang) => ({ text: recovery.discountValueText(p, lang), offer: recovery.recoveryOffer(p, lang) })));

  // ── lib/tax.js ───────────────────────────────────────────────────────────────────────────
  g.push(group("lib/tax.js#taxCents", cartesian([0, 1, 7, 50, 99, 100, 1999, 12345, 99999999, 2 ** 52, -5, 1.5], [0, 5000, 6000, 7000, 9975, 13000, 14000, 15000, 1, -1]), tax.taxCents));
  g.push(group("lib/tax.js#allocateCents", [[100, [1, 1, 1]], [1, [1, 1, 1]], [2, [1, 1, 1]], [10001, [3333, 3333, 3334]], [0, [5, 5]], [500, [0, 0]], [999, [1.4, 2.6, -3, NaN]], [7, []], [123457, [9876, 1, 50000, 3]]], tax.allocateCents));
  g.push(group("lib/tax.js#toCents+fromCents", [[0], [0.005], [1.005], [12.345], ["19.99"], ["abc"], [-0.015], [1e10], [0.1 + 0.2]], (v) => ({ cents: tax.toCents(v), back: tax.fromCents(tax.toCents(v)) })));
  const taxSettings = {
    default: tax.DEFAULT_TAX_SETTINGS,
    bcOff: tax.resolveTaxSettings({ provinces: { BC: { collect: false }, QC: { collect: false } } }),
    rates: tax.resolveTaxSettings({ gstRate: 6000, provinces: { ON: { rate: 14000 }, SK: { rate: 7000 }, NS: { rate: 4000 } } }),
    junk: tax.resolveTaxSettings({ gstRate: 99999, provinces: { ON: { rate: 1.5 }, MB: { rate: -1, collect: "no" } }, ratesVersion: "  custom-v1  " }),
  };
  g.push(group("lib/tax.js#resolveTaxSettings", Object.keys(taxSettings).map((k) => [k]), (k) => taxSettings[k]));
  g.push(group("lib/tax.js#taxLinesFor", cartesian([...tax.PROVINCE_CODES, "XX"], Object.keys(taxSettings)), (p, k) => tax.taxLinesFor(p, taxSettings[k])));
  const postal = { AB: "T5J 0N3", BC: "V6B 1A1", MB: "R3C 4T3", NB: "E1C 4M3", NL: "A1C 5M2", NT: "X1A 2L9", NS: "B3H 1A1", NU: "X0A 0H0", ON: "M5V 2T6", PE: "C1A 4P3", QC: "H2X 1Y4", SK: "S4P 3Y2", YT: "Y1A 1A1" };
  g.push(group("lib/tax.js#taxDestination", [
    ...Object.entries(postal).map(([p, z]) => [{ country: "CA", province: p, postalCode: z }]),
    [{ isPickup: true }], [{ country: "US", province: "NY", postalCode: "10001" }], [{ country: "CA", province: "Ontario", postalCode: "m5v2t6" }], [{ country: "Canada", province: "on" }],
    [{ country: "CA", province: "AB", postalCode: "M5V 2T6" }], [{ country: "CA", province: "ON", postalCode: "12345" }], [{ country: "CA", province: "" }], [{ country: "", province: "ON" }],
    [{ country: "CA", province: "NU", postalCode: "X1A 2L9" }], [{ country: "CA", province: "QC", postalCode: "J4K 1A1" }], [{ country: "CA", province: "ZZ", postalCode: "M5V 2T6" }],
  ], (o) => tax.taxDestination(o)));
  const amounts = [[0, 0, 0], [1, 0, 0], [1999, 0, 1500], [1999, 200, 1500], [12345, 12345, 999], [123456, 50000, 0], [99999999, 1, 2499], [5, 10, 3]];
  const totalsArgs = [];
  for (const [p, z] of Object.entries(postal)) for (const [s, d, sh] of amounts) for (const k of ["default", "bcOff", "rates"]) totalsArgs.push([p, z, s, d, sh, false, k]);
  for (const [s, d, sh] of amounts) totalsArgs.push(["QC", "H2X 1Y4", s, d, sh, true, "default"]);
  totalsArgs.push(["ON", "V6B 1A1", 1000, 0, 0, false, "default"], ["XX", "M5V 2T6", 1000, 0, 0, false, "default"]);
  g.push(group("lib/tax.js#checkoutTotals", totalsArgs, (province, postalCode, subtotalCents, discountCents, shippingCents, isPickup, k) =>
    tax.checkoutTotals({ subtotalCents, discountCents, shippingCents, isPickup, country: "CA", province, postalCode, settings: taxSettings[k] })));
  const bdBC = tax.checkoutTotals({ subtotalCents: 23457, discountCents: 1234, shippingCents: 1899, country: "CA", province: "BC", postalCode: "V6B 1A1" }).taxBreakdown;
  const bdON = tax.checkoutTotals({ subtotalCents: 100001, discountCents: 0, shippingCents: 2537, country: "CA", province: "ON", postalCode: "M5V 2T6" }).taxBreakdown;
  const bdQC = tax.checkoutTotals({ subtotalCents: 777, discountCents: 0, shippingCents: 0, country: "CA", province: "QC", postalCode: "H2X 1Y4" }).taxBreakdown;
  g.push(group("lib/tax.js#allocateTaxBreakdown", [[bdBC, [11111, 11111, 1900]], [bdBC, [1, 0, 0]], [bdON, [50000, 50001, 2537]], [bdON, [0, 0]], [bdQC, [700, 77]], [bdQC, [777]]], tax.allocateTaxBreakdown));
  g.push(group("lib/tax.js#taxLinesSignature+publicTaxRates", [[bdBC, "default"], [bdON, "rates"], [bdQC, "bcOff"]], (b, k) => ({ sig: tax.taxLinesSignature(b), pub: tax.publicTaxRates(taxSettings[k]), back: tax.settingsFromPublicRates(tax.publicTaxRates(taxSettings[k])) })));
  g.push(group("lib/tax.js#resumeTaxProblem", [[{ taxBreakdown: bdBC }, "default"], [{ taxBreakdown: bdBC }, "bcOff"], [{ taxBreakdown: bdON }, "rates"], [{ totals: { tax: "1.00" } }, "default"]], (o, k) => tax.resumeTaxProblem(o, taxSettings[k])));

  // ── lib/tax-admin.js ─────────────────────────────────────────────────────────────────────
  g.push(group("lib/tax-admin.js#parseRatePercent", [["13"], ["9.975"], [7], ["20"], ["20.001"], ["-1"], ["abc"], [""], ["0"], ["5.0005"]], taxAdmin.parseRatePercent));
  g.push(group("lib/tax-admin.js#validateTaxSettingsInput", [
    [{ gstRate: "5", provinces: { BC: { rate: "7", collect: true }, ON: { rate: "13" } } }], [{ gstRate: "25" }], [{ provinces: { ON: { rate: "4" } } }], [{}], [{ provinces: { QC: { rate: "9.975", collect: false } } }],
  ], (b) => taxAdmin.validateTaxSettingsInput(b, { now: new Date(F.FIXED_NOW) })));

  // ── lib/order-splitter.js ────────────────────────────────────────────────────────────────
  const it = {
    s1: { productId: "101", name: "Cards", price: 48.75, quantity: 1, lineTotal: 48.75 },
    s2: { productId: "102", name: "Flyers", price: 0.1234, quantity: 250, lineTotal: 30.85 },
    c1: { productId: "custom-postcards", name: "Postcards", price: 61.2, quantity: 2, isCustom: true, lineTotal: 122.4 },
    a1: { productId: "ss-5000", name: "Tee", price: 11.1, quantity: 12, supplier: "ss", isApparel: true, sizeBreakdown: { M: 12 }, lineTotal: 133.2 },
    a2: { productId: "hoodie-inhouse", name: "Hoodie", price: 33.25, quantity: 24, isApparel: true, embroiderySetupFee: 0, lineTotal: 798 },
    old: { productId: "101", name: "Old cards", price: 12.3456, quantity: 3 },
  };
  const ord = (items, totals, extra = {}) => ({ id: "ord1", items, totals, shippingMethod: "UPS Standard", shippingClassId: "x", shippingClassType: "sinalite", ...extra });
  const tb = (sub, disc, ship, prov, zip) => tax.checkoutTotals({ subtotalCents: sub, discountCents: disc, shippingCents: ship, country: "CA", province: prov, postalCode: zip });
  const mk = (items, disc, ship, prov, zip, extra = {}) => {
    const sub = items.reduce((a, i) => a + Math.round((i.lineTotal ?? i.price * i.quantity) * 100), 0);
    const c = tb(sub, disc, ship, prov, zip);
    return ord(items, c.totals, { taxBreakdown: c.taxBreakdown, ...extra });
  };
  const splitOrders = [
    mk([it.s1], 0, 1535, "ON", "M5V 2T6"), mk([it.a1], 0, 2453, "QC", "H2X 1Y4"), mk([it.s1, it.a1], 1000, 3535, "ON", "M5V 2T6", { shippingApparelSurcharge: 20 }),
    mk([it.s1, it.s2, it.c1, it.a1, it.a2], 12345, 6335, "BC", "V6B 1A1", { shippingApparelSurcharge: 48 }), mk([it.c1, it.a2], 0, 1450, "ON", "L5B 1M2", { shippingApparelSurcharge: 10 }),
    mk([it.s1, it.a1], 0, 1535, "ON", "M5V 2T6", { shippingApparelSurcharge: 0, promoCode: { code: "SHIPAPPAREL", freeShipping: true, shippingWaived: 10, apparelSurchargeBeforeWaiver: 10 } }),
    mk([it.s1, it.a1], 0, 0, "ON", "M5V 2T6", { promoCode: { code: "FREESHIP", freeShipping: true, shippingWaived: 25.35, apparelSurchargeBeforeWaiver: 10 } }),
    ord([it.s1, it.old, it.a1], { subtotal: "218.99", discount: "5.00", shipping: "15.35", tax: "29.80", grandTotal: "259.14" }, { shippingApparelSurcharge: 99 }),
    ord([it.old, it.c1], { subtotal: 159.44, shipping: 0, tax: 20.73 }), ord([it.s1, it.c1], { subtotal: "171.15", discount: "500", shipping: "12.50" }),
    ord([], {}), ord([it.c1, it.a1], { subtotal: "255.60", shipping: "24.53" }, { shippingApparelSurcharge: 24.53, promoCode: { discountAmount: 25.56 } }),
  ];
  g.push(group("lib/order-splitter.js#splitOrderIfNeeded", splitOrders.map((o) => [o]), (o) => splitter.splitOrderIfNeeded(o).map((p) => ({ id: p.id, splitType: p.splitType, orderType: p.orderType, items: p.items.map((i) => i.productId), totals: p.totals, taxBreakdown: p.taxBreakdown, shippingClassType: p.shippingClassType, shippingPaidOn: p.shippingPaidOn, status: p.status }))));
  g.push(group("lib/order-splitter.js#classifyOrderItem+orderKind", [...Object.values(it), { productId: "12345678" }, { productId: "abc" }, { productId: "5", sidesPages: "8" }, { productId: "5", embroiderySetupFee: "25" }, { productId: "5", isApparel: "true" }, null].map((i) => [i]),
    (i) => ({ kind: splitter.classifyOrderItem(i), orderKind: splitter.orderKind(i ? { items: [i] } : null) })));

  // ── lib/checkout-stripe-lines.js ─────────────────────────────────────────────────────────
  const stripeOrders = [splitOrders[0], splitOrders[3], splitOrders[1], ord([it.s1], { subtotal: "48.75", discount: "0.00", shipping: "15.35", tax: "8.33", grandTotal: "72.43" })];
  g.push(group("lib/checkout-stripe-lines.js#stripeLineItemsFor", cartesian(stripeOrders, ["en", "fr-CA"], ["", "SAVE10"], [false, true]), (o, lang, promoCode, isPickup) => {
    const names = stripeLines.stripeLineNames({ lang, promoCode, isPickup, serviceName: "UPS Standard", items: o.items, discount: promoCode ? o.totals.discount : null, freeShippingCode: promoCode && !isPickup ? "FREESHIP" : "" });
    const lines = stripeLines.stripeLineItemsFor(o, { ...names, lang });
    return { lines, totalCents: stripeLines.stripeLineItemsTotalCents(lines), grandTotalCents: tax.toCents(o.totals.grandTotal) };
  }));

  // ── lib/price-check.js ───────────────────────────────────────────────────────────────────
  g.push(group("lib/price-check.js#linePriceChanged", [
    [{ cartPrice: 48.75, cartQty: 1, serverPrice: 48.75, serverTotal: 48.75, serverQty: 1 }], [{ cartPrice: 48.74, cartQty: 1, serverPrice: 48.75, serverTotal: 48.75, serverQty: 1 }],
    [{ cartPrice: 0.1234, cartQty: 250, serverPrice: 0.12342, serverTotal: 30.855, serverQty: 250 }], [{ cartPrice: 11.1, cartQty: 12, serverPrice: 11.1, serverTotal: 133.2, serverQty: 13 }],
    [{ cartPrice: "11.10", cartQty: "12", serverPrice: 11.1, serverTotal: 133.2, serverQty: 12 }], [{ cartPrice: undefined, cartQty: 1, serverPrice: 5, serverTotal: 5, serverQty: 1 }],
    [{ cartPrice: 33.2501, cartQty: 24, serverPrice: 33.25, serverTotal: 798, serverQty: 24 }], [{ cartPrice: 33.26, cartQty: 24, serverPrice: 33.25, serverTotal: 798, serverQty: 24 }],
    [{ cartPrice: 2.0004, cartQty: 10000, serverPrice: 2.00041, serverTotal: 20004.1, serverQty: 10000 }],
  ], priceCheck.linePriceChanged));
  g.push(group("lib/price-check.js#promoDiscountMatches", [[10, 10], ["10.00", 10], [10.004, 10], [10.01, 10], [undefined, 10], [null, 0], [0, 0], ["abc", 0], [9.99, 10]], priceCheck.promoDiscountMatches));

  // ── lib/eshipper-shipments.js (label prices, billing adjustments) ────────────────────────
  g.push(group("lib/eshipper-shipments.js#insuredAmounts", [[100, 3], [0.05, 3], [0.01, 2], [25000, 7], [99.99, 1], [10, 0], [-5, 2], ["12.345", 2]], eshipShip.insuredAmounts));
  g.push(group("lib/eshipper-shipments.js#cleanInsurance", [[null], [{ type: "none" }], [{ type: "Carrier", value: "250.555" }], [{ type: "eShipper", value: 0 }], [{ type: "Carrier", value: 25001 }], [{ type: "bogus", value: 10 }]], eshipShip.cleanInsurance));
  g.push(group("lib/eshipper-shipments.js#priceMoved", [[20, 20], [20, 20.2], [20, 20.21], [100, 101], [100, 101.01], [0.5, 0.51], [0.5, 0.52], [null, 5], [5, "x"], ["18.40", 18.4]], (a, b) => eshipShip.priceMoved(a, b)));
  const shipQuotes = [{ serviceId: "101", carrierName: "Purolator", serviceName: "Ground", totalCharge: "18.40", totalChargedAmount: 20.79, transitDays: 4 }, { serviceId: "202", carrierName: "UPS", serviceName: "Express", totalCharge: 18.4, transitDays: 1, currency: "cad" }, { serviceId: "abc", totalCharge: 1 }, { serviceId: "303", totalCharge: -1 }, { serviceId: "101", totalCharge: 1 }];
  g.push(group("lib/eshipper-shipments.js#serviceChoices+quoteForService", [[shipQuotes, "101"], [shipQuotes, "202"], [shipQuotes, "999"], [[], "1"]], (qs, id) => ({ choices: eshipShip.serviceChoices(qs), forService: eshipShip.quoteForService(qs, id), dflt: eshipShip.defaultServiceId(eshipShip.serviceChoices(qs), id) })));
  const replies = [
    { quote: { baseCharge: 15.64, fuelSurcharge: 2.76, totalCharge: 18.4, totalChargedAmount: 20.79, taxes: [{ name: "HST", amount: 2.39 }] }, billing: { invoices: [{ invoiceNumber: "INV1", total: "20.79", charges: [{ charge: "Freight", amount: "18.40" }, { charge: "HST", amount: "2.39" }] }] } },
    { billing: { invoices: [{ invoiceNumber: "INV1", total: 18.4, charges: [{ charge: "Freight", amount: 18.4 }] }, { invoiceNumber: "INV2", total: 6.2, charges: [{ charge: "Address correction", amount: 6.2, adjustmentReasons: "Wrong address" }] }] } },
    { billing: { invoices: [{ invoiceNumber: "INV1", total: "$20.79" }] } }, { billing: { invoices: [{ invoiceNumber: "INV1", total: 19.9, charges: [{ charge: "Freight", amount: 18.4 }] }] } },
    { billing: { invoices: [{ total: 40 }, { total: 41 }] } }, { billing: { invoices: [] } }, { billing: { invoices: [{ invoiceNumber: "A", charges: [{ charge: "Weight adj", amount: "3.10", adjustmentReason: "Heavier" }] }] } }, {},
  ];
  g.push(group("lib/eshipper-shipments.js#billedFromReply", replies.map((r) => [r]), eshipShip.billedFromReply));
  const charged = { totalCharge: 18.4, totalChargedAmount: 20.79, currency: "CAD" };
  const shipments = [];
  for (const r of replies) for (const status of ["created", "cancelled"]) shipments.push({ eshipperOrderId: "123456", status, createdAt: "2026-12-01T15:00:00.000Z", charged, billing: eshipShip.billedFromReply(r) });
  shipments.push({ status: "created", charged: { totalCharge: null }, billing: eshipShip.billedFromReply(replies[0]) }, { status: "created", charged }, { status: "cancelled", charged }, { status: "created", charged: { totalCharge: 5 }, billing: eshipShip.billedFromReply(replies[4]) });
  g.push(group("lib/eshipper-shipments.js#adjustmentOf+latestShipmentCost", shipments.map((s) => [s]), (s) => ({ adjustment: eshipShip.adjustmentOf(s), latest: eshipShip.latestShipmentCost(s) })));
  g.push(group("lib/eshipper-shipments.js#applyBillingCheck", replies.slice(0, 4).map((r) => [r]).concat([[{ notFound: true }]]), (r) => eshipShip.applyBillingCheck({ eshipperOrderId: "1", status: "created", charged, billing: { billedTotal: 18.4, invoices: [] }, billingHistory: [] }, r, { now: new Date(F.FIXED_NOW), by: "golden" })));
  const splitPart = { id: "o-APPAREL", isSplitOrder: true, splitParts: [{ id: "o-SINALITE" }, { id: "o-APPAREL" }], parentTotals: { shipping: "35.35" }, totals: { shipping: "20.00" }, shippingMethod: "UPS Standard", shippingApparel: { source: "eshipper", serviceName: "Purolator Ground", classId: "eshipper-101" } };
  g.push(group("lib/eshipper-shipments.js#paidShippingOf", [
    [{ totals: { shipping: "24.53" }, shippingClassId: "eshipper-101", shippingMethod: "Purolator Ground" }, null], [{ originalShippingCharged: 30, totals: { shipping: "0.00" } }, null],
    [splitPart, null], [splitPart, [splitPart, { id: "o-SINALITE", totals: { shipping: "15.35" } }]], [{ totals: {} }, null],
  ], eshipShip.paidShippingOf));

  // ── lib/tax-report.js ────────────────────────────────────────────────────────────────────
  const reportOrders = splitOrders.slice(0, 7).map((o, i) => ({ ...o, id: `r${i}`, createdAt: `2026-12-${String(10 + i).padStart(2, "0")}T15:00:00.000Z`, status: i === 5 ? "cancelled" : "submitted", paymentStatus: "paid", shippingAddress: { ShipState: ["ON", "QC", "ON", "BC", "ON", "ON", "ON"][i] } }));
  reportOrders.push({ id: "pickup", isPickup: true, createdAt: "2026-12-12T15:00:00.000Z", paymentStatus: "paid", totals: { subtotal: "10.00", tax: "1.30", grandTotal: "11.30" } });
  reportOrders.push({ id: "test", paymentMethod: "mock_stripe", createdAt: "2026-12-12T15:00:00.000Z", totals: { tax: "9.99" } });
  g.push(group("lib/tax-report.js#orderTaxFigures", reportOrders.map((o) => [o]), (o) => ({ figures: taxReport.orderTaxFigures(o), status: taxReport.taxReportStatus(o), province: taxReport.taxProvinceOf(o), test: taxReport.isTestTaxOrder(o) })));
  g.push(group("lib/tax-report.js#buildTaxReport+csv", [[{}], [{ from: "2026-12-01", to: "2026-12-31" }], [{ from: "2026-12-11", to: "2026-12-14" }], [{ from: "2026-12-14", to: "2026-12-11" }]], (range) => { const r = taxReport.buildTaxReport(reportOrders, range); return r.error ? r : { report: r, csv: taxReport.taxReportCsv(r) }; }));

  // ── lib/roll-labels.js ───────────────────────────────────────────────────────────────────
  const rollModel = rollLabels.buildRollLabelModel(F.sinaliteDetails("201"));
  const rollSels = [
    rollModel.defaults, { ...rollModel.defaults, width: "2 1/2", length: "5/8" }, { ...rollModel.defaults, shape: "2002", diameter: "2013" }, { ...rollModel.defaults, shape: "2003", width: "4" },
    { ...rollModel.defaults, stock: "2021" }, { ...rollModel.defaults, stock: "2022", color: "2032" }, { ...rollModel.defaults, width: "13" }, { ...rollModel.defaults, width: "0.25" }, { ...rollModel.defaults, qty: "2044", width: "11", length: "11" }, {},
  ];
  g.push(group("lib/roll-labels.js#selection", rollSels.map((s) => [s]), (s) => {
    const issues = rollLabels.rollLabelIssues(rollModel, s);
    return { issues, quantity: rollLabels.rollLabelQuantity(rollModel, s), dims: rollLabels.rollLabelDimensions(rollModel, s), supplier: Object.keys(issues).length ? null : rollLabels.rollLabelSupplierOptions(rollModel, s), summary: rollLabels.rollLabelSummary(rollModel, s) };
  }));

  // ── lib/sinalite-catalog.js (SinaLite answer parsing + customer price) ───────────────────
  g.push(group("lib/sinalite-catalog.js#parseSinaliteBaseCost", [[null], [undefined], [12.5], [0], [-3], [{ price: "12.34" }], [{ price: 12.34 }], [{ price: "N/A" }], [{ price: { price: "9.99" } }], [{ price: { amount: 7 } }], [{ amount: "5.5" }], [{ storePrice: "3.21" }], [{ error: "x", price: 5 }], [{}], [[{ price: 5 }]], ["7.5"], [{ price: "" }]], catalog.parseSinaliteBaseCost));
  const ctxs = [
    { sitewiseSettings: F.SITEWIDE_PRICING, product: null, category: null, parentCategory: null },
    { sitewiseSettings: F.SITEWIDE_PRICING, product: { saleDiscountPercent: 15 }, category: { useCustomMarkup: true, markupPercent: 50 }, parentCategory: null },
    { sitewiseSettings: { ...F.SITEWIDE_PRICING, saleDiscountPercent: 20 }, product: null, category: { name: "Postcards" }, parentCategory: { useCustomMarkup: true, markupPercent: 40, saleDiscountPercent: 10 } },
    { sitewiseSettings: { globalMarkupType: "percentage", defaultMarkupPercent: 30 }, product: { useCustomMarkup: true, markupType: "tiers", quantityTiers: [{ minQty: 1, maxQty: 499, markupPercent: 70 }, { minQty: 500, maxQty: 999999, markupPercent: 55 }] }, category: null, parentCategory: null },
  ];
  g.push(group("lib/sinalite-catalog.js#customerPrice", cartesian([0, 1, 2, 3], [0.01, 9.37, 48.123, 1999.999], [0, 1, 250, 500, 5000]), (c, base, qty) => catalog.customerPrice(ctxs[c], base, qty)));
  g.push(group("lib/sinalite-catalog.js#pricingCategoryId", [[null], [{ categoryId: "x" }], [{ categoryOverride: "Sticker Sheets" }], [{ sinalite: { category: "A-Frame Sign with Stand" } }], [{ sinalite: { category: "  Roll  Labels & Tags " } }], [{ categoryId: "", sinalite: { category: "Flyers" } }]], catalog.pricingCategoryId));

  // ── lib/starting-prices.js (saved starting price -> card price) ──────────────────────────
  g.push(group("lib/starting-prices.js#priceFromAuto", cartesian([
    { kind: "sinalite", baseCost: 31.2, quantity: 250 }, { kind: "sinalite", baseCost: 0 }, { kind: "roll-label", baseCost: 77.7, quantity: 500 }, { kind: "custom", price: 61.2 }, { kind: "custom", price: 0 }, null,
  ], [0, 1, 2, 3, -1]), (auto, c) => starting.priceFromAuto(auto, c < 0 ? null : ctxs[c])));

  // ── lib/merchant-feed.js print / apparel items (price + sale only) ───────────────────────
  g.push(group("lib/merchant-feed.js#buildPrintItem+buildApparelItem (prices)", [
    ["print", { id: "101", name: "Business Cards" }, { price: 48.75, salePrice: null }, {}], ["print", { id: "103", name: "Rack Cards" }, { price: 80.1, salePrice: 68.09 }, {}],
    ["print", { id: "104", name: "Postcards" }, null, { price: 30, salePrice: 25 }], ["print", { id: "105", name: "Door hangers" }, null, { price: 30, salePrice: 31 }],
    ["apparel", { id: "hoodie-inhouse", name: "Hoodie", basePrice: 35 }, null, {}], ["apparel", { id: "polo", name: "Polo", pricing: { startingPrice: "22.5" } }, null, { salePrice: 20 }],
  ], (kind, product, priced, listing) => {
    const l = { ...L.merchantFields.EMPTY_LISTING, ...listing };
    const item = kind === "print" ? merchantFeed.buildPrintItem(product, l, {}, { priced }) : merchantFeed.buildApparelItem(product, l, {});
    return { price: item.price, sale_price: item.sale_price, sale_price_effective_date: item.sale_price_effective_date };
  }));

  return g;
}
