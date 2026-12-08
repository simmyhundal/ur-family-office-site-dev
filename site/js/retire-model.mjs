// Will your retirement money last? Pure yearly model for the free retirement page (site/retire/). No DOM, no network.
// Federal tax only, 2026 rules held flat every year, no state tax. Information, not advice.

// Sources: IRS Rev. Proc. 2025-32 (2026 brackets, standard deduction, LTCG breakpoints, extra 65+ amounts);
// P.L. 119-21 sec. 70103 (the $6,000 senior deduction, 6% phase-out per person); IRC 86 (Social Security);
// IRC 1411 (3.8% NIIT, thresholds not indexed); IRS Pub. 590-B Table III (Uniform Lifetime); SECURE 2.0 (RMDs at 73).
export const TAX_2026 = {
  brackets: {
    mfj: [[24_800, 0.10], [100_800, 0.12], [211_400, 0.22], [403_550, 0.24], [512_450, 0.32], [768_700, 0.35], [Infinity, 0.37]],
    single: [[12_400, 0.10], [50_400, 0.12], [105_700, 0.22], [201_775, 0.24], [256_225, 0.32], [640_600, 0.35], [Infinity, 0.37]],
  },
  standard: { mfj: 32_200, single: 16_100 },
  extra65: { mfj: 1_650, single: 2_050 },           // per person 65 or older
  senior: { amount: 6_000, rate: 0.06, start: { mfj: 150_000, single: 75_000 } },  // per person 65+
  ltcg: { mfj: [98_900, 613_700], single: [49_450, 545_500] },  // top of the 0% and 15% bands, stacked on ordinary income
  ss: { mfj: [32_000, 44_000], single: [25_000, 34_000] },      // provisional-income thresholds; at most 85% taxable
  niit: { rate: 0.038, start: { mfj: 250_000, single: 200_000 } },
  qcdLimit: 111_000,  // per IRA owner, indexed (approximate 2026 figure)
};

// IRS Uniform Lifetime Table divisors by age (Pub. 590-B, Table III).
export const RMD_DIVISORS = { 73: 26.5, 74: 25.5, 75: 24.6, 76: 23.7, 77: 22.9, 78: 22.0, 79: 21.1, 80: 20.2, 81: 19.4, 82: 18.5,
  83: 17.7, 84: 16.8, 85: 16.0, 86: 15.2, 87: 14.4, 88: 13.7, 89: 12.9, 90: 12.2, 91: 11.5, 92: 10.8, 93: 10.1, 94: 9.5, 95: 8.9,
  96: 8.4, 97: 7.8, 98: 7.3, 99: 6.8, 100: 6.4 };
export const RMD_AGE = 73, QCD_AGE = 71, END_AGE = 95;
export const HEIR_TAX = 0.24;         // heirs pay income tax on an inherited IRA; we assume 24%
export const DIVIDEND_YIELD = 0.02;   // brokerage pays 2% a year in qualified dividends (part of its total return)
export const INFLATION = 0.025;       // spending, charity and Social Security rise this much a year
export const BANK_RATE = 0.02;        // checking and savings earn this, taxed as ordinary income
export const PROPERTY_GROWTH = 0.03;  // a rental's value; a business's value stays flat
export const STYLES = { cautious: 0.04, balanced: 0.055, growth: 0.07 };
export const ORDERS = ["brokerage", "ira", "proportional"];
// States where a married couple's property is community property. Kept for later use; tax here is federal only.
// State income tax: Georgia only for now; every other state is federal only.
// Sources: Georgia DOR, "Important Tax Updates" (2026 Income Tax Changes: flat 4.99%; standard deduction $15,000 single,
// $30,000 married filing jointly), https://dor.georgia.gov/taxes/important-tax-updates ; Georgia DOR, "Retirement Income
// Exclusion" (62+; pensions and annuities, interest, dividends, net rental income, capital gains, royalties and up to
// $5,000 of earned income; joint filers up to twice the individual amount), https://dor.georgia.gov/retirement-income-exclusion ;
// O.C.G.A. 48-7-27(a)(5) ($35,000 at 62-64, $65,000 at 65+, per person) and 48-7-27(a)(4) (Social Security excluded).
// Georgia starts from federal AGI, so a QCD excluded federally stays excluded. No personal exemption (HB 1437, 2022).
export const GEORGIA_2026 = {
  rate: 0.0499,
  standard: { mfj: 30_000, single: 15_000 },
  exclusion: [[65, 65_000], [62, 35_000]],   // per person, by age
};
const gaExclusionFor = (age) => (GEORGIA_2026.exclusion.find(([a]) => age >= a) || [0, 0])[1];

// One year's Georgia tax. `ordinary` excludes Social Security (Georgia doesn't tax it); with `ltcg` it is all retirement
// income here (pensions, IRA, interest, rent, dividends, gains, passive business income), so the exclusion applies to it.
// Married: the two people's exclusions are pooled (we don't know whose account is whose).
export function stateTax({ state, filing = "mfj", age = 0, spouseAge = 0, ordinary = 0, ltcg = 0 }) {
  if (state !== "GA") return 0;
  const G = GEORGIA_2026;
  const income = ordinary + ltcg;
  const exclusion = Math.min(income, gaExclusionFor(age) + (filing === "mfj" ? gaExclusionFor(spouseAge) : 0));
  return G.rate * Math.max(0, income - exclusion - G.standard[filing]);
}
export const COMMUNITY_PROPERTY =new Set(["AZ", "CA", "ID", "LA", "NV", "NM", "TX", "WA", "WI"]);
export const STATES = [["AL", "Alabama"], ["AK", "Alaska"], ["AZ", "Arizona"], ["AR", "Arkansas"], ["CA", "California"], ["CO", "Colorado"],
  ["CT", "Connecticut"], ["DE", "Delaware"], ["DC", "District of Columbia"], ["FL", "Florida"], ["GA", "Georgia"], ["HI", "Hawaii"], ["ID", "Idaho"],
  ["IL", "Illinois"], ["IN", "Indiana"], ["IA", "Iowa"], ["KS", "Kansas"], ["KY", "Kentucky"], ["LA", "Louisiana"], ["ME", "Maine"], ["MD", "Maryland"],
  ["MA", "Massachusetts"], ["MI", "Michigan"], ["MN", "Minnesota"], ["MS", "Mississippi"], ["MO", "Missouri"], ["MT", "Montana"], ["NE", "Nebraska"],
  ["NV", "Nevada"], ["NH", "New Hampshire"], ["NJ", "New Jersey"], ["NM", "New Mexico"], ["NY", "New York"], ["NC", "North Carolina"],
  ["ND", "North Dakota"], ["OH", "Ohio"], ["OK", "Oklahoma"], ["OR", "Oregon"], ["PA", "Pennsylvania"], ["RI", "Rhode Island"], ["SC", "South Carolina"],
  ["SD", "South Dakota"], ["TN", "Tennessee"], ["TX", "Texas"], ["UT", "Utah"], ["VT", "Vermont"], ["VA", "Virginia"], ["WA", "Washington"],
  ["WV", "West Virginia"], ["WI", "Wisconsin"], ["WY", "Wyoming"]];


export const rmdFor = (age, balance) => (age >= RMD_AGE && balance > 0 ? balance / (RMD_DIVISORS[age] || RMD_DIVISORS[100]) : 0);

const bracketTax = (income, table) => {
  let tax = 0, lo = 0;
  for (const [hi, rate] of table) { if (income <= lo) break; tax += (Math.min(income, hi) - lo) * rate; lo = hi; }
  return tax;
};

export function taxableSocialSecurity(filing, ss, otherIncome) {
  if (ss <= 0) return 0;
  const [b1, b2] = TAX_2026.ss[filing];
  const prov = otherIncome + ss / 2;
  if (prov <= b1) return 0;
  if (prov <= b2) return Math.min(ss / 2, (prov - b1) / 2);
  return Math.min(0.85 * ss, 0.85 * (prov - b2) + Math.min(ss / 2, (b2 - b1) / 2));
}

// One year's federal tax. `ordinary` excludes Social Security; `ltcg` is qualified dividends plus long-term gains;
// `nii` is the investment income NIIT applies to. `over65` is how many filers are 65 or older.
export function federalTax({ filing = "mfj", over65 = 0, ordinary = 0, ss = 0, ltcg = 0, nii = 0 }) {
  const T = TAX_2026;
  const taxableSS = taxableSocialSecurity(filing, ss, ordinary + ltcg);
  const agi = ordinary + ltcg + taxableSS;
  const excess = Math.max(0, agi - T.senior.start[filing]);
  const senior = over65 * Math.max(0, T.senior.amount - T.senior.rate * excess);
  const deduction = T.standard[filing] + over65 * T.extra65[filing] + senior;
  const ordIncome = ordinary + taxableSS;
  const ordTaxable = Math.max(0, ordIncome - deduction);
  const ltcgTaxable = Math.max(0, ltcg - Math.max(0, deduction - ordIncome));
  const [zeroTop, fifteenTop] = T.ltcg[filing];
  const at0 = Math.max(0, Math.min(ltcgTaxable, zeroTop - ordTaxable));
  const at15 = Math.max(0, Math.min(ltcgTaxable - at0, fifteenTop - Math.max(ordTaxable, zeroTop)));
  const at20 = ltcgTaxable - at0 - at15;
  const niit = T.niit.rate * Math.min(Math.max(0, nii), Math.max(0, agi - T.niit.start[filing]));
  const tax = bracketTax(ordTaxable, T.brackets[filing]) + 0.15 * at15 + 0.20 * at20 + niit;
  return { tax, taxableSS, agi, deduction, ordTaxable, ltcgTaxable, niit };
}


// Inputs (money a year, in today's dollars): filing "mfj"|"single", state, age, spouseAge,
// you / spouse: { receiving, ss, startAge } (Social Security), pension, ira, roth, brokerage, basis (blank = 60%), bank,
// rental: { value, rent, share }, business: { value, income, share } (share = the household's part, 0 to 1),
// spending, charity, qcd (bool), style or rate. `first` forces one withdrawal order; otherwise every order is run.
export function normalize(input) {
  const n = (x) => (Number.isFinite(+x) && +x > 0 ? +x : 0);
  const share = (x) => (x == null || x === "" ? 1 : Math.min(1, n(x)));
  const brokerage = n(input.brokerage);
  const basis = input.basis == null || input.basis === "" ? brokerage * 0.6 : Math.min(n(input.basis), brokerage);
  const filing = input.filing === "single" ? "single" : "mfj";
  const age = Math.round(n(input.age)), spouseAge = filing === "mfj" ? Math.round(n(input.spouseAge)) : 0;
  const person = (x = {}, nowAge) => ({ ss: n(x.ss), startAge: x.receiving ? nowAge : Math.max(nowAge, Math.round(n(x.startAge)) || nowAge) });
  const state = String(input.state || "").toUpperCase();
  const r = input.rental || {}, b = input.business || {};
  return {
    filing, state, communityProperty: COMMUNITY_PROPERTY.has(state), age, spouseAge,
    you: person(input.you, age), spouse: filing === "mfj" ? person(input.spouse, spouseAge) : { ss: 0, startAge: 0 },
    pension: n(input.pension), ira: n(input.ira), roth: n(input.roth), brokerage, basis, bank: n(input.bank),
    rental: { value: n(r.value), rent: n(r.rent), share: share(r.share) },
    business: { value: n(b.value), income: n(b.income), share: share(b.share) },
    spending: n(input.spending), charity: n(input.charity), qcd: !!input.qcd,
    rate: input.rate != null ? +input.rate : STYLES[input.style] ?? STYLES.balanced,
    first: ORDERS.includes(input.first) ? input.first : null,
  };
}

// Year i's flows (i = 1 is next year): spending, charity and Social Security raised for inflation; Social Security
// only for whoever has started. Rent and business income are the household's share.
export function flowsFor(p, i) {
  const up = (1 + INFLATION) ** i, age = p.age + i, spouseAge = p.spouseAge ? p.spouseAge + i : 0;
  const youSS = age >= p.you.startAge ? p.you.ss * up : 0;
  const spouseSS = spouseAge && spouseAge >= p.spouse.startAge ? p.spouse.ss * up : 0;
  return { age, spouseAge, spending: p.spending * up, charity: p.charity * up, ss: youSS + spouseSS,
    rent: p.rental.rent * p.rental.share, business: p.business.income * p.business.share };
}

// One year, from start-of-year balances. Growth is on the start balance; withdrawals and surplus settle at year-end.
// RMD uses the start-of-year (prior year-end) IRA balance. `order`: "brokerage", "ira" or "proportional" (both at once,
// in proportion to what each holds); then the bank, then the Roth.
export function stepYear(p, bal, f, order = "brokerage") {
  const r = p.rate, { age, spouseAge, spending, charity } = f;
  const over65 = (age >= 65 ? 1 : 0) + (p.filing === "mfj" && spouseAge >= 65 ? 1 : 0);
  const avail = {
    brokerage: bal.brokerage * (1 + r - DIVIDEND_YIELD), ira: bal.ira * (1 + r), roth: bal.roth * (1 + r), bank: bal.bank * (1 + BANK_RATE),
  };
  const dividends = bal.brokerage * DIVIDEND_YIELD, interest = bal.bank * BANK_RATE;
  const growth = avail.brokerage - bal.brokerage + dividends + avail.ira - bal.ira + avail.roth - bal.roth + interest;
  const rmd = Math.min(rmdFor(age, bal.ira), avail.ira);
  const qcd = p.qcd && age >= QCD_AGE ? Math.min(charity, TAX_2026.qcdLimit, avail.ira) : 0;
  const forced = Math.max(rmd, qcd);              // QCD counts toward the RMD and always leaves the IRA
  const rmdIncome = forced - qcd;                  // the part of the forced withdrawal that is taxable and spendable
  const charityCash = charity - qcd;
  const income = f.ss + p.pension + f.rent + f.business + dividends + rmdIncome;
  const left = { ...avail, ira: avail.ira - forced };
  const basisRatio = avail.brokerage > 0 ? Math.min(1, bal.basis / avail.brokerage) : 1;

  let tax = 0, draw, gain, unmet, surplus, t, st = 0;
  for (let pass = 0; pass < 12; pass++) {
    let gap = spending + charityCash + tax - income;
    draw = { brokerage: 0, ira: 0, bank: 0, roth: 0 };
    surplus = Math.max(0, -gap);
    if (gap > 0 && order === "proportional") {
      const pool = left.brokerage + left.ira, w = Math.min(gap, pool);
      if (pool > 0) { draw.brokerage = (w * left.brokerage) / pool; draw.ira = (w * left.ira) / pool; gap -= w; }
    }
    const seq = order === "ira" ? ["ira", "brokerage", "bank", "roth"] : ["brokerage", "ira", "bank", "roth"];
    for (const k of seq) { if (gap <= 0) break; const w = Math.min(gap, left[k] - draw[k]); draw[k] += w; gap -= w; }
    unmet = Math.max(0, gap);
    gain = draw.brokerage * (1 - basisRatio);
    const ordinary = p.pension + f.rent + f.business + rmdIncome + draw.ira + interest;
    t = federalTax({ filing: p.filing, over65, ordinary, ss: f.ss, ltcg: dividends + gain, nii: dividends + gain + f.rent + interest });
    st = stateTax({ state: p.state, filing: p.filing, age, spouseAge, ordinary, ltcg: dividends + gain });
    const next = t.tax + st;
    if (Math.abs(next - tax) < 0.5) { tax = next; break; }
    tax = next;
  }
  const taxFederal = t.tax, taxState = st;
  const end = {
    brokerage: left.brokerage - draw.brokerage + surplus,
    basis: bal.basis - draw.brokerage * basisRatio + surplus,
    ira: left.ira - draw.ira, roth: left.roth - draw.roth, bank: left.bank - draw.bank,
  };
  for (const k of Object.keys(end)) if (Math.abs(end[k]) < 0.005) end[k] = 0;
  return { end, tax, taxFederal, taxState, taxDetail: t, rmd, qcd, dividends, interest, gain, draw, surplus, unmet, spending, charity, growth, income };
}

const total = (b) => b.brokerage + b.ira + b.roth + b.bank;
// Accounts after the heirs' income tax on the IRA, plus `other` (the household's share of a rental and a business).
export const heirsAfterTax = (b, other = 0) => b.brokerage + b.bank + b.roth + b.ira * (1 - HEIR_TAX) + other;

// Year by year from next year to age 95 with one withdrawal order. Row 0 is today (no flows). `shortfallAge` is the
// first row whose need the accounts could not cover: the same rows draw the tank, so the two can never disagree.
export function projectOrder(p, order) {
  let bal = { brokerage: p.brokerage, basis: p.basis, ira: p.ira, roth: p.roth, bank: p.bank };
  const property = (i) => p.rental.value * p.rental.share * (1 + PROPERTY_GROWTH) ** i + p.business.value * p.business.share;
  const zero = { returns: 0, ss: 0, pension: 0, rent: 0, business: 0, spending: 0, charity: 0, taxes: 0, taxesFederal: 0, taxesState: 0 };
  const rows = [{ year: 0, age: p.age, spouseAge: p.spouseAge, balances: { ...bal }, total: total(bal), property: property(0),
    heirs: heirsAfterTax(bal, property(0)), cum: { ...zero }, unmet: 0 }];
  let cum = { ...zero }, shortfallAge = null;
  for (let i = 1; p.age + i <= Math.max(END_AGE, p.age + 1); i++) {
    const f = flowsFor(p, i);
    const y = stepYear(p, bal, f, order);
    bal = y.end;
    cum = { returns: cum.returns + y.growth, ss: cum.ss + f.ss, pension: cum.pension + p.pension, rent: cum.rent + f.rent,
      business: cum.business + f.business, spending: cum.spending + f.spending - Math.min(y.unmet, f.spending),
      charity: cum.charity + f.charity, taxes: cum.taxes + y.tax,
      taxesFederal: cum.taxesFederal + y.taxFederal, taxesState: cum.taxesState + y.taxState };
    if (y.unmet > 1 && shortfallAge == null) shortfallAge = f.age;
    rows.push({ year: i, age: f.age, spouseAge: f.spouseAge, balances: { ...bal }, total: total(bal), property: property(i),
      heirs: heirsAfterTax(bal, property(i)), cum: { ...cum }, unmet: y.unmet, detail: y });
  }
  const last = rows[rows.length - 1];
  return { order, rows, shortfallAge, lastsPast95: shortfallAge == null, heirs: last.heirs, end: last.balances, taxes: last.cum.taxes };
}

// The better of two runs: one that never runs short beats one that does; if both run short, the later shortfall;
// otherwise the most left to heirs after tax at 95.
export const better = (a, b) => {
  if (a.lastsPast95 !== b.lastsPast95) return a.lastsPast95 ? a : b;
  if (!a.lastsPast95 && a.shortfallAge !== b.shortfallAge) return a.shortfallAge > b.shortfallAge ? a : b;
  return b.heirs > a.heirs + 0.5 ? b : a;
};

// Runs every withdrawal order (or the forced one) and keeps the best; `alternatives` are the others, best first.
export function project(input) {
  const p = normalize(input);
  // Stable sort with a consistent key, so ties keep ORDERS' order (brokerage first, the usual advice).
  const key = (r) => [r.lastsPast95 ? 1 : 0, r.lastsPast95 ? 0 : r.shortfallAge, Math.round(r.heirs)];
  const cmp = (a, b) => { const x = key(a), y = key(b); for (let i = 0; i < 3; i++) if (x[i] !== y[i]) return y[i] - x[i]; return 0; };
  const ranked = (p.first ? [p.first] : ORDERS).map((o) => projectOrder(p, o)).sort(cmp);
  return { ...ranked[0], inputs: p, alternatives: ranked.slice(1) };
}

// Facts for the results' order line and the "where to keep investments" cheat sheet, all from the same projection.
export function cheatSheet(input) {
  const res = project(input), p = res.inputs, end = res.end;
  const out = { iraHeirTax: end.ira * HEIR_TAX, rothEnd: end.roth, gainAvoided: Math.max(0, end.brokerage - end.basis) };
  // Compared with the plain alternative: brokerage first vs IRA first (or, if proportional won, the better of those two).
  const alt = res.alternatives.find((a) => a.order !== "proportional");
  if (alt) out.order = { chosen: res.order, other: alt.order, heirsLess: res.heirs - alt.heirs, taxMore: alt.taxes - res.taxes };
  // Years before RMDs: room left in the 12% bracket next year is the cheap space for Roth conversions.
  out.yearsBeforeRmd = Math.max(0, RMD_AGE - (p.age + 1));
  const next = res.rows[1].detail;
  out.room12 = Math.max(0, TAX_2026.brackets[p.filing][1][0] - next.taxDetail.ordTaxable - next.taxDetail.ltcgTaxable);
  // QCD saving: in the first year with an RMD (else the first QCD year), the same start balances with the gift
  // sent from the IRA vs paid from the bank. Same start, so only the QCD differs.
  if (p.charity > 0) {
    const yes = projectOrder({ ...p, qcd: true }, res.order);
    let i = yes.rows.findIndex((r) => r.detail && r.detail.qcd > 0 && r.detail.rmd > 0);
    if (i < 0) i = yes.rows.findIndex((r) => r.detail && r.detail.qcd > 0);
    if (i > 0) {
      const off = stepYear({ ...p, qcd: false }, yes.rows[i - 1].balances, flowsFor(p, i), res.order);
      out.qcdSaving = Math.max(0, off.tax - yes.rows[i].detail.tax); out.qcdAge = yes.rows[i].age;
    } else { out.qcdSaving = 0; out.qcdAge = null; }
  }
  return out;
}
