// Pricing: "How much is better investing worth?" (simple yearly drag model) and "Good to know", both from plans.json.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { growth, paidFutureValue, worthModel, worthText, faqHtml, fill, pctLabel, signedMoney, keyHtml } from "../../site/js/worth.mjs";
import { displayPlans } from "../../site/js/config.mjs";

const site = new URL("../../site/", import.meta.url);
const data = JSON.parse(await readFile(new URL("data/plans.json", site), "utf8"));
const siteJson = JSON.parse(await readFile(new URL("data/site.json", site), "utf8"));
// As the pricing page shows it: the displayed name is product name + "Family" (site.json product_name, plans.json display).
const family = displayPlans(data.plans, siteJson.product_name).find((p) => p.id === "family");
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
  near(m.net, m.gain - m.fv, 1e-6);  // after fees: the gain minus what the fees would have grown to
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
  assert.deepEqual(w.defaults, { start: 100000, ret: 5, increase: 1, tax: 20, years: 20, year_options: [10, 20, 30, 40] });
  assert.equal(w.plan, family.id);
  for (const l of Object.values(w.labels)) assert.doesNotMatch(l, /\(\$\)|\(%|%\)/, "units sit inside the boxes, not in the labels");
  assert.deepEqual(w.units, { start: ["$", ""], ret: ["", "%"], increase: ["", "%"], tax: ["", "%"] });
  const m = worthModel({ start: 100000, ret: 0.05, increase: 0.015, tax: 0.2, years: 20, annual: family.price_annual_usd });
  const t = worthText(w, family, { increase: 1.5, years: 20 }, m);
  assert.equal(t.better, "+1.5% a year", "the label follows the Increase input");
  assert.equal(t.today, w.line_today);
  assert.match(t.result, /^\[\[\$[\d,]+ more after fees\]\] over 20 years, if you earn 1\.5% a year more\.$/, "leads with the net after fees");
  assert.match(t.costTip, /^Better investing adds \$[\d,]+\. UFO Family costs \$670 × 20 years = \$13,400; invested at your return today after tax, that would grow to \$20,749\. After fees = \$[\d,]+ minus \$20,749\.$/);
  assert.match(keyHtml(t.result), /^<span class="key-figure">\$[\d,]+ more after fees<\/span> over 20 years/, "the net is the site's key figure");
  // 40 years, defaults: the net after fees, worked by hand (gain 100,000 × (1.048^40 − 1.04^40) minus the fees' future value).
  const m40 = worthModel({ start: 100000, ret: 0.05, increase: 0.01, tax: 0.2, years: 40, annual: 670 });
  near(m40.net, 100000 * (1.048 ** 40 - 1.04 ** 40) - (670 * 1.04 * (1.04 ** 40 - 1)) / 0.04, 1e-6);
  assert.match(worthText(w, family, { increase: 1, years: 40 }, m40).result, /^\[\[\$105,990 more after fees\]\] over 40 years/);
  // When fees outweigh the gain, it says so; never "−$X more".
  const small = worthModel({ start: 20000, ret: 0.05, increase: 0.01, tax: 0.2, years: 10, annual: 670 });
  assert.ok(small.net < 0);
  const ts = worthText(w, family, { increase: 1, years: 10 }, small).result;
  assert.match(ts, /^Over 10 years at 1% a year more, \[\[fees outweigh the gain by \$[\d,]+\]\]\.$/);
  assert.doesNotMatch(ts, /−|-\$/);
  assert.equal(keyHtml("a <b> [[x & y]]"), 'a &lt;b&gt; <span class="key-figure">x &amp; y</span>', "escaped before the key figure is added");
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
  const html = unq(faqHtml(faq, family, false, "../", siteJson.product_name));
  for (const it of faq.items) assert.ok(html.includes(`<h3>${it.q.replace("{product}", siteJson.product_name)}</h3>`), it.q);
  assert.match(html, /Where does my data go\?<\/h3><p>Nowhere\. UFO runs on your computer/, "{product} filled from site.json");
  assert.match(html, /<h3>Can UFO move my money\?<\/h3>/);
  assert.match(unq(faqHtml(faq, family, false, "../", "Zzprod")), /<h3>Can Zzprod move my money\?<\/h3>/);
  assert.match(html, /No\. Reserve UFO Family and we'll email you when it's ready\. You pay then, on Stripe's secure page\./);
  assert.match(html, /\$67 a month, or \$670 a year, which saves you \$134\./);
  assert.match(html, /<a href="\.\.\/signup\/">Email us<\/a> within 30 days for a full refund, no questions asked\./);
  const paid = unq(faqHtml(faq, family, true, "../"));
  assert.match(paid, /Yes, on Stripe's secure page\. If we can't deliver what you paid for, we refund you in full\./);
  assert.doesNotMatch(paid, /Reserve UFO Family/);
  for (const it of faq.items) assert.ok(!code.includes(it.q.replace("{product}", "UFO")), `hard-coded in the page: ${it.q}`);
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

test("Every money box reads 750k and 1.2m and writes the amount out at once (issue 1107)", async () => {
  const { groupInput, groupDigits, parseMoney } = await import("../../site/js/util.mjs");
  const box = (value) => ({ value, selectionStart: value.length, setSelectionRange(a) { this.caret = a; } });
  for (const [typed, shown] of [["750k", "750,000"], ["1.2m", "1,200,000"], ["$1.25M", "1,250,000"], [".5m", "500,000"], ["12,5k", "125,000"]]) {
    const i = box(typed); groupInput(i); assert.equal(i.value, shown, typed); assert.equal(i.caret, shown.length); assert.equal(parseMoney(typed), +shown.replace(/,/g, ""));
  }
  for (const junk of ["k", "5kk", "1.2.3m", "5 bk", "-5k"]) assert.equal(parseMoney(junk), null, junk);
  assert.equal(groupDigits("1234.5"), "1,234.5");
  // no calculator keeps its own copy of the money box
  const { readdir } = await import("node:fs/promises");
  for (const f of (await readdir(new URL("js/", site))).filter((f) => f.endsWith(".mjs") && f !== "util.mjs" && !f.startsWith("plus-ui-")))
    assert.ok(!/\\B\(\?=\(\\d\{3\}\)|setSelectionRange/.test(await readFile(new URL(`js/${f}`, site), "utf8")), `${f} has its own money box`);
});

test("Starting value: thousands separators as you type, caret kept, parsed safely", async () => {
  const { groupInput, caretAfter, parseMoney } = await import("../../site/js/util.mjs");
  const box = (value, caret) => ({ value, selectionStart: caret, setSelectionRange(a) { this.caret = a; } });
  let i = box("1000000", 7); groupInput(i); assert.equal(i.value, "1,000,000"); assert.equal(i.caret, 9, "end stays at the end");
  i = box("10,0000", 4); groupInput(i); assert.equal(i.value, "100,000"); assert.equal(i.caret, 3, "after the third digit typed");
  i = box("100,00", 3); groupInput(i); assert.equal(i.value, "10,000"); assert.equal(i.caret, 4, "regrouped: the caret stays after the same three digits");
  i = box("$5x0", 4); groupInput(i); assert.equal(i.value, "50");
  i = box("100,000", 2); groupInput(i); assert.equal(i.value, "100,000"); assert.equal(i.caret, undefined, "already grouped: untouched");
  assert.equal(caretAfter("1,234", 0), 0); assert.equal(caretAfter("1,234", 2), 3);
  assert.equal(parseMoney("100,000"), 100000); assert.equal(parseMoney("1,2a"), null); assert.equal(parseMoney(""), null);
  const page = await readFile(new URL("js/worth.mjs", site), "utf8");
  assert.match(page, /if \(e\.target\.id === "worth-start"\) groupInput\(e\.target\)/);
  assert.match(page, /start: parseMoney\(\$\("worth-start"\)\.value\) \?\? NaN/);
});
