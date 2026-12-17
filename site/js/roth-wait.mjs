// Should I wait for a lower-income year? The Roth check's third choice, beside converting now and keeping the Traditional IRA. Pure math and words: no DOM.
// Website only for now (issue 941). The shared engine, roth-model.mjs, is also inside the installed app and stays as it is.
import { NEXT_YEAR, THIS_YEAR, convert, convertOrKeep, gainsRateFor, money, METHOD, chartSpec, shareText, snapPoints } from "./roth-model.mjs";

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

/** Dollars of today's savings that `tax` due in year `k` uses up, and what one such dollar would have been worth at the end. Savings sold to pay a tax owe gains
 * tax on their growth; tax taken out of the conversion itself just stops growing. */
const priced = ({ years, growth, withdrawRate, fromOutside }) => {
  const g = gainsRateFor(withdrawRate), G = (t) => Math.pow(1 + growth, t), F = (t) => (fromOutside ? G(t) * (1 - g) + g : G(t));
  return { G, cost: (tax, k) => tax / F(k), worth: F(years) };
};

/** What each choice leaves after tax in the year you withdraw. `now` and `keep` are `convertOrKeep`'s own figures; `wait` is measured the same way: the cash that
 * would have paid today's tax stays invested until the later year, pays that year's tax, and any left over (or short) runs on to the end. */
export function threeWay({ amount, taxed = amount, tax, later, years, growth, withdrawRate, fromOutside = true }) {
  const two = convertOrKeep({ amount, taxed, tax, years, growth, withdrawRate, fromOutside }), m = priced({ years, growth, withdrawRate, fromOutside });
  const left = (fromOutside ? tax : 0) - m.cost(later.tax, later.k);  // today's dollars of savings left over (or short)
  return { ...two, two, taxed, later, waitValue: amount * m.G(years) + left * m.worth, waitStart: (amount + left) * m.G(later.k),
    get values() { return { now: two.convertValue, wait: this.waitValue, keep: two.keepValue }; } };
}

/** The best way to spread the amount over this year and one later year, leaving some in the Traditional IRA when converting it costs more than it saves.
 * Each year's tax depends only on that year's slice, so every pairing of slices can be tried: 1% steps, plus the slices that exactly fill a bracket. */
export function bestSplit({ status, income, gains = 0, amount, taxed = amount, state = 0, year, lateIncome, years, growth, withdrawRate, fromOutside = true }) {
  const m = priced({ years, growth, withdrawRate, fromOutside }), k = year - NOW, share = amount > 0 ? taxed / amount : 1;
  const nowOf = (a) => convert({ year: THIS_YEAR, status, ordinary: income, gains, amount: a, taxed: a * share, state });
  const laterOf = (a) => convertLater({ year, status, income: lateIncome, gains, amount: a, taxed: a * share, state, growth });
  const all = nowOf(amount), pot = fromOutside ? all.extra + all.stateTax : 0, memo = [new Map(), new Map()];
  const cost = (i, a) => { let v = memo[i].get(a); if (v === undefined) { const c = i ? laterOf(a) : nowOf(a); v = m.cost(i ? c.tax : c.extra + c.stateTax, i ? k : 0); memo[i].set(a, v); } return v; };
  // what is left in the Traditional IRA is taxed at the end, except its share of after-tax money
  const value = (a, b) => { const kept = amount - a - b; return amount * m.G(years) + (pot - cost(0, a) - cost(1, b)) * m.worth - withdrawRate * (kept * m.G(years) - kept * (1 - share)); };
  const tidy = (x) => Math.round(x / 100) * 100, grid = Array.from({ length: 101 }, (_, i) => (i === 100 ? amount : tidy((amount * i) / 100)));
  const scale = Math.pow(1 + BRACKET_GROWTH, Math.max(0, year - LAST)), snaps = (y, inc, f) => snapPoints({ year: y, status, ordinary: inc, taxedShare: share }, Infinity).map((s) => Math.floor((s.amount * f) / 100) * 100).filter((a) => a < amount);
  const fillNow = snaps(THIS_YEAR, income, 1), fillLater = snaps(String(Math.min(year, LAST)), lateIncome, scale / m.G(k));
  const A = [...new Set([...grid, ...fillNow, ...fillLater.map((b) => amount - b)])].sort((x, y) => y - x), B = [...new Set([...grid, ...fillLater])];
  let best = null, whole = null;  // ties go to converting more now: this year's income is the one you know
  for (const a of A) {
    const w = value(a, amount - a); if (!whole || w > whole.value + 1) whole = { now: a, later: amount - a, value: w };
    for (const b of B) { if (a + b > amount) continue; const v = value(a, b); if (!best || v > best.value + 1) best = { now: a, later: b, value: v }; }
  }
  if (whole.value > best.value - 0.001 * amount) best = whole;  // a plan that converts everything is simpler than one that leaves a sliver
  const nowCalc = nowOf(best.now), laterCalc = laterOf(best.later);
  return { ...best, keep: amount - best.now - best.later, year, k, nowCalc, laterCalc, nowTax: nowCalc.extra + nowCalc.stateTax, laterTax: laterCalc.tax, allNowTax: all.extra + all.stateTax,
    start: amount + pot - cost(0, best.now), after: amount + pot - cost(0, best.now) - cost(1, best.later) };
}
/** Every choice on one scale: converting now and keeping it, waiting when `later` is a real option, and the best split when it beats them all by a clear margin.
 * `askedLater` is false when nothing says the later year is cheaper; waiting is then left out. */
export function allChoices({ askedLater = true, ...q }) {
  const { status, income, gains = 0, amount, taxed = amount, state = 0, year, lateIncome, years, growth, withdrawRate, fromOutside = true } = q;
  const n = convert({ year: THIS_YEAR, status, ordinary: income, gains, amount, taxed, state });
  const c = threeWay({ amount, taxed, tax: n.extra + n.stateTax, later: convertLater({ year, status, income: lateIncome, gains, amount, taxed, state, growth }), years, growth, withdrawRate, fromOutside });
  const { wait, ...rest } = c.values, values = askedLater ? c.values : rest, plan = bestSplit(q), top = Math.max(...Object.values(values));
  const wins = plan.value - top >= Math.max(1, amount * 0.01);
  return { ...c, values: wins ? { ...values, split: plan.value } : values, plan: wins ? plan : null, asked: askedLater };
}

/** Differences under 1% of the amount converted are noise in an estimate like this one. */
const close = (c, d) => Math.abs(d) < Math.max(1, c.amount * 0.01);
const nameOf = (c, key, i) => {
  const y = c.later.year, all = c.plan && i ? " it all" : "";
  const part = c.plan && !c.plan.now ? `Converting part in ${y}` : c.plan && !c.plan.later ? "Converting part now" : "Splitting it";
  return { now: ["Converting now", `converting${all} now`], wait: [`Waiting until ${y}`, all ? `converting${all} in ${y}` : `waiting until ${y}`], keep: ["Keeping it", "keeping it"], split: [part, part.toLowerCase()] }[key][i];
};
/** The choices, best first. */
export const ranked = (c) => Object.entries(c.values).map(([key, value]) => ({ key, value })).sort((a, b) => b.value - a.value);
/** The verdict, { key, rest }: the best choice against the next best. With `hide`, a share of the amount instead of dollars. */
export function threeWayVerdict(c, endYear, { hide = false } = {}) {
  const order = ranked(c), [a, b] = order, d = a.value - b.value, when = `, after tax by ${endYear}.`;
  if (order.length > 2 && close(c, a.value - order.at(-1).value)) return { key: "All three choices leave you about the same", rest: when };
  if (close(c, d)) return { key: `${nameOf(c, a.key, 0)} and ${nameOf(c, b.key, 1)} leave you about the same`, rest: when };
  return { key: `${nameOf(c, a.key, 0)} leaves you about ${hide ? `${Math.round((d / c.amount) * 100)}%` : money(d)} more`, rest: ` than ${nameOf(c, b.key, 1)}${when}` };
}

/** The plan in one line: how much in which year, and what stays. */
export function planTitle({ plan: p }) {
  const parts = [p.now && `${money(p.now)} in ${THIS_YEAR}`, p.later && `${money(p.later)} in ${p.year}`].filter(Boolean).join(" and ");
  return `Best plan: convert ${parts}${p.keep ? `, and leave ${money(p.keep)}` : ""}.`;
}
/** The tax section's heading for a plan, { key, rest }. */
export const planTax = (c) => {
  const p = c.plan, waits = ranked(c)[1].key === "wait", all = `${money(waits ? c.later.tax : p.allNowTax)} to convert it all in ${waits ? p.year : THIS_YEAR}`;
  return { key: `${money(p.nowTax + p.laterTax)} in extra tax`, rest: `${p.now && p.later ? " across both years" : ""}, compared with ${all}.` };
};
/** One line per year of a plan. */
export const planNowLine = ({ plan: p }) => (p.now ? `${money(p.now)} in ${THIS_YEAR} costs about ${money(p.nowTax)}, or ${pct(p.nowTax / p.now)}.` : `Nothing is converted in ${THIS_YEAR}.`);
export const planLaterLine = ({ plan: p }) => `${money(p.later)} in ${p.year} costs about ${money(p.laterTax)}, or ${pct(p.laterCalc.effective ?? 0)}. It would have grown to about ${money(p.laterCalc.amount)} by then.`;
/** Under the verdict: what the later year's income rests on, or that splitting was tried and isn't worth it. */
export function splitNote(c, { assumed = false } = {}) {
  if (c.plan) return assumed ? `Assumes the same income in ${c.later.year}. A conversion can't be undone.` : "";
  return `Splitting it between ${THIS_YEAR} and ${c.later.year} wouldn't add much.`;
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

/** The line chart's spec beyond two lines. Waiting follows the Traditional IRA, then turns into a Roth in the later year. A split pays part of its tax in each year. With a split,
 * the chart keeps only what the verdict names: the split, the best single choice and the Traditional IRA. */
export function threeWaySpec(c, thisYear, endYear, { hide = false } = {}) {
  const s = chartSpec(c.two, thisYear, endYear, { hide }), n = c.years, k = c.later.k, p = c.plan, G = (t) => Math.pow(1 + c.growth, t), v = threeWayVerdict(c, endYear, { hide });
  const label = (y) => (hide ? `${(y / Math.max(1, c.amount)).toFixed(1).replace(/\.0$/, "")}×` : money(y)), curve = (from, to, y0) => [...Array.from({ length: Math.max(0, Math.ceil(to - from)) }, (_, i) => from + i), to].map((x) => ({ x, y: y0 * G(x) }));
  const wait = { cls: "wait", points: curve(k, n, c.waitStart / G(k)), end: { y: c.waitValue, text: label(c.waitValue) } }, [now, keep] = s.lines;
  if (!p) return { ...s, alt: `${v.key}${v.rest} ${s.alt} Wait: taxed in ${c.later.year}, then grows as a Roth to ${label(c.waitValue)}.`, lines: [now, keep, wait], turn: { cls: "wait", x: k, y: c.waitStart, label: `Taxed in ${c.later.year}` } };
  const split = { cls: "split", points: [...curve(0, p.later ? k : n, p.start), ...(p.later ? curve(k, n, p.after) : []), { x: n, y: p.value }], end: { y: p.value, text: label(p.value) } };
  const waits = ranked(c)[1].key === "wait";
  return { ...s, alt: `${v.key}${v.rest} ${hide ? "" : planTitle(c)} The plan ends at ${label(p.value)}, converting it all ${waits ? `in ${c.later.year}` : "now"} at ${label(waits ? c.waitValue : c.convertValue)}, the Traditional IRA at ${label(c.keepValue)}.`,
    lines: [waits ? wait : now, keep, split], start: waits ? null : s.start,
    turn: p.later ? { cls: "split", x: k, y: p.after * G(k), label: p.now ? `Taxed in ${thisYear} and ${p.year}` : `Taxed in ${p.year}` } : null };
}
/** The key: one item per line on the chart, the Traditional IRA last. */
export function legendFor(c) {
  const keep = { cls: "keep", label: "Traditional IRA" };
  if (!c.later) return [{ cls: "convert", label: "Roth IRA" }, keep];
  const now = { cls: "convert", label: "Roth IRA, converted now" }, wait = { cls: "wait", label: `Roth IRA, converted in ${c.later.year}` };
  if (!c.plan) return [now, wait, keep];
  return [{ cls: "split", label: c.plan.now && c.plan.later ? `Split between ${THIS_YEAR} and ${c.plan.year}` : "Part converted" }, ranked(c)[1].key === "wait" ? wait : now, keep];
}
/** The chart's title when a later year is in play: what would flip the answer. */
export const waitTitle = (c, x) => x == null ? `Waiting until ${c.later.year} doesn't win at any income below today's.` : `Waiting wins if your ${c.later.year} income is below about ${money(x)}.`;

/** The words on the shared image when a later year is in play. */
export function threeWayShare(c, { status, income, year, hide, lateIncome }) {
  const v = threeWayVerdict(c, year, { hide }), base = shareText({ keep: c.two, status, income, year, hide }), l = c.later;
  if (c.plan) {
    const p = c.plan, part = (a) => (hide ? `${Math.round((a / c.amount) * 100)}%` : money(a));
    return { ...base, head: { ...v, rest: v.rest.replace(/ by \d{4}\.$/, ".") }, breakEven: "", facts: [{ label: `Convert in ${THIS_YEAR}`, value: part(p.now), sub: "" }, { label: `Convert in ${p.year}`, value: part(p.later), sub: "" }, { label: "Tax later", value: pct(c.withdrawRate), sub: "if you keep it" }],
      assumptions: base.assumptions.replace(/\.$/, "") + (hide ? "." : `, income ${money(lateIncome)} in ${p.year}.`) };
  }
  return { ...base, head: { ...v, rest: v.rest.replace(/ by \d{4}\.$/, ".") }, breakEven: "",
    facts: [{ label: "Tax now", value: pct(c.tax / Math.max(1, c.amount)), sub: "" }, { label: `Tax in ${l.year}`, value: pct(l.effective ?? 0), sub: "" }, { label: "Tax later", value: pct(c.withdrawRate), sub: "if you keep it" }],
    assumptions: base.assumptions.replace(/\.$/, "") + (hide ? `. Assumes a lower-income year in ${l.year}.` : `, income ${money(lateIncome)} in ${l.year}.`) };
}
export const LOW_TIP = "For example: a career break, a year between jobs, a business loss, or the years after you retire and before Social Security or required withdrawals begin.";
export const SPLIT_METHOD = `Best plan: the tool tries every split of the amount between ${THIS_YEAR} and the other year, in steps of 1% and at each bracket's edge, and also leaving some in the Traditional IRA. It shows a split only when it ends at least 1% of the amount ahead of the best single choice.`;
export const LATE_INCOME_TIP = "Your best guess, in today's dollars. Leave out the conversion; the tool adds it.";
/** The shared method list with its two next-year lines replaced by how waiting is worked out. */
export const WAIT_METHOD = [...METHOD.filter((m) => !/^(Next year:|Tax tables cover)/.test(m)),
  `Waiting: the same money stays invested and has grown by the later year, so the tax falls on the larger amount. If you pay from savings, the cash set aside for today's tax grows too and pays that year's tax. The income you enter is in today's dollars.`,
  SPLIT_METHOD,
  `Tax tables cover ${THIS_YEAR} and ${NEXT_YEAR}. After that, brackets are assumed to rise ${pct(BRACKET_GROWTH)} a year. Tax law can change.`];
export const WAIT_CONSIDER = ["Waiting has its own risk: the lower-income year may not come. Each year's room in the low brackets also ends on December 31. Spreading a large conversion over more than two years can save more still; this tool tries two."];
