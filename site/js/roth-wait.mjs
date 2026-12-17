// Should I wait for a lower-income year? The Roth check's third choice, beside converting now and keeping the Traditional IRA. Pure math and words: no DOM.
// Website only for now (issue 941). The shared engine, roth-model.mjs, is also inside the installed app and stays as it is.
import { NEXT_YEAR, THIS_YEAR, convert, convertOrKeep, gainsRateFor, money, METHOD, chartSpec, shareText } from "./roth-model.mjs";

/** After the last published tables, brackets are assumed to rise this much a year. Income for the later year is typed in today's dollars. */
export const BRACKET_GROWTH = 0.025;
const NOW = Number(THIS_YEAR), LAST = Number(NEXT_YEAR);
const pct = (x) => `${(x * 100).toFixed(1).replace(/\.0$/, "")}%`;

/** Converting the same money in a later `year`: by then it has grown, so the tax falls on the grown amount. After-tax IRA money does not grow.
 * `convert` runs on the last published tables in that table's dollars; `scale` turns its result into that year's dollars. */
export function convertLater({ year, status, income, gains = 0, amount, taxed = amount, state = 0, growth }) {
  const k = year - NOW, scale = Math.pow(1 + BRACKET_GROWTH, Math.max(0, year - LAST)), grown = amount * Math.pow(1 + growth, k), grownTaxed = Math.max(0, grown - (amount - taxed));
  const base = convert({ year: String(Math.min(year, LAST)), status, ordinary: income, gains, amount: grown / scale, taxed: grownTaxed / scale, state });
  return { year, k, scale, base, amount: grown, taxed: grownTaxed, tax: (base.extra + base.stateTax) * scale, effective: base.effective };
}

/** What each choice leaves after tax in the year you withdraw. `now` and `keep` are `convertOrKeep`'s own figures; `wait` is measured the same way: the cash that
 * would have paid today's tax stays invested until the later year, pays that year's tax, and any left over (or short) runs on to the end. */
export function threeWay({ amount, taxed = amount, tax, later, years, growth, withdrawRate, fromOutside = true }) {
  const two = convertOrKeep({ amount, taxed, tax, years, growth, withdrawRate, fromOutside });
  const g = gainsRateFor(withdrawRate), rest = Math.pow(1 + growth, Math.max(0, years - later.k)), end = later.amount * rest;
  let waitValue, waitStart, left = 0;
  if (fromOutside) {
    const pot = tax * Math.pow(1 + growth, later.k), gainShare = pot > 0 ? 1 - tax / pot : 0;
    const sold = later.tax / (1 - g * gainShare), basisLeft = pot > 0 ? tax * (1 - sold / pot) : 0;
    if (sold <= pot) { left = pot - sold; const f = left * rest; waitValue = end + f - g * Math.max(0, f - basisLeft); }
    else { const short = later.tax - pot * (1 - g * gainShare); left = -short; waitValue = end - short * (rest - g * (rest - 1)); }
    waitStart = later.amount + left;
  } else { waitStart = later.amount - later.tax; waitValue = waitStart * rest; }
  return { ...two, two, later, waitValue, waitStart, values: { now: two.convertValue, wait: waitValue, keep: two.keepValue } };
}

/** Differences under 1% of the amount converted are noise in an estimate like this one. */
const close = (c, d) => Math.abs(d) < Math.max(1, c.amount * 0.01);
const NAMES = { now: ["Converting now", "converting now"], keep: ["Keeping it", "keeping it"] };
const nameOf = (c, k, i) => (k === "wait" ? [`Waiting until ${c.later.year}`, `waiting until ${c.later.year}`][i] : NAMES[k][i]);
/** The choices, best first. */
export const ranked = (c) => Object.entries(c.values).map(([key, value]) => ({ key, value })).sort((a, b) => b.value - a.value);
/** The verdict, { key, rest }: the best choice against the next best. With `hide`, a share of the amount instead of dollars. */
export function threeWayVerdict(c, endYear, { hide = false } = {}) {
  const [a, b, last] = ranked(c), d = a.value - b.value, when = `, after tax by ${endYear}.`;
  if (close(c, a.value - last.value)) return { key: "All three choices leave you about the same", rest: when };
  if (close(c, d)) return { key: `${nameOf(c, a.key, 0)} and ${nameOf(c, b.key, 1)} leave you about the same`, rest: when };
  return { key: `${nameOf(c, a.key, 0)} leaves you about ${hide ? `${Math.round((d / c.amount) * 100)}%` : money(d)} more`, rest: ` than ${nameOf(c, b.key, 1)}${when}` };
}

/** The line under this year's tax: what the same money would cost to convert in the later year, and why the amount is different. */
export function laterLine(c) {
  const l = c.later;
  return `In ${l.year} it would cost about ${money(l.tax)}, or ${pct(l.effective ?? 0)}. The ${money(c.amount)} would have grown to about ${money(l.amount)} by then.`;
}

/** The highest income, in steps of $1,000 and below today's, at which waiting is the best of the three by `margin` (a share of the amount converted). Null when none is. */
export function incomeToBeat({ input, years, growth, withdrawRate, fromOutside, year, margin = 0.05 }) {
  const { status, income, gains, amount, taxed, state, tax } = input, step = Math.max(1000, Math.ceil(income / 200_000) * 1000);
  for (let x = Math.floor(income / step) * step; x >= 0; x -= step) {
    const c = threeWay({ amount, taxed, tax, years, growth, withdrawRate, fromOutside, later: convertLater({ year, status, income: x, gains, amount, taxed, state, growth }) });
    if (x < income && c.values.wait - Math.max(c.values.now, c.values.keep) > margin * amount) return x;
  }
  return null;
}
/** When the visitor isn't sure a low-income year is coming: the income that would make waiting worth it. `x` comes from `incomeToBeat`. */
export const unsureLine = (x) => x == null ? "Waiting for a lower-income year is unlikely to beat this."
  : x === 0 ? "Waiting would pay off only in a year with no income. A conversion can't be undone."
  : `Waiting would pay off in a year with income below about ${money(x)}. A conversion can't be undone.`;

/** The line chart's spec with the third line: waiting follows the Traditional IRA, then turns into a Roth in the later year. */
export function threeWaySpec(c, thisYear, endYear, { hide = false } = {}) {
  const s = chartSpec(c.two, thisYear, endYear, { hide }), n = Math.max(c.later.k, c.years), points = [];
  for (let t = c.later.k; t < n; t++) points.push({ x: t, y: c.waitStart * Math.pow(1 + c.growth, t - c.later.k) });
  points.push({ x: n, y: c.waitStart * Math.pow(1 + c.growth, n - c.later.k) });
  const text = hide ? `${(c.waitValue / Math.max(1, c.amount)).toFixed(1).replace(/\.0$/, "")}×` : money(c.waitValue);
  const v = threeWayVerdict(c, endYear, { hide });
  return { ...s, alt: `${v.key}${v.rest} ${s.alt} Wait: taxed in ${c.later.year}, then grows as a Roth to ${text}.`,
    lines: [...s.lines, { cls: "wait", points, end: { y: c.waitValue, text } }], turn: { cls: "wait", x: c.later.k, y: c.waitStart, label: `Taxed in ${c.later.year}` } };
}
export const legendFor = (c) => (c.later ? [{ cls: "convert", label: "Roth IRA, converted now" }, { cls: "wait", label: `Roth IRA, converted in ${c.later.year}` }] : [{ cls: "convert", label: "Roth IRA" }]).concat({ cls: "keep", label: "Traditional IRA" });
/** The chart's title when a later year is in play: what would flip the answer. */
export const waitTitle = (c, x) => x == null ? `Waiting until ${c.later.year} doesn't win at any income below today's.` : `Waiting wins if your ${c.later.year} income is below about ${money(x)}.`;

/** The words on the shared image when a later year is in play. */
export function threeWayShare(c, { status, income, year, hide, lateIncome }) {
  const v = threeWayVerdict(c, year, { hide }), base = shareText({ keep: c.two, status, income, year, hide }), l = c.later;
  return { ...base, head: { ...v, rest: v.rest.replace(/ by \d{4}\.$/, ".") }, breakEven: "",
    facts: [{ label: "Tax now", value: pct(c.tax / Math.max(1, c.amount)), sub: "" }, { label: `Tax in ${l.year}`, value: pct(l.effective ?? 0), sub: "" }, { label: "Tax later", value: pct(c.withdrawRate), sub: "if you keep it" }],
    assumptions: base.assumptions.replace(/\.$/, "") + (hide ? `. Assumes a lower-income year in ${l.year}.` : `, income ${money(lateIncome)} in ${l.year}.`) };
}
export const LOW_TIP = "For example: a career break, a year between jobs, a business loss, or the years after you retire and before Social Security or required withdrawals begin.";
export const LATE_INCOME_TIP = "Your best guess, in today's dollars. Leave out the conversion; the tool adds it.";
/** The shared method list with its two next-year lines replaced by how waiting is worked out. */
export const WAIT_METHOD = [...METHOD.filter((m) => !/^(Next year:|Tax tables cover)/.test(m)),
  `Waiting: the same money stays invested and has grown by the later year, so the tax falls on the larger amount. If you pay from savings, the cash set aside for today's tax grows too and pays that year's tax. The income you enter is in today's dollars.`,
  `Tax tables cover ${THIS_YEAR} and ${NEXT_YEAR}. After that, brackets are assumed to rise ${pct(BRACKET_GROWTH)} a year. Tax law can change.`];
export const WAIT_CONSIDER = ["Waiting has its own risk: the lower-income year may not come. Each year's room in the low brackets also ends on December 31, so converting some now and some later can beat doing it all at once. This tool compares one year at a time."];
