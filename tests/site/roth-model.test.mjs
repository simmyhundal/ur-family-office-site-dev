// The Roth conversion page's model (site/js/roth-model.mjs). Invented values only; the tax figures are checked by hand.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { TABLES, tablesFor, federalTax, taxableShare, taxedPart, convert, convertOrKeep, verdict, verdictParts, barScale, chartSpec, shareText, gainsRateFor, savingsTip, PAY_TIP, CONSIDER, WITHDRAW_TIP, incomeTip, GAINS_TIP, lineSeries, breakEvenLine, snapPoints, bracketMarks, barLayout, headline, line, compare, CHECKLIST, METHOD, DISCLAIMER, EXAMPLE_WITHDRAW_RATE, GAINS_SEGMENT } from "../../site/js/roth-model.mjs";
import { LOGO_SVG } from "../../site/js/share-image.mjs";

const base = { year: "2026", status: "mfj", state: 0 };
const iras = [{ balance: 100_000, kind: "ira" }, { balance: 50_000, kind: "401k" }];

test("tables: seven rates, sorted limits, an open top, and a higher standard deduction in 2027; 2027 is the IRS's own", () => {
  for (const y of Object.keys(TABLES)) for (const st of ["mfj", "single", "hoh"]) {
    const t = TABLES[y][st], lim = t.brackets.map((b) => b[0]);
    assert.deepEqual(t.brackets.map((b) => b[1]), [0.10, 0.12, 0.22, 0.24, 0.32, 0.35, 0.37]);
    assert.equal(lim.at(-1), null); assert.deepEqual(lim.slice(0, -1), [...lim.slice(0, -1)].sort((a, b) => a - b));
    assert.ok(t.ltcg[0] > 0 && t.ltcg[0] < t.ltcg[1]);
  }
  for (const st of ["mfj", "single", "hoh"]) assert.ok(TABLES["2027"][st].std >= TABLES["2026"][st].std);
  assert.equal(TABLES["2027"].mfj.std, 33_200); assert.equal(TABLES["2027"].mfj.brackets[0][0], 25_600); assert.deepEqual(TABLES["2027"].mfj.ltcg, [102_100, 633_600]);
  assert.equal(TABLES["2027"].estimated, false);
});
test("2026 agrees with the retirement check's tables (one set of figures across the site)", async () => {
  const { TAX_2026 } = await import("../../site/js/retire-model.mjs");
  for (const st of ["mfj", "single"]) {
    const t = tablesFor("2026", st);
    assert.equal(t.std, TAX_2026.standard[st]); assert.deepEqual(t.lt, TAX_2026.ltcg[st]);
    assert.deepEqual(t.ord, TAX_2026.brackets[st]);
  }
});
test("hand-computed: $20,000 income + $60,000 converted, MFJ 2026", () => {
  // taxable 80,000 - 32,200 = 47,800: 10% of 24,800 + 12% of 23,000 = 2,480 + 2,760
  const r = convert({ ...base, ordinary: 20_000, gains: 10_000, amount: 60_000 });
  assert.equal(Math.round(r.without.tax), 0); assert.equal(Math.round(r.extra), 5_240);
  assert.ok(Math.abs(r.effective - 5_240 / 60_000) < 1e-9); assert.equal(r.with.rate, 0.12); assert.equal(r.lostZero, 0);
  assert.equal(headline(r), "$5,240 in extra federal tax to convert $60,000 in 2026: 8.7% of the amount.");
});
test("inside the standard deduction a conversion costs nothing", () => {
  const r = convert({ ...base, ordinary: 0, amount: 32_200 });
  assert.equal(r.extra, 0); assert.equal(headline(r), "$0 in extra federal tax to convert $32,200 in 2026.");
  assert.equal(headline(convert({ ...base, ordinary: 0, amount: 0 })), "Pick an amount to convert to see the tax it adds.");
});
test("a conversion that stays inside the standard deduction says its last dollar is taxed at 0%, not 10%", () => {
  // single, $5,000 of other income + $10,000 converted = $15,000, under the $16,100 deduction; Tax-Calculator, the hand script and DaveManuel.com all show $0 tax; FedRateCalc reports a 0% marginal rate inside the deduction
  const r = convert({ year: "2026", status: "single", ordinary: 5_000, gains: 30_000, amount: 10_000 });
  assert.equal(r.extra, 0); assert.equal(r.with.rate, 0);
  assert.equal(headline(r), "$0 in extra federal tax to convert $10,000 in 2026.");
  assert.equal(line(r), "The last dollar you convert is taxed at 0%.");
  assert.equal(convert({ ...base, ordinary: 0, amount: 32_200 }).with.rate, 0); assert.equal(convert({ ...base, ordinary: 0, amount: 32_300 }).with.rate, 0.10);
});
test("a conversion can push gains out of the 0% rate, and the line says so", () => {
  // 50,000 of gains are 0% alone; with 100,000 converted 18,900 pay 15%: 2,480 + 5,160 + 2,835 = 10,475
  const r = convert({ ...base, ordinary: 0, gains: 50_000, amount: 100_000 });
  assert.equal(Math.round(r.extra), 10_475); assert.equal(Math.round(r.lostZero), 18_900);
  assert.match(line(r), /It also moves \$18,900 of 2026 gains out of the 0% rate\./);
});
test("a spare standard deduction shelters gains", () => {
  const t = tablesFor("2026", "mfj");
  assert.equal(federalTax(t, 10_000, 20_000).tax, 0); assert.equal(Math.round(federalTax(t, 10_000, 30_000).taxablePref), 7_800);
});
test("state tax is a flat rate on the taxed part, added to the rate on the amount", () => {
  const a = convert({ ...base, ordinary: 20_000, amount: 60_000 }), b = convert({ ...base, state: 0.05, ordinary: 20_000, amount: 60_000 });
  assert.equal(a.extra, b.extra); assert.equal(Math.round(b.stateTax), 3_000); assert.ok(Math.abs(b.effective - (a.extra + 3_000) / 60_000) < 1e-9);
});
test("pro-rata: after-tax basis makes part of an IRA conversion tax-free; a 401(k) is taxed in full", () => {
  assert.equal(taxableShare(iras, 20_000), 0.8); assert.equal(taxableShare(iras, 0), 1); assert.equal(taxableShare(iras, 999_999), 0);
  assert.equal(taxedPart(100_000, [iras[0]], iras, 20_000), 80_000);
  assert.equal(taxedPart(150_000, iras, iras, 20_000), 50_000 + 100_000 * 0.8);
  assert.equal(taxedPart(0, iras, iras, 0), 0);
});
test("snap points land on the edge they name and never past it", () => {
  const i = { year: "2026", status: "mfj", ordinary: 20_000 }, s = snapPoints(i, 500_000), at = (k) => s.find((x) => x.key === k).amount;
  assert.deepEqual(s.map((x) => x.key), ["std", "b0", "b1", "b2", "b3"]); assert.equal(at("std"), 12_200); assert.equal(at("b0"), 37_000);
  assert.equal(s[0].label, "Tax-free");
  const edge = convert({ ...base, ordinary: 20_000, amount: at("b0") }), over = convert({ ...base, ordinary: 20_000, amount: at("b0") + 1_000 });
  assert.equal(edge.with.rate, 0.10); assert.equal(over.with.rate, 0.12);
  assert.deepEqual(snapPoints(i, 20_000).map((x) => x.key), ["std"]);
  assert.equal(snapPoints({ ...i, taxedShare: 0.5 }, 500_000)[0].amount, 24_400);
  // an income that is not a round number: still never past the edge
  for (const sp of snapPoints({ year: "2026", status: "mfj", ordinary: 35_450 }, 500_000)) {
    const r = convert({ ...base, ordinary: 35_450, amount: sp.amount }), top = { std: 0, b0: 0.10, b1: 0.12, b2: 0.22, b3: 0.24 }[sp.key];
    assert.ok(r.with.rate <= top + 1e-9, `${sp.key}: ${r.with.rate}`);
  }
});
test("this year against next: the same amount at each year's income and tables", () => {
  const i = { status: "mfj", amount: 60_000 };
  const a = convert({ ...i, year: "2026", ordinary: 20_000 }), b = convert({ ...i, year: "2027", ordinary: 120_000 });
  assert.match(compare(a, b), /^Converting in 2026 costs about \$[\d,]+ less than in 2027\.$/); assert.match(compare(b, a), /^Waiting until 2026 would cost about/);
  assert.ok(convert({ ...i, year: "2027", ordinary: 20_000 }).extra < a.extra, "2027 tables are a little wider");
  const z = { status: "mfj", amount: 10_000, ordinary: 0 };
  assert.equal(compare(convert({ ...z, year: "2026" }), convert({ ...z, year: "2027" })), "Converting in 2026 or 2027 costs about the same.");
  assert.match(line(a, b), /12% in 2026 and 22% in 2027/);
});
test("the bar: segments and zones are percentages of one axis, in order, with a plain-words description", () => {
  const r = convert({ ...base, ordinary: 30_000, gains: 60_000, amount: 50_000 }), L = barLayout(r);  // the conversion pushes some gains out of 0%, so the gains segment is drawn
  assert.deepEqual(L.segments.map((s) => s.key), ["other", "converted", "gains"]);
  let at = 0; for (const s of L.segments) { assert.ok(Math.abs(s.left - at) < 1e-9); at = s.left + s.width; } assert.ok(at <= 100.0001);
  assert.equal(L.zones[0].label, "Standard deduction"); assert.ok(L.zones.every((z) => z.width > 0 && z.left + z.width <= 100.0001));
  assert.ok(L.alt.startsWith("2026. Income stack: $30,000 of other income, $50,000 of taxed conversion, $60,000 of long-term gains"));
  assert.deepEqual(bracketMarks("2026", "mfj")[1], { rate: 0.10, gross: 32_200 + 24_800 });
});
test("the checklist and disclaimer are all there", () => {
  const text = CHECKLIST.join(" ") + METHOD.join(" ") + CONSIDER.join(" ");
  for (const w of ["December 31", "cannot be undone", "five-year clock", "from savings", "IRMAA", "ACA", "Form 8606", "CPA"]) assert.ok(text.includes(w), w);
  assert.match(DISCLAIMER, /not tax advice/);
});
test("the page exists with a shared shell, the retirement check's styles file pattern and no tracking", () => {
  const html = readFileSync(new URL("../../site/roth/index.html", import.meta.url), "utf8");
  assert.ok(html.includes("Should I convert to a Roth?") && html.includes('src="../js/roth-ui.mjs"') && html.includes('href="../css/roth.css"'));
  assert.ok(!/https?:\/\/(?!simmyhundal\.github\.io)/.test(html.replace(/<svg[\s\S]*?<\/svg>/g, "")), "no outside requests");
});

// ---- Cross-check, 2026-12-14: the same invented cases run through four independent engines, and all agreed to the dollar ----
// Engines: (1) PSL Tax-Calculator 6.8.5 (current law, tax year 2026; 2027 is its own projection, so 2027 rows use the IRS figures instead);
// (2) a hand script written from the IRS tables, using the Form 1040 Qualified Dividends and Capital Gain Tax Worksheet layout
// (Rev. Proc. 2025-32 for 2026, Rev. Proc. 2026-35 for 2027); (3) the DaveManuel.com Roth conversion calculator ("Federal income tax" row,
// before and after); (4) for the no-gains cases also Wealthtender's and FedRateCalc's Roth conversion calculators.
// Columns: id, year, status, other income, long-term gains, amount converted, taxed part, tax without, tax with, marginal rate on the last
// converted dollar, long-term gains pushed out of the 0% band.
const CROSS = [
  ["A", 2026, "single", 12000, 0, 20000, 20000, 0, 1660, 0.12, 0], // Single, low income, partly tax-free
  ["B", 2026, "mfj", 60000, 0, 40000, 40000, 2840, 7640, 0.12, 0], // MFJ, mid, fills 12%
  ["C", 2026, "single", 85000, 0, 60000, 60000, 9870, 23534, 0.24, 0], // Single, high, into 22%/24%
  ["D", 2026, "mfj", 180000, 0, 100000, 100000, 21940, 44668, 0.24, 0], // MFJ, high, into 22%/24%
  ["E", 2026, "mfj", 50000, 30000, 60000, 60000, 1780, 10175, 0.12, 8900], // MFJ, $30k LTCG pushed out of 0%
  ["F", 2026, "single", 40000, 20000, 30000, 30000, 2620, 9570, 0.22, 20000], // Single, $20k LTCG, straddles 0/15%
  ["G", 2026, "single", 30000, 0, 50000, 40000, 1420, 6570, 0.22, 0], // Single, pro-rata: $200k IRA pool, $40k basis, convert $50k
  ["H1", 2026, "single", 45000, 0, 40000, 40000, 3220, 9870, 0.22, 0], // This vs next (single): 2026 income $45k
  ["H2", 2027, "single", 90000, 0, 40000, 40000, 10689.5, 19575, 0.24, 0], // This vs next (single): 2027 income $90k
  ["I", 2026, "mfj", 90000, 40000, 80000, 80000, 6440, 25740, 0.22, 40000], // MFJ, $40k LTCG, converts into 15% gains + 22%
  ["J", 2026, "single", 5000, 30000, 10000, 10000, 0, 0, null, 0], // Single, ordinary below std deduction, $30k LTCG sheltered by spare deduction
  ["K", 2026, "hoh", 40000, 10000, 30000, 30000, 1585, 5148, 0.12, 0], // Head of household, $10k LTCG
  ["L", 2026, "mfj", 600000, 100000, 200000, 200000, 153973.5, 226268.5, 0.35, 0], // MFJ, high: 32/35% brackets, gains into 20% band
  ["M", 2027, "single", 45000, 10000, 30000, 30000, 3152, 8889.5, 0.22, 10000], // Single 2027, $10k LTCG pushed out of 0%
  ["N", 2026, "single", 400000, 0, 300000, 300000, 103134.25, 209000.25, 0.37, 0], // Single, very high: into 35%/37%
];
test("cross-check: federal tax with and without a conversion matches Tax-Calculator, the IRS tables and three web calculators", () => {
  for (const [id, year, status, ordinary, gains, amount, taxed, without, withC, marginal, lostZero] of CROSS) {
    const r = convert({ year: String(year), status, ordinary, gains, amount, taxed });
    assert.ok(Math.abs(r.without.tax - without) < 0.51, `${id} tax without: ${r.without.tax} vs ${without}`);
    assert.ok(Math.abs(r.with.tax - withC) < 0.51, `${id} tax with: ${r.with.tax} vs ${withC}`);
    assert.ok(Math.abs(r.extra - (withC - without)) < 0.51, `${id} extra`);
    assert.ok(Math.abs(r.effective - (withC - without) / amount) < 1e-3, `${id} effective rate`);
    if (marginal !== null) assert.equal(r.with.rate, marginal, `${id} marginal rate`);
    assert.ok(Math.abs(r.lostZero - lostZero) < 0.51, `${id} gains pushed out of 0%: ${r.lostZero} vs ${lostZero}`);
  }
});
test("cross-check: pro-rata ($40,000 after-tax in $200,000 of IRAs) taxes $40,000 of a $50,000 conversion, as Form 8606 says", () => {
  const pool = [{ balance: 200_000, kind: "ira" }];
  assert.equal(taxableShare(pool, 40_000), 0.8); assert.equal(taxedPart(50_000, pool, pool, 40_000), 40_000);
  const r = convert({ year: "2026", status: "single", ordinary: 30_000, amount: 50_000, taxed: taxedPart(50_000, pool, pool, 40_000) });
  assert.equal(Math.round(r.extra), 5_150); assert.ok(Math.abs(r.effective - 0.103) < 1e-9);
});
test("cross-check: this year against next (single, $40,000 converted) agrees with the IRS 2026 and 2027 tables", () => {
  const a = convert({ year: "2026", status: "single", ordinary: 45_000, amount: 40_000 }), b = convert({ year: "2027", status: "single", ordinary: 90_000, amount: 40_000 });
  assert.equal(Math.round(a.extra), 6_650); assert.equal(Math.round(b.extra), 8_886);
  assert.equal(compare(a, b), "Converting in 2026 costs about $2,236 less than in 2027.");
});

test("convert or keep, worked by hand: $100,000, $12,000 tax paid from outside, 2 years at 10%, 22% at withdrawal, 15% on the side account's growth", () => {
  // grows to 121,000. Keep: 121,000 x 0.78 = 94,380, plus the 12,000 invested outside: 14,520 - 15% x 2,520 = 14,142, so 108,522. Convert: 121,000.
  const c = convertOrKeep({ amount: 100_000, tax: 12_000, years: 2, growth: 0.10, withdrawRate: 0.22 });
  assert.equal(Math.round(c.keepValue), 108_522); assert.equal(Math.round(c.convertValue), 121_000); assert.equal(Math.round(c.diff), 12_478); assert.equal(c.better, "convert");
  assert.equal(verdict(c), "Converting leaves you about $12,478 more after tax at withdrawal.");
  // the gains rate that goes with a 22% withdrawal rate is 15%; the rate where the two meet (12%) has a 0% gains rate, so the savings keep all 14,520: 14,520 / 121,000 = 12%
  assert.equal(c.gainsRate, 0.15); assert.ok(Math.abs(c.breakEven - 0.12) < 1e-9); assert.equal(breakEvenLine(c), "Converting wins if your tax rate when you withdraw is above about 12.0%.");
  // at the break-even rate the two end level
  const e = convertOrKeep({ amount: 100_000, tax: 12_000, years: 2, growth: 0.10, withdrawRate: c.breakEven });
  assert.ok(Math.abs(e.diff) < 1e-6);
});
test("convert or keep: tax paid from inside the conversion shrinks the Roth; with no growth the break-even rate is the tax rate on the amount", () => {
  const c = convertOrKeep({ amount: 100_000, tax: 12_000, years: 2, growth: 0.10, withdrawRate: 0.22, fromOutside: false });
  assert.equal(Math.round(c.convertValue), 106_480); assert.equal(Math.round(c.keepValue), 94_380); assert.equal(Math.round(c.diff), 12_100); assert.ok(Math.abs(c.breakEven - 0.12) < 1e-9);
  const z = convertOrKeep({ amount: 100_000, tax: 22_000, years: 0, growth: 0.06, withdrawRate: 0.22, fromOutside: false });
  assert.ok(Math.abs(z.breakEven - 0.22) < 1e-9); assert.ok(Math.abs(z.diff) < 1e-6);
});
test("convert or keep: a lower rate at withdrawal means keeping wins, and after-tax money is not taxed again on withdrawal", () => {
  const k = convertOrKeep({ amount: 100_000, tax: 22_000, years: 10, growth: 0.06, withdrawRate: 0.10 });
  assert.equal(k.better, "keep"); assert.match(verdict(k), /^Keeping it leaves you about \$[\d,]+ more after tax at withdrawal\.$/);
  // $80,000 of the $100,000 is taxed ($20,000 after-tax money), no growth, 24%, tax $9,000 paid from inside: keep 100,000 - 24% x 80,000 = 80,800; convert 91,000
  const b = convertOrKeep({ amount: 100_000, taxed: 80_000, tax: 9_000, years: 0, growth: 0, withdrawRate: 0.24, fromOutside: false });
  assert.equal(Math.round(b.keepValue), 80_800); assert.equal(Math.round(b.convertValue), 91_000); assert.ok(Math.abs(b.breakEven - 0.1125) < 1e-9);
});
test("convert or keep: nothing to compare gives no break-even, and a tie reads 'about the same'", () => {
  assert.equal(convertOrKeep({ amount: 0, tax: 0, withdrawRate: 0.2 }).breakEven, null); assert.equal(breakEvenLine(convertOrKeep({ amount: 0, tax: 0, withdrawRate: 0.2 })), "");
  assert.match(verdict(convertOrKeep({ amount: 100_000, tax: 0, years: 0, growth: 0, withdrawRate: 0 })), /about the same/);
});
test("fine print holds the owner's old-401(k) and backdoor items", () => {
  assert.ok(METHOD.some((m) => m.startsWith("Old 401(k)s: you can usually convert one by rolling it into a Traditional IRA first")));
  assert.ok(METHOD.some((m) => m.startsWith("Backdoor Roth: putting money you didn't deduct")));
});

test("verdict parts name the money phrase and the year you withdraw", () => {
  const c = convertOrKeep({ amount: 100_000, tax: 12_000, years: 2, growth: 0.10, withdrawRate: 0.22 });
  assert.deepEqual(verdictParts(c, 2046), { key: "Converting leaves you about $12,478 more", rest: " after tax by 2046." });
  const k = convertOrKeep({ amount: 100_000, tax: 22_000, years: 10, growth: 0.06, withdrawRate: 0.10 });
  assert.match(verdictParts(k, 2036).key, /^Keeping it leaves you about \$[\d,]+ more$/);
});
test("an old 401(k) can be converted but stays out of the pro-rata share", () => {
  // $100,000 of IRAs holding $20,000 after-tax money, plus a $100,000 old 401(k). Converting all $200,000: the 401(k) is taxed in full,
  // the IRA part by the IRA pool alone (80% taxable), so 100,000 + 80,000 = 180,000. The 401(k) does not dilute the share.
  const all = [{ balance: 100_000, kind: "ira" }, { balance: 100_000, kind: "401k" }];
  assert.equal(taxableShare(all, 20_000), 0.8); assert.equal(Math.round(taxedPart(200_000, all, all, 20_000)), 180_000);
  // converting only the 401(k) is fully taxed whatever the basis; converting only the IRA is 80% taxed
  assert.equal(taxedPart(100_000, [all[1]], all, 20_000), 100_000); assert.equal(Math.round(taxedPart(100_000, [all[0]], all, 20_000)), 80_000);
});
test("the owner's wording: tip, considerations and the replaced fine-print items", () => {
  assert.match(WITHDRAW_TIP, /^Your rate later is often higher than you'd expect\./); assert.equal(CONSIDER.length, 5);
  assert.ok(CONSIDER[0].startsWith("Medicare premiums: if you're 63 or older"));
  assert.ok(METHOD.some((m) => m.startsWith("Backdoor Roth:") && m.includes("401(k)s don't count in that proportion, and this tool does the same.")));
  assert.ok(METHOD.includes("Tax tables cover 2026 and 2027 only.")); assert.ok(CHECKLIST.some((m) => m.startsWith("Five-year rule:")));
});

test("line series: keep starts above convert by the tax when paid from savings, below when paid from the IRA, and ends at the verdict's figures", () => {
  // $100,000, $12,000 tax, 2 years at 10%: savings case keep starts 112,000, convert 100,000; both grow x1.21; keep steps down to 108,522
  const c = convertOrKeep({ amount: 100_000, tax: 12_000, years: 2, growth: 0.10, withdrawRate: 0.22 }), l = lineSeries(c);
  assert.deepEqual(l.points.map((p) => p.t), [0, 1, 2]);
  assert.equal(Math.round(l.points[0].keep), 112_000); assert.equal(Math.round(l.points[0].convert), 100_000);
  assert.equal(Math.round(l.points[2].convert), 121_000); assert.equal(Math.round(l.keepBeforeTax), 135_520);
  assert.equal(l.convertEnd, c.convertValue); assert.equal(l.keepEnd, c.keepValue); assert.equal(Math.round(l.keepEnd), 108_522);
  assert.match(l.alt, /^Converting wins if your tax rate when you withdraw is above about 12\.0%\. Over 2 years at 10% a year\. Convert: taxed when you convert, \$12,000 from savings; the Roth grows from \$100,000 to \$121,000\. Keep: the Traditional IRA plus savings kept starts at \$112,000 and grows to \$135,520, then drops to \$108,522 after tax when you withdraw\.$/);
  const i = lineSeries(convertOrKeep({ amount: 100_000, tax: 12_000, years: 2, growth: 0.10, withdrawRate: 0.22, fromOutside: false }));
  assert.equal(Math.round(i.points[0].convert), 88_000); assert.equal(Math.round(i.points[0].keep), 100_000); assert.equal(Math.round(i.keepBeforeTax), 121_000); assert.equal(Math.round(i.keepEnd), 94_380);
  assert.equal(lineSeries(convertOrKeep({ amount: 100_000, tax: 12_000, years: 0, growth: 0.1, withdrawRate: 0.2 })).points.length, 1);
});
test("the income, gains and withdrawal tips", () => {
  assert.match(incomeTip("mfj"), /^Both spouses' income added together:/); assert.match(incomeTip("single"), /^Your income: wages/); assert.equal(incomeTip("hoh"), incomeTip("single"));
  assert.match(GAINS_TIP, /^Long-term capital gains and qualified dividends you expect each year, in dollars, as on your last tax return\.$/); assert.match(WITHDRAW_TIP, /Required withdrawals from your traditional IRA start at 73 \(75 if born in 1960 or later\), Social Security/);
});

test("the savings are taxed at the gains rate that goes with the withdrawal rate: 0% up to 12%, 15% from 22% to 35%, 20% from 37%", () => {
  for (const [rate, g] of [[0, 0], [0.10, 0], [0.12, 0], [0.22, 0.15], [0.24, 0.15], [0.35, 0.15], [0.37, 0.20], [0.40, 0.20]]) assert.equal(gainsRateFor(rate), g, `${rate}`);
  // $100,000, $12,000 tax from savings, 2 years at 10%: at 10% (gains 0%) the savings keep all 14,520, so keep = 121,000 x 0.90 + 14,520 = 123,420 and keeping wins by 2,420
  const low = convertOrKeep({ amount: 100_000, tax: 12_000, years: 2, growth: 0.10, withdrawRate: 0.10 });
  assert.equal(low.gainsRate, 0); assert.equal(Math.round(low.keepValue), 123_420); assert.equal(Math.round(low.diff), -2_420); assert.equal(low.better, "keep");
  // at 37% (gains 20%): 121,000 x 0.63 = 76,230, plus 14,520 - 20% x 2,520 = 14,016, so 90,246
  const high = convertOrKeep({ amount: 100_000, tax: 12_000, years: 2, growth: 0.10, withdrawRate: 0.37 });
  assert.equal(high.gainsRate, 0.20); assert.equal(Math.round(high.keepValue), 90_246);
  assert.match(savingsTip(0.15), /^Includes the savings you kept by not paying the tax now\. If you don't convert, the money you'd have paid in tax stays in your savings, invested\. It grows at the same yearly rate, and when you sell, the growth is taxed as a long-term capital gain: 15% here, the gains rate that goes with your tax rate when you withdraw\.$/);
  assert.match(savingsTip(0), /gain: 0% here,/); assert.match(savingsTip(0.2), /gain: 20% here,/);
  assert.match(PAY_TIP, /^Yes: you pay the conversion's tax from cash outside the Traditional IRA, so the whole amount reaches the Roth\. No: the tax is held back/);
});
test("with gains above $0, the Fills snaps and All give the right total (ordinary income fills the brackets first, gains stack on top)", () => {
  // MFJ 2026, $60,000 other income, $40,000 of gains, $300,000 of IRAs. Alone: taxable 27,800 ordinary (2,840 tax), the gains sit under the 0% limit.
  const base = { year: "2026", status: "mfj", ordinary: 60_000, gains: 40_000 };
  const snaps = snapPoints({ year: "2026", status: "mfj", ordinary: 60_000 }, 300_000), fill12 = snaps.find((s) => s.key === "b1");
  assert.equal(fill12.amount, 73_000);  // 32,200 + 100,800 - 60,000: the snaps follow the ordinary bracket, gains do not move them
  // Fills 12%: ordinary taxable 100,800 = 2,480 + 9,120 = 11,600, and the 40,000 of gains are now above the 98,900 limit: 15% = 6,000. Extra = 17,600 - 2,840 = 14,760
  const r = convert({ ...base, amount: 73_000 });
  assert.equal(Math.round(r.extra), 14_760); assert.equal(r.with.rate, 0.12); assert.equal(Math.round(r.lostZero), 40_000);
  // All: 327,800 taxable = 2,480 + 9,120 + 24,332 + 27,936 = 63,868, plus 6,000 on the gains, less 2,840 = 67,028
  const all = convert({ ...base, amount: 300_000 });
  assert.equal(Math.round(all.extra), 67_028); assert.equal(Math.round(all.without.tax), 2_840); assert.equal(Math.round(all.with.tax), 69_868);
});

test("the tax-this-year bar keeps one scale: every amount is drawn against the 'All' width, so only the converted segment grows", () => {
  const base = { year: "2026", status: "mfj", ordinary: 60_000, gains: 0 };
  const all = convert({ ...base, amount: 300_000 }), scale = barScale(all);
  const a = barLayout(convert({ ...base, amount: 20_000 }), scale), b = barLayout(convert({ ...base, amount: 120_000 }), scale);
  assert.deepEqual(a.zones, b.zones);  // the bracket zones do not move
  const conv = (l) => l.segments.find((s) => s.key === "converted");
  assert.ok(conv(b).width > conv(a).width); assert.equal(a.segments.find((s) => s.key === "other").width, b.segments.find((s) => s.key === "other").width);
  assert.ok(Math.abs(conv(b).left + conv(b).width - 100 * (60_000 + 120_000) / scale) < 1e-9);
});
test("the chart spec and the share text: dollars, or only shares of the amount converted when amounts are hidden", () => {
  const c = convertOrKeep({ amount: 100_000, tax: 12_000, years: 2, growth: 0.10, withdrawRate: 0.22 });
  const d = chartSpec(c, "2026", 2028), h = chartSpec(c, "2026", 2028, { hide: true });
  assert.equal(d.lines[0].end.text, "$121,000"); assert.equal(h.lines[0].end.text, "1.2×"); assert.equal(h.tickFmt(0), "0×");
  assert.equal(d.start.label, "Taxed when you convert: $12,000 from savings"); assert.equal(h.start.label, "Taxed when you convert: 12.0% of the amount from savings");
  assert.equal(d.step.label, "Taxed when you withdraw"); assert.doesNotMatch(h.alt, /\$\d/);
  const t = shareText({ keep: c, status: "Single", income: 60_000, year: 2028, hide: true });
  assert.deepEqual(t.head, { key: "Converting leaves you about 12% more", rest: " after tax by 2028." });
  assert.deepEqual(t.facts, [{ label: "Tax now", value: "12%" }, { label: "Break-even", value: "12.0%" }, { label: "Years", value: "2" }]);
  assert.doesNotMatch(JSON.stringify(t), /\$\d/); assert.match(t.assumptions, /Percentages are of the amount converted\./);
  const r = shareText({ keep: c, status: "Single", income: 60_000, year: 2028, hide: false });
  assert.equal(r.head.key, "Converting leaves you about $12,478 more"); assert.equal(r.facts[0].value, "$12,000");
  assert.equal(r.assumptions, "Single, income $60,000, converting $100,000, 10% growth, 22% tax rate at withdrawal, tax paid from savings: yes.");
  const tie = convertOrKeep({ amount: 100_000, tax: 12_000, years: 2, growth: 0.10, withdrawRate: 0.12 });
  assert.equal(shareText({ keep: tie, status: "Single", income: 0, year: 2028 }).head.key, "Converting and keeping leave you about the same");
});

test("the bar shows the gains segment only when the conversion pushes gains out of the 0% rate", () => {
  // mfj, 50,000 of gains are 0% alone. Converting 10,000 leaves them at 0%: no segment. Converting 100,000 pushes some to 15%: the segment appears, with its plain label.
  const kept = convert({ ...base, ordinary: 0, gains: 50_000, amount: 10_000 }), pushed = convert({ ...base, ordinary: 0, gains: 50_000, amount: 100_000 });
  assert.equal(kept.lostZero, 0); assert.ok(pushed.lostZero > 0);
  assert.deepEqual(barLayout(kept).segments.map((s) => s.key), ["converted"]);
  const L = barLayout(pushed); assert.deepEqual(L.segments.map((s) => s.key), ["converted", "gains"]);
  assert.equal(L.segments.find((s) => s.key === "gains").label, GAINS_SEGMENT); assert.equal(GAINS_SEGMENT, "Gains, taxed at their own lower rate");
  assert.deepEqual(barLayout(convert({ ...base, ordinary: 20_000, gains: 0, amount: 100_000 })).segments.map((s) => s.key), ["other", "converted"]);  // no gains at all: no segment
  assert.match(readFileSync(new URL("../../site/roth/index.html", import.meta.url), "utf8"), /<li id="key-gains"><i class="sw-gains"><\/i>Gains, taxed at their own lower rate<\/li>/);
});
test("the example tax rate at withdrawal is 22%, in the placeholder and as the default before anything is typed", () => {
  assert.equal(EXAMPLE_WITHDRAW_RATE, 0.22);
  const ui = readFileSync(new URL("../../site/js/roth-ui.mjs", import.meta.url), "utf8");
  assert.match(ui, /: EXAMPLE_WITHDRAW_RATE;/); assert.doesNotMatch(ui, /now\.with\.rate/);
});
test("the share image's logo is the site header's mark", () => {
  const strip = (x) => x.replace(/\s+/g, "").replace(/role="img"|aria-label="[^"]*"/g, "");
  assert.equal(strip(LOGO_SVG), strip(readFileSync(new URL("../../site/img/logo.svg", import.meta.url), "utf8")).replace("<svgxmlns=", "<svgxmlns=").replace(/^<svg/, "<svg"), "inlined logo differs from site/img/logo.svg");
});
