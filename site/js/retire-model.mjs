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
export const RATE_MAX = 0.12;       // a custom average return runs from 0% to 12% a year
export const GEORGIA_EARNED_EXCLUSION = 5_000;   // Georgia: up to this much earned income, per person, joins the retirement exclusion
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
export function stateTax({ state, filing = "mfj", age = 0, spouseAge = 0, ordinary = 0, ltcg = 0, earned = 0 }) {
  if (state !== "GA") return 0;
  const G = GEORGIA_2026;
  const income = ordinary + ltcg;
  // `earned` (pay) is inside `ordinary`: it is not retirement income, so only up to $5,000 a person of it can be excluded.
  const eligible = Math.max(0, income - earned) + Math.min(earned, GEORGIA_EARNED_EXCLUSION * (filing === "mfj" ? 2 : 1));
  const exclusion = Math.min(eligible, gaExclusionFor(age) + (filing === "mfj" ? gaExclusionFor(spouseAge) : 0));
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

export const MORTGAGE_RATE = 0.06;   // assumed when the rate isn't given
export const END_AGES = [90, 95, 100];

// Month-by-month payoff for one mortgage: per year, what was paid, the interest in it, and the balance left.
export function mortgageSchedule(balance, monthly, rate = MORTGAGE_RATE, years = 60) {
  const out = [{ paid: 0, interest: 0, balance }];
  let b = balance;
  for (let y = 1; y <= years; y++) {
    let paid = 0, interest = 0;
    for (let m = 0; m < 12 && b > 0.005; m++) {
      const i = (b * rate) / 12, pay = Math.min(monthly, b + i);
      interest += i; paid += pay; b = b + i - pay;
    }
    out.push({ paid, interest, balance: Math.max(0, b) });
  }
  return out;
}

// Inputs (money a year, in today's dollars): filing "mfj"|"single", state, age, spouseAge, endAge (90 | 95 | 100),
// you / spouse: { receiving, ss, startAge } (Social Security), { pay, stopAge } (work: pay a year in today's dollars until that age; blank = retired), pension, ira, roth, brokerage, basis (blank = 60%), bank,
// properties: [{ type, value, rent, share, mortgage: { balance, payment (a month), rate } }] (rent after costs, before the
// mortgage, for the whole property; share = the household's part, 0 to 1), business: { value, income, share },
// spending (not counting income tax), charity, qcd (bool; the main plan pays charity from the bank), style or rate.
// `first` forces one withdrawal order; otherwise every order is run. A single plan has no spouse amounts at all.
export function normalize(input) {
  const n = (x) => (Number.isFinite(+x) && +x > 0 ? +x : 0);
  const share = (x) => (x == null || x === "" ? 1 : Math.min(1, n(x)));
  const brokerage = n(input.brokerage);
  const basis = input.basis == null || input.basis === "" ? brokerage * 0.6 : Math.min(n(input.basis), brokerage);
  const filing = input.filing === "single" ? "single" : "mfj";
  const age = Math.round(n(input.age)), spouseAge = filing === "mfj" ? Math.round(n(input.spouseAge)) : 0;
  const person = (x = {}, nowAge) => ({ ss: n(x.ss), startAge: x.receiving ? nowAge : Math.max(nowAge, Math.round(n(x.startAge)) || nowAge),
    pay: n(x.pay), stopAge: Math.round(n(x.stopAge)) });
  const state = String(input.state || "").toUpperCase();
  const custom = input.rate != null && input.rate !== "" && Number.isFinite(+input.rate);   // a set rate beats a style, kept within 0 to 12%
  const b = input.business || {};
  const props = (input.properties || (input.rental ? [input.rental] : [])).map((x) => {
    const m = x.mortgage || {}, bal = n(m.balance), pay = n(m.payment), rate = m.rate == null || m.rate === "" ? MORTGAGE_RATE : n(m.rate);
    return { type: x.type === "commercial" ? "commercial" : "home", value: n(x.value), rent: n(x.rent), share: share(x.share),
      mortgage: { balance: bal, payment: pay, rate, schedule: bal > 0 && pay > 0 ? mortgageSchedule(bal, pay, rate) : null } };
  }).filter((x) => x.value > 0 || x.rent > 0 || x.mortgage.balance > 0);
  return {
    filing, state, communityProperty: COMMUNITY_PROPERTY.has(state), age, spouseAge,
    endAge: END_AGES.includes(+input.endAge) ? +input.endAge : END_AGE,
    you: person(input.you, age), spouse: filing === "mfj" ? person(input.spouse, spouseAge) : { ss: 0, startAge: 0, pay: 0, stopAge: 0 },
    pension: n(input.pension), ira: n(input.ira), roth: n(input.roth), brokerage, basis, bank: n(input.bank),
    properties: props,
    business: { value: n(b.value), income: n(b.income), share: share(b.share) },
    spending: n(input.spending), charity: n(input.charity), qcd: !!input.qcd,
    rate: custom ? Math.min(RATE_MAX, Math.max(0, +input.rate)) : STYLES[input.style] ?? STYLES.balanced,
    style: !custom && STYLES[input.style] != null ? input.style : null,
    first: ORDERS.includes(input.first) ? input.first : null,
  };
}

// Year i of a property (household share): rent in, mortgage paid, interest (deductible against that rent), balance left.
const propertyYear = (x, i) => {
  const s = x.mortgage.schedule?.[i];
  const paid = s ? s.paid : 0, interest = s ? s.interest : 0, balance = x.mortgage.schedule ? (x.mortgage.schedule[i]?.balance ?? 0) : x.mortgage.balance;
  return { rent: x.rent * x.share, mortgage: paid * x.share, taxableRent: Math.max(0, x.rent - interest) * x.share,
    value: x.value * x.share * (1 + PROPERTY_GROWTH) ** i, owed: balance * x.share };
};

// Year i's flows (i = 1 is next year): spending, charity and Social Security raised for inflation; Social Security
// only for whoever has started. Rent, mortgage and business income are the household's share.
export function flowsFor(p, i) {
  const up = (1 + INFLATION) ** i, age = p.age + i, spouseAge = p.spouseAge ? p.spouseAge + i : 0;
  const youSS = age >= p.you.startAge ? p.you.ss * up : 0;
  const spouseSS = spouseAge && spouseAge >= p.spouse.startAge ? p.spouse.ss * up : 0;
  // Pay (today's dollars, raised for inflation) runs through the year each person reaches their stop age.
  const youPay = p.you.pay > 0 && age <= p.you.stopAge ? p.you.pay * up : 0;
  const spousePay = spouseAge && p.spouse.pay > 0 && spouseAge <= p.spouse.stopAge ? p.spouse.pay * up : 0;
  const props = p.properties.map((x) => propertyYear(x, i));
  const sum = (k) => props.reduce((a, x) => a + x[k], 0);
  return { age, spouseAge, spending: p.spending * up, charity: p.charity * up, ss: youSS + spouseSS, youSS, spouseSS,
    earned: youPay + spousePay, youPay, spousePay,
    rent: sum("rent"), taxableRent: sum("taxableRent"), mortgage: sum("mortgage"), business: p.business.income * p.business.share };
}

// One year, from start-of-year balances. Growth is on the start balance; withdrawals and surplus settle at year-end.
// RMD uses the start-of-year (prior year-end) IRA balance. `order`: "brokerage", "ira" or "proportional" (both at once,
// in proportion to what each holds); then the bank, then the Roth. Need = spending + charity (not sent by QCD) + mortgage + tax.
export function stepYear(p, bal, f, order = "brokerage") {
  const r = p.rate, { age, spouseAge, spending, charity } = f;
  const mortgage = f.mortgage || 0, taxableRent = f.taxableRent ?? f.rent, earned = f.earned || 0;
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
  const income = f.ss + p.pension + f.rent + f.business + earned + dividends + rmdIncome;
  const left = { ...avail, ira: avail.ira - forced };
  const basisRatio = avail.brokerage > 0 ? Math.min(1, bal.basis / avail.brokerage) : 1;

  let tax = 0, draw, gain, unmet, surplus, t, st = 0, taxArgs;
  for (let pass = 0; pass < 12; pass++) {
    let gap = spending + charityCash + mortgage + tax - income;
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
    taxArgs = { filing: p.filing, state: p.state, over65, age, spouseAge, ordinary: p.pension + taxableRent + f.business + earned + rmdIncome + draw.ira + interest, earned,
      ss: f.ss, ltcg: dividends + gain, nii: dividends + gain + taxableRent + interest };
    const next = totalTax(taxArgs);
    t = next.fed; st = next.state;
    if (Math.abs(next.total - tax) < 0.5) { tax = next.total; break; }
    tax = next.total;
  }
  const end = {
    brokerage: left.brokerage - draw.brokerage + surplus,
    basis: bal.basis - draw.brokerage * basisRatio + surplus,
    ira: left.ira - draw.ira, roth: left.roth - draw.roth, bank: left.bank - draw.bank,
  };
  for (const k of Object.keys(end)) if (Math.abs(end[k]) < 0.005) end[k] = 0;
  return { end, tax, taxFederal: t.tax, taxState: st, taxDetail: t, taxArgs, rmd, qcd, rmdIncome, earned, dividends, interest, gain, draw, surplus, unmet,
    spending, charity, charityCash, mortgage, growth, income };
}

// Federal plus state tax for one year's income.
export function totalTax(a) {
  const fed = federalTax(a), state = stateTax(a);
  return { fed, state, total: fed.tax + state };
}

const total = (b) => b.brokerage + b.ira + b.roth + b.bank;
// Accounts after the heirs' income tax on the IRA, plus `other` (properties at the share owned less mortgages, and the business).
export const heirsAfterTax = (b, other = 0) => b.brokerage + b.bank + b.roth + b.ira * (1 - HEIR_TAX) + other;

// What heirs get, line by line, at a row; the lines add up to row.heirs.
export function heirsBreakdown(row) {
  const b = row.balances;
  const lines = { brokerage: b.brokerage, bank: b.bank, roth: b.roth, iraAfterTax: b.ira * (1 - HEIR_TAX), iraTax: b.ira * HEIR_TAX,
    property: row.propertyNet, business: row.businessValue };
  lines.total = lines.brokerage + lines.bank + lines.roth + lines.iraAfterTax + lines.property + lines.business;
  return lines;
}

// Year by year from next year to the plan's end age with one withdrawal order. Row 0 is today (no flows). `shortfallAge`
// is the first row whose need the accounts could not cover: the same rows draw the tank, so the two can never disagree.
export function projectOrder(p, order) {
  let bal = { brokerage: p.brokerage, basis: p.basis, ira: p.ira, roth: p.roth, bank: p.bank };
  const others = (i) => {
    const props = p.properties.map((x) => propertyYear(x, i));
    return { propertyNet: props.reduce((a, x) => a + x.value - x.owed, 0), mortgageLeft: props.reduce((a, x) => a + x.owed, 0),
      businessValue: p.business.value * p.business.share };
  };
  const zero = { returns: 0, earned: 0, ss: 0, pension: 0, rent: 0, business: 0, spending: 0, charity: 0, mortgage: 0, taxes: 0, taxesFederal: 0, taxesState: 0 };
  const o0 = others(0);
  const rows = [{ year: 0, age: p.age, spouseAge: p.spouseAge, balances: { ...bal }, total: total(bal), ...o0,
    heirs: heirsAfterTax(bal, o0.propertyNet + o0.businessValue), cum: { ...zero }, unmet: 0 }];
  let cum = { ...zero }, shortfallAge = null;
  for (let i = 1; p.age + i <= Math.max(p.endAge, p.age + 1); i++) {
    const f = flowsFor(p, i);
    const y = stepYear(p, bal, f, order);
    bal = y.end;
    cum = { returns: cum.returns + y.growth, earned: cum.earned + f.earned, ss: cum.ss + f.ss, pension: cum.pension + p.pension, rent: cum.rent + f.rent,
      business: cum.business + f.business, spending: cum.spending + f.spending - Math.min(y.unmet, f.spending),
      charity: cum.charity + f.charity, mortgage: cum.mortgage + f.mortgage, taxes: cum.taxes + y.tax,
      taxesFederal: cum.taxesFederal + y.taxFederal, taxesState: cum.taxesState + y.taxState };
    if (y.unmet > 1 && shortfallAge == null) shortfallAge = f.age;
    const o = others(i);
    rows.push({ year: i, age: f.age, spouseAge: f.spouseAge, balances: { ...bal }, total: total(bal), ...o,
      heirs: heirsAfterTax(bal, o.propertyNet + o.businessValue), cum: { ...cum }, unmet: y.unmet, flows: f, detail: y });
  }
  const last = rows[rows.length - 1];
  return { order, rows, shortfallAge, lasts: shortfallAge == null, endAge: p.endAge, heirs: last.heirs, end: last.balances, taxes: last.cum.taxes };
}

// The better of two runs: one that never runs short beats one that does; if both run short, the later shortfall;
// otherwise the most left to heirs after tax at the plan's end.
export const better = (a, b) => {
  if (a.lasts !== b.lasts) return a.lasts ? a : b;
  if (!a.lasts && a.shortfallAge !== b.shortfallAge) return a.shortfallAge > b.shortfallAge ? a : b;
  return b.heirs > a.heirs + 0.5 ? b : a;
};

// Runs every withdrawal order (or the forced one) and keeps the best; `alternatives` are the others, best first.
export function project(input) {
  const p = normalize(input);
  // Stable sort with a consistent key, so ties keep ORDERS' order (brokerage first, the usual advice).
  const key = (r) => [r.lasts ? 1 : 0, r.lasts ? 0 : r.shortfallAge, Math.round(r.heirs)];
  const cmp = (a, b) => { const x = key(a), y = key(b); for (let i = 0; i < 3; i++) if (x[i] !== y[i]) return y[i] - x[i]; return 0; };
  const ranked = (p.first ? [p.first] : ORDERS).map((o) => projectOrder(p, o)).sort(cmp);
  return { ...ranked[0], inputs: p, alternatives: ranked.slice(1) };
}

// Next year's monthly paycheck: what can go to the bank account each month after tax and mortgage, and where it comes from.
// fromIncome + fromSavings = spending + charity paid from the bank + mortgage + tax (less anything unmet).
export function paycheck(res) {
  const d = res.rows[1].detail, f = res.rows[1].flows;
  const monthly = Math.max(0, d.spending + d.charityCash - d.unmet) / 12;
  const fromIncome = f.ss + res.inputs.pension + f.rent + f.business + f.earned;
  const fromSavings = d.dividends + d.rmdIncome + d.draw.brokerage + d.draw.ira + d.draw.bank + d.draw.roth - d.surplus;
  return { monthly, fromIncome, fromSavings, tax: d.tax, mortgage: d.mortgage };
}

// Roth conversion room next year: the most that can move from the IRA while ordinary taxable income stays inside the
// 12% bracket, and the extra federal + state tax it costs. Found by search, so taxable Social Security is included.
export function rothRoom(res) {
  const p = res.inputs, a = res.rows[1].detail.taxArgs, top = TAX_2026.brackets[p.filing][1][0];
  const at = (x) => totalTax({ ...a, ordinary: a.ordinary + x });
  const iraLeft = res.rows[1].balances.ira + res.rows[1].detail.draw.ira;   // IRA available next year after its own withdrawals
  if (at(0).fed.ordTaxable >= top || iraLeft <= 0) return { amount: 0, tax: 0, top };
  let lo = 0, hi = Math.max(1, Math.min(iraLeft, 2 * top + 200_000));
  if (at(hi).fed.ordTaxable <= top) lo = hi;
  else for (let k = 0; k < 40; k++) { const mid = (lo + hi) / 2; if (at(mid).fed.ordTaxable <= top) lo = mid; else hi = mid; }
  return { amount: lo, tax: at(lo).total - at(0).total, top };
}

// Guidance facts, all from the same plan. QCD: the same plan run with charity sent from the IRA from 70½, and without;
// the saving is the difference in total tax, per year of giving.
export function cheatSheet(input) {
  const res = project(input), p = res.inputs, end = res.end;
  const out = { iraHeirTax: end.ira * HEIR_TAX, rothEnd: end.roth, gainAvoided: Math.max(0, end.brokerage - end.basis) };
  const alt = res.alternatives.find((a) => a.order !== "proportional");
  if (alt) out.order = { chosen: res.order, other: alt.order, heirsLess: res.heirs - alt.heirs, taxMore: alt.taxes - res.taxes };
  out.yearsBeforeRmd = Math.max(0, RMD_AGE - (p.age + 1));
  out.roth = rothRoom(res);
  out.paycheck = paycheck(res);
  if (p.charity > 0 && p.ira > 0) {
    const yes = projectOrder({ ...p, qcd: true }, res.order), no = projectOrder({ ...p, qcd: false }, res.order);
    const years = yes.rows.filter((r) => r.detail && r.detail.qcd > 0).length;
    out.qcd = { total: Math.max(0, no.taxes - yes.taxes), years, perYear: years ? Math.max(0, no.taxes - yes.taxes) / years : 0 };
  }
  return out;
}
