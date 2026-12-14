// Should I convert to a Roth? Pure federal-tax math for a traditional-to-Roth conversion. No DOM, no network, no framework.
// Used by the free page (site/roth/) and, next, the Plus Tax tab's what-if, so the brackets, the pro-rata rule and the wording
// live here once. Federal tax only, standard deduction only, no credits. Information, not tax advice.

import { STATES, stateConversionTax } from "./state-tax-2026.mjs";

// Tables: taxable-income upper limits with the rate (null = no limit); `ltcg` is where long-term gains stop paying 0%, then 15%.
export const TABLES = {
  "2026": {
    label: "2026", estimated: false,
    source: "IRS 2026 inflation adjustments (the figures the Tax tab and the retirement check use)",
    mfj: { std: 32_200, brackets: [[24_800, 0.10], [100_800, 0.12], [211_400, 0.22], [403_550, 0.24], [512_450, 0.32], [768_700, 0.35], [null, 0.37]], ltcg: [98_900, 613_700] },
    single: { std: 16_100, brackets: [[12_400, 0.10], [50_400, 0.12], [105_700, 0.22], [201_775, 0.24], [256_225, 0.32], [640_600, 0.35], [null, 0.37]], ltcg: [49_450, 545_500] },
    hoh: { std: 24_150, brackets: [[17_700, 0.10], [67_450, 0.12], [105_700, 0.22], [201_750, 0.24], [256_200, 0.32], [640_600, 0.35], [null, 0.37]], ltcg: [66_200, 579_600] },
  },
  "2027": {
    label: "2027", estimated: false,
    source: "IRS Rev. Proc. 2026-35, released 2026-11-05 (sections 3.01 rate tables, 3.03 capital gains, 3.15 standard deduction)",
    mfj: { std: 33_200, brackets: [[25_600, 0.10], [104_050, 0.12], [218_250, 0.22], [416_650, 0.24], [529_100, 0.32], [793_650, 0.35], [null, 0.37]], ltcg: [102_100, 633_600] },
    single: { std: 16_600, brackets: [[12_800, 0.10], [52_025, 0.12], [109_125, 0.22], [208_325, 0.24], [264_550, 0.32], [661_375, 0.35], [null, 0.37]], ltcg: [51_050, 563_200] },
    hoh: { std: 24_925, brackets: [[18_250, 0.10], [69_650, 0.12], [109_100, 0.22], [208_300, 0.24], [264_550, 0.32], [661_350, 0.35], [null, 0.37]], ltcg: [68_350, 598_400] },
  },
};
export const STATUSES = [["mfj", "Married filing jointly"], ["single", "Single"], ["hoh", "Head of household"]];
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
  const useState = !(state > 0) && stateCode && STATES[stateCode];
  const stateDetail = useState ? stateConversionTax({ code: stateCode, status, other: ordinary, gains, taxed }) : null;
  const stateTax = stateDetail ? stateDetail.extra : Math.max(0, taxed) * Math.max(0, state);
  return { year, status, amount, taxed, without, with: withC, extra, stateTax, stateDetail, effective: amount > 0 ? (extra + stateTax) / amount : null,
    lostZero: Math.max(0, without.zeroGains - withC.zeroGains), stack: { ordinary, conversion: taxed, gains }, tables: t };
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

// ---- Drawing: one bar (the income stack) over its bracket zones, as percentages, so any UI can render it ----
/** Where each step ends in gross income: the standard deduction, then the 10%, 12%, 22% and 24% tops. */
export function bracketMarks(year, status) {
  const t = tablesFor(year, status);
  return [{ rate: 0, gross: t.std }, ...t.ord.filter(([x]) => x < Infinity).slice(0, 4).map(([x, r]) => ({ rate: r, gross: t.std + x }))];
}
export function barLayout(r) {
  const marks = bracketMarks(r.year, r.status), s = r.stack, total = s.ordinary + s.conversion + s.gains;
  const above = marks.find((m) => m.gross >= total * 1.04), max = above ? above.gross : Math.max(total * 1.05, marks[marks.length - 1].gross);
  const P = (x) => Math.min(100, Math.max(0, (x / max) * 100));
  const o = s.ordinary, c = o + s.conversion, g = c + s.gains;
  const seg = (key, label, a, b) => (b > a ? { key, label, left: P(a), width: P(b) - P(a) } : null);
  const zones = [{ x0: 0, x1: marks[0].gross, label: "Standard deduction", rate: 0 }, ...marks.slice(1).map((m, n) => ({ x0: marks[n].gross, x1: m.gross, label: `${Math.round(m.rate * 100)}% bracket`, rate: m.rate }))]
    .filter((z) => z.x0 < max).map((z) => ({ ...z, left: P(z.x0), width: P(Math.min(z.x1, max)) - P(z.x0) }));
  const alt = `${r.year}. Income stack: ${money(s.ordinary)} of other income, ${money(s.conversion)} of taxed conversion, ${money(s.gains)} of long-term gains and dividends. Zones: standard deduction to ${money(marks[0].gross)}, then ${marks.slice(1).map((m) => `${Math.round(m.rate * 100)}% to ${money(m.gross)}`).join(", ")}.`;
  return { year: r.year, segments: [seg("other", "Other income", 0, o), seg("converted", "Converted", o, c), seg("gains", "Long-term gains, dividends", c, g)].filter(Boolean), zones, alt };
}

// ---- Convert or keep? After-tax value at the day you withdraw ----
/** Converting `amount` now (of which `taxed` is taxed, costing `tax`) against keeping it in the traditional IRA, `years` out at `growth` a year.
 * Keep: the IRA grows and the withdrawal is taxed at `withdrawRate` (the untaxed, after-tax-money part of the amount is not). With `fromOutside`
 * the tax money stays invested in a taxable account instead, and its growth is taxed at `gainsRate` at the end.
 * Convert: the Roth grows tax-free, from `amount`, or from `amount - tax` when the tax is paid out of the conversion.
 * `better` is "convert" or "keep"; `breakEven` is the withdrawal rate at which the two end level (null when there is nothing to compare). */
export function convertOrKeep({ amount, taxed = amount, tax, years = 20, growth = 0.06, withdrawRate, fromOutside = true, gainsRate = 0.15 }) {
  const f = Math.pow(1 + growth, Math.max(0, years));
  const fv = amount * f, fvTaxable = Math.max(0, fv - (amount - taxed));  // growth is taxable; only the after-tax money itself is not
  const side = fromOutside ? tax * f - gainsRate * tax * (f - 1) : 0;         // the tax money, invested outside, after tax on its growth
  const convertValue = fromOutside ? fv : (amount - tax) * f;
  const keepValue = fv - withdrawRate * fvTaxable + side;
  const diff = convertValue - keepValue;
  const breakEven = fvTaxable > 0 && amount > 0 ? (fv + side - convertValue) / fvTaxable : null;
  return { years, growth, withdrawRate, fromOutside, convertValue, keepValue, diff, better: diff >= 0 ? "convert" : "keep", breakEven };
}
/** The verdict line, and the break-even line. */
export function verdict(c) {
  if (Math.abs(c.diff) < 1) return "Converting and keeping leave you about the same after tax at withdrawal.";
  return `${c.better === "convert" ? "Converting" : "Keeping it"} leaves you about ${money(Math.abs(c.diff))} more after tax at withdrawal.`;
}
export function breakEvenLine(c) {
  if (c.breakEven == null || c.breakEven < 0) return "";
  return `Converting wins if your tax rate when you withdraw is above about ${pct1(c.breakEven)}.`;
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
/** The one line under the bar: what the last converted dollar pays, and gains pushed out of the 0% rate. */
export function line(a, b) {
  if (!(a.amount > 0)) return "";
  const rates = b ? `The last dollar you convert is taxed at ${pctWhole(a.with.rate)} in ${a.year} and ${pctWhole(b.with.rate)} in ${b.year}.` : `The last dollar you convert is taxed at ${pctWhole(a.with.rate)}.`;
  const lost = [a, ...(b ? [b] : [])].filter((r) => r.lostZero >= 1).map((r) => `${money(r.lostZero)} of ${r.year} gains`);
  return lost.length ? `${rates} It also moves ${lost.join(" and ")} out of the 0% rate.` : rates;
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
  "Each conversion starts its own 5-year clock before the converted money can come out penalty-free if you are under 59½.",
  "Pay the tax from cash outside the IRA. Paying it out of the conversion shrinks what reaches the Roth and can bring a 10% penalty under 59½.",
  "A larger income can raise Medicare premiums (IRMAA, two years later) and cut ACA health-insurance subsidies.",
  "File Form 8606 with the return, especially if you have after-tax money in an IRA.",
  "Check the numbers with a CPA before you convert.",
];
export const METHOD = [
  "Federal tax only, from the filing status and incomes typed in, the standard deduction and the IRS tables for each year. No credits, itemized deductions or the 3.8% surtax. State tax is one flat rate on the taxed part of the conversion. An estimate, not your tax bill.",
  "The conversion is added to ordinary income and fills the brackets from the bottom. Long-term gains and qualified dividends sit on top and pay 0%, 15% or 20% by the band they land in.",
  "After-tax money in IRAs (Form 8606) makes part of an IRA conversion tax-free by the pro-rata rule: after-tax money divided by all your traditional, SEP and SIMPLE IRA balances. A 401(k) conversion is taxed in full.",
  "Old 401(k)s count in the balance. You can usually roll an old 401(k) into an IRA first, or convert inside the plan to a Roth 401(k); the tax works the same way.",
  "Backdoor Roth: putting money you didn't deduct into a traditional IRA, then converting it. Enter that money under After-tax money. If you also hold pre-tax IRA money, the IRS taxes each conversion in proportion (the pro-rata rule), and this tool does the same.",
  "Convert or keep: both choices grow at the same yearly rate until you withdraw. Kept money is taxed at your withdrawal rate; converted money comes out tax-free. If you pay the tax from savings, the keep side holds onto that cash instead, invested, with its growth taxed at 15%.",
  "Next year: the same amount, converted at next year's income and tables. It compares the tax on the conversion only, not anything else that differs between the years.",
];
export const DISCLAIMER = "Information, not tax advice. Nothing is converted, stored or sent anywhere.";
