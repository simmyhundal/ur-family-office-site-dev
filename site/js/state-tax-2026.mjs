// State income tax for a Roth conversion: 50 states + DC, tax year 2026, single and married filing jointly. Data plus pure math, no DOM, no network.
// Used by roth-model.mjs (optional `stateCode` input). Information, not tax advice. Short data notes only; user-facing copy comes later.
//
// CHECKED 2026-12-14 (issue 828): states whose `sources` is not just "TF" were checked against the state's own forms, rules or bill text (see SOURCES).
// States still on "TF" only (Tax Foundation 2026 table, itself from state sources) were spot-checked on top rate and deductions, not line by line.
// Still on 2025 figures because the state had not published 2026 ones: ID, VT.

// HOW THE DATA READS
//  - `stdPhase` {start, span}: the standard deduction shrinks by std x (AGI - start) / span (SC's SCIAD). `alt.adjTo`: Arkansas's $10 per $100 smoothing deduction.
//  - `stdSteps` {from, width, drop, min}: Alabama's chart (the deduction falls by `drop` per `width` of AGI above `from`, to `min`).
//  - `from` lists [start, rate]: the rate applies to taxable income above `start` (the table's own way). A first start above 0 means a 0% band below it.
//  - `std` + `ex` are deductions off federal AGI (the state's own standard deduction and the taxpayer's personal exemption; couple amounts for MFJ,
//    no dependents). `exCutoff` is the AGI above which the exemption is lost. `credit` is a flat personal credit taken off the tax (floor 0).
//  - `hoh` (head of household) and `mfs` (married filing separately) use the single column: the source tables do not list them.
//  - `figures` "2025" means the state's 2026 inflation-adjusted amounts were not out, so 2025 amounts are used (see `figuresNote`).
//  - `conversion` is how the state treats Roth conversion income: "exempt" (zeroes the conversion in the math), "partial" (a cap, age or income
//    rule: a note only, not modeled; the model has no age input), "taxed" (the state's own text says its retirement breaks do not reach a conversion;
//    taxed in the math like null) or null. `verified` true = the note's statements were checked against the state's own text (that includes "the page
//    does not say"); false = secondary source only or an older state document.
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
  GA: { label: "Georgia DOR, Important Tax Updates: flat rate 4.99% and 2026 standard deduction $15,000 single / $30,000 married filing jointly (HB 463, signed 2026-05-11, retroactive to 2026-01-01); checked 2026-12-14", url: "https://dor.georgia.gov/taxes/important-tax-updates", date: "2026-12-14" },
  AR: { label: "Arkansas Act 1 of the First Extraordinary Session 2026 (HB 1001), approved 2026-05-06: tables for tax years from 2026-01-01 (top rate 3.7%; second table above $94,700; $94,701 to $97,600 bracket adjustment)", url: "https://www.arkleg.state.ar.us/Home/FTPDocument?path=%2FACTS%2F2026S1%2FPublic%2FACT1.pdf", date: "2026-05-06" },
  ARD: { label: "Arkansas DFA Withholding Tax Formula Method effective 2026-01-01: standard deduction $2,470 and personal credit $29 (the 2026 return form is not out; these are the 2026 withholding amounts)", url: "https://www.dfa.arkansas.gov/wp-content/uploads/whformula_2026.pdf", date: "2026-01-01" },
  UT: { label: "Utah SB 60 (2026 General Session), enrolled: 4.45% (Utah Code 59-10-104), retrospective to tax years beginning on or after 2026-01-01, effective 2026-05-06", url: "https://le.utah.gov/Session/2026/bills/enrolled/SB0060.pdf", date: "2026-05-06" },
  UTC: { label: "Utah Code 59-10-1018 (as of 2026-05-06): taxpayer credit is 6% of the federal standard deduction, phased out at 1.3 cents per dollar above an indexed threshold; the $18,213 / $36,426 thresholds are from the 2025 TC-40 (2026 form not out)", url: "https://le.utah.gov/xcode/Title59/Chapter10/C59-10-S1018_2026050620260506.html", date: "2026-05-06" },
  WV: { label: "West Virginia Tax Dept., SB 392 rate table (every rate cut 5%, W. Va. Code 11-21-4j, retroactive to 2026-01-01, signed 2026-03-31); matches the file; checked 2026-12-14", url: "https://tax.wv.gov/Individuals/Pages/PersonalIncomeTaxReductionBill.aspx", date: "2026-12-14" },
  SC: { label: "South Carolina DOR Information Letter 26-20 (Act 110 of 2026, H.4216, signed 2026-03-30): brackets 1.99% below $30,000 and (5.21% x income) - $966 above; new SCIAD deduction in place of the federal standard deduction, phased out by AGI", url: "https://dor.sc.gov/sites/dor/files/policies/IL26-20.pdf", date: "2026-03-30" },
  CA: { label: "California FTB Tax News, October 2026 (2026 indexing): Schedules X and Y, standard deduction $5,900 / $11,800, exemption credit $158 / $316; the 1% mental health tax above $1,000,000 is added to the brackets", url: "https://www.ftb.ca.gov/about-ftb/newsroom/tax-news/2026/10.html", date: "2026-10-01" },
  MA: { label: "Mass.gov DOR, Tax Rates (5%; 4% surtax over $1,107,750 for tax year 2026) and Personal Income Tax Exemptions ($4,400 single, $8,800 joint)", url: "https://www.mass.gov/info-details/massachusetts-tax-rates", date: "2026-12-14" },
  ME: { label: "Maine Revised Statutes Title 36 section 5124-C (2026 standard deduction $15,700 / $31,400, phased out by income); brackets and $5,300 exemption per Maine Revenue Services' 2026 rate schedule as reported by Thomson Reuters Checkpoint; 2% surcharge over $1 million per LD 2212 (retroactive to 2026-01-01)", url: "https://legislature.maine.gov/statutes/36/title36sec5124-C.html", date: "2026-12-14" },
  ND: { label: "North Dakota Form ND-1ES 2026 (SFN 28709), 2026 Forms ND-1 and ND-EZ Tax Rate Schedules", url: "https://www.tax.nd.gov/sites/www/files/documents/forms/individual/2025-iit/28709-form-nd-1es-2026.pdf", date: "2025-12-01" },
  IL: { label: "Illinois DOR Publication 120 (retirement income; IRA distributions including amounts rolled over to a Roth IRA go on IL-1040 line 5), 35 ILCS 5/203", url: "https://tax.illinois.gov/research/publications/pubs/retirement-income.html", date: "2026-12-14" },
  PA: { label: "Pennsylvania DOR REV-636 and online answers: a traditional-to-Roth conversion by rollover or trustee-to-trustee transfer is not taxable", url: "https://www.revenue.pa.gov/FormsandPublications/FormsforIndividuals/PIT/Documents/rev-636.pdf", date: "2026-12-14" },
  MS: { label: "Miss. Code 27-7-15(4)(ff): amounts converted from a traditional IRA to a Roth IRA are excluded from gross income (no age condition)", url: "https://codes.findlaw.com/ms/title-27-taxation-and-finance/ms-code-sect-27-7-15/", date: "2026-12-14" },
  AZ: { label: "Arizona DOR, Individual Income Tax Highlights: 2.5% flat rate; 2025 standard deduction $15,750 single / $31,500 joint (it follows the federal amount). The 2026 amounts are not on that page; $16,100 / $32,200 is the 2026 federal amount, reported by one secondary source", url: "https://azdor.gov/forms/individual-income-tax-highlights", date: "2026-12-14" },
  AL: { label: "Alabama DOR, Form 40 standard deduction chart (tax year 2025 booklet; the statute is unchanged): single $3,000 falling $25 per $500 of AL AGI above $25,999 to $2,500 at $35,500; joint $8,500 falling $175 per $500 to $5,000", url: "https://www.revenue.alabama.gov/wp-content/uploads/2026/01/25stddeduction40.pdf", date: "2026-01-01" },
  LA: { label: "Louisiana DOR Revenue Information Bulletin 26-019 (2026-09-28): 2026 standard deduction $12,838 single / $25,676 joint, retirement exemption $12,324; flat 3% (Act 11 of 2024)", url: "https://dam.ldr.la.gov/lawspolicies/RIB%2026-019.pdf", date: "2026-09-28" },
  OR: { label: "Oregon DOR, 2026 Estimated Income Tax Instructions (OR-ESTIMATE): estimated indexed 2026 figures: standard deduction $2,900 single / $5,800 joint, personal exemption credit $260, federal tax subtraction up to $8,750; rate charts S and J", url: "https://www.oregon.gov/dor/forms/FormsPubs/publication-or-estimate_101-026_2026.pdf", date: "2026-12-14" },
  GAR: { label: "Georgia DOR 2025 IT-511 booklet: retirement income exclusion $35,000 (62 to 64) and $65,000 (65 and over) per person; the worksheet counts taxable IRA distributions; Georgia treats conversion taxability the same as the IRS", url: "https://dor.georgia.gov/document/document/2025-it-511-individual-income-tax-booklet/download", date: "2026-12-14" },
  KY: { label: "Kentucky DOR 2025 Schedule P and 740 instructions: pension and IRA income reported on federal 1040 line 4b qualifies up to $31,110 per taxpayer; the 2018 and 2019 instructions listed a traditional-to-Roth conversion as eligible (current wording not confirmed)", url: "https://revenue.ky.gov/Forms/740%20Packet%20Instructions.pdf", date: "2026-12-14" },
  IA: { label: "Iowa DOR, Retirement Income Tax Guidance: \"Roth conversion income\" is listed among qualifying distributions; exclusion from age 55 (or disabled), tax years from 2023", url: "https://revenue.iowa.gov/taxes/tax-guidance/individual-income-tax/retirement-income-tax-guidance", date: "2026-12-14" },
  NY: { label: "NY Tax Dept., TSB-M-98(7)I (Roth IRAs): up to $20,000 of a traditional-to-Roth conversion can use the pension and annuity exclusion if age 59 1/2; the 2025 IT-201 instructions and retiree page restate the $20,000 per-person exclusion", url: "https://www.tax.ny.gov/pdf/memos/income/m98_7i.pdf", date: "2026-12-14" },
  NJ: { label: "NJ Division of Taxation: Retirement Income Exclusions (age 62 or disabled; income limit $150,000) and GIT-1 & 2 (taxable part of a Roth conversion goes on NJ-1040 line 20a)", url: "https://www.nj.gov/treasury/taxation/njit7.shtml", date: "2026-12-14" },
  OK: { label: "Oklahoma Tax Commission, 2026 Form 511 packet: $10,000 per person retirement exclusion (IRA distributions included); conversion income is left out of the federal-AGI limit test", url: "https://oklahoma.gov/content/dam/ok/en/tax/documents/forms/individuals/current/511-Pkt.pdf", date: "2026-12-14" },
  VA: { label: "Virginia Tax, Subtractions and 2026 Form 760 instructions: age deduction up to $12,000, reduced $1 for $1 of adjusted federal AGI above $50,000 single / $75,000 joint (born after 1939)", url: "https://www.tax.virginia.gov/subtractions", date: "2026-12-14" },
  DE: { label: "Delaware Division of Revenue, Personal Income Tax FAQs: $12,500 pension exclusion at 60 and over (eligible retirement income includes IRAs); conversions not addressed", url: "https://revenue.delaware.gov/frequently-asked-questions/personal-income-tax-faqs/", date: "2026-12-14" },
  MD: { label: "Comptroller of Maryland, Pension Exclusion: traditional and Roth IRAs do not qualify; 2026 maximum $40,600, age 65 or disabled", url: "https://www.marylandtaxes.gov/individual/income/filing/pension-exclusion.php", date: "2026-12-14" },
  NC: { label: "NC DOR, Bailey decision page and directives PD-03-1, PD-04-1, PD-14-1: only Bailey plans are exempt; IRAs do not qualify and a Roth rollover from a non-Bailey account is taxed as for federal", url: "https://www.ncdor.gov/taxes-forms/individual-income-tax/filing-topics/bailey-decision-concerning-federal-state-and-local-retirement-benefits", date: "2026-12-14" },
  MA: { label: "Mass.gov DOR, Tax Treatment of Non-Government Pensions and Form 1 instructions (Schedule X line 2 worksheet): the taxable part of a Roth conversion is taxed; only amounts already taxed by Massachusetts escape", url: "https://www.mass.gov/info-details/tax-treatment-of-non-government-pensions-in-massachusetts", date: "2026-12-14" },
  KS: { label: "Kansas DOR, Schedule S and 2025 booklet: the retirement exemption line is for benefits specifically exempt (e.g. KPERS); IRA distributions are listed as ordinary income", url: "https://www.ksrevenue.gov/pdf/schs25.pdf", date: "2026-12-14" },
  MO: { label: "Missouri DOR, Pension FAQs and 2025 Income Tax Reference Guide: private pension and IRA exemption up to $6,000 per taxpayer, reduced $1 for $1 above $25,000 single / $32,000 joint of Missouri AGI", url: "https://dor.mo.gov/faq/taxation/individual/pension.html", date: "2026-12-14" },
  AL: { label: "Alabama DOR, Schedule RS and Reg. 810-3-19-.04: defined-benefit pensions exempt; IRA distributions go on Schedule RS; the first $6,000 of taxable retirement income at 65 and over is exempt (Act 2022-294)", url: "https://www.revenue.alabama.gov/wp-content/uploads/2024/01/23schrsinstr.pdf", date: "2026-12-14" },
  WI: { label: "Wisconsin DOR practitioner Q&A (2025 fall updates) and Pub 106: Roth conversion income can use the retirement income subtraction (up to $24,000 per person) if age 67 or older", url: "https://www.revenue.wi.gov/Pages/TaxPro/2026/TaxPractitonerFall2025QandA.aspx", date: "2026-12-14" },
  MI: { label: "Michigan Treasury FAQ (Roth conversions) and 1099-R code guidance: conversions included in AGI are taxable; the retirement subtraction depends on birth year and age (2026 private-benefit limit $67,610 single / $135,220 joint for those born after 1945)", url: "https://www.michigan.gov/taxes/questions/iit/accordion/roth/are-conversions-from-a-regular-ira-to-a-roth-ira-subject-to-michigan-individual-income-tax-1", date: "2026-12-14" },
  OH: { label: "Ohio Dept. of Taxation, retirement income FAQ: a conversion included in federal AGI is taxable to Ohio; the retirement income credit is for income received on account of retirement (maximum $200)", url: "https://tax.ohio.gov/help-center/faqs/income-retirement-income/income-retirement-income", date: "2026-12-14" },
  CO: { label: "Colorado DOR, Income Tax Topics: Social Security, Pensions and Annuities: subtraction age 55 and over ($20,000 at 55 to 64, $24,000 at 65 and over) for taxable IRA distributions on line 4b; Roth conversions not addressed", url: "https://tax.colorado.gov/income-tax-topics-social-security-pensions-and-annuities", date: "2026-12-14" },
  AR2: { label: "Arkansas DFA 2025 AR1000F instructions: the first $6,000 of a traditional IRA distribution after 59 1/2 is exempt; conversions not addressed", url: "https://www.dfa.arkansas.gov/wp-content/uploads/2025_AR1000F_and_AR1000NR_Instructions.pdf", date: "2026-12-14" },
  UTR: { label: "Utah 2025 TC-40 instructions: retirement credit up to $450 for those born on or before 1952-12-31, phased out by income; conversions not addressed", url: "https://files.tax.utah.gov/tax/forms/current/tc-40inst.pdf", date: "2026-12-14" },
  MT: { label: "Montana DOR, 2025 tax tables and deductions: the pension and IRA exclusion was repealed from 2024; a general age-65 subtraction ($5,660 for 2025) applies to all income", url: "https://revenue.mt.gov/taxes/tax-tables-and-deductions/2025", date: "2026-12-14" },
  SCR: { label: "South Carolina DOR, age 65 and older deduction page: retirement deduction up to $3,000 before 65 and $10,000 at 65 and over, shared with the age-65 deduction under a $15,000 cap; taxable IRA distributions count; conversions not addressed", url: "https://dor.sc.gov/income-tax-age-65-and-older-deduction-general-and-military-retirement-deductions-and-earned-income-offset", date: "2026-12-14" },
  CT: { label: "Connecticut DRS 2025 CT-1040 instructions: subtraction for non-Roth IRA distributions (75% for 2025, 100% from 2026), income-limited; Roth conversions not addressed", url: "https://portal.ct.gov/-/media/drs/forms/2025/income/2025-ct-1040-instructions_1225.pdf", date: "2026-12-14" },
  WVR: { label: "West Virginia Tax Dept., 2022 personal income tax booklet (Schedule M): senior citizen or disabled modification up to $8,000; later booklets not checked", url: "https://tax.wv.gov/Documents/PIT/2022/PersonalIncomeTaxFormsAndInstructions.2022.pdf", date: "2026-12-14" },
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
  AL: { name: "Alabama", sources: ["AL"],
    single: { std: 3000, stdSteps: { from: 26000, width: 500, drop: 25, min: 2500 }, ex: 1500, from: B(0, .02, 500, .04, 3000, .05) }, mfj: { std: 8500, stdSteps: { from: 26000, width: 500, drop: 175, min: 5000 }, ex: 3000, from: B(0, .02, 1000, .04, 6000, .05) },
    retirement: note("partial", "Defined-benefit pensions are exempt, but IRA money is taxed apart from the first $6,000 of taxable retirement income at 65 and over; a conversion is IRA income, so most of it is taxed.", "AL", true), note: "Federal tax paid is deductible in Alabama; not modeled, so this overstates the tax." },
  AK: { name: "Alaska", sources: TF, ...same(NONE) },
  AZ: { name: "Arizona", sources: ["AZ"], single: { std: 16100, from: FLAT(.025) }, mfj: { std: 32200, from: FLAT(.025) }, note: "Standard deduction follows the federal amount; the 2026 figure is not yet on the state page (2025: $15,750 / $31,500)." },
  AR: { name: "Arkansas", figures: "2026", figuresNote: "2026 tables (Act 1 of 2026); the $2,470 deduction and $29 credit are the 2026 withholding amounts (the 2026 return form is not out).", sources: ["AR", "ARD"],
    single: { std: 2470, credit: 29, from: B(0, 0, 5600, .02, 11200, .03, 16000, .034, 26400, .037), alt: { above: 94700, adjTo: 97600, from: B(0, .02, 4700, .037) } },
    mfj: { std: 4940, credit: 58, from: B(0, 0, 5600, .02, 11200, .03, 16000, .034, 26400, .037), alt: { above: 94700, adjTo: 97600, from: B(0, .02, 4700, .037) } },
    retirement: note("partial", "The first $6,000 of a traditional IRA distribution after 59 1/2 is exempt. The instructions do not say whether a conversion counts.", "AR2", true),
    note: "Above $94,700 taxable the state switches to a two-rate table, with a smoothing deduction ($290 falling to $10) from $94,701 to $97,600; both are modeled. Joint filers use the single table; the MFJ deduction and credit are two times the single amounts." },
  CA: { name: "California", sources: ["CA"],
    single: { std: 5900, credit: 158, from: B(0, .01, 11456, .02, 27157, .04, 42861, .06, 59498, .08, 75197, .093, 384109, .103, 460927, .113, 768213, .123, 1000000, .133) },
    mfj: { std: 11800, credit: 316, from: B(0, .01, 22912, .02, 54314, .04, 85722, .06, 118996, .08, 150394, .093, 768218, .103, 921854, .113, 1000000, .123, 1536426, .133) },
    note: "Taxes conversions like other income. The extra 1% over $1 million (mental health tax) is included in the 13.3% top step." },
  CO: { name: "Colorado", sources: TF, ...{ single: { std: 16100, from: FLAT(.044) }, mfj: { std: 32200, from: FLAT(.044) } },
    retirement: note("partial", "Subtraction at 55 and over (up to $20,000 at 55 to 64, $24,000 at 65 and over) for taxable IRA distributions on federal line 4b. The state's page does not address Roth conversions.", "CO", true), note: "Starts from federal taxable income, so the federal standard deduction is used." },
  CT: { name: "Connecticut", sources: TF,
    single: { from: B(0, .02, 10000, .045, 50000, .055, 100000, .06, 200000, .065, 250000, .069, 500000, .0699) },
    mfj: { from: B(0, .02, 20000, .045, 100000, .055, 200000, .06, 400000, .065, 500000, .069, 1000000, .0699) },
    retirement: note("partial", "Subtraction for non-Roth IRA distributions (100% from 2026), limited by income. The instructions do not address Roth conversions.", "CT", true),
    note: "Personal exemption ($15,000 single, $24,000 joint) phases out with income and is left out; the tax-recapture add-on is not modeled." },
  DE: { name: "Delaware", sources: TF,
    single: { std: 3250, credit: 110, from: B(0, 0, 2000, .022, 5000, .039, 10000, .048, 20000, .052, 25000, .0555, 60000, .066) },
    mfj: { std: 6500, credit: 220, from: B(0, 0, 2000, .022, 5000, .039, 10000, .048, 20000, .052, 25000, .0555, 60000, .066) },
    retirement: note("partial", "Pension exclusion of $12,500 per person at 60 and over; eligible retirement income includes IRA money. The FAQ does not address conversions.", "DE", true), note: "Joint filers use the single brackets." },
  DC: { name: "District of Columbia", sources: TF,
    single: { std: 16100, from: B(0, .04, 10000, .06, 40000, .065, 60000, .085, 250000, .0925, 500000, .0975, 1000000, .1075) },
    mfj: { std: 32200, from: B(0, .04, 10000, .06, 40000, .065, 60000, .085, 250000, .0925, 500000, .0975, 1000000, .1075) }, note: "Joint filers use the single brackets." },
  FL: { name: "Florida", sources: TF, ...same(NONE) },
  GA: { name: "Georgia", sources: ["GA"],
    single: { std: 15000, from: FLAT(.0499) }, mfj: { std: 30000, from: FLAT(.0499) },
    retirement: note("partial", "Retirement exclusion: up to $35,000 at 62 to 64, $65,000 at 65 and over, per person. The booklet counts taxable IRA distributions as retirement income and says conversions are taxed as for federal; it does not say a conversion can use the exclusion.", "GAR", true) },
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
    retirement: note("partial", "Retirement income, including IRA distributions and Roth conversion income, is excluded from age 55 (or if disabled). Not applied: the model has no age input.", "IA", true) },
  KS: { name: "Kansas", sources: TF,
    single: { std: 3605, ex: 9160, from: B(0, .052, 23000, .0558) }, mfj: { std: 8240, ex: 18320, from: B(0, .052, 46000, .0558) },
    retirement: note("taxed", "Only benefits specifically exempt (such as KPERS) are subtracted; IRA distributions are taxed, so a conversion is taxed.", "KS", true) },
  KY: { name: "Kentucky", sources: TF, single: { std: 3360, from: FLAT(.035) }, mfj: { std: 3360, from: FLAT(.035) },
    retirement: note("partial", "Pension and IRA income on federal line 4b is excluded up to $31,110 per taxpayer. Older state instructions (2018, 2019) listed a conversion as eligible; the current wording was not confirmed.", "KY", false),
    note: "Local occupational and school taxes are not included." },
  LA: { name: "Louisiana", sources: ["LA"], single: { std: 12838, from: FLAT(.03) }, mfj: { std: 25676, from: FLAT(.03) },
    retirement: note("partial", "Retirement income exemption ($12,324 for 2026) at 65 and over; the bulletin does not say whether it reaches a Roth conversion.", "LA", true) },
  ME: { name: "Maine", sources: ["ME"],
    single: { std: 15700, ex: 5300, from: B(0, .058, 27400, .0675, 64850, .0715) }, mfj: { std: 31400, ex: 10600, from: B(0, .058, 54850, .0675, 129750, .0715) },
    retirement: SEC("Pension deduction exists but reportedly does not apply to conversions."),
    note: "Standard deduction phases out at higher income (statute: from $80,000 single / $160,000 joint before inflation indexing); not modeled. A 2% surcharge above $1 million (LD 2212, retroactive to 2026; joint threshold reported as $1.5 million by one source and $2 million by the fiscal note) is not modeled." },
  MD: { name: "Maryland", sources: TF,
    single: { std: 3350, ex: 3200, from: B(0, .02, 1000, .03, 2000, .04, 3000, .0475, 100000, .05, 125000, .0525, 150000, .055, 250000, .0575, 500000, .0625, 1000000, .065) },
    mfj: { std: 6700, ex: 6400, from: B(0, .02, 1000, .03, 2000, .04, 3000, .0475, 150000, .05, 175000, .0525, 225000, .055, 300000, .0575, 600000, .0625, 1200000, .065) },
    retirement: note("taxed", "The pension exclusion ($40,600 for 2026, age 65 or disabled) does not cover traditional or Roth IRAs, so a conversion is taxed.", "MD", true), note: "County tax (2.25% to 3.3%) is not included and is material." },
  MA: { name: "Massachusetts", sources: ["MA"],
    single: { ex: 4400, from: B(0, .05, 1107750, .09) }, mfj: { ex: 8800, from: B(0, .05, 1107750, .09) },
    retirement: note("taxed", "The taxable part of a Roth conversion is taxed; only amounts Massachusetts already taxed (non-deductible contributions) escape.", "MA", true), note: "Joint filers use the single threshold; 9% includes the 4% surtax." },
  MI: { name: "Michigan", sources: TF, single: { ex: 5900, from: FLAT(.0425) }, mfj: { ex: 11800, from: FLAT(.0425) },
    retirement: note("partial", "A conversion included in AGI is taxed. The retirement subtraction depends on birth year and age and is capped ($67,610 single or $135,220 joint for private benefits, born after 1945); the 1099-R guidance treats a conversion at 59 1/2 or later as a normal distribution.", "MI", true), note: "City income taxes are not included." },
  MN: { name: "Minnesota", sources: TF,
    single: { std: 15300, from: B(0, .0535, 33310, .068, 109430, .0785, 203150, .0985) }, mfj: { std: 30600, from: B(0, .0535, 48700, .068, 193480, .0785, 337930, .0985) },
    note: "Standard deduction phases out at high income; not modeled." },
  MS: { name: "Mississippi", sources: TF,
    single: { std: 2300, ex: 6000, from: B(0, 0, 10000, .04) }, mfj: { std: 4600, ex: 12000, from: B(0, 0, 10000, .04) },
    retirement: note("exempt", "Amounts converted from a traditional IRA to a Roth IRA are excluded from gross income; no age condition.", "MS", true) },
  MO: { name: "Missouri", sources: TF,
    single: { std: 16100, from: B(0, 0, 1348, .02, 2696, .025, 4044, .03, 5392, .035, 6740, .04, 8088, .045, 9436, .047) },
    mfj: { std: 32200, from: B(0, 0, 1348, .02, 2696, .025, 4044, .03, 5392, .035, 6740, .04, 8088, .045, 9436, .047) },
    retirement: note("partial", "Private pension and IRA exemption up to $6,000 per person, reduced dollar for dollar above $25,000 single or $32,000 joint of Missouri AGI; a conversion usually pushes income past that.", "MO", true),
    note: "Joint filers use the single brackets. The federal-tax deduction is not modeled. Kansas City and St. Louis earnings taxes are not included." },
  MT: { name: "Montana", sources: TF, single: { std: 16100, from: B(0, .047, 47500, .0565) }, mfj: { std: 32200, from: B(0, .047, 95000, .0565) },
    retirement: note("taxed", "The pension and IRA exclusion was repealed from 2024. A general age-65 subtraction ($5,660 for 2025) applies to all income, not conversions in particular.", "MT", true) },
  NE: { name: "Nebraska", sources: TF, single: { std: 8850, credit: 176, from: B(0, .0246, 4130, .0351, 24760, .0455) }, mfj: { std: 17700, credit: 352, from: B(0, .0246, 8250, .0351, 49530, .0455) } },
  NV: { name: "Nevada", sources: TF, ...same(NONE) },
  NH: { name: "New Hampshire", sources: TF, ...same(NONE), note: "No broad income tax." },
  NJ: { name: "New Jersey", sources: TF,
    single: { ex: 1000, from: B(0, .014, 20000, .0175, 35000, .035, 40000, .0553, 75000, .0637, 500000, .0897, 1000000, .1075) },
    mfj: { ex: 2000, from: B(0, .014, 20000, .0175, 50000, .0245, 70000, .035, 80000, .0553, 150000, .0637, 500000, .0897, 1000000, .1075) },
    retirement: note("partial", "The retirement income exclusion applies at 62 and over (or disabled) with total income of $150,000 or less. The taxable part of a conversion is reported as IRA income on NJ-1040 line 20a, and it counts toward the income limit.", "NJ", true) },
  NM: { name: "New Mexico", sources: TF,
    single: { std: 16100, from: B(0, .015, 5500, .032, 16500, .043, 33500, .047, 66500, .049, 210000, .059) },
    mfj: { std: 32200, from: B(0, .015, 8000, .032, 25000, .043, 50000, .047, 100000, .049, 315000, .059) },
    retirement: SEC("Income-limited exemption up to about $8,000 at 65 and over (reported).") },
  NY: { name: "New York", sources: ["TF", "NY"],
    single: { std: 8000, from: B(0, .039, 8500, .044, 11700, .0515, 13900, .054, 80650, .059, 215400, .0685, 1077550, .0965, 5000000, .103, 25000000, .109) },
    mfj: { std: 16050, from: B(0, .039, 17150, .044, 23600, .0515, 27900, .054, 161550, .059, 323200, .0685, 2155350, .0965, 5000000, .103, 25000000, .109) },
    retirement: note("partial", "Up to $20,000 per person of pension and annuity income (IRA distributions included) is excluded from age 59 1/2. A 1998 state memo says a conversion can use the exclusion at that age; the memo is old, so the current rule is not confirmed.", "NY", true),
    note: "NYC and Yonkers taxes are not included; the high-income benefit recapture is not modeled." },
  NC: { name: "North Carolina", sources: TF, single: { std: 12750, from: FLAT(.0399) }, mfj: { std: 25500, from: FLAT(.0399) }, retirement: note("taxed", "Only Bailey-plan money is exempt; IRAs do not qualify and a Roth conversion from a non-Bailey account is taxed as for federal.", "NC", true) },
  ND: { name: "North Dakota", sources: ["ND"],
    single: { std: 16100, from: B(0, 0, 49575, .0195, 250400, .025) }, mfj: { std: 32200, from: B(0, 0, 82800, .0195, 304850, .025) },
    note: "Starts from federal taxable income, so the federal standard deduction is used." },
  OH: { name: "Ohio", sources: TF, single: { ex: 2400, exCutoff: 500000, from: B(0, 0, 26050, .0275) }, mfj: { ex: 4800, exCutoff: 500000, from: B(0, 0, 26050, .0275) },
    retirement: note("taxed", "A conversion included in federal AGI is taxed. The small retirement income credit (maximum $200, income-limited) is for income received on account of retirement.", "OH", true),
    note: "Exemption is smaller above $40,000 income (the source gives $2,400). Joint filing credit and city income taxes not modeled." },
  OK: { name: "Oklahoma", sources: TF,
    single: { std: 6350, ex: 1000, from: B(0, 0, 3750, .025, 4900, .035, 7200, .045) }, mfj: { std: 12700, ex: 2000, from: B(0, 0, 7500, .025, 9800, .035, 14400, .045) },
    retirement: note("partial", "$10,000 per person retirement exclusion (IRA distributions included). The 2026 form says conversion income is left out of the AGI limit test.", "OK", true) },
  OR: { name: "Oregon", sources: ["OR"],
    single: { std: 2900, credit: 260, from: B(0, .0475, 4550, .0675, 11400, .0875, 125000, .099) }, mfj: { std: 5800, credit: 520, from: B(0, .0475, 9100, .0675, 22800, .0875, 250000, .099) },
    note: "The federal-tax subtraction (up to $8,750, phased out; 2026 figures are the state's estimates) is not modeled, so this overstates the tax. Portland and transit taxes not included." },
  PA: { name: "Pennsylvania", sources: TF, ...same({ from: FLAT(.0307) }),
    retirement: note("exempt", "A conversion by rollover or trustee-to-trustee transfer is not taxed. Any tax withheld from the conversion (kept out of the Roth) is taxed at 3.07%.", "PA", true),
    note: "City and school-district earnings taxes are not included." },
  RI: { name: "Rhode Island", sources: TF,
    single: { std: 11200, ex: 5250, from: B(0, .0375, 82050, .0475, 186450, .0599) }, mfj: { std: 22400, ex: 10500, from: B(0, .0375, 82050, .0475, 186450, .0599) },
    note: "Joint filers use the single brackets. Deductions phase out at higher income; not modeled." },
  SC: { name: "South Carolina", sources: ["SC"],
    single: { std: 15000, stdPhase: { start: 40000, span: 55000 }, from: B(0, .0199, 30000, .0521) }, mfj: { std: 30000, stdPhase: { start: 80000, span: 110000 }, from: B(0, .0199, 30000, .0521) },
    retirement: note("partial", "Retirement deduction up to $3,000 before 65 and $10,000 at 65 and over, shared with the age-65 deduction under a $15,000 cap; taxable IRA distributions count. The page does not address conversions.", "SCR", true), note: "Joint filers use the single brackets. The new SCIAD deduction shrinks to $0 by $95,000 AGI (single) or $190,000 (joint). 44% capital-gains deduction not modeled." },
  SD: { name: "South Dakota", sources: TF, ...same(NONE) },
  TN: { name: "Tennessee", sources: TF, ...same(NONE) },
  TX: { name: "Texas", sources: TF, ...same(NONE) },
  UT: { name: "Utah", figures: "2026", figuresNote: "2026 rate (SB 60) and 2026 credit amounts (6% of the 2026 federal standard deduction); the phase-out start is the 2025 figure (2026 TC-40 not out).", sources: ["UT", "UTC"],
    single: { from: FLAT(.0445), phaseCredit: { amount: 966, start: 18213, rate: .013 } }, mfj: { from: FLAT(.0445), phaseCredit: { amount: 1932, start: 36426, rate: .013 } },
    retirement: note("partial", "Retirement credit of up to $450, only for those born on or before 1952-12-31, phased out by income; conversions are not addressed.", "UTR", true), note: "The standard deduction is a 6% credit that phases out above the AGI start." },
  VT: { name: "Vermont", figures: "2025", figuresNote: "2025 brackets and deductions (2026 inflation adjustment not out).", sources: TF,
    single: { std: 7650, ex: 5300, from: B(0, .0335, 49400, .066, 119700, .076, 249700, .0875) }, mfj: { std: 15300, ex: 10600, from: B(0, .0335, 82500, .066, 199450, .076, 304000, .0875) } },
  VA: { name: "Virginia", sources: TF,
    single: { std: 8750, ex: 930, from: B(0, .02, 3000, .03, 5000, .05, 17000, .0575) }, mfj: { std: 17500, ex: 1860, from: B(0, .02, 3000, .03, 5000, .05, 17000, .0575) },
    retirement: note("partial", "Age deduction up to $12,000, reduced dollar for dollar by adjusted AGI above $50,000 single or $75,000 joint (a flat $12,000 only for those born in 1939 or earlier), so a conversion usually shrinks it.", "VA", true), note: "Joint filers use the single brackets." },
  WA: { name: "Washington", sources: TF, ...same(NONE),
    note: "No tax on wages or IRA money; the state's gains tax covers capital gains only. A 9.9% tax on income over $1 million starts in tax year 2028 (SB 6346); not modeled." },
  WV: { name: "West Virginia", sources: ["WV"],
    single: { ex: 2000, from: B(0, .0211, 10000, .0281, 25000, .0316, 40000, .0422, 60000, .0458) }, mfj: { ex: 4000, from: B(0, .0211, 10000, .0281, 25000, .0316, 40000, .0422, 60000, .0458) },
    retirement: note("partial", "Senior (65 and over) or disabled modification of up to $8,000 of taxable income; the 2022 state booklet does not say whether it is limited to retirement income or reaches a conversion.", "WVR", false), note: "Joint filers use the single brackets." },
  WI: { name: "Wisconsin", sources: TF,
    single: { std: 13960, ex: 700, from: B(0, .035, 15110, .044, 51950, .053, 332720, .0765) }, mfj: { std: 25840, ex: 1400, from: B(0, .035, 20150, .044, 69260, .053, 443630, .0765) },
    retirement: note("partial", "Retirement income subtraction up to $24,000 per person from age 67; the state says Roth conversion income can qualify. Not applied: the model has no age input.", "WI", true), note: "Standard deduction phases out at higher income; not modeled." },
  WY: { name: "Wyoming", sources: TF, ...same(NONE) },
};
for (const s of Object.values(STATES)) { s.figures ||= "2026"; s.retirement ||= null; }

export const STATE_LIST = Object.entries(STATES).map(([code, s]) => ({ code, name: s.name })).sort((a, b) => a.name.localeCompare(b.name));
/** Filing statuses the state tables list; head of household and married filing separately fall back to single. */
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
  if (c.alt && ti > c.alt.above) {
    // Arkansas: from $94,701 to adjTo the tax comes off by $10 per $100 band left to adjTo ($290 at $94,701, $10 at $97,600)
    const adj = ti <= c.alt.adjTo ? 10 * Math.ceil((c.alt.adjTo + 1 - ti) / 100) : 0;
    return Math.max(0, bracketTax(c.alt.from, ti) - adj);
  }
  return bracketTax(c.from, ti);
}
/** The state's own deduction (standard deduction plus the taxpayer's exemption) at a federal AGI. */
export function stateDeduction(code, status, agi) {
  const c = col(code, status); if (!c) return 0;
  let std = c.std || 0;
  // South Carolina's SCIAD: reduced by std x (AGI - start) / span (at most all of it), the reduction rounded down to $10
  // Alabama: std steps down by `drop` per `width` of AL AGI above `from`, to `min` (the chart's 26,000 row is already one step down)
  if (std && c.stdSteps) { const t = c.stdSteps; if (agi >= t.from) std = Math.max(t.min, std - t.drop * (Math.floor((agi - t.from) / t.width) + 1)); }
  if (std && c.stdPhase) std -= Math.floor(std * Math.min(1, Math.max(0, (agi - c.stdPhase.start) / c.stdPhase.span)) / 10) * 10;
  return std + (c.ex && !(c.exCutoff && agi > c.exCutoff) ? c.ex : 0);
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
