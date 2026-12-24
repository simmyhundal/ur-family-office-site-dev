// The property check's questions, words and searches: everything between run() (property-model.mjs) and the screen. No DOM, no network.
// Both the page (property-ui.mjs) and the spreadsheet (property-excel.mjs) read from here, so a label or a rule is written once.
import { run, gapAt, homeOf, rentUpOf, incomeTax, RULES, FIRST_YEAR } from "./property-model.mjs";
import { money as plain } from "./util.mjs";
import { TABLES } from "./roth-model.mjs";

/* ---- numbers as words ---- */
export const money = (v) => plain(v).replace("-", "−");
export const trim = (v, d = 2) => String(+(+v).toFixed(d)).replace("-", "−");
export const plural = (n) => `${n} year${n === 1 ? "" : "s"}`;
/** To two or three figures: an estimate shouldn't look exact. */
export const about = (v) => { const a = Math.abs(v); return a >= 1e6 ? +(a / 1e6).toFixed(2) * 1e6 : a >= 1e4 ? Math.round(a / 1e3) * 1e3 : a >= 1e3 ? Math.round(a / 100) * 100 : Math.round(a / 10) * 10; };
export const big$ = (v) => { const a = about(v); return a >= 1e6 ? `$${+(a / 1e6).toFixed(2)} million` : money(a); };
export function short$(v) { const a = about(v), s = v < 0 && a > 0 ? "−" : ""; return s + (a >= 1e6 ? `$${+(a / 1e6).toFixed(2)}M` : a >= 1e4 ? `$${Math.round(a / 1e3)}k` : money(a)); }

/* ---- what the money would go into if you didn't buy. s: short name, falls: its stress test. Returns are assumptions ---- */
export const ALTS = {
  spx: { t: "S&P 500", s: "S&P 500", in: "the S&P 500", own: "S&P 500", sp: 7, div: 1.2, bondInt: 0, falls: ["The S&P 500 falls 35%", 0.35] },
  world: { t: "World stocks", s: "World stocks", in: "world stocks", own: "World stocks", sp: 7, div: 1.8, bondInt: 0, falls: ["World stocks fall 35%", 0.35] },
  mix: { t: "60% stocks and 40% bonds", s: "60/40 mix", in: "a 60/40 mix", own: "60/40 mix", sp: 5.8, div: 0.8, bondInt: 1.9, falls: ["The 60/40 mix falls 20%", 0.2] },
  own: { t: "My own", s: "Your pick", in: "your own pick", own: "Your pick’s", sp: 7, div: 1.2, bondInt: 0, falls: ["Your pick falls 35%", 0.35] } };
export const altOf = (i) => ALTS[i.alt] || ALTS.spx;
const isCA = (i) => i.state === "CA", caRent = (i) => isCA(i) && i.mode === "rent";
export const PTAX = { CA: 1.2, own: 1 }, ptaxOf = (i) => PTAX[i.state];

/* ---- the main boxes ---- */
/** Loans on rentals cost more, so the example rate follows the kind of purchase until someone types their own. */
export const rateOnSwitch = (rate, typed, mode) => (rate && !typed ? EXAMPLE[mode].rate : rate);
export const EXAMPLE = { live: { price: "1,200,000", down: "300,000", rate: "7.15", years: "10", rent: "4,800" }, rent: { price: "650,000", down: "195,000", rate: "7.9", years: "10", rent: "4,400" } };
export const PLACES = [["CA", "California"], ["own", "Another state"]];
export const RATE_TIP = { live: "The yearly interest on the mortgage. 7.15% was the average for a 30-year home loan in the week of December 17, 2026 (Freddie Mac).", rent: "The yearly interest on the mortgage. Homes averaged 7.15% in the week of December 17, 2026 (Freddie Mac). Rentals usually cost about 0.75 points more." };
export const RENT_TIP = { live: "What a similar home rents for. If you’d stay where you are, use your own rent.", rent: "What tenants would pay when it’s full, before any costs." };
export const RENT_LABEL = { live: "Rent you’d stop paying a month", rent: "Rent you’d collect a month" };
export const YEARS_TIP = "Buying and selling both cost money up front, so a short stay favors not buying.";
export const STATE_TIP = "Your state changes income tax and property tax. California’s own rules are used. For another state, one flat rate is used and state deductions aren’t modeled.";

/* ---- every other assumption. d: default (null: worked out by auto), lo/hi: the normal range behind "how much it moves the answer",
        min/max: what is accepted, low: below this we ask if a decimal was meant, on: which use, when: only if it applies. Text may depend on the inputs. ---- */
const loanBig = (i) => i.price - i.down > 0.8 * i.price + 0.5, R = RULES, $k = money;
export const FIELDS = [
  { g: "pay", id: "source", t: "Where the cash comes from", d: "savings", wide: 1, opts: (m) => [["savings", "Savings"], ["invest", "Investments"], ...(m === "rent" ? [["exchange", "Another rental (1031 exchange)"]] : [])], tip: (i) => "Selling investments to buy means paying tax on their gain first; that tax counts against buying." + (i.mode === "rent" ? " A 1031 exchange is a swap of one investment property for another. The tax is put off until you sell, not forgiven. Strict deadlines apply." : "") },
  { g: "pay", id: "gain", low: 1, t: "Share of that sale that is gain", d: 30, u: "%", lo: 0, hi: 70, min: 0, max: 100, when: (i) => i.source === "invest", tip: "How much of what you’d sell is profit. Only the profit is taxed." },
  { g: "pay", id: "deferred", on: "rent", t: "Gain on the rental you swap", d: 150000, u: "$", lo: 50000, hi: 300000, min: 0, max: 1e8, when: (i) => i.source === "exchange" && i.mode === "rent", tip: "The profit on the property you’d give up. Investing instead would mean selling it and paying this tax now." },
  { g: "pay", id: "closing", low: 0.2, t: "Closing costs when you buy", d: 2.5, u: "%", lo: 1, hi: 5, min: 0, max: 15, tip: "Loan fees, title and inspections, as a share of the price. Paid on day one." },
  { g: "pay", id: "moving", t: "Moving costs", d: 3000, u: "$", lo: 0, hi: 15000, min: 0, max: 1e6, on: "live", tip: "Movers and set-up, paid once." },
  { g: "pay", id: "term", t: "Loan length", d: 30, u: "years", lo: 15, hi: 30, min: 1, max: 40, int: 1, when: (i) => i.price > i.down, tip: "A shorter loan costs more each month but less interest in total." },
  { g: "pay", id: "pmi", t: "Mortgage insurance a year", d: 0.7, u: "%", lo: 0.3, hi: 1.5, min: 0, max: 5, when: loanBig, tip: "Lenders charge this when you put down less than 20%. A share of the loan, until you owe 80% of the price." },

  { g: "own", id: "ptax", low: 0.05, t: "Property tax a year", d: null, auto: ptaxOf, u: "%", lo: 0.5, hi: 2.2, min: 0, max: 10, tip: (i) => (isCA(i) ? `A share of the price you pay, not of today’s value. The bill rises at most ${trim(R.CA.assessGrow * 100)}% a year (Proposition 13).` : "A share of the property’s value each year. The county’s website lists the real figure.") },
  { g: "own", id: "ins", t: "Home insurance a year", d: 0.35, u: "%", lo: 0.2, hi: 1, min: 0, max: 10, tip: "A share of the price, rising with inflation. Higher where fires, floods or storms are common." },
  { g: "own", id: "hoa", t: "HOA fees a month", d: 0, u: "$", lo: 0, hi: 600, min: 0, max: 50000, tip: "Homeowners’ association or condo fees. The listing shows them." },
  { g: "own", id: "upkeep", t: "Everyday upkeep a year", d: 0.7, u: "%", lo: 0.4, hi: 1.2, min: 0, max: 20, tip: "Small fixes, paint, garden. A share of the price, rising with inflation." },
  { g: "own", id: "big", t: "Big repairs a year", d: 0.5, u: "%", lo: 0.2, hi: 1.5, min: 0, max: 20, tip: "Roof, heating, windows. They come every 10 to 25 years; this sets money aside each year. Raise it for an old house." },
  { g: "own", id: "cont", low: 1, t: "Extra for surprises", d: 20, u: "%", lo: 0, hi: 50, min: 0, max: 300, tip: "Added on top of upkeep, big repairs and fixing up. Old houses often run over." },
  { g: "own", id: "fixup", t: "Fixing up before you start", d: 0, u: "$", lo: 0, hi: (i) => Math.round(i.price * 0.05), min: 0, max: 1e8, tip: "Work needed on day one, paid in cash." },

  { g: "let", id: "rentUp", low: 0.2, t: "Rent increase a year", d: null, auto: rentUpOf, u: "%", lo: 1.5, hi: 5, min: -10, max: 20, tip: (i) => "Starts at half a point above inflation, and follows it until you type your own." + (caRent(i) ? " In California, many rentals built over 15 years ago have a legal yearly cap of 5% plus inflation, at most 10%." : "") },
  { g: "let", id: "rins", t: "Renter’s insurance a month", d: 20, u: "$", lo: 10, hi: 40, min: 0, max: 5000, on: "live", tip: "What you’d pay to insure your things as a renter." },
  { g: "let", id: "deposit", t: "Security deposit", d: 1, u: "months", lo: 0, hi: 2, min: 0, max: 12, on: "live", tip: "Months of rent the landlord holds. You get it back, but it earns nothing meanwhile." },
  { g: "let", id: "vacancy", low: 1, t: "Time it sits empty", d: 7, u: "%", lo: 3, hi: 15, min: 0, max: 100, on: "rent", tip: "Share of the year with no rent. 7% is about three and a half weeks. The loan and costs still run." },
  { g: "let", id: "mgmt", low: 1, t: "Manager’s fee", d: 9, u: "%", lo: 0, hi: 12, min: 0, max: 60, on: "rent", tip: "A share of the rent collected. Use 0 if you’ll do it yourself." },
  { g: "let", id: "use", t: "What you do with spare rent", d: "invest", on: "rent", opts: () => [["invest", "Invest it"], ["loan", "Pay down loan"], ["cash", "Keep as cash"]], tip: (i) => `Rent left after costs, the loan and tax. Investing it goes into ${altOf(i).in}, the same as the other side.` },
  { g: "let", id: "cashRet", low: 0.2, t: "Interest on cash", d: 3.5, u: "%", lo: 1, hi: 5, min: 0, max: 15, on: "rent", when: (i) => i.use === "cash", tip: "What a savings account pays. Taxed each year." },

  { g: "grow", id: "infl", low: 0.2, t: "Inflation", d: 2.5, u: "%", lo: 1.5, hi: 4, min: -5, max: 20, tip: "How fast everyday prices rise. It lifts your costs, pay and tax brackets, and sets the starting point for home prices and rent." },
  { g: "grow", id: "home", pair: "home", low: 0.2, t: "Home price growth a year", d: null, auto: homeOf, u: "%", lo: 1.5, hi: 5.5, min: -20, max: 20, tip: "Nobody knows this one. It starts at one point above inflation, and follows it until you type your own." },
  { g: "grow", id: "alt", pair: "alt", wide: 1, t: "What you’d invest in instead", d: "spx", sel: Object.entries(ALTS).map(([k, a]) => [k, a.t]), tip: "Where the money goes if you don’t buy. Each choice fills in a typical return and payouts below; type over them if you disagree." },
  { g: "grow", id: "sp", pair: "alt", low: 1, t: (i) => `${altOf(i).own} return a year`, d: null, auto: (i) => altOf(i).sp, u: "%", lo: 5, hi: 9, min: -20, max: 25, tip: (i) => ({ spx: "500 large US companies. ", world: "Companies from the US and abroad. ", mix: "Steadier than stocks alone, and it usually earns less. ", own: "A fund, a rental, a business: use what you expect it to earn. " })[i.alt] + "What the money would earn if you didn’t buy, dividends included." },
  { g: "grow", id: "div", pair: "alt", low: 0.1, t: "Dividends within that", d: null, auto: (i) => altOf(i).div, u: "%", lo: 1, hi: 3, min: 0, max: 15, tip: "The part paid out in cash. It is taxed every year at the lower rate for gains, then reinvested." },
  { g: "grow", id: "bondInt", pair: "alt", low: 0.1, t: "Interest within that", d: null, auto: (i) => altOf(i).bondInt, u: "%", lo: 0, hi: 3, min: 0, max: 15, when: (i) => i.alt === "own" || i.alt === "mix", tip: "The part that comes from bonds or savings. It is taxed every year like pay, then reinvested." },

  { g: "tax", id: "status", t: "Filing status", d: "single", opts: () => [["single", "Single"], ["mfj", "Married, joint"]], tip: (i) => "Sets your tax brackets and the standard deduction (the amount everyone can subtract from income)." + (i.mode === "live" ? ` Also how much home gain is left out of tax after 2 years living there: ${$k(R.exclusion.single)} single, ${$k(R.exclusion.mfj)} married.` : "") },
  { g: "tax", id: "income", t: "Household income a year", d: 180000, u: "$", lo: 80000, hi: 400000, min: 0, max: 1e8, tip: "Before tax. It sets your tax rates, and rises with inflation." },
  { g: "tax", id: "stateRate", t: "State tax rate", d: 5, u: "%", lo: 0, hi: 10, min: 0, max: 20, when: (i) => !isCA(i), tip: "One flat rate on pay, gains, dividends and rent, with no state deductions. Some states have no income tax: use 0." },
  { g: "tax", id: "sell", low: 1, t: "Selling costs", d: 6, u: "%", lo: 4, hi: 8, min: 0, max: 30, tip: (i) => "Agents and transfer tax, a share of the sale price. They hurt most when you sell soon." + (isCA(i) ? " Some California cities add their own transfer tax; add it here." : "") },
  { g: "tax", id: "other", t: "Other deductions a year", d: 0, u: "$", lo: 0, hi: 20000, min: 0, max: 1e7, tip: "Charity, for example. State income tax, property tax and mortgage interest are already counted." },

  { g: "pro", id: "land", low: 1, t: "Share of the price that is land", d: 20, u: "%", lo: 10, hi: 40, min: 0, max: 100, on: "rent", tip: `Land can’t be depreciated. Depreciation is a yearly tax deduction for the building wearing out, over ${R.life} years.` },
  { g: "pro", id: "losses", t: "If the rental shows a tax loss", d: "some", on: "rent", sel: [["some", "Limited by my income"], ["all", "I’m a real-estate professional"]], tip: (i) => `The passive-loss limits. Up to ${$k(R.passive.from)} of income you can use ${$k(R.passive.allow)} a year; that fades out by ${$k(R.passive.to)}. The rest waits until you have rental profit or sell. Real-estate professionals can use it all${isCA(i) ? ", but not on their California return" : ""}.` },
  { g: "pro", id: "seg", t: "Cost segregation", d: "off", on: "rent", opts: () => [["off", "No"], ["on", "Yes"]], tip: (i) => `A study that splits out parts that wear out faster, like appliances and flooring, so more is deducted early. More is taxed back when you sell. The study’s fee isn’t counted.${isCA(i) ? " California has no bonus depreciation, so there it only speeds things up." : ""}` },
  { g: "pro", id: "segShare", low: 1, t: "Building share in the study", d: 25, u: "%", lo: 15, hi: 35, min: 0, max: 60, on: "rent", when: (i) => i.seg === "on", tip: "The part of the building the study says wears out faster." },
  { g: "pro", id: "bonus", low: 1, t: "Bonus depreciation in year one", d: 100, u: "%", lo: 20, hi: 100, min: 0, max: 100, on: "rent", when: (i) => i.seg === "on", tip: "How much of that part is deducted right away. The rate depends on the law when you buy." },
];
export const FIELD = Object.fromEntries(FIELDS.map((f) => [f.id, f]));
export const GROUPS = [["pay", () => "Paying for it"], ["own", () => "Costs of owning"], ["let", (m) => (m === "live" ? "Renting instead" : "Renting it out")], ["grow", () => "Growth"], ["tax", () => "Selling and tax"], ["pro", () => "Depreciation and other landlord taxes"]];
export const nameOf = (f, i) => (typeof f.t === "function" ? f.t(i) : f.t), tipOf = (f, i) => (typeof f.tip === "function" ? f.tip(i) : f.tip);
export const applies = (f, i) => (!f.on || f.on === i.mode) && (!f.when || f.when(i));
export const show = (f, v) => (f.u === "$" ? money(v) : f.u === "%" ? trim(v) + "%" : `${trim(v)} ${f.u}`);
/** Fills what was left alone with its default. home and rentUp stay null: the model makes them follow inflation. */
export function complete(i) {
  for (const f of FIELDS) i[f.id] ??= f.d;
  i.sp ??= altOf(i).sp; i.div ??= altOf(i).div; i.bondInt ??= altOf(i).bondInt;
  if (i.ptax == null) { i.ptax = ptaxOf(i); i.ptaxAuto = true; }  // follows the state until typed
  if (i.mode === "live" && i.source === "exchange") i.source = "savings";
  return i;
}
/** The page's own example, ready to run. `over` replaces any input. */
export const example = (mode = "live", over = {}) => complete({ mode, state: "CA", ...Object.fromEntries(Object.entries(EXAMPLE[mode]).map(([k, v]) => [k, +v.replace(/,/g, "")])), ...over });

/* ---- the searches ---- */
/** The rent at which the two sides tie: {kind:"at", rent} | {kind:"always"} (buying wins even at $0) | {kind:"never"} */
export function breakEven(i) {
  let lo = 0, hi = Math.max(i.price * 0.05, i.rent * 4, 1000); const g = (rent) => gapAt({ ...i, rent });
  if (g(0) >= 0) return { kind: "always" }; if (g(hi) < 0) return { kind: "never" };
  for (let k = 0; k < 36; k++) { const m = (lo + hi) / 2; if (g(m) < 0) lo = m; else hi = m; } return { kind: "at", rent: (lo + hi) / 2 };
}
/** Which single changes would flip the winner: nearest crossing for each driver, closest first. */
export function flips(i) {
  const now = gapAt(i), P = i.price, loan = P > i.down, live = i.mode === "live", res = [];
  const D = [["home", homeOf(i), -3, 9, 2], ["sp", i.sp, 0, 13, 2], ["rentUp", rentUpOf(i), 0, 8, 2], ["price", P, Math.max(i.down, P * 0.4), P * 1.6, P * 0.2], ["upkeep", i.upkeep, 0, 4, 1], ["income", i.income, 0, Math.max(1e6, i.income * 2), 100_000],
    ...(loan ? [["rate", i.rate, 0, 13, 2]] : []), ["down", i.down, 0, P, P * 0.25], ...(live ? [] : [["vacancy", i.vacancy, 0, 60, 8]])];
  for (const [id, v, min, max, unit] of D) { let best = null;
    for (const dir of [-1, 1]) { const end = dir < 0 ? min : max, span = end - v; if (span * dir <= 0) continue; let a = v;
      for (let k = 1; k <= 24; k++) { const b = v + (span * k) / 24; if (gapAt({ ...i, [id]: b }) > 0 !== now > 0) { let x = a, z = b;
        for (let q = 0; q < 24; q++) { const m = (x + z) / 2; if (gapAt({ ...i, [id]: m }) > 0 === now > 0) x = m; else z = m; }
        const d = Math.abs(z - v) / unit; if (!best || d < best.d) best = { id, now: v, at: z, d }; break; } a = b; if (Math.abs(a - v) / unit > 3) break; } }  // further than that is not a normal change
    if (best && best.d <= 3) res.push(best); }
  const there = { ...i, state: isCA(i) ? "own" : "CA" }; if (i.ptaxAuto) there.ptax = ptaxOf(there);  // the other set of state rules, everything else as entered
  if (gapAt(there) > 0 !== now > 0) res.push({ id: "state", now: i.state, at: there.state, d: 1.5 });
  return res.sort((a, b) => a.d - b.d).slice(0, 3);
}
/** How far the answer moves between the two ends of a normal range, for each assumption on show. */
export function importance(i, gap) {
  const E = [];
  for (const f of FIELDS) { if (!applies(f, i)) continue; let vals, words;
    if (f.opts || f.sel) vals = (f.opts ? f.opts(i.mode) : f.sel).map(([v]) => v).filter((v) => v !== "own");
    else { const now = i[f.id] ?? f.auto(i), hi = typeof f.hi === "function" ? f.hi(i) : f.hi, spot = f.id === "sp" ? altOf(i).sp : null, a = Math.min(spot != null ? spot - 2 : f.lo, now), b = Math.max(spot != null ? spot + 2 : hi, now); vals = [a, b]; words = `${show(f, a).replace(/%$| \w+$/, "")} to ${show(f, b)}`; }
    const gs = vals.map((v) => gapAt(f.id === "alt" ? { ...i, sp: ALTS[v].sp, div: ALTS[v].div, bondInt: ALTS[v].bondInt } : { ...i, [f.id]: v })), swing = Math.max(...gs, gap) - Math.min(...gs, gap);
    E.push({ f, swing, words: words || "Between the choices", flip: gs.some((g) => g > 0 !== gap > 0) }); }
  return E;
}
/** What the stress tests start from until someone types their own. */
export const stressDefaults = (i) => ({ empty: 12, repair: Math.round((i.price * 0.05) / 1000) * 1000, repairYear: Math.min(2, i.years) });
export function stressTests(i, own = {}) {
  const live = i.mode === "live", { empty, repair, repairYear } = { ...stressDefaults(i), ...own }, fix = { repair, repairYear }, T = [];
  if (!live) T.push({ k: "empty", st: { empty } });
  T.push({ k: "repair", st: fix });
  if (!live) T.push({ t: "Rent comes in 10% lower", i: { rent: i.rent * 0.9 } });
  T.push({ t: "Property prices fall 20% in year one", st: { prices: 0.2 } }, { t: `${altOf(i).falls[0]} in year one`, st: { stocks: altOf(i).falls[1] } });
  T.push({ t: "Home prices grow 1 point slower a year", i: { home: homeOf(i) - 1 } }, { t: "Home prices grow 1 point faster a year", i: { home: homeOf(i) + 1 } });
  if (i.price > i.down && i.years > 5) T.push({ t: "Loan resets 2 points higher after 5 years", st: { refi: 2 } });
  if (i.years > 3) T.push({ t: "You sell after 3 years", early: true, i: { years: 3 } });
  T.push(live ? { k: "both", t: "Prices fall and the big repair hits", st: { prices: 0.2, ...fix } } : { k: "both", t: "Empty, big repair and prices fall", st: { empty, prices: 0.2, ...fix } });
  return T.map((x) => { const j = { ...i, ...(x.i || {}) }, q = run(j, j.years, x.st || {}); return { k: x.k, t: x.t, early: x.early, gap: q.gap[j.years], worst: q.rows[j.years].worst }; });
}

/* ---- the answer in words ---- */
export const NAMES = { live: { buy: "Buy and live in it", altDoes: "Renting", short: "Rent" }, rent: { buy: "Buy and rent it out", altDoes: "Investing", short: "Invest" } };
export const namesOf = (i) => ({ ...NAMES[i.mode], alt: i.mode === "live" ? `Rent and invest in ${altOf(i).in}` : `Invest in ${altOf(i).in} instead` });
/** A close call: the lead is under 1% of the price, or under 5% and one point of home price growth a year changes who wins. */
export const isClose = (i, gap) => Math.abs(gap) < i.price * 0.01 || (Math.abs(gap) < i.price * 0.05 && [-1, 1].some((d) => gapAt({ ...i, home: homeOf(i) + d }) > 0 !== gap > 0));
/** The break-even to the nearest $10, or to the dollar when $10 would put the rent entered on the wrong side of it. */
export const shownRent = (i, gap, be) => { const r = Math.round(be / 10) * 10; return gap > 0 ? (r >= i.rent ? Math.floor(be) : r) : r < i.rent ? Math.ceil(be) : r; };
/** The words of the answer, from the same gap the chart draws. */
export function verdict(i, gap, be) {
  const N = namesOf(i), who = gap > 0 ? "Buying" : N.altDoes, close = isClose(i, gap), live = i.mode === "live";
  const head = close ? { pre: `Close call: ${who.toLowerCase()} is ahead by about `, key: big$(gap), post: ` after ${plural(i.years)}.` } : { pre: `${who} comes out ahead by about `, key: big$(gap), post: ` after ${plural(i.years)}.` };
  const noun = live ? "rent you’d stop paying" : "rent you’d collect"; let line;
  if (be.kind === "always") line = "Buying wins at any rent, even $0.";
  else if (be.kind === "never") line = "No realistic rent would make buying win.";
  else line = `Buying wins ${gap > 0 ? "as long as" : "only if"} the ${noun} is above ${money(shownRent(i, gap, be.rent))} a month.`;
  const note = [`You entered ${money(i.rent)}${be.kind === "at" && Math.abs(be.rent - i.rent) < 10 ? ", almost exactly the break-even" : ""}.`, ...(close ? [Math.abs(gap) < i.price * 0.01 ? "It’s a close call because the gap is small next to the price." : "It’s a close call because 1 point of home price growth a year would flip it."] : [])].join(" ");
  return { head, line, note, close, text: head.pre + head.key + head.post };
}
/** What owning takes off the first year's income tax: only the part above what the household already deducts. */
export const taxLine = (first) => { const saved = -first.tax; return saved >= 50 ? `Income tax saved: about ${big$(saved)} in year one.` : "Income tax saved: none in year one."; };
export const taxTip = (i) => `Your income tax as a renter, minus your tax as an owner, for ${i.status === "mfj" ? "a married couple" : "a single person"} earning ${money(i.income)}. Mortgage interest and property tax only help beyond the standard deduction, which everyone gets (${money(TABLES[FIRST_YEAR][i.status].std)} federal for you${isCA(i) ? "; California’s is lower, so you can save state tax even with no federal saving" : ""}). Charity and other deductions can raise the saving; add them under Selling and tax.`;
/** What each side holds before anything is sold, and what buying (day one) and selling (year y) take out of it: the chart's drops. */
export function events(Q, y) {
  const r = Q.rows[y], r0 = Q.rows[0], held = { buy: Q.rows.map((x) => x.val - x.bal + x.pot), alt: Q.rows.map((x) => x.altPotEnd) };
  return { held, start: Q.start,
    day1: { buy: { cost: Q.cash0 - held.buy[0], tax: Q.start - Q.cash0 }, alt: { cost: 0, tax: Q.start - r0.altPotEnd } },
    sale: { buy: { cost: r.cost, tax: r.tax_ }, alt: { cost: 0, tax: r.altTax } } };
}
const took = (e) => e.cost + e.tax;
export const chartTitle = (i, E, y) => `Selling in year ${y} takes ${big$(took(E.sale.buy))} from the ${i.mode === "live" ? "home" : "rental"}, ${took(E.sale.alt) < 50 ? "nothing" : big$(took(E.sale.alt))} from the investments`;
const taxPart = (t) => (t >= 50 ? `${short$(t)} tax` : t <= -50 ? `${short$(-t)} tax back` : "no tax");
/** The words beside each line's name: what its drop at the sale is made of. */
export const saleWords = (e) => `At sale: ${e.cost >= 50 ? `${short$(e.cost)} costs, ` : ""}${taxPart(e.tax)}`;
/** The label at the first drop. */
export const dayOneWords = (E) => { const b = E.day1.buy, a = E.day1.alt; return [...(took(b) >= 50 ? [`Buying costs${b.tax >= 50 ? " and tax" : ""}: ${short$(took(b))}`] : []), ...(a.tax >= 50 ? [`Tax if not exchanged: ${short$(a.tax)}`] : [])]; };
export const chartTip = (i) => `The lines are what each side holds: ${i.mode === "live" ? "the home" : "the rental"} less the loan, or the investments. The first drop is closing, ${i.mode === "live" ? "moving and " : ""}fixing up, plus tax on anything sold to pay for it. The last drop is selling costs and tax.${i.mode === "live" ? ` After 2 years in a home, the first ${$k(R.exclusion[i.status])} of gain isn’t taxed.` : " It includes tax on past depreciation."}`;
/** The line under the slider: who leads when, over the years drawn. A trailing * means "all other things being equal". */
export function crossing(i, gaps) {
  const N = namesOf(i), last = gaps.length - 1, sw = []; for (let y = 2; y <= last; y++) if (gaps[y] > 0 !== gaps[y - 1] > 0) sw.push(y);
  const who = (g) => (g > 0 ? "Buying" : N.altDoes);
  if (isClose(i, gaps[i.years])) { const w = who(gaps[last]).toLowerCase(); return `Close call at ${plural(i.years)}; ${!sw.length ? `${w} leads in all ${last} years shown` : sw.length === 1 ? `${w} leads from year ${sw[0]}*` : "the lead changes hands more than once"}`; }
  if (!sw.length) return `${who(gaps[last])} stays ahead in all ${last} years shown`;
  if (sw.length === 1) return `${who(gaps[last])} pulls ahead if you keep it ${plural(sw[0])} or more*`;
  return "The lead changes hands more than once";
}
/** What the next dollar would be taxed at, found by adding $100 of pay or of gain to this household's income. */
export function yourRates(i) {
  const at = (pay, gain) => incomeTax(i, 1, 1, { ord: i.income + pay, pref: gain, nii: gain, other: i.other }), b = at(0, 0), pay = at(100, 0), gain = at(0, 100);
  return { fed: pay.fed - b.fed, gains: gain.fed + gain.surtax - b.fed - b.surtax, state: pay.state - b.state };
}
export const ratesLine = (i) => { const r = yourRates(i), p = (v) => trim(v, 1) + "%"; return `Your rates: ${p(r.fed)} federal, ${p(r.gains)} on gains, ${p(r.state)} ${isCA(i) ? "California" : "state"}`; };
export const RATES_TIP = "The tax on your next $100 of pay or gain, worked out from your income. The answer uses the full tax tables, so rates change as income does. Federal figures already count any state tax you can deduct.";

/* ---- fine print. Each line: text, or [when it applies, text] ---- */
const live = (i) => i.mode === "live", rent = (i) => i.mode === "rent", elsewhere = (i) => !isCA(i), salt = R.salt;
export const linesFor = (list, i) => list.filter((x) => typeof x === "string" || x[0](i)).map((x) => (typeof x === "string" ? x : x[1]));
export const SAME = "* All other things being equal: only the one thing named changes.";
export const ADVICE = "Information, not investment or tax advice.";
export const CALIFORNIA = [
  `Property tax follows the price you pay, rising at most ${trim(R.CA.assessGrow * 100)}% a year (Proposition 13).`,
  "Gains, dividends and past depreciation are taxed at the same rates as pay.",
  [live, `Interest counts on up to ${$k(R.CA.debtCap)} of the loan, and all property tax can be deducted.`],
  [live, `Itemized deductions shrink above ${$k(R.CA.limitFrom.single)} of income (${$k(R.CA.limitFrom.mfj)} married).`],
  [rent, "No bonus depreciation, and no exception to the loss limits for real-estate professionals."],
];
export const METHOD = [
  "Both sides spend the same money. Whoever pays less for housing in a year invests the difference in the same place, on either side.",
  "Not buying means the cash down, closing, moving and fix-up money is invested on day one.",
  "The answer assumes a full sale that year: selling costs, the loan and tax are paid on the property, and tax is paid on the investments. The chart’s drops show those costs.",
  "Assumes the investor sells everything in one year; spreading it out can cut their tax, most of all after 25 years or more.",
  [live, `Mortgage interest (on up to ${$k(R.debtCap)} of the loan) and state and property tax (up to about ${$k(Math.round(salt.cap * (1 + salt.grow) / 100) * 100)}, then ${$k(salt.floor)} from ${salt.until + 1}) save federal tax only above the standard deduction.`],
  [live, `Up to ${$k(R.exclusion.single)} of home gain (${$k(R.exclusion.mfj)} married) is left out of tax after 2 years of living there. Big repairs lower the gain.`],
  [rent, "Rent you collect is taxed after costs, interest and depreciation. Unused losses count when you sell."],
  [rent, `When you sell, past depreciation is taxed back at up to ${trim(R.recapture * 100)}% (called recapture).`],
  [rent, "A 1031 exchange lowers what the new property counts as having cost, so the old gain is taxed at the end."],
  `Above ${$k(R.niitFrom.single)} of income (${$k(R.niitFrom.mfj)} married), the ${trim(R.niit * 100)}% net investment income tax is added to investment gains and income.`,
  `Tax uses the ${FIRST_YEAR} federal tables. Your pay and the brackets both rise with inflation.`,
  [isCA, "California’s 2027 tax tables aren’t out yet, so this uses 2026’s. Its limit on itemized deductions is 2025’s, the latest published."],
  "Checked against a second, independent calculation, December 2026.",
  [rent, "Before tax, rental results match calculator.net."],
  [live, "Some public calculators favor buying more than this one, partly because they count tax savings differently."],
];
/** The rules with their sources, as in docs/property-model.md: [when, rule, where, link]. */
export const SOURCES = [
  [null, "State and local tax limit", "Cornell Law", "https://www.law.cornell.edu/uscode/text/26/164"],
  [live, "Mortgage interest limit", "Cornell Law", "https://www.law.cornell.edu/uscode/text/26/163"],
  [live, "Home gain left out of tax", "IRS", "https://www.irs.gov/taxtopics/tc701"],
  [rent, "Rental depreciation", "IRS", "https://www.irs.gov/publications/p527"],
  [rent, "Rental loss limits", "IRS", "https://www.irs.gov/publications/p925"],
  [null, "Net investment income tax", "IRS", "https://www.irs.gov/taxtopics/tc559"],
  [isCA, "California tax tables", "FTB", "https://www.ftb.ca.gov/about-ftb/newsroom/tax-news/2026/10.html"],
  [isCA, "California deductions", "FTB", "https://www.ftb.ca.gov/forms/2025/2025-540-ca-instructions.html"],
  [caRent, "California depreciation", "FTB", "https://www.ftb.ca.gov/forms/2025/2025-3885a-instructions.html"],
  [isCA, "Proposition 13", "California BOE", "https://boe.ca.gov/proptaxes/pdf/pub29.pdf"],
  [null, "Loan rate", "Freddie Mac", "https://www.freddiemac.com/pmms"],
];
export const sourcesFor = (i) => SOURCES.filter(([when]) => !when || when(i));
/* >>> WHAT THIS LEAVES OUT: the model owner's list (2026-12-24) first, then what no model of this kind covers. Edit it here; the page and the spreadsheet both follow. <<< */
export const LEFT_OUT = [
  [rent, "The 20% rental business deduction."],
  [(i) => rent(i) && i.losses === "all", "The yearly limit on very large business losses, which can change the answer for real-estate professionals."],
  [isCA, "City transfer taxes. Add them to selling costs: San Francisco, Oakland, Berkeley, San Jose and Los Angeles charge extra."],
  [elsewhere, "City transfer taxes. Add them to selling costs."],
  [elsewhere, "State deductions outside California."],
  "Special local assessments.",
  "The alternative minimum tax.",
  "Refinancing, home-equity borrowing, or buying later instead.",
  "Leaving the property to heirs, which can wipe out the gain.",
  [live, "Turning the home into a rental later."],
  [rent, "Swapping again at the end, leasing fees and your own time."],
];
