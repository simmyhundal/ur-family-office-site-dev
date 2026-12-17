// Shared customer wording (docs/ux-acceptance.md): new and touched copy lives here, grouped by meaning, so it changes in one place.
import {money,percent} from './ui/format';
const year=(iso?:string)=>iso?.slice(0,4)??'';
const both=(tax:number,fees:number,state=true)=>[fees>=.5&&`${money(fees)} in costs`,tax>=.5&&`${money(tax)} in ${state?'federal and state':'federal'} tax`].filter(Boolean).join(' and ');
const list=(names:string[])=>names.length<3?names.join(' and '):names.slice(0,-1).join(', ')+' and '+names.at(-1);
type Decade={name:string;from?:string;to?:string};
const named=(rows:Decade[])=>rows.filter(r=>r.from&&r.to).map(r=>`${r.name}, ${year(r.from)}–${year(r.to)}`).join('; ');
export const COPY={
 returns:{
  stopped:(end:string,latest:string,who:string[])=>`Returns stop on ${end}${who.length?` because ${list(who)} ${who.length===1?'has':'have'} no newer balance. Add the latest file to bring them up to date`:''}. Wealth is as of ${latest}.`,
  withheld:(who:string[])=>`No return for this period: ${who.length?list(who):'some accounts'} ${who.length===1?'has':'have'} no reliable balance from when it began. “All” still shows the return since the first deposit.`,
  missing:(gaps:{label:string;through:string;balance:string;complete?:boolean;on?:string}[])=>`No return yet: ${gaps.map(g=>g.on?`${g.label}’s activity is missing rows around ${g.on}, where its cash changes and no row says why`:g.through===g.balance||g.complete?`${g.label}’s activity does not add up to its balance on ${g.balance}`:`${g.label} has a balance from ${g.balance} but activity only to ${g.through}, and that leaves money unexplained`).join('; ')}. Download all activity, with no filter, ${gaps.every(g=>g.on)?"for those dates":"through the balance date"} and add it.`,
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
  since:'How has your portfolio done since you started using UFO?',
  sinceExample:'Did changing a portfolio help?',
  sinceExampleNote:'An example portfolio, not the household above.',
 },
 roth:{
  events:(now:number,outside:boolean,later:number,year:number)=>`Convert: ${money(now)} tax today, ${outside?'paid from savings':'taken from the conversion'}. Keep: ${money(later)} tax when you withdraw in ${year}.`,
 },
 decision:{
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
