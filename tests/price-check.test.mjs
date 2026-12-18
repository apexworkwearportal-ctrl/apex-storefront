// node --test tests/price-check.test.mjs   (pure logic: checkout's "price changed" and promo checks)
import { test } from "node:test";
import assert from "node:assert/strict";
import { linePriceChanged, promoDiscountMatches, round4 } from "../lib/price-check.js";

const round2 = (n) => Math.round(n * 100) / 100;

// What checkout does on a "price changed": the cart gets today's price per piece to 4 decimals
// (lib/checkout-pricing.js priceCart → lib/cart-context.js updateItemPrices).
const afterUpdate = (serverTotal, qty) => round4(serverTotal / qty);
const check = (cartPrice, qty, serverTotal) =>
  linePriceChanged({ cartPrice, cartQty: qty, serverPrice: serverTotal / qty, serverTotal, serverQty: qty });

test("the scan's cases: 212 embroidered polos and 214 screen-printed pieces pass after one update", () => {
  // 212 polos: 84.6958 × 212 = 17,955.5096 vs the server's 17,955.52 (failed on every try before).
  assert.equal(afterUpdate(17955.52, 212), 84.6958);
  assert.equal(check(84.6958, 212, 17955.52), false);
  // Before the fix the plain check said "changed" here.
  assert.ok(Math.abs(84.6958 * 212 - 17955.52) > 0.01);
  const screen = 2385 + 214 * 0.37; // any total that doesn't divide evenly
  assert.equal(check(afterUpdate(screen, 214), 214, screen), false);
});

test("qty 1..1000 with real-looking totals: never 'changed' after one update round", () => {
  let checked = 0;
  for (let qty = 1; qty <= 1000; qty++) {
    // A spread of line totals in cents (setup fees, tiers, odd decoration charges).
    for (const unitCents of [1, 7, 37, 99, 349, 1288, 2692, 8469.58, 12345.67]) {
      const serverTotal = round2((unitCents / 100) * qty + (qty % 7) * 0.13 + (qty % 3 ? 50 : 0));
      const price = afterUpdate(serverTotal, qty);
      assert.equal(check(price, qty, serverTotal), false, `qty ${qty}, total ${serverTotal}, price ${price}`);
      checked++;
    }
  }
  assert.equal(checked, 9000);
});

test("a real price change of a cent or more is still caught", () => {
  for (let qty = 1; qty <= 1000; qty += 7) {
    const oldTotal = round2(12.34 * qty + 50);
    const cartPrice = afterUpdate(oldTotal, qty);
    // Today's price per piece moved by 0.0001 or more (at least 1 cent on lines of 100+),
    // or the line total moved by a cent per piece.
    for (const delta of [qty * 0.01, -qty * 0.01, 1, -1, 0.5]) {
      const newTotal = round2(oldTotal + delta);
      if (Math.abs(delta) <= 0.01) continue; // a single cent is allowed, as before (charged the server's total)
      if (Math.abs(round4(newTotal / qty) - cartPrice) < 0.0001) continue; // not visible at 4 decimals
      assert.equal(check(cartPrice, qty, newTotal), true, `qty ${qty}, ${oldTotal} → ${newTotal}`);
    }
  }
  // 212 polos going up 2 cents in total is caught.
  assert.equal(check(84.6958, 212, 17955.54), true);
  // Small lines: a 2-cent change on one piece.
  assert.equal(check(10.0, 1, 10.02), true);
  assert.equal(check(10.0, 1, 10.01), false); // within a cent: charged the server's 10.01
});

test("same 4-decimal price: only a rounding-sized gap is let through (qty 905)", () => {
  // 905 × 12.421 = 11,241.005; the server's 11,240.96 is just 4-decimal rounding (about 5 cents).
  assert.equal(check(12.421, 905, 11240.96), false);
  // If a line's price per piece isn't its total ÷ qty (e.g. a fee added only to the total), a
  // gap bigger than the rounding is still a change even when the per-piece price matches.
  const line = (serverTotal) => linePriceChanged({ cartPrice: 12.421, cartQty: 905, serverPrice: 12.421, serverTotal, serverQty: 905 });
  assert.equal(line(11240.96), false); // 4.5 cents: within 905 × 0.005 + 1 cent
  assert.equal(line(11240.9), true); // 11 cents
  assert.equal(line(11241.12), true);
  // Small lines: the cap is the old 1 cent plus at most a cent.
  assert.equal(linePriceChanged({ cartPrice: 10, cartQty: 1, serverPrice: 10, serverTotal: 10.03, serverQty: 1 }), true);
});

test("quantity changes and bad prices are always 'changed'", () => {
  assert.equal(linePriceChanged({ cartPrice: 5, cartQty: 10, serverPrice: 5, serverTotal: 55, serverQty: 11 }), true);
  assert.equal(linePriceChanged({ cartPrice: "abc", cartQty: 10, serverPrice: 5, serverTotal: 50, serverQty: 10 }), true);
  assert.equal(linePriceChanged({ cartPrice: "5", cartQty: "10", serverPrice: 5, serverTotal: 50, serverQty: 10 }), false);
});

test("promo discount: the cart's shown discount must match the server's to the cent", () => {
  // The scan's case: -150 shown (from a $1,000 cart), server says -60 for the $400 cart.
  assert.equal(promoDiscountMatches(150, 60), false);
  assert.equal(promoDiscountMatches(60, 60), true);
  assert.equal(promoDiscountMatches("60.00", 60.01), true);
  assert.equal(promoDiscountMatches(60, 60.02), false);
  assert.equal(promoDiscountMatches(undefined, 60), false);
  assert.equal(promoDiscountMatches(null, 60), false);
});
