// Pricing: "How much is better investing worth?" (simple yearly drag model) and "Good to know", both from plans.json.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { growth, paidFutureValue, worthModel, worthText, faqHtml, fill, pctLabel, signedMoney } from "../../site/js/worth.mjs";

const site = new URL("../../site/", import.meta.url);
const data = JSON.parse(await readFile(new URL("data/plans.json", site), "utf8"));
const family = data.plans.find((p) => p.id === "family");
const code = (await readFile(new URL("js/worth.mjs", site), "utf8")) + (await readFile(new URL("pricing/index.html", site), "utf8"));
const near = (a, b, tol = 1e-6) => assert.ok(Math.abs(a - b) < tol, `${a} vs ${b}`);
const unq = (s) => s.replace(/&#39;/g, "'");

test("growth: value × (1 + r × (1 − tax)) each year", () => {
  const v = growth(1000, 0.1, 0.5, 2);  // 5% after tax
  assert.equal(v.length, 3); near(v[1], 1050); near(v[2], 1102.5);
  assert.deepEqual(growth(500, 0.07, 0, 0), [500]);
});

test("paid future value: a payment at the start of each year, compounded at the after-tax rate", () => {
  near(paidFutureValue(100, 0.1, 0, 2), 100 * 1.1 + 100 * 1.21);
  const g = 1 + 0.05 * 0.8, n = 20;
  near(paidFutureValue(670, 0.05, 0.2, n), (670 * g * (g ** n - 1)) / (g - 1));  // closed form
  near(paidFutureValue(670, 0, 0.2, 3), 2010);
});

test("worthModel: two lines, gain, plan total; unusable inputs give null", () => {
  const m = worthModel({ start: 100000, ret: 0.05, increase: 0.01, tax: 0.2, years: 20, annual: 670 });
  near(m.today.at(-1), 100000 * 1.04 ** 20); near(m.better.at(-1), 100000 * 1.048 ** 20);
  near(m.gain, m.better.at(-1) - m.today.at(-1)); assert.equal(m.total, 13400);
  for (const bad of [{ start: 0 }, { tax: 1.2 }, { ret: NaN }, { ret: -0.01 }, { years: 0 }])
    assert.equal(worthModel({ start: 1, ret: 0.05, increase: 0.01, tax: 0.2, years: 5, annual: 670, ...bad }), null, JSON.stringify(bad));
});

test("formatting helpers", () => {
  assert.equal(pctLabel(1), "1%"); assert.equal(pctLabel(1.5), "1.5%"); assert.equal(pctLabel(0.25), "0.25%");
  assert.equal(signedMoney(1234.4), "+$1,234"); assert.equal(signedMoney(-50), "−$50");
  assert.equal(fill("{a} and {b}", { a: 1 }), "1 and {b}");
});

test("worth copy comes from plans.json: title, labels, line names, result line, (i) text, disclaimer", () => {
  const w = data.worth;
  assert.equal(w.title, "How much is better investing worth?");
  assert.equal(w.disclaimer, "A hypothetical illustration, not a prediction or advice.");
  assert.deepEqual(w.defaults, { start: 100000, ret: 5, increase: 1, tax: 20, years: 20, year_options: [10, 20, 30] });
  assert.equal(data.plans.find((p) => p.id === w.plan), family);
  const m = worthModel({ start: 100000, ret: 0.05, increase: 0.015, tax: 0.2, years: 20, annual: family.price_annual_usd });
  const t = worthText(w, family, { increase: 1.5, years: 20 }, m);
  assert.equal(t.better, "+1.5% a year", "the label follows the Increase input");
  assert.equal(t.today, w.line_today);
  assert.match(t.result, /^Better investing: \+\$[\d,]+ after 20 years\. Family over 20 years: \$13,400\.$/);
  assert.equal(t.costTip, "$670 × 20 years = $13,400. Invested at your return today after tax instead, that money would grow to $20,749.");
  for (const s of [t.better, t.today, w.title, w.line_better, w.line_today]) assert.doesNotMatch(s, /UFO/, "a calculator, not a performance claim");
  for (const s of [w.title, w.disclaimer, "Better investing", w.model_tip, ...Object.values(w.labels)]) assert.ok(!code.includes(s), `hard-coded: ${s}`);
});

test("Family's numeric prices match the displayed strings", () => {
  assert.equal(`$${family.price_annual_usd}/year`, family.price_annual);
  assert.equal(`$${family.price_monthly_usd}/month`, family.price_monthly);
});

test("Good to know renders from plans.json; the first answer follows the checkout link", () => {
  const { faq } = data;
  assert.equal(faq.title, "Good to know");
  assert.equal(faq.items.length, 6);
  const html = unq(faqHtml(faq, family, false, "../"));
  for (const it of faq.items) assert.ok(html.includes(`<h3>${it.q}</h3>`), it.q);
  assert.match(html, /No\. Reserve Family and we'll email you when it's ready\. You pay then, on Stripe's secure page\./);
  assert.match(html, /\$67 a month, or \$670 a year, which saves you \$134\./);
  assert.match(html, /<a href="\.\.\/signup\/">Email us<\/a> within 30 days for a full refund, no questions asked\./);
  const paid = unq(faqHtml(faq, family, true, "../"));
  assert.match(paid, /Yes, on Stripe's secure page\. If we can't deliver what you paid for, we refund you in full\./);
  assert.doesNotMatch(paid, /Reserve Family/);
  for (const it of faq.items) assert.ok(!code.includes(it.q), `hard-coded in the page: ${it.q}`);
});

test("Family checkout: two Stripe buttons from site.json once set; Reserve is the fallback; the FAQ says you pay today", async () => {
  const { planAction, checkoutOptions } = await import("../../site/js/plans.mjs");
  const { mergeConfig } = await import("../../site/js/config.mjs");
  const cfg = mergeConfig(JSON.parse(await readFile(new URL("data/site.json", site), "utf8")));
  const opts = checkoutOptions(family, cfg.checkout_urls);
  assert.deepEqual(opts.map((o) => o.label), ["$67 a month", "$670 a year"]);
  for (const o of opts) assert.match(o.href, /^https:\/\/buy\.stripe\.com\//);
  assert.equal(opts[0].href, cfg.checkout_urls.family_monthly); assert.equal(opts[1].href, cfg.checkout_urls.family_annual);
  const a = planAction(family, cfg.checkout_urls, "../");
  assert.equal(a.mode, "checkout"); assert.equal(a.note, undefined, "no 'No payment today' once the links are set");
  const empty = planAction(family, {}, "../");
  assert.equal(empty.mode, "signup"); assert.equal(empty.label, "Reserve"); assert.equal(empty.note, family.reserve_note);
  assert.match(unq(faqHtml(data.faq, family, a.mode === "checkout", "../")), /<p>Yes, on Stripe's secure page\./);
  const page = await readFile(new URL("pricing/index.html", site), "utf8");
  assert.match(page, /target="_blank" rel="noopener noreferrer">\$\{esc\(o\.label\)\}/, "each price opens Stripe in a new tab");
  assert.match(page, /faqHtml\(all\.faq, fp, planAction\(fp, cfg\.checkout_urls\)\.mode === "checkout"/);
});
