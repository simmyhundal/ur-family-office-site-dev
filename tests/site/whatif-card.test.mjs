// The Home second card (What if): a rotating word in the headline and the demo's What if chart, drawn by the shared BandChart
// (frontend/plus/src/whatif-card.tsx, built to site/js/whatif-chart.mjs) from site/data/whatif-card.json. Invented household.
import test from "node:test";
import assert from "node:assert/strict";
import { readFile, readdir } from "node:fs/promises";

const site = new URL("../../site/", import.meta.url);
const read = (f) => readFile(new URL(f, site), "utf8");

test("the card's headline word rotates over the committed What if items, with one static sentence for screen readers", async () => {
  const home = await read("index.html");
  const h2 = home.match(/<h2 id="fam-h">[\s\S]*?<\/h2>/)[0];
  const words = h2.match(/id="whatif-word" data-words="([^"]+)"/)[1].split("|");
  const card = JSON.parse(await read("data/whatif-card.json"));
  assert.deepEqual(card.items.map((i) => i.word), words);
  assert.equal(h2.match(/id="whatif-word"[^>]*>([^<]*)</)[1], words[0], "the first item shows before the script runs");
  assert.match(h2, /<span class="sr-only">Sell the office condo, the rental or the studio, or keep it\?<\/span><span aria-hidden="true">/);
  assert.match(h2, /<span class="grad-text">or keep it\?<\/span>/);
  for (const i of card.items) {
    assert.deepEqual(Object.keys(i.bands).sort(), ["dest", "keep", "spy"], `${i.word}: same three bands`);
    for (const b of Object.values(i.bands)) for (const p of [b.lo, b.mid, b.hi]) assert.equal(p.length, card.horizon + 1);
  }
});

test("the screenshot stays until the shared chart draws, inert inside the demo link", async () => {
  const home = await read("index.html");
  const a = home.match(/<a class="preview glass fam-card"[\s\S]*?<\/a>/)[0];
  assert.match(a, /<span class="wx-box"><img class="fam-shot" src="img\/whatif-chart\.png"[^>]*><span class="wx" id="wx" aria-hidden="true" inert><\/span><\/span>/);
  assert.match(a, /href="plus-demo\/"/);
  const js = await read("js/home.mjs");
  assert.match(js, /import\("\.\/whatif-chart\.mjs"\)/);
  assert.match(js, /param: "whatif"/, "?whatif=N starts on item N");
  assert.match(js, /prefers-reduced-motion: reduce/);
  const css = await read("style.css");
  assert.match(css, /\.wx-box\.live \.fam-shot \{ visibility: hidden;/);
  const bundle = await read("js/whatif-chart.mjs");
  assert.ok(bundle.includes("Keep: sold, after tax") && bundle.includes("Ranges overlap: no clear winner"), "built from src/whatif-card.tsx and WhatIf.tsx's wording");
  const chunks = (await readdir(new URL("js/", site))).filter((f) => /^plus-ui-.*\.mjs$/.test(f));
  assert.equal(chunks.length, 1, "one shared chunk for the hero and the card");
  for (const f of ["js/whatif-chart.mjs", "js/hero-chart.mjs", `js/${chunks[0]}`]) {
    const code = await read(f);
    assert.doesNotMatch(code, /fetch\(|XMLHttpRequest|sendBeacon/, `${f}: no network requests`);
  }
  assert.match(await read("js/hero-chart.mjs"), new RegExp(`\\./${chunks[0].replace(/[.]/g, "\\.")}`));
  assert.match(bundle, new RegExp(`\\./${chunks[0].replace(/[.]/g, "\\.")}`));
});
