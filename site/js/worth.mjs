// Pricing: the better-investing calculator (plans.json `worth`) and the FAQ (`faq`). All copy comes from data/plans.json
// (`worth`, `faq`); this file only fills it in. The model is a simple yearly drag model, not a prediction.
import { esc, DEFAULTS, withProduct } from "./config.mjs";
import { money, parseMoney, groupInput } from "./util.mjs";
import { linePaths } from "./result.mjs";

/** Value at the start and after each year: value × (1 + r × (1 − tax)). Rates are fractions (0.05 = 5%). */
export function growth(start, rate, tax, years) {
  const g = 1 + rate * (1 - tax), out = [start];
  for (let y = 1; y <= years; y++) out.push(out[y - 1] * g);
  return out;
}

/** What paying `annual` at the start of each year would grow to after `years`, at the after-tax rate. */
export function paidFutureValue(annual, rate, tax, years) {
  const g = 1 + rate * (1 - tax);
  let fv = 0;
  for (let k = 1; k <= years; k++) fv += annual * g ** k;
  return fv;
}

/** Both lines and the numbers under the chart. Inputs in fractions; null when an input is unusable. */
export function worthModel({ start, ret, increase, tax, years, annual }) {
  const ok = [start, ret, increase, tax, years, annual].every((v) => typeof v === "number" && Number.isFinite(v));
  if (!ok || start <= 0 || ret < 0 || ret + increase < 0 || tax < 0 || tax > 1 || years < 1) return null;
  const today = growth(start, ret, tax, years), better = growth(start, ret + increase, tax, years);
  const gain = better.at(-1) - today.at(-1), fv = paidFutureValue(annual, ret, tax, years);
  // After fees: the gain minus what the fees would have grown to at today's return (both are end-of-period dollars).
  return { today, better, gain, total: annual * years, fv, net: gain - fv };
}

/** "{name}" placeholders filled from `vars`; unknown ones are left as they are. */
export const fill = (tpl, vars) => String(tpl).replace(/\{(\w+)\}/g, (m, k) => (k in vars ? String(vars[k]) : m));
/** 1 -> "1%", 1.5 -> "1.5%", 0.25 -> "0.25%" (input in percent points). */
export const pctLabel = (x) => `${Math.round(x * 100) / 100}%`;
/** +$1,234 or −$1,234 (a true minus sign). */
export const signedMoney = (x) => (x < 0 ? "−" : "+") + money(Math.abs(x));

/** The texts a given input shows: line labels, the takeaway and its (i) text. `inp` is in percent points.
 * The takeaway leads with the net after fees; [[...]] marks the key figure (see keyHtml). When fees outweigh the gain,
 * `result_short` says so instead of printing a negative "more". */
export function worthText(copy, plan, inp, m) {
  const total = money(m.total), years = inp.years, increase = pctLabel(inp.increase);
  const tpl = m.net > 0 ? copy.result : copy.result_short;
  return {
    better: fill(copy.line_better, { increase }),
    today: copy.line_today,
    result: fill(tpl, { net: money(Math.abs(m.net)), years, increase, plan: plan.name }),
    costTip: fill(copy.cost_tip, { gain: money(m.gain), plan: plan.name, price: money(plan.price_annual_usd), years, total, fv: money(m.fv) }),
  };
}

/** Escaped text with each [[...]] wrapped as the site's key figure (the purple underline in style.css). */
export const keyHtml = (text) => esc(text).replace(/\[\[(.+?)\]\]/g, '<span class="key-figure">$1</span>');

/** The "Good to know" list as HTML. The first answer switches once the plan has a checkout link. */
export function faqHtml(faq, plan, hasCheckout, root = "", product = DEFAULTS.product_name) {
  const vars = { plan: plan.name, product, monthly: money(plan.price_monthly_usd), annual: money(plan.price_annual_usd),
    saving: money(plan.price_monthly_usd * 12 - plan.price_annual_usd) };
  return faq.items.map((it) => {
    let a = esc(fill(hasCheckout && it.a_checkout ? it.a_checkout : it.a, vars));
    if (it.link && /^[a-z-]+\/$/.test(it.link.href)) a = a.replace(esc(it.link.text), `<a href="${esc(root + it.link.href)}">${esc(it.link.text)}</a>`);
    return `<div class="reveal in"><h3>${esc(withProduct(it.q, product))}</h3><p>${a}</p></div>`;
  }).join("");
}

const num = (v) => (v === "" || v == null ? NaN : Number(String(v).replace(/[$,%\s]/g, "")));

/** Builds the section inside `root` (an empty element) and keeps the chart in step with the inputs. */
export function mountWorth(root, copy, plan) {
  const d = copy.defaults, L = copy.labels;
  // $ before and % after the number sit inside the box (shared .affix, style.css), so the labels carry no units.
  // Text inputs with a decimal keypad, not type=number: the browser's spin arrows would sit under the % sign.
  const U = copy.units || {};
  const field = (k, v) => {
    const [pre, suf] = U[k] || ["", ""];
    const cls = `affix${pre ? " has-pre" : ""}${suf ? " has-suf" : ""}`;
    return `<label><span>${esc(L[k])}</span><span class="${cls}">${pre ? `<span class="affix-pre" aria-hidden="true">${esc(pre)}</span>` : ""}<input id="worth-${k}" type="text" inputmode="decimal" autocomplete="off" value="${esc(Number(v).toLocaleString("en-US"))}">${suf ? `<span class="affix-suf" aria-hidden="true">${esc(suf)}</span>` : ""}</span></label>`;
  };
  root.innerHTML = `<div class="section-head center"><h2 id="worth-h">${esc(copy.title)} <span class="tip info" tabindex="0" role="note" aria-label="${esc(copy.model_tip)}" data-tip="${esc(copy.model_tip)}">i</span></h2></div>
    <div class="worth card-surface">
      <div class="worth-inputs">${field("start", d.start)}${field("ret", d.ret)}${field("increase", d.increase)}${field("tax", d.tax)}
        <div class="field"><span class="lbl" id="worth-years-l">${esc(L.years)}</span><div class="seg" role="group" aria-labelledby="worth-years-l">${d.year_options.map((y) => `<button type="button" data-years="${y}" aria-pressed="${y === d.years}">${y}</button>`).join("")}</div></div>
      </div>
      <figure class="chart-fig worth-fig"><div class="legend" id="worth-legend"></div><div class="chart" id="worth-chart"></div></figure>
      <p class="worth-result" id="worth-result" aria-live="polite"></p>
      <p class="muted small">${esc(copy.disclaimer)}</p>
    </div>`;
  const $ = (id) => root.querySelector("#" + id);
  let years = d.years;
  const draw = () => {
    const inp = { start: parseMoney($("worth-start").value) ?? NaN, ret: num($("worth-ret").value), increase: num($("worth-increase").value), tax: num($("worth-tax").value), years };
    const m = worthModel({ start: inp.start, ret: inp.ret / 100, increase: inp.increase / 100, tax: inp.tax / 100, years, annual: plan.price_annual_usd });
    if (!m) { $("worth-result").textContent = copy.invalid; return; }  // keep the last good chart
    const t = worthText(copy, plan, inp, m);
    const box = $("worth-chart"), W = Math.max(280, Math.round(box.clientWidth || 640)), H = W < 520 ? 200 : 240;
    const PT = 18, PB = 26, PR = W < 520 ? 4 : 80, PH = H - PT - PB, PW = W - PR;
    const [better, today] = linePaths([m.better, m.today], PW, PH);
    const top = Math.max(...m.better, ...m.today) * 1.06, y = (v) => PT + PH - 6 - (v / top) * (PH - 12);
    const lab = (x, yy, s, anchor, cls = "axis-text") => `<text class="${cls}" x="${x}" y="${yy}" text-anchor="${anchor}">${esc(s)}</text>`;
    const ends = W < 520 ? "" : lab(W - PR + 6, y(m.better.at(-1)) + 4, money(m.better.at(-1)), "start", "axis-text worth-end") + lab(W - PR + 6, Math.max(y(m.today.at(-1)) + 4, y(m.better.at(-1)) + 18), money(m.today.at(-1)), "start", "axis-text worth-end");
    box.innerHTML = `<svg viewBox="0 0 ${W} ${H}" role="img" aria-label="${esc(`${t.better}: ${money(m.better.at(-1))}. ${t.today}: ${money(m.today.at(-1))}.`)}">
      <line class="grid" x1="0" x2="${PW}" y1="${y(inp.start)}" y2="${y(inp.start)}"/>
      ${lab(0, y(inp.start) + 14, money(inp.start), "start")}
      <g transform="translate(0 ${PT})"><path class="worth-today" d="${today}"/><path class="worth-better" d="${better}"/></g>
      ${ends}${lab(0, H - 6, copy.axis_start, "start")}${lab(PW, H - 6, fill(copy.axis_end, { years }), "end")}</svg>`;
    $("worth-legend").innerHTML = `<span><i class="worth-key better"></i>${esc(t.better)}</span><span><i class="worth-key today"></i>${esc(t.today)}</span>`;
    $("worth-result").innerHTML = `${keyHtml(t.result)} <span class="tip info" tabindex="0" role="note" aria-label="${esc(t.costTip)}" data-tip="${esc(t.costTip)}">i</span>`;
  };
  // The start box: thousands separators as you type (100,000), caret kept in place (util.mjs groupInput).
  root.addEventListener("input", (e) => { if (e.target.id === "worth-start") groupInput(e.target); draw(); });
  for (const b of root.querySelectorAll("[data-years]")) b.addEventListener("click", () => {
    years = Number(b.dataset.years);
    for (const o of root.querySelectorAll("[data-years]")) o.setAttribute("aria-pressed", String(o === b));
    draw();
  });
  let w = 0;
  addEventListener("resize", () => { const n = $("worth-chart").clientWidth; if (n !== w) { w = n; draw(); } });
  draw();
}
