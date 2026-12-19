// Checks on the built pages themselves (static HTML): link previews, navigation, wording, the Plus demo.
import test from "node:test";
import assert from "node:assert/strict";
import { readFile, readdir, stat } from "node:fs/promises";
import { mergeConfig, headTags, OG_IMAGE } from "../../site/js/config.mjs";

const site = new URL("../../site/", import.meta.url);
const cfg = mergeConfig(JSON.parse(await readFile(new URL("data/site.json", site), "utf8")));
// Every hand-written page (plus-demo/ is a built page and mothership-demo/ a standalone mock; both are tested on their own).
const STANDALONE = ["plus-demo", "mothership-demo"];
async function pages(dir = "") {
  const out = [];
  for (const e of await readdir(new URL(dir, site), { withFileTypes: true })) {
    if (e.isDirectory() && !STANDALONE.includes(e.name)) out.push(...await pages(dir + e.name + "/"));
    else if (e.name === "index.html" && !STANDALONE.some((d) => dir === d + "/")) out.push(dir);
  }
  return out;
}
const PAGES = await pages();
// A page as a visitor reads it: the plan- and product-name markers (scripts/sync_plan_names.py) are dropped, the names stay.
export const plain = (html) => html.replace(/<span data-product-name>([^<]*)<\/span>/g, "$1").replace(/ data-product-name/g, "").replace(/ data-plan-case="upper"/g, "").replace(/<span data-plan-name="[a-z]+">([^<]*)<\/span>/g, "$1").replace(/ data-tpl-[a-z-]+="[^"]*"/g, "").replace(/ data-plan-name="[a-z]+"/g, "");
const read = async (rel) => plain(await readFile(new URL(rel + "index.html", site), "utf8"));
const meta = (html, attr, key) => (html.match(new RegExp(`<meta ${attr}="${key}" content="([^"]*)">`)) || [])[1];
const unesc = (s) => s.replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&amp;/g, "&");

test("there are pages to check", () => { assert.ok(PAGES.length >= 10, PAGES.join(",")); assert.ok(PAGES.includes("") && PAGES.includes("try/")); });

test("every page has link-preview tags with an absolute https image (iMessage ignores relative or SVG images)", async () => {
  assert.match(cfg.base_url, /^https:\/\/[^/]+\/.*\/$/);
  for (const rel of PAGES) {
    const html = await read(rel);
    for (const k of ["og:title", "og:description", "og:type", "og:url", "og:site_name", "og:image", "og:image:width", "og:image:height"])
      assert.ok(meta(html, "property", k), `${rel || "home"}: ${k}`);
    for (const k of ["twitter:card", "twitter:title", "twitter:image"]) assert.ok(meta(html, "name", k), `${rel || "home"}: ${k}`);
    assert.equal(meta(html, "property", "og:image"), cfg.base_url + "img/og-card.png");
    assert.match(meta(html, "property", "og:image"), /^https:\/\/.+\.png$/);
    assert.equal(meta(html, "property", "og:url"), cfg.base_url + rel);
    assert.equal(meta(html, "name", "twitter:card"), "summary_large_image");
    assert.equal(meta(html, "property", "og:site_name"), cfg.name);
    assert.match(html, /<link rel="apple-touch-icon" href="(\.\.\/)*img\/apple-touch-icon\.png">/);
    // in step with the page's own title and description (run node scripts/sync_site_chrome.mjs after editing them)
    const title = unesc(html.match(/<title>([^<]*)<\/title>/)[1]), desc = unesc(meta(html, "name", "description"));
    const root = "../".repeat(rel.split("/").length - 1);
    assert.ok(html.includes(headTags(cfg, rel, root, title, desc)), `${rel || "home"}: run node scripts/sync_site_chrome.mjs`);
    assert.ok(!/<script[^>]+src="https?:/.test(html) && !/<link[^>]+href="https?:[^"]*"[^>]*rel="stylesheet"/.test(html), "no third-party resources");
  }
});

test("the preview images exist at the sizes the tags state", async () => {
  const size = async (p) => { const b = await readFile(new URL(p, site)); assert.equal(b.subarray(1, 4).toString(), "PNG"); return [b.readUInt32BE(16), b.readUInt32BE(20)]; };
  assert.deepEqual(await size(OG_IMAGE.path), [OG_IMAGE.width, OG_IMAGE.height]);
  assert.deepEqual(await size("img/apple-touch-icon.png"), [180, 180]);
  assert.ok((await stat(new URL(OG_IMAGE.path, site))).size < 1_000_000, "keep the card under 1 MB for chat apps");
});

test("base_url: https only, always ends in a slash", async () => {
  const { baseUrl } = await import("../../site/js/config.mjs");
  assert.equal(baseUrl("https://example.org/site"), "https://example.org/site/");
  assert.equal(baseUrl("https://example.org/"), "https://example.org/");
  assert.equal(baseUrl("http://example.org/"), mergeConfig({}).base_url);
  assert.equal(baseUrl("javascript:alert(1)"), mergeConfig({}).base_url);
});

test("Teach is not in the top navigation; the instructor page stays reachable from the footer", async () => {
  const { NAV } = await import("../../site/js/config.mjs");
  assert.ok(!NAV.some(([k, label]) => k === "teach" || /teach/i.test(label)));
  for (const rel of PAGES) {
    const nav = (await read(rel)).match(/<nav class="main-nav"[\s\S]*?<\/nav>/)[0];
    assert.ok(!/teach/i.test(nav), `${rel || "home"}: Teach in the nav`);
  }
  assert.match(await read(""), /<nav class="foot-col"[^>]*>[\s\S]*?href="teach\/">For instructors</);
  assert.match(await read("try/"), /<nav class="foot-col"[^>]*>[\s\S]*?href="\.\.\/teach\/">For instructors</);
  assert.match(await read("teach/"), /<h1>For instructors<\/h1>/);
});

test("the owner is not described as an MBA student (About, site.json)", async () => {
  const about = await read("about/");
  assert.ok(!/MBA/i.test(about.match(/<section class="founder[\s\S]*?<\/section>/)[0]), "About founder card");
  assert.ok(!/MBA/i.test(JSON.stringify(cfg.founder)) && !/MBA/i.test(await readFile(new URL("data/site.json", site), "utf8")));
  for (const rel of PAGES) assert.ok(!/(Hundal|founder|I am|I'm)[^.<]{0,60}MBA student/i.test(await read(rel)), rel || "home");
});

test("Home shows the real Plus demo on a MacBook (not a phone) and links it as 'See demo'", async () => {
  const home = await read("");
  // Interview 2026-12-02: "Try Plus" read as buying. The button says demo, and the line under it says invented, no sign-up.
  assert.match(home, /<a class="btn big" href="plus-demo\/" aria-label="See the UFO Family demo with an invented household">See demo </);
  assert.doesNotMatch(home, /demo-note/);  // owner removed "An invented household. No sign-up." (2026-12-04)
  assert.ok(!home.includes(">Try Plus "), "no 'Try Plus' button (it read as buying)");
  const fig = home.match(/<figure class="mac-wrap[\s\S]*?<\/figure>/)[0];
  assert.match(fig, /<a class="mac" href="plus-demo\/"/); assert.match(fig, /class="mac-lid"/); assert.match(fig, /class="mac-base"/);
  assert.match(fig, /<img src="img\/plus-mac-light\.png"[^>]*width="1280" height="800"/); assert.match(fig, /srcset="img\/plus-mac-dark\.png"/);
  assert.match(fig, /on a Mac/); assert.doesNotMatch(fig, /shot-tag/);  // no nudge banner on the laptop (owner, 2026-12-04)
  assert.doesNotMatch(home.match(/<section class="section plus-band"[\s\S]*?<\/section>/)[0], /phone/i, "no phone preview of Plus (decision 0014: a Mac app)");
  assert.doesNotMatch(home, /plus-demo-(light|dark)|class="phone/);
  const css = await readFile(new URL("style.css", site), "utf8");
  assert.doesNotMatch(css, /\.phone\b|hover-phone/, "the phone frame CSS is gone");
  for (const f of ["img/plus-mac-light.png", "img/plus-mac-dark.png", "plus-demo/index.html"]) await stat(new URL(f, site));
  assert.equal(home.split(">See demo ").length - 1, 1, "said once on Home (issue 239)");
  assert.ok(!home.includes('href="signup/?plan=plus"'), "Home's Plus card opens the demo, not the purchase path (owner, 2026-11-27); the header has Get Plus");
});

test("Learn is not in the top navigation; the lessons stay reachable from the footer", async () => {
  const { NAV } = await import("../../site/js/config.mjs");
  assert.ok(!NAV.some(([k, label]) => k === "learn" || /learn/i.test(label)));
  for (const rel of PAGES) {
    const nav = (await read(rel)).match(/<nav class="main-nav"[\s\S]*?<\/nav>/)[0];
    assert.ok(!/learn/i.test(nav), `${rel || "home"}: Learn in the nav`);
  }
  assert.match(await read(""), /<nav class="foot-col"[^>]*>[\s\S]*?href="learn\/">Learn</);
  assert.match(await read("try/"), /<nav class="foot-col"[^>]*>[\s\S]*?href="\.\.\/learn\/">Learn</);
  assert.match(await read("learn/sharpe/"), /<nav class="foot-col"[^>]*>[\s\S]*?href="\.\.\/\.\.\/learn\/">Learn</);
});

test("Plus is $67/year, tax included, with an 'Area 67' clearance tag that never reads as a code (issue 227)", async () => {
  const { plans } = JSON.parse(await readFile(new URL("data/plans.json", site), "utf8"));
  const plus = plans.find((p) => p.id === "plus");
  assert.equal(plus.price, "$67/year"); assert.equal(plus.tax_included, true); assert.equal(plus.clearance, "Area 67");
  assert.ok(plans.every((p) => p.tax_included === true));
  assert.doesNotMatch(JSON.stringify(plans.filter((p) => p.id !== "family")), /month/i, "Plus is annual only (Family also has a monthly price, issue 518)");
  assert.doesNotMatch(JSON.stringify(plans), /AREA67|area-?67\b(?! )/i, "the theme is never written like a code");
  const pricing = await read("pricing/");
  assert.equal(pricing.split("Prices include tax.").length - 1, 1, "said once");
  const { clearanceHtml } = await import("../../site/js/plans.mjs");
  assert.match(clearanceHtml(plus), /<span>Clearance<\/span> <b>Area 67<\/b>/);
  assert.equal(clearanceHtml({ id: "free" }), "");
  assert.match(clearanceHtml(plus), /title="Cleared for a higher view\."/, "the hover wink");
  assert.match(clearanceHtml(plus), /class="beam"/, "the saucer's beam");
  for (const rel of PAGES) assert.doesNotMatch(await read(rel), /\$4\b|\/month|6\.70/, `${rel || "home"}: old price`);
  const css = await readFile(new URL("style.css", site), "utf8");
  const tag = css.match(/\.clearance \{[^}]*\}/)[0];
  assert.doesNotMatch(tag, /monospace|dashed/, "an ID tag, not a coupon");
  assert.match(css, /prefers-reduced-motion: no-preference\) \{\s*\.clearance \.ship/, "the saucer only moves when motion is welcome");
  assert.match(css, /\.plans \{ grid-template-columns: repeat\(auto-fit, [^)]*\)\); justify-content: center;/, "plan cards centred as a group");
});

test("'Have a code?' ships hidden and empty on Pricing; no list of codes anywhere on the site", async () => {
  assert.ok(!(await read("")).includes("data-promo"), "Home has no buy button, so no code box (owner, 2026-11-27)");
  assert.match(await read("pricing/"), /a\.mode === "checkout" && cfg\.show_code_box \? `<div class="promo" data-checkout=/);
  const json = (await Promise.all(["data/plans.json", "data/site.json"].map((f) => readFile(new URL(f, site), "utf8")))).join("");
  assert.doesNotMatch(json, /promo|coupon|codes?"/i);
});

test("Try: manual entry after the sample, clear investment choices, and Plus-only imports (issues 184, 245)", async () => {
  const t = await read("try/");
  const ns = t.match(/<aside id="next-step"[\s\S]*?<\/aside>/)[0];
  assert.match(ns, /Want this for all your accounts\?/);
  assert.equal([...ns.matchAll(/<a /g)].length, 1, "one link");
  assert.match(ns, /<a class="btn" href="\.\.\/pricing\/#family">Get UFO <span/, "every join/buy CTA reads Get UFO and goes where the header's does");
  assert.match(t, /id="try-own-button"[^>]*>Try your own investments/);
  assert.doesNotMatch(t, /Load your real account files|plus-imports|toggle-table|id="save-mix"|id="share-open"|share-panel|id="top5"/, "clean-up: removed pieces stay removed");
  assert.match(t, /id="preset-row"/, "portfolio choices sit above the result");
  assert.ok(t.indexOf('id="preset-row"') < t.indexOf('id="headline"'));
  assert.match(t, /<p id="chart-desc" class="sr-only">/, "chart text is for screen readers only");
  assert.ok(t.indexOf('id="data-date"') > t.indexOf('id="settings"'), "source line sits at the bottom of the page");
  assert.doesNotMatch(t, /type="file"|id="(?:positions|csv|drop|template-dl)"/);
  assert.match(t, /id="benchmark-picker"/);
  const app = await readFile(new URL("js/app.js", site), "utf8");
  assert.match(app, /has\("own"\)\) setTimeout\(startTyping/, "?own=1 opens the editor (Home's 'Check your own portfolio')");
  assert.doesNotMatch(app, /loadPositions|parsePositions|parsePricesCsv|file\.text\(|dataTransfer\??\.files/);
  assert.match(app, /createFundPicker/);
  assert.match(app, /Cash rate: 3-month Treasury bills from FRED/, "the price source line lives on Try");
  for (const id of new Set([...app.matchAll(/\$\("([\w-]+)"\)/g)].map((m) => m[1]))) assert.ok(t.includes(`id="${id}"`), `app.js uses #${id}, missing on Try`);
  assert.ok(!(await read("")).includes("try/?own=1"), "Home's second card sells Family, not the free check (issue 464)");
});

// Issue 238: nothing above the fold waits on a fade-in. The hero and every page head must not be in the scroll-reveal set,
// and the CSS must not start the hero at opacity 0 or animate it; reveals are off under prefers-reduced-motion.
test("above-the-fold content is visible at first paint (no reveal, no fade)", async () => {
  for (const rel of PAGES) {
    const html = await read(rel);
    assert.doesNotMatch(html, /class="[^"]*\b(?:page-head|home-hero|hero-copy|stage)\b[^"]*\breveal\b/, `${rel || "home"}: head or hero is a reveal`);
    assert.doesNotMatch(html, /class="[^"]*\breveal\b[^"]*\b(?:page-head|home-hero|hero-copy|stage)\b/, `${rel || "home"}: head or hero is a reveal`);
  }
  const home = await read("");
  const hero = home.slice(home.indexOf('class="home-hero'), home.indexOf("</section>", home.indexOf('class="home-hero')));
  assert.doesNotMatch(hero, /\breveal\b/);
  const css = await readFile(new URL("style.css", site), "utf8");
  assert.doesNotMatch(css, /\.hero-copy[^{]*\{[^}]*animation/);
  assert.doesNotMatch(css, /\.stage\b[^{]*\{[^}]*animation/);
  assert.doesNotMatch(css, /\.page-head[^{]*\{[^}]*(animation|opacity: *0)/);
  assert.doesNotMatch(css, /\.draw\b[^{]*\{[^}]*animation/);
  // the reveal rule that does hide things only applies when motion is allowed
  const m = css.match(/@media \(prefers-reduced-motion: no-preference\) \{\s*\.js \.reveal \{[^}]*opacity: *0/);
  assert.ok(m, "the .reveal hiding rule must sit inside prefers-reduced-motion: no-preference");
  assert.doesNotMatch(css.replace(/@media \(prefers-reduced-motion: no-preference\) \{[^]*?\n\}\n/g, ""), /\.js \.reveal[^{]*\{[^}]*opacity: *0/);
});

// Issue 239: say each thing once per page. Home keeps the headline, one sentence, two buttons, the sample card, one Plus
// sentence and button, and one privacy line; the rest (chips, floating bubbles, founder line, instructors, closing block) is gone.
test("Home says each thing once (issue 239)", async () => {
  const home = await read("");
  for (const gone of ['class="trust-row"', 'class="hero-lesson"', 'class="float-card', 'class="benefits3"', 'class="founder-line"',
    'class="teach-line', 'class="final-cta', "See pricing", "is not a purchase", "Opens the sample household"]) assert.ok(!home.includes(gone), gone);
  assert.match(home, /<h2 id="priv-h">Your numbers never leave your computer<\/h2>\s*<p><a href="privacy\/">How privacy works/);
  assert.ok(!home.includes("never moves money"), "owner, 2026-12-06: the third card drops the read-only line");
  assert.match(home, /<a class="btn big" href="plus-demo\/">See UFO Family /, "the second card opens the demo's Overview, where the family is (issue 462)");
  const js = await readFile(new URL("js/home.mjs", site), "utf8");
  for (const id of js.matchAll(/\$\("([\w-]+)"\)/g)) assert.ok(home.includes(`id="${id[1]}"`), `home.mjs uses #${id[1]}, missing on Home`);
});

// Issue 239: one sign-up path. Try's "Join Plus early access" and Home's Plus button open signup/?plan=plus, which
// preselects Plus; the header's "Sign up" opens the plain form. School shows only for students and instructors.
test("sign-up: ?plan=plus preselects Plus; plan choices match the form; School only for students and instructors", async () => {
  const { parseParams, PLANS, showsSchool } = await import("../../site/js/signup.mjs");
  assert.equal(parseParams("?plan=plus").plan, "plus");
  assert.ok(!(await read("signup/")).includes('value="plus"'), "Plus is a hidden plan: not in the dropdown");
  assert.equal(parseParams("?plan=scheduler").plan, "", "Scheduler is no longer a choice");
  const page = await read("signup/");
  const select = page.match(/<select id="f-plan"[\s\S]*?<\/select>/)[0];
  assert.deepEqual([...select.matchAll(/<option value="(\w+)"/g)].map((m) => m[1]), PLANS.filter((id) => id !== "plus"), "form options = PLANS without the hidden Plus");
  assert.match(page, /const pre = parseParams\(location\.search\);\s*if \(pre\.plan\) \$\("f-plan"\)\.value = pre\.plan;/);
  assert.match(page, /<label id="school-field" hidden>/);
  assert.deepEqual(["investor", "student", "instructor", "other", ""].map(showsSchool), [false, true, true, false, false]);
  assert.equal(page.split("Formspree").length - 1, 1, "what is sent is said once");
  assert.ok(!/class="checks"|less than a minute/.test(page));
});

// Issue 239: a word budget per page (visible words in <main>, header and footer excluded; see tests/site/wordcount.mjs).
// Try is counted as after a result (the invitation shown); text the scripts fill in (headline, figures) is not counted.
test("word budget: Home ≤ 220, Sign up ≤ 100, Try ≤ 240 (issue 239)", async () => {
  const { visibleWords } = await import("./wordcount.mjs");
  const afterResult = (h) => h.replace(/(<(?:aside|section)\b[^>]*?)\shidden/g, "$1");
  for (const [rel, max, prep] of [["", 220], ["signup/", 100], ["try/", 240, afterResult]]) {
    const n = visibleWords((prep || ((h) => h))(await read(rel)));
    assert.ok(n <= max, `${rel || "home"}: ${n} words, budget ${max}`);
  }
});

// Trim part 2 (issue 239): Pricing stays short, and its plans are only the ones on sale or planned.
test("Pricing: at most 200 visible words (page text plus the plan cards incl. the refund policy), two FAQ questions, no Scheduler plan", async () => {
  const html = await read("pricing/");
  const { plans: all } = JSON.parse(await readFile(new URL("data/plans.json", site), "utf8"));
  const plans = all.filter((p) => p.status !== "hidden");
  assert.deepEqual(plans.map((p) => p.id), ["free", "family"], "issue 518: Free and Family only; Plus is hidden");
  const main = html.match(/<main[\s\S]*<\/main>/)[0].replace(/<script[\s\S]*?<\/script>/g, " ").replace(/<svg[\s\S]*?<\/svg>/g, " ");
  const text = main.replace(/<[^>]+>/g, " ").replace("Loading plans…", " ");
  const cards = plans.map((p) => [p.status, p.name, p.price, p.blurb, ...p.features, p.teaser ? `See the ${p.name} demo →` : "", p.id === "free" ? "Try it free" : "Reserve", p.reserve_note || ""].join(" ")).join(" ");
  const words = (text + " " + cards).split(/\s+/).filter(Boolean).length;
  assert.ok(words <= 200, `Pricing has ${words} words`);
  // Since the owner-approved FAQ rewrite (2026-12-04), "Good to know" renders from plans.json `faq` (tests/site/worth.test.mjs).
  assert.equal((html.match(/<h3>/g) || []).length, 0, "no FAQ hard-coded in the page");
  assert.match(html, /faqHtml\(all\.faq,/);
  for (const gone of ["No card needed", "not a purchase</li>", "never uploaded", "Scheduler", 'class="assure"']) assert.ok(!html.includes(gone), gone);
});

test("footer: no repeated tagline sentence; the Prices/FRED note shows only on Try", async () => {
  for (const rel of PAGES) {
    const html = await read(rel);
    const foot = html.match(/<footer class="site-foot">[\s\S]*?<\/footer>/)[0];
    assert.ok(!foot.includes("Compare a mix of funds with the market, privately"), `${rel || "home"}: tagline sentence in footer`);
    assert.ok(foot.includes("Information, not investment advice.") && foot.includes("© 2026"), `${rel || "home"}: disclaimer and legal line stay`);
    assert.equal(foot.includes("Cash rate: 3-month Treasury bills from FRED."), rel === "try/", `${rel || "home"}: Prices note only on Try`);
  }
});

// Issue 279: every Plus button on a page is marked so chrome.mjs can turn it into "Get Plus" once a checkout link is
// set; the old waitlist wording is gone; visible text says "portfolio", not "mix"; Plus copy promises no optimizer.
test("Plus buttons are marked for buying; no waitlist wording; 'portfolio' not 'mix'; no optimizer promises", async () => {
  const { visibleText } = await import("./wordcount.mjs");
  let marked = 0;
  for (const rel of PAGES) {
    const html = await read(rel);
    for (const m of html.matchAll(/<a\b[^>]*href="(?:\.\.\/)*signup\/\?plan=plus"[^>]*>/g)) { assert.match(m[0], /\bdata-plus-cta\b/, `${rel || "home"}: ${m[0]}`); marked++; }
    assert.ok(!/>\s*(Get (Plus|Family)|Join[^<]*)\s*</.test(html.replace(/<script[\s\S]*?<\/script>/g, "")), `${rel || "home"}: stray Get Plus / Get Family / Join button`);
    assert.ok(!/early access|Join the list|waitlist/i.test(html), `${rel || "home"}: waitlist wording`);
    const title = html.match(/<title>([^<]*)<\/title>/)[1], desc = meta(html, "name", "description");
    for (const text of [visibleText(html), title, desc]) assert.ok(!/\bmix(es)?\b/i.test(text), `${rel || "home"}: says "mix": ${text.match(/.{0,40}\bmix\b.{0,20}/i)?.[0]}`);
  }
  assert.equal(marked, 0, "no page opens the hidden Plus sign-up any more");
  assert.doesNotMatch(await read(""), /After checkout|Open the live demo/, "Home stays short: setup details live on Pricing");
  for (const f of ["app.js", "share.mjs", "portfolios.mjs", "lesson.mjs", "result.mjs", "home.mjs"]) {
    const js = (await readFile(new URL("js/" + f, site), "utf8")).replace(/\/\/.*$|\/\*[\s\S]*?\*\//gm, "");
    for (const m of js.matchAll(/(["`])((?:(?!\1).)*)\1/g)) assert.ok(m[2] === "mix" || !/(?<![-#.])\b[Mm]ix(es)?\b(?![-=(])/.test(m[2].replace(/\$\{[^}]*\}/g, "")), `${f}: "${m[2]}"`);
  }
  const plans = await readFile(new URL("data/plans.json", site), "utf8");
  const home = await read("");
  for (const text of [plans, visibleText(home)]) assert.ok(!/\bmix\b|optimi[sz]|walk-forward|what-if|strateg/i.test(text), "Plus copy matches the product");
  const plus = JSON.parse(plans).plans.find((p) => p.id === "plus");
  assert.equal(plus.status, "hidden", "issue 518: off the Pricing page, kept for Home, Try and the demo");
  assert.ok(plus.features.some((f) => /30% to 100% stocks/.test(f) && /world or US-only/.test(f)), "the portfolios Next steps really shows (30/70 to all stocks)");
  assert.match(plus.blurb, /never moves money/, "read-only, said on the card");
  assert.ok(plus.features.includes("Your numbers never leave your computer"));
  const chrome = await readFile(new URL("js/chrome.mjs", site), "utf8");
  assert.match(chrome, /querySelectorAll\("\[data-plus-cta\]"\)/); assert.match(chrome, /upgradePlanLinks\(/);
});

// Issues 319 and 323: Plus band label, "on your Mac", refund policy in Terms and Pricing.
test("Home Plus wording and caption; refund policy on Terms and Pricing", async () => {
  const home = await read("");
  assert.ok(!/\$67\/YR/i.test(home), "no price label in the hero (issue 464)");
  assert.match(home, /<figcaption class="mac-cap" data-site="tagline">Compare past performance\. Own the future\.<\/figcaption>/);
  assert.ok(!home.includes("in a Mac app") && home.includes('Go with <s>ur gut</s> <span class="brand-word"><b>U</b>r <b>F</b>amily <b>O</b>ffice</span>.'), "owner, 2026-11-27: no 'on your Mac' on Home");
  const terms = await read("terms/");
  assert.match(terms, /<h2>Refunds<\/h2>/);
  assert.match(terms, /Last updated December 6, 2026/);
  for (const html of [terms.replace(/<[^>]+>/g, "")]) assert.match(html, /within 30 days of purchase for a full refund, no questions asked\. Refunds go back to your original payment method\. After 30 days you can cancel anytime; UFO Family keeps working until the end of the month or year you paid for\. To ask, use the sign-up form\. Pre-orders: if we can’t deliver what you paid for, we refund you in full\./);
});

test("no visible 'pre-order' wording remains on the public pages", async () => {
  const fs = await import("node:fs/promises");
  for (const f of ["index.html", "pricing/index.html", "signup/index.html", "terms/index.html", "privacy/index.html", "data/plans.json", "js/plans.mjs"]) {
    const t = await fs.readFile(new URL("../../site/" + f, import.meta.url), "utf8");
    // The one exception (owner, 2026-12-04): the Terms refund sentence for pre-orders.
    assert.doesNotMatch(t.replace(/<!--[\s\S]*?-->/g, "").replace("Pre-orders: if we can’t deliver what you paid for, we refund you in full.", ""), /pre-?order/i, f);
  }
});

test("every 'Have a code?' box obeys show_code_box (issue 339)", async () => {
  const { readFile } = await import("node:fs/promises");
  const pricing = await readFile(new URL("../../site/pricing/index.html", import.meta.url), "utf8");
  const chrome = await readFile(new URL("../../site/js/chrome.mjs", import.meta.url), "utf8");
  assert.match(pricing, /a\.mode === "checkout" && cfg\.show_code_box \? `<div class="promo"/);
  assert.match(chrome, /cfg\.show_code_box \? promos : \[\]/);
});

// Header CTA is site.json cta_label ("Get UFO") and opens the Plus card on Pricing, on every page; the footer has no Sign up link and Product has Demo.
test("header CTA: Get UFO -> pricing/#family (site.json cta_plan) on every page", async () => {
  const { readdir } = await import("node:fs/promises");
  const pages = [];
  const walk = async (dir) => { for (const e of await readdir(new URL(dir, site), { withFileTypes: true })) {
    if (e.isDirectory()) await walk(`${dir}${e.name}/`); else if (e.name === "index.html") pages.push(dir); } };
  await walk("");
  let n = 0;
  for (const rel of pages) {
    const html = await read(rel);
    const m = html.match(/<a class="nav-cta"[^>]*>[^<]*<\/a>/);
    if (!m) continue;
    const up = "../".repeat(rel.split("/").filter(Boolean).length);
    assert.equal(m[0], `<a class="nav-cta" href="${up}pricing/#family">Get UFO</a>`, rel || "home");
    n++;
  }
  assert.ok(n >= 9, `checked ${n} pages`);
  assert.match(await read("pricing/"), /<article id="\$\{esc\(p\.id\)\}"/);
});

test("old mothership-demo page is only a redirect to the Plus demo, whose Overview shows the family (issue 462)", async () => {
  const html = await read("mothership-demo/");
  assert.match(html, /url=\.\.\/plus-demo\/"/);
  assert.match(html, /location\.replace\("\.\.\/plus-demo\/"\)/);
  assert.ok(html.length < 1500);
});

test("Home links to the single Plus demo, not a separate Mothership demo", async () => {
  const html = await read("");
  assert.doesNotMatch(html, /mothership-demo/);
  assert.match(html, /plus-demo\//);
});

test("pricing: the demo is a button before the buy buttons, on cards and the phone table (issue 1014)", async () => {
  const html = await readFile(new URL("../../site/pricing/index.html", import.meta.url), "utf8");
  assert.match(html, /<div class="plan-foot">\$\{foundingHtml\(p, cfg\.founding_spots_left\)\}\$\{demo\(p\)\}\$\{html\}/, "card: demo before buy");
  assert.match(html, /<td class="\$\{col\(p\)\}">\$\{demo\(p, true\)\}\$\{button\(p/, "phone table: demo before buy");
  assert.ok(!html.includes('class="teaser"'), "no small inline demo link");
});
