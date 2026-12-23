// Shared customer wording (docs/ux-acceptance.md): new and touched copy lives here, grouped by meaning, so it changes in one place.
import {money,percent,formatDate} from './ui/format';
const year=(iso?:string)=>iso?.slice(0,4)??'';
const both=(tax:number,fees:number,state=true)=>[fees>=.5&&`${money(fees)} in costs`,tax>=.5&&`${money(tax)} in ${state?'federal and state':'federal'} tax`].filter(Boolean).join(' and ');
const list=(names:string[])=>names.length<3?names.join(' and '):names.slice(0,-1).join(', ')+' and '+names.at(-1);
type Decade={name:string;from?:string;to?:string};
const named=(rows:Decade[])=>rows.filter(r=>r.from&&r.to).map(r=>`${r.name}, ${year(r.from)}–${year(r.to)}`).join('; ');
export const COPY={
 websiteRoth:{
  privacy:'Link privacy',title:'Check a Roth conversion', question:'Fill in the website checker?',
  fields:'Include filing status, income and traditional IRA balance. Review these estimates before calculating.',
  private:'Only the numbers and filing status travel in the link, without names. The page clears them on arrival. Browser history or extensions may still see them.',
  fill:'Open with my figures', blank:'Open a blank checker', cancel:'Cancel',
 },
 investments:{
  title:(annual:boolean)=>annual?'Annualized return':'Period return',
  byClass:'by asset class',compare:'What if we’d invested in an index?',
  wealthBasis:'This comparison tracks total wealth, including cash. It excludes rent saved and forgone pay.',
  gap:(value:number)=>Math.abs(value)<.00005?'0.00':(value>0?'+':'−')+(Math.abs(value)*100).toFixed(2),
  explanation:(symbol:string)=>'Excess IRR is the economic return minus '+symbol+'’s return on the same dated cash flows, in percentage points.',
  basis:'Economic returns include recorded rent saved and subtract forgone pay. Cash without interest history is excluded.',
  partial:'Short holdings show period returns, marked *. A dash means the comparison is unavailable.',
  excess:'Excess IRR',periodGap:'Excess return', accounts:'Account performance',cash:'Bank balances have no interest history.',
  noReturn:'Insufficient history for a return.',missing:'Unavailable',
  balance:'Balance',asset:'Asset class',rate:'Return',holding:'Holding',
  year:'a year', period:'for the period',business:'Business opening value uses cost. Growth may include earlier years.',
 },

 sale:{
  equity:'Equity today',
  proceeds:(day:string|undefined,{proceeds,destination,deposit_date}:NonNullable<import('./family-model').FamilyAsset['sale']>)=>
   `Sold on ${formatDate(day,'day')} for ${money(proceeds)} net. ${destination?`Proceeds went to ${destination}.`:'Destination unknown.'}`+
   (destination&&deposit_date?` A deposit for this amount appears on ${formatDate(deposit_date,'day')}.`:''),
 },
 returns:{
  wealth:'Selected wealth',
  accounts:'Investment accounts and vested shares',
  riskBasis:'Time-weighted returns remove the effect of deposit and withdrawal timing. Account IRRs include it.',
  riskAxis:'Return / year',
  asOf:(date:string)=>`As of ${formatDate(date,'day')}`,
  staleExcluded:(names:string[])=>`Excluded from this return because balances are out of date: ${list(names)}.`,
  opening:(source?:string)=>({
   statement:'Starting value from a statement',snapshot:'Starting value from a balance snapshot',
   rebuilt:'Starting value rebuilt from holdings and prices',estimated:'Estimated starting value',deposit:'From the first deposit'
  } as Record<string,string>)[source??''],
  stopped:(end:string,latest:string,who:string[])=>`Returns stop on ${end}${who.length?` because ${list(who)} ${who.length===1?'has':'have'} no newer balance. Add the latest file to bring them up to date`:''}. Wealth is as of ${latest}.`,
  withheld:(who:string[])=>`No return for this period: ${who.length?list(who):'some accounts'} ${who.length===1?'has':'have'} no reliable balance from when it began. “All” still shows the return since the first deposit.`,
  missing:(gaps:{label:string;between:string[];more:boolean}[])=>`No return yet: money went in or out that the activity does not show (${gaps.map(g=>`${g.label}: ${g.between.join(', ')}${g.more?' and later':''}`).join('; ')}). Download all activity for those dates, with no filter, and add it.`,
  startsLate:(who:{label:string;first:string}[])=>`No return for this period: the activity for ${who.map(a=>`${a.label} starts on ${a.first}`).join('; ')}, but ${who.length===1?'the account is':'these accounts are'} older. Add the earlier activity, or choose Check my numbers in the main menu and enter one old statement balance to see returns from that date.`,
  unknownGain:'Gain, or money not recorded',
  byHand:'No return for this period: entered by hand, with no balance from when it began',
  covers:(from:string,to:string)=>`Return covers ${from} to ${to}`,
 },
 overview:{
  total:'total',
  excludes:(what:string[])=>`Excludes ${what.join(' and ')}.`,
  economic:(irr:number,basis:string,home:boolean,amount:number)=>`Economic return of ${percent(irr)}${basis}, including ${money(amount)} of ${home?'estimated rent saved by living in family homes':'forgone pay counted as money put in'}.`,
  stock:(drop:number,company:string,whose:string,impact:number)=>`A ${drop}% drop in ${company} would reduce ${whose} wealth by ${percent(impact)}.`,
  exposure:(share:number,ticker:string)=>`${percent(share)} in ${ticker}`,
  stockTest:(ticker:string)=>`${ticker} price drop test`,
  remaining:'remaining wealth',
  stockFine:'The price drop test changes the company’s share price alone. Everything else holds its value, before tax.',
  since:'How has your portfolio done since you started tracking it?',
  sinceExample:'Did changing a portfolio help?',
  sinceExampleNote:'An example portfolio, not the household above.',
 },
 roth:{
  events:(now:number,outside:boolean,later:number,year:number)=>`Convert: ${money(now)} tax today, ${outside?'paid from savings':'taken from the conversion'}. Keep: ${money(later)} tax when you withdraw in ${year}.`,
 },
 decision:{
  projection:(asset:string,dest:string,gap:number,amount:string,years:number)=>
   Math.abs(gap)<500?`Keeping ${asset} or switching to ${dest} could end about even in ${years} years`:
   gap<0?`Keeping ${asset} is projected to leave you ${amount} ahead in ${years} years`:
   `Switching from ${asset} to ${dest} could add ${amount} in ${years} years`,
  range:(overlap:boolean)=>overlap?'Projected ranges overlap.':'Projected ranges do not overlap.',
  shortHistory:'Less than 20 years of shared history.',
  history:(first:string,last:string)=>`History used for these estimates spans ${first} to ${last}. Changing funds can change the dates.`,
  check:'Check the assumptions',
  property:(home:boolean)=>home?'The home you’d buy':'The property you’d buy',
  propertyHint:'Starting estimates. Replace them with your figures.',
  taxes:'Your taxes',
  adjust:'Adjust growth, costs and taxes',
  show:'Show results',
  needs:(pay:boolean,price:boolean)=>pay&&price?'Add your filing status, pay and a purchase price.':pay?'Add your filing status and pay.':'Add a purchase price.',
  saleToday:(tax:number,fees:number,state=true)=>both(tax,fees)?`Selling today takes out ${both(tax,fees,state)}.`:'Selling today owes no tax or costs.',
  saleEnd:(when:number,rows:{name:string;tax:number;fees:number}[],state=true)=>rows.length?`Sold in ${when}: ${rows.map(r=>`${r.name}, ${both(r.tax,r.fees,state)}`).join('; ')}.`:'',
  sheltered:'Before any withdrawal tax',
  chart:'Lines show what you hold, less loans. Each drop is a sale, after tax and costs.',
 },
 tax:{
  scope:(name:string)=>`Tax records are available for ${name} only. Select that household to review its taxes.`,
  switchTo:(name:string)=>`Show only ${name}`,
  owner:(who:string)=>`Taxes for ${who}`,
  payHint:'Both of you, before investments. W-2 box 1 is fine. Enter 0 if you have no pay.',
  niitLabel:'3.8% investment tax',
  niitAuto:'Above the income line',
  niitAll:'On every gain',
  niitNone:'Leave out',
  niitToday:(amount:number)=>`The 3.8% investment tax adds ${money(amount)} to today’s sale.`,
 },
 stress:{
  worst:(from:string,h:number)=>`Lowest 10-year return since ${year(from)}, repeated for ${h} years`,
  decades:(rows:Decade[])=>`Lowest decades since the shared start: ${named(rows)}.`,
  decadesFull:(rows:Decade[])=>`In each full history: ${named(rows)}.`,
  longest:(h:number)=>`Lowest 10-year return in each choice’s full history, repeated for ${h} years`,
  stretch:(from?:string,to?:string)=>from&&to?` That stretch ran ${from.slice(0,7)} to ${to.slice(0,7)}.`:'',
  history:(from?:string,to?:string)=>from&&to?` History available: ${year(from)}–${year(to)}.`:'',
  refi:'Test a higher loan rate',
  refiInfo:'Raises the loan rate 2 points in year 5. Use it if your loan resets or you expect to refinance. A fixed-rate loan you keep does not change.',
 },
} as const;
