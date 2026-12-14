// State income tax for the Roth page (site/js/state-tax-2026.mjs and its wiring into roth-model.mjs). Invented incomes; the tax figures are checked by hand
// from the state tables in the data file.
import test from "node:test";
import assert from "node:assert/strict";
import { STATES, STATE_LIST, SOURCES, stateKind, stateTax, stateDeduction, stateTaxOnAgi, stateConversionTax } from "../../site/js/state-tax-2026.mjs";
import { convert } from "../../site/js/roth-model.mjs";

const near = (a, b, eps = 0.01) => assert.ok(Math.abs(a - b) < eps, `${a} vs ${b}`);
const retireStates = async () => (await import("../../site/js/retire-model.mjs")).STATES;

test("all 50 states and DC are there, in the same list the retirement check uses, each with a source and both filing columns", async () => {
  const codes = Object.keys(STATES).sort();
  assert.equal(codes.length, 51);
  assert.deepEqual(codes, (await retireStates()).map(([c]) => c).sort());
  assert.equal(STATE_LIST.length, 51);
  for (const [code, s] of Object.entries(STATES)) {
    assert.ok(s.name && s.sources.length && s.sources.every((k) => SOURCES[k]?.url && SOURCES[k]?.date), code);
    for (const st of ["single", "mfj"]) {
      const c = s[st]; assert.ok(c && Array.isArray(c.from), `${code} ${st}`);
      assert.ok(c.from.every(([x, r], i) => r >= 0 && r <= 0.14 && (i === 0 ? x === 0 : x > c.from[i - 1][0])), `${code} ${st} brackets ascend from 0`);
    }
    assert.ok(["2026", "2025"].includes(s.figures));
    if (s.retirement) assert.ok(["exempt", "partial"].includes(s.retirement.conversion) && SOURCES[s.retirement.source]);
  }
});
test("the states with no income tax, flat states and graduated states are told apart; 2025-figure states are flagged", () => {
  for (const c of ["AK", "FL", "NV", "NH", "SD", "TN", "TX", "WA", "WY"]) assert.equal(stateKind(c), "none", c);
  for (const c of ["CO", "IL", "PA", "GA", "UT", "NC", "IN", "MI", "AZ", "IA", "KY", "LA", "MS", "OH", "ID"]) assert.equal(stateKind(c), "flat", c);
  for (const c of ["CA", "NY", "NJ", "OR", "HI", "MN", "VT", "WV", "SC", "AR"]) assert.equal(stateKind(c), "graduated", c);
  assert.deepEqual(Object.entries(STATES).filter(([, s]) => s.figures === "2025").map(([c]) => c).sort(), ["CA", "ID", "MA", "ME", "ND", "VT"]);
  assert.equal(stateKind("ZZ"), null);
});
test("no-tax states: TX and FL owe nothing, however big the income or conversion", () => {
  for (const c of ["TX", "FL"]) for (const st of ["single", "mfj"]) {
    assert.equal(stateTax(c, st, 500_000), 0); assert.equal(stateTaxOnAgi(c, st, 500_000), 0);
    assert.equal(stateConversionTax({ code: c, status: st, other: 80_000, taxed: 200_000 }).extra, 0);
  }
});
test("flat states: Colorado 4.4% after the federal-size deduction; Pennsylvania 3.07% with no deduction; Illinois loses its exemption above $250,000", () => {
  // CO single: AGI 100,000 - 16,100 = 83,900 x 4.4%
  near(stateTaxOnAgi("CO", "single", 100_000), 3_691.60);
  near(stateTaxOnAgi("PA", "single", 80_000), 2_456);
  // IL single: (60,000 - 2,925) x 4.95%; over the cutoff no exemption
  near(stateTaxOnAgi("IL", "single", 60_000), 2_825.2125);
  assert.equal(stateDeduction("IL", "single", 250_000), 2_925); assert.equal(stateDeduction("IL", "single", 250_001), 0);
  assert.equal(stateDeduction("IL", "mfj", 400_000), 5_850);
});
test("graduated: California single, hand-added from its table", () => {
  // AGI 100,000 - 5,540 = 94,460: 1% of 11,079 + 2% of 15,185 + 4% of 15,188 + 6% of 16,090 + 8% of 15,182 + 9.3% of 21,736
  near(stateTax("CA", "single", 94_460), 110.79 + 303.70 + 607.52 + 965.40 + 1_214.56 + 2_021.448);
  near(stateTax("CA", "single", 94_460), 5_223.418);
  near(stateTaxOnAgi("CA", "single", 100_000), 5_223.418 - 153);   // the $153 personal credit comes off the tax
  // taxable 54,460 sits in the 6% band: 110.79 + 303.70 + 607.52 + 6% of 13,008
  near(stateTax("CA", "single", 54_460), 110.79 + 303.70 + 607.52 + 780.48);
  // the conversion: 60,000 other income + 40,000 converted; the credit cancels
  const r = stateConversionTax({ code: "CA", status: "single", other: 60_000, taxed: 40_000 });
  near(r.extra, 5_223.418 - 1_802.49); assert.equal(r.exempt, false); assert.equal(r.kind, "graduated"); assert.equal(r.figures, "2025");
});
test("married filing jointly uses its own brackets and deduction, not the single ones doubled by hand", () => {
  // CA MFJ taxable 188,920: 1% of 22,158 + 2% of 30,370 + 4% of 30,376 + 6% of 32,180 + 8% of 30,364 + 9.3% of 43,472
  near(stateTax("CA", "mfj", 188_920), 221.58 + 607.40 + 1_215.04 + 1_930.80 + 2_429.12 + 4_042.896);
  near(stateTaxOnAgi("CA", "mfj", 200_000), 10_446.836 - 306);
  assert.ok(stateTax("CA", "single", 188_920) > stateTax("CA", "mfj", 188_920));
  assert.equal(stateDeduction("CA", "mfj", 200_000), 11_080); assert.equal(stateDeduction("CA", "single", 200_000), 5_540);
  // a state whose MFJ brackets are the single ones: DE
  assert.deepEqual(STATES.DE.mfj.from, STATES.DE.single.from);
  // head of household has no column of its own and uses single
  assert.equal(stateTaxOnAgi("CA", "hoh", 100_000), stateTaxOnAgi("CA", "single", 100_000));
});
test("zero bands: Mississippi taxes only above $10,000, Ohio above $26,050; Arkansas switches tables above $94,700; Utah's credit phases out", () => {
  near(stateTax("MS", "single", 10_000), 0); near(stateTax("MS", "single", 20_000), 400);
  near(stateTax("OH", "single", 26_050), 0); near(stateTax("OH", "mfj", 36_050), 275);
  // AR low table at 50,000: 2% of 5,600 + 3% of 4,800 + 3.4% of 10,400 + 3.7% of 23,600; above 94,700: 2% of 4,700 + 3.7% of the rest
  near(stateTax("AR", "single", 50_000), 112 + 144 + 353.6 + 873.2);
  near(stateTax("AR", "single", 100_000), 94 + 3_526.1);
  // UT single AGI 50,000: 4.45% less the 966 credit reduced by 1.3% of the AGI over 18,213
  near(stateTaxOnAgi("UT", "single", 50_000), 2_225 - (966 - 0.013 * (50_000 - 18_213)));
  near(stateTaxOnAgi("UT", "single", 120_000), 5_340);   // credit gone
  near(stateTaxOnAgi("SC", "single", 80_000), 0.0199 * 30_000 + 0.0521 * (80_000 - 8_350 - 30_000));
  // WV 5% cut: 2.11% of 10,000 + 2.81% of 15,000 + 3.16% of 15,000 + 4.22% of 20,000 + 4.58% of 10,000
  near(stateTax("WV", "single", 70_000), 211 + 421.5 + 474 + 844 + 458);
});
test("retirement-exempt states: IL, PA and MS do not tax the conversion; a graduated or flat state next door does", () => {
  for (const c of ["IL", "PA", "MS"]) {
    const r = stateConversionTax({ code: c, status: "single", other: 60_000, taxed: 50_000 });
    assert.equal(r.exempt, true); assert.equal(r.extra, 0); assert.equal(r.without, r.with); assert.equal(STATES[c].retirement.verified, true);
  }
  // CO single, 60,000 other + 50,000 converted: both above the deduction, so 50,000 x 4.4%
  const co = stateConversionTax({ code: "CO", status: "single", other: 60_000, taxed: 50_000 });
  assert.equal(co.exempt, false); near(co.extra, 2_200);
  // age- and cap-limited breaks are notes only: the tax is still charged
  for (const c of ["IA", "NY", "GA", "KY"]) { assert.equal(STATES[c].retirement.conversion, "partial"); assert.ok(stateConversionTax({ code: c, status: "single", other: 60_000, taxed: 50_000 }).extra > 0); }
  assert.equal(stateConversionTax({ code: "ZZ", status: "single" }), null);
});
test("convert(): a state code adds the state's own tax; the flat rate stays as the override; no code keeps today's behavior", () => {
  const base = { year: "2026", status: "single", ordinary: 60_000, gains: 0, amount: 40_000 };
  const none = convert(base), ca = convert({ ...base, stateCode: "CA" });
  assert.equal(none.stateTax, 0); assert.equal(none.stateDetail, null); assert.equal(ca.extra, none.extra);
  near(ca.stateTax, 5_223.418 - 1_802.49); assert.equal(ca.stateDetail.code, "CA");
  near(ca.effective, (ca.extra + ca.stateTax) / 40_000, 1e-9);
  // the typed flat rate wins over a chosen state
  const flat = convert({ ...base, stateCode: "CA", state: 0.05 }); near(flat.stateTax, 2_000); assert.equal(flat.stateDetail, null);
  // TX = 0, IL = 0 (exempt), unknown code = flat rate behavior (0)
  assert.equal(convert({ ...base, stateCode: "TX" }).stateTax, 0); assert.equal(convert({ ...base, stateCode: "IL" }).stateTax, 0);
  assert.equal(convert({ ...base, stateCode: "ZZ" }).stateTax, 0);
  // the pro-rata taxed part, not the amount, is what the state sees; gains sit in the state's income too
  near(convert({ ...base, stateCode: "CO", taxed: 10_000 }).stateTax, 440);
  near(convert({ ...base, stateCode: "CO", gains: 20_000 }).stateTax, 1_760);
  // married joint
  const j = convert({ ...base, status: "mfj", ordinary: 120_000, amount: 80_000, stateCode: "CA" });
  near(j.stateTax, stateTaxOnAgi("CA", "mfj", 200_000) - stateTaxOnAgi("CA", "mfj", 120_000));
});
