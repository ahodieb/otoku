// node test.mjs — checks calc.js against rows from "Should i buy it.xlsx".
import assert from 'node:assert/strict';
import { evaluate, PROFILES } from './calc.js';

const near = (a, b, eps = 0.01) => assert.ok(Math.abs(a - b) < eps, `${a} ≉ ${b}`);
const thr = { gbp: 75, pct: 0.25 };

// Japan 2025 row 12: ¥12,980, UK £89.99, rate 0.004791 £/¥.
// The sheet takes a flat 10% off (£55.97); the correct refund on a
// tax-inclusive price is 1/1.1 (¥11,800 → £56.53). Verdict is the same.
{
  const r = evaluate({ local: 12980, uk: 89.99, tax: null }, PROFILES.JP.tax, 1 / 0.004791, thr);
  assert.equal(r.taxApplied, true);
  near(r.net, 11800);
  near(r.gbp, 56.53);
  near(r.save, 33.46);
  assert.equal(r.buy, true);
  assert.equal(r.okPct, true);
  assert.equal(r.okGBP, false);
  // localMax: max(89.99-75, 89.99*0.75)=67.49 £ → ¥14,087 net → ¥15,496 incl.
  near(r.localMax, 67.4925 / 0.004791 * 1.1, 1);
}

// Below ¥5,500: no tax-free.
{
  const r = evaluate({ local: 1850, uk: 22.5, tax: null }, PROFILES.JP.tax, 1 / 0.004791, thr);
  assert.equal(r.taxApplied, false);
  near(r.gbp, 8.86);
  assert.equal(r.buy, true);
}

// Manual override: shop doesn't do tax-free.
{
  const r = evaluate({ local: 12980, uk: 89.99, tax: false }, PROFILES.JP.tax, 1 / 0.004791, thr);
  near(r.gbp, 62.19);
}

// USA 2023 row 9: $599 + 8.3% tax, UK £659, rate 0.7732158 → £501.60, saves £157.40.
{
  const r = evaluate({ local: 599, uk: 659, tax: null }, PROFILES.US.tax, 1 / 0.7732158, { gbp: 50, pct: 0.25 });
  near(r.gbp, 501.6);
  near(r.save, 157.4);
  assert.equal(r.buy, true);
}

// UK price only: target known before seeing the local price.
{
  const r = evaluate({ local: null, uk: 89.99, tax: null }, PROFILES.JP.tax, 1 / 0.004791, thr);
  assert.equal(r.buy, undefined);
  assert.equal(r.maxTaxApplied, true);
  near(r.localMax, 67.4925 / 0.004791 * 1.1, 1);
  // Cheap item: target below ¥5,500, so no tax-free.
  const c = evaluate({ local: null, uk: 20, tax: null }, PROFILES.JP.tax, 208.87, thr);
  assert.equal(c.maxTaxApplied, false);
  near(c.localMax, 15 * 208.87);
}

// A "no": £20 saving on £100 (20%).
{
  const r = evaluate({ local: 80 * 208.87, uk: 100, tax: false }, PROFILES.JP.tax, 208.87, thr);
  assert.equal(r.buy, false);
  near(r.ukNeeded, 80 / 0.75);
}

console.log('ok');
