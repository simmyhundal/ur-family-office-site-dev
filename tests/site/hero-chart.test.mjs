// The Home hero's Mac screen (issue 465): the Plus Details chart, drawn by the shared Plus components
// (frontend/plus/src/hero.tsx, built to site/js/hero-chart.mjs) from site/data/hero-assets.json. Invented household.
import test from "node:test";
import assert from "node:assert/strict";
import { readFile, stat } from "node:fs/promises";

const site = new URL("../../site/", import.meta.url);
const read = (f) => readFile(new URL(f, site), "utf8");

test("the committed hero data has one entry per rotating word, and accounts carry Details' 1-year chart", async () => {
  const home = await read("index.html");
  const hero = JSON.parse(await read("data/hero-assets.json"));
  const words = home.match(/data-words="([^"]+)"/)[1].split("|");
  assert.deepEqual(hero.words.map((w) => w.word), words);
  const accounts = hero.words.filter((w) => w.kind === "account");
  assert.ok(accounts.length >= 2);
  for (const w of accounts) {
    assert.ok(w.y1, `${w.word} has a 1-year window`);
    assert.equal(w.y1.values.length, w.y1.months.length); assert.equal(w.y1.bench.length, w.y1.months.length);
    assert.deepEqual(w.y1.months, accounts[0].y1.months, "one fixed 1-year window: the x-axis never changes");
  }
  for (const w of hero.words) {
    assert.ok(w.y1, `${w.word} charts`);
    assert.deepEqual(w.y1.months, accounts[0].y1.months, `${w.word}: same fixed window`);
    assert.equal(w.y1.values.length, w.y1.months.length); assert.equal(w.y1.bench.length, w.y1.months.length);
  }
  for (const w of hero.words.filter((w) => ["home", "rental", "business"].includes(w.kind))) assert.ok(w.y1.estimated.every(Boolean), `${w.word}: dashed throughout`);
});

test("the screen is the shared Plus chart, inert inside the demo link, with the caption under it", async () => {
  const home = await read("index.html");
  const fig = home.match(/<figure class="mac-wrap[\s\S]*?<\/figure>/)[0];
  assert.match(fig, /<span class="hx" id="hx" aria-hidden="true" inert><\/span>/);
  assert.match(fig, /class="shot-tag">See the UFO <span data-plan-name="plus">Plus<\/span> demo</);
  assert.match(fig, /<figcaption class="mac-cap">Understand past performance\. Own the future\.<\/figcaption>/);
  const js = await read("js/home.mjs");
  assert.match(js, /import\("\.\/hero-chart\.mjs"\)/);
  assert.doesNotMatch(js, /classList\.add\("out"\);\s*screen/, "no fade of the whole screen on rotation");
  await stat(new URL("js/hero-chart.mjs", site));
  const bundle = await read("js/hero-chart.mjs");
  assert.ok(bundle.includes("ROI per account vs. ") && bundle.includes("same cash flows"), "built from src/hero.tsx and the shared RoiExhibit");
  assert.doesNotMatch(bundle, /fetch\(|XMLHttpRequest|sendBeacon/, "the chart makes no network requests");
});
