// Home: the hero's rotating word and its Mac screen. The second card (Family) is static.
import { revealOnScroll } from "./util.mjs";
import { getJson } from "./data.mjs";

revealOnScroll();

// Hero: the last word of the headline rotates through what Plus measures (401(k), home, startup, IRA, rental condo, crypto),
// and the Mac screen shows that asset against SPY with the Plus Details chart (js/hero-chart.mjs, built from the shared
// Plus components; data/hero-assets.json, from the Plus demo). On rotation only the changing parts update: no fade, no
// redraw. Screen readers get the whole question once (sr-only); reduced motion keeps the first word. ?word=N starts on
// word N (for screenshots). If the chart can't load, the screenshot stays.
async function hero() {
  const el = document.getElementById("roi-word");
  if (!el) return;
  const words = el.dataset.words.split("|"), screen = document.getElementById("hx"), link = el.closest("section")?.querySelector(".mac");
  let items = null, chart = null;
  const start = Math.min(words.length - 1, Math.max(0, Number(new URLSearchParams(location.search).get("word")) || 0));
  try {
    const d = await getJson("hero-assets.json");
    items = words.map((w) => d.words.find((x) => x.word === w));
    if (items.some((x) => !x) || !screen) throw new Error("hero data does not match the words");
    chart = await import("./hero-chart.mjs");
    screen.closest(".mac-screen").classList.add("live");
    await chart.mount(screen, items[start], d.benchmark);
  } catch { items = null; screen?.closest(".mac-screen")?.classList.remove("live"); }
  const show = (i) => {
    el.textContent = words[i];
    if (!items) return;
    chart.update(items[i]);
    if (link) link.setAttribute("href", items[i].href);
  };
  show(start);
  if (matchMedia("(prefers-reduced-motion: reduce)").matches) return;
  let i = start;
  setInterval(() => {
    el.classList.add("out");
    setTimeout(() => { i = (i + 1) % words.length; show(i); el.classList.remove("out"); }, 280);
  }, 2400);
}
hero();
