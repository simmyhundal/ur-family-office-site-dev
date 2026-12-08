// Will your retirement money last? Step-by-step questions, then the money-flow tank and the cheat sheet.
// Nothing is stored or sent anywhere: the answers live in this page only. The numbers come from retire-model.mjs.
import { $, el, svg, money, parseMoney, groupDigits } from "./util.mjs";
import { project, cheatSheet, RMD_AGE, END_AGE, HEIR_TAX, STYLES, STATES } from "./retire-model.mjs";

// Clearly invented example answers (replace with yours).
const EXAMPLE = { filing: "mfj", age: "72", spouseAge: "66", state: "OH",
  youReceiving: "yes", youSS: "26000", youStart: "", spReceiving: "no", spSS: "18000", spStart: "67", pension: "12000",
  ira: "650000", roth: "90000", brokerage: "300000", basis: "", bank: "40000",
  hasRental: "yes", rentalValue: "450000", rentalRent: "18000", rentalShare: "100",
  hasBusiness: "no", bizValue: "", bizIncome: "", bizShare: "100",
  spending: "100000", charity: "8000", qcd: "yes", style: "balanced" };
const answers = { ...EXAMPLE };

const pct = (x) => (x * 100).toFixed(1).replace(/\.0$/, "") + "%";
const married = () => answers.filing === "mfj";
const INFL = "Today’s dollars. We raise it about 2.5% a year for inflation.";
const SHARE = "100% if you (and your spouse) own all of it; less if others own part.";
const BASIS_TIP = "What you paid for the investments in this account, including reinvested dividends. Your statement calls it ‘cost basis’. Not sure? Leave it blank and we’ll assume 60% of today’s value.";
const yesNo = [["yes", "Yes"], ["no", "No"]];
const EX = "Example values: replace with yours.";

const STEPS = [
  { title: "About you", why: "Ages set when required IRA withdrawals start and which tax breaks apply.",
    note: `Nothing you type is stored or sent anywhere. ${EX}`,
    fields: [
      { id: "filing", label: "Filing", type: "choice", options: [["mfj", "Married"], ["single", "Single"]] },
      { id: "age", label: "Your age", type: "age" },
      { id: "spouseAge", label: "Spouse’s age", type: "age", show: married },
      { id: "state", label: "Which state do you live in?", type: "select", options: STATES },
    ] },
  { title: "Social Security and pensions", why: "Steady income means less to take from savings.", note: EX,
    fields: [
      { id: "youReceiving", label: "Are you already receiving Social Security?", type: "choice", options: yesNo },
      { id: "youSS", label: () => (answers.youReceiving === "yes" ? "Your Social Security, a year" : "Your expected Social Security, a year"), type: "money", hint: "Rises with inflation." },
      { id: "youStart", label: "Age you’ll start", type: "age", min: 62, show: () => answers.youReceiving === "no" },
      { id: "spReceiving", label: "Is your spouse already receiving it?", type: "choice", options: yesNo, show: married },
      { id: "spSS", label: () => (answers.spReceiving === "yes" ? "Spouse’s Social Security, a year" : "Spouse’s expected Social Security, a year"), type: "money", show: married },
      { id: "spStart", label: "Age your spouse will start", type: "age", min: 62, show: () => married() && answers.spReceiving === "no" },
      { id: "pension", label: "Pensions, a year", type: "money" },
    ] },
  { title: "Savings", why: "Each kind of account is taxed differently.", note: EX,
    fields: [
      { id: "ira", label: "Traditional IRA or 401(k)", type: "money" },
      { id: "roth", label: "Roth IRA", type: "money" },
      { id: "brokerage", label: "Taxable brokerage account", type: "money" },
      { id: "basis", label: "What you paid for it (optional)", type: "money", optional: true, tip: BASIS_TIP, hint: "Blank: we use 60% of its value." },
      { id: "bank", label: "Checking and savings (all banks)", type: "money", hint: "Earns about 2% a year." },
    ] },
  { title: "Property and business", why: "Most people have neither; tap None.", note: EX,
    fields: [
      { id: "hasRental", label: "Rental property", type: "choice", options: [["no", "None"], ["yes", "I have one"]] },
      { id: "rentalValue", label: "What it’s worth", type: "money", show: () => answers.hasRental === "yes" },
      { id: "rentalRent", label: "Rent after costs, a year", type: "money", show: () => answers.hasRental === "yes" },
      { id: "rentalShare", label: "How much of it does your household own?", type: "percent", hint: SHARE, show: () => answers.hasRental === "yes" },
      { id: "hasBusiness", label: "Small business", type: "choice", options: [["no", "None"], ["yes", "I have one"]] },
      { id: "bizValue", label: "What it’s worth", type: "money", show: () => answers.hasBusiness === "yes" },
      { id: "bizIncome", label: "Paid to the owners a year (profit or dividends)", type: "money", show: () => answers.hasBusiness === "yes" },
      { id: "bizShare", label: "How much of it does your household own?", type: "percent", hint: SHARE, show: () => answers.hasBusiness === "yes" },
    ] },
  { title: "Spending and giving", why: "This is what your savings must keep paying for.", note: EX,
    fields: [
      { id: "spending", label: "Spending, a year", type: "money", hint: INFL },
      { id: "charity", label: "Gifts to charity, a year", type: "money", hint: INFL },
      { id: "qcd", label: "Give to charity straight from your IRA instead of your bank account?", type: "choice", options: yesNo,
        hint: "From age 70½, gifts sent directly from an IRA to a charity aren’t taxed (a ‘qualified charitable distribution’).",
        show: () => parseMoney(answers.charity) > 0 },
    ] },
  { title: "Investing", why: "How fast your savings grow drives everything.", note: "",
    fields: [
      { id: "style", label: "How you invest", type: "choice",
        options: Object.entries(STYLES).map(([k, r]) => [k, `${k[0].toUpperCase() + k.slice(1)} ${pct(r)}`]) },
    ] },
];

let step = 0;
const labelOf = (f) => (typeof f.label === "function" ? f.label() : f.label);

// ---------- steps ----------
function fieldHtml(f) {
  const wrap = el("div", { class: "field", "data-field": f.id });
  const lblId = `lbl-${f.id}`;
  const head = el("span", { class: "lbl", id: lblId }, labelOf(f));
  wrap.append(head);
  const described = [`err-${f.id}`, f.hint && `hint-${f.id}`, f.tip && `tip-${f.id}`].filter(Boolean).join(" ");
  if (f.tip) {   // (i): a real button, so it works by tap, keyboard and hover; the text is its description
    const btn = el("button", { type: "button", class: "rt-info", "aria-describedby": `tip-${f.id}`, "aria-expanded": "false", "aria-label": "What is this?" }, "i");
    const tip = el("span", { class: "rt-tip", id: `tip-${f.id}`, role: "tooltip" }, f.tip);
    btn.addEventListener("click", () => { const open = btn.getAttribute("aria-expanded") !== "true"; btn.setAttribute("aria-expanded", String(open)); tip.classList.toggle("open", open); });
    btn.addEventListener("keydown", (e) => { if (e.key === "Escape") { btn.setAttribute("aria-expanded", "false"); tip.classList.remove("open"); } });
    head.append(" ", btn);
    wrap.append(tip);
  }
  if (f.type === "choice") {
    const seg = el("div", { class: "seg", role: "group", "aria-labelledby": lblId });
    for (const [v, text] of f.options) {
      const b = el("button", { type: "button", "aria-pressed": String(answers[f.id] === v), "data-v": v }, text);
      b.addEventListener("click", () => { answers[f.id] = v; render(); });
      seg.append(b);
    }
    wrap.append(seg);
  } else if (f.type === "select") {
    const s = el("select", { id: `f-${f.id}`, "aria-labelledby": lblId, "aria-describedby": described });
    s.append(el("option", { value: "" }, "Choose…"));
    for (const [v, text] of f.options) { const o = el("option", { value: v }, text); if (answers[f.id] === v) o.selected = true; s.append(o); }
    s.addEventListener("change", () => { answers[f.id] = s.value; setError(f.id, ""); });
    wrap.append(s);
  } else {
    const isMoney = f.type === "money", isPct = f.type === "percent";
    const box = el("span", { class: isMoney ? "rt-money" : "rt-age" });
    if (isMoney) box.append(el("span", { class: "rt-pre", "aria-hidden": "true" }, "$"));
    const input = el("input", { type: "text", id: `f-${f.id}`, inputmode: isMoney ? "decimal" : "numeric", autocomplete: "off",
      "aria-labelledby": lblId, "aria-describedby": described });
    input.value = isMoney ? groupDigits(answers[f.id]) : answers[f.id];
    input.addEventListener("input", () => {
      if (isMoney) formatAsTyped(input);
      answers[f.id] = isMoney ? input.value.replace(/[$,\s]/g, "") : input.value.trim();
      setError(f.id, "");
      if (f.id === "charity" && (parseMoney(answers.charity) > 0) !== !!$("f-qcd-wrap")) render();
    });
    box.append(input);
    if (isPct) box.append(el("span", { class: "rt-post", "aria-hidden": "true" }, "%"));
    wrap.append(box);
  }
  if (f.hint) wrap.append(el("span", { class: "rt-hint small muted", id: `hint-${f.id}` }, f.hint));
  wrap.append(el("p", { class: "field-error", id: `err-${f.id}`, role: "alert" }));
  if (f.id === "qcd") wrap.id = "f-qcd-wrap";
  return wrap;
}

// Thousands separators while typing; the caret stays after the same digit it was after.
function formatAsTyped(input) {
  const pos = input.selectionStart ?? input.value.length;
  const digitsBefore = input.value.slice(0, pos).replace(/[^\d.]/g, "").length;
  const next = groupDigits(input.value);
  if (next === input.value) return;
  input.value = next;
  let i = 0, seen = 0;
  while (i < next.length && seen < digitsBefore) { if (/[\d.]/.test(next[i])) seen++; i++; }
  input.setSelectionRange(i, i);
}

const setError = (id, msg) => { const e = $(`err-${id}`); if (e) e.textContent = msg; };
const visible = () => STEPS[step].fields.filter((f) => !f.show || f.show());

function validate() {
  let ok = true, first = null;
  for (const f of visible()) {
    let msg = "";
    const v = String(answers[f.id] ?? "").trim();
    if (f.type === "age") {
      const n = Number(v), lo = f.min || 50;
      if (!/^\d+$/.test(v) || n < lo || n > 100) msg = `Enter an age from ${lo} to 100.`;
      else if (f.id === "youStart" && n < +answers.age) msg = "Enter your age now or later.";
      else if (f.id === "spStart" && n < +answers.spouseAge) msg = "Enter their age now or later.";
    } else if (f.type === "select") {
      if (!v) msg = "Choose your state.";
    } else if (f.type === "percent") {
      if (!/^\d+(\.\d+)?$/.test(v) || +v <= 0 || +v > 100) msg = "Enter a percent from 1 to 100.";
    } else if (f.type === "money") {
      if (v === "") { if (!f.optional) answers[f.id] = "0"; }
      else if (parseMoney(v) == null) msg = "Enter a dollar amount, like 25,000.";
      if (!msg && f.id === "basis" && v !== "" && parseMoney(v) > (parseMoney(answers.brokerage) || 0)) msg = "This can’t be more than the account is worth.";
      if (!msg && f.id === "spending" && !(parseMoney(v) > 0)) msg = "Enter what you spend in a year.";
    }
    setError(f.id, msg);
    if (msg) { ok = false; first ??= f.id; }
  }
  if (ok && step === 2 && ["ira", "roth", "brokerage", "bank"].every((k) => !(parseMoney(answers[k]) > 0))) {
    setError("bank", "Enter at least one account."); ok = false; first = "bank";
  }
  if (first) $(`f-${first}`)?.focus();
  return ok;
}

function render(focusTitle = false) {
  const s = STEPS[step];
  $("step-title").textContent = s.title;
  $("step-why").textContent = s.why;
  $("step-note").textContent = s.note;
  $("step-note").hidden = !s.note;
  const body = $("step-body");
  const act = document.activeElement;
  const activeField = act?.closest?.("[data-field]")?.dataset.field, wasInput = act?.tagName === "INPUT", caret = wasInput ? act.selectionStart : null;
  body.replaceChildren(...visible().map(fieldHtml));
  $("step-count").textContent = `Step ${step + 1} of ${STEPS.length}`;
  $("dots").replaceChildren(...STEPS.map((x, i) => el("li", { class: i < step ? "done" : i === step ? "on" : "", "aria-current": i === step ? "step" : "false" },
    el("span", { class: "sr-only" }, `${x.title}${i < step ? " (done)" : ""}`))));
  $("back").hidden = step === 0;
  $("next").textContent = step === STEPS.length - 1 ? "See results →" : "Next →";
  if (focusTitle) $("step-title").focus();
  else if (activeField) {
    const n = body.querySelector(`[data-field="${activeField}"] ${wasInput ? "input" : 'button[aria-pressed="true"]'}`);
    n?.focus(); if (wasInput && n) n.setSelectionRange(caret, caret);
  }
}

$("steps").addEventListener("submit", (e) => {
  e.preventDefault();
  if (!validate()) return;
  if (step < STEPS.length - 1) { step++; render(true); } else showResults();
});
$("back").addEventListener("click", () => { if (step > 0) { step--; render(true); } });
$("edit").addEventListener("click", () => { stop(); $("results").hidden = true; $("steps").hidden = false; step = 0; render(true); scrollTo({ top: 0 }); });

// ---------- results ----------
const LAYERS = [["brokerage", "Brokerage"], ["ira", "IRA"], ["roth", "Roth"], ["bank", "Cash"]];   // bottom to top
const ICONS = {
  returns: "M3 17l6-6 4 4 8-8M15 7h6v6",
  income: "M4 20h16M6 20V10M10 20V10M14 20V10M18 20V10M3 10l9-6 9 6",
  rent: "M3 11l9-7 9 7M5 10v10h14V10M10 20v-6h4v6",
  business: "M4 8h16v12H4zM9 8V5h6v3M4 13h16",
  spending: "M5 7h14l-1 13H6L5 7zM9 7a3 3 0 016 0",
  charity: "M12 20s-7-4.4-7-10a4 4 0 017-2.6A4 4 0 0119 10c0 5.6-7 10-7 10z",
  taxes: "M7 3h10v18l-2.5-1.5L12 21l-2.5-1.5L7 21V3zM10 8h4M10 12h4",
  heirs: "M8 11a3 3 0 100-6 3 3 0 000 6zM16 11a3 3 0 100-6 3 3 0 000 6zM3 20c0-3 2.5-5 5-5s5 2 5 5M11 20c0-3 2.5-5 5-5s5 2 5 5",
};
const icon = (k) => { const s = svg("svg", { viewBox: "0 0 24 24", class: "rt-ic", "aria-hidden": "true" }); s.append(svg("path", { d: ICONS[k] })); return s; };
const flowCard = (k, label, sub) => el("div", { class: `rt-card rt-${k}` }, icon(k), el("span", { class: "rt-card-l" }, label), el("b", { id: `v-${k}` }, "$0"),
  ...(sub ? [el("span", { class: "rt-card-s", id: `s-${k}` }, sub)] : []));
const short = (x) => (x >= 1e6 ? "$" + (x / 1e6).toFixed(x >= 1e7 ? 0 : 1) + "M" : x >= 1e3 ? "$" + Math.round(x / 1e3) + "k" : money(x));
const SPEEDS = { slow: 2500, normal: 1500 };   // a year every 2.5 s or 1.5 s, slow enough to follow

let res = null, sel = 0, timer = null, sheet = null, speed = "normal";
const reduced = () => matchMedia("(prefers-reduced-motion: reduce)").matches;
const thisYear = new Date().getFullYear();

function inputsFromAnswers() {
  const m = (k) => parseMoney(answers[k]) ?? 0;
  const share = (k) => (+answers[k] || 100) / 100;
  const rental = answers.hasRental === "yes", biz = answers.hasBusiness === "yes";
  return { filing: answers.filing, state: answers.state, age: +answers.age, spouseAge: married() ? +answers.spouseAge : 0,
    you: { receiving: answers.youReceiving === "yes", ss: m("youSS"), startAge: +answers.youStart || +answers.age },
    spouse: married() ? { receiving: answers.spReceiving === "yes", ss: m("spSS"), startAge: +answers.spStart || +answers.spouseAge } : undefined,
    pension: m("pension"), ira: m("ira"), roth: m("roth"), brokerage: m("brokerage"),
    basis: String(answers.basis).trim() === "" ? "" : m("basis"), bank: m("bank"),
    rental: rental ? { value: m("rentalValue"), rent: m("rentalRent"), share: share("rentalShare") } : undefined,
    business: biz ? { value: m("bizValue"), income: m("bizIncome"), share: share("bizShare") } : undefined,
    spending: m("spending"), charity: m("charity"), qcd: answers.qcd === "yes", style: answers.style };
}

// "You: now · Spouse: from 2029"
function ssStarts(p) {
  const when = (startAge, nowAge) => (startAge <= nowAge ? "now" : `from ${thisYear + startAge - nowAge}`);
  const parts = [];
  if (p.you.ss > 0) parts.push(`You: ${when(p.you.startAge, p.age)}`);
  if (p.filing === "mfj" && p.spouse.ss > 0) parts.push(`Spouse: ${when(p.spouse.startAge, p.spouseAge)}`);
  return parts.join(" · ");
}

function orderLine() {
  const o = sheet.order, NAME = { brokerage: "your brokerage", ira: "your IRA" };
  const lead = res.order === "proportional" ? "We drew from your brokerage and IRA together." : `We drew from ${NAME[res.order]} first.`;
  if (!o) return lead;
  const alt = res.alternatives.find((a) => a.order === o.other);
  const instead = `Drawing from ${NAME[o.other]} first instead`;
  if (res.lastsPast95 && alt && !alt.lastsPast95) return `${lead} ${instead} would run short at ${alt.shortfallAge}.`;
  if (Math.abs(o.heirsLess) < 500 && Math.abs(o.taxMore) < 500) return `${lead} The order makes little difference for you.`;
  const tax = o.taxMore >= 0 ? `pay ${money(o.taxMore)} more in tax` : `pay ${money(-o.taxMore)} less in tax`;
  return `${lead} ${instead} would leave ${money(o.heirsLess)} less for your heirs and ${tax}.`;
}

function showResults() {
  const input = inputsFromAnswers();
  res = project(input); sheet = cheatSheet(input);
  const p = res.inputs;
  $("steps").hidden = true; $("results").hidden = false;
  $("answer").textContent = res.lastsPast95 ? `Your savings last past ${END_AGE}` : `Savings run short at about age ${res.shortfallAge}`;
  $("answer-sub").textContent = res.lastsPast95 ? `Left for heirs after tax at ${END_AGE}: ${money(res.heirs)}.`
    : `At ${res.shortfallAge}, your accounts can’t cover spending.`;
  $("order-line").textContent = orderLine();
  $("inflows").replaceChildren(flowCard("returns", "Returns"), flowCard("income", "Social Security + pensions", ssStarts(p)),
    flowCard("rent", "Rent"), flowCard("business", "Business income"));
  $("outflows").replaceChildren(flowCard("spending", "Spending"), flowCard("charity", "Charity"), flowCard("taxes", "Taxes", p.state === "GA" ? " " : ""), flowCard("heirs", "Left for heirs after tax"));
  $("v-rent").closest(".rt-card").hidden = !(p.rental.rent > 0);
  $("v-business").closest(".rt-card").hidden = !(p.business.income > 0);
  $("v-charity").closest(".rt-card").hidden = !(p.charity > 0);
  $("legend").replaceChildren(...[...LAYERS].reverse().map(([k, l]) => el("li", {}, el("i", { class: `sw sw-${k}` }), l)));
  const slider = $("year"); slider.max = String(res.rows.length - 1); sel = 0; slider.value = "0";
  renderCheat();
  drawYear();
  $("answer").focus({ preventScroll: true });
  $("results").scrollIntoView({ block: "start" });
}

function drawYear() {
  const row = res.rows[sel], rows = res.rows;
  const when = `${thisYear + row.year}`;
  $("age-now").textContent = `Age ${row.age}`;
  $("age-year").textContent = sel === 0 ? `Today, ${when}` : when;
  $("year").setAttribute("aria-valuetext", `Age ${row.age}, ${when}`);
  const c = row.cum;
  const set = (k, v) => { $(`v-${k}`).textContent = money(v); };
  set("returns", c.returns); set("income", c.ss + c.pension); set("rent", c.rent); set("business", c.business);
  set("spending", c.spending); set("charity", c.charity); set("taxes", c.taxes); set("heirs", row.heirs);
  if ($("s-taxes")) $("s-taxes").textContent = `Federal ${money(c.taxesFederal)} · Georgia ${money(c.taxesState)}`;
  // tank
  const s = $("tank"), max = Math.max(...rows.map((r) => r.total), 1);
  const X = 90, W = 120, TOP = 40, H = 220, BOTTOM = TOP + H, LOOP = 40;
  s.replaceChildren();
  const defs = svg("defs"), clip = svg("clipPath", { id: "tank-clip" });
  clip.append(svg("rect", { x: X, y: TOP, width: W, height: H, rx: 14 })); defs.append(clip); s.append(defs);
  s.append(svg("rect", { x: X, y: TOP, width: W, height: H, rx: 14, class: "rt-glass" }));
  let y = BOTTOM;
  const g = svg("g", { "clip-path": "url(#tank-clip)" });
  for (const [k] of LAYERS) {
    const h = (row.balances[k] / max) * H;
    if (h <= 0) continue;
    y -= h; g.append(svg("rect", { x: X, y, width: W, height: h, class: `layer sw-${k}` }));
  }
  s.append(g);
  s.append(svg("rect", { x: X, y: TOP, width: W, height: H, rx: 14, class: "rt-outline" }));
  const label = svg("text", { x: X + W / 2, y: Math.min(y, BOTTOM) - 10, class: "rt-total", "text-anchor": "middle" });
  label.textContent = short(row.total); s.append(label);
  // arrows in and out
  for (const [x1, x2] of [[LOOP + 10, X - 8], [X + W + 8, 292]]) {
    s.append(svg("path", { d: `M${x1} 150H${x2 - 2}M${x2 - 10} 144L${x2} 150L${x2 - 10} 156`, class: "rt-arrow" }));
  }
  // growth loop: from the bottom of the tank, round to the left and up, ending in an arrow pointing back at Returns
  s.append(svg("path", { d: `M${X + W / 2} ${BOTTOM + 6} C ${X + W / 2} ${BOTTOM + 50}, ${LOOP} ${BOTTOM + 50}, ${LOOP} ${BOTTOM - 20} L ${LOOP} 64 L 12 64`, class: "rt-loop" }));
  s.append(svg("path", { d: "M22 57 L10 64 L22 71", class: "rt-loop-head" }));
  const lt = svg("text", { x: 150, y: BOTTOM + 52, class: "rt-loop-t", "text-anchor": "middle" }); lt.textContent = "growth flows back in"; s.append(lt);
  $("tank-desc").textContent = `At age ${row.age}: ` + LAYERS.map(([k, l]) => `${l} ${money(row.balances[k])}`).join(", ") + `; total ${money(row.total)}.`;
  const note = $("short-note");
  if (res.shortfallAge != null && row.age >= res.shortfallAge) {
    note.hidden = false; note.textContent = row.unmet > 1 ? `Short by ${money(row.unmet)} this year.` : `Savings ran out at ${res.shortfallAge}.`;
  } else note.hidden = true;
}

function renderCheat() {
  const s = sheet, p = res.inputs, items = [];
  if (p.ira > 0) items.push(s.iraHeirTax >= 1 ? `<b>IRA: bonds and income funds.</b> Heirs pay income tax on it: about ${money(s.iraHeirTax)} at ${Math.round(HEIR_TAX * 100)}% on what’s left at ${END_AGE}.`
    : `<b>IRA: bonds and income funds.</b> Heirs would pay income tax on it; this plan spends it by ${END_AGE}.`);
  if (p.roth > 0 || res.end.roth > 0) items.push(`<b>Roth: your fastest growers.</b> No required withdrawals, and heirs get it tax-free.`);
  if (p.brokerage > 0) items.push(`<b>Brokerage: broad index funds.</b> Gains reset at death; heirs skip tax on about ${money(s.gainAvoided)} of gains.`);
  if (s.yearsBeforeRmd > 0) items.push(`<b>Roth conversions: before ${RMD_AGE}.</b> ${s.yearsBeforeRmd} low-income year${s.yearsBeforeRmd > 1 ? "s" : ""} left; about ${money(s.room12)} fits in the 12% bracket next year.`);
  if (p.charity > 0 && s.qcdSaving >= 1) items.push(p.qcd ? `<b>Keep giving from the IRA.</b> It saves about ${money(s.qcdSaving)} in tax${s.qcdAge ? ` at ${s.qcdAge}` : ""}.`
    : `<b>Give from the IRA from 70½.</b> It would save about ${money(s.qcdSaving)} in tax${s.qcdAge ? ` at ${s.qcdAge}` : ""}.`);
  $("cheat").innerHTML = items.map((t) => `<li>${t}</li>`).join("");
}

function stop() { clearInterval(timer); timer = null; $("play").setAttribute("aria-pressed", "false"); $("play").textContent = "▶ Play"; }
function start() {
  if (sel >= res.rows.length - 1) { sel = 0; $("year").value = "0"; drawYear(); }
  $("play").setAttribute("aria-pressed", "true"); $("play").textContent = "❚❚ Pause";
  timer = setInterval(() => { sel++; $("year").value = String(sel); drawYear(); if (sel >= res.rows.length - 1) stop(); }, SPEEDS[speed] * (reduced() ? 1.2 : 1));
}
$("play").addEventListener("click", () => (timer ? stop() : start()));
$("year").addEventListener("input", (e) => { stop(); sel = +e.target.value; drawYear(); });
for (const b of document.querySelectorAll("#speed button")) b.addEventListener("click", () => {
  speed = b.dataset.v;
  for (const x of document.querySelectorAll("#speed button")) x.setAttribute("aria-pressed", String(x === b));
  if (timer) { stop(); start(); }
});

$("steps").hidden = false;
render();
