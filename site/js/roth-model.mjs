// Should I convert to a Roth? Pure federal-tax math for a traditional-to-Roth conversion. No DOM, no network, no framework.
// Used by the free page (site/roth/) and, next, the Plus Tax tab's what-if, so the brackets, the pro-rata rule and the wording
// live here once. Federal tax only, standard deduction only, no credits. Information, not tax advice.

import { STATES, stateConversionTax } from "./state-tax-2026.mjs";

// Married filing separately (mfs): the state tables (state-tax-2026.mjs) have no column for it, so it uses the single column there, as head of household does.
// Tables: taxable-income upper limits with the rate (null = no limit); `ltcg` is where long-term gains stop paying 0%, then 15%.
export const TABLES = {
  "2026": {
    label: "2026", estimated: false,
    source: "IRS 2026 inflation adjustments (the figures the Tax tab and the retirement check use)",
    mfj: { std: 32_200, brackets: [[24_800, 0.10], [100_800, 0.12], [211_400, 0.22], [403_550, 0.24], [512_450, 0.32], [768_700, 0.35], [null, 0.37]], ltcg: [98_900, 613_700] },
    single: { std: 16_100, brackets: [[12_400, 0.10], [50_400, 0.12], [105_700, 0.22], [201_775, 0.24], [256_225, 0.32], [640_600, 0.35], [null, 0.37]], ltcg: [49_450, 545_500] },
    hoh: { std: 24_150, brackets: [[17_700, 0.10], [67_450, 0.12], [105_700, 0.22], [201_750, 0.24], [256_200, 0.32], [640_600, 0.35], [null, 0.37]], ltcg: [66_200, 579_600] },
    // Married filing separately: Rev. Proc. 2025-32 section 4.01 Table 4 (rate tables), 4.03 (capital gains) and 4.14 (standard deduction). Same edges as single up to 32%,
    // but the 35% band ends at 384,350 (single: 640,600) and the 15% gains band at 306,850 (single: 545,500): half of the married-joint amounts.
    mfs: { std: 16_100, brackets: [[12_400, 0.10], [50_400, 0.12], [105_700, 0.22], [201_775, 0.24], [256_225, 0.32], [384_350, 0.35], [null, 0.37]], ltcg: [49_450, 306_850] },
  },
  "2027": {
    label: "2027", estimated: false,
    source: "IRS Rev. Proc. 2026-35, released 2026-11-05 (sections 3.01 rate tables, 3.03 capital gains, 3.15 standard deduction)",
    mfj: { std: 33_200, brackets: [[25_600, 0.10], [104_050, 0.12], [218_250, 0.22], [416_650, 0.24], [529_100, 0.32], [793_650, 0.35], [null, 0.37]], ltcg: [102_100, 633_600] },
    single: { std: 16_600, brackets: [[12_800, 0.10], [52_025, 0.12], [109_125, 0.22], [208_325, 0.24], [264_550, 0.32], [661_375, 0.35], [null, 0.37]], ltcg: [51_050, 563_200] },
    hoh: { std: 24_925, brackets: [[18_250, 0.10], [69_650, 0.12], [109_100, 0.22], [208_300, 0.24], [264_550, 0.32], [661_350, 0.35], [null, 0.37]], ltcg: [68_350, 598_400] },
    // Married filing separately: Rev. Proc. 2026-35 section 3.01 Table 4 (rate tables), 3.03 (capital gains) and 3.15 (standard deduction). The 35% band ends at 396,825
    // (single: 661,375) and the 15% gains band at 316,800 (single: 563,200).
    mfs: { std: 16_600, brackets: [[12_800, 0.10], [52_025, 0.12], [109_125, 0.22], [208_325, 0.24], [264_550, 0.32], [396_825, 0.35], [null, 0.37]], ltcg: [51_050, 316_800] },
  },
};
export const STATUSES = [["mfj", "Married filing jointly"], ["single", "Single"], ["hoh", "Head of household"], ["mfs", "Married filing separately"]];
export const THIS_YEAR = "2026", NEXT_YEAR = "2027";

/** One year's table for a filing status, with the open top bracket as Infinity. */
export function tablesFor(year, status) {
  const t = TABLES[year][status];
  return { std: t.std, ord: t.brackets.map(([x, r]) => [x == null ? Infinity : x, r]), lt: t.ltcg };
}
const sliceBrackets = (table, base, amt) => {
  const out = []; let lo = 0;
  for (const [top, rate] of table) { const a = Math.max(base, lo), b = Math.min(base + amt, top); if (b - a > 0.5) out.push([rate, b - a]); lo = top; }
  return out;
};
const sliceGains = ([zero, fifteen], base, amt) => {
  const top = base + amt;
  return [[0, Math.min(top, zero) - base], [0.15, Math.min(top, fifteen) - Math.max(base, zero)], [0.20, top - Math.max(base, fifteen)]].filter((x) => x[1] > 0.5);
};
const taxOf = (slices) => slices.reduce((t, [r, x]) => t + r * x, 0);

/** Federal tax on `ordinary` income with `gains` (long-term gains and qualified dividends) stacked on top. The standard deduction comes
 * off ordinary income first; what is left of it comes off the gains. */
export function federalTax(t, ordinary, gains) {
  const o = Math.max(0, ordinary), g = Math.max(0, gains);
  const taxableOrd = Math.max(0, o - t.std), spare = Math.max(0, t.std - o), taxablePref = Math.max(0, g - spare);
  const oS = sliceBrackets(t.ord, 0, taxableOrd), lS = sliceGains(t.lt, taxableOrd, taxablePref);
  const zeroGains = (g - taxablePref) + lS.filter(([r]) => r === 0).reduce((a, [, v]) => a + v, 0);
  return { tax: taxOf(oS) + taxOf(lS), taxableOrd, taxablePref, oS, lS, zeroGains, rate: oS.length ? oS[oS.length - 1][0] : 0 };  // 0% while ordinary income is still inside the standard deduction
}

// ---- Pre-tax accounts and the pro-rata rule (Form 8606) ----
// kind: "ira" | "annuity" (an IRA annuity counts as an IRA) | "401k" (taxed in full when converted, outside the pro-rata pool).
const inIraPool = (a) => a.kind !== "401k";
/** Share of an IRA conversion that is taxable: 1 minus after-tax basis over all traditional IRA money. Basis never exceeds the pool. */
export function taxableShare(all, basis) {
  const pool = all.filter(inIraPool).reduce((t, a) => t + a.balance, 0);
  return pool > 0 ? 1 - Math.min(1, Math.max(0, basis || 0) / pool) : 1;
}
/** The taxed part of converting `amount` out of the `picked` accounts. */
export function taxedPart(amount, picked, all, basis) {
  const sum = picked.reduce((t, a) => t + a.balance, 0);
  if (sum <= 0 || amount <= 0) return 0;
  const ira = picked.filter(inIraPool).reduce((t, a) => t + a.balance, 0), share = taxableShare(all, basis);
  return amount * ((sum - ira) / sum + (ira / sum) * share);
}

/** The what-if for one year: tax without and with converting `amount` (of which `taxed` is taxed), federal plus state. State tax is a flat `state`
 * rate on the taxed part when `state` is above 0 (the "other / override" rate); otherwise, when `stateCode` names a state (see state-tax-2026.mjs),
 * its own brackets and deduction on other income + gains + the taxed part, and `stateDetail` says how. */
export function convert({ year, status, ordinary, gains = 0, amount, taxed = amount, state = 0, stateCode = "" }) {
  const t = tablesFor(year, status), without = federalTax(t, ordinary, gains), withC = federalTax(t, ordinary + taxed, gains);
  const extra = Math.max(0, withC.tax - without.tax);
  const gainsExtra = Math.max(0, taxOf(withC.lS) - taxOf(without.lS));  // the part of the extra tax that falls on the gains
  const useState = !(state > 0) && stateCode && STATES[stateCode];
  const stateDetail = useState ? stateConversionTax({ code: stateCode, status, other: ordinary, gains, taxed }) : null;
  const stateTax = stateDetail ? stateDetail.extra : Math.max(0, taxed) * Math.max(0, state);
  return { year, status, amount, taxed, without, with: withC, extra, stateTax, stateDetail, effective: amount > 0 ? (extra + stateTax) / amount : null,
    lostZero: Math.max(0, without.zeroGains - withC.zeroGains), gainsExtra, stack: { ordinary, conversion: taxed, gains }, tables: t };
}

// ---- Snap points: the amount that fills the standard deduction, the 10% bracket, and so on ----
/** Amounts (never past the edge they name), in order, only those above zero and below `max`. `taxedShare` is the taxed part of a conversion (1 = all of it). */
export function snapPoints({ year, status, ordinary, taxedShare = 1 }, max) {
  const t = tablesFor(year, status), out = [];
  const add = (key, label, grossTarget) => {
    const needed = grossTarget - ordinary;
    if (needed <= 0 || taxedShare <= 0) return;
    const amount = Math.floor(needed / taxedShare / 100 + 1e-9) * 100;
    if (amount > 0 && amount < max && !out.some((s) => Math.abs(s.amount - amount) < 100)) out.push({ key, label, amount });
  };
  add("std", "Tax-free", t.std);
  ["10%", "12%", "22%", "24%"].forEach((name, n) => add(`b${n}`, `Fills ${name}`, t.std + t.ord[n][0]));
  return out.sort((a, b) => a.amount - b.amount);
}

// ---- Drawing: one bar (other income, then the converted amount cut into its rates), as percentages, so any UI can render it ----
/** Where each step ends in gross income: the standard deduction, then the 10%, 12%, 22% and 24% tops. */
export function bracketMarks(year, status) {
  const t = tablesFor(year, status);
  return [{ rate: 0, gross: t.std }, ...t.ord.filter(([x]) => x < Infinity).slice(0, 4).map(([x, r]) => ({ rate: r, gross: t.std + x }))];
}
/** The width the bar spans: the next bracket edge above the stack. Pass the result for the largest amount (the "All" snap) to `barLayout` as
 * `max` and the bar's total width stays put while the amount moves; only the converted segment grows. */
export function barScale(r) {
  const marks = bracketMarks(r.year, r.status), s = r.stack, total = s.ordinary + s.conversion;  // the bar does not draw gains
  const above = marks.find((m) => m.gross >= total * 1.04);
  return above ? above.gross : Math.max(total * 1.05, marks[marks.length - 1].gross);
}
/** The converted amount as pieces, one per rate it pays, in gross income from `ordinary` up to `ordinary + conversion`. Every bracket edge it crosses ends a piece:
 * the standard deduction first (0%), then 10%, 12%, 22% and so on. `step` is the rate's place in the table (0 = the standard deduction), so a colour can climb with it. */
export function conversionPieces({ year, status, ordinary, conversion }) {
  const t = tablesFor(year, status), o = Math.max(0, ordinary), c = o + Math.max(0, conversion);
  const steps = [{ rate: 0, top: t.std }, ...t.ord.map(([x, r]) => ({ rate: r, top: x === Infinity ? Infinity : t.std + x }))];
  const out = []; let lo = 0;
  steps.forEach((e, step) => { const a = Math.max(o, lo), b = Math.min(c, e.top); if (b - a > 0.5) out.push({ rate: e.rate, step, from: a, to: b, edge: e.top }); lo = e.top; });
  return out;
}
/** A piece narrower than this share of the bar's scale drops the rate written inside it; the key still names it. */
export const PIECE_LABEL_MIN = 9;
/** The one tax-this-year bar, as percentages of one axis (`scale`, or the bar's own width when it is wider): the household's income from left to right.
 * "Other income" first, then the converted amount cut at each bracket edge it crosses, each piece with its rate. `edges` are those cuts, `key` has one
 * entry per piece actually drawn (and "Other income" when there is some). */
export function barLayout(r, scale) {
  const s = r.stack, max = Math.max(scale ?? 0, barScale(r)), P = (x) => Math.min(100, Math.max(0, (x / max) * 100));
  const o = s.ordinary, c = o + s.conversion, pieces = conversionPieces({ year: r.year, status: r.status, ordinary: o, conversion: s.conversion });
  const rateText = (p) => `${Math.round(p.rate * 100)}%`;
  // No gains segment: gains are taxed at their own rates and only confuse the bar. When the conversion raises the tax on them, `gainsLine` says so.
  const segments = [];
  if (o > 0) segments.push({ key: "other", label: "Other income", left: 0, width: P(o) });
  for (const p of pieces) { const left = P(p.from), width = P(p.to) - left; segments.push({ key: `rate-${rateText(p)}`, label: rateText(p), rate: p.rate, step: p.step, left, width, showLabel: width >= PIECE_LABEL_MIN }); }
  const edges = pieces.slice(0, -1).map((p) => ({ rate: p.rate, step: p.step, gross: p.edge, left: P(p.edge) }));
  const key = [...(o > 0 ? [{ key: "other", label: "Other income" }] : []), ...pieces.map((p) => ({ key: `rate-${rateText(p)}`, step: p.step, rate: p.rate, label: p.step === 0 ? "0% (standard deduction)" : rateText(p) }))];
  const parts = pieces.map((p) => `${money(p.to - p.from)} at ${rateText(p)}`);
  const alt = `${r.year}. Income bar: ${o > 0 ? `${money(o)} of other income` : "no other income"}${s.conversion > 0.5 ? `, then ${money(s.conversion)} of taxed conversion: ${parts.join(", ")}.` : "; nothing converted."}`;
  return { year: r.year, segments, edges, key, alt, total: c };
}

// ---- Convert or keep? After-tax value at the day you withdraw ----
/** The long-term gains rate that goes with a tax rate at withdrawal: 0% at 12% or less, 15% up to 35%, 20% at 37%. (Rates between the brackets
 * round to the one above, so 13% to 35% count as 15%.) */
/** The tax rate at withdrawal shown as the example, and used until the user types one. */
export const EXAMPLE_WITHDRAW_RATE = 0.22;
export const gainsRateFor = (rate) => (rate <= 0.12 + 1e-9 ? 0 : rate < 0.37 - 1e-9 ? 0.15 : 0.20);
/** Converting `amount` now (of which `taxed` is taxed, costing `tax`) against keeping it in the traditional IRA, `years` out at `growth` a year.
 * Keep: the Traditional IRA grows and the withdrawal is taxed at `withdrawRate` (the untaxed, after-tax-money part of the amount is not). With
 * `fromOutside` the tax money stays invested in a taxable account instead, and its growth is taxed at the gains rate that goes with
 * `withdrawRate` (`gainsRateFor`; pass `gainsRate` to override). Convert: the Roth grows tax-free, from `amount`, or from `amount - tax` when
 * the tax is paid out of the conversion. `better` is "convert" or "keep"; `breakEven` is the withdrawal rate at which the two end level
 * (null when there is nothing to compare). */
export function convertOrKeep({ amount, taxed = amount, tax, years = 20, growth = 0.06, withdrawRate, fromOutside = true, gainsRate }) {
  const f = Math.pow(1 + growth, Math.max(0, years));
  const fv = amount * f, fvTaxable = Math.max(0, fv - (amount - taxed));  // growth is taxable; only the after-tax money itself is not
  const sideAt = (g) => (fromOutside ? tax * f - g * tax * Math.max(0, f - 1) : 0);  // outside savings after tax on positive gains, without assuming loss relief
  const gr = gainsRate ?? gainsRateFor(withdrawRate), side = sideAt(gr);
  const convertValue = fromOutside ? fv : (amount - tax) * f;
  const keepIra = fv - withdrawRate * fvTaxable, keepValue = keepIra + side;
  const diff = convertValue - keepValue;
  // keep ends lower as the rate rises (also across the 12% and 37% steps), so the rate where the two meet is found by halving
  const gap = (w) => fv - w * fvTaxable + sideAt(gainsRate ?? gainsRateFor(w)) - convertValue;
  let breakEven = null;
  if (fvTaxable > 0 && amount > 0) {
    if (gap(0) < 0) breakEven = gap(0) / fvTaxable; else if (gap(1) > 0) breakEven = 1 + gap(1) / fvTaxable;
    else { let lo = 0, hi = 1; for (let i = 0; i < 60; i++) { const mid = (lo + hi) / 2; if (gap(mid) > 0) lo = mid; else hi = mid; } breakEven = (lo + hi) / 2; }
  }
  return { amount, tax, years, growth, withdrawRate, fromOutside, gainsRate: gr, convertValue, keepValue, keepIra, keepSavings: side, diff, better: diff >= 0 ? "convert" : "keep", breakEven };
}
/** The verdict, split so the page can mark the key phrase: { key, rest }. `year` (the year you withdraw) is optional. */
export function verdictParts(c, year) {
  const when = ` after tax ${year ? `by ${year}` : "at withdrawal"}.`;
  if (Math.abs(c.diff) < 1) return { key: "Converting and keeping leave you about the same", rest: when };
  return { key: `${c.better === "convert" ? "Converting" : "Keeping it"} leaves you about ${money(Math.abs(c.diff))} more`, rest: when };
}
export function verdict(c, year) { const p = verdictParts(c, year); return p.key + p.rest; }
export const WITHDRAW_TIP = "Your rate later is often higher than you'd expect. Required withdrawals from your traditional IRA start at 73 (75 if born in 1960 or later), Social Security becomes partly taxable, and a surviving spouse files as single, with narrower brackets. It's lower if your retirement income will be well below today's.";
/** The (i) text for an income field; it depends on the filing status. */
export const incomeTip = (status) => status === "mfj"
  ? "Both spouses' income added together: wages, pensions, interest and the taxable part of Social Security. Leave out the conversion; the tool adds it."
  : status === "mfs" ? "Your own income: wages, pensions, interest and the taxable part of Social Security. Leave out the conversion; the tool adds it."
  : "Your income: wages, pensions, interest and the taxable part of Social Security. Leave out the conversion; the tool adds it.";
/** The (i) text on the orange legend item; `gainsRate` is the rate the model used (0, 0.15 or 0.20). */
export const savingsTip = (gainsRate) => `Includes the savings you kept by not paying the tax now. If you don't convert, the money you'd have paid in tax stays in your savings, invested. It grows at the same yearly rate, and when you sell, the growth is taxed as a long-term capital gain: ${Math.round(gainsRate * 100)}% here, the gains rate that goes with your tax rate when you withdraw.`;
export const PAY_TIP = "Yes: you pay the conversion's tax from cash outside the Traditional IRA, so the whole amount reaches the Roth. No: the tax is held back from the conversion, so less reaches the Roth, and if you're under 59½ that part can add a 10% penalty.";
export const GAINS_TIP = "Long-term capital gains and qualified dividends you expect each year, in dollars, as on your last tax return.";
export const BASIS_TIP = "Money you put into a Traditional IRA without deducting it, from Form 8606. Leave at $0 if you always deducted.";
export const K401_TIP = "Pre-tax money in old 401(k)s you could also convert, after rolling it into a Traditional IRA or inside the plan.";
export const STATE_TIP = "Your state's income tax rate on the conversion. Use 0% if your state has none or doesn't tax conversions.";
export const YEARS_TIP = "Years until you'd start taking this money out.";
export const GROWTH_TIP = "The yearly return you expect on this money, before tax.";

/** The money over the years for the line chart: the Roth (convert) and the traditional IRA plus any savings kept (keep), both before tax, from
 * today to the year you withdraw. At the end keep steps down to its after-tax value (`keepEnd`, the same figure as the bars and the verdict). */
export function lineSeries(c) {
  const n = Math.max(0, c.years), ts = [];
  for (let t = 0; t < n; t++) ts.push(t);
  ts.push(n);
  const grow = (t) => Math.pow(1 + c.growth, t);
  const convertStart = c.fromOutside ? c.amount : c.amount - c.tax;
  const points = ts.map((t) => ({ t, convert: convertStart * grow(t), keep: c.amount * grow(t) + (c.fromOutside ? c.tax * grow(t) : 0) }));
  const last = points[points.length - 1];
  const paid = c.fromOutside ? `${money(c.tax)} from savings` : `${money(c.tax)} held back from the conversion`;
  const alt = `${breakEvenLine(c) || "Your money, converted or kept"} Over ${Math.round(n)} years at ${(c.growth * 100).toFixed(1).replace(/\.0$/, "")}% a year. Convert: taxed when you convert, ${paid}; the Roth grows from ${money(points[0].convert)} to ${money(c.convertValue)}. `
    + `Keep: the Traditional IRA plus savings kept starts at ${money(points[0].keep)} and grows to ${money(last.keep)}, then drops to ${money(c.keepValue)} after tax when you withdraw.`;
  return { points, paid, convertEnd: c.convertValue, keepBeforeTax: last.keep, keepEnd: c.keepValue, alt };
}
export function breakEvenLine(c) {
  if (c.breakEven == null || c.breakEven < 0) return "";
  return `Converting wins if your tax rate when you withdraw is above about ${pct1(c.breakEven)}.`;
}

/** Everything the line chart draws, for the page and for the shared image alike (one rendering, `moneyLine`). With `hide`, no dollar amounts:
 * ends and ticks are multiples of the amount converted, and the tax is a share of it. */
export function chartSpec(c, thisYear, endYear, { hide = false } = {}) {
  const l = lineSeries(c), p0 = l.points[0], pts = (k) => l.points.map((p) => ({ x: p.t, y: p[k] }));
  const mult = (v) => `${(v / Math.max(1, c.amount)).toFixed(1).replace(/\.0$/, "")}×`;
  const txt = (v) => (hide ? mult(v) : money(v));
  const paid = hide ? `${pct1(c.tax / Math.max(1, c.amount))} of the amount from savings` : l.paid;
  const alt = hide ? `${breakEvenLine(c) || "Your money, converted or kept"} Over ${Math.round(c.years)} years at ${(c.growth * 100).toFixed(1).replace(/\.0$/, "")}% a year, the Roth ends at ${mult(c.convertValue)} the amount converted and the Traditional IRA plus savings kept at ${mult(c.keepValue)}, after tax.` : l.alt;
  return { alt, xLabels: [thisYear, String(endYear)], tickFmt: hide ? (v) => (v === 0 ? "0×" : mult(v)) : null,
    lines: [{ cls: "convert", points: pts("convert"), end: { y: l.convertEnd, text: txt(l.convertEnd) } }, { cls: "keep", points: pts("keep"), end: { y: l.keepEnd, text: txt(l.keepEnd) } }],
    step: { from: "keep", fromY: l.keepBeforeTax, toY: l.keepEnd, label: "Taxed when you withdraw" },
    start: { cls: "convert", label: "Taxed when you convert", fromY: c.fromOutside ? null : c.amount, toY: p0.convert, lowY: Math.min(p0.convert, p0.keep), highY: Math.max(p0.convert, p0.keep) } };
}
/** The words on the shared image: headline (key phrase marked), three facts (each a value with an optional small line under it), the break-even
 * sentence and one assumptions line. With `hide` (the default on the page) there are no dollars: the gap and the tax are shares of the amount converted. */
export function shareText({ keep, status, income, year, hide = true }) {
  const amt = Math.max(1, keep.amount), share = Math.round((Math.abs(keep.diff) / amt) * 100);
  const when = ` after tax by ${year}.`;
  const head = !hide ? verdictParts(keep, year)
    : (share < 1 || Math.abs(keep.diff) < 1) ? { key: "Converting and keeping leave you about the same", rest: when }
      : { key: `${keep.better === "convert" ? "Converting" : "Keeping it"} leaves you about ${share}% more`, rest: when };
  const taxPct = pct1(keep.tax / amt);
  const facts = [{ label: "Tax now", value: hide ? taxPct : money(keep.tax), sub: hide ? "" : `${taxPct} of the amount` },
    { label: "Tax later", value: pct1(keep.withdrawRate).replace(/\.0%$/, "%"), sub: "if kept in the Traditional IRA" }, { label: "Years", value: String(Math.round(keep.years)), sub: "" }];
  const breakEven = keep.breakEven == null || keep.breakEven < 0 ? "" : `Converting wins whenever the tax later is above about ${pct1(keep.breakEven)}.`;
  const g = `${(keep.growth * 100).toFixed(1).replace(/\.0$/, "")}% growth`, w = `${pct1(keep.withdrawRate).replace(/\.0%$/, "%")} tax rate at withdrawal`, o = `tax paid from savings: ${keep.fromOutside ? "yes" : "no"}`;
  const assumptions = hide ? `${status}. ${g}, ${w}, ${o}. Percentages are of the amount converted.`
    : `${status}, income ${money(income)}, converting ${money(keep.amount)}, ${g}, ${w}, ${o}.`;
  return { head, facts, breakEven, assumptions };
}

// ---- Words ----
export const money = (x) => (x < 0 ? "-" : "") + "$" + Math.round(Math.abs(x)).toLocaleString("en-US");
const pctWhole = (x) => `${Math.round(x * 100)}%`;
const pct1 = (x) => `${(x * 100).toFixed(1)}%`;
/** The answer in one sentence, split so the page can mark the key figure: { key, rest }. */
export function headlineParts(r) {
  if (!(r.amount > 0)) return { key: "", rest: "Pick an amount to convert to see the tax it adds." };
  if (r.extra < 1) return { key: "$0 in extra federal tax", rest: ` to convert ${money(r.amount)} in ${r.year}.` };
  return { key: `${money(r.extra)} in extra federal tax`, rest: ` to convert ${money(r.amount)} in ${r.year}: ${pct1(r.extra / r.amount)} of the amount.` };
}
/** The answer as plain text. */
export function headline(r) { const p = headlineParts(r); return p.key + p.rest; }
/** The one line under the bar: what the last converted dollar pays. */
export function line(a, b) {
  if (!(a.amount > 0)) return "";
  return b ? `The last dollar you convert is taxed at ${pctWhole(a.with.rate)} in ${a.year} and ${pctWhole(b.with.rate)} in ${b.year}.` : `The last dollar you convert is taxed at ${pctWhole(a.with.rate)}.`;
}
/** Under the last-dollar line, only when the conversion raises the tax on gains: X is the extra tax on the gains (`gainsExtra`), Y what leaves the 0% rate (`lostZero`). */
export function gainsLine(r) {
  if (!(r.amount > 0) || !(r.lostZero >= 1)) return "";
  return `This includes ${money(r.gainsExtra)} more tax on your gains: the conversion pushes ${money(r.lostZero)} of them out of the 0% rate.`;
}
/** This year against next year: the same amount at each year's income and tables. Under $100 apart is "about the same". */
export function compare(a, b) {
  if (!(a.amount > 0)) return "";
  const d = b.extra - a.extra;
  if (Math.abs(d) < 100) return `Converting in ${a.year} or ${b.year} costs about the same.`;
  return d > 0 ? `Converting in ${a.year} costs about ${money(d)} less than in ${b.year}.` : `Waiting until ${b.year} would cost about ${money(-d)} less.`;
}
export const CHECKLIST = [
  "The conversion has to be done by December 31 to count for this year.",
  "It cannot be undone.",
  "One year at a time: many people convert a slice each year, up to the top of a bracket (often 12% or 22%), over several years. Run this once for each year's slice.",
  "Under 59½: tax paid out of the Traditional IRA counts as a withdrawal and usually adds a 10% penalty. Pay the tax from savings if you can.",
  "Five-year rule: each conversion starts its own five-year clock. Take converted money out before then, while under 59½, and you owe the 10% penalty.",
  "Heirs: a Roth passes to heirs tax-free. A Traditional IRA is taxed as they withdraw it, usually within 10 years.",
  "Required withdrawals: a Traditional IRA must pay out each year from 73 (75 if born in 1960 or later). A Roth doesn't, while you're alive.",
  "File Form 8606 with the return, especially if you have after-tax money in a Traditional IRA.",
  "Check the numbers with a CPA before you convert.",
];
/** The "More considerations" list: things this tool does not count. */
export const CONSIDER = [
  "Medicare premiums: if you're 63 or older, a conversion can raise your Medicare premiums two years later (IRMAA).",
  "Health insurance subsidies: if you buy coverage on the ACA marketplace, the extra income can shrink or end your premium tax credit.",
  "Social Security: if you get benefits, the extra income can make up to 85% of them taxable, which raises the real cost of converting.",
  "Age 65 or older: you get a larger standard deduction and, through 2028, an extra senior deduction of up to $6,000 each. This tool doesn't count them yet.",
  "Investment income tax: above $200,000 of income ($250,000 married), a conversion can push investment income into the 3.8% net investment income tax.",
];
export const METHOD = [
  "Federal tax only, from the filing status and incomes typed in, the standard deduction and the IRS tables for each year. No credits, itemized deductions or the 3.8% surtax. State tax is one flat rate on the taxed part of the conversion. An estimate, not your tax bill.",
  "The conversion is added to ordinary income and fills the brackets from the bottom. Long-term gains and qualified dividends sit on top and pay 0%, 15% or 20% by the band they land in.",
  "After-tax money in Traditional IRAs (Form 8606) makes part of a Traditional IRA conversion tax-free by the pro-rata rule: after-tax money divided by all your traditional, SEP and SIMPLE IRA balances. A 401(k) conversion is taxed in full.",
  "Old 401(k)s: you can usually convert one by rolling it into a Traditional IRA first, or inside the plan to a Roth 401(k). The tax on the converted amount works the same way.",
  "Backdoor Roth: putting money you didn't deduct into a Traditional IRA, then converting it. Enter that money under After-tax money. If you also hold pre-tax Traditional IRA money, the IRS taxes each conversion in proportion to all your traditional, SEP and SIMPLE IRA balances on December 31 (the pro-rata rule). 401(k)s don't count in that proportion, and this tool does the same.",
  "Convert or keep: both choices grow at the same yearly rate until you withdraw. Kept money is taxed at your withdrawal rate; converted money comes out tax-free. If you pay the tax from savings, the keep choice holds onto that cash instead. It stays invested, and we tax its growth at the long-term gains rate that goes with your tax rate when you withdraw: 0%, 15% or 20%.",
  "Next year: the same amount, converted at next year's income and tables. It compares the tax on the conversion only, not anything else that differs between the years.",
  "Tax tables cover 2026 and 2027 only.",
];
export const DISCLAIMER = "Information, not tax advice. Nothing is converted, stored or sent anywhere.";
