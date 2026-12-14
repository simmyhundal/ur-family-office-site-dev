// Should I convert to a Roth? Inputs together at the top, the answer below on request (blurred when an input changes), details after. The math and the words are in roth-model.mjs
// (shared with the Plus Tax tab). Nothing is stored or sent anywhere: the answers live in this page only.
import { $, el, parseMoney, groupDigits, infoTip } from "./util.mjs";
import { moneyLine } from "./money-line.mjs";
import { STATUSES, TABLES, THIS_YEAR, NEXT_YEAR, tablesFor, convert, convertOrKeep, verdictParts, breakEvenLine, WITHDRAW_TIP, incomeTip, GAINS_TIP, lineSeries, savingsTip, PAY_TIP, CONSIDER, taxedPart, snapPoints, barLayout, headline, headlineParts, line, compare, money,
  METHOD, CHECKLIST, DISCLAIMER } from "./roth-model.mjs";

// The form starts empty; these invented examples show only as placeholders. Nothing is shown until "Show my answer".
const EXAMPLE = { income: "60,000", balance: "300,000" };
const A = { status: null, income: "", balance: "", income2: "", gains: "", basis: "", k401: "", state: "", years: "", growth: "", wrate: "", outside: true, amount: null, shown: false, stale: false };
const ready = () => !!A.status && A.income !== "" && balance() > 0;

const num = (k) => parseMoney(A[k]) ?? 0;
const balance = () => Math.max(0, Math.round(num("balance")));
const k401 = () => Math.max(0, Math.round(num("k401")));
const total = () => balance() + k401();  // what can be converted: IRAs and old 401(k)s
// An old 401(k) is fully pre-tax and stays out of the pro-rata share, which uses IRA balances only (taxedPart does this by `kind`).
const accounts = () => [{ balance: balance(), kind: "ira" }, ...(k401() > 0 ? [{ balance: k401(), kind: "401k" }] : [])];
const taxedShare = () => { const b = total(); return b > 0 ? taxedPart(b, accounts(), accounts(), num("basis")) / b : 1; };

function bar(host, layout) {
  host.replaceChildren();
  const wrap = el("div", { class: "rh-bar", role: "img", "aria-label": layout.alt });
  const stack = el("div", { class: "rh-stack", "aria-hidden": "true" });
  for (const s of layout.segments) { const i = el("i", { class: `sw-${s.key}`, title: s.label }); i.style.left = s.left + "%"; i.style.width = s.width + "%"; stack.append(i); }
  const zones = el("div", { class: "rh-zones", "aria-hidden": "true" });
  for (const z of layout.zones) {
    const i = el("i", { class: z.rate === 0 ? "rh-std" : "" }, el("span", {}, `${Math.round(z.rate * 100)}%`));
    i.style.left = z.left + "%"; i.style.width = z.width + "%"; if (z.rate) i.style.opacity = Math.min(1, 0.55 + z.rate * 1.2);
    zones.append(i);
  }
  wrap.append(el("small", { class: "rh-yr", "aria-hidden": "true" }, layout.year), stack, zones);
  host.append(wrap);
}

function results() {
  const max = total(), ordinary = num("income"), gains = num("gains"), share = taxedShare();
  const input = { year: THIS_YEAR, status: A.status, ordinary, taxedShare: share };
  const snaps = snapPoints(input, max);
  const start = snaps.find((s) => s.key === "b1")?.amount ?? snaps[snaps.length - 1]?.amount ?? Math.min(max, 50_000);
  const amount = Math.min(max, Math.max(0, A.amount ?? start));
  const taxed = max > 0 ? taxedPart(amount, accounts(), accounts(), num("basis")) : 0, state = num("state") / 100;
  const now = convert({ year: THIS_YEAR, status: A.status, ordinary, gains, amount, taxed, state });
  const rate = A.wrate !== "" ? num("wrate") / 100 : now.with.rate;
  const years = A.years !== "" ? num("years") : 20;
  const keep = convertOrKeep({ amount, taxed, tax: now.extra + now.stateTax, years, growth: A.growth !== "" ? num("growth") / 100 : 0.06,
    withdrawRate: rate, fromOutside: A.outside });
  const next = convert({ year: NEXT_YEAR, status: A.status, ordinary: num("income2"), gains, amount, taxed, state });
  return { max, amount, snaps, now, next, keep, year: Number(THIS_YEAR) + Math.round(years) };
}

/** The inputs that depend on the others: the amount slider with its snaps, and the tax-rate placeholder. Live, always. */
function renderInputs() {
  const { max, amount, snaps, now } = results();
  const slider = $("amount"); slider.max = String(Math.max(max, 1)); slider.step = max >= 5000 ? "100" : "10"; slider.value = String(amount);
  slider.setAttribute("aria-valuetext", money(amount)); $("amount-val").textContent = money(amount);
  const sn = $("snaps"); sn.replaceChildren();
  for (const s of snaps) sn.append(el("button", { type: "button", "aria-pressed": String(Math.abs(amount - s.amount) < 50), "data-v": String(s.amount) }, `${s.label} · ${money(s.amount)}`));
  if (max > 0) sn.append(el("button", { type: "button", "aria-pressed": String(amount === max), "data-v": String(max) }, `All · ${money(max)}`));
  $("wrate").placeholder = String(Math.round(now.with.rate * 1000) / 10);
}

/** Convert (the Roth) and keep (the Traditional IRA plus any savings kept) over the years. Each is marked where its tax is paid: keep steps
 * down at the end; convert steps down at the start, or, when the tax comes from savings, is marked there with the amount. */
function lineChart(c, year) {
  const l = lineSeries(c), pts = (k) => l.points.map((p) => ({ x: p.t, y: p[k] })), p0 = l.points[0];
  moneyLine($("chart-line"), { alt: l.alt, xLabels: [THIS_YEAR, String(year)],
    lines: [{ cls: "convert", points: pts("convert"), end: { y: l.convertEnd, text: money(l.convertEnd) } },
      { cls: "keep", points: pts("keep"), end: { y: l.keepEnd, text: money(l.keepEnd) } }],
    step: { from: "keep", fromY: l.keepBeforeTax, toY: l.keepEnd, label: "Taxed when you withdraw" },
    start: { cls: "convert", label: `Taxed when you convert${c.fromOutside ? `: ${l.paid}` : ""}`, fromY: c.fromOutside ? null : c.amount, toY: p0.convert, lowY: Math.min(p0.convert, p0.keep) } });
}

/** Under the line chart, one item per line: what it ends at, with the (i) on the savings in the orange one. */
function legend(c) {
  const host = $("legend"); host.replaceChildren();
  host.append(el("li", {}, el("i", { class: "sv-roth" }), `Roth, tax-free ${money(c.convertValue)}`));
  const li = el("li", {}, el("i", { class: "sv-keep" }), `${c.fromOutside ? "Traditional IRA plus savings kept" : "Traditional IRA"}, after tax ${money(c.keepValue)}`);
  if (c.fromOutside) { const [b, t] = infoTip("savings-leg", savingsTip(c.gainsRate)); li.append(" ", b, t); }
  host.append(li);
}

/** The results, worked out from the inputs as they stand when the button is pressed. */
function renderResults() {
  const { amount, now, next, keep, year } = results();
  const both = amount > 0;
  $("keep-box").hidden = !both;
  if (both) {
    const p = verdictParts(keep, year); $("keep-h").replaceChildren(el("span", { class: "key-figure" }, p.key), p.rest);
    $("lc-h").textContent = breakEvenLine(keep) || "Your money, converted or kept";
    lineChart(keep, year); legend(keep);
  }
  { const p = headlineParts(now); $("answer").replaceChildren(...(p.key ? [el("span", { class: "key-figure" }, p.key)] : []), p.rest); }
  bar($("bar-now"), barLayout(now));
  $("line").textContent = line(now);
  $("key-gains").hidden = !(num("gains") > 0);
  $("compare").textContent = compare(now, next);
  bar($("bar-next"), barLayout(next));
  const rows = [["Federal tax without converting", (r) => money(r.without.tax)], ["Federal tax with converting", (r) => money(r.with.tax)], ["Extra tax", (r) => money(r.extra)],
    [now.stateTax > 0 ? "Extra rate, federal and state" : "Extra rate on the amount", (r) => (r.effective == null ? "—" : (r.effective * 100).toFixed(1) + "%")]];
  const t = $("table"); t.replaceChildren();
  t.append(el("thead", {}, el("tr", {}, el("th", { scope: "col" }, el("span", { class: "sr-only" }, "Measure")), el("th", { scope: "col" }, now.year), el("th", { scope: "col" }, next.year))));
  t.append(el("tbody", {}, ...rows.map(([k, f]) => el("tr", {}, el("th", { scope: "row" }, k), el("td", {}, f(now)), el("td", {}, f(next))))));
}

/** The answer blocks are blurred, inert and hidden from screen readers while they no longer match the inputs (the slider stays live). */
function showState() {
  for (const r of document.querySelectorAll(".rh-blurable")) { r.classList.toggle("blur", A.stale); r.inert = A.stale; if (A.stale) r.setAttribute("aria-hidden", "true"); else r.removeAttribute("aria-hidden"); }
  const go = $("go"); go.hidden = A.shown && !A.stale; go.disabled = !ready(); go.textContent = A.shown ? "Update my answer" : "Show my answer";
  $("next-box").hidden = !A.shown; $("adv-q").hidden = $("adjust").open;
}
/** Any input changed: the slider follows at once; once an answer is shown, it goes stale until the button is pressed again. */
function changed() { if (ready()) renderInputs(); if (A.shown) A.stale = true; showState(); }
/** The amount slider and its snaps: the answer follows at once and stays sharp, unless another input has already made it stale. */
function amountChanged() { renderInputs(); if (!A.stale) renderResults(); showState(); }
function show() {
  if (!ready()) return;
  A.shown = true; A.stale = false; $("results").hidden = false; renderInputs(); renderResults(); showState();  // shown first, so the line chart can measure its width
  const box = $("keep-box").hidden ? $("results") : $("keep-box"); box.scrollIntoView({ block: "start", behavior: "smooth" }); box.focus({ preventScroll: true });
}

function init() {
  $("roth-form").hidden = false;
  const st = $("status");
  for (const [v, label] of STATUSES) st.append(el("button", { type: "button", "data-v": v, "aria-pressed": String(A.status === v) }, label));
  st.addEventListener("click", (e) => { const b = e.target.closest("button"); if (!b) return; A.status = b.dataset.v; A.amount = null;
    for (const x of st.children) x.setAttribute("aria-pressed", String(x === b));
    for (const k of ["income", "income2"]) $(`tip-${k}`).textContent = incomeTip(A.status);  // the tip follows the filing status
    changed(); });
  for (const k of ["income", "balance", "income2", "gains", "basis", "k401"]) {
    const i = $(k); i.placeholder = EXAMPLE[k] ?? (k === "income2" ? "Same as this year" : "0");
    i.addEventListener("input", () => {
      i.value = groupDigits(i.value); A[k] = i.value;
      if (k === "income" && !A.income2Touched) { A.income2 = i.value; $("income2").value = i.value; }  // next year follows this year until typed over
      if (k === "income2") A.income2Touched = true;
      if (k !== "income2" && k !== "gains") A.amount = null;  // back to the suggested amount
      changed();
    });
  }
  $("go").addEventListener("click", show);
  $("roth-form").addEventListener("keydown", (e) => { if (e.key === "Enter") { e.preventDefault(); show(); } });
  for (const [k, ph] of [["years", "20"], ["growth", "6"]]) { const i = $(k); i.placeholder = ph; i.addEventListener("input", () => { A[k] = i.value.replace(/[^\d.]/g, ""); i.value = A[k]; changed(); }); }
  for (const k of ["income", "income2"]) { const [b, t] = infoTip(k, incomeTip(A.status)); $(`${k}-tip`).append(b); $(`f-${k}`).append(t); }
  { const [b, t] = infoTip("gains", GAINS_TIP); $("gains-tip").append(b); $("f-gains").append(t); }
  const wr = $("wrate"); wr.addEventListener("input", () => { A.wrate = wr.value.replace(/[^\d.]/g, ""); wr.value = A.wrate; changed(); });
  { const [btn, tip] = infoTip("wrate", WITHDRAW_TIP); $("wrate-tip").append(btn); $("f-wrate").append(tip); }
  { const [b, t] = infoTip("savings-in", PAY_TIP); $("out-tip").append(b); $("f-out").append(t); }
  const out = $("outside");
  for (const [v, label] of [[true, "Yes"], [false, "No, from the conversion"]]) out.append(el("button", { type: "button", "data-v": String(v), "aria-pressed": String(A.outside === v) }, label));
  out.addEventListener("click", (e) => { const b = e.target.closest("button"); if (!b) return; A.outside = b.dataset.v === "true"; for (const x of out.children) x.setAttribute("aria-pressed", String(x === b)); changed(); });
  const state = $("state"); state.placeholder = "0"; state.addEventListener("input", () => { A.state = state.value.replace(/[^\d.]/g, ""); changed(); });
  $("amount").addEventListener("input", (e) => { A.amount = +e.target.value; amountChanged(); });
  $("snaps").addEventListener("click", (e) => { const b = e.target.closest("button"); if (!b) return; A.amount = +b.dataset.v; amountChanged(); });
  // The question under the inputs opens Advanced (the What if tab's "fine-tune" link does the same there); the link goes once it is open.
  $("adv-open").addEventListener("click", () => { $("adjust").open = true; $("adv-q").hidden = true; $("years").focus(); });
  $("adjust").addEventListener("toggle", () => { $("adv-q").hidden = $("adjust").open; });
  for (const m of METHOD) $("method").append(el("li", {}, m));
  for (const c of CHECKLIST) $("checklist").append(el("li", {}, c));
  for (const c of CONSIDER) $("consider").append(el("li", {}, c));
  $("tables-note").textContent = `Tables: ${Object.values(TABLES).map((t) => `${t.label}, ${t.source}`).join("; ")}.`;
  $("disclaimer").textContent = DISCLAIMER;
  showState();
  let lastW = 0; addEventListener("resize", () => { const w = $("chart-line").clientWidth; if (A.shown && !A.stale && w && w !== lastW) { lastW = w; renderResults(); } });
}
init();
