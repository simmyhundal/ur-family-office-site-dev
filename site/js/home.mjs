// Home: the hero and the second card each rotate a headline word, and their charts follow it.
import { revealOnScroll } from "./util.mjs";
import { getJson } from "./data.mjs";

revealOnScroll();

// One rotating headline word (shared by the hero and the What if card): the word goes out and back in (.rot-word.out) every
// `period` ms, and `load(words, start)` mounts the matching chart and returns how to show item i. Screen readers get the whole
// question once (sr-only, in the HTML); reduced motion keeps the first item. ?<param>=N starts on item N (for screenshots).
// If the chart can't load, `load` throws and the static image stays; the word still rotates.
async function rotate(el, { param, period, load }) {
  if (!el) return;
  const words = el.dataset.words.split("|");
  const start = Math.min(words.length - 1, Math.max(0, Number(new URLSearchParams(location.search).get(param)) || 0));
  let draw = null;
  try { draw = await load(words, start); } catch { draw = null; }
  const show = (i) => { el.textContent = words[i]; draw?.(i); };
  show(start);
  if (matchMedia("(prefers-reduced-motion: reduce)").matches) return;
  let i = start;
  setInterval(() => {
    el.classList.add("out");
    setTimeout(() => { i = (i + 1) % words.length; show(i); el.classList.remove("out"); }, 280);
  }, period);
}

// Hero: the last word rotates through what Plus measures (401(k), home, startup, IRA, rental condo, crypto), and the Mac
// screen shows that asset against SPY with the Plus Details chart (js/hero-chart.mjs, built from the shared Plus components;
// data/hero-assets.json, from the Plus demo). On rotation only the changing parts update: no fade, no redraw.
rotate(document.getElementById("roi-word"), {
  param: "word", period: 2400,
  async load(words, start) {
    const screen = document.getElementById("hx"), live = screen?.closest(".mac-screen"), link = screen?.closest(".mac");
    try {
      const d = await getJson("hero-assets.json");
      const items = words.map((w) => d.words.find((x) => x.word === w));
      if (items.some((x) => !x) || !screen) throw new Error("hero data does not match the words");
      const chart = await import("./hero-chart.mjs");
      live.classList.add("live");
      await chart.mount(screen, items[start], d.benchmark);
      return (i) => { chart.update(items[i]); if (link) link.setAttribute("href", items[i].href); };
    } catch (e) { live?.classList.remove("live"); throw e; }
  },
});

// Second card: "Sell the condo / rental / studio, or keep it?", with the demo's What if chart for that asset
// (js/whatif-chart.mjs, the shared BandChart; data/whatif-card.json, from the demo's What if data). Longer period: each item
// carries a sentence to read.
rotate(document.getElementById("whatif-word"), {
  param: "whatif", period: 4200,
  async load(words, start) {
    const box = document.getElementById("wx"), live = box?.closest(".wx-box");
    try {
      const d = await getJson("whatif-card.json");
      const items = words.map((w) => d.items.find((x) => x.word === w));
      if (items.some((x) => !x) || !box) throw new Error("What if data does not match the words");
      const chart = await import("./whatif-chart.mjs");
      live.classList.add("live");
      await chart.mount(box, items[start], d);
      return (i) => chart.update(items[i]);
    } catch (e) { live?.classList.remove("live"); throw e; }
  },
});
