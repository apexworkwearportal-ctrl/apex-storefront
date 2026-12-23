// Golden-master cases for the money code that reads the database or a supplier: SinaLite quotes,
// cart pricing, shipping rates (SinaLite / local classes / eShipper +markup / apparel add-on),
// promo codes, starting prices, staff profit, and the whole checkout (Stripe lines, saved order).
// Everything outside is stood in for (harness.mjs); cases run in a fixed order because caches
// (SinaLite prices, eShipper quotes) remember answers between them.
import { cartesian, sample, named } from "./util.mjs";

export async function integrationGroups({ L, F, db, stubs }) {
  const g = [];
  const { quote, catalog, checkoutPricing, shippingRates, promo, profitServer, starting, checkoutRoute, shippingRoute, priceRoute, customOptions } = L;
  const cases = (list) => list.map(([id, input, run]) => ({ id, input, run }));

  // ── lib/price-quote.js#quoteOptionIds (SinaLite option-list products) ────────────────────
  const G = F.SINALITE_GROUP_IDS;
  const combos = cartesian(G.Size, G.Stock, G.Quantity, G.Turnaround);
  const optArgs = [];
  for (const pid of ["101", "102", "103", "104", "105", "106"]) for (const ids of sample(combos, 14, Number(pid))) optArgs.push([pid, ids]);
  optArgs.push(["101", [1001, 1011, 1022, 1031, 1099]], ["101", [1001, 1011, 1022]], ["101", [1001, 1011, 1022, 1031, 1099, 1002]], ["101", [1001, 1011, 1022, 1031, 1099, 7777]], ["101", [1001, 1011, 1024, 1032]], ["101", [1001, 1011, 1022, 1033]], ["107", [1001, 1011, 1022, 1031]]);
  g.push(named("lib/price-quote.js#quoteOptionIds", cases(optArgs.map(([pid, ids], i) => [String(i), { productId: pid, optionIds: ids }, () => quote.quoteOptionIds(pid, ids)]))));

  // ── lib/price-quote.js#quoteRollLabel (SinaLite roll labels) ─────────────────────────────
  const rollModel = await catalog.getRollLabelModel("201");
  const d = rollModel.defaults;
  const rollSels = [
    d, { ...d, width: "2", length: "3" }, { ...d, width: "2 1/2", length: "5/8" }, { ...d, shape: "2002", diameter: "2013" }, { ...d, shape: "2003", width: "4" },
    { ...d, stock: "2023" }, { ...d, stock: "2023", color: "2032" }, { ...d, stock: "2022", color: "2032" }, { ...d, stock: "2021" }, { ...d, width: "13" },
    { ...d, qty: "2044", width: "11", length: "11" }, { ...d, qty: "2044", width: "3", length: "3" }, { ...d, qty: "2043" }, { ...d, qty: "2042" }, {},
  ];
  g.push(named("lib/price-quote.js#quoteRollLabel", cases(rollSels.map((s, i) => [String(i), s, () => quote.quoteRollLabel("201", rollModel, s)]))));

  // ── app/api/price/route.js (what the product page is told) ───────────────────────────────
  const req = (url, body, headers = {}) => ({ json: async () => { if (body instanceof Error) throw body; return body; }, headers: new Headers(headers), nextUrl: new URL(url) });
  const reply = async (res) => ({ status: res.status, body: await res.json() });
  g.push(named("app/api/price/route.js#POST", cases([
    ["opts", { productId: "101", optionIds: [1001, 1011, 1022, 1031] }], ["opts-sale", { productId: "103", optionIds: [1002, 1012, 1023, 1031] }],
    ["opts-missing", { productId: "101", optionIds: [1001] }], ["no-ids", { productId: "101" }], ["roll", { productId: "201", selection: d }],
    ["roll-na", { productId: "201", selection: { ...d, qty: "2044", width: "11", length: "11" } }], ["bad-json", new Error("bad json")],
  ].map(([id, b]) => [id, b instanceof Error ? "invalid body" : b, async () => reply(await priceRoute.POST(req("http://localhost/api/price", b)))]))));

  // ── Cart items used by pricing, shipping, promo and checkout cases ───────────────────────
  const opt = (Size, Stock, Quantity, Turnaround) => ({ Size: String(Size), Stock: String(Stock), Quantity: String(Quantity), Turnaround: String(Turnaround) });
  const customSel = (id) => {
    const model = customOptions.buildCustomModel({ ...F.CUSTOM_PRODUCTS[id], id });
    return Object.fromEntries(Object.entries(model.optionGroups).map(([k, list]) => [k, list[Math.min(1, list.length - 1)].id]));
  };
  const I = {
    cards: { id: "cards", productId: "101", name: "Business Cards", quantity: 1, categoryId: "business-cards", selectedOptionMap: opt(1001, 1011, 1022, 1031) },
    cards2: { id: "cards2", productId: "101", name: "Business Cards rush", quantity: 2, categoryId: "business-cards", selectedOptionMap: opt(1002, 1012, 1023, 1032) },
    flyers: { id: "flyers", productId: "102", name: "Flyers", quantity: 1, selectedOptionMap: opt(1001, 1011, 1024, 1031) },
    rack: { id: "rack", productId: "103", name: "Rack Cards", quantity: 1, selectedOptionMap: opt(1001, 1011, 1021, 1031) },
    post: { id: "post", productId: "104", name: "Postcards", quantity: 3, selectedOptionMap: opt(1002, 1011, 1022, 1031) },
    door: { id: "door", productId: "105", name: "Door Hangers", quantity: 1, selectedOptionMap: opt(1001, 1012, 1021, 1031) },
    stick: { id: "stick", productId: "106", name: "Stickers", quantity: 1, selectedOptionMap: opt(1001, 1011, 1023, 1031) },
    hidden: { id: "hidden", productId: "107", name: "Retired", quantity: 1, selectedOptionMap: opt(1001, 1011, 1022, 1031) },
    na: { id: "na", productId: "101", name: "Same day cards", quantity: 1, selectedOptionMap: opt(1001, 1011, 1022, 1033) },
    roll: { id: "roll", productId: "201", name: "Roll Labels", quantity: 1, rollLabelSelection: d },
    rollClear: { id: "rollClear", productId: "201", name: "Clear Roll Labels", quantity: 2, rollLabelSelection: { ...d, stock: "2023", width: "3", length: "2" } },
    pc: { id: "pc", productId: "custom-postcards", name: "Custom Postcards", quantity: 1, selectedOptionMap: customSel("custom-postcards") },
    booklet: { id: "booklet", productId: "custom-booklet", name: "Booklet", quantity: 2, category: "booklets", selectedOptionMap: customSel("custom-booklet") },
    tee: { id: "tee", productId: "ss-5000", name: "Heavy Tee", quantity: 1, colorName: "Black", sizeBreakdown: { M: 8, L: 4 }, artworkFiles: [{ side: "front", widthIn: 10, heightIn: 10, url: "https://img.example.test/a.png" }], decorationMethod: "dtf" },
    teeBig: { id: "teeBig", productId: "ss-5000", name: "Heavy Tee big", quantity: 1, colorName: "Black", sizeBreakdown: { M: 60, "2XL": 12 }, artworkFiles: [{ side: "front", widthIn: 11, heightIn: 11, url: "u" }, { side: "back", widthIn: 12, heightIn: 14, url: "u" }] },
    teeWhite: { id: "teeWhite", productId: "ss-5000", name: "White Tee", quantity: 1, colorName: "White", sizeBreakdown: { M: 400, L: 200 }, artworkFiles: [] },
    screen: { id: "screen", productId: "ss-1717", name: "CC Tee", quantity: 1, colorName: "Pepper", sizeBreakdown: { M: 30 }, decorationMethod: "screen", inkColors: 2, artworkFiles: [{ side: "front", widthIn: 10, heightIn: 10, url: "u" }] },
    cap: { id: "cap", productId: "ss-8800", name: "Cap", quantity: 1, colorName: "Navy", sizeBreakdown: { OS: 24 }, artworkFiles: [{ side: "front", widthIn: 4, heightIn: 2.5, url: "u" }] },
    hoodie: { id: "hoodie", productId: "hoodie-inhouse", name: "Hoodie", quantity: 1, sizeBreakdown: { M: 8, "2XL": 4, "3XL": 4 }, printLocation: { id: "front_back" }, artworkFiles: [{ side: "front" }, { side: "back" }] },
    hoodieSmall: { id: "hoodieSmall", productId: "hoodie-inhouse", name: "Hoodie (too few)", quantity: 1, sizeBreakdown: { M: 4 } },
    beanie: { id: "beanie", productId: "beanie-embroidered", name: "Beanie", quantity: 1, sizeBreakdown: { OS: 12 }, artworkFiles: [{ side: "front" }] },
    polo: { id: "polo", productId: "polo-apparel", name: "Polo", quantity: 1, sizeBreakdown: { M: 3 }, artworkFiles: [{ side: "front" }, { side: "back" }] },
    gone: { id: "gone", productId: "no-such-product", name: "Gone", quantity: 1 },
  };
  const carts = {
    print: [I.cards], printMany: [I.cards, I.cards2, I.flyers, I.rack, I.post, I.door, I.stick], roll: [I.roll, I.rollClear], custom: [I.pc, I.booklet],
    ss: [I.tee], ssMany: [I.teeBig, I.screen, I.cap], inhouse: [I.hoodie, I.beanie, I.polo], mixed: [I.cards, I.tee], mixedBig: [I.cards, I.post, I.teeBig, I.hoodie],
    customApparel: [I.pc, I.hoodie], allKinds: [I.cards, I.roll, I.pc, I.tee, I.hoodie], problems: [I.hidden, I.na, I.hoodieSmall, I.gone, I.teeWhite, I.cards],
  };

  // ── lib/checkout-pricing.js#priceCart: the server's price for each line ───────────────────
  const pricedCache = new Map();
  const priceOf = async (name) => {
    if (!pricedCache.has(name)) pricedCache.set(name, await checkoutPricing.priceCart(carts[name]));
    return pricedCache.get(name);
  };
  g.push(named("lib/checkout-pricing.js#priceCart", cases(Object.keys(carts).map((k) => [k, carts[k], () => priceOf(k)]))));
  g.push(named("lib/checkout-pricing.js#priceCart (stale cart prices)", cases([
    ["cent-low", [{ ...I.cards, price: 0.01 }]], ["exact", null], ["2dp", null], ["tee-stale", [{ ...I.tee, price: 1 }]],
  ].map(([id, items]) => [id, items || id, async () => {
    if (items) return checkoutPricing.priceCart(items);
    const p = await priceOf("mixedBig");
    const fixed = carts.mixedBig.map((it, i) => ({ ...it, price: id === "exact" ? p.items[i].price : Math.round(p.items[i].price * 100) / 100 }));
    return checkoutPricing.priceCart(fixed);
  }]))));

  // Cart items carrying the server's price (what the cart shows after /api/price).
  const browserCart = async (name) => {
    const p = await priceOf(name);
    return carts[name].map((it) => {
      const hit = p.items.find((x) => x.id === it.id);
      return hit ? { ...it, price: hit.price, quantity: hit.quantity } : it;
    });
  };

  // ── lib/checkout-pricing.js#estimateItemProfit / estimateItemCharge (older orders) ───────
  const oldLines = [
    { productId: "101", name: "Cards", price: 48.75, quantity: 1, selectedOptionMap: opt(1001, 1011, 1022, 1031) },
    { productId: "107", name: "Retired", price: 20, quantity: 1, selectedOptionMap: opt(1001, 1011, 1022, 1031) },
    { productId: "ss-5000", supplier: "ss", isApparel: true, name: "Tee", price: 12.5, quantity: 12, colorName: "Black", sizeBreakdown: { M: 12 }, artworkFiles: [{ side: "front", widthIn: 10, heightIn: 10 }], serverTotal: 150 },
    { productId: "hoodie-inhouse", isApparel: true, name: "Hoodie", price: 40, quantity: 16, sizeBreakdown: { M: 16 }, lineTotal: 640 },
    { productId: "apparel-hidden", isApparel: true, name: "Hidden apparel", price: 30, quantity: 12, sizeBreakdown: { M: 12 } },
    { productId: "nope", name: "Unknown", price: 9.99, quantity: 3 },
  ];
  g.push(named("lib/checkout-pricing.js#estimateItemProfit", cases(oldLines.map((l, i) => [String(i), l, () => checkoutPricing.estimateItemProfit(l)]))));
  g.push(named("lib/checkout-pricing.js#estimateItemCharge", cases(oldLines.map((l, i) => [String(i), l, () => checkoutPricing.estimateItemCharge(l)]))));

  // ── lib/shipping-rates.js#computeShippingRates ───────────────────────────────────────────
  const A = (ShipZip, ShipState, ShipCity, ShipCountry = "CA") => ({ ShipFName: "Test", ShipLName: "Buyer", ShipEmail: "buyer@example.test", ShipPhone: "4165550100", ShipAddr: "1 Test St", ShipCity, ShipState, ShipZip, ShipCountry });
  const ADDR = {
    toronto: A("M5V 2T6", "ON", "Toronto"), mississauga: A("L5B 1M2", "ON", "Mississauga"), ottawa: A("K1A 0B1", "ON", "Ottawa"), vancouver: A("V6B 1A1", "BC", "Vancouver"),
    montreal: A("H2X 1Y4", "QC", "Montreal"), calgaryDown: A("T2P 1J9", "AB", "Calgary"), vanNoRates: A("V5K 0A1", "BC", "Vancouver"), winnipegUsd: A("R3C 4T3", "MB", "Winnipeg"),
    iqaluit: A("X0A 0H0", "NU", "Iqaluit"), bad: A("M5", "ON", "Toronto"), regina: A("S4P 3Y2", "SK", "Regina"),
  };
  const shipCases = [];
  for (const cart of ["print", "printMany", "roll", "custom", "ss", "ssMany", "inhouse", "mixed", "mixedBig", "customApparel", "allKinds"]) {
    for (const where of ["toronto", "mississauga", "ottawa", "vancouver", "montreal", "calgaryDown", "vanNoRates", "winnipegUsd", "iqaluit"]) shipCases.push([cart, where]);
  }
  shipCases.push(["print", "bad"]);
  g.push(named("lib/shipping-rates.js#computeShippingRates", cases(shipCases.map(([cart, where]) => [`${cart}@${where}`, { cart, address: ADDR[where] }, async () => {
    const p = await priceOf(cart);
    return shippingRates.computeShippingRates(p.items, ADDR[where], { priced: true });
  }]))));
  g.push(named("lib/shipping-rates.js#computeShippingRates (edge)", cases([
    ["browser-flags", "mixedBig@ottawa (cart items, no priceKind)", async () => shippingRates.computeShippingRates(await browserCart("mixedBig"), ADDR.ottawa)],
    ["sinalite-flagged-apparel", "cards with isApparel flag @ottawa", async () => shippingRates.computeShippingRates([{ ...I.cards, isApparel: true }], ADDR.ottawa)],
    ["eshipper-off-ss", "ssMany@K2P 1L4 eShipper off", async () => { stubs.eshipperConfigured = false; try { return await shippingRates.computeShippingRates((await priceOf("ssMany")).items, A("K2P 1L4", "ON", "Ottawa"), { priced: true }); } finally { stubs.eshipperConfigured = true; } }],
    ["eshipper-off-mixed", "mixed@K2P 1L5 eShipper off", async () => { stubs.eshipperConfigured = false; try { return await shippingRates.computeShippingRates((await priceOf("mixed")).items, A("K2P 1L5", "ON", "Ottawa"), { priced: true }); } finally { stubs.eshipperConfigured = true; } }],
  ])));

  // ── app/api/shipping/route.js (what the cart is told) ────────────────────────────────────
  g.push(named("app/api/shipping/route.js#POST", cases([
    ["mixed-ottawa", async () => ({ items: await browserCart("mixed"), shippingAddress: ADDR.ottawa })],
    ["inhouse-toronto-fr", async () => ({ items: await browserCart("inhouse"), shippingAddress: ADDR.toronto }), { cookie: "apex_lang=fr-CA" }],
    ["empty", async () => ({ items: [], shippingAddress: ADDR.toronto })],
    ["too-many", async () => ({ items: Array.from({ length: 51 }, () => I.cards), shippingAddress: ADDR.toronto })],
    ["bad-postal", async () => ({ items: [I.cards], shippingAddress: ADDR.bad })],
  ].map(([id, mk, headers]) => [id, id, async () => reply(await shippingRoute.POST(req("http://localhost/api/shipping", await mk(), { "x-forwarded-for": "203.0.113.7", ...(headers || {}) })))]))));

  // ── lib/promo-validation.js#validatePromo ────────────────────────────────────────────────
  const promoItems = async (name) => (await priceOf(name)).items.map((i) => ({ productId: i.productId, price: i.price, quantity: i.quantity, categoryId: i.categoryId || i.category || null, category: i.category || null, isApparel: Boolean(i.isApparel), priceKind: i.priceKind, lineTotal: i.serverTotal }));
  const codes = Object.values(F.PROMOS).map((p) => p.code).concat(["save10", "  SAVE10 ", "NOPE", ""]);
  const promoCases = [];
  for (const code of codes) for (const cart of ["print", "custom", "mixedBig", "inhouse"]) promoCases.push([code, cart, "buyer@example.test", null]);
  for (const [code, email, uid] of [["WELCOME", "used@example.test", null], ["WELCOME", "USED@example.test", null], ["TWICE", "twice@example.test", null], ["TWICE", "once@example.test", null], ["VIPJANE", "jane@example.test", "uid-jane"], ["VIPJANE", "jane@example.test", "uid-bob"], ["WELCOME", "", "uid-used"]]) promoCases.push([code, "print", email, uid]);
  g.push(named("lib/promo-validation.js#validatePromo", cases(promoCases.map(([code, cart, email, uid]) => [`${code}|${cart}|${email}|${uid}`, { code, cart, email, uid }, async () => promo.validatePromo({ db, code, items: await promoItems(cart), email, uid })]))));
  g.push(named("lib/promo-validation.js#validatePromo (no items)", cases([["SAVE10"], ["TAKE25"], ["FREESHIP"]].map(([code]) => [code, { code }, () => promo.validatePromo({ db, code, items: [], subtotal: 0 })]))));

  // ── lib/starting-prices.js#shownStartingPrice (card / product-page starting price) ───────
  g.push(named("lib/starting-prices.js#shownStartingPrice", cases([
    ["101", { kind: "sinalite", optionIds: [1001, 1011, 1021, 1031], quantity: 250 }], ["103", { kind: "sinalite", optionIds: [1001, 1011, 1022, 1031], quantity: 500 }],
    ["104", { kind: "sinalite", optionIds: [1001, 1011, 1021, 1031], quantity: 250 }], ["106", { kind: "sinalite", optionIds: [1001, 1011, 1023, 1031], quantity: 1000 }],
    ["101", { kind: "sinalite", optionIds: [1001, 1011, 1021, 1033], quantity: 250 }], ["201", { kind: "roll-label", selection: d, quantity: 250 }],
    ["custom-postcards", { kind: "custom" }], ["102", { kind: "sinalite", baseCost: 12.5, quantity: 1 }], ["102", null],
  ].map(([pid, auto], i) => [`${i}:${pid}`, { productId: pid, auto }, () => starting.shownStartingPrice(pid, auto)]))));

  // ── app/api/checkout/route.js#POST: the whole charge, Stripe lines and the saved order ───
  const ratesFor = async (cart, where) => (await shippingRates.computeShippingRates((await priceOf(cart)).items, ADDR[where], { priced: true })).rates || [];
  const pick = (rates, re) => rates.find((r) => re.test(r.serviceName)) || rates[0];
  const discountFor = async (code, cart) => (await promo.validatePromo({ db, code, items: await promoItems(cart), email: "buyer@example.test" })).promo?.discountAmount;
  const body = async ({ cart, where = "ottawa", rate = /./, code = null, pickup = false, tweak = (b) => b }) => {
    const items = await browserCart(cart);
    const r = pickup ? null : pick(await ratesFor(cart, where), rate);
    return tweak({
      items, shippingAddress: ADDR[where], isPickup: pickup, fulfillmentMethod: pickup ? "pickup" : "shipping",
      selectedShippingRate: r ? { serviceName: r.serviceName, classId: r.classId || null, price: r.price, quoteToken: r.quoteToken, apparelSurcharge: r.apparelSurcharge, apparelQuoteToken: r.apparelQuoteToken } : null,
      promoCode: code ? { code, discountAmount: await discountFor(code, cart) } : null,
    });
  };
  const runCheckout = async (b, headers = {}) => {
    const mark = db.writes.length;
    const stripeMark = stubs.calls.stripeSessions.length;
    const out = await reply(await checkoutRoute.POST(req("http://localhost/api/checkout", b, headers)));
    const writes = db.writes.slice(mark).map((w) => ({ op: w.op, path: w.path, data: w.data }));
    const stripe = stubs.calls.stripeSessions.slice(stripeMark);
    // The saved order read back through the admin's own money code (profit, charges, split).
    let admin = null;
    if (out.body?.orderId) {
      const order = (await db.collection("pendingOrders").doc(out.body.orderId).get()).data();
      admin = {
        profit: await profitServer.profitForOrder(order),
        charges: await profitServer.chargesForOrder(order),
        split: L.splitter.splitOrderIfNeeded(order).map((p) => ({ id: p.id, totals: p.totals, taxBreakdown: p.taxBreakdown, items: p.items.map((i) => i.productId), shippingClassType: p.shippingClassType })),
      };
    }
    return { ...out, writes, stripe, admin };
  };
  const checkoutCases = [
    ["print-ottawa", { cart: "print" }], ["print-ottawa-express", { cart: "print", rate: /Express/ }], ["printMany-vancouver", { cart: "printMany", where: "vancouver" }],
    ["roll-montreal", { cart: "roll", where: "montreal" }], ["custom-toronto-local", { cart: "custom", where: "toronto" }], ["custom-ottawa-eshipper", { cart: "custom", where: "ottawa" }],
    ["ss-ottawa", { cart: "ss" }], ["ssMany-vancouver", { cart: "ssMany", where: "vancouver" }], ["inhouse-mississauga", { cart: "inhouse", where: "mississauga" }],
    ["mixed-ottawa", { cart: "mixed" }], ["mixed-toronto", { cart: "mixed", where: "toronto" }], ["mixedBig-montreal", { cart: "mixedBig", where: "montreal" }],
    ["mixed-calgary-fallback", { cart: "mixed", where: "calgaryDown" }], ["allKinds-ottawa", { cart: "allKinds" }], ["customApparel-vancouver", { cart: "customApparel", where: "vancouver" }],
    ["pickup-mixedBig", { cart: "mixedBig", pickup: true }], ["pickup-freeship", { cart: "mixed", pickup: true, code: "FREESHIP" }],
    ["promo-save10", { cart: "mixedBig", code: "SAVE10" }], ["promo-take25", { cart: "printMany", code: "TAKE25", where: "vancouver" }], ["promo-bigfixed", { cart: "print", code: "BIGFIXED" }],
    ["promo-over100", { cart: "print", code: "OVER100" }], ["promo-cards20", { cart: "printMany", code: "CARDS20" }], ["promo-apparel15", { cart: "mixedBig", code: "APPAREL15" }],
    ["promo-postcard5", { cart: "allKinds", code: "POSTCARD5" }], ["promo-lastday", { cart: "print", code: "LASTDAY" }],
    ["freeship-all-fr", { cart: "mixedBig", code: "FREESHIP" }], ["freeship-apparel", { cart: "mixedBig", code: "SHIPAPPAREL" }], ["freeship-print", { cart: "mixed", code: "SHIPPRINT" }],
    ["freeship-print-apparel-only", { cart: "ssMany", code: "SHIPPRINT" }], ["freeship-apparel-local", { cart: "inhouse", where: "toronto", code: "SHIPAPPAREL" }],
    ["promo-expired", { cart: "print", code: "OLDCODE" }], ["promo-inactive", { cart: "print", code: "OFFNOW" }], ["promo-vip-guest", { cart: "print", code: "VIPJANE" }],
    ["promo-wrong-amount", { cart: "mixed", code: "SAVE10", tweak: (b) => ({ ...b, promoCode: { code: "SAVE10", discountAmount: 1 } }) }],
    ["price-changed", { cart: "mixed", tweak: (b) => ({ ...b, items: b.items.map((i, n) => (n === 0 ? { ...i, price: i.price - 0.02 } : i)) }) }],
    ["item-problem", { cart: "print", tweak: (b) => ({ ...b, items: [...b.items, I.hidden] }) }],
    ["ship-price-changed", { cart: "print", tweak: (b) => ({ ...b, selectedShippingRate: { ...b.selectedShippingRate, price: b.selectedShippingRate.price - 1 } }) }],
    ["ship-unknown-service", { cart: "print", tweak: (b) => ({ ...b, selectedShippingRate: { serviceName: "Free Courier", price: 0 } }) }],
    ["ship-token-tampered", { cart: "custom", tweak: (b) => ({ ...b, selectedShippingRate: { ...b.selectedShippingRate, price: 0.5, quoteToken: "x.y" } }) }],
    ["no-rate", { cart: "print", tweak: (b) => ({ ...b, selectedShippingRate: null }) }], ["empty-cart", { cart: "print", tweak: (b) => ({ ...b, items: [] }) }],
    ["us-address", { cart: "print", tweak: (b) => ({ ...b, shippingAddress: A("10001", "NY", "New York", "US") }) }],
    ["postal-wrong-province", { cart: "print", tweak: (b) => ({ ...b, shippingAddress: { ...b.shippingAddress, ShipState: "AB" } }) }],
    ["expected-tax-ok", { cart: "print" }],
    ["expected-tax-stale", { cart: "print", where: "vancouver", tweak: (b) => ({ ...b, expectedTax: { lines: "BC:GST:5000" } }) }],
  ];
  g.push(named("app/api/checkout/route.js#POST", cases(checkoutCases.map(([id, o]) => [id, { cart: o.cart, where: o.where || "ottawa", code: o.code || null, pickup: Boolean(o.pickup), variant: o.tweak ? id : null }, async () => {
    let b = await body(o);
    if (id === "expected-tax-ok") {
      // The signature the cart shows for this order, worked out the same way the server does.
      const p = await priceOf("print");
      const c = L.tax.checkoutTotals({ subtotalCents: Math.round(p.items.reduce((a, i) => a + i.serverTotal, 0) * 100), discountCents: 0, shippingCents: Math.round(b.selectedShippingRate.price * 100), country: "CA", province: "ON", postalCode: ADDR.ottawa.ShipZip });
      b = { ...b, expectedTax: { lines: L.tax.taxLinesSignature(c.taxBreakdown) } };
    }
    return runCheckout(b, id.endsWith("-fr") ? { cookie: "apex_lang=fr-CA" } : {});
  }]))));

  // ── lib/order-profit-server.js on orders without a checkout record (older orders) ────────
  const oldOrders = [
    { id: "old-1", items: [oldLines[0], oldLines[2]], totals: { subtotal: "198.75", discount: "0.00", shipping: "24.53", tax: "29.03", grandTotal: "252.31" }, shippingClassType: "eshipper", shippingClassId: "eshipper-101", shippingMethod: "Purolator Ground", paymentStatus: "paid" },
    { id: "old-2", items: [oldLines[3]], totals: { subtotal: "640.00", shipping: "10.00", tax: "84.50" }, shippingClassType: "local", paymentMethod: "mock_stripe" },
    { id: "old-3", items: [oldLines[1], oldLines[5]], totals: { subtotal: "49.97", shipping: "15.35", tax: "8.49" }, shippingMethod: "UPS Standard" },
    { id: "old-4", isPickup: true, items: [oldLines[4]], totals: { subtotal: "360.00", tax: "46.80" } },
  ];
  g.push(named("lib/order-profit-server.js#profitForOrder+chargesForOrder+inferShippingClass", cases(oldOrders.map((o) => [o.id, o, async () => ({ inferred: profitServer.inferShippingClass(o), profit: await profitServer.profitForOrder(o), charges: await profitServer.chargesForOrder(o) })]))));

  // ── Apparel add-on when the eShipper quote is slow (falls back to the flat add-on) ───────
  // Last on purpose: the slow stand-in answer lands after this case and fills the quote cache.
  g.push(named("lib/shipping-rates.js#computeShippingRates (apparel quote timeout)", cases([
    ["mixedBig@regina", "mixedBig@regina timeout 20ms", async () => shippingRates.computeShippingRates((await priceOf("mixedBig")).items, ADDR.regina, { priced: true, apparelQuoteTimeoutMs: 20 })],
  ])));

  return g;
}
