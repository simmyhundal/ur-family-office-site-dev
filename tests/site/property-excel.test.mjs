// The property spreadsheet gives the page's own answer: as downloaded, and after someone types over its inputs. Invented values only.
import test from "node:test";
import assert from "node:assert/strict";
import * as A from "../../site/js/property-answer.mjs";
import * as X from "../../site/js/property-excel.mjs";
import { run, RULES } from "../../site/js/property-model.mjs";
import { TABLES } from "../../site/js/roth-model.mjs";
import { STATES } from "../../site/js/state-tax-2026.mjs";

const CASES = {
  "home, California": ["live", {}],
  "home, another state": ["live", { state: "own", stateRate: 4 }],
  "home, married, 60/40": ["live", { status: "mfj", income: 320000, alt: "mix" }],
  "home, sold after 2030": ["live", { years: 6 }],
  "home, gain above the exclusion": ["live", { price: 2500000, down: 900000, home: 7, years: 20 }],
  "home, all cash": ["live", { down: 1200000, rate: 0 }],
  "home, selling investments": ["live", { source: "invest", gain: 70 }],
  "home, high income": ["live", { income: 1400000, other: 40000 }],
  "home, sold after one year": ["live", { years: 1 }],
  "home, own investment": ["live", { alt: "own", sp: 5, div: 1, bondInt: 3 }],
  "rental, California": ["rent", {}],
  "rental, another state, married": ["rent", { state: "own", status: "mfj", income: 90000 }],
  "rental, losses saved": ["rent", { rent: 2500, income: 260000, years: 15 }],
  "rental, cost segregation": ["rent", { seg: "on", years: 8 }],
  "rental, professional": ["rent", { seg: "on", losses: "all", status: "mfj", income: 700000 }],
  "rental, 1031 exchange": ["rent", { source: "exchange", deferred: 400000 }],
  "rental, pays down the loan": ["rent", { use: "loan", rent: 9000, years: 25 }],
  "rental, all cash, kept as cash": ["rent", { price: 900000, down: 900000, rate: 0, use: "cash", alt: "world" }],
  "rental, falling prices": ["rent", { infl: -1, home: -4, years: 40 }],
};
for (const [name, [mode, over]] of Object.entries(CASES)) test(`workbook matches the page: ${name}`, () => {
  const i = A.example(mode, over); assert.deepEqual(X.mismatch(i, X.workbook(i).answer()), []);
});

test("typing over the inputs gives what the page gives for them", () => {
  const change = (mode, from, typed, to, stress) => {
    const w = X.workbook(A.example(mode, from)); for (const [k, v] of Object.entries(typed)) w.type(k, v);
    const j = A.example(mode, { ...from, ...to }); assert.deepEqual(X.mismatch(j, w.answer(), stress), [], JSON.stringify(typed));
  };
  change("live", {}, { state: "Another state", stateRate: 0.03, income: 90000 }, { state: "own", stateRate: 3, income: 90000 });
  change("live", {}, { status: "Married filing jointly", down: 1200000, years: 22 }, { status: "mfj", down: 1200000, rate: 0, years: 22 });
  change("live", { down: 1200000, rate: 0, rateTyped: 6 }, { down: 400000 }, { down: 400000, rate: 6 });
  change("live", {}, { infl: 0.05, alt: A.ALTS.mix.t }, { infl: 5, alt: "mix" });
  change("rent", {}, { seg: "Yes", losses: "I’m a real-estate professional", income: 500000 }, { seg: "on", losses: "all", income: 500000 });
  change("rent", {}, { source: "Another rental (1031 exchange)", deferred: 250000, use: "Pay down loan" }, { source: "exchange", deferred: 250000, use: "loan" });
  change("rent", {}, { xPrices: 0.2, xStocks: 0.3, xRepair: 40000, xYear: 3, xRefi: 0.02 }, {}, { prices: 0.2, stocks: 0.3, repair: 40000, repairYear: 3, refi: 2 });
});

test("every tax figure in the workbook is the model's own", () => {
  const { book } = X.workbook(A.example("live")), seen = new Set([...book.sheets.get("Tax tables").cells.values()].map((c) => c.v));
  for (const s of ["single", "mfj"]) {
    const f = TABLES["2027"][s], c = STATES.CA[s];
    for (const v of [f.std, ...f.ltcg, ...f.brackets.flat().filter((x) => x != null), c.std, c.credit, ...c.from.flat(), RULES.exclusion[s], RULES.niitFrom[s]]) assert.ok(seen.has(v), `${s} ${v}`);
  }
  for (const v of [RULES.debtCap, RULES.CA.debtCap, RULES.CA.assessGrow, RULES.salt.cap, RULES.life]) assert.ok(seen.has(v), String(v));
});

test("formulas use only functions that Excel and Google Sheets share, with no lost cells", () => {
  const ok = new Set(["MIN", "MAX", "ABS", "INT", "LN", "ROUND", "ROUNDUP", "IF", "AND", "OR", "FIXED", "INDEX", "MATCH", "SUMPRODUCT"]);
  for (const mode of ["live", "rent"]) { const w = X.workbook(A.example(mode)); w.answer();
    assert.deepEqual([...w.book.sheets.keys()], ["Answer", "Inputs", "Year by year", "Tax tables", "Working", "Notes"]);
    for (const [name, s] of w.book.sheets) for (const [ref, c] of s.cells) { if (!c.f) continue;
      for (const [, fn] of c.f.replace(/"[^"]*"/g, "").matchAll(/([A-Z]+)\(/g)) assert.ok(ok.has(fn), `${name} ${ref}: ${fn}`);
      assert.ok(c.f.length < 8000, `${name} ${ref} is too long for Excel`); assert.ok(typeof c.v === "string" || Number.isFinite(c.v), `${name} ${ref}: ${c.v}`); assert.ok(!/undefined|NaN/.test(c.f), `${name} ${ref}`); } }
});

test("the download is a real zip with a plain name, and is refused when it would not match", async () => {
  const f = await X.makeFile(A.example("rent")); assert.equal(f.name, "should-i-buy-rental.xlsx"); assert.deepEqual(f.off, []);
  const b = new Uint8Array(await f.blob.arrayBuffer()); assert.deepEqual([...b.slice(0, 4)], [0x50, 0x4b, 3, 4]);
  const i = A.example("live"), a = X.workbook(i).answer(); a.series[0][10] += 2; assert.equal(X.mismatch(i, a).length, 1);
});
