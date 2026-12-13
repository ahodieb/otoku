// Pure decision maths. No DOM, no storage: imported by app.js and test.mjs.

export const PROFILES = {
  JP: {
    name: 'Japan', cur: 'JPY', sym: '¥', dp: 0,
    // Prices are shown tax-inclusive; tax-free shopping refunds the
    // consumption tax on purchases of ¥5,000+ before tax (¥5,500 incl.).
    tax: { mode: 'refund', rate: 0.10, min: 5500 },
  },
  US: {
    name: 'USA', cur: 'USD', sym: '$', dp: 2,
    // Shelf prices exclude sales tax; it is added at the till.
    tax: { mode: 'add', rate: 0.083 },
  },
};

// Local-currency units per £1, used until the first successful fetch.
export const DEFAULT_RATES = {
  JPY: { perGBP: 208.87, date: '2026-12-11', src: 'built-in' },
  USD: { perGBP: 1.2957, date: '2026-12-11', src: 'built-in' },
};

/** Whether the tax adjustment applies when the user has not overridden it. */
export function taxAuto(local, tax) {
  if (tax.mode === 'refund') return local >= tax.min;
  if (tax.mode === 'add') return true;
  return false;
}

/** Local price after tax adjustment (refund removes tax, add includes it). */
export function netLocal(local, tax, applied) {
  if (!applied) return local;
  if (tax.mode === 'refund') return local / (1 + tax.rate);
  if (tax.mode === 'add') return local * (1 + tax.rate);
  return local;
}

/**
 * item: { local, uk, tax: null | boolean }   (tax null = automatic)
 * tax:  profile tax rule with the user's rate
 * perGBP: local units per £1
 * thr:  { gbp, pct }   buy if saving ≥ gbp pounds OR ≥ pct of UK price
 */
export function evaluate(item, tax, perGBP, thr) {
  const local = item.local;
  const uk = item.uk;
  const r = { local, uk };
  if (!(perGBP > 0)) return r;

  // Target: the highest local price that is still a "yes". Needs only the
  // UK price, so it can be known before finding the item abroad.
  if (uk > 0) {
    r.gbpMax = Math.max(uk - thr.gbp, uk * (1 - thr.pct));
    const m = maxLocal(r.gbpMax * perGBP, tax, item.tax);
    r.localMax = r.gbpMax > 0 ? m.value : 0;
    r.maxTaxApplied = m.applied;
  }

  if (!(local > 0)) return r;

  r.taxApplied = item.tax ?? taxAuto(local, tax);
  r.net = netLocal(local, tax, r.taxApplied);
  r.taxDelta = r.net - local;                 // negative for refunds
  r.gbp = r.net / perGBP;

  // Highest UK price at which buying here is still a "no", i.e. the UK
  // price needed to make it a "yes": uk ≥ gbp + £thr  or  uk ≥ gbp / (1 − pct)
  r.ukNeeded = Math.min(r.gbp + thr.gbp, r.gbp / (1 - thr.pct));

  if (!(uk > 0)) return r;
  r.save = uk - r.gbp;
  r.pct = r.save / uk;
  r.okGBP = r.save >= thr.gbp;
  r.okPct = r.pct >= thr.pct;
  r.buy = r.okGBP || r.okPct;
  return r;
}

/** Shelf price whose post-tax value is `net`. Tax-free applies automatically
 *  when that shelf price clears the minimum; `override` forces it on/off. */
function maxLocal(net, tax, override) {
  if (tax.mode === 'refund') {
    const withRefund = net * (1 + tax.rate);
    const applied = override ?? withRefund >= tax.min;
    return { value: applied ? withRefund : net, applied };
  }
  if (tax.mode === 'add') {
    const applied = override ?? true;
    return { value: applied ? net / (1 + tax.rate) : net, applied };
  }
  return { value: net, applied: false };
}
