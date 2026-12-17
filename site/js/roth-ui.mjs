// Should I convert to a Roth? Inputs together at the top, the answer below on request (blurred when an input changes), details after. The math and the words are in roth-model.mjs
// (shared with the Plus Tax tab). Nothing is stored or sent anywhere: the answers live in this page only.
import { $, el, parseMoney, groupInput, infoTip } from "./util.mjs";
import { moneyLine } from "./money-line.mjs";
import { shareImageBlob } from "./share-image.mjs";
import { STATUSES, TABLES, THIS_YEAR, NEXT_YEAR, tablesFor, convert, convertOrKeep, verdictParts, breakEvenLine, WITHDRAW_TIP, EXAMPLE_WITHDRAW_RATE, incomeTip, GAINS_TIP, BASIS_TIP, K401_TIP, STATE_TIP, YEARS_TIP, GROWTH_TIP, chartSpec, shareText, barScale, savingsTip, PAY_TIP, CONSIDER, taxedPart, snapPoints, barLayout, headline, headlineParts, line, gainsLine, compare, money,
  METHOD, CHECKLIST, DISCLAIMER } from "./roth-model.mjs";

// The form starts empty; these invented examples show only as placeholders. Nothing is shown until "Show my answer".
// The (i) text for each assumptions field (income next year and tax rate at withdrawal keep theirs, from roth-model.mjs).
const TIPS = { gains: GAINS_TIP, basis: BASIS_TIP, k401: K401_TIP, state: STATE_TIP, years: YEARS_TIP, growth: GROWTH_TIP };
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

/** The tax bar: one row, other income then the converted amount in a step darker purple at each rate; thin dividers at the bracket edges, a key under it. */
function bar(host, layout) {
  host.replaceChildren();
  const wrap = el("div", { class: "rh-bar", role: "img", "aria-label": layout.alt });
  const stack = el("div", { class: "rh-stack", "aria-hidden": "true" });
  for (const s of layout.segments) {
    const i = el("i", { class: s.key === "other" ? "sw-other" : `rh-r${s.step}`, title: s.label }, ...(s.showLabel ? [el("span", {}, s.label)] : []));
    i.style.left = s.left + "%"; i.style.width = s.width + "%"; stack.append(i);
  }
  for (const e of layout.edges) { const d = el("b", { class: "rh-edge" }); d.style.left = e.left + "%"; stack.append(d); }
  wrap.append(el("small", { class: "rh-yr", "aria-hidden": "true" }, layout.year), stack);
  const key = el("ul", { class: "rh-key small muted", "aria-hidden": "true" }, ...layout.key.map((k) => el("li", {}, el("i", { class: k.key === "other" ? "sw-other" : `rh-r${k.step}` }), k.label)));
  host.append(wrap, key);
}

function results() {
  const max = total(), ordinary = num("income"), gains = num("gains"), share = taxedShare();
  const input = { year: THIS_YEAR, status: A.status, ordinary, taxedShare: share };
  const snaps = snapPoints(input, max);
  const start = snaps.find((s) => s.key === "b1")?.amount ?? snaps[snaps.length - 1]?.amount ?? Math.min(max, 50_000);
  const amount = Math.min(max, Math.max(0, A.amount ?? start));
  const taxed = max > 0 ? taxedPart(amount, accounts(), accounts(), num("basis")) : 0, state = num("state") / 100;
  const now = convert({ year: THIS_YEAR, status: A.status, ordinary, gains, amount, taxed, state });
  const rate = A.wrate !== "" ? num("wrate") / 100 : EXAMPLE_WITHDRAW_RATE;
  const years = A.years !== "" ? num("years") : 20;
  const keep = convertOrKeep({ amount, taxed, tax: now.extra + now.stateTax, years, growth: A.growth !== "" ? num("growth") / 100 : 0.06,
    withdrawRate: rate, fromOutside: A.outside });
  const next = convert({ year: NEXT_YEAR, status: A.status, ordinary: num("income2"), gains, amount, taxed, state });
  // the bars keep one scale, set by the largest amount you could convert, so only the converted segment grows as the slider moves
  const takenAll = (year, ordinary) => convert({ year, status: A.status, ordinary, gains, amount: max, taxed: max > 0 ? taxedPart(max, accounts(), accounts(), num("basis")) : 0, state });
  const scale = { now: barScale(takenAll(THIS_YEAR, ordinary)), next: barScale(takenAll(NEXT_YEAR, num("income2"))) };
  return { max, amount, snaps, now, next, keep, scale, year: Number(THIS_YEAR) + Math.round(years) };
}

/** The inputs that depend on the others: the amount slider with its snaps, and the tax-rate placeholder. Live, always. */
function renderInputs() {
  const { max, amount, snaps } = results();
  const slider = $("amount"); slider.max = String(Math.max(max, 1)); slider.step = max >= 5000 ? "100" : "10"; slider.value = String(amount);
  slider.setAttribute("aria-valuetext", money(amount)); $("amount-val").textContent = money(amount);
  const sn = $("snaps"); sn.replaceChildren();
  for (const s of snaps) sn.append(el("button", { type: "button", "aria-pressed": String(Math.abs(amount - s.amount) < 50), "data-v": String(s.amount) }, `${s.label} · ${money(s.amount)}`));
  if (max > 0) sn.append(el("button", { type: "button", "aria-pressed": String(amount === max), "data-v": String(max) }, `All · ${money(max)}`));
  $("wrate").placeholder = String(Math.round(EXAMPLE_WITHDRAW_RATE * 1000) / 10);
}

/** Convert (the Roth) and keep (the Traditional IRA plus any savings kept) over the years; the same spec draws the shared image. */
const lineChart = (c, year) => moneyLine($("chart-line"), chartSpec(c, THIS_YEAR, year));

/** Under the line chart, one item per line (the end values are on the chart), with the (i) on the savings in the orange one. */
function legend(c) {
  const host = $("legend"); host.replaceChildren();
  host.append(el("li", {}, el("i", { class: "sv-roth" }), "Roth IRA"));
  const li = el("li", {}, el("i", { class: "sv-keep" }), "Traditional IRA");
  if (c.fromOutside) { const [b, t] = infoTip("savings-leg", savingsTip(c.gainsRate)); li.append(" ", b, t); }
  host.append(li);
}

/** The results, worked out from the inputs as they stand when the button is pressed. */
function renderResults() {
  const { amount, now, next, keep, year, scale } = results();
  const both = amount > 0;
  $("keep-box").hidden = !both; $("share-box").hidden = !both;
  if (both) {
    const p = verdictParts(keep, year); $("keep-h").replaceChildren(el("span", { class: "key-figure" }, p.key), p.rest);
    $("lc-h").textContent = breakEvenLine(keep) || "Your money, converted or kept";
    lineChart(keep, year); legend(keep);
  }
  { const p = headlineParts(now); $("answer").replaceChildren(...(p.key ? [el("span", { class: "key-figure" }, p.key)] : []), p.rest); }
  bar($("bar-now"), barLayout(now, scale.now));
  $("line").textContent = line(now);
  { const g = gainsLine(now); $("gains-line").textContent = g; $("gains-line").hidden = !g; }
  $("compare").textContent = compare(now, next);
  if (both) refreshShare();
  bar($("bar-next"), barLayout(next, scale.next));
  const rows = [["Federal tax without converting", (r) => money(r.without.tax)], ["Federal tax with converting", (r) => money(r.with.tax)], ["Extra tax", (r) => money(r.extra)],
    [now.stateTax > 0 ? "Extra rate, federal and state" : "Extra rate on the amount", (r) => (r.effective == null ? "—" : (r.effective * 100).toFixed(1) + "%")]];
  const t = $("table"); t.replaceChildren();
  t.append(el("thead", {}, el("tr", {}, el("th", { scope: "col" }, el("span", { class: "sr-only" }, "Measure")), el("th", { scope: "col" }, now.year), el("th", { scope: "col" }, next.year))));
  t.append(el("tbody", {}, ...rows.map(([k, f]) => el("tr", {}, el("th", { scope: "row" }, k), el("td", {}, f(now)), el("td", {}, f(next))))));
}

/** The share image: made in this page from the current answer, shown as a small live thumbnail and downloaded by one button. With "Hide dollar amounts" on it carries no dollars. */
let shareUrl = null;
async function makeShare() {
  const { keep, year } = results(), hide = $("share-hide").checked;
  const label = (STATUSES.find(([v]) => v === A.status) || [, ""])[1];
  const blob = await shareImageBlob({ text: shareText({ keep, status: label, income: num("income"), year, hide }), spec: chartSpec(keep, THIS_YEAR, year, { hide }),
    legend: [{ color: "#a594ff", label: "Roth IRA" }, { color: "#fb9a5b", label: "Traditional IRA" }] });
  if (shareUrl) URL.revokeObjectURL(shareUrl);
  shareUrl = URL.createObjectURL(blob);
  $("share-img").src = shareUrl;
  $("share-note").textContent = `Made in your browser; nothing is uploaded. ${hide ? "Dollar amounts are hidden." : "This image shows your real dollar amounts."}`;
  return shareUrl;
}
const shareFailed = () => { $("share-note").textContent = "The image could not be made in this browser."; };
let shareTimer = 0;
/** The thumbnail follows the toggle and the inputs, a moment after the last change. */
function refreshShare() { clearTimeout(shareTimer); shareTimer = setTimeout(() => makeShare().catch(shareFailed), 120); }
/** The one button: makes the image from the answer as it stands and downloads it. */
async function downloadShare() {
  clearTimeout(shareTimer);
  try {
    const url = await makeShare(), a = el("a", { href: url, download: "roth-conversion-check.png" });
    document.body.append(a); a.click(); a.remove();
  } catch { shareFailed(); }
}

/** The answer blocks are blurred, inert and hidden from screen readers while they no longer match the inputs (the slider stays live). */
function showState() {
  for (const r of document.querySelectorAll(".rh-blurable")) { r.classList.toggle("blur", A.stale); r.inert = A.stale; if (A.stale) r.setAttribute("aria-hidden", "true"); else r.removeAttribute("aria-hidden"); }
  const go = $("go"); go.hidden = A.shown && !A.stale; go.setAttribute("aria-disabled", String(!ready()));
  if (ready()) clearMissing(); go.textContent = A.shown ? "Update my answer" : "Show my answer";
  $("next-box").hidden = !A.shown; $("adv-q").hidden = $("adjust").open;
}
/** Any input changed: the slider follows at once; once an answer is shown, it goes stale until the button is pressed again. */
function changed() { if (ready()) renderInputs(); if (A.shown) A.stale = true; showState(); }
/** The amount slider and its snaps: the answer follows at once and stays sharp, unless another input has already made it stale. */
function amountChanged() { renderInputs(); if (!A.stale) renderResults(); showState(); }
/** "Show my answer" before the inputs are in: it stays focusable (aria-disabled, not disabled) and, on click or hover, says what is missing. */
const missing = () => [!A.status && $("status"), A.income === "" && $("income"), !(balance() > 0) && $("balance")].filter(Boolean);
function clearMissing() { for (const n of document.querySelectorAll(".rh-missing")) n.classList.remove("rh-missing"); $("go-hint").hidden = true; }
function hint(focus) {
  const m = missing(); if (!m.length) return;
  $("go-hint").hidden = false;
  if (focus) { for (const n of m) n.classList.add("rh-missing"); (m[0].id === "status" ? m[0].querySelector("button") : m[0]).focus(); }
}
function show() {
  if (!ready()) { hint(true); return; }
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
      groupInput(i); A[k] = i.value;
      if (k === "income" && !A.income2Touched) { A.income2 = i.value; $("income2").value = i.value; }  // next year follows this year until typed over
      if (k === "income2") A.income2Touched = true;
      if (k !== "income2" && k !== "gains") A.amount = null;  // back to the suggested amount
      changed();
    });
  }
  $("share-dl").addEventListener("click", downloadShare);
  $("share-hide").addEventListener("change", refreshShare);
  $("go").addEventListener("click", show);
  $("go").addEventListener("mouseenter", () => { if (!ready()) hint(false); }); $("go").addEventListener("mouseleave", () => { if (!document.querySelector(".rh-missing")) $("go-hint").hidden = true; });
  $("roth-form").addEventListener("keydown", (e) => { if (e.key === "Enter") { e.preventDefault(); show(); } });
  for (const [k, ph] of [["years", "20"], ["growth", "6"]]) { const i = $(k); i.placeholder = ph; i.addEventListener("input", () => { A[k] = i.value.replace(/[^\d.]/g, ""); i.value = A[k]; changed(); }); }
  for (const k of ["income", "income2"]) { const [b, t] = infoTip(k, incomeTip(A.status)); $(`${k}-tip`).append(b); $(`f-${k}`).append(t); }
  for (const [k, text] of Object.entries(TIPS)) { const [b, t] = infoTip(k, text); $(`${k}-tip`).append(b); $(`f-${k}`).append(t); }
  const wr = $("wrate"); wr.addEventListener("input", () => { A.wrate = wr.value.replace(/[^\d.]/g, ""); wr.value = A.wrate; changed(); });
  { const [btn, tip] = infoTip("wrate", WITHDRAW_TIP); $("wrate-tip").append(btn); $("f-wrate").append(tip); }
  { const [b, t] = infoTip("savings-in", PAY_TIP); $("out-tip").append(b); $("f-out").append(t); }
  const out = $("outside");
  for (const [v, label] of [[true, "Yes"], [false, "No"]]) out.append(el("button", { type: "button", "data-v": String(v), "aria-pressed": String(A.outside === v) }, label));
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
