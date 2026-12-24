// What the property page says: headline, break-even, "what would change this answer", stress tests and rates must agree with the model. Invented values only.
import test from "node:test";
import assert from "node:assert/strict";
import * as A from "../../site/js/property-answer.mjs";
import { run, gapAt } from "../../site/js/property-model.mjs";

test("the break-even rent leaves the two sides level", () => {
  for (const mode of ["live", "rent"]) for (const state of ["CA", "own"]) { const i = A.example(mode, { state }), be = A.breakEven(i); assert.equal(be.kind, "at"); assert.ok(Math.abs(gapAt({ ...i, rent: be.rent })) < 5, `${mode} ${state}`); }
  assert.equal(A.breakEven(A.example("live", { price: 200000, down: 200000, rate: 0, rent: 0, home: 25, years: 10 })).kind, "always");
  assert.equal(A.breakEven(A.example("live", { price: 1e6, down: 1e6, rate: 0, home: -80, years: 1, alt: "own", sp: 25, div: 0 })).kind, "never");
});

test("the rent in words is on the right side of the visitor's own rent", () => {
  for (const mode of ["live", "rent"]) { const i = A.example(mode), be = A.breakEven(i).rent;
    for (const d of [-12, -3, -1, 1, 3, 12]) { const j = { ...i, rent: Math.round(be) + d }, b = A.breakEven(j), v = A.verdict(j, gapAt(j), b), shown = +v.line.match(/\$([\d,]+) a month/)[1].replace(/,/g, "");
      assert.equal(j.rent > shown, gapAt(j) > 0, `${mode} ${d}: ${v.line}`); } }
});

test("each 'what would change this answer' really changes it", () => {
  let seen = 0;
  for (const mode of ["live", "rent"]) for (const rent of [3500, 5500, 7000]) { const i = A.example(mode, { rent }), now = gapAt(i) > 0;
    for (const f of A.flips(i)) { if (f.at == null || !(f.id in i)) continue; seen++; const j = { ...i, [f.id]: f.at }; if (f.id === "state" && i.ptaxAuto) j.ptax = A.ptaxOf(j);
      const near = typeof f.at === "number" ? [0.999, 1, 1.001].some((k) => (gapAt({ ...j, [f.id]: f.at * k }) > 0) !== now) : (gapAt(j) > 0) !== now; assert.ok(near, `${mode} ${rent} ${f.id} ${f.at}`); } }
  assert.ok(seen > 3, `only ${seen} checked`);
});

test("property tax follows the state until typed; California's taxable value does not follow the market", () => {
  assert.equal(A.example("live").ptax, 1.2); assert.equal(A.example("live", { state: "own" }).ptax, 1); assert.equal(A.example("live", { state: "own", ptax: 2 }).ptax, 2);
});

test("no broken numbers on extreme inputs, on the page's own answer", () => {
  const O = [{ price: 1000, down: 0 }, { price: 1e8, down: 0, rent: 1e7 }, { rent: 0 }, { rate: 0 }, { rate: 25 }, { years: 40, rate: 25 }, { income: 0 }, { income: 1e8 }, { down: 1200000, rate: 0 }, { term: 1 }, { infl: -5 }, { infl: 15, years: 40 }, { alt: "own", sp: -20, div: 0 }, { alt: "own", sp: 25, div: 15 }, { source: "invest", gain: 100 }, { land: 100 }, { land: 0, seg: "on" }];
  for (const mode of ["live", "rent"]) for (const o of O) for (const state of ["CA", "own"]) { const i = A.example(mode, { ...o, state }), q = run(i, 40), be = A.breakEven(i), v = A.verdict(i, q.gap[i.years], be), name = `${mode} ${state} ${JSON.stringify(o)}`;
    for (const k of ["buy", "alt", "gap"]) for (const x of q[k]) assert.ok(Number.isFinite(x), name);
    assert.ok(!/NaN|undefined|Infinity|null/.test(JSON.stringify([v.text, v.line, A.flips(i), A.ratesLine(i)]).replace(/:null/g, "")), name); }
});

test("'Your rates' are worked out from the visitor's income and state", () => {
  const low = A.yourRates(A.example("live", { income: 60000 })), high = A.yourRates(A.example("live", { income: 900000 })), none = A.ratesLine(A.example("live", { state: "own", stateRate: 0 }));
  assert.ok(high.fed > low.fed && high.gains > low.gains, JSON.stringify([low, high])); assert.doesNotMatch(none, /NaN/); assert.match(A.ratesLine(A.example("live")), /California/);
});

test("the example loan rate follows home or rental; a typed rate stays", () => {
  assert.equal(A.rateOnSwitch("7.15", false, "rent"), A.EXAMPLE.rent.rate); assert.equal(A.rateOnSwitch("7.9", false, "live"), A.EXAMPLE.live.rate);
  assert.equal(A.rateOnSwitch("6.5", true, "rent"), "6.5"); assert.equal(A.rateOnSwitch("7.15", true, "rent"), "7.15"); assert.equal(A.rateOnSwitch("", false, "rent"), "");
});

test("the tax line shows the saving beyond the standard deduction", () => {
  assert.equal(A.taxLine(run(A.example("live")).first), "Income tax saved: about $20,000 in year one.");
  assert.equal(A.taxLine(run(A.example("live", { price: 200000, down: 200000, status: "mfj", state: "own", stateRate: 0 })).first), "Income tax saved: none in year one.");
  assert.match(A.taxTip(A.example("live")), /a single person earning \$180,000.*\$16,600 federal for you; California/); assert.match(A.taxTip(A.example("live", { status: "mfj" })), /a married couple.*\$33,200 federal for you/);
});

test("the chart's drops add up: day one, and the sale on both sides", () => {
  const cases = [A.example("live"), A.example("live", { status: "mfj", years: 5 }), A.example("live", { source: "invest", gain: 40 }), A.example("rent"), A.example("rent", { state: "own", source: "exchange", deferred: 100000 })];
  for (const i of cases) { const Q = run(i), y = i.years, E = A.events(Q, y);
    for (const k of ["buy", "alt"]) {
      assert.ok(Math.abs(E.start - E.day1[k].cost - E.day1[k].tax - E.held[k][0]) < 0.01, `${k} day one`);
      assert.ok(Math.abs(E.held[k][y] - E.sale[k].cost - E.sale[k].tax - Q[k][y]) < 0.01, `${k} sale`); } }
  const inv = A.events(run(cases[2]), 10), ex = A.events(run(cases[4]), 10); assert.ok(inv.day1.buy.tax > 1000 && Math.abs(inv.day1.alt.tax) < 0.01); assert.ok(ex.day1.alt.tax > 1000 && Math.abs(ex.day1.buy.tax) < 0.01);
});
test("a home gain under the exclusion is not taxed after 2 years, and is before", () => {
  const i = (years) => A.example("live", { price: 400000, down: 400000, rate: 0, home: 12, sell: 0, closing: 0, years, state: "own", stateRate: 0 }), tax = (y) => A.events(run(i(y)), y).sale.buy.tax;
  assert.ok(tax(1) > 1000); const held = run(i(2)), pot = held.rows[2].pot; assert.ok(pot > 0 || tax(2) < 0.01); assert.ok(tax(2) < tax(1));
});
