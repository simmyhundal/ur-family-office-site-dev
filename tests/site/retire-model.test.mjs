// The free retirement page's model (site/js/retire-model.mjs). Invented values only.
import test from "node:test";
import assert from "node:assert/strict";
import { federalTax, taxableSocialSecurity, rmdFor, project, projectOrder, cheatSheet, stepYear, normalize, flowsFor, heirsAfterTax,
  better, ORDERS, STATES, INFLATION, BANK_RATE, stateTax, mortgageSchedule, heirsBreakdown, paycheck, rothRoom, totalTax } from "../../site/js/retire-model.mjs";
import { parseMoney, groupDigits } from "../../site/js/util.mjs";

const near = (a, b, tol = 1) => assert.ok(Math.abs(a - b) <= tol, `${a} vs ${b}`);
const BASE = { filing: "mfj", state: "OH", age: 68, spouseAge: 70, you: { receiving: true, ss: 22_000 }, spouse: { receiving: true, ss: 16_000 },
  pension: 9_000, ira: 420_000, roth: 60_000, brokerage: 250_000, basis: "", bank: 30_000, spending: 70_000, charity: 6_000, qcd: true, style: "balanced" };
// One year's flows by hand (stepYear's `f`): no Social Security, rent or business unless given.
const F = (age, spouseAge, spending, more = {}) => ({ age, spouseAge, spending, charity: 6_000, ss: 0, rent: 0, business: 0, ...more });

test("tax: MFJ, both 65+, ordinary 60,000 and Social Security 40,000 (hand-computed)", () => {
  // provisional 80,000 -> taxable SS min(0.85*36,000 + 6,000, 34,000) = 34,000; AGI 94,000;
  // deduction 32,200 + 2*1,650 + 2*6,000 = 47,500; taxable 46,500; tax 2,480 + 12% * 21,700 = 5,084
  const t = federalTax({ filing: "mfj", over65: 2, ordinary: 60_000, ss: 40_000 });
  near(t.taxableSS, 34_000); near(t.agi, 94_000); near(t.deduction, 47_500); near(t.tax, 5_084);
});

test("tax: single, LTCG stacks on ordinary; deduction left over shields gains; senior deduction phases out", () => {
  // single 67, ordinary 10,000, LTCG 60,000: deduction 16,100 + 2,050 + 6,000 = 24,150; 14,150 left reduces gains to 45,850,
  // all inside the 0% band (49,450) -> tax 0
  near(federalTax({ filing: "single", over65: 1, ordinary: 10_000, ltcg: 60_000 }).tax, 0);
  // ordinary 100,000: senior 6,000 - 6% * 25,000 = 4,500; deduction 22,650; taxable 77,350
  const t = federalTax({ filing: "single", over65: 1, ordinary: 100_000 });
  near(t.deduction, 22_650);
  near(t.tax, 1_240 + 0.12 * 38_000 + 0.22 * (77_350 - 50_400));
  assert.equal(taxableSocialSecurity("single", 20_000, 10_000), 0);
});

test("tax: NIIT applies only above the threshold, on investment income", () => {
  const a = federalTax({ filing: "mfj", ordinary: 240_000, ltcg: 50_000, nii: 50_000 });
  const b = federalTax({ filing: "mfj", ordinary: 240_000, ltcg: 50_000, nii: 0 });
  near(a.tax - b.tax, 0.038 * 40_000);
});

test("RMD starts at 73 with the Uniform Lifetime divisor", () => {
  assert.equal(rmdFor(72, 500_000), 0);
  near(rmdFor(73, 530_000), 20_000);
  const p = normalize({ ...BASE, qcd: false, charity: 0 });
  const y = stepYear(p, { brokerage: 0, basis: 0, ira: 265_000, roth: 0, bank: 0 }, F(73, 75, 1_000, { charity: 0 }));
  near(y.rmd, 10_000);
  near(y.end.ira, 265_000 * 1.055 - 10_000);
});

test("QCD: counts toward the RMD, leaves the IRA even before 73, and lowers tax", () => {
  const p = normalize({ ...BASE, pension: 40_000 });
  const bal = { brokerage: 100_000, basis: 60_000, ira: 300_000, roth: 0, bank: 50_000 };
  const more = { ss: 38_000, rent: 20_000 };
  // IRA first: without the QCD, the gift would come out of the IRA as taxable income
  const withQ = stepYear(p, bal, F(71, 73, 120_000, more), "ira"), noQ = stepYear({ ...p, qcd: false }, bal, F(71, 73, 120_000, more), "ira");
  near(withQ.qcd, 6_000);
  near(withQ.end.ira, 300_000 * 1.055 - 6_000 - withQ.draw.ira, 0.01);   // before RMD age, the QCD still reduces the IRA
  assert.ok(withQ.tax < noQ.tax, `${withQ.tax} < ${noQ.tax}`);
  const at75 = stepYear(p, bal, F(75, 77, 40_000, more), "ira");
  near(at75.rmd, 300_000 / 24.6);
  near(at75.end.ira, 300_000 * 1.055 - 300_000 / 24.6 - at75.draw.ira, 0.01);   // QCD inside the RMD, not on top
  assert.equal(stepYear(p, bal, F(70, 72, 40_000, more), "ira").qcd, 0, "no QCD before 70½");
});

test("Social Security per person: a younger spouse's benefit starts at their start age; both rise with inflation", () => {
  const p = normalize({ ...BASE, age: 70, spouseAge: 64, you: { receiving: true, ss: 24_000 }, spouse: { receiving: false, ss: 18_000, startAge: 67 } });
  assert.equal(p.spouse.startAge, 67); assert.equal(p.you.startAge, 70);
  near(flowsFor(p, 1).ss, 24_000 * (1 + INFLATION));                         // spouse 65: not yet
  near(flowsFor(p, 2).ss, 24_000 * (1 + INFLATION) ** 2);                    // spouse 66
  near(flowsFor(p, 3).ss, (24_000 + 18_000) * (1 + INFLATION) ** 3);         // spouse 67: from that year on
  const single = normalize({ ...BASE, filing: "single", spouse: { receiving: true, ss: 99_000 } });
  near(flowsFor(single, 1).ss, 22_000 * (1 + INFLATION), 0.01);              // no spouse benefit when single
});

test("spending and charity rise 2.5% a year", () => {
  const p = normalize(BASE), f = flowsFor(p, 10);
  near(f.spending, 70_000 * 1.025 ** 10, 0.01); near(f.charity, 6_000 * 1.025 ** 10, 0.01);
});

test("bank account earns 2%, taxed as ordinary income, and is its own layer", () => {
  const p = normalize({ ...BASE, qcd: false, charity: 0, pension: 120_000 });
  const bal = { brokerage: 0, basis: 0, ira: 0, roth: 0, bank: 100_000 };
  const y = stepYear(p, bal, F(68, 70, 10_000, { charity: 0 }));
  near(y.interest, 100_000 * BANK_RATE);
  near(y.end.bank, 100_000 * (1 + BANK_RATE), 0.01);   // surplus goes to the brokerage, not the bank
  const without = stepYear(p, { ...bal, bank: 0 }, F(68, 70, 10_000, { charity: 0 }));
  near(y.taxDetail.agi - without.taxDetail.agi, 2_000, 0.01);
  assert.ok("bank" in project(BASE).rows[0].balances);
});

test("rental and business: income and its tax scale by the household share; values count toward heirs", () => {
  const base = { ...BASE, properties: [{ value: 500_000, rent: 30_000, share: 0.5 }], business: { value: 200_000, income: 40_000, share: 0.25 } };
  const p = normalize(base), f = flowsFor(p, 1);
  near(f.rent, 15_000, 0.01); near(f.business, 10_000, 0.01);
  const bal = { brokerage: 0, basis: 0, ira: 0, roth: 0, bank: 1_000_000 };
  const a = stepYear(p, bal, { ...f, ss: 0 }), none = stepYear(normalize(BASE), bal, { ...flowsFor(normalize(BASE), 1), ss: 0 });
  near(a.taxDetail.agi - none.taxDetail.agi, 25_000, 0.01);
  const r = project(base);
  near(r.rows[1].propertyNet, 500_000 * 0.5 * 1.03, 0.01); near(r.rows[1].businessValue, 50_000, 0.01);   // rental grows 3%, business flat
});

test("several properties with a mortgage: payments go out until it's paid off; heirs get value at share minus what's owed", () => {
  const props = [{ type: "home", value: 400_000, rent: 24_000, share: 1, mortgage: { balance: 60_000, payment: 1_500 } },
    { type: "commercial", value: 300_000, rent: 20_000, share: 0.5 }];
  const p = normalize({ ...BASE, properties: props });
  assert.equal(p.properties.length, 2); assert.equal(p.properties[0].mortgage.rate, 0.06);
  const sched = mortgageSchedule(60_000, 1_500, 0.06);
  // first year by hand: 12 payments of 1,500; interest about 6% on a falling balance
  near(sched[1].paid, 18_000, 0.01); assert.ok(sched[1].interest > 3_000 && sched[1].interest < 3_600);
  const payoff = sched.findIndex((y) => y.balance === 0);
  assert.ok(payoff === 4, `paid off in year ${payoff}`);   // 60,000 at 1,500 a month at 6%: about 3.6 years
  const f1 = flowsFor(p, 1), f5 = flowsFor(p, 5);
  near(f1.mortgage, 18_000, 0.01); assert.equal(f5.mortgage, 0);
  near(f1.rent, 24_000 + 10_000, 0.01); near(f1.taxableRent, 24_000 - sched[1].interest + 10_000, 0.01);
  const r = project({ ...BASE, properties: props });
  near(r.rows[1].propertyNet, 400_000 * 1.03 - sched[1].balance + 150_000 * 1.03, 0.01);
  near(r.rows[1].cum.mortgage, 18_000, 0.01);
  near(r.rows[5].propertyNet, (400_000 + 150_000) * 1.03 ** 5, 0.01);
});

test("heirs breakdown adds up to the total at every age", () => {
  const r = project({ ...BASE, properties: [{ value: 400_000, rent: 24_000, mortgage: { balance: 60_000, payment: 1_500 } }], business: { value: 100_000, share: 0.5 } });
  for (const row of r.rows) {
    const h = heirsBreakdown(row);
    near(h.total, row.heirs, 0.01); near(h.iraAfterTax + h.iraTax, row.balances.ira, 0.01);
  }
});

test("a single plan has no spouse amounts; plan-to-age sets the last year", () => {
  const solo = normalize({ ...BASE, filing: "single", spouseAge: 70, spouse: { receiving: true, ss: 30_000 } });
  assert.equal(solo.spouseAge, 0); assert.equal(solo.spouse.ss, 0);
  for (let i = 1; i < 10; i++) { assert.equal(flowsFor(solo, i).spouseSS, 0); assert.equal(flowsFor(solo, i).spouseAge, 0); }
  for (const end of [90, 95, 100]) assert.equal(project({ ...BASE, endAge: end }).rows.at(-1).age, end);
  assert.equal(project({ ...BASE, endAge: 77 }).rows.at(-1).age, 95, "only 90, 95 or 100");
});

test("no shortfall while the tank is rising and every need is met", () => {
  const r = project({ ...BASE, spending: 40_000, style: "growth" });
  assert.equal(r.shortfallAge, null); assert.ok(r.lasts);
  for (const row of r.rows.slice(1)) assert.equal(row.unmet, 0, `age ${row.age}`);
  assert.ok(r.rows.at(-1).total > r.rows[0].total);
});

test("QCD charity is not counted twice: a growing tank with charity has no shortfall at 71", () => {
  const r = project({ ...BASE, age: 69, charity: 20_000, spending: 30_000 });
  assert.equal(r.shortfallAge, null);
  assert.ok(r.rows.find((x) => x.age === 71).total > r.rows[0].total);
});

test("huge spending: the shortfall age is the first year the balance hits zero", () => {
  const r = project({ ...BASE, spending: 200_000 });
  const firstZero = r.rows.find((x) => x.total < 1);
  assert.ok(r.shortfallAge && firstZero);
  assert.equal(r.shortfallAge, firstZero.age);
  for (const row of r.rows.filter((x) => x.age < r.shortfallAge)) assert.ok(row.total > 0 && row.unmet === 0);
});

test("withdrawals: brokerage taxed only on the gain share; basis falls proportionally; surplus adds to the brokerage", () => {
  const p = normalize({ ...BASE, pension: 0, charity: 0, qcd: false, rate: 0.02 });
  const bal = { brokerage: 100_000, basis: 40_000, ira: 0, roth: 0, bank: 0 };
  const y = stepYear(p, bal, F(68, 70, 30_000, { charity: 0 }));   // brokerage price return 0, dividends 2,000
  const sold = y.draw.brokerage;
  near(y.gain, sold * 0.6, 0.01); near(y.end.basis, 40_000 - sold * 0.4, 0.01);
  const rich = stepYear({ ...p, pension: 80_000 }, bal, F(68, 70, 30_000, { charity: 0 }));
  assert.ok(rich.surplus > 0); near(rich.end.brokerage, 100_000 + rich.surplus, 0.01); near(rich.end.basis, 40_000 + rich.surplus, 0.01);
  const prop = stepYear(p, { ...bal, ira: 100_000 }, F(68, 70, 50_000, { charity: 0 }), "proportional");
  near(prop.draw.brokerage / prop.draw.ira, 100_000 / (100_000 * 1.02), 0.001);   // both at once, by size
});

test("blank cost basis defaults to 60% of value; heirs get the IRA at 76%; state sets the community-property flag", () => {
  assert.equal(normalize({ brokerage: 100_000, basis: "" }).basis, 60_000);
  near(heirsAfterTax({ brokerage: 1, bank: 2, roth: 3, ira: 100 }), 82);
  assert.equal(normalize({ state: "TX" }).communityProperty, true); assert.equal(normalize({ state: "OH" }).communityProperty, false);
  assert.equal(STATES.length, 51);
});

test("withdrawal order: the chosen order is never worse than any alternative", () => {
  const cases = [BASE, { ...BASE, basis: 240_000 }, { ...BASE, basis: 20_000, spending: 110_000 }, { ...BASE, spending: 200_000 },
    { ...BASE, age: 62, spouseAge: 60, ira: 900_000, brokerage: 100_000, spending: 90_000 }];
  for (const c of cases) {
    const r = project(c), p = normalize(c);
    for (const o of ORDERS) {
      const alt = projectOrder(p, o);
      assert.equal(better(r, alt), r, `${o} beat ${r.order}`);
      if (r.lasts && alt.lasts) assert.ok(r.heirs >= alt.heirs - 0.5);
      if (!r.lasts) assert.ok(!alt.lasts && alt.shortfallAge <= r.shortfallAge);
    }
  }
  const s = cheatSheet({ ...BASE, basis: 20_000, spending: 110_000 });
  assert.ok(s.order && s.order.heirsLess >= -0.5 && s.order.other !== s.order.chosen);
});

test("QCD guidance: the plan run with and without giving from the IRA; the main plan pays charity from the bank", () => {
  const c = { ...BASE, qcd: false, pension: 30_000, properties: [{ rent: 18_000 }], spending: 50_000 };
  const s = cheatSheet(c), p = normalize(c);
  const yes = projectOrder({ ...p, qcd: true }, project(c).order), no = projectOrder({ ...p, qcd: false }, project(c).order);
  near(s.qcd.total, no.taxes - yes.taxes, 0.01); assert.ok(s.qcd.total > 0);
  assert.equal(s.qcd.years, yes.rows.filter((r) => r.detail && r.detail.qcd > 0).length);
  near(s.qcd.perYear, s.qcd.total / s.qcd.years, 0.01);
  assert.ok(project(c).rows.every((r) => !r.detail || r.detail.qcd === 0), "main plan: no QCD");
  assert.ok(s.iraHeirTax > 0 && s.gainAvoided >= 0 && s.yearsBeforeRmd === 4);
});

test("monthly paycheck: next year's spending and charity a month; income plus savings covers it, tax and mortgage", () => {
  const c = { ...BASE, properties: [{ value: 300_000, rent: 12_000, mortgage: { balance: 50_000, payment: 900 } }] };
  const r = project(c), pc = paycheck(r), d = r.rows[1].detail;
  near(pc.monthly * 12, 70_000 * 1.025 + 6_000 * 1.025, 0.01);
  near(pc.fromIncome + pc.fromSavings, pc.monthly * 12 + pc.tax + pc.mortgage, 0.5);
  near(pc.mortgage, 10_800, 0.01); near(pc.tax, d.tax, 0.01);
});

test("Roth conversion room: up to the top of the 12% bracket, with the tax it costs", () => {
  for (const c of [BASE, { ...BASE, filing: "single" }, { ...BASE, pension: 60_000 }]) {
    const r = project(c), room = rothRoom(r), a = r.rows[1].detail.taxArgs;
    const top = c.filing === "single" ? 50_400 : 100_800;
    assert.equal(room.top, top);
    const at = (x) => totalTax({ ...a, ordinary: a.ordinary + x });
    assert.ok(at(room.amount).fed.ordTaxable <= top + 0.01 && at(room.amount + 100).fed.ordTaxable > top, `room ${room.amount}`);
    near(room.tax, at(room.amount).total - at(0).total, 0.01);
    assert.ok(room.tax <= 0.12 * room.amount * 1.85 + 1, "taxed at no more than 12%, plus the Social Security it pulls in");
  }
});

test("money parsing and grouping as typed", () => {
  assert.equal(parseMoney("$1,250"), 1250); assert.equal(parseMoney(" 12,000.5 "), 12000.5);
  assert.equal(parseMoney(""), null); assert.equal(parseMoney("abc"), null);
  assert.equal(groupDigits("1234567"), "1,234,567"); assert.equal(groupDigits("$12,34"), "1,234"); assert.equal(groupDigits("1000."), "1,000.");
});

test("Georgia: hand-computed spot checks; exclusion per person by age; Social Security not taxed", () => {
  // married, 66 and 67, retirement income 200,000: exclusion 2 x 65,000, standard deduction 30,000 -> 40,000 x 4.99% = 1,996
  near(stateTax({ state: "GA", filing: "mfj", age: 66, spouseAge: 67, ordinary: 150_000, ltcg: 50_000 }), 1_996, 0.01);
  // spouse 63: 65,000 + 35,000 -> taxable 70,000 -> 3,493
  near(stateTax({ state: "GA", filing: "mfj", age: 66, spouseAge: 63, ordinary: 200_000 }), 3_493, 0.01);
  // single 70: 100,000 - 65,000 - 15,000 = 20,000 -> 998; at 60 no exclusion: 85,000 -> 4,241.50
  near(stateTax({ state: "GA", filing: "single", age: 70, ordinary: 100_000 }), 998, 0.01);
  near(stateTax({ state: "GA", filing: "single", age: 60, ordinary: 100_000 }), 4_241.5, 0.01);
  assert.equal(stateTax({ state: "OH", filing: "single", age: 60, ordinary: 100_000 }), 0);
  // inside a year: pension 250,000, both 71 -> (250,000 - 130,000 - 30,000) x 4.99% = 4,491; adding Social Security changes nothing
  const p = normalize({ ...BASE, state: "GA", age: 70, spouseAge: 70, pension: 250_000, qcd: false, charity: 0 });
  const bal = { brokerage: 0, basis: 0, ira: 0, roth: 0, bank: 0 };
  const a = stepYear(p, bal, F(71, 71, 10_000, { charity: 0 })), b = stepYear(p, bal, F(71, 71, 10_000, { charity: 0, ss: 40_000 }));
  near(a.taxState, 4_491, 0.01); near(b.taxState, 4_491, 0.01); near(a.tax, a.taxFederal + a.taxState, 0.01);
});

test("Georgia: totals include state tax and drive the order choice; other states are unchanged", () => {
  const ga = { ...BASE, state: "GA", pension: 120_000, spending: 140_000 };
  const r = project(ga), oh = project({ ...ga, state: "OH" }), tx = project({ ...ga, state: "TX" });
  const c = r.rows.at(-1).cum;
  assert.ok(c.taxesState > 0); near(c.taxes, c.taxesFederal + c.taxesState, 0.5);
  assert.equal(oh.rows.at(-1).cum.taxesState, 0); near(oh.taxes, tx.taxes, 0.01); near(oh.heirs, tx.heirs, 0.01);
  near(oh.taxes, oh.rows.at(-1).cum.taxesFederal, 0.5);
  assert.ok(r.heirs < oh.heirs, "Georgia tax leaves less");
  for (const o of ORDERS) assert.equal(better(r, projectOrder(normalize(ga), o)), r);
});

test("work income: pay covers spending until the stop age, rises with inflation, is taxed as ordinary income, and the surplus joins the brokerage", () => {
  const c = { ...BASE, age: 60, spouseAge: 60, you: { pay: 150_000, stopAge: 62 }, spouse: {}, spending: 70_000, charity: 0, qcd: false, pension: 0 };
  const r = project({ ...c, first: "brokerage" });
  const f1 = r.rows[1].flows, f2 = r.rows[2].flows, f3 = r.rows[3].flows;
  near(f1.earned, 150_000 * 1.025, 0.01); near(f2.earned, 150_000 * 1.025 ** 2, 0.01); assert.equal(f3.earned, 0);   // works through age 62, none at 63
  assert.ok(r.rows[1].detail.surplus > 0 && r.rows[1].detail.draw.brokerage === 0, "pay covers spending, nothing drawn, surplus saved");
  assert.ok(r.rows[1].detail.taxArgs.ordinary >= f1.earned, "pay is in ordinary income");
  assert.ok(r.rows[3].detail.draw.brokerage > 0, "after the stop age savings pay again");
  near(r.rows[2].cum.earned, f1.earned + f2.earned, 0.01);
  const none = project({ ...c, you: {}, first: "brokerage" });
  assert.ok(r.rows[1].detail.tax > none.rows[1].detail.tax, "pay adds tax");
  assert.ok(r.rows[3].balances.brokerage > none.rows[3].balances.brokerage, "working leaves more saved");
  assert.equal(none.rows.at(-1).cum.earned, 0);
});

test("work income: a spouse's pay has its own stop age; a single plan ignores spouse pay; a stop age at or below today means retired", () => {
  const c = { ...BASE, age: 60, spouseAge: 55, you: { pay: 50_000, stopAge: 60 }, spouse: { pay: 80_000, stopAge: 58 }, charity: 0 };
  const f = (i) => project(c).rows[i].flows;
  assert.equal(f(1).youPay, 0);
  assert.ok(f(1).spousePay > 0 && f(3).spousePay > 0 && f(4).spousePay === 0);
  assert.equal(normalize({ ...c, filing: "single" }).spouse.pay, 0);
  const pc = paycheck(project({ ...c, you: { pay: 90_000, stopAge: 65 } }));
  assert.ok(pc.fromIncome >= 90_000, "pay counts as income, not savings");
});

test("work income: Georgia counts only $5,000 a person of pay toward the retirement exclusion", () => {
  const base = { state: "GA", filing: "single", age: 66, ordinary: 80_000 };
  near(stateTax(base), 0.0499 * (80_000 - 65_000 - 15_000), 0.01);
  near(stateTax({ ...base, earned: 80_000 }), 0.0499 * (80_000 - 5_000 - 15_000), 0.01);
  near(stateTax({ ...base, filing: "mfj", spouseAge: 64, earned: 80_000 }), 0.0499 * (80_000 - 10_000 - 30_000), 0.01);
});

test("custom return: a set rate beats the style, stays within 0% to 12%, and blank falls back to the style", () => {
  const rate = (x) => normalize({ ...BASE, ...x }).rate;
  assert.equal(rate({ rate: 0.1 }), 0.1); assert.equal(normalize({ ...BASE, rate: 0.1 }).style, null);
  assert.equal(rate({ rate: 0 }), 0); assert.equal(rate({ rate: 0.2 }), 0.12); assert.equal(rate({ rate: -0.03 }), 0);
  assert.equal(rate({ rate: "" }), 0.055); assert.equal(rate({ rate: undefined, style: "growth" }), 0.07);
  assert.ok(project({ ...BASE, rate: 0.1 }).heirs > project({ ...BASE, style: "growth" }).heirs, "10% leaves more than 7%");
});
