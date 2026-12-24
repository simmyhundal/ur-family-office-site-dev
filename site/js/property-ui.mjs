// "Should I buy this property?" The screen only: the maths is property-model.mjs, the questions and words property-answer.mjs, the spreadsheet property-excel.mjs.
// Ask first, answer on request, blur the answer when an input no longer matches it (docs/ux-acceptance.md). Nothing is saved or sent.
import { $, el, svg, parseMoney, groupInput, infoTip } from "./util.mjs";
import { run, gapAt, homeOf, HORIZON_MAX } from "./property-model.mjs";
import * as A from "./property-answer.mjs";
import { makeFile } from "./property-excel.mjs";
const { FIELDS, FIELD, GROUPS, EXAMPLE, NAMES, money, trim, about, big$, short$, plural, altOf, nameOf, tipOf, applies, show: fmt } = A;

const sv = (tag, at, text) => { const n = svg(tag, at); if (text != null) n.textContent = text; return n; };
const BASICS = ["price", "down", "rate", "years"];
/** What has been typed. b: main boxes, rent: one for each use, a: the other assumptions, t: stress tests, ok: odd values the person chose to keep. */
const S = { mode: "live", state: "CA", b: { price: "", down: "", rate: "", years: "" }, rent: { live: "", rent: "" }, a: {}, t: {}, ok: {}, err: new Set(), shown: false, stale: false, xmax: 15 };

/** What was typed, as a number: null when empty, NaN when it can't be read (never a guess). */
function read(s, unit) {
  const t = String(s ?? "").trim(); if (t === "") return null;
  if (unit === "$") { const v = parseMoney(t); return v == null ? NaN : Math.round(v); }
  const m = /^([-−]?)(\d+\.?\d*|\.\d+)\s*(%|years?|yrs?|months?)?$/i.exec(t); return m ? (m[1] ? -1 : 1) * m[2] : NaN;
}
const good = (v) => (Number.isFinite(v) ? v : null);
/** The tidy form of a readable value; a small decimal we need to ask about stays as typed. */
const tidy = (s, u) => { const v = good(read(s, u)); return v == null ? s : u !== "$" ? String(v) : /\.\d/.test(s) && v < 1000 ? s : v.toLocaleString("en-US"); };

/** Every input as numbers. Untouched or blank assumptions use their default; `bad` lists what can't be read. */
function inputs() {
  const bad = new Set(), get = (id, s, u) => { const v = read(s, u); if (Number.isNaN(v)) bad.add(id); return good(v); };
  const i = { mode: S.mode, state: S.state, bad, price: get("price", S.b.price, "$"), down: get("down", S.b.down, "$"), rate: get("rate", S.b.rate, "%"), years: get("years", S.b.years, "years"), rent: get("rent", S.rent[S.mode], "$") };
  for (const f of FIELDS) { const t = S.a[f.id]; i[f.id] = t === undefined || t === "" ? null : f.opts || f.sel ? t : get("a-" + f.id, t, f.u); }
  i.rateTyped = i.rate; if (i.down != null && i.down === i.price) { i.rate = 0; bad.delete("rate"); }
  return A.complete(i);
}

const typed = (id) => (id === "rent" ? S.rent[S.mode] : id.startsWith("a-") ? S.a[id.slice(2)] : S.b[id]) ?? "";
/** 0.0625 typed for 6.25%: the value probably meant, or null. */
const meant = (v, lo, hi) => [v * 100, v * 10].map((x) => +x.toFixed(4)).find((x) => x >= lo && x <= hi) ?? null;
/** Everything that stops an answer, in page order: {id, text, group, fix}. `fix` offers a one-tap correction. */
function problems() {
  const i = inputs(), out = [], add = (id, text, more) => out.push({ id, text, ...more }), seen = (id) => S.ok[id] === typed(id), D = "Use a number like 750,000, 750k or 1.2m.";
  const basic = { price: ["Enter the price.", D], down: ["Enter cash down, or 0.", D], rate: ["Enter a loan rate.", "Use a number like 6.25."], rent: ["Enter one month’s rent.", "Use a number like 4,800 or 4.8k."], years: ["Enter how many years.", "Use a whole number like 10."] };
  const rules = { price: () => (i.price < 1000 ? (/\.\d/.test(S.b.price) ? "Write it in full, or add k or m, like 1.2m." : "Enter a price of at least $1,000.") : i.price > 1e8 && "This check works up to $100 million."),
    down: () => (i.down < 1000 && /\.\d/.test(S.b.down) ? "Write it in full, or add k or m, like 1.2m." : i.price != null && i.down > i.price && "That’s more than the price. Lower it, or raise the price."),
    rate: () => (i.rate < 0 || i.rate > 25) && "Enter a loan rate between 0% and 25%.",
    rent: () => (i.rent < 100 && /\.\d/.test(S.rent[S.mode]) ? "Write it in full, or add k, like 4.8k." : i.price >= 1000 && i.rent > i.price * 0.1 && "That’s very high for this price. Enter one month’s rent."),
    years: () => (i.years < 1 || i.years > HORIZON_MAX || i.years % 1) && `Enter whole years, from 1 to ${HORIZON_MAX}.` };
  const low = (id, v, lo, hi, t) => { const x = meant(v, lo, hi); add(id, x == null ? `${trim(v, 4)}% is very low for ${t}.` : `Did you mean ${trim(x)}%?`, { fix: x, keep: `Keep ${trim(v, 4)}%`, group: FIELD[id.slice(2)]?.g }); };
  for (const id of ["price", "down", "rate", "rent", "years"]) { if (i.bad.has(id)) { add(id, `We can’t read that. ${basic[id][1]}`); continue; } if (i[id] == null) { add(id, basic[id][0], { empty: true }); continue; }
    const t = rules[id](); if (t) add(id, t); else if (id === "rate" && i.rate > 0 && i.rate < 1 && !seen("rate")) low("rate", i.rate, 2, 15, "a loan"); }
  for (const f of FIELDS) { if (!f.u || !applies(f, i)) continue; const id = "a-" + f.id, v = i[f.id], g = { group: f.g };
    if (i.bad.has(id)) add(id, `We can’t read that. ${f.u === "$" ? D : "Use a number like " + trim(f.d ?? f.auto(i)) + "."}`, g); else if (v == null) continue;
    else if (v < f.min || v > f.max || (f.int && v % 1)) add(id, `Enter ${f.int ? "a whole number" : "a number"} from ${fmt(f, f.min)} to ${fmt(f, f.max)}.`, g);
    else if (f.id === "income" && v > 0 && v < 1000) add(id, "Write it in full, or add k, like 180k.", g);
    else if (f.low && typed(id) && v > 0 && v < f.low && !seen(id)) low(id, v, f.lo * 0.4, Math.min(f.max, f.hi * 2), "this"); }
  return out;
}

/* ---- controls ---- */
/** One number box: separators, k and m as you type; on leaving it, the tidy value and any message under it. */
function wire(inp, unit, set) {
  inp.addEventListener("input", () => { if (unit === "$") groupInput(inp); set(inp.value); changed(); inView(inp); });
  inp.addEventListener("focus", () => setTimeout(() => inView(inp), 250));
  inp.addEventListener("blur", () => { const t = tidy(inp.value, unit); if (t !== inp.value) { inp.value = t; set(t); } for (const x of problems()) if (!x.empty && (x.id === inp.id || (inp.id === "price" && x.id === "down"))) S.err.add(x.id); errorsSoon(); });
}
/** Keeps the box being typed in (and its message) clear of the pinned button and the keyboard. */
function inView(inp) { if (document.activeElement !== inp || !$("go").parentNode.classList.contains("pin")) return; const b = (inp.closest(".field") || inp).getBoundingClientRect().bottom, top = $("go").parentNode.getBoundingClientRect().top - 12; if (b > top) scrollBy({ top: b - top, behavior: "auto" }); }

/* A message sits right under its own box. It waits for the finger to lift, so nothing moves under a tap. */
let pressing = false, waiting = false;
addEventListener("pointerdown", () => { pressing = true; }, true); for (const e of ["pointerup", "pointercancel"]) addEventListener(e, () => { pressing = false; if (waiting) setTimeout(errors); }, true);
function errorsSoon() { if (pressing) waiting = true; else errors(); }
function errors() {
  waiting = false; const P = new Map(problems().map((p) => [p.id, p])); for (const id of S.err) if (!P.has(id)) S.err.delete(id);
  for (const n of document.querySelectorAll(".err[data-for]")) { const id = n.dataset.for; if (!S.err.has(id) || P.get(id).text !== n.dataset.text) { const c = $(id); if (c) { c.removeAttribute("aria-invalid"); c.removeAttribute("aria-describedby"); } n.remove(); } }
  for (const id of S.err) { const p = P.get(id), c = $(id); if (!c || $("err-" + id)) continue; const n = el("div", { class: "err", id: "err-" + id, "data-for": id, "data-text": p.text }, p.text);
    if (p.keep) { const put = (v) => { id.startsWith("a-") ? (S.a[id.slice(2)] = v) : (S.b[id] = v); c.value = v; changed(); c.focus(); };
      const k = el("button", { type: "button", class: "link" }, p.keep); k.onclick = () => { S.ok[id] = typed(id); changed(); c.focus(); }; const row = el("div", {}, k);
      if (p.fix != null) { const y = el("button", { type: "button", class: "link" }, `Use ${trim(p.fix)}%`); y.onclick = () => put(String(p.fix)); row.prepend(y); } n.append(row); }
    c.closest(".affix").after(n); c.setAttribute("aria-invalid", "true"); c.setAttribute("aria-describedby", "err-" + id); }
}
function segs(host, opts, val, set) { host.replaceChildren(...opts.map(([v, t]) => el("button", { type: "button", "data-v": v, "aria-pressed": String(v === val) }, t))); host.onclick = (e) => { const b = e.target.closest("button"); if (!b) return; for (const x of host.children) x.setAttribute("aria-pressed", String(x === b)); set(b.dataset.v); host.querySelector("[aria-pressed=true]")?.focus({ preventScroll: true }); }; }
function box(id, unit, value) {
  const inp = el("input", { type: "text", id, inputmode: unit === "$" ? "numeric" : "decimal" }), sign = el("span", { class: unit === "$" ? "affix-pre" : "affix-suf", "aria-hidden": "true" }, unit); inp.value = value;
  return [inp, unit === "$" ? el("span", { class: "affix has-pre" }, sign, inp) : el("span", { class: "affix has-suf", style: `--sufw:${unit === "%" ? 34 : 24 + unit.length * 9}px` }, inp, sign)];
}
const head = (label, b) => (b.setAttribute("aria-label", `About: ${typeof label === "string" ? label : label.textContent}`), 0) || el("span", { class: "lbl" }, label, " ", b);

function modeFields() {
  segs($("mode"), [["live", "Live in it"], ["rent", "Rent it out"]], S.mode, (v) => { if (v === S.mode) return; S.b.rate = A.rateOnSwitch(S.b.rate, S.rateTyped, v); S.mode = v; S.err.clear(); modeFields(); buildGroups(); changed(); }); fine();
  const put = (id, label, unit, val, ph, tip, set) => { const [b, t] = infoTip(id, tip), [inp, wrap] = box(id, unit, val); inp.placeholder = ph; $("f-" + id).replaceChildren(head(el("label", { for: id }, label), b), wrap, t); wire(inp, unit, set); };
  put("rate", "Loan rate", "%", S.b.rate, EXAMPLE[S.mode].rate, A.RATE_TIP[S.mode], (v) => { if (v !== S.b.rate) S.rateTyped = true; S.b.rate = v; });
  put("rent", A.RENT_LABEL[S.mode], "$", S.rent[S.mode], EXAMPLE[S.mode].rent, A.RENT_TIP[S.mode], (v) => { S.rent[S.mode] = v; });
  put("years", "Years you’d keep it", "years", S.b.years, EXAMPLE[S.mode].years, A.YEARS_TIP, (v) => { S.b.years = v; });
}
function placeField() {
  const [b, t] = infoTip("state", A.STATE_TIP), seg = el("div", { class: "seg", id: "state", role: "group", "aria-labelledby": "l-state" });
  segs(seg, A.PLACES, S.state, (v) => { if (v === S.state) return; S.state = v; buildGroups(); fine(); changed(); }); $("f-state").replaceChildren(head(el("span", { id: "l-state" }, "State"), b), seg, t);
}

const PAIR = { home: "If you buy", alt: "If you don’t" }, PAYOUTS = ["sp", "div", "bondInt"];
function pickAlt(v) {
  const now = inputs(); if (v === "own") for (const k of PAYOUTS) S.a[k] = String(now[k]); else for (const k of PAYOUTS) delete S.a[k];  // "My own" starts from what was showing
  for (const k of PAYOUTS) { S.err.delete("a-" + k); delete S.ok["a-" + k]; } S.a.alt = v; buildGroups(); fine(); changed(); $("a-alt").focus();
}
function buildGroups() {
  const open = new Set([...document.querySelectorAll(".group[open]")].map((d) => d.dataset.g)), i = inputs(); $("groups").replaceChildren();
  for (const [g, name] of GROUPS) {
    const fs = FIELDS.filter((f) => f.g === g && (!f.on || f.on === S.mode)); if (!fs.length) continue;
    const grid = el("div", { class: "fields" }), d = el("details", { class: "details group", "data-g": g }, el("summary", {}, el("span", { class: "sum-t" }, name(S.mode)), el("span", { class: "sum-v", id: `gv-${g}` })), grid); if (open.has(g)) d.open = true;
    for (const f of fs) {
      const id = "a-" + f.id, [b, t] = infoTip(id, tipOf(f, i)), row = el("div", { class: "field" + (f.wide && (S.mode === "rent" || f.id === "alt") ? " wide" : ""), id: "f-" + f.id }); let lab, ctl;
      const set = (v) => { S.a[f.id] = v; sync(); changed(); };
      if (f.opts) { lab = el("span", { id: "l-" + f.id }, nameOf(f, i)); ctl = el("div", { class: "seg", id, role: "group", "aria-labelledby": "l-" + f.id }); segs(ctl, f.opts(S.mode), i[f.id], set); }
      else if (f.sel) { lab = el("label", { for: id }, nameOf(f, i)); ctl = el("select", { id }, ...f.sel.map(([v, x]) => el("option", { value: v }, x))); ctl.addEventListener("change", () => (f.id === "alt" ? pickAlt : set)(ctl.value)); }
      else { lab = el("label", { for: id }, nameOf(f, i)); const [inp, wrap] = box(id, f.u, ""); ctl = wrap; wire(inp, f.u, (v) => { S.a[f.id] = v; }); inp.addEventListener("blur", () => { if (inp.value.trim() === "") { delete S.a[f.id]; sync(); } }); }
      row.append(head(lab, b), ctl, el("div", { class: "was", id: "w-" + f.id, hidden: "" }), el("div", { class: "effect", id: "e-" + f.id }), t);
      if (PAYOUTS.includes(f.id)) row.classList.add("t-alt"); if (f.id === "home") row.classList.add("t-buy");
      let host = grid; if (f.pair) { host = grid.querySelector(`[data-pair="${f.pair}"]`); if (!host) { host = el("div", { class: "pair", "data-pair": f.pair, role: "group", "aria-labelledby": "ph-" + f.pair }, el("h3", { id: "ph-" + f.pair }, PAIR[f.pair])); grid.append(host); } } host.append(row);
    }
    if (g === "tax") { const [b, t] = infoTip("rates", A.RATES_TIP); grid.append(el("p", { class: "rates small tipped wide" }, el("span", { id: "rates" }), " ", b, t)); }
    $("groups").append(d);
    if (g === "tax" && S.state === "CA") d.append(el("details", { class: "details" }, el("summary", {}, "California rules used"), el("ul", { class: "rules" }, ...A.linesFor(A.CALIFORNIA, i).map((x) => el("li", {}, x)))));
  }
  sync();
}
/** Pre-filled values follow what they depend on (inflation, state) until typed over; rows that don't apply go. */
function sync() {
  const i = inputs();
  for (const f of FIELDS) { const row = $("f-" + f.id); if (!row) continue; row.hidden = !applies(f, i); if (f.opts) continue; const c = $("a-" + f.id); if (document.activeElement === c && !f.sel) continue;
    const own = S.a[f.id], v = own !== undefined && own !== "" ? own : f.auto ? f.auto(i) : f.d; c.value = f.sel ? String(v) : v === own ? tidy(own, f.u) : f.u === "$" ? v.toLocaleString("en-US") : String(+(+v).toFixed(2)); }
  for (const k of PAYOUTS) { const d = altOf(i)[k], w = $("w-" + k); w.hidden = i.alt === "own" || i[k] === d; w.textContent = `Changed from ${trim(d)}%`; }
  $("rates").textContent = A.ratesLine(i); $("who").textContent = `${i.status === "mfj" ? "Married" : "Single"}, ${short$(i.income)} income`;
  $("reset").hidden = !Object.keys(S.a).length;
}

/* ---- state ---- */
function changed() {
  const i = inputs(), pc = i.price > 0 && i.down != null && i.down <= i.price ? Math.round((i.down / i.price) * 100) + "%" : ""; $("down-pct").textContent = pc; $("rate").placeholder = i.price > 0 && i.down === i.price ? "No loan" : EXAMPLE[S.mode].rate;
  if (S.shown) S.stale = true; sync(); errorsSoon(); state();
}
function state() {
  const p = problems(), r = $("results"), go = $("go"), pin = S.shown && S.stale; $("ex-box").hidden = [...Object.values(S.b), S.rent[S.mode]].some((v) => v !== "");
  r.classList.toggle("blur", S.stale); r.inert = S.stale; for (const e of document.querySelectorAll(".effect, .group > summary .sum-v, #sums")) e.classList.toggle("blur", S.stale);
  go.setAttribute("aria-disabled", String(!!p.length)); go.textContent = S.shown ? "Update my answer" : "Show my answer"; go.parentNode.hidden = S.shown && !S.stale; go.parentNode.classList.toggle("pin", pin); document.body.classList.toggle("pinned", pin); $("hint").textContent = p.length ? `Not ready yet: ${p[0].text}` : "";
  $("xl").disabled = !S.shown || S.stale; $("xl-msg").textContent = "";
}
function show() {
  for (const k of BASICS) $(k).value = S.b[k] = tidy(S.b[k], k === "rate" ? "%" : k === "years" ? "years" : "$"); $("rent").value = S.rent[S.mode] = tidy(S.rent[S.mode], "$");
  const p = problems();
  if (p.length) { for (const x of p) { S.err.add(x.id); if (x.group) openGroup(x.group); } errors(); const c = $(p[0].id); c.focus({ preventScroll: true }); c.closest(".field").scrollIntoView({ block: "center", behavior: "auto" }); return; }
  S.shown = true; S.stale = false; $("results").hidden = false; S.xmax = Math.min(HORIZON_MAX, Math.max(15, inputs().years + 5)); state(); render();
  $("answer").scrollIntoView({ block: "start" }); $("answer").focus({ preventScroll: true });
}
const openGroup = (g) => { $("adjust").open = true; document.querySelector(`[data-g="${g}"]`).open = true; };

/* ---- the answer ---- */
const lead = (g, m) => (about(g) === 0 ? "Even" : `${g > 0 ? "Buy" : NAMES[m].short} +${short$(Math.abs(g))}`), cls = (g) => (g > 0 ? "win-buy" : "win-alt");
const table = (heads, rows, cl = "") => el("table", { class: cl }, el("thead", {}, el("tr", {}, ...heads.map((h) => el("th", { scope: "col" }, h)))), el("tbody", {}, ...rows));
const tr = (cells, total) => el("tr", total ? { class: "total" } : {}, ...cells.map((c, k) => (c instanceof Node && /^T[DH]$/.test(c.tagName) ? c : el(k ? "td" : "th", k ? {} : { scope: "row" }, c))));
/** The one marker for "all other things being equal"; opens the note in Fine print, which links back. */
const star = () => el("a", { href: "#same", class: "star", "aria-label": "Note: all other things being equal" }, "*");
const named = ([b, t], label) => { b.setAttribute("aria-label", label); return [b, t]; };
let tips = null, later = 0;  // made once; their words follow the answer

/** Redraws the answer. quick: the slider is moving, so the slower sections follow once it rests. */
function render(quick) {
  const i = inputs(), N = A.namesOf(i), Q = run(i, S.xmax), y = i.years, gap = Q.gap[y], be = A.breakEven(i), v = A.verdict(i, gap, be);
  tips ??= { be: named(infoTip("be", ""), "What did I enter?"), chart: infoTip("chart", ""), tax: named(infoTip("taxsaved", ""), "How is this worked out?") };
  tips.be[1].textContent = v.note; tips.chart[1].textContent = A.chartTip(i);
  $("verdict").replaceChildren(v.head.pre, el("span", { class: "key-figure" }, v.head.key), v.head.post); $("breakeven").replaceChildren(v.line, star(), ...tips.be);
  $("taxsave").hidden = i.mode !== "live"; if (i.mode === "live") { tips.tax[1].textContent = A.taxTip(i); $("taxsave").replaceChildren(A.taxLine(Q.first) + " ", ...tips.tax); }
  const E = A.events(Q, y), title = A.crossing(i, Q.gap); $("chart-h").textContent = A.chartTitle(i, E, y); $("lead").replaceChildren(title.replace("*", ""), ...(title.endsWith("*") ? [star()] : []));
  $("chart-sub").replaceChildren("Each drop is costs and tax ", ...tips.chart); $("xl-msg").textContent = ""; chart(Q, y, N, E);
  $("key").replaceChildren(...["buy", "alt"].map((k) => { const s = sv("svg", { viewBox: "0 0 26 8", "aria-hidden": "true" }); s.append(sv("line", { x1: 0, x2: 26, y1: 4, y2: 4, class: `ln ${k}` })); return el("li", {}, s, N[k], el("span", { class: "muted" }, A.saleWords(E.sale[k]))); }));
  const st = $("stay"); st.max = S.xmax; st.value = y; st.setAttribute("aria-valuetext", plural(y)); $("stay-v").textContent = plural(y);
  const rest = () => { flipTable(i, gap, N); effects(i, gap); monthly(i, Q); grid(i, gap, N); stress(i, gap, N); sums(i, Q, y, N); };
  clearTimeout(later); if (quick) later = setTimeout(rest, 140); else rest();
}
const BASIC = { price: { t: "Price", u: "$" }, down: { t: "Cash down", u: "$" }, rate: { t: "Loan rate", u: "%" }, state: { t: "State" } };
function flipTable(i, gap, N) {
  const found = A.flips(i), win = gap > 0 ? N.altDoes : "Buying", place = Object.fromEntries(A.PLACES);
  $("flips").replaceChildren(found.length ? table(["Change one thing", "Now", `${win} wins at`], found.map((x) => {
    const f = BASIC[x.id] || FIELD[x.id], b = el("button", { type: "button", class: "link" }, nameOf(f, i)); b.onclick = () => goTo(x.id);
    if (x.id === "state") return tr([b, place[x.now], x.at === "own" ? `a flat ${trim(i.stateRate)}% state tax` : place[x.at]]);
    const near = (z) => (f.u === "$" ? money(Math.round(z / 1000) * 1000) : trim(z, Math.abs(x.at - x.now) < 0.1 ? 2 : 1) + "%"); return tr([b, f.u === "$" ? money(x.now) : trim(x.now) + "%", `${x.at > x.now ? "above" : "below"} ${near(x.at)}`]);
  })) : el("p", { class: "muted" }, "No single change within a normal range flips it."));
}
/** Each side's money up to the sale, with a dashed drop (as on the Roth check) wherever costs or tax come out. */
function chart(Q, year, N, E) {
  const host = $("chart"), W = Math.max(260, Math.round(host.clientWidth || 600)), H = W < 480 ? 290 : 320, m = { l: 50, r: 72, t: 16, b: 28 }, n = Q.n, all = [...E.held.buy.slice(0, year + 1), ...E.held.alt.slice(0, year + 1), E.start, Q.buy[year], Q.alt[year]], max = Math.max(...all, 1), min = Math.min(...all, 0);
  const raw = (max - min) / 6, pw = Math.pow(10, Math.floor(Math.log10(raw))), step = [1, 2, 2.5, 5, 10].find((k) => k * pw >= raw) * pw, y0 = Math.floor(min / step) * step, y1 = Math.ceil(max / step) * step;
  const X = (x) => m.l + (x / n) * (W - m.l - m.r), Y = (v) => H - m.b - ((v - y0) / (y1 - y0)) * (H - m.t - m.b), s = sv("svg", { viewBox: `0 0 ${W} ${H}`, "aria-hidden": "true" });
  for (let k = 0; k <= Math.round((y1 - y0) / step); k++) { const v = y0 + k * step, zero = Math.abs(v) < step / 1e6; s.append(sv("line", { class: zero ? "zero" : "grid", x1: m.l, x2: W - m.r, y1: Y(v), y2: Y(v) }), sv("text", { class: "tick", x: m.l - 6, y: Y(v) + 4, "text-anchor": "end" }, zero ? "$0" : short$(v))); }
  const xs = [5, 10, 20].find((q) => X(q) - X(0) >= 72) || 20; for (let x = 0; x <= n; x += xs) s.append(sv("text", { class: "tick", x: X(x), y: H - 6, "text-anchor": x === 0 ? "start" : x === n ? "end" : "middle" }, x === 0 ? "Today" : `Year ${x}`));
  s.append(sv("line", { class: "at", x1: X(year), x2: X(year), y1: m.t, y2: H - m.b }));
  const off = { buy: -4, alt: 4 }, drop = (k, x, from, to) => { if (Math.abs(Y(from) - Y(to)) >= 1) s.append(sv("line", { class: `drop ${k}`, x1: x, x2: x, y1: Y(from), y2: Y(to) })); };
  for (const k of ["alt", "buy"]) { const at = X(year) + off[k]; // side by side at the sale, so one drop never hides the other
    s.append(sv("polyline", { class: `ln ${k}`, points: E.held[k].slice(0, year + 1).map((v, x) => `${(X(x) + (off[k] * x) / year).toFixed(1)},${Y(v).toFixed(1)}`).join(" ") }));
    drop(k, X(0), E.start, E.held[k][0]); drop(k, at, E.held[k][year], Q[k][year]); s.append(sv("circle", { class: `dot ${k}`, cx: at, cy: Y(Q[k][year]), r: 5 })); }
  const lab = ["buy", "alt"].map((k) => ({ k, v: Q[k][year], y: Y(Q[k][year]) + 5 })).sort((a, b) => a.y - b.y), gapY = 18 - (lab[1].y - lab[0].y); if (gapY > 0) { lab[0].y -= gapY / 2; lab[1].y += gapY / 2; }
  for (const l of lab) s.append(sv("text", { class: `val ${l.k}`, x: X(year) + 13, y: Math.min(H - m.b - 4, l.y) }, short$(l.v)));
  // the first drop's words sit under both lines, or above them when there is no room below
  const words = A.dayOneWords(E), reach = [0, 1, 2, 3, 4, 5, 6].filter((x) => x <= year && X(x) < X(0) + 190), low = Math.max(...["buy", "alt"].flatMap((k) => reach.map((x) => Y(E.held[k][x])))), high = Math.min(Y(E.start), ...["buy", "alt"].flatMap((k) => reach.map((x) => Y(E.held[k][x]))));
  const roomy = X(year) - X(0) > 190 || lab[1].y + 14 < low, topY = roomy ? high : Math.min(high, lab[0].y - 12), under = roomy && low + 20 + 16 * (words.length - 1) <= H - m.b - 6; words.forEach((t, n) => s.append(sv("text", { class: "event", x: X(0) + 8, y: under ? low + 20 + 16 * n : topY - 12 - 16 * (words.length - 1 - n) }, t)));
  const sl = $("stay"); sl.style.marginLeft = X(1) - 8 + "px"; sl.style.width = X(n) - X(1) + 16 + "px";  // the slider's thumb sits right under the marker
  host.replaceChildren(s); host.setAttribute("aria-label", `Line chart of what each side holds, with drops for costs and tax. ${words.length ? words.join(". ") + ". " : ""}Sold after ${plural(year)}: ${N.buy}, ${short$(E.held.buy[year])} before the sale, ${short$(Q.buy[year])} after; ${N.alt}, ${short$(E.held.alt[year])} before, ${short$(Q.alt[year])} after.`);
}
/** Under each assumption: how far the answer moves between the two ends of a normal range, all bars on one scale. */
function effects(i, gap) {
  const E = A.importance(i, gap), top = Math.max(1, ...E.map((e) => e.swing)), best = {};
  for (const e of E) { const h = $("e-" + e.f.id); h.className = "effect" + (e.flip ? " flips" : ""); const bar = el("i"); bar.style.width = (e.swing / top) * 100 + "%";
    h.replaceChildren(el("span", { class: "track", "aria-hidden": "true" }, bar), el("span", {}, `${e.words}: ${about(e.swing) < 100 ? "hardly matters" : `moves it ${short$(e.swing)}`}`, ...(e.flip ? [". ", el("b", {}, "Can flip the answer")] : []))); if (!best[e.f.g] || e.swing > best[e.f.g]) best[e.f.g] = e.swing; }
  for (const [g] of GROUPS) if ($("gv-" + g)) $("gv-" + g).textContent = best[g] === undefined ? "" : best[g] < 100 ? "Hardly matters" : `Up to ${short$(best[g])}`;
}
function monthly(i, Q) {
  const f = Q.first, m = (v) => money(Math.round(v / 12 / 10) * 10), signedM = (v) => (Math.round(v / 120) === 0 ? "$0" : v > 0 ? "−" + m(v) : "+" + m(-v)); let rows;
  if (i.mode === "live") { const own = f.paid + f.running + f.tax; $("month-v").textContent = `Owning ${m(own)}, renting ${m(f.got)}`;
    rows = [tr(["Loan payment", m(f.paid), "–"]), tr(["Tax, insurance, upkeep and fees", m(f.running), "–"]), tr(["Income tax saved", f.tax < 0 ? "−" + m(-f.tax) : "$0", "–"]), tr(["Rent and renter’s insurance", "–", m(f.got)]), tr(["Total a month", m(own), m(f.got)], 1)];
    $("month").replaceChildren(table(["Year one", "Owning", "Renting"], rows)); }
  else { const left = f.net, cap = (f.got - f.running + f.pmi) / i.price; $("month-v").textContent = left >= 0 ? `${m(left)} left over` : `${m(-left)} short`;
    rows = [tr(["Rent when full", m(f.rent)]), tr(["Empty weeks and manager", "−" + m(f.rent - f.got)]), tr(["Tax, insurance, upkeep and fees", "−" + m(f.running)]), tr(["Loan payment", signedM(f.paid)]), tr(["Tax on the rent", signedM(f.tax)]), tr([left >= 0 ? "Left over a month" : "You’d add a month", m(Math.abs(left))], 1)];
    tips.cap ??= infoTip("cap", "A year’s rent after costs, before the loan, divided by the price. Investors use it to compare rentals.");
    $("month").replaceChildren(table(["Year one", "A month"], rows), el("p", { class: "tipped" }, `Cap rate ${trim(cap * 100, 1)}% `, ...tips.cap)); }
  $("month").append(el("p", {}, `Cash needed on day one: ${money(about(Q.cash0))}${Q.start > Q.cash0 + 1 ? `, by selling about ${money(about(Q.start))} of investments` : ""}.`));
}
function grid(i, gap, N) {
  const h = homeOf(i); let buys = 0;
  const rows = [-2, -1, 0, 1, 2].map((a) => tr([`Homes ${trim(h + a, 1)}%`, ...[-2, 0, 2].map((b) => { const g = a || b ? gapAt({ ...i, home: h + a, sp: i.sp + b }) : gap; if (g > 0) buys++; return el("td", { class: `${g > 0 ? "c-buy" : "c-alt"}${!a && !b ? " mine" : ""}` }, lead(g, i.mode)); })]));
  $("grid").replaceChildren(table(["Growth a year", ...[-2, 0, 2].map((b) => `${altOf(i).s} ${trim(i.sp + b, 1)}%`)], rows, "growth"), el("p", {}, "The outlined box is your answer.")); $("grid-v").textContent = buys === 15 ? "Buying ahead in all 15" : buys === 0 ? `${N.altDoes} ahead in all 15` : `Buying ahead in ${buys} of 15`;
}
/** The two events people can set themselves live in their own rows; typing there redraws the results, not the boxes. */
function stress(i, gap, N) {
  const cell = (g) => el("span", { class: cls(g) }, lead(g, i.mode)), D = A.stressDefaults(i), signed = (v) => (v < 0 ? "−" : "+") + short$(Math.abs(v)), near = (v) => Math.sign(v) * about(v);
  const own$ = (k, u, name) => { const b = el("input", { type: "text", class: u === "$" ? "d" : "n", id: "t-" + k, inputmode: "numeric", "aria-label": name }), reset = () => D[k].toLocaleString("en-US");
    b.value = S.t[k] !== undefined ? tidy(S.t[k], u) : reset(); b.addEventListener("input", () => { if (u === "$") groupInput(b); S.t[k] = b.value; fillIn(); }); b.addEventListener("blur", () => { if (!b.value.trim()) { delete S.t[k]; b.value = reset(); } else if (S.t[k] !== undefined) b.value = S.t[k] = tidy(b.value, u); fillIn(); }); return b; };
  const name = { empty: () => [el("span", { class: "nb" }, "Empty for", own$("empty", "months", "Months empty")), " months"], repair: () => ["One big repair of ", el("span", { class: "nb" }, "$", own$("repair", "$", "Cost of the repair")), " ", el("span", { class: "nb" }, "in year", own$("repairYear", "years", "Year of the repair"))] };
  const rows = A.stressTests(i).map((t) => ({ k: t.k, th: el("th", { scope: "row" }, ...(name[t.k] ? name[t.k]() : [t.t])), a: el("td"), b: el("td") })), worst = el("p");
  $("stress").replaceChildren(table(["If this happens", "Effect on buying", "Then ahead"], [tr(["Your answer", "", cell(gap)], 1), ...rows.map((x) => el("tr", {}, x.th, x.b, x.a))]), ...(i.mode === "live" ? [] : [worst]));
  function fillIn() {
    const own = {}, wrong = {}, rule = { empty: [1, Math.min(36, i.years * 12), "months"], repair: [0, 1e8, "$"], repairYear: [1, i.years, "years"] };
    for (const k in rule) { if (S.t[k] === undefined || String(S.t[k]).trim() === "") continue; const [lo, hi, u] = rule[k], v = read(S.t[k], u); if (Number.isNaN(v) || v < lo || v > hi || (k === "repairYear" && v % 1)) wrong[k] = k === "repair" ? "Use a number like 20,000 or 20k." : k === "empty" ? `Enter 1 to ${hi} months.` : `Enter a year from 1 to ${hi}, before you sell.`; else own[k] = v; }
    const T = A.stressTests(i, own), off = (k) => (k === "empty" ? wrong.empty : k === "repair" ? wrong.repair || wrong.repairYear : k === "both" && ((i.mode === "rent" && wrong.empty) || wrong.repair || wrong.repairYear));
    rows.forEach((x, n) => { const w = off(x.k), g = T[n].gap; x.th.querySelector(".err")?.remove(); if (w) { x.a.textContent = x.b.textContent = "–"; if (x.k !== "both") x.th.append(el("div", { class: "err" }, w)); return; } x.a.replaceChildren(cell(g));
      if (T[n].early) { const e = A.breakEven({ ...i, years: 3 }); x.b.textContent = e.kind === "always" ? "Wins at any rent" : e.kind === "never" ? "No rent is enough" : `Break-even rent ${money(Math.round(e.rent / 10) * 10)}`; } else x.b.textContent = signed(near(g) - near(gap)); });
    for (const k in rule) { const b = $("t-" + k); if (b) wrong[k] ? b.setAttribute("aria-invalid", "true") : b.removeAttribute("aria-invalid"); }
    const ok = T.filter((t, n) => !off(rows[n].k)), same = ok.filter((t) => t.gap > 0 === gap > 0).length, who = gap > 0 ? "Buying" : N.altDoes;
    worst.textContent = `The most you’d have to add in any one year: ${big$(Math.max(...ok.map((t) => t.worst)))}.`; $("stress-v").textContent = same === ok.length ? `${who} holds up in all ${ok.length}` : `${who} holds up in ${same} of ${ok.length}`;
  }
  fillIn();
}
function sums(i, Q, y, N) {
  const r = Q.rows[y], d = "–", neg = (v) => (Math.abs(v) < 0.5 ? "$0" : v > 0 ? "−" + money(v) : "+" + money(-v)), today = Q.gap[y] / Math.pow(1 + i.infl / 100, y);
  const rows = [tr(["Money you start with", money(Q.start), money(Q.start)]), ...(i.mode === "live" ? [tr(["Loan payments", money(r.loan), d]), tr(["Running costs", money(r.run), d]), tr(["Income tax saved", neg(-r.tax).replace("+", "−"), d]), tr(["Rent and renter’s insurance", d, money(r.rent)])] : [tr(["Rent collected", money(r.rent), d]), tr(["Loan payments", neg(r.loan), d]), tr(["Running costs", neg(r.run), d]), tr(["Tax on the rent", neg(r.tax), d])]),
    tr(["Extra invested or saved", money(r.buyPot), money(r.altPot)]), tr([`Sale price after ${plural(y)}`, money(r.val), d]), tr(["Selling costs", neg(r.cost), d]), tr(["Loan still owed", neg(r.bal), d]), tr(["Tax on the sale", neg(r.tax_), neg(r.altTax)]), tr(["Investments and deposit", money(r.pot), money(r.altPotEnd)]), tr(["You walk away with", money(Q.buy[y]), money(Q.alt[y])], 1)];
  $("sums").replaceChildren(el("h3", {}, "How the money adds up"), table(["", "Buy", N.short], rows), el("p", {}, `In today’s money, the lead is about ${big$(today)}.`));
}
function goTo(id) {
  const main = id === "state" || BASICS.includes(id), t = $(main ? id : "a-" + id); if (!main) openGroup(FIELD[id].g);
  t.scrollIntoView({ block: "center" }); (t.matches(".seg") ? t.querySelector("button") : t).focus({ preventScroll: true });
}
function fine() {
  const i = inputs(), li = (x) => el("li", {}, x); $("advice").textContent = A.ADVICE;
  $("method").replaceChildren(...A.linesFor(A.METHOD, i).map(li)); $("missing").replaceChildren(...A.linesFor(A.LEFT_OUT, i).map(li));
  $("sources").replaceChildren(...A.sourcesFor(i).map(([, rule, who, href]) => el("li", {}, `${rule}: `, el("a", { href, rel: "noopener" }, who))));
}

/* ---- the spreadsheet: this page's inputs as live formulas, checked against the page before it is handed over ---- */
async function download() {
  const b = $("xl"), say = (t) => { $("xl-msg").textContent = t; }; if (b.disabled) return; b.disabled = true; say("Making your file…"); await new Promise((r) => setTimeout(r, 30));
  try {
    const { blob, name, off } = await makeFile(inputs()); if (!blob) { console.warn("The file differs from the page", off); say("We couldn’t make a file that matches this page, so nothing was downloaded."); return; }
    const href = URL.createObjectURL(blob), a = el("a", { href, download: name }); document.body.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(href), 60_000); say("Downloaded.");
  } catch (e) { console.warn(e); say("We couldn’t make the file in this browser."); } finally { b.disabled = !S.shown || S.stale; }
}

function fill() { for (const k of ["price", "down"]) $(k).value = S.b[k]; modeFields(); buildGroups(); changed(); }
function init() {
  const back = el("a", { href: "#answer", hidden: "" }, "Back to where you were"); $("same").append(A.SAME, " ", back); $("flip-h").append(star()); placeField();
  for (const k of ["price", "down"]) wire($(k), "$", (v) => { S.b[k] = v; });
  $("form").addEventListener("submit", (e) => e.preventDefault()); $("form").addEventListener("keydown", (e) => { if (e.key === "Enter" && e.target.tagName === "INPUT") { e.preventDefault(); show(); } });
  $("example").onclick = () => { const { rent, ...b } = EXAMPLE[S.mode]; S.b = b; S.rateTyped = false; S.rent[S.mode] = rent; fill(); $("go").focus({ preventScroll: true }); };
  $("reset").onclick = () => { S.a = {}; S.err.clear(); buildGroups(); fine(); changed(); $("adjust").querySelector("summary").focus(); };
  $("go").onclick = show; $("xl").onclick = download;
  let from = null; document.addEventListener("click", (e) => { const a = e.target.closest(".star"); if (!a) return; e.preventDefault(); from = a; $("fine").open = true; back.hidden = false; $("same").scrollIntoView({ block: "center" }); $("same").focus({ preventScroll: true }); });
  back.onclick = (e) => { e.preventDefault(); const t = from?.isConnected ? from : $("breakeven").querySelector(".star"); if (!t) return; t.scrollIntoView({ block: "center" }); t.focus({ preventScroll: true }); };
  $("stay").addEventListener("input", (e) => { S.b.years = $("years").value = e.target.value; render(true); });
  const vv = window.visualViewport; if (vv) for (const e of ["resize", "scroll"]) vv.addEventListener(e, () => { $("go").parentNode.style.bottom = Math.max(0, innerHeight - vv.height - vv.offsetTop) + "px"; });  // sits on top of the phone's keyboard
  let w = 0; addEventListener("resize", () => { const c = $("chart").clientWidth; if (S.shown && !S.stale && c && c !== w) { w = c; render(); } });
  fill();
}
init();
