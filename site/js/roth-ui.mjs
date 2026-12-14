// Should I convert to a Roth? Three questions, then the answer on request, details below. The math and the words are in roth-model.mjs
// (shared with the Plus Tax tab). Nothing is stored or sent anywhere: the answers live in this page only.
import { $, el, parseMoney, groupDigits } from "./util.mjs";
import { STATUSES, TABLES, THIS_YEAR, NEXT_YEAR, tablesFor, convert, convertOrKeep, verdict, breakEvenLine, taxedPart, snapPoints, barLayout, headline, headlineParts, line, compare, money,
  METHOD, CHECKLIST, DISCLAIMER } from "./roth-model.mjs";

// The form starts empty; these invented examples show only as placeholders. Nothing is worked out until "Show my answer".
const EXAMPLE = { income: "60,000", balance: "300,000" };
const A = { status: null, income: "", balance: "", income2: "", gains: "", basis: "", state: "", years: "", growth: "", wrate: "", outside: true, amount: null, shown: false };
const ready = () => !!A.status && A.income !== "" && balance() > 0;

const num = (k) => parseMoney(A[k]) ?? 0;
const balance = () => Math.max(0, Math.round(num("balance")));
const accounts = () => [{ balance: balance(), kind: "ira" }];
const taxedShare = () => { const b = balance(); return b > 0 ? taxedPart(b, accounts(), accounts(), num("basis")) / b : 1; };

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
  const max = balance(), ordinary = num("income"), gains = num("gains"), share = taxedShare();
  const input = { year: THIS_YEAR, status: A.status, ordinary, taxedShare: share };
  const snaps = snapPoints(input, max);
  const start = snaps.find((s) => s.key === "b1")?.amount ?? snaps[snaps.length - 1]?.amount ?? Math.min(max, 50_000);
  const amount = Math.min(max, Math.max(0, A.amount ?? start));
  const taxed = max > 0 ? taxedPart(amount, accounts(), accounts(), num("basis")) : 0, state = num("state") / 100;
  const now = convert({ year: THIS_YEAR, status: A.status, ordinary, gains, amount, taxed, state });
  const rate = A.wrate !== "" ? num("wrate") / 100 : now.with.rate;
  const keep = convertOrKeep({ amount, taxed, tax: now.extra + now.stateTax, years: A.years !== "" ? num("years") : 20, growth: A.growth !== "" ? num("growth") / 100 : 0.06,
    withdrawRate: rate, fromOutside: A.outside });
  const next = convert({ year: NEXT_YEAR, status: A.status, ordinary: num("income2"), gains, amount, taxed, state });
  return { max, amount, snaps, now, next, keep };
}

function render() {
  const { max, amount, snaps, now, next, keep } = results();
  { const p = headlineParts(now); $("answer").replaceChildren(...(p.key ? [el("span", { class: "key-figure" }, p.key)] : []), p.rest); }
  bar($("bar-now"), barLayout(now));
  $("line").textContent = line(now);
  const slider = $("amount"); slider.max = String(Math.max(max, 1)); slider.step = max >= 5000 ? "100" : "10"; slider.value = String(amount);
  slider.setAttribute("aria-valuetext", money(amount)); $("amount-val").textContent = money(amount);
  const sn = $("snaps"); sn.replaceChildren();
  for (const s of snaps) sn.append(el("button", { type: "button", "aria-pressed": String(Math.abs(amount - s.amount) < 50), "data-v": String(s.amount) }, `${s.label} · ${money(s.amount)}`));
  if (max > 0) sn.append(el("button", { type: "button", "aria-pressed": String(amount === max), "data-v": String(max) }, `All · ${money(max)}`));
  $("verdict").textContent = amount > 0 ? verdict(keep) : ""; $("breakeven").textContent = amount > 0 ? breakEvenLine(keep) : "";
  $("wrate").placeholder = String(Math.round(now.with.rate * 1000) / 10);
  $("compare").textContent = compare(now, next);
  bar($("bar-next"), barLayout(next));
  const rows = [["Federal tax without converting", (r) => money(r.without.tax)], ["Federal tax with converting", (r) => money(r.with.tax)], ["Extra tax", (r) => money(r.extra)],
    [now.stateTax > 0 ? "Extra rate, federal and state" : "Extra rate on the amount", (r) => (r.effective == null ? "—" : (r.effective * 100).toFixed(1) + "%")]];
  const t = $("table"); t.replaceChildren();
  t.append(el("thead", {}, el("tr", {}, el("th", { scope: "col" }, el("span", { class: "sr-only" }, "Measure")), el("th", { scope: "col" }, now.year), el("th", { scope: "col" }, next.year))));
  t.append(el("tbody", {}, ...rows.map(([k, f]) => el("tr", {}, el("th", { scope: "row" }, k), el("td", {}, f(now)), el("td", {}, f(next))))));
}

/** The button wakes up once the three questions are answered; pressing it shows the answer and takes a phone to it. */
function gate() {
  $("go").disabled = A.shown || !ready(); $("go").hidden = A.shown;
  if (A.shown && !ready()) { A.shown = false; $("answer-box").hidden = true; $("adjust").hidden = true; $("go").hidden = false; $("go").disabled = true; }
}
function show() {
  if (!ready()) return;
  A.shown = true; $("answer-box").hidden = false; $("adjust").hidden = false; gate(); render();
  $("answer-box").scrollIntoView({ block: "start", behavior: "smooth" }); $("answer-box").focus({ preventScroll: true });
}

function init() {
  $("roth-form").hidden = false;
  const st = $("status");
  for (const [v, label] of STATUSES) st.append(el("button", { type: "button", "data-v": v, "aria-pressed": String(A.status === v) }, label));
  st.addEventListener("click", (e) => { const b = e.target.closest("button"); if (!b) return; A.status = b.dataset.v; A.amount = null;
    for (const x of st.children) x.setAttribute("aria-pressed", String(x === b)); gate(); if (A.shown) render(); });
  for (const k of ["income", "balance", "income2", "gains", "basis"]) {
    const i = $(k); i.placeholder = EXAMPLE[k] ?? (k === "income2" ? "Same as this year" : "0");
    i.addEventListener("input", () => {
      i.value = groupDigits(i.value); A[k] = i.value;
      if (k === "income" && !A.income2Touched) { A.income2 = i.value; $("income2").value = i.value; }  // next year follows this year until typed over
      if (k === "income2") A.income2Touched = true;
      if (k !== "income2" && k !== "gains") A.amount = null;  // back to the suggested amount
      gate(); if (A.shown) render();
    });
  }
  $("go").addEventListener("click", show);
  $("roth-form").addEventListener("keydown", (e) => { if (e.key === "Enter") { e.preventDefault(); show(); } });
  for (const [k, ph] of [["years", "20"], ["growth", "6"]]) { const i = $(k); i.placeholder = ph; i.addEventListener("input", () => { A[k] = i.value.replace(/[^\d.]/g, ""); i.value = A[k]; render(); }); }
  const wr = $("wrate"); wr.addEventListener("input", () => { A.wrate = wr.value.replace(/[^\d.]/g, ""); wr.value = A.wrate; render(); });
  const out = $("outside");
  for (const [v, label] of [[true, "Yes"], [false, "No, from the conversion"]]) out.append(el("button", { type: "button", "data-v": String(v), "aria-pressed": String(A.outside === v) }, label));
  out.addEventListener("click", (e) => { const b = e.target.closest("button"); if (!b) return; A.outside = b.dataset.v === "true"; for (const x of out.children) x.setAttribute("aria-pressed", String(x === b)); render(); });
  const state = $("state"); state.placeholder = "0"; state.addEventListener("input", () => { A.state = state.value.replace(/[^\d.]/g, ""); render(); });
  $("amount").addEventListener("input", (e) => { A.amount = +e.target.value; render(); });
  $("snaps").addEventListener("click", (e) => { const b = e.target.closest("button"); if (!b) return; A.amount = +b.dataset.v; render(); });
  for (const m of METHOD) $("method").append(el("li", {}, m));
  for (const c of CHECKLIST) $("checklist").append(el("li", {}, c));
  $("tables-note").textContent = `Tables: ${Object.values(TABLES).map((t) => `${t.label}, ${t.source}`).join("; ")}.`;
  $("disclaimer").textContent = DISCLAIMER;
  gate();
}
init();
