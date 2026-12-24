// Every calculator answers with the best choice it can see, not only the ones the visitor typed (the Owner's rule, 2026-12-17).
// A page with number boxes is either listed in BEST, with a check that its answer never loses to anything else it could have said,
// or in NO_CHOICE with the reason it recommends nothing. A new calculator fails here until it is in one of them. Invented values only.
import test from "node:test";
import assert from "node:assert/strict";
import { readFile, readdir } from "node:fs/promises";
import * as W from "../../site/js/roth-wait.mjs";
import * as P from "../../site/js/property-answer.mjs";
import { gapAt } from "../../site/js/property-model.mjs";
import { project, better, ORDERS } from "../../site/js/retire-model.mjs";

const site = new URL("../../site/", import.meta.url);
const NO_CHOICE = {
  "try/": "Shows how the visitor's own mix did against an index. It recommends nothing.",
  "pricing/": "Shows what a better return would be worth, at the rate the visitor picks. It recommends nothing.",
  "signup/": "A sign-up form, not a calculator.",
};
const BEST = {
  // The verdict names the best of converting now, waiting, keeping it and the best split, and the split is the best of every pairing tried.
  "roth/": () => {
    for (const status of ["single", "mfj"]) for (const income of [0, 60_000, 200_000]) for (const lateIncome of [0, 100_000]) for (const amount of [30_000, 300_000]) for (const withdrawRate of [0.12, 0.24]) for (const fromOutside of [true, false]) {
      const q = { status, income, lateIncome, amount, withdrawRate, fromOutside, year: 2030, years: 20, growth: 0.06 }, c = W.allChoices(q), [top] = W.ranked(c);
      for (const v of Object.values(c.values)) assert.ok(top.value >= v, JSON.stringify(q));
      assert.ok(W.bestSplit(q).value >= Math.max(...Object.values(c.values)) - amount * 0.001 - 1, JSON.stringify(q));
    }
  },
  // The verdict names the side that ends with more, and the break-even rent is where that changes.
  "property/": () => {
    for (const mode of ["live", "rent"]) for (const state of ["CA", "own"]) for (const price of [400_000, 1_500_000]) for (const rent of [1_500, 4_000, 12_000]) for (const years of [2, 10, 30]) {
      const i = P.example(mode, { state, price, down: price / 4, rent, years }), gap = gapAt(i), be = P.breakEven(i), v = P.verdict(i, gap, be), name = `${mode} ${state} ${price} ${rent} ${years}`;
      assert.equal(/^(Close call: buying|Buying)/.test(v.text), gap > 0, `${name}: ${v.text}`);
      if (be.kind === "at") { assert.equal(rent > be.rent, gap > 0, name); assert.ok(gapAt({ ...i, rent: be.rent + 5 }) > 0 && gapAt({ ...i, rent: Math.max(0, be.rent - 5) }) <= 0, name); }
      else assert.equal(be.kind === "always", gap > 0, name);
    }
  },
  // The plan shown is the best withdrawal order: no other order lasts longer or leaves more.
  "retire/": () => {
    for (const ira of [100_000, 600_000]) for (const spending of [40_000, 90_000]) for (const brokerage of [0, 300_000]) {
      const r = project({ filing: "mfj", state: "OH", age: 66, spouseAge: 64, you: { receiving: true, ss: 24_000 }, spouse: { receiving: false, ss: 15_000 }, pension: 0, ira, roth: 20_000, brokerage, basis: "", bank: 30_000, spending, charity: 0, style: "balanced" });
      assert.equal(r.alternatives.length, ORDERS.length - 1);
      for (const a of r.alternatives) assert.equal(better(r, a), r, `${ira} ${spending} ${brokerage}: ${a.order} beats ${r.order}`);
    }
  },
};

async function pagesWithNumbers(dir = "") {
  const out = [];
  for (const e of await readdir(new URL(dir, site), { withFileTypes: true })) {
    if (!e.isDirectory()) continue;
    const page = `${dir}${e.name}/`;
    if (["plus-demo", "mothership-demo", "download", "js", "css", "data", "img"].includes(e.name)) continue;
    const html = await readFile(new URL(`${page}index.html`, site), "utf8").catch(() => "");
    const scripts = await Promise.all([...html.matchAll(/<script[^>]*src="([^"]+\.m?js)[^"]*"/g)].map((m) => readFile(new URL(m[1], new URL(page, site)), "utf8").catch(() => "")));
    if (/inputmode="?(numeric|decimal)|type="?(number|range)/.test(html + scripts.join("\n")) || /inputmode: ?"(numeric|decimal)"|type: ?"(number|range)"/.test(scripts.join("\n"))) out.push(page);
    out.push(...await pagesWithNumbers(page));
  }
  return out;
}

test("every page with number boxes is a listed calculator, or says why it recommends nothing", async () => {
  const found = await pagesWithNumbers();
  assert.ok(found.includes("roth/") && found.includes("retire/"), found.join(","));
  assert.deepEqual(found.filter((p) => !BEST[p] && !NO_CHOICE[p]), [], "add the page to BEST with a check, or to NO_CHOICE with a reason");
});
for (const [page, check] of Object.entries(BEST)) test(`${page}: the answer is the best choice the page can see`, check);
