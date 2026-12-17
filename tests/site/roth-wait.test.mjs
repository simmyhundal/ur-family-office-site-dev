// The Roth check's third choice, converting in a later lower-income year (issue 941). Invented figures only.
import test from "node:test";
import assert from "node:assert/strict";
import { convert, convertOrKeep, METHOD } from "../../site/js/roth-model.mjs";
import * as W from "../../site/js/roth-wait.mjs";

const growth = 0.06;
function run({ income, low, year = 2030, amount = 30_000, taxed = amount, withdrawRate = 0.22, fromOutside = true, years = 20, status = "single", gains = 0, state = 0 }) {
  const n = convert({ year: "2026", status, ordinary: income, gains, amount, taxed, state }), tax = n.extra + n.stateTax;
  const later = W.convertLater({ year, status, income: low, gains, amount, taxed, state, growth });
  return { tax, later, n, c: W.threeWay({ amount, taxed, tax, later, years, growth, withdrawRate, fromOutside }), ask: { input: { status, income, gains, amount, taxed, state, tax }, years, growth, withdrawRate, fromOutside, year } };
}

test("the issue's example leads with waiting, not with converting now", () => {
  const { tax, later, c } = run({ income: 100_000, low: 0 });
  assert.equal(Math.round(tax), 6764);
  assert.ok(later.tax < tax / 3);
  const v = W.threeWayVerdict(c, 2046);
  assert.match(v.key, /^Waiting until 2030 leaves you about \$1\d,\d{3} more$/);
  assert.equal(v.rest, " than converting now, after tax by 2046.");
});

test("with no cheaper year ahead, converting now is not talked down", () => {
  assert.equal(W.ranked(run({ income: 0, low: 100_000, year: 2027 }).c)[0].key, "now");
  assert.equal(W.ranked(run({ income: 100_000, low: 100_000 }).c)[0].key, "now");
});

test("converting now and keeping it are the shared engine's own figures", () => {
  const { tax, c } = run({ income: 100_000, low: 20_000 }), two = convertOrKeep({ amount: 30_000, tax, years: 20, growth, withdrawRate: 0.22 });
  assert.equal(c.values.now, two.convertValue); assert.equal(c.values.keep, two.keepValue);
});

test("tax paid out of the conversion: growth cancels, so each choice is worth 1 minus its own tax rate", () => {
  for (const low of [0, 20_000, 60_000, 150_000]) for (const year of [2027, 2030, 2040]) for (const withdrawRate of [0.1, 0.22, 0.35]) {
    const { tax, later, c } = run({ income: 90_000, low, year, withdrawRate, fromOutside: false }), end = 30_000 * 1.06 ** 20, near = (a, b) => assert.ok(Math.abs(a - b) < 0.01, `${a} ${b}`);
    near(c.values.now, end * (1 - tax / 30_000)); near(c.values.wait, end * (1 - later.tax / later.amount)); near(c.values.keep, end * (1 - withdrawRate));
  }
});

test("tax paid from savings: waiting ends where converting now does when the later tax is exactly today's tax, grown and net of the tax on that growth", () => {
  const tax = 5000, k = 4, pot = tax * 1.06 ** k, net = pot - 0.15 * (pot - tax), amount = 30_000 * 1.06 ** k;
  const c = W.threeWay({ amount: 30_000, tax, years: 20, growth, withdrawRate: 0.22, later: { year: 2030, k, amount, tax: net } });
  assert.ok(Math.abs(c.values.wait - c.values.now) < 0.01);
  // a dollar more or less of later tax moves the answer the right way on both sides of that point
  const at = (d) => W.threeWay({ amount: 30_000, tax, years: 20, growth, withdrawRate: 0.22, later: { year: 2030, k, amount, tax: net + d } }).values.wait;
  assert.ok(at(-100) > c.values.now && at(100) < c.values.now);
});

test("the verdict always names the best choice against the next best, and says 'about the same' inside 1%", () => {
  const starts = { now: "Converting now", wait: "Waiting until", keep: "Keeping it" };
  for (const income of [0, 40_000, 90_000, 250_000]) for (const low of [0, 30_000, 120_000]) for (const withdrawRate of [0, 0.12, 0.22, 0.37]) for (const fromOutside of [true, false]) {
    const { c } = run({ income, low, withdrawRate, fromOutside }), [a, b] = W.ranked(c), v = W.threeWayVerdict(c, 2046), d = a.value - b.value;
    if (d < 300) assert.match(v.key, /about the same$/); else { assert.ok(v.key.startsWith(starts[a.key]), v.key); assert.ok(v.key.includes(Math.round(d).toLocaleString("en-US"))); }
    assert.doesNotMatch(W.threeWayVerdict(c, 2046, { hide: true }).key, /\$/);
  }
});

// Without gains only: with them, a lower income can raise the cost of converting, because the conversion pushes gains out of the 0% rate. That is the real tax rule.
test("a lower later income never makes waiting worse (no gains)", () => {
  for (const gains of [0]) { let last = -Infinity; for (let low = 200_000; low >= 0; low -= 5_000) { const v = run({ income: 100_000, low, gains }).c.values.wait; assert.ok(v >= last - 0.01, `${gains} ${low}`); last = v; } }
});

test("the income that flips the answer really flips it, and is always below today's", () => {
  for (const income of [60_000, 100_000, 250_000]) {
    const { ask } = run({ income, low: 0 }), x = W.incomeToBeat({ ...ask, margin: 0 });
    assert.ok(x < income);
    const step = income > 200_000 ? 2000 : 1000;  // the tool's own step
    assert.equal(W.ranked(run({ income, low: x }).c)[0].key, "wait", `${income} ${x}`);
    if (x + step < income) assert.notEqual(W.ranked(run({ income, low: x + step }).c)[0].key, "wait", `${income} ${x + step}`);
  }
  assert.equal(W.incomeToBeat({ ...run({ income: 0, low: 0 }).ask, margin: 0 }), null);
});

test("the chart title and the verdict never disagree: at the income named, the verdict says waiting; a step above, it doesn't", () => {
  for (const status of ["single", "mfj"]) for (const income of [60_000, 100_000, 180_000]) {
    const at = (low) => run({ income, low, status }), x = W.incomeToBeat({ ...at(0).ask, margin: 0.01 });
    assert.match(W.threeWayVerdict(at(x).c, 2046).key, /^Waiting until 2030 leaves/, `${status} ${income} ${x}`);
    if (x + 1000 < income) assert.doesNotMatch(W.threeWayVerdict(at(x + 1000).c, 2046).key, /^Waiting until 2030 leaves/, `${status} ${income} ${x}`);
  }
});

test("after-tax IRA money does not grow: only the growth on it is taxed later", () => {
  const { later } = run({ income: 50_000, low: 0, taxed: 20_000 });
  assert.ok(Math.abs(later.amount - later.taxed - 10_000) < 0.01);
});

test("the picture: waiting starts in its year, ends at its own value, and the key names every line once", () => {
  const { c } = run({ income: 100_000, low: 0 }), s = W.threeWaySpec(c, "2026", 2046), w = s.lines[2];
  assert.equal(s.lines.length, 3); assert.equal(w.points[0].x, 4); assert.equal(w.points.at(-1).x, 20); assert.equal(w.end.y, c.values.wait);
  assert.deepEqual(new Set(W.legendFor(c).map((x) => x.cls)), new Set(s.lines.map((x) => x.cls)));
  for (const x of W.legendFor(c)) assert.doesNotMatch(x.label, /\$|tax/i);
  assert.deepEqual(W.legendFor(c.two).map((x) => x.label), ["Roth IRA", "Traditional IRA"]);
  assert.doesNotMatch(JSON.stringify(W.threeWayShare(c, { status: "Single", income: 100_000, year: 2046, hide: true, lateIncome: 0 })), /\$/);
});

test("the fine print swaps the two next-year lines for how waiting works", () => {
  assert.equal(METHOD.filter((m) => /^(Next year:|Tax tables cover)/.test(m)).length, 2);
  assert.ok(W.WAIT_METHOD.some((m) => /brackets are assumed to rise 2\.5% a year/.test(m)) && !W.WAIT_METHOD.some((m) => /^Next year:/.test(m)));
});
