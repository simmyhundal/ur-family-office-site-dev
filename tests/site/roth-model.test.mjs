// The Roth conversion page's model (site/js/roth-model.mjs). Invented values only; the tax figures are checked by hand.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { TABLES, tablesFor, federalTax, taxableShare, taxedPart, convert, snapPoints, bracketMarks, barLayout, headline, line, compare, CHECKLIST, METHOD, DISCLAIMER } from "../../site/js/roth-model.mjs";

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
  assert.equal(headline(r), "Converting $60,000 in 2026 would cost about $5,240 in federal tax, 8.7% of what you convert.");
});
test("inside the standard deduction a conversion costs nothing", () => {
  const r = convert({ ...base, ordinary: 0, amount: 32_200 });
  assert.equal(r.extra, 0); assert.equal(headline(r), "Converting $32,200 in 2026 would cost no federal tax.");
  assert.equal(headline(convert({ ...base, ordinary: 0, amount: 0 })), "Pick an amount to convert to see the tax it adds.");
});
test("a conversion that stays inside the standard deduction says its last dollar is taxed at 0%, not 10%", () => {
  // single, $5,000 of other income + $10,000 converted = $15,000, under the $16,100 deduction; Tax-Calculator, the hand script and DaveManuel.com all show $0 tax; FedRateCalc reports a 0% marginal rate inside the deduction
  const r = convert({ year: "2026", status: "single", ordinary: 5_000, gains: 30_000, amount: 10_000 });
  assert.equal(r.extra, 0); assert.equal(r.with.rate, 0);
  assert.equal(headline(r), "Converting $10,000 in 2026 would cost no federal tax.");
  assert.equal(line(r), "Your last converted dollar is taxed at 0%.");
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
  const r = convert({ ...base, ordinary: 30_000, gains: 5_000, amount: 50_000 }), L = barLayout(r);
  assert.deepEqual(L.segments.map((s) => s.key), ["other", "converted", "gains"]);
  let at = 0; for (const s of L.segments) { assert.ok(Math.abs(s.left - at) < 1e-9); at = s.left + s.width; } assert.ok(at <= 100.0001);
  assert.equal(L.zones[0].label, "Standard deduction"); assert.ok(L.zones.every((z) => z.width > 0 && z.left + z.width <= 100.0001));
  assert.ok(L.alt.startsWith("2026. Income stack: $30,000 of other income, $50,000 of taxed conversion, $5,000 of long-term gains"));
  assert.deepEqual(bracketMarks("2026", "mfj")[1], { rate: 0.10, gross: 32_200 + 24_800 });
});
test("the checklist and disclaimer are all there", () => {
  const text = CHECKLIST.join(" ") + METHOD.join(" ");
  for (const w of ["December 31", "cannot be undone", "5-year clock", "outside the IRA", "IRMAA", "ACA", "Form 8606", "CPA"]) assert.ok(text.includes(w), w);
  assert.match(DISCLAIMER, /not tax advice/);
});
test("the page exists with a shared shell, the retirement check's styles file pattern and no tracking", () => {
  const html = readFileSync(new URL("../../site/roth/index.html", import.meta.url), "utf8");
  assert.ok(html.includes("Should I convert to a Roth?") && html.includes('src="../js/roth-ui.mjs"') && html.includes('href="../css/roth.css"'));
  assert.ok(!/https?:\/\/(?!simmyhundal\.github\.io)/.test(html.replace(/<svg[\s\S]*?<\/svg>/g, "")), "no outside requests");
});
