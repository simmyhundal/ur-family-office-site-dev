// Will your retirement money last? Step-by-step questions, then the money-flow tank and plain-words guidance.
// Nothing is stored or sent anywhere: the answers live in this page only. The numbers come from retire-model.mjs.
import { $, el, svg, money, parseMoney, groupDigits } from "./util.mjs";
import { project, cheatSheet, heirsBreakdown, HEIR_TAX, STYLES, STATES, RATE_MAX } from "./retire-model.mjs";

// Clearly invented example answers (replace with yours).
const EXAMPLE = { plan: "us", age: "72", spouseAge: "66", state: "OH", endAge: "95",
  youReceiving: "yes", youSS: "26000", youStart: "", spReceiving: "no", spSS: "18000", spStart: "67", pension: "12000",
  youPay: "", youStop: "", spPay: "", spStop: "",
  ira: "650000", roth: "90000", brokerage: "300000", basis: "", bank: "40000",
  hasRental: "yes", nProps: 1, p0type: "home", p0value: "450000", p0rent: "18000", p0share: "100", p0mort: "yes", p0bal: "90000", p0pay: "1100", p0rate: "",
  hasBusiness: "no", bizValue: "", bizIncome: "", bizShare: "100",
  spending: "100000", charity: "8000", style: "balanced", rate: "" };
const answers = { ...EXAMPLE };
const PROP_KEYS = ["type", "value", "rent", "share", "mort", "bal", "pay", "rate"];

const pct = (x) => (x * 100).toFixed(1).replace(/\.0$/, "") + "%";
const married = () => answers.plan === "us";
const planFor = () => (married() ? "Plan for: you and your spouse" : "Plan for: you");
const INFL = "Today’s dollars. We raise it about 2.5% a year for inflation.";
const SHARE = "100% if your household owns all of it; less if others own part.";
const BASIS_TIP = "What you paid for the investments in this account, including reinvested dividends. Your statement calls it ‘cost basis’. Not sure? Leave it blank and we’ll assume 60% of today’s value.";
const yesNo = [["yes", "Yes"], ["no", "No"]];
const EX = "Example values: replace with yours.";
const RATE_NOTE = "Higher assumed returns are less certain.";
const RATE_MAX_PCT = RATE_MAX * 100;
const cap = (s) => s[0].toUpperCase() + s.slice(1);

function propertyFields() {
  if (answers.hasRental !== "yes") return [];
  const out = [];
  for (let i = 0; i < answers.nProps; i++) {
    const k = (x) => `p${i}${x}`;
    out.push({ type: "heading", id: k("head"), text: `Property ${i + 1}`, remove: answers.nProps > 1 ? i : null },
      { id: k("type"), label: "Type", type: "choice", options: [["home", "Home you rent out"], ["commercial", "Commercial"]] },
      { id: k("value"), label: "What it’s worth", type: "money" },
      { id: k("rent"), label: "Rent after costs, a year", type: "money", hint: "After property tax, insurance, repairs and management, but before mortgage payments." },
      { id: k("share"), label: "How much of it does your household own?", type: "percent", hint: SHARE },
      { id: k("mort"), label: "Mortgage on it?", type: "choice", options: [["no", "No"], ["yes", "Yes"]] });
    if (answers[k("mort")] === "yes") out.push(
      { id: k("bal"), label: "Mortgage balance", type: "money" },
      { id: k("pay"), label: "Monthly payment", type: "money" },
      { id: k("rate"), label: "Interest rate (optional)", type: "percent", optional: true, hint: "Blank: we use 6%." });
  }
  out.push({ type: "add", id: "addProp", text: "+ Add another property" });
  return out;
}

const STEPS = [
  { title: "About you", why: "Ages set when required IRA withdrawals start and which tax breaks apply.",
    note: `Nothing you type is stored or sent anywhere. ${EX}`, planFor: false,
    fields: () => [
      { id: "plan", label: "Who is this plan for?", type: "choice", options: [["me", "Just me"], ["us", "Me and my spouse"]] },
      { id: "age", label: "Your age", type: "age" },
      ...(married() ? [{ id: "spouseAge", label: "Spouse’s age", type: "age" }] : []),
      { id: "state", label: "Which state do you live in?", type: "select", options: STATES },
      { id: "endAge", label: "Plan to age", type: "choice", options: [["90", "90"], ["95", "95"], ["100", "100"]] },
    ] },
  { title: "Work", why: "Pay covers spending first; what’s left is saved. Skip this if you’ve stopped working.",
    note: `Pay is in today’s dollars and taxed as ordinary income. ${EX}`,
    fields: () => [
      { id: "youPay", label: "Your pay, a year", type: "money", optional: true, hint: `Before tax. Blank: you’ve stopped working. ${INFL}` },
      { id: "youStop", label: "Age you’ll stop working", type: "age", optional: true },
      ...(married() ? [
        { id: "spPay", label: "Spouse’s pay, a year", type: "money", optional: true },
        { id: "spStop", label: "Age your spouse will stop working", type: "age", optional: true },
      ] : []),
    ] },
  { title: "Social Security and pensions", why: "Steady income means less to take from savings.", note: EX,
    fields: () => [
      { id: "youReceiving", label: "Are you already receiving Social Security?", type: "choice", options: yesNo },
      { id: "youSS", label: answers.youReceiving === "yes" ? "Your Social Security, a year" : "Your expected Social Security, a year", type: "money", hint: "Rises with inflation." },
      ...(answers.youReceiving === "no" ? [{ id: "youStart", label: "Age you’ll start", type: "age", min: 62 }] : []),
      ...(married() ? [
        { id: "spReceiving", label: "Is your spouse already receiving it?", type: "choice", options: yesNo },
        { id: "spSS", label: answers.spReceiving === "yes" ? "Spouse’s Social Security, a year" : "Spouse’s expected Social Security, a year", type: "money" },
        ...(answers.spReceiving === "no" ? [{ id: "spStart", label: "Age your spouse will start", type: "age", min: 62 }] : []),
      ] : []),
      { id: "pension", label: "Pensions, a year", type: "money" },
    ] },
  { title: "Savings", why: "Each kind of account is taxed differently.", note: EX,
    fields: () => [
      { id: "ira", label: "Traditional IRA or 401(k)", type: "money" },
      { id: "roth", label: "Roth IRA", type: "money" },
      { id: "brokerage", label: "Taxable brokerage account", type: "money" },
      { id: "basis", label: "What you paid for it (optional)", type: "money", optional: true, tip: BASIS_TIP, hint: "Blank: we use 60% of its value." },
      { id: "bank", label: "Checking and savings (all banks)", type: "money", hint: "Earns about 2% a year." },
    ] },
  { title: "Property and business", why: "Most people have neither; tap None.", note: EX,
    fields: () => [
      { id: "hasRental", label: "Rental property", type: "choice", options: [["no", "None"], ["yes", "I have some"]] },
      ...propertyFields(),
      { id: "hasBusiness", label: "Small business", type: "choice", options: [["no", "None"], ["yes", "I have one"]] },
      ...(answers.hasBusiness === "yes" ? [
        { id: "bizValue", label: "What it’s worth", type: "money" },
        { id: "bizIncome", label: "Paid to the owners a year (profit or dividends)", type: "money" },
        { id: "bizShare", label: "How much of it does your household own?", type: "percent", hint: SHARE },
      ] : []),
    ] },
  { title: "Spending and giving", why: "This is what your savings must keep paying for.", note: EX,
    fields: () => [
      { id: "spending", label: "Spending a year, not counting income taxes (we work those out)", type: "money", hint: INFL },
      { id: "charity", label: "Gifts to charity a year", type: "money", hint: `Paid from your bank account. ${INFL}` },
    ] },
  { title: "Investing", why: "How fast your savings grow drives everything.", note: "",
    fields: () => [
      { id: "style", label: "How you invest", type: "choice", options: [...Object.entries(STYLES).map(([k, r]) => [k, `${cap(k)} ${pct(r)}`]), ["custom", "Custom"]] },
      ...(answers.style === "custom" ? [{ id: "rate", label: "Average return a year", type: "percent", range: [0, RATE_MAX_PCT], hint: `0% to ${RATE_MAX_PCT}%. ${RATE_NOTE}` }] : []),
    ] },
];

let step = 0;
const visible = () => STEPS[step].fields();

// ---------- steps ----------
function removeProperty(i) {
  for (let j = i; j < answers.nProps - 1; j++) for (const k of PROP_KEYS) answers[`p${j}${k}`] = answers[`p${j + 1}${k}`];
  for (const k of PROP_KEYS) delete answers[`p${answers.nProps - 1}${k}`];
  answers.nProps--;
  render();
}
function addProperty() {
  const i = answers.nProps++;
  Object.assign(answers, { [`p${i}type`]: "home", [`p${i}value`]: "", [`p${i}rent`]: "", [`p${i}share`]: "100", [`p${i}mort`]: "no", [`p${i}bal`]: "", [`p${i}pay`]: "", [`p${i}rate`]: "" });
  render();
  $(`f-p${i}value`)?.focus();
}

// (i): a real button, so it works by tap, keyboard and hover; the text is its accessible description.
function infoTip(id, text) {
  const btn = el("button", { type: "button", class: "rt-info", "aria-describedby": `tip-${id}`, "aria-expanded": "false", "aria-label": "What is this?" }, "i");
  const tip = el("span", { class: "rt-tip", id: `tip-${id}`, role: "tooltip" }, text);
  btn.addEventListener("click", () => { const open = btn.getAttribute("aria-expanded") !== "true"; btn.setAttribute("aria-expanded", String(open)); tip.classList.toggle("open", open); });
  btn.addEventListener("keydown", (e) => { if (e.key === "Escape") { btn.setAttribute("aria-expanded", "false"); tip.classList.remove("open"); } });
  return [btn, tip];
}

function fieldHtml(f) {
  if (f.type === "heading") {
    const h = el("div", { class: "rt-prop-head", "data-field": f.id }, el("h3", {}, f.text));
    if (f.remove != null) { const b = el("button", { type: "button", class: "link" }, "Remove"); b.addEventListener("click", () => removeProperty(f.remove)); h.append(b); }
    return h;
  }
  if (f.type === "add") {
    const b = el("button", { type: "button", class: "secondary rt-add", "data-field": f.id }, f.text);
    b.addEventListener("click", addProperty);
    return b;
  }
  const wrap = el("div", { class: "field", "data-field": f.id });
  const lblId = `lbl-${f.id}`;
  const head = el("span", { class: "lbl", id: lblId }, f.label);
  wrap.append(head);
  const described = [`err-${f.id}`, f.hint && `hint-${f.id}`, f.tip && `tip-${f.id}`].filter(Boolean).join(" ");
  if (f.tip) { const [btn, tip] = infoTip(f.id, f.tip); head.append(" ", btn); wrap.append(tip); }
  if (f.type === "choice") {
    const seg = el("div", { class: "seg", role: "group", "aria-labelledby": lblId });
    for (const [v, text] of f.options) {
      const b = el("button", { type: "button", "aria-pressed": String(String(answers[f.id]) === v), "data-v": v }, text);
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
    const input = el("input", { type: "text", id: `f-${f.id}`, inputmode: isMoney || isPct ? "decimal" : "numeric", autocomplete: "off",
      "aria-labelledby": lblId, "aria-describedby": described });
    input.value = isMoney ? groupDigits(answers[f.id]) : answers[f.id] ?? "";
    input.addEventListener("input", () => {
      if (isMoney) formatAsTyped(input);
      answers[f.id] = isMoney ? input.value.replace(/[$,\s]/g, "") : input.value.trim();
      setError(f.id, "");
    });
    box.append(input);
    if (isPct) box.append(el("span", { class: "rt-post", "aria-hidden": "true" }, "%"));
    wrap.append(box);
  }
  if (f.hint) wrap.append(el("span", { class: "rt-hint small muted", id: `hint-${f.id}` }, f.hint));
  wrap.append(el("p", { class: "field-error", id: `err-${f.id}`, role: "alert" }));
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

function validate() {
  let ok = true, first = null;
  for (const f of visible()) {
    if (f.type === "heading" || f.type === "add" || f.type === "choice") continue;
    let msg = "";
    const v = String(answers[f.id] ?? "").trim();
    if (f.type === "age") {
      const n = Number(v), lo = f.min || 50;
      const stops = { youStop: ["youPay", answers.age], spStop: ["spPay", answers.spouseAge] }[f.id];
      if (stops && v === "") { if (parseMoney(answers[stops[0]]) > 0) msg = "Enter the age you’ll stop working."; }
      else if (stops && parseMoney(answers[stops[0]]) > 0 && /^\d+$/.test(v) && n <= +stops[1]) msg = "Enter an age after the age now.";
      else if (!/^\d+$/.test(v) || n < lo || n > 100) msg = `Enter an age from ${lo} to 100.`;
      else if (f.id === "youStart" && n < +answers.age) msg = "Enter your age now or later.";
      else if (f.id === "spStart" && n < +answers.spouseAge) msg = "Enter their age now or later.";
    } else if (f.type === "select") {
      if (!v) msg = "Choose your state.";
    } else if (f.type === "percent") {
      if (v === "" && f.optional) msg = "";
      else if (f.range) { if (!/^\d+(\.\d+)?$/.test(v) || +v < f.range[0] || +v > f.range[1]) msg = `Enter a percent from ${f.range[0]} to ${f.range[1]}.`; }
      else if (!/^\d+(\.\d+)?$/.test(v) || +v <= 0 || +v > 100) msg = "Enter a percent from 1 to 100.";
    } else if (f.type === "money") {
      if (v === "") { if (!f.optional) answers[f.id] = "0"; }
      else if (parseMoney(v) == null) msg = "Enter a dollar amount, like 25,000.";
      if (!msg && f.id === "basis" && v !== "" && parseMoney(v) > (parseMoney(answers.brokerage) || 0)) msg = "This can’t be more than the account is worth.";
      if (!msg && f.id === "spending" && !(parseMoney(v) > 0)) msg = "Enter what you spend in a year.";
      if (!msg && /^p\dpay$/.test(f.id) && !(parseMoney(v) > 0) && parseMoney(answers[f.id.replace("pay", "bal")]) > 0) msg = "Enter the monthly payment.";
    }
    setError(f.id, msg);
    if (msg) { ok = false; first ??= f.id; }
  }
  if (ok && STEPS[step].title === "Savings" && ["ira", "roth", "brokerage", "bank"].every((k) => !(parseMoney(answers[k]) > 0))) {
    setError("bank", "Enter at least one account."); ok = false; first = "bank";
  }
  if (first) $(`f-${first}`)?.focus();
  return ok;
}

function render(focusTitle = false) {
  const s = STEPS[step];
  $("plan-for").hidden = step === 0; $("plan-for").textContent = planFor();
  $("step-title").textContent = s.title;
  $("step-why").textContent = s.why;
  $("step-note").textContent = s.note;
  $("step-note").hidden = !s.note;
  const body = $("step-body");
  const act = document.activeElement;
  const activeField = act?.closest?.("[data-field]")?.dataset.field;
  body.replaceChildren(...visible().map(fieldHtml));
  $("step-count").textContent = `Step ${step + 1} of ${STEPS.length}`;
  $("dots").replaceChildren(...STEPS.map((x, i) => el("li", { class: i < step ? "done" : i === step ? "on" : "", "aria-current": i === step ? "step" : "false" },
    el("span", { class: "sr-only" }, `${x.title}${i < step ? " (done)" : ""}`))));
  $("back").hidden = step === 0;
  $("next").textContent = step === STEPS.length - 1 ? "See results →" : "Next →";
  if (focusTitle) $("step-title").focus();
  else if (activeField) body.querySelector(`[data-field="${activeField}"] button[aria-pressed="true"], [data-field="${activeField}"]`)?.focus?.();
}

$("steps").addEventListener("submit", (e) => {
  e.preventDefault();
  if (!validate()) return;
  if (step < STEPS.length - 1) { step++; render(true); } else showResults(true);
});
$("back").addEventListener("click", () => { if (step > 0) { step--; render(true); } });
$("edit").addEventListener("click", () => { stop(); $("results").hidden = true; $("steps").hidden = false; step = 0; render(true); scrollTo({ top: 0 }); });
$("print").addEventListener("click", () => window.print());

// ---------- results ----------
const LAYERS = [["brokerage", "Brokerage"], ["ira", "IRA"], ["roth", "Roth"], ["bank", "Cash"]];   // bottom to top
const ICONS = {
  returns: "M3 17l6-6 4 4 8-8M15 7h6v6",
  income: "M4 20h16M6 20V10M10 20V10M14 20V10M18 20V10M3 10l9-6 9 6",
  rent: "M3 11l9-7 9 7M5 10v10h14V10M10 20v-6h4v6",
  business: "M4 8h16v12H4zM9 8V5h6v3M4 13h16",
  work: "M4 8h16v12H4zM9 8V5h6v3M12 11v5M10 12.5h3a1.2 1.2 0 010 2.5h-2a1.2 1.2 0 000 2.5h3",
  spending: "M5 7h14l-1 13H6L5 7zM9 7a3 3 0 016 0",
  mortgage: "M3 11l9-7 9 7M5 10v10h14V10M9 15h6",
  charity: "M12 20s-7-4.4-7-10a4 4 0 017-2.6A4 4 0 0119 10c0 5.6-7 10-7 10z",
  taxes: "M7 3h10v18l-2.5-1.5L12 21l-2.5-1.5L7 21V3zM10 8h4M10 12h4",
  heirs: "M8 11a3 3 0 100-6 3 3 0 000 6zM16 11a3 3 0 100-6 3 3 0 000 6zM3 20c0-3 2.5-5 5-5s5 2 5 5M11 20c0-3 2.5-5 5-5s5 2 5 5",
};
const icon = (k) => { const s = svg("svg", { viewBox: "0 0 24 24", class: "rt-ic", "aria-hidden": "true" }); s.append(svg("path", { d: ICONS[k] })); return s; };
const flowCard = (k, label, sub) => el("div", { class: `rt-card rt-${k}` }, icon(k), el("span", { class: "rt-card-l" }, label), el("b", { id: `v-${k}` }, "$0"),
  ...(sub != null ? [el("span", { class: "rt-card-s", id: `s-${k}` }, sub)] : []));
const short = (x) => (x >= 1e6 ? "$" + (x / 1e6).toFixed(x >= 1e7 ? 0 : 1) + "M" : x >= 1e3 ? "$" + Math.round(x / 1e3) + "k" : money(x));
const SPEEDS = { slow: 2500, normal: 1500 };   // a year every 2.5 s or 1.5 s, slow enough to follow

let res = null, sel = 0, timer = null, sheet = null, speed = "slow", autoplayed = false;
const reduced = () => matchMedia("(prefers-reduced-motion: reduce)").matches;
const thisYear = new Date().getFullYear();

function inputsFromAnswers() {
  const m = (k) => parseMoney(answers[k]) ?? 0;
  const share = (k) => (+answers[k] || 100) / 100;
  const properties = [];
  if (answers.hasRental === "yes") for (let i = 0; i < answers.nProps; i++) {
    const k = (x) => answers[`p${i}${x}`];
    properties.push({ type: k("type"), value: parseMoney(k("value")) ?? 0, rent: parseMoney(k("rent")) ?? 0, share: (+k("share") || 100) / 100,
      mortgage: k("mort") === "yes" ? { balance: parseMoney(k("bal")) ?? 0, payment: parseMoney(k("pay")) ?? 0, rate: k("rate") === "" || k("rate") == null ? "" : +k("rate") / 100 } : undefined });
  }
  return { filing: married() ? "mfj" : "single", state: answers.state, endAge: +answers.endAge, age: +answers.age, spouseAge: married() ? +answers.spouseAge : 0,
    you: { receiving: answers.youReceiving === "yes", ss: m("youSS"), startAge: +answers.youStart || +answers.age, pay: m("youPay"), stopAge: +answers.youStop || 0 },
    spouse: married() ? { receiving: answers.spReceiving === "yes", ss: m("spSS"), startAge: +answers.spStart || +answers.spouseAge, pay: m("spPay"), stopAge: +answers.spStop || 0 } : undefined,
    pension: m("pension"), ira: m("ira"), roth: m("roth"), brokerage: m("brokerage"),
    basis: String(answers.basis).trim() === "" ? "" : m("basis"), bank: m("bank"), properties,
    business: answers.hasBusiness === "yes" ? { value: m("bizValue"), income: m("bizIncome"), share: share("bizShare") } : undefined,
    spending: m("spending"), charity: m("charity"), qcd: false,
    ...(answers.style === "custom" ? { rate: Math.min(RATE_MAX_PCT, Math.max(0, parseFloat(answers.rate) || 0)) / 100 } : { style: answers.style }) };
}

// "Yours from now · your spouse's from 2027"
function ssStarts(p) {
  const when = (startAge, nowAge) => (startAge <= nowAge ? "now" : `${thisYear + startAge - nowAge}`);
  const parts = [];
  if (p.you.ss > 0) parts.push(`Yours from ${when(p.you.startAge, p.age)}`);
  if (p.filing === "mfj" && p.spouse.ss > 0) parts.push(`your spouse’s from ${when(p.spouse.startAge, p.spouseAge)}`);
  return parts.join(" · ");
}

// "Yours to 2030 · your spouse's to 2033"
function workEnds(p) {
  const to = (stop, nowAge) => `${thisYear + stop - nowAge}`;
  const parts = [];
  if (p.you.pay > 0 && p.you.stopAge > p.age) parts.push(`Yours to ${to(p.you.stopAge, p.age)}`);
  if (p.filing === "mfj" && p.spouse.pay > 0 && p.spouse.stopAge > p.spouseAge) parts.push(`your spouse’s to ${to(p.spouse.stopAge, p.spouseAge)}`);
  return parts.join(" · ");
}

function orderLine() {
  const o = sheet.order, NAME = { brokerage: "your brokerage", ira: "your IRA" };
  const lead = res.order === "proportional" ? "We drew from your brokerage and IRA together." : `We drew from ${NAME[res.order]} first.`;
  if (!o) return lead;
  const alt = res.alternatives.find((a) => a.order === o.other);
  const instead = `Drawing from ${NAME[o.other]} first instead`;
  if (res.lasts && alt && !alt.lasts) return `${lead} ${instead} would run short at ${alt.shortfallAge}.`;
  if (Math.abs(o.heirsLess) < 500 && Math.abs(o.taxMore) < 500) return `${lead} The order makes little difference for you.`;
  const tax = o.taxMore >= 0 ? `pay ${money(o.taxMore)} more in tax` : `pay ${money(-o.taxMore)} less in tax`;
  return `${lead} ${instead} would leave ${money(o.heirsLess)} less for your heirs and ${tax}.`;
}

function compute() { const input = inputsFromAnswers(); res = project(input); sheet = cheatSheet(input); }

function showResults(fresh) {
  compute();
  const p = res.inputs;
  $("steps").hidden = true; $("results").hidden = false;
  $("res-plan-for").textContent = planFor();
  $("answer").textContent = res.lasts ? `Your savings last past ${p.endAge}` : `Savings run short at about age ${res.shortfallAge}`;
  const pc = sheet.paycheck;
  $("pay-amt").textContent = `${money(pc.monthly)} a month`;
  $("pay-sub").textContent = `From Social Security and other income (${money(pc.fromIncome)} a year) plus ${money(Math.max(0, pc.fromSavings))} from savings, after ${money(pc.tax)} tax`
    + (pc.mortgage > 0 ? ` and ${money(pc.mortgage)} mortgage.` : ".");
  $("order-line").textContent = orderLine();
  $("endage-line").textContent = `Planning to age ${p.endAge}. You can change it in step 1.`;
  $("style-switch").replaceChildren(...[...Object.keys(STYLES), "custom"].map((k) => {
    const b = el("button", { type: "button", "aria-pressed": String(answers.style === k) }, cap(k));
    b.addEventListener("click", () => {
      answers.style = k;
      if (k === "custom" && !(parseFloat(answers.rate) >= 0)) answers.rate = String(Math.round(p.rate * 200) / 2);   // start from the rate in use, to the half percent
      const keep = sel; stop(); showResults(false); sel = Math.min(keep, res.rows.length - 1); $("year").value = String(sel); drawYear();
    });
    return b;
  }));
  const custom = answers.style === "custom";
  $("rate-row").hidden = !custom;
  if (custom) { $("rate").value = String(Math.round(p.rate * 200) / 2); $("rate-val").textContent = pct(p.rate); }
  const rate = `${pct(p.rate)} a year (${p.style || "custom"})`;
  $("inflows").replaceChildren(flowCard("returns", "Investment growth", rate), flowCard("work", "Pay", workEnds(p)), flowCard("income", "Social Security + pensions", ssStarts(p)),
    flowCard("rent", "Rent"), flowCard("business", "Business income"));
  $("v-work").closest(".rt-card").hidden = !(res.rows.at(-1).cum.earned > 0);
  const heirs = flowCard("heirs", "Left for heirs after tax");
  const [btn, tip] = infoTip("heirs", "");
  tip.classList.add("rt-heirs-tip"); heirs.querySelector(".rt-card-l").append(" ", btn); heirs.append(tip);
  $("outflows").replaceChildren(flowCard("spending", "Spending"), flowCard("mortgage", "Mortgage payments"), flowCard("charity", "Charity"),
    flowCard("taxes", "Taxes", p.state === "GA" ? "" : null), heirs);
  $("v-rent").closest(".rt-card").hidden = !(p.properties.some((x) => x.rent > 0));
  $("v-business").closest(".rt-card").hidden = !(p.business.income > 0);
  $("v-charity").closest(".rt-card").hidden = !(p.charity > 0);
  $("v-mortgage").closest(".rt-card").hidden = !(res.rows.at(-1).cum.mortgage > 0);
  $("legend").replaceChildren(...[...LAYERS].reverse().map(([k, l]) => el("li", {}, el("i", { class: `sw sw-${k}` }), l)));
  const slider = $("year"); slider.max = String(res.rows.length - 1);
  renderCheat();
  renderPrint();
  if (fresh) {
    sel = 0; slider.value = "0"; drawYear();
    $("answer").focus({ preventScroll: true });
    $("results").scrollIntoView({ block: "start" });
    // She may not notice the Play button: play once on arrival, slowly, unless motion is unwelcome.
    if (!autoplayed && !reduced()) { autoplayed = true; speed = "slow"; syncSpeed(); start(); }
  }
}

const heirsLines = (row) => {
  const h = heirsBreakdown(row);
  return [["Brokerage", h.brokerage], ["Bank", h.bank], ["Roth", h.roth], [`IRA after heirs’ income tax (${Math.round(HEIR_TAX * 100)}%)`, h.iraAfterTax],
    ["Property at your share, less mortgages", h.property], ["Business, your share", h.business]].filter(([, v]) => Math.abs(v) >= 1).concat([["Total", h.total]]);
};
const heirsListHtml = (row) => `<span class="rt-tip-h">At age ${row.age}</span>` + heirsLines(row).map(([l, v]) => `<span class="rt-line"><span>${l}</span><b>${money(v)}</b></span>`).join("");

function drawYear() {
  const row = res.rows[sel], rows = res.rows;
  const when = `${thisYear + row.year}`;
  $("age-now").textContent = `Age ${row.age}`;
  $("age-year").textContent = sel === 0 ? `Today, ${when}` : when;
  $("year").setAttribute("aria-valuetext", `Age ${row.age}, ${when}`);
  const c = row.cum;
  const set = (k, v) => { $(`v-${k}`).textContent = money(v); };
  set("returns", c.returns); set("work", c.earned); set("income", c.ss + c.pension); set("rent", c.rent); set("business", c.business);
  set("spending", c.spending); set("mortgage", c.mortgage); set("charity", c.charity); set("taxes", c.taxes); set("heirs", row.heirs);
  if ($("s-taxes")) $("s-taxes").textContent = `Federal ${money(c.taxesFederal)} · Georgia ${money(c.taxesState)}`;
  $("tip-heirs").innerHTML = heirsListHtml(row);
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
  for (const [x1, x2] of [[LOOP + 10, X - 8], [X + W + 8, 292]]) {
    s.append(svg("path", { d: `M${x1} 150H${x2 - 2}M${x2 - 10} 144L${x2} 150L${x2 - 10} 156`, class: "rt-arrow" }));
  }
  s.append(svg("path", { d: `M${X + W / 2} ${BOTTOM + 6} C ${X + W / 2} ${BOTTOM + 50}, ${LOOP} ${BOTTOM + 50}, ${LOOP} ${BOTTOM - 20} L ${LOOP} 64 L 12 64`, class: "rt-loop" }));
  s.append(svg("path", { d: "M22 57 L10 64 L22 71", class: "rt-loop-head" }));
  const lt = svg("text", { x: 150, y: BOTTOM + 52, class: "rt-loop-t", "text-anchor": "middle" }); lt.textContent = "growth flows back in"; s.append(lt);
  $("tank-desc").textContent = `At age ${row.age}: ` + LAYERS.map(([k, l]) => `${l} ${money(row.balances[k])}`).join(", ") + `; total ${money(row.total)}.`;
  const note = $("short-note");
  if (res.shortfallAge != null && row.age >= res.shortfallAge) {
    note.hidden = false; note.textContent = row.unmet > 1 ? `Short by ${money(row.unmet)} this year.` : `Savings ran out at ${res.shortfallAge}.`;
  } else note.hidden = true;
}

const tipHtml = (id, word, text) => `${word} <button type="button" class="rt-info" aria-describedby="tip-${id}" aria-expanded="false" aria-label="What is the ${word}?">i</button><span class="rt-tip" id="tip-${id}" role="tooltip">${text}</span>`;

function renderCheat() {
  const s = sheet, p = res.inputs, items = [];
  const end = p.endAge;
  if (p.ira > 0 && s.roth.amount >= 1_000) {
    const who = p.filing === "mfj" ? "a married couple" : "a single person";
    items.push(`<b>Move some IRA money into your Roth.</b> This is called a Roth conversion: you pay income tax on it now, at a low rate, and it grows tax-free after that. `
      + `You could move about ${money(s.roth.amount)} next year and stay in the ${tipHtml("bracket", "12% tax bracket", `For ${who}, taxable income up to ${money(s.roth.top)} is taxed at no more than 12%.`)}, for about ${money(s.roth.tax)} in tax. `
      + `Anyone with an IRA can do this, at any age, with no income limit; putting new money into a Roth needs earned income from work. `
      + `<span class="rt-do">Ask your IRA provider or tax preparer about a Roth conversion.</span>`);
  }
  if (p.charity > 0 && s.qcd && s.qcd.perYear >= 1) items.push(`<b>Give to charity from your IRA.</b> From age 70½, ask your IRA provider to send gifts straight to the charity. `
    + `It doesn’t count as income, so it would save about ${money(s.qcd.perYear)} a year in your plan. <span class="rt-do">Ask your IRA provider for a “qualified charitable distribution”.</span>`);
  if (p.ira > 0) items.push(`<b>In the IRA: steadier investments, like bond funds.</b> `
    + (s.iraHeirTax >= 1 ? `Your heirs will owe income tax on what’s left: about ${money(s.iraHeirTax)} at ${Math.round(HEIR_TAX * 100)}% at age ${end}. ` : `Heirs owe income tax on it, but your plan spends it by ${end}. `)
    + `<span class="rt-do">Ask your IRA provider which bond funds you hold there.</span>`);
  if (p.roth > 0 || res.end.roth > 0) items.push(`<b>In the Roth: what you expect to grow most, like stock funds.</b> You never have to take money out, and heirs get it tax-free. <span class="rt-do">Check that your Roth holds growth funds.</span>`);
  if (p.brokerage > 0) items.push(`<b>In the brokerage account: low-cost index funds you keep for years.</b> At death, the gains are wiped clean for heirs: about ${money(s.gainAvoided)} they won’t owe tax on. <span class="rt-do">Ask before selling big winners.</span>`);
  $("cheat").innerHTML = items.map((t) => `<li>${t}</li>`).join("");
  for (const b of $("cheat").querySelectorAll(".rt-info")) {
    const tip = $(b.getAttribute("aria-describedby"));
    b.addEventListener("click", () => { const open = b.getAttribute("aria-expanded") !== "true"; b.setAttribute("aria-expanded", String(open)); tip.classList.toggle("open", open); });
  }
}

// Shown only when printed: the answers, and what heirs get at the plan's end.
function renderPrint() {
  const p = res.inputs, a = answers;
  const rows = [["Plan for", married() ? "You and your spouse" : "You"], ["Ages", married() ? `${p.age} and ${p.spouseAge}` : `${p.age}`], ["State", a.state], ["Plan to age", p.endAge],
    ...(p.you.pay + p.spouse.pay > 0 ? [["Pay a year", `${money(p.you.pay + p.spouse.pay)} until ${[p.you.pay > 0 && `you ${p.you.stopAge}`, p.spouse.pay > 0 && `spouse ${p.spouse.stopAge}`].filter(Boolean).join(", ")}`]] : []),
    ["Social Security a year", money(p.you.ss + (married() ? p.spouse.ss : 0))], ["Pensions a year", money(p.pension)],
    ["IRA / 401(k)", money(p.ira)], ["Roth", money(p.roth)], ["Brokerage", money(p.brokerage)], ["Bank", money(p.bank)],
    ...p.properties.map((x, i) => [`Property ${i + 1}`, `${money(x.value)}, rent ${money(x.rent)} a year, ${Math.round(x.share * 100)}% owned${x.mortgage.balance ? `, mortgage ${money(x.mortgage.balance)}` : ""}`]),
    ...(p.business.value || p.business.income ? [["Business", `${money(p.business.value)}, ${Math.round(p.business.share * 100)}% owned`]] : []),
    ["Spending a year", money(p.spending)], ["Charity a year", money(p.charity)], ["Investing", `${cap(p.style || "custom")} ${pct(p.rate)}`]];
  $("print-inputs").innerHTML = `<h2>Your answers</h2><dl>${rows.map(([k, v]) => `<dt>${k}</dt><dd>${v}</dd>`).join("")}</dl>`;
  $("print-heirs").innerHTML = `<h2>Left for heirs after tax</h2><div class="rt-print-lines">${heirsListHtml(res.rows.at(-1))}</div>`;
}

function syncSpeed() { for (const x of document.querySelectorAll("#speed button")) x.setAttribute("aria-pressed", String(x.dataset.v === speed)); }
function stop() { clearInterval(timer); timer = null; $("play").setAttribute("aria-pressed", "false"); $("play").textContent = "▶ Play your years"; }
function start() {
  if (sel >= res.rows.length - 1) { sel = 0; $("year").value = "0"; drawYear(); }
  $("play").setAttribute("aria-pressed", "true"); $("play").textContent = "❚❚ Pause";
  timer = setInterval(() => { sel++; $("year").value = String(sel); drawYear(); if (sel >= res.rows.length - 1) stop(); }, SPEEDS[speed]);
}
$("play").addEventListener("click", () => (timer ? stop() : start()));
// The custom-rate slider stays in the page (not rebuilt) so a drag isn't cut off.
$("rate").max = String(RATE_MAX_PCT);
$("rate").addEventListener("input", (e) => {
  answers.rate = e.target.value; $("rate-val").textContent = `${e.target.value}%`;
  const keep = sel; stop(); showResults(false); sel = Math.min(keep, res.rows.length - 1); $("year").value = String(sel); drawYear();
});
$("year").addEventListener("input", (e) => { stop(); sel = +e.target.value; drawYear(); });
for (const b of document.querySelectorAll("#speed button")) b.addEventListener("click", () => {
  speed = b.dataset.v; syncSpeed();
  if (timer) { stop(); start(); }
});

$("steps").hidden = false;
render();
