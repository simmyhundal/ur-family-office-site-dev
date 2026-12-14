// State income tax for a Roth conversion: 50 states + DC, tax year 2026, single and married filing jointly. Data plus pure math, no DOM, no network.
// Used by roth-model.mjs (optional `stateCode` input). Information, not tax advice. Short data notes only; user-facing copy comes later.
//
// HOW THE DATA READS
//  - `from` lists [start, rate]: the rate applies to taxable income above `start` (the table's own way). A first start above 0 means a 0% band below it.
//  - `std` + `ex` are deductions off federal AGI (the state's own standard deduction and the taxpayer's personal exemption; couple amounts for MFJ,
//    no dependents). `exCutoff` is the AGI above which the exemption is lost. `credit` is a flat personal credit taken off the tax (floor 0).
//  - `hoh` (head of household) uses the single column: the source tables do not list it.
//  - `figures` "2025" means the state's 2026 inflation-adjusted amounts were not out, so 2025 amounts are used (see `figuresNote`).
//  - `conversion` is how the state treats Roth conversion income: "exempt" (zeroes the conversion in the math), "partial" (a cap, age or income
//    rule: a note only, not modeled; the model has no age input) or null. `verified` false = secondary source only.
//  - The 2027 comparison in roth-model.mjs reuses these 2026 tables (no 2027 state tables yet).
//
// SIMPLIFICATIONS (all states)
//  - Local taxes are not included: NYC and Yonkers, Maryland county tax (2.25% to 3.3%, mandatory), Indiana county tax, Ohio, Michigan, Kentucky and
//    Pennsylvania city/school taxes, Portland and Oregon transit taxes, Wilmington DE.
//  - Federal AGI is the starting point: other income + gains + the taxed part of the conversion. Social Security, state adjustments, itemized deductions
//    and the 3.8% surtax are not modeled. Capital gains are taxed as ordinary income (AR, MT, ND, NM, SC, VT, WI have gains breaks; WA's gains tax is
//    not modeled).
//  - Credits other than the flat personal credit are not modeled. Phase-outs of deductions at higher income (CT, MD, ME, MN, RI, WI, NY recapture, CT
//    recapture) and Utah's retirement credit are not modeled. Alabama's and Missouri's deduction of federal tax paid, and Oregon's capped federal-tax
//    subtraction (up to about $8,500), are not modeled, so those three states are overstated for some filers.
//  - Retirement exclusions other than the three unconditional exemptions (IL, MS, PA) are notes only.

export const SOURCES = {
  TF: { label: "Tax Foundation, State Individual Income Tax Rates and Brackets, 2026 (rates as of 2026-01-01; published 2026-02-17, updated 2026-02-19)", url: "https://taxfoundation.org/data/all/state/state-income-tax-rates-2026/", date: "2026-02-19" },
  GA: { label: "Georgia HB 463: flat rate 4.99%, retroactive to 2026-01-01 (signed 2026-05-11 per one report; Georgia DOR withholding guide revised June 2026)", url: "https://taxnews.ey.com/news/2026-1249-georgia-law-lowers-individual-personal-income-tax-rate-retroactive-to-january-1-2026", date: "2026-05-11" },
  AR: { label: "Arkansas HB 1001 and SB 1 (special session): top rate 3.7%, retroactive to 2026-01-01; table per Thomson Reuters", url: "https://tax.thomsonreuters.com/news/arkansas-cuts-individual-and-corporate-income-tax-rates/", date: "2026-05-06" },
  UT: { label: "Utah SB 60 (2026 General Session): rate 4.45%, retroactive to 2026-01-01", url: "https://le.utah.gov/Session/2026/bills/enrolled/SB0060.pdf", date: "2026" },
  WV: { label: "West Virginia SB 392: every rate cut 5%, retroactive to 2026-01-01 (signed 2026-03-31)", url: "https://tax.wv.gov/Individuals/Pages/PersonalIncomeTaxReductionBill.aspx", date: "2026-03-31" },
  SC: { label: "South Carolina H.4216: 1.99% up to $30,000, 5.21% above, tax year 2026 (signed 2026-03-30)", url: "https://dor.sc.gov/news/information-about-h-4216", date: "2026-03-30" },
  IL: { label: "Illinois DOR Publication 120 (retirement income; IRA distributions including amounts rolled over to a Roth IRA go on IL-1040 line 5), 35 ILCS 5/203", url: "https://tax.illinois.gov/research/publications/pubs/retirement-income.html", date: "2026-12-14" },
  PA: { label: "Pennsylvania DOR REV-636 and online answers: a traditional-to-Roth conversion by rollover or trustee-to-trustee transfer is not taxable", url: "https://www.revenue.pa.gov/FormsandPublications/FormsforIndividuals/PIT/Documents/rev-636.pdf", date: "2026-12-14" },
  MS: { label: "Miss. Code 27-7-15(4)(ff): amounts converted from a traditional IRA to a Roth IRA are excluded from gross income (no age condition)", url: "https://codes.findlaw.com/ms/title-27-taxation-and-finance/ms-code-sect-27-7-15/", date: "2026-12-14" },
  NY: { label: "NY Tax Dept., information for retired persons ($20,000 pension and annuity exclusion, age 59 1/2, per person)", url: "https://www.tax.ny.gov/pit/file/information_for_seniors.htm", date: "2026-12-14" },
  GAR: { label: "Georgia DOR, retirement income exclusion (62 to 64: $35,000; 65 and over: $65,000)", url: "https://dor.georgia.gov/retirement-income-exclusion", date: "2026-12-14" },
  KY: { label: "Kentucky DOR, pension income exclusion up to $31,110 per taxpayer", url: "https://revenue.ky.gov/Individual/Individual-Income-Tax/", date: "2026-12-14" },
  IA: { label: "Iowa DOR, retirement income tax guidance (IRC 408 IRA distributions qualify)", url: "https://revenue.iowa.gov/retirement-income-tax-guidance", date: "2026-12-14" },
  SEC: { label: "Secondary source, unverified: clearmoneyguide.com, Does Your State Tax Roth Conversions? (50-state 2026 table); check the state's revenue department", url: "https://clearmoneyguide.com/roth-conversion-taxes-by-state/", date: "2026-12-14" },
};

const B = (...f) => { const out = []; for (let i = 0; i < f.length; i += 2) out.push([f[i], f[i + 1]]); return out; };
const FLAT = (r) => B(0, r);
const NONE = { from: [] };
const same = (o) => ({ single: o, mfj: o });
const note = (conversion, text, src, verified) => ({ conversion, note: text, source: src, verified });
const SEC = (text) => note("partial", text, "SEC", false);

const TF = ["TF"];
// code: { name, figures, figuresNote?, sources, single, mfj, credit?, retirement?, note? }
export const STATES = {
  AL: { name: "Alabama", sources: TF,
    single: { std: 3000, ex: 1500, from: B(0, .02, 500, .04, 3000, .05) }, mfj: { std: 8500, ex: 3000, from: B(0, .02, 1000, .04, 6000, .05) },
    retirement: SEC("Retirement-income break is limited (reported: defined-benefit plans; IRAs taxed)."), note: "Federal tax paid is deductible in Alabama; not modeled, so this overstates the tax." },
  AK: { name: "Alaska", sources: TF, ...same(NONE) },
  AZ: { name: "Arizona", sources: TF, single: { std: 8350, from: FLAT(.025) }, mfj: { std: 16700, from: FLAT(.025) }, note: "Standard deduction follows the pre-2025 federal law." },
  AR: { name: "Arkansas", figures: "2026", figuresNote: "2026 rates and table; standard deduction and credit are 2025 amounts.", sources: ["TF", "AR"],
    single: { std: 2470, credit: 29, from: B(0, 0, 5600, .02, 11200, .03, 16000, .034, 26400, .037), alt: { above: 94700, from: B(0, .02, 4700, .037) } },
    mfj: { std: 4940, credit: 58, from: B(0, 0, 5600, .02, 11200, .03, 16000, .034, 26400, .037), alt: { above: 94700, from: B(0, .02, 4700, .037) } },
    retirement: SEC("Up to $6,000 of IRA/pension income excluded after 59 1/2; whether it reaches a conversion is unclear."),
    note: "Above $94,700 taxable the state switches to a two-rate table; the smoothing deduction for $94,701 to $97,600 is skipped." },
  CA: { name: "California", figures: "2025", figuresNote: "2025 brackets, deduction and credit (2026 inflation adjustment not out in the source).", sources: TF,
    single: { std: 5540, credit: 153, from: B(0, .01, 11079, .02, 26264, .04, 41452, .06, 57542, .08, 72724, .093, 371479, .103, 445771, .113, 742953, .123, 1000000, .133) },
    mfj: { std: 11080, credit: 306, from: B(0, .01, 22158, .02, 52528, .04, 82904, .06, 115084, .08, 145448, .093, 742958, .103, 891542, .113, 1000000, .123, 1485906, .133) },
    note: "Taxes conversions like other income. The extra 1% over $1 million (mental health tax) is included in the 13.3% top step." },
  CO: { name: "Colorado", sources: TF, ...{ single: { std: 16100, from: FLAT(.044) }, mfj: { std: 32200, from: FLAT(.044) } },
    retirement: SEC("Pension/annuity subtraction by age (reported $20,000 at 55 to 64, $24,000 at 65 and over)."), note: "Starts from federal taxable income, so the federal standard deduction is used." },
  CT: { name: "Connecticut", sources: TF,
    single: { from: B(0, .02, 10000, .045, 50000, .055, 100000, .06, 200000, .065, 250000, .069, 500000, .0699) },
    mfj: { from: B(0, .02, 20000, .045, 100000, .055, 200000, .06, 400000, .065, 500000, .069, 1000000, .0699) },
    retirement: SEC("IRA distribution subtraction that phases out with income (reported); conversion income counts toward the income test."),
    note: "Personal exemption ($15,000 single, $24,000 joint) phases out with income and is left out; the tax-recapture add-on is not modeled." },
  DE: { name: "Delaware", sources: TF,
    single: { std: 3250, credit: 110, from: B(0, 0, 2000, .022, 5000, .039, 10000, .048, 20000, .052, 25000, .0555, 60000, .066) },
    mfj: { std: 6500, credit: 220, from: B(0, 0, 2000, .022, 5000, .039, 10000, .048, 20000, .052, 25000, .0555, 60000, .066) },
    retirement: SEC("Pension exclusion of $12,500 per person at 60 and over (reported)."), note: "Joint filers use the single brackets." },
  DC: { name: "District of Columbia", sources: TF,
    single: { std: 16100, from: B(0, .04, 10000, .06, 40000, .065, 60000, .085, 250000, .0925, 500000, .0975, 1000000, .1075) },
    mfj: { std: 32200, from: B(0, .04, 10000, .06, 40000, .065, 60000, .085, 250000, .0925, 500000, .0975, 1000000, .1075) }, note: "Joint filers use the single brackets." },
  FL: { name: "Florida", sources: TF, ...same(NONE) },
  GA: { name: "Georgia", sources: ["TF", "GA"],
    single: { std: 12000, from: FLAT(.0499) }, mfj: { std: 24000, from: FLAT(.0499) },
    retirement: note("partial", "Retirement exclusion: up to $35,000 at 62 to 64, $65,000 at 65 and over, per person. Whether it covers a conversion is not confirmed on the state's page.", "GAR", false) },
  HI: { name: "Hawaii", sources: TF,
    single: { std: 4400, ex: 1144, from: B(0, .014, 9600, .032, 14400, .055, 19200, .064, 24000, .068, 36000, .072, 48000, .076, 125000, .079, 175000, .0825, 225000, .09, 275000, .10, 325000, .11) },
    mfj: { std: 8800, ex: 2288, from: B(0, .014, 19200, .032, 28800, .055, 38400, .064, 48000, .068, 72000, .072, 96000, .076, 250000, .079, 350000, .0825, 450000, .09, 550000, .10, 650000, .11) },
    retirement: SEC("Employer-funded pension money is exempt, including when rolled into an IRA (reported)."),
    note: "A 13% top bracket and cuts to the 2nd and 3rd brackets were enacted in 2026 (SB 3125) but start in tax year 2027; not included." },
  ID: { name: "Idaho", figures: "2025", figuresNote: "2025 bracket widths (2026 not out); 2026 rate.", sources: TF,
    single: { std: 16100, from: B(0, 0, 4811, .053) }, mfj: { std: 32200, from: B(0, 0, 9622, .053) } },
  IL: { name: "Illinois", sources: TF,
    single: { ex: 2925, exCutoff: 250000, from: FLAT(.0495) }, mfj: { ex: 5850, exCutoff: 500000, from: FLAT(.0495) },
    retirement: note("exempt", "IRA distributions, including amounts converted to a Roth IRA, are subtracted in full.", "IL", true) },
  IN: { name: "Indiana", sources: TF, single: { ex: 1000, from: FLAT(.0295) }, mfj: { ex: 2000, from: FLAT(.0295) }, note: "County income tax (about 0.5% to 3%) is not included." },
  IA: { name: "Iowa", sources: TF, single: { std: 16100, credit: 40, from: FLAT(.038) }, mfj: { std: 32200, credit: 80, from: FLAT(.038) },
    retirement: note("partial", "Retirement income, including IRA distributions, is exempt from age 55 (or disabled). Not applied: the model has no age input. Conversion coverage per a secondary source.", "IA", false) },
  KS: { name: "Kansas", sources: TF,
    single: { std: 3605, ex: 9160, from: B(0, .052, 23000, .0558) }, mfj: { std: 8240, ex: 18320, from: B(0, .052, 46000, .0558) },
    retirement: SEC("Only funds traceable to exempt public pensions (e.g. KPERS) are exempt.") },
  KY: { name: "Kentucky", sources: TF, single: { std: 3360, from: FLAT(.035) }, mfj: { std: 3360, from: FLAT(.035) },
    retirement: note("partial", "Pension and retirement income exclusion up to $31,110 per taxpayer. Whether a conversion counts is not stated on the state's page.", "KY", false),
    note: "Local occupational and school taxes are not included." },
  LA: { name: "Louisiana", sources: TF, single: { std: 12875, from: FLAT(.03) }, mfj: { std: 25750, from: FLAT(.03) },
    retirement: SEC("Retirement income exemption at 65 and over (reported).") },
  ME: { name: "Maine", figures: "2025", figuresNote: "2025 amounts for the items the source marks as not yet updated.", sources: TF,
    single: { std: 8350, ex: 5300, from: B(0, .058, 27399, .0675, 64849, .0715) }, mfj: { std: 16700, ex: 10600, from: B(0, .058, 54849, .0675, 129749, .0715) },
    retirement: SEC("Pension deduction exists but reportedly does not apply to conversions."),
    note: "Standard deduction and exemption phase out at higher income; a 2% surcharge above $1 million (enacted 2026) is not modeled." },
  MD: { name: "Maryland", sources: TF,
    single: { std: 3350, ex: 3200, from: B(0, .02, 1000, .03, 2000, .04, 3000, .0475, 100000, .05, 125000, .0525, 150000, .055, 250000, .0575, 500000, .0625, 1000000, .065) },
    mfj: { std: 6700, ex: 6400, from: B(0, .02, 1000, .03, 2000, .04, 3000, .0475, 150000, .05, 175000, .0525, 225000, .055, 300000, .0575, 600000, .0625, 1200000, .065) },
    retirement: SEC("Age-65 pension exclusion reportedly excludes IRAs."), note: "County tax (2.25% to 3.3%) is not included and is material." },
  MA: { name: "Massachusetts", figures: "2025", figuresNote: "2025 surtax threshold (2026 not out).", sources: TF,
    single: { ex: 4400, from: B(0, .05, 1083150, .09) }, mfj: { ex: 8800, from: B(0, .05, 1083150, .09) },
    retirement: SEC("Only previously taxed traditional-IRA basis is excluded."), note: "Joint filers use the single threshold; 9% includes the 4% surtax." },
  MI: { name: "Michigan", sources: TF, single: { ex: 5900, from: FLAT(.0425) }, mfj: { ex: 11800, from: FLAT(.0425) },
    retirement: SEC("Retirement and pension deduction by birth year and age; complex, not modeled."), note: "City income taxes are not included." },
  MN: { name: "Minnesota", sources: TF,
    single: { std: 15300, from: B(0, .0535, 33310, .068, 109430, .0785, 203150, .0985) }, mfj: { std: 30600, from: B(0, .0535, 48700, .068, 193480, .0785, 337930, .0985) },
    note: "Standard deduction phases out at high income; not modeled." },
  MS: { name: "Mississippi", sources: TF,
    single: { std: 2300, ex: 6000, from: B(0, 0, 10000, .04) }, mfj: { std: 4600, ex: 12000, from: B(0, 0, 10000, .04) },
    retirement: note("exempt", "Amounts converted from a traditional IRA to a Roth IRA are excluded from gross income; no age condition.", "MS", true) },
  MO: { name: "Missouri", sources: TF,
    single: { std: 16100, from: B(0, 0, 1348, .02, 2696, .025, 4044, .03, 5392, .035, 6740, .04, 8088, .045, 9436, .047) },
    mfj: { std: 32200, from: B(0, 0, 1348, .02, 2696, .025, 4044, .03, 5392, .035, 6740, .04, 8088, .045, 9436, .047) },
    retirement: SEC("Private-pension exemption (reported up to $6,000), phased out above an income limit."),
    note: "Joint filers use the single brackets. The federal-tax deduction is not modeled. Kansas City and St. Louis earnings taxes are not included." },
  MT: { name: "Montana", sources: TF, single: { std: 16100, from: B(0, .047, 47500, .0565) }, mfj: { std: 32200, from: B(0, .047, 95000, .0565) },
    retirement: SEC("Age-65 subtraction of about $5,500 (reported).") },
  NE: { name: "Nebraska", sources: TF, single: { std: 8850, credit: 176, from: B(0, .0246, 4130, .0351, 24760, .0455) }, mfj: { std: 17700, credit: 352, from: B(0, .0246, 8250, .0351, 49530, .0455) } },
  NV: { name: "Nevada", sources: TF, ...same(NONE) },
  NH: { name: "New Hampshire", sources: TF, ...same(NONE), note: "No broad income tax." },
  NJ: { name: "New Jersey", sources: TF,
    single: { ex: 1000, from: B(0, .014, 20000, .0175, 35000, .035, 40000, .0553, 75000, .0637, 500000, .0897, 1000000, .1075) },
    mfj: { ex: 2000, from: B(0, .014, 20000, .0175, 50000, .0245, 70000, .035, 80000, .0553, 150000, .0637, 500000, .0897, 1000000, .1075) },
    retirement: SEC("Retirement income exclusion at 62 and over if total income is $150,000 or less (reported); the conversion counts toward that limit.") },
  NM: { name: "New Mexico", sources: TF,
    single: { std: 16100, from: B(0, .015, 5500, .032, 16500, .043, 33500, .047, 66500, .049, 210000, .059) },
    mfj: { std: 32200, from: B(0, .015, 8000, .032, 25000, .043, 50000, .047, 100000, .049, 315000, .059) },
    retirement: SEC("Income-limited exemption up to about $8,000 at 65 and over (reported).") },
  NY: { name: "New York", sources: ["TF", "NY"],
    single: { std: 8000, from: B(0, .039, 8500, .044, 11700, .0515, 13900, .054, 80650, .059, 215400, .0685, 1077550, .0965, 5000000, .103, 25000000, .109) },
    mfj: { std: 16050, from: B(0, .039, 17150, .044, 23600, .0515, 27900, .054, 161550, .059, 323200, .0685, 2155350, .0965, 5000000, .103, 25000000, .109) },
    retirement: note("partial", "Up to $20,000 of pension and annuity income (IRA distributions included) is excluded per person from age 59 1/2. A 1998 state memo treats a conversion like federal tax; unclear whether it can use the exclusion.", "NY", false),
    note: "NYC and Yonkers taxes are not included; the high-income benefit recapture is not modeled." },
  NC: { name: "North Carolina", sources: TF, single: { std: 12750, from: FLAT(.0399) }, mfj: { std: 25500, from: FLAT(.0399) }, retirement: SEC("Only government-plan (Bailey) money is exempt.") },
  ND: { name: "North Dakota", figures: "2025", figuresNote: "2025 bracket widths (2026 not out).", sources: TF,
    single: { std: 16100, from: B(0, 0, 48475, .0195, 244825, .025) }, mfj: { std: 32200, from: B(0, 0, 80975, .0195, 298075, .025) } },
  OH: { name: "Ohio", sources: TF, single: { ex: 2400, exCutoff: 500000, from: B(0, 0, 26050, .0275) }, mfj: { ex: 4800, exCutoff: 500000, from: B(0, 0, 26050, .0275) },
    retirement: SEC("Small retirement income credit (up to $200, income-limited)."),
    note: "Exemption is smaller above $40,000 income (the source gives $2,400). Joint filing credit and city income taxes not modeled." },
  OK: { name: "Oklahoma", sources: TF,
    single: { std: 6350, ex: 1000, from: B(0, 0, 3750, .025, 4900, .035, 7200, .045) }, mfj: { std: 12700, ex: 2000, from: B(0, 0, 7500, .025, 9800, .035, 14400, .045) },
    retirement: SEC("Retirement benefits exclusion of $10,000 per person (reported).") },
  OR: { name: "Oregon", sources: TF,
    single: { std: 2910, credit: 256, from: B(0, .0475, 4550, .0675, 11400, .0875, 125000, .099) }, mfj: { std: 5820, credit: 512, from: B(0, .0475, 9100, .0675, 22800, .0875, 250000, .099) },
    note: "The federal-tax subtraction (up to about $8,500, phased out) is not modeled, so this overstates the tax. Portland and transit taxes not included." },
  PA: { name: "Pennsylvania", sources: TF, ...same({ from: FLAT(.0307) }),
    retirement: note("exempt", "A conversion by rollover or trustee-to-trustee transfer is not taxed. Any tax withheld from the conversion (kept out of the Roth) is taxed at 3.07%.", "PA", true),
    note: "City and school-district earnings taxes are not included." },
  RI: { name: "Rhode Island", sources: TF,
    single: { std: 11200, ex: 5250, from: B(0, .0375, 82050, .0475, 186450, .0599) }, mfj: { std: 22400, ex: 10500, from: B(0, .0375, 82050, .0475, 186450, .0599) },
    note: "Joint filers use the single brackets. Deductions phase out at higher income; not modeled." },
  SC: { name: "South Carolina", sources: ["TF", "SC"],
    single: { std: 8350, from: B(0, .0199, 30000, .0521) }, mfj: { std: 16700, from: B(0, .0199, 30000, .0521) },
    retirement: SEC("Retirement deduction ($3,000 under 65, up to $15,000 at 65 and over, reported)."), note: "Joint filers use the single brackets. 44% capital-gains deduction not modeled." },
  SD: { name: "South Dakota", sources: TF, ...same(NONE) },
  TN: { name: "Tennessee", sources: TF, ...same(NONE) },
  TX: { name: "Texas", sources: TF, ...same(NONE) },
  UT: { name: "Utah", figures: "2026", figuresNote: "2026 rate; the standard-deduction credit amounts are 2025.", sources: ["TF", "UT"],
    single: { from: FLAT(.0445), phaseCredit: { amount: 966, start: 18213, rate: .013 } }, mfj: { from: FLAT(.0445), phaseCredit: { amount: 1932, start: 36426, rate: .013 } },
    retirement: SEC("Retirement credit of $450 per person, phased out with income, for those born before 1953 (reported)."), note: "The standard deduction is a 6% credit that phases out above the AGI start." },
  VT: { name: "Vermont", figures: "2025", figuresNote: "2025 brackets and deductions (2026 inflation adjustment not out).", sources: TF,
    single: { std: 7650, ex: 5300, from: B(0, .0335, 49400, .066, 119700, .076, 249700, .0875) }, mfj: { std: 15300, ex: 10600, from: B(0, .0335, 82500, .066, 199450, .076, 304000, .0875) } },
  VA: { name: "Virginia", sources: TF,
    single: { std: 8750, ex: 930, from: B(0, .02, 3000, .03, 5000, .05, 17000, .0575) }, mfj: { std: 17500, ex: 1860, from: B(0, .02, 3000, .03, 5000, .05, 17000, .0575) },
    retirement: SEC("Age-65 deduction up to $12,000, reduced above an income level (reported)."), note: "Joint filers use the single brackets." },
  WA: { name: "Washington", sources: TF, ...same(NONE),
    note: "No tax on wages or IRA money; the state's gains tax covers capital gains only. A 9.9% tax on income over $1 million starts in tax year 2028 (SB 6346); not modeled." },
  WV: { name: "West Virginia", sources: ["TF", "WV"],
    single: { ex: 2000, from: B(0, .0211, 10000, .0281, 25000, .0316, 40000, .0422, 60000, .0458) }, mfj: { ex: 4000, from: B(0, .0211, 10000, .0281, 25000, .0316, 40000, .0422, 60000, .0458) },
    retirement: SEC("Age-65 or disabled modification up to $8,000 (reported)."), note: "Joint filers use the single brackets." },
  WI: { name: "Wisconsin", sources: TF,
    single: { std: 13960, ex: 700, from: B(0, .035, 15110, .044, 51950, .053, 332720, .0765) }, mfj: { std: 25840, ex: 1400, from: B(0, .035, 20150, .044, 69260, .053, 443630, .0765) },
    retirement: SEC("Retirement income subtraction (reported up to $24,000 at 67 and over)."), note: "Standard deduction phases out at higher income; not modeled." },
  WY: { name: "Wyoming", sources: TF, ...same(NONE) },
};
for (const s of Object.values(STATES)) { s.figures ||= "2026"; s.retirement ||= null; }

export const STATE_LIST = Object.entries(STATES).map(([code, s]) => ({ code, name: s.name })).sort((a, b) => a.name.localeCompare(b.name));
/** Filing statuses the state tables list; head of household falls back to single. */
const col = (code, status) => { const s = STATES[code]; return s ? (status === "mfj" ? s.mfj : s.single) : null; };
/** "none" (no income tax on this money), "flat" (one rate) or "graduated". */
export function stateKind(code) {
  const c = col(code, "single"); if (!c) return null;
  const rates = new Set(c.from.map((b) => b[1]).filter((r) => r > 0));
  return rates.size === 0 ? "none" : rates.size === 1 ? "flat" : "graduated";
}

const bracketTax = (from, ti) => {
  let tax = 0;
  for (let i = 0; i < from.length; i++) { const lo = from[i][0], hi = i + 1 < from.length ? from[i + 1][0] : Infinity; if (ti > lo) tax += (Math.min(ti, hi) - lo) * from[i][1]; }
  return tax;
};
/** State tax on `taxableIncome` (after the state's deductions), from the brackets only: no credits. 0 for an unknown state. */
export function stateTax(code, status, taxableIncome) {
  const c = col(code, status), ti = Math.max(0, taxableIncome || 0);
  if (!c || !c.from.length) return 0;
  return bracketTax(c.alt && ti > c.alt.above ? c.alt.from : c.from, ti);
}
/** The state's own deduction (standard deduction plus the taxpayer's exemption) at a federal AGI. */
export function stateDeduction(code, status, agi) {
  const c = col(code, status); if (!c) return 0;
  return (c.std || 0) + (c.ex && !(c.exCutoff && agi > c.exCutoff) ? c.ex : 0);
}
/** State tax from federal AGI: the state's deduction, the brackets, then the flat personal credit (floor 0). */
export function stateTaxOnAgi(code, status, agi) {
  const c = col(code, status); if (!c || !c.from.length) return 0;
  const a = Math.max(0, agi || 0);
  let tax = stateTax(code, status, a - stateDeduction(code, status, a)) - (c.credit || 0);
  if (c.phaseCredit) { const p = c.phaseCredit; tax -= Math.max(0, p.amount - p.rate * Math.max(0, a - p.start)); }
  return Math.max(0, tax);
}
/** The extra state tax from converting: tax at AGI = other + gains + taxed part, less tax without it. Where the state exempts conversions the extra is 0. */
export function stateConversionTax({ code, status, other = 0, gains = 0, taxed = 0 }) {
  const s = STATES[code]; if (!s) return null;
  const exempt = s.retirement?.conversion === "exempt", base = Math.max(0, other) + Math.max(0, gains), add = exempt ? 0 : Math.max(0, taxed);
  const without = stateTaxOnAgi(code, status, base), withC = stateTaxOnAgi(code, status, base + add);
  return { code, name: s.name, kind: stateKind(code), exempt, without, with: withC, extra: Math.max(0, withC - without), figures: s.figures, note: s.note || "", retirement: s.retirement };
}
