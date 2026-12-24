// Buy a property, or keep the money invested? One pure function, run(), feeds the answer, chart, stress tests and spreadsheet. No DOM, no network.
// Rules, sources and what is left out: docs/property-model.md. Information, not investment or tax advice.
import { TABLES } from "./roth-model.mjs";
import { STATES } from "./state-tax-2026.mjs";

/** Someone deciding now closes next year, so year 1 is 2027. */
export const FIRST_YEAR = 2027, HORIZON_MAX = 40;
/** Every legal figure this page adds to the shared bracket tables. Sources: docs/property-model.md. */
export const RULES = {
  debtCap: 750_000, niit: 0.038, niitFrom: { single: 200_000, mfj: 250_000 }, exclusion: { single: 250_000, mfj: 500_000 },
  salt: { cap: 40_400, from: 505_000, year: 2026, grow: 0.01, until: 2029, rate: 0.30, floor: 10_000 },
  topShare: 2 / 37, recapture: 0.25, life: 27.5, shortLife: 7,
  passive: { allow: 25_000, from: 100_000, to: 150_000 },
  CA: { debtCap: 1_000_000, assessGrow: 0.02, limitFrom: { single: 252_203, mfj: 504_411 }, limitRate: 0.06, limitMax: 0.80 },
};
const FED = TABLES[String(FIRST_YEAR)];

const bracketSum = (steps, x) => { let t = 0; for (let k = 0; k < steps.length; k++) { const hi = k + 1 < steps.length ? steps[k + 1][0] : Infinity; if (x > steps[k][0]) t += (Math.min(x, hi) - steps[k][0]) * steps[k][1]; } return t; };
/** The shared federal table as [start, rate] steps. */
export const fedSteps = (status) => { let lo = 0; return FED[status].brackets.map(([top, r]) => { const s = [lo, r]; lo = top; return s; }); };
const STEPS = { single: fedSteps("single"), mfj: fedSteps("mfj") };
const gainSteps = (status) => [[0, 0], [FED[status].ltcg[0], 0.15], [FED[status].ltcg[1], 0.20]];
const GAINS = { single: gainSteps("single"), mfj: gainSteps("mfj") };

/** The state and local tax deduction limit in a calendar year, at an income. */
export function saltCap(year, magi) {
  const s = RULES.salt; if (year > s.until) return s.floor;
  const k = Math.pow(1 + s.grow, year - s.year);
  return Math.max(s.floor, s.cap * k - s.rate * Math.max(0, magi - s.from * k));
}

/** One year's income tax. `up` lifts the bracket tables with inflation; dollar limits written into law stay put.
 * w: ord (pay, interest, rent profit), u (gain taxed as past depreciation), pref (long-term gains, qualified dividends), nii (the part that is investment income),
 *    ptax, mort (interest paid), bal (average loan), other (other itemized deductions); s* are the state's versions where they differ. */
export function incomeTax(i, y, up, w) {
  const S = i.status, { ptax = 0, mort = 0, bal = 0, other = 0, u = 0, pref = 0, nii = 0 } = w, ord = w.ord, share = (cap) => (bal > cap ? cap / bal : 1);
  const sAll = Math.max(0, (w.sOrd ?? ord) + (w.sU ?? u) + (w.sPref ?? pref)), agi = Math.max(0, ord + u + pref);
  let state;
  if (i.state === "CA") {
    const c = STATES.CA[S], r = RULES.CA, raw = other + ptax + mort * share(r.debtCap);
    const item = raw - Math.min(r.limitRate * Math.max(0, agi - r.limitFrom[S] * up), r.limitMax * raw);
    const ti = Math.max(0, sAll - Math.max(c.std * up, item));
    state = Math.max(0, up * bracketSum(c.from, ti / up) - c.credit * up);
  } else state = sAll * (i.stateRate / 100);
  const itemRaw = other + Math.min(saltCap(FIRST_YEAR + y - 1, agi), state + ptax) + mort * share(RULES.debtCap);
  const topFrom = STEPS[S][6][0] * up, item = itemRaw - RULES.topShare * Math.min(itemRaw, Math.max(0, agi - topFrom));
  const ded = Math.max(FED[S].std * up, item);
  const o = Math.max(0, ord - ded), left1 = Math.max(0, ded - ord), uu = Math.max(0, u - left1), left2 = Math.max(0, left1 - u), p = Math.max(0, pref - left2);
  const B = (x) => up * bracketSum(STEPS[S], x / up), G = (x) => up * bracketSum(GAINS[S], x / up);
  const fed = B(o) + Math.min(B(o + uu) - B(o), RULES.recapture * uu) + G(o + uu + p) - G(o + uu);
  const surtax = RULES.niit * Math.min(Math.max(0, nii), Math.max(0, agi - RULES.niitFrom[S]));
  return { fed, state, surtax, all: fed + state + surtax, itemized: item > FED[S].std * up };
}

/** Rounds used to find how much to sell so that what is left after tax pays for the property. */
export const SALE_ROUNDS = 24;
export const homeOf = (i) => i.home ?? i.infl + 1, rentUpOf = (i) => i.rentUp ?? i.infl + 0.5; // both follow inflation until set by hand
/** The rental loss that can be used against other income this year. */
export const lossAllowed = (i, magi) => (i.losses === "all" ? Infinity : Math.max(0, RULES.passive.allow - 0.5 * Math.max(0, magi - RULES.passive.from)));

/** i: percentages as typed (6.25), dollars, years. For every year 0..n: what each side would walk away with, after tax, if it all ended that year. */
export function run(i, n = i.years, st = {}) {
  const p = (k) => i[k] / 100, live = i.mode === "live", P = i.price, L = Math.max(0, P - i.down), extra = 1 + p("cont"), S = i.status;
  const from = Math.max(1, Math.min(2, n - Math.ceil((st.empty || 0) / 12) + 1)), gone = (y) => (y < from ? 0 : Math.min(1, Math.max(0, ((st.empty || 0) - 12 * (y - from)) / 12)));
  const close = P * p("closing"), fix = i.fixup * extra, cash0 = i.down + close + fix + (live ? i.moving : 0);
  const src = live && i.source === "exchange" ? "savings" : i.source, deferred = src === "exchange" ? Math.min(i.deferred, P) : 0;
  const inf = 1 + p("infl"), hg = 1 + homeOf(i) / 100, rg = 1 + rentUpOf(i) / 100, sp = p("sp"), div = Math.min(p("div"), Math.max(0, sp)), int = Math.min(p("bondInt"), Math.max(0, sp - div));
  const T = (y, up, w) => incomeTax(i, y, up, { other: i.other * up, ...w, ord: i.income * up + (w.ord || 0), ...(w.sOrd === undefined ? {} : { sOrd: i.income * up + w.sOrd }) }).all;
  // Both sides start from the same money. Whoever sells something taxed to get it pays that tax.
  const base0 = T(1, 1, {}), taxOn = (g) => T(1, 1, { pref: g, nii: g }) - base0;
  let a = { v: cash0, b: cash0 };
  if (src === "invest") { let v = cash0; for (let k = 0; k < SALE_ROUNDS; k++) v = cash0 + taxOn(v * p("gain")); a = { v, b: v * (1 - p("gain")) }; }
  if (src === "exchange") { const v = Math.max(0, cash0 - taxOn(deferred)); a = { v, b: v }; }
  const start = src === "invest" ? a.v : cash0, dep = live ? Math.min(i.rent * i.deposit, a.v) : 0; if (dep) { const k = 1 - dep / a.v; a = { v: a.v * k, b: a.b * k }; }
  const f = { v: 0, b: 0 }; let cash = 0; // the buyer's side pot
  const basis0 = Math.max(0, P + close + fix - deferred), build = live ? 0 : basis0 * (1 - p("land")), short = !live && i.seg === "on" ? build * p("segShare") : 0;
  let bal = L, rate = i.rate / 1200, months = Math.round(i.term * 12), val = P, dSl = 0, dSh = 0, sSh = 0, carry = 0, sCarry = 0, putIn = 0, improved = 0;
  const payFor = (b, r, m) => (b <= 0 ? 0 : r === 0 ? b / m : (b * r) / (1 - Math.pow(1 + r, -m))); let pay = payFor(bal, rate, months);
  const sum = { loan: 0, run: 0, rent: 0, tax: 0, buyPot: 0, altPot: 0, worst: 0 }, out = { buy: [], alt: [], gap: [], rows: [] }; let first = null;
  /** Everything sold at the end of year y. wa, wb: each side's tax return that year before the sale. */
  const mark = (y, up, wa, wb) => {
    const cost = val * p("sell"), net = val - cost, ga = Math.max(0, a.v - a.b), gf = Math.max(0, f.v - f.b);
    const altTax = T(Math.max(1, y), up, { ...wa, pref: (wa.pref || 0) + ga, nii: (wa.nii || 0) + ga }) - T(Math.max(1, y), up, wa);
    let w;
    if (live) { const g = Math.max(0, net - basis0 - improved - (y >= 2 ? RULES.exclusion[S] : 0)); w = { ...wb, pref: (wb.pref || 0) + g + gf, nii: (wb.nii || 0) + g + gf }; }
    else {
      // Fast write-offs come back as ordinary income, building depreciation at up to 25%, the rest is a long-term gain. Saved-up losses are released.
      const split = (sh) => { let g = net - (basis0 - dSl - sh); const loss = Math.min(0, g); g = Math.max(0, g); const s = Math.min(g, sh); g -= s; const r = Math.min(g, dSl); return { s, r, g: g - r, loss }; };
      const F = split(dSh), C = split(sSh), ord = F.s + F.loss - carry;
      w = { ...wb, ord: (wb.ord || 0) + ord, u: F.r, pref: (wb.pref || 0) + F.g + gf, nii: (wb.nii || 0) + (i.losses === "all" ? 0 : ord + F.r + F.g) + gf, sOrd: (wb.sOrd ?? wb.ord ?? 0) + C.s + C.loss - sCarry, sU: C.r, sPref: (wb.pref || 0) + C.g + gf };
    }
    const tax = T(Math.max(1, y), up, w) - T(Math.max(1, y), up, wb), pot = f.v + cash, buy = net - bal - tax + pot, alt = a.v - altTax + dep;
    out.buy.push(buy); out.alt.push(alt); out.gap.push(buy - alt);
    out.rows.push({ ...sum, putIn, val, cost, bal, tax_: tax, pot, altPotEnd: a.v + dep, altTax });
  };
  mark(0, 1, {}, {});
  for (let y = 1; y <= n; y++) {
    if (st.refi && y === 6 && bal > 0) { rate += st.refi / 1200; pay = payFor(bal, rate, Math.max(1, months - 60)); }
    const up = Math.pow(inf, y - 1), pmi = L > 0.8 * P + 0.5 && bal > 0.8 * P + 0.5 ? L * p("pmi") : 0, bal0 = bal; let mort = 0, paid = 0;
    for (let m = 0; m < 12 && bal > 0.005; m++) { const x = bal * rate, q = Math.min(pay, bal + x); mort += x; paid += q; bal = Math.max(0, bal + x - q); }
    // California taxes the purchase price, raised by at most 2% a year; elsewhere the bill follows the market.
    const assessed = i.state === "CA" ? Math.min(val, P * Math.pow(1 + Math.min(RULES.CA.assessGrow, Math.max(0, inf - 1)), y - 1)) : val;
    const ptax = assessed * p("ptax"), running = ptax + (P * p("ins") + i.hoa * 12 + P * (p("upkeep") + p("big")) * extra) * up + pmi + (st.repair && y === st.repairYear ? st.repair : 0);
    if (live) improved += P * p("big") * extra * up + (st.repair && y === st.repairYear ? st.repair : 0); // a new roof adds to what the home cost you
    const rent = i.rent * 12 * Math.pow(rg, y - 1), before = T(y, up, {}); let net, tax, got = 0, own;
    if (live) {
      own = { ptax, mort, bal: (bal0 + bal) / 2 }; got = rent + i.rins * 12 * up;
    } else {
      got = rent * (1 - gone(y)) * (1 - p("vacancy")) * (1 - p("mgmt"));
      const sl = Math.max(0, Math.min((build - short) / RULES.life, build - short - dSl)), later = (done, bonus) => (short > 0 ? (y === 1 && bonus > 0 ? short * bonus + (short * (1 - bonus)) / RULES.shortLife : Math.min(short - done, (short * (1 - bonus)) / RULES.shortLife)) : 0);
      const sh = later(dSh, p("bonus")), ss = later(sSh, i.state === "CA" ? 0 : p("bonus")); dSl += sl; dSh += sh; sSh += ss;
      const use = (t, saved, room) => { if (t > 0) { const k = Math.min(t, saved); return [t - k, saved - k]; } const k = Math.min(-t, room); return [-k, saved - t - k]; };
      let o, so; const magi = i.income * up;
      [o, carry] = use(got - running - mort - sl - sh, carry, lossAllowed(i, magi));
      [so, sCarry] = use(got - running - mort - sl - ss, sCarry, lossAllowed(i.state === "CA" ? { losses: "some" } : i, magi));
      own = { ord: o, sOrd: so, nii: i.losses === "all" ? 0 : o };
    }
    tax = T(y, up, own) - before; net = got - paid - running - tax;
    val *= hg; if (st.prices && y === 1) val *= 1 - st.prices;
    // Each side's investments grow; the year's tax on their dividends and interest comes out of them.
    const g = st.stocks && y === 1 ? -st.stocks : sp;
    const wa = { ord: a.v * int, pref: a.v * div, nii: a.v * (int + div) }, ta = T(y, up, wa) - before;
    const ci = f.v * int + cash * p("cashRet"), cd = f.v * div, wb = { ...own, ord: (own.ord || 0) + ci, pref: cd, nii: (own.nii || 0) + ci + cd, ...(own.sOrd === undefined ? {} : { sOrd: own.sOrd + ci }) }, tb = T(y, up, wb) - before - tax;
    const cut = f.v + cash > 0 ? f.v / (f.v + cash) : 1;
    a.b += a.v * (int + div) - ta; a.v = a.v * (1 + g) - ta;
    f.b += f.v * (int + div) - tb * cut; f.v = f.v * (1 + g) - tb * cut; cash = cash * (1 + p("cashRet")) - tb * (1 - cut);
    // Whichever side has money left over that year puts it to work; the other side spent it on housing.
    if (net < 0) { a.v -= net; a.b -= net; sum.altPot -= net; putIn -= net; sum.worst = Math.max(sum.worst, -net); }
    else { let left = net; sum.buyPot += net;
      if (!live && i.use === "loan" && bal > 0) { const q = Math.min(bal, left); bal -= q; left -= q; }
      if (!live && i.use === "cash") cash += left; else { f.v += left; f.b += left; } }
    sum.loan += paid; sum.run += running; sum.rent += got; sum.tax += tax;
    if (!first) first = { got, paid, running, tax, net, rent, ptax, pmi };
    mark(y, up, wa, wb);
  }
  return { ...out, first, start, cash0, loan: L, n };
}
export const gapAt = (i, st) => run(i, i.years, st).gap[i.years];
