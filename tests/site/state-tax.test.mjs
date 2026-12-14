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
    if (s.retirement) assert.ok(["exempt", "partial", "taxed"].includes(s.retirement.conversion) && SOURCES[s.retirement.source]);
  }
});
test("the states with no income tax, flat states and graduated states are told apart; 2025-figure states are flagged", () => {
  for (const c of ["AK", "FL", "NV", "NH", "SD", "TN", "TX", "WA", "WY"]) assert.equal(stateKind(c), "none", c);
  for (const c of ["CO", "IL", "PA", "GA", "UT", "NC", "IN", "MI", "AZ", "IA", "KY", "LA", "MS", "OH", "ID"]) assert.equal(stateKind(c), "flat", c);
  for (const c of ["CA", "NY", "NJ", "OR", "HI", "MN", "VT", "WV", "SC", "AR"]) assert.equal(stateKind(c), "graduated", c);
  assert.deepEqual(Object.entries(STATES).filter(([, s]) => s.figures === "2025").map(([c]) => c).sort(), ["ID", "VT"]);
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
test("graduated: California single, hand-added from FTB's published 2026 Schedule X", () => {
  // AGI 100,000 - 5,900 = 94,100; FTB base 3,310.88 at 75,197 + 9.3% of 18,903 (checked against the schedule, not the bracket loop)
  near(stateTax("CA", "single", 94_100), 3_310.88 + 0.093 * 18_903);
  near(stateTax("CA", "single", 94_100), 5_068.859);
  near(stateTaxOnAgi("CA", "single", 100_000), 5_068.859 - 158);   // the $158 personal credit comes off the tax
  // taxable 54,460 sits in the 6% band: FTB base 1,056.74 at 42,861 + 6% of 11,599
  near(stateTax("CA", "single", 54_460), 1_056.74 + 0.06 * 11_599);
  // top steps: FTB base 74,675.27 at 768,213 for 12.3%; the 1% mental health tax adds 1% of the income over 1,000,000
  near(stateTax("CA", "single", 1_000_000), 74_675.27 + 0.123 * (1_000_000 - 768_213));
  near(stateTax("CA", "single", 1_100_000), stateTax("CA", "single", 1_000_000) + 0.133 * 100_000);
  // the conversion: 60,000 other income + 40,000 converted; the credit cancels. Other: 54,100 taxable = 1,056.74 + 6% of 11,239
  const r = stateConversionTax({ code: "CA", status: "single", other: 60_000, taxed: 40_000 });
  near(r.extra, 5_068.859 - (1_056.74 + 0.06 * 11_239)); assert.equal(r.exempt, false); assert.equal(r.kind, "graduated"); assert.equal(r.figures, "2026");
});
test("married filing jointly uses its own brackets and deduction, not the single ones doubled by hand", () => {
  // CA MFJ AGI 200,000 - 11,800 = 188,200: FTB Schedule Y base 6,621.76 at 150,394 + 9.3% of 37,806
  near(stateTax("CA", "mfj", 188_200), 6_621.76 + 0.093 * 37_806);
  near(stateTaxOnAgi("CA", "mfj", 200_000), 10_137.718 - 316);
  assert.ok(stateTax("CA", "single", 188_200) > stateTax("CA", "mfj", 188_200));
  assert.equal(stateDeduction("CA", "mfj", 200_000), 11_800); assert.equal(stateDeduction("CA", "single", 200_000), 5_900);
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
  // the $94,701 to $97,600 smoothing deduction: 270 at 95,000, 10 at 97,600, none at 97,601 (Act 1 of 2026)
  near(stateTax("AR", "single", 95_000), 94 + 0.037 * 90_300 - 270); near(stateTax("AR", "single", 97_600), 94 + 0.037 * 92_900 - 10); near(stateTax("AR", "single", 97_601), 94 + 0.037 * 92_901);
  near(stateTax("AR", "single", 94_700), 112 + 144 + 353.6 + 0.037 * 68_300);
  // UT single AGI 50,000: 4.45% less the 966 credit reduced by 1.3% of the AGI over 18,213
  near(stateTaxOnAgi("UT", "single", 50_000), 2_225 - (966 - 0.013 * (50_000 - 18_213)));
  near(stateTaxOnAgi("UT", "single", 120_000), 5_340);   // credit gone
  // SC: the SCIAD ($15,000 single) is cut by 15,000 x (AGI - 40,000) / 55,000, rounded down to $10; at AGI 80,000 the cut is 10,909 -> 10,900, deduction 4,100
  assert.equal(stateDeduction("SC", "single", 60_000), 9_550); assert.equal(stateDeduction("SC", "single", 40_000), 15_000); assert.equal(stateDeduction("SC", "single", 95_000), 0);
  assert.equal(stateDeduction("SC", "single", 80_000), 4_100); assert.equal(stateDeduction("SC", "mfj", 130_000), 30_000 - 13_630);
  // 60,000 AGI: taxable 50,450 = (5.21% x 50,450) - 966, the same as 1.99% of 30,000 + 5.21% of the rest
  near(stateTaxOnAgi("SC", "single", 60_000), 0.0521 * 50_450 - 966);
  near(stateTaxOnAgi("SC", "single", 80_000), 0.0199 * 30_000 + 0.0521 * (80_000 - 4_100 - 30_000));
  near(stateTaxOnAgi("SC", "mfj", 50_000), 0.0199 * 20_000);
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
  near(ca.stateTax, 5_068.859 - (1_056.74 + 0.06 * 11_239)); assert.equal(ca.stateDetail.code, "CA");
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
test("2026 law changes from the state's own text: Georgia 4.99% with the new $15,000 / $30,000 deduction; Maine, Massachusetts and North Dakota 2026 tables", () => {
  // GA single AGI 70,000: (70,000 - 15,000) x 4.99%; joint (70,000 - 30,000) x 4.99%
  near(stateTaxOnAgi("GA", "single", 70_000), 55_000 * 0.0499); near(stateTaxOnAgi("GA", "mfj", 70_000), 40_000 * 0.0499);
  // ME single AGI 90,000: 90,000 - 15,700 - 5,300 = 69,000 -> 5.8% of 27,400 + 6.75% of 37,450 + 7.15% of 4,150
  near(stateTaxOnAgi("ME", "single", 90_000), 0.058 * 27_400 + 0.0675 * 37_450 + 0.0715 * 4_150);
  // ME MFJ AGI 150,000: 150,000 - 31,400 - 10,600 = 108,000 -> 5.8% of 54,850 + 6.75% of 53,150
  near(stateTaxOnAgi("ME", "mfj", 150_000), 0.058 * 54_850 + 0.0675 * 53_150);
  // MA single AGI 100,000: (100,000 - 4,400) x 5%; the 9% step starts at 1,107,750: 5% of it plus 9% of the 92,250 above
  near(stateTaxOnAgi("MA", "single", 100_000), 4_780); near(stateTax("MA", "single", 1_200_000), 0.05 * 1_107_750 + 0.09 * 92_250);
  // ND single: 0% to 49,575, 1.95% to 250,400 then base 3,916.09 + 2.5% (the form's own base amount, 1.95% x 200,825 = 3,916.09)
  near(stateTax("ND", "single", 100_000), 0.0195 * 50_425); near(stateTax("ND", "single", 300_000), 3_916.09 + 0.025 * 49_600, 0.1);
  near(stateTax("ND", "mfj", 304_850), 4_329.98, 0.1);
  // UT: 4.45% flat, credit 966 phased out from 18,213 (2025 start)
  near(stateTaxOnAgi("UT", "single", 30_000), 0.0445 * 30_000 - (966 - 0.013 * (30_000 - 18_213)));
  // WV: the first rate is 2.11% after the 5% cut
  near(stateTax("WV", "single", 10_000), 211);
});
test("fixes from the state-source pass: Arizona and Louisiana deductions, Alabama's stepped deduction, Oregon's 2026 indexed figures", () => {
  near(stateTaxOnAgi("AZ", "single", 100_000), 0.025 * (100_000 - 16_100)); near(stateTaxOnAgi("AZ", "mfj", 100_000), 0.025 * (100_000 - 32_200));
  near(stateTaxOnAgi("LA", "single", 80_000), 0.03 * (80_000 - 12_838)); near(stateTaxOnAgi("LA", "mfj", 80_000), 0.03 * (80_000 - 25_676));
  // AL single: $3,000 to AGI 25,999, then $25 less per $500 (2,975 at 26,000), $2,500 from 35,500; plus the $1,500 exemption. Joint: $8,500 down to $5,000 by $175 per $500
  assert.equal(stateDeduction("AL", "single", 25_999), 4_500); assert.equal(stateDeduction("AL", "single", 26_000), 4_475); assert.equal(stateDeduction("AL", "single", 35_500), 4_000);
  assert.equal(stateDeduction("AL", "mfj", 25_999), 11_500); assert.equal(stateDeduction("AL", "mfj", 26_499), 11_325); assert.equal(stateDeduction("AL", "mfj", 90_000), 8_000);
  // AL single AGI 40,000: taxable 36,000 = 2% of 500 + 4% of 2,500 + 5% of 33,000
  near(stateTaxOnAgi("AL", "single", 40_000), 10 + 100 + 1_650);
  // OR single AGI 50,000: taxable 47,100 = 4.75% of 4,550 + 6.75% of 6,850 + 8.75% of 35,700, less the $260 credit
  near(stateTaxOnAgi("OR", "single", 50_000), 216.125 + 462.375 + 3_123.75 - 260);
});
test("states whose own text says the retirement breaks do not reach a conversion are 'taxed' and the conversion adds its full tax; verified notes name a source", () => {
  for (const c of ["MD", "NC", "MA", "KS", "OH", "MT"]) {
    assert.equal(STATES[c].retirement.conversion, "taxed", c); assert.equal(STATES[c].retirement.verified, true, c);
    assert.ok(stateConversionTax({ code: c, status: "single", other: 60_000, taxed: 50_000 }).extra > 0, c);
  }
  // MA single: 5% of the conversion
  near(stateConversionTax({ code: "MA", status: "single", other: 60_000, taxed: 50_000 }).extra, 2_500);
  // every note marked verified names a state source that is not the secondary one
  for (const [c, s] of Object.entries(STATES)) if (s.retirement?.verified) assert.notEqual(s.retirement.source, "SEC", c);
  // IA is partial (age 55) but its own guidance names Roth conversion income
  assert.equal(STATES.IA.retirement.verified, true); assert.match(STATES.IA.retirement.note, /Roth conversion income/);
});
