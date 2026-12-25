// Tax tab data and engine (issues 385, 386; decision 0017). Facts from the user's own exports, plus a federal estimate from the
// filing status and pay the user types in (kept in memory only). Never guessed: a missing figure is reported as missing.
/** A traditional IRA, IRA annuity or old 401(k) the Convert to Roth card can draw on (math: site/js/roth-model.mjs). */
export type PretaxAccount={id:string;label:string;owner?:string|null;balance:number;kind:'ira'|'401k'|'annuity'};
export type TaxAccount={id:string;label:string;value:number;nonMarket:boolean};
export type TaxGroup={key:'taxable'|'deferred'|'free';label:string;meaning:string;value:number;share:number;accounts:TaxAccount[]};
/** `shortGain` (issue 683): the part of `gain` from lots held a year or less, which a sale today taxes at the ordinary rate. Missing when every lot is long-term or its purchase date is unknown. */
/** One open lot (issue 757), rebuilt from the activity history; a null date or cost means the history does not say (never guessed). `term` is as of today. */
export type OpenLot={acquired:string|null;quantity:number;cost:number|null;value:number|null;gain:number|null;term:'st'|'lt'|'unknown'};
/** `term` is 'st', 'lt', 'mixed' or 'unknown'. `lots` are estimated from the activity history (or the broker's closed lots); `lotsNote` says what is missing. */
export type TaxHolding={symbol:string;name:string;value:number;basis:number|null;gain:number|null;gainPct:number|null;term:string;shortGain?:number|null;lots?:OpenLot[];lotsNote?:string};
/** This year's realized sales (issue 757). `source` 'broker' is Fidelity's own closed lot; 'estimated' is first in first out from the history. */
export type RealizedSale={symbol:string;sold:string;acquired:string|null;quantity:number;proceeds:number;cost:number;gain:number;term:'st'|'lt';source:'broker'|'estimated'|'file';account?:string};
export type Realized={year:number;shortTerm:number;longTerm:number;count:number;brokerCount:number;estimatedCount:number;leftOut:number;covered:boolean;/** Accounts whose history stops before this year (issue 1166); absent in older reports. */uncovered?:{account:string;through:string|null}[];complete:boolean;asof:string|null;flags:string[];label:string;sales:RealizedSale[];/** Sales left out, per account and reason. */left?:{account:string;what:'cost'|'term'|'shares';count:number}[];/** Long-term capital gain distributions, not sales. */distributions?:number};
/** This year's dividends in taxable accounts (issue 1173). `ordinary` includes `untyped`: dividends with no type in the files, counted as ordinary (an estimate). */
export type Dividends={year:number;ordinary:number;qualified:number;untyped:number;count:number;complete:boolean;uncovered:{account:string;through:string|null}[]};
/** One lot sold at a loss would realize. `term` is known only when the source says so. */
export type LossLot={lotId:string;symbol:string;detail:string;loss:number;term:'st'|'lt';wash?:string;/** Funds not to buy for 30 days after a sale: the fund first, then funds tracking the same index. */avoid?:string[];/** The day a recent purchase stops causing a wash sale (ISO date). */washClears?:string;/** The account the lot sits in, and whose it is (shown when the household has more than one owner). */account?:string;owner?:string;
 /** Issue 760: the first sale day that keeps the loss (today, or the day a recent purchase clears) and the last day a purchase would still count (30 days later), ISO dates. */
 saleOn?:string;holdUntil?:string;
 /** Issue 762: who holds the account, when the lot was bought (ISO date) and how many shares: what a broker needs to find the lot. Missing for a lot typed by hand. */
 broker?:string;acquired?:string;quantity?:number;
 /** Purchases the activity history says could land in those 30 days, in any household account. `next` is null when only a past reinvestment is known. */
 forward?:ForwardRisk[]};
export type ForwardRisk={kind:'reinvestment'|'recurring';symbol:string;account:string;owner:string;other:boolean;everyDays:number|null;next:string|null;text:string};
/** Issue 758: the loss lots across every taxable account, largest first (lots a wash sale would disallow last), and what the losses do this year. `offset` is null when this year's gains are not known. */
export type Harvest={lots:LossLot[];count:number;washCount:number;shortTerm:number;longTerm:number;total:number;washed:number;limit:number;owners:string[];
 carryover:{shortTerm:number;longTerm:number}|null;
 offset:{gains:number;losses:number;againstGains:number;againstOrdinary:number;carriedForward:number;room:number}|null};
/** This year's realized investment income in taxable accounts. A null figure is not available (never guessed). */
export type Investment={asof:string|null;from:string|null;shortTerm:number|null;ordinaryDividends:number|null;longTerm:number|null;qualifiedDividends:number|null;lots:LossLot[]|null;carryover?:{shortTerm:number;longTerm:number}|null;harvest?:Harvest|null;status:string;/** Where a figure came from when not the hand-filled file. */sources?:Record<string,string>;realized?:Realized|null;dividends?:Dividends|null;/** Accounts whose recent purchases the files cannot show. */washUnchecked?:string[];/** This year's Roth conversions from the activity (absent: none). `unvalued` moves have no amount in any file. */rothConversion?:{amount:number;unvalued:number}};
export type TaxData={
 /** The published figures for estimated tax payments, by tax year (issue 1175). */estimatedTax?:import('./estimated-tax-model').EstimatedRules;
 whereTaxesApply:{total:number;groups:TaxGroup[]};
 gains:{accounts:{id:string;label:string;asof:string|null;holdings:TaxHolding[];lotsFlags?:string[]}[];noPositions:string[];cashOmitted:number;term:string;
  total:{basis:number;value:number;gain:number;gainPct:number|null;excluded:{account:string;symbol:string;value:number}[];excludedValue:number}};
 investment?:Investment;
 /** Only in the invented demo households: the filing status and pay the Tax tab opens with, in place of a rate typed in this browser. */
 sampleRate?:{status:Status;pay:number};
 /** Visible balances only. The pro-rata pool is scoped to the selected owner. */
 roth?:{accounts:PretaxAccount[];rothBalances:Record<string,number>};
 disclaimer:string;
};
export const MISSING_BASIS='cost basis not in your export';
/** "+$1,200" / "−$300" / "—" for a missing figure. Whole dollars. */
export function signedMoney(v:number|null|undefined){
 if(v==null||!Number.isFinite(v))return '—';
 const r=Math.round(Math.abs(v)),s=`$${r.toLocaleString('en-US')}`;
 return r===0?s:`${v>0?'+':'−'}${s}`;
}
export function signedPercent(v:number|null|undefined){
 if(v==null||!Number.isFinite(v))return '—';
 const p=+(Math.abs(v)*100).toFixed(1);
 return p===0?'0.0%':`${v>0?'+':'−'}${p.toFixed(1)}%`;
}
export function gainTone(v:number|null|undefined){return v==null||Math.round(v)===0?undefined:v>0?'up':'down';}
/** The plain sentence naming what the total leaves out. */
export function excludedNote(t:TaxData['gains']['total']){
 if(!t.excluded.length)return '';
 const names=[...new Set(t.excluded.map(e=>e.symbol))];
 return `Left out of the total: ${names.join(', ')} (${t.excluded.length===1?'1 holding':`${t.excluded.length} holdings`} with ${MISSING_BASIS}).`;
}
export const dollars=(n:number)=>`${n<0?'−':''}$${Math.abs(Math.round(n)).toLocaleString('en-US')}`;

// ---- 2026 federal tables (as used in the approved mock, v5) ----
export type Status='mfj'|'single'|'hoh';
export const STATUSES:readonly {value:Status;label:string;words:string}[]=[
 {value:'mfj',label:'Married filing jointly',words:'married filing jointly'},
 {value:'single',label:'Single',words:'single'},
 {value:'hoh',label:'Head of household',words:'head of household'}];
import tables from './federal_2026.json';
import {COPY} from './copy';
import {formatDate} from './ui/format';
export const ORD=Object.fromEntries(STATUSES.map(({value})=>[value,tables.ORD[value].map(([edge,r])=>[edge??Infinity,r])])) as Record<Status,[number,number][]>;
export const LTT=tables.LTT as Record<Status,[number,number]>;
export const STD=tables.STD;
export function federalRates({status,pay}:Rate){
 const taxable=Math.max(0,pay-STD[status]),[low,high]=LTT[status];
 return {ordinary:pay>STD[status]?ordRateAt(status,taxable):0,federal:taxable < low ? 0 : taxable < high ? .15 : .20};
}
/** What a sale needs beyond the rates on pay: the year's brackets and the room left before the 3.8% tax, so the sale's own gain counts. */
export function saleRoom({status,pay}:Rate){
 const [low,high]=LTT[status];
 return {niitRoom:Math.max(0,NIIT_AT[status]-pay),brackets:{base:pay-STD[status],ord:tables.ORD[status] as [number|null,number][],low,high}};
}
/** The same for a sale today, on top of this year's other investment income, so Decisions and Taxes agree. */
export function saleRoomToday(r:Rate,inv:Income){
 const B=scenario(r.status,r.pay,inv),{niitRoom,brackets}=saleRoom(r);
 return {niitRoom:Math.max(0,niitRoom-(B.ordInv+B.pref)),brackets:{...brackets,base:brackets.base+inv.ordinaryDividends+(inv.conversion??0),year:{short:inv.shortTerm,long:inv.longTerm,carried:inv.longCarried??0,qualified:inv.qualifiedDividends}}};
}
export const LOSS_CAP=3000;
export type Slice=[rate:number,amount:number];
export type Income={shortTerm:number;ordinaryDividends:number;longTerm:number;qualifiedDividends:number;/** A Roth conversion, assumed all pre-tax: ordinary income, not investment income. */conversion?:number;/** The part of `longTerm` that is a loss carried in from earlier years, when there is one. */longCarried?:number};

/** Ordinary income fills the brackets from $0: the slices of `amt` that sit on top of `base`. */
export function ordSlices(st:Status,base:number,amt:number):Slice[]{
 const out:Slice[]=[];let lo=0;
 for(const [t,r] of ORD[st]){const a=Math.max(base,lo),b=Math.min(base+amt,t);if(b-a>0.5)out.push([r,b-a]);lo=t;}
 return out;
}
/** Long-term gains and qualified dividends sit on top of ordinary income and are sliced by the 0/15/20% band they land in. */
export function ltSlices(st:Status,base:number,amt:number):Slice[]{
 const [a,b]=LTT[st],top=base+amt;
 return ([[0,Math.min(top,a)-base],[.15,Math.min(top,b)-Math.max(base,a)],[.20,top-Math.max(base,b)]] as Slice[]).filter(x=>x[1]>0.5);
}
export const taxOf=(sl:Slice[])=>sl.reduce((t,[r,x])=>t+r*x,0);
export type Scenario={ordInv:number;payT:number;ordBase:number;ordAmt:number;oS:Slice[];pref:number;lS:Slice[];regularTax:number;niit:number;tax:number;loss:number;ded:number;carry:number;ordTop:number;top:number;/** Standard deduction pay did not use: what it covered of ordinary and long-term income, and what is still left. */freeOrd:number;freePref:number;left:number};
/** One tax-year estimate. stL/ltL: losses realized by sales; extraLT: extra long-term gains (selling everything).
 * Losses net short against long first; then at most $3,000 comes off other income and the rest carries forward. extraST (issue 683): extra short-term gains, taxed as ordinary income.
 * The investment tax is the tax with investments minus the tax on pay alone. */
export function scenario(st:Status,pay:number,inv:Income,stL=0,ltL=0,extraLT=0,extraST=0):Scenario{
 const payT=Math.max(0,pay-STD[st]);
 let nST=inv.shortTerm+extraST-stL,nLT=inv.longTerm+extraLT-ltL,loss=0;
 if(nST<0&&nLT>0){nLT+=nST;nST=0;}else if(nLT<0&&nST>0){nST+=nLT;nLT=0;}
 if(nST<0){loss-=nST;nST=0;} if(nLT<0){loss-=nLT;nLT=0;}
 const ded=Math.min(loss,LOSS_CAP),carry=loss-ded;
 // `net` is pay less the standard deduction. Below zero, the unused deduction covers ordinary investment income first, then long-term.
 const net=pay-STD[st],ordInv=nST+inv.ordinaryDividends+(inv.conversion??0)-ded,ordBase=Math.max(0,net+Math.min(0,ordInv)),ordTop=Math.max(0,net+ordInv),ordAmt=Math.max(0,ordTop-ordBase);
 const pref=nLT+inv.qualifiedDividends,top=Math.max(0,net+ordInv+pref),freeOrd=Math.max(0,ordInv)-ordAmt,freePref=pref-(top-ordTop),left=Math.max(0,-(net+ordInv+pref));
 const oS=ordSlices(st,ordBase,ordAmt),lS=ltSlices(st,ordTop,top-ordTop);
 const regularTax=taxOf(ordSlices(st,0,ordBase))-taxOf(ordSlices(st,0,payT))+taxOf(oS)+taxOf(lS);
 const niit=niitOf(st,pay,inv,stL-extraST,ltL-extraLT);
 return {ordInv,payT,ordBase,ordAmt,oS,pref,lS,regularTax,niit,tax:regularTax+niit,loss,ded,carry,ordTop,top,freeOrd,freePref,left};
}
export const ordRateAt=(st:Status,x:number)=>ORD[st].find(([t])=>x<t)![1];
export const pct=(r:number)=>`${Math.round(r*100)}%`;
export const words2=(sl:Slice[])=>[...new Set(sl.map(x=>pct(x[0])))].join(' to ');

/** The four income kinds when all are available; null when any is missing. */
export function incomeOf(i?:Investment):Income|null{
 if(!i||i.shortTerm==null||i.ordinaryDividends==null||i.longTerm==null||i.qualifiedDividends==null||i.rothConversion?.unvalued)return null;
 const carry=i.harvest?.carryover??i.carryover;
 return {shortTerm:i.shortTerm-(carry?.shortTerm??0),ordinaryDividends:i.ordinaryDividends,longTerm:i.longTerm-(carry?.longTerm??0),qualifiedDividends:i.qualifiedDividends,...(i.rothConversion?.amount?{conversion:i.rothConversion.amount}:{}),...(carry?.longTerm?{longCarried:carry.longTerm}:{})};
}

export type Rate={status:Status;pay:number};
export const RATE_KEY='ufo.plus.tax.rate';
export function parseRate(raw:string|null|undefined):Rate|null{
 if(!raw)return null;
 try{const r=JSON.parse(raw);if(STATUSES.some(s=>s.value===r?.status)&&Number.isFinite(r?.pay)&&r.pay>=0)return {status:r.status,pay:Math.round(r.pay)};}catch{/* ignore */}
 return null;
}

export type SrcKey='st'|'od'|'lt'|'qd'|'rc';
export type Kind='ord'|'lt';
export type Group={g:string;kind:Kind;rate:number;income:number;tax:number;label:string};
export type Flow={group:Group;income:number;tax:number};
export type Source={k:SrcKey;name:string;kind:Kind;income:number;tax:number;sub:string;flows:Flow[];/** No figure in the files: shown as such, never as $0. */missing?:boolean};
const SRC:{k:SrcKey;name:string;kind:Kind}[]=[{k:'st',name:'Short-term gains',kind:'ord'},{k:'od',name:'Ordinary dividends',kind:'ord'},{k:'lt',name:'Long-term gains',kind:'lt'},{k:'qd',name:'Qualified dividends',kind:'lt'}];
export type Computed={base:Scenario;total:number;groups:Group[];sources:Source[]};
/** Splits the base scenario into tax-by-source-by-rate (the Sankey). Bands show regular tax. The surtax is calculated once on net investment income. */
export function compute(r:Rate,inv:Income):Computed{
 const B=scenario(r.status,r.pay,inv),total=B.tax;
 const groups:Group[]=[...B.oS.map(([rate,x],n)=>({g:`o${n}`,kind:'ord' as Kind,rate,income:x,tax:0,label:`${pct(rate)} ordinary rate`})),
  ...B.lS.map(([rate,x],n)=>({g:`l${n}`,kind:'lt' as Kind,rate,income:x,tax:0,label:`${pct(rate)} long-term rate`})),
  ...([['o','ord',B.freeOrd],['l','lt',B.freePref]] as [string,Kind,number][]).filter(x=>x[2]>.5).map(([k,kind,income])=>({g:`${k}free`,kind,rate:0,income,tax:0,label:'Standard deduction'}))];
 const amount={st:inv.shortTerm,od:inv.ordinaryDividends,lt:inv.longTerm,qd:inv.qualifiedDividends,rc:inv.conversion??0};
 const lines=inv.conversion?[...SRC.slice(0,2),{k:'rc' as SrcKey,name:'Roth conversion',kind:'ord' as Kind},...SRC.slice(2)]:SRC;
 const sources=lines.map(s=>{
  const income=amount[s.k],pool=s.kind==='ord'?B.ordAmt+B.freeOrd:B.pref,flows:Flow[]=[];
  groups.filter(G=>G.kind===s.kind).forEach(G=>{const x=pool>0?G.income*income/pool:0,t=x*G.rate;flows.push({group:G,income:x,tax:t});G.tax+=t;});
  const tax=flows.reduce((a,f)=>a+f.tax,0);
  const sub=flows.length===1?`${dollars(income)} × ${pct(flows[0].group.rate)}`:flows.length?`${dollars(income)} at ${flows.map(f=>pct(f.group.rate)).join(' and ')}`:dollars(income);
  return {...s,income,flows,tax,sub};});
 return {base:B,total,groups,sources};
}
/** Tax saved by realizing each loss lot alone; a wash-sale lot saves nothing this year. */
export function lotCut(r:Rate,inv:Income,total:number,lot:LossLot){
 if(lot.wash)return 0;
 return total-(lot.term==='st'?scenario(r.status,r.pay,inv,lot.loss,0):scenario(r.status,r.pay,inv,0,lot.loss)).tax;
}
export const sumLoss=(lots:LossLot[],term:'st'|'lt')=>lots.filter(l=>!l.wash&&l.term===term).reduce((a,l)=>a+l.loss,0);

// ---- Tax saved by a harvest (issue 759): the federal estimate, the 3.8% net investment income tax included. State tax is issue 397. ----
export const NIIT_RATE=.038;
/** The 3.8% tax applies to the smaller of net investment income and income over this line (not indexed for inflation). */
export const NIIT_AT:Record<Status,number>={mfj:250000,single:200000,hoh:200000};
/** The 3.8% surtax with stL/ltL realized as losses. Net investment income is gains (net of losses, up to $3,000 of net loss) plus dividends. */
export function niitOf(st:Status,pay:number,inv:Income,stL=0,ltL=0):number{
 let nST=inv.shortTerm-stL,nLT=inv.longTerm-ltL;
 if(nST<0&&nLT>0){nLT+=nST;nST=0;}else if(nLT<0&&nST>0){nST+=nLT;nLT=0;}
 const loss=(nST<0?-nST:0)+(nLT<0?-nLT:0),ded=Math.min(loss,LOSS_CAP);
 const nii=Math.max(0,Math.max(nST,0)+Math.max(nLT,0)+inv.ordinaryDividends+inv.qualifiedDividends-ded);
 return NIIT_RATE*Math.min(nii,Math.max(0,pay+(inv.conversion??0)+nii-NIIT_AT[st]));  // a conversion raises income, not investment income
}
/** Incremental federal liability relative to pay alone, with sales included in investment income. */
export function saleTaxEstimate(r:Rate,inv:Income,long=0,short=0){
 const {niit,tax}=scenario(r.status,r.pay,inv,0,0,long,short);
 return {niit,total:tax};
}
/** `saved` is the federal tax this year (ordinary and long-term brackets plus the 3.8% tax) that realizing `lots` would remove, on top of any loss carried over from earlier years;
 * `niit` is the part of it from the 3.8% tax. Lots a wash sale would disallow count for nothing. Losses cancel gains of the same term first, then the other term, then up to $3,000 of other income; the rest carries forward (no saving this year). */
export type Saving={saved:number;niit:number;carryForward:number};
export function harvestSaving(r:Rate,inv:Income,lots:LossLot[],carry?:{shortTerm:number;longTerm:number}|null):Saving{
 const cs=carry?.shortTerm??0,cl=carry?.longTerm??0,ls=cs+sumLoss(lots,'st'),ll=cl+sumLoss(lots,'lt');
 const a=scenario(r.status,r.pay,inv,cs,cl),b=scenario(r.status,r.pay,inv,ls,ll);
 return {saved:Math.max(0,a.tax-b.tax),niit:Math.max(0,a.niit-b.niit),carryForward:Math.max(0,b.carry-a.carry)};
}

// ---- Take-to-your-broker checklist (issue 762): the lots the member ticked, per account, with the trade-date deadline and the do-not-buy dates. Read-only: no orders. ----
export type ChecklistItem={lotId:string;symbol:string;acquired:string|null;quantity:number|null;loss:number;term:'st'|'lt';saleOn:string|null;holdUntil:string|null;avoid:string[];/** True when a recent purchase means the loss only counts if the sale trades on or after `saleOn`. */waitUntilSale:boolean;
 /** False when the first day a sale keeps the loss comes after the deadline: a sale by then would be a wash sale. */inTime:boolean};
export type ChecklistStop={kind:'reinvestment'|'recurring';symbol:string;account:string;owner:string;other:boolean;until:string};
export type ChecklistGroup={account:string;broker:string|null;owner:string|null;items:ChecklistItem[]};
export type Checklist={deadline:string;/** The last day a purchase would still count for a sale that trades on the deadline: 30 days later. */holdThroughDeadline:string;groups:ChecklistGroup[];stops:ChecklistStop[];loss:number;lateCount:number};
/** The sale must TRADE by Dec 31 of the tax year; the settlement date does not count. */
export const deadlineOf=(year:number)=>`${year}-12-31`;
export const plus30=(iso:string)=>{const d=new Date(`${iso}T00:00:00Z`);d.setUTCDate(d.getUTCDate()+30);return d.toISOString().slice(0,10);};
export function buildChecklist(lots:LossLot[],year:number):Checklist{
 const deadline=deadlineOf(year),by=new Map<string,ChecklistGroup>(),stops=new Map<string,ChecklistStop>();
 for(const l of lots){
  const name=l.account||'Account not named',g=by.get(name)??{account:name,broker:l.broker??null,owner:l.owner??null,items:[]};
  g.items.push({lotId:l.lotId,symbol:l.symbol,acquired:l.acquired??null,quantity:l.quantity??null,loss:l.loss,term:l.term,saleOn:l.saleOn??null,holdUntil:l.holdUntil??null,avoid:l.avoid??[],waitUntilSale:!!l.washClears,
   inTime:!l.saleOn||l.saleOn<=deadline});
  by.set(name,g);
  if(l.holdUntil)for(const f of l.forward??[]){
   if(f.kind!=='reinvestment'&&f.kind!=='recurring')continue;
   const k=`${f.kind}|${f.symbol}|${f.account}`,old=stops.get(k);
   if(!old||old.until<l.holdUntil)stops.set(k,{kind:f.kind,symbol:f.symbol,account:f.account,owner:f.owner,other:f.other,until:l.holdUntil});}
 }
 const groups=[...by.values()].sort((a,b)=>a.account.localeCompare(b.account));
 groups.forEach(g=>g.items.sort((a,b)=>b.loss-a.loss));
 const items=groups.flatMap(g=>g.items);
 return {deadline,holdThroughDeadline:plus30(deadline),groups,stops:[...stops.values()].sort((a,b)=>a.account.localeCompare(b.account)||a.symbol.localeCompare(b.symbol)),loss:items.reduce((t,x)=>t+x.loss,0),lateCount:items.filter(x=>!x.inTime).length};
}

// ---- What is recorded and what is missing (issue 1166): the one answer for the chart, the gains and loss cards, the title and Fine print. ----
const INCOME_KEYS=['shortTerm','longTerm','ordinaryDividends','qualifiedDividends'] as const;
/** This year's sales or capital gain distributions counted from the accounts, when there are any. */
function observedSales(i:Investment){
 const sales=i.realized;
 return sales&&(sales.count>0||!!sales.distributions)&&(!i.asof||String(sales.year)===i.asof.slice(0,4))?sales:null;
}
/** Dividends counted from the accounts that do not yet add up to a complete figure, or complete ones: not used when the tax-year file gives its own. */
function observedDividends(i:Investment){
 const d=i.dividends,own=(k:'ordinaryDividends'|'qualifiedDividends')=>i[k]!=null&&i.sources?.[k]!=='history';
 return d&&d.count>0&&!own('ordinaryDividends')&&!own('qualifiedDividends')?d:null;
}
/** The dividends counted as ordinary only because no type is given; 0 when the figures in use have none. */
export const untypedDividends=(i?:Investment)=>(i&&observedDividends(i)?.untyped)||0;
/** The accounts whose sales do not reach this year, named. */
export function uncoveredSales(i?:Investment){
 const sales=i?.realized;
 if(!sales||sales.covered)return [];
 return sales.uncovered?.length?sales.uncovered.map(x=>x.through?COPY.tax.salesAfter(x.account,formatDate(x.through,'day')):COPY.tax.salesIn(x.account)):[COPY.tax.salesStopped(sales.year)];
}
/** Everything this year's figures leave out, in words; empty when nothing is missing. The one list every card uses. */
export function missingIncome(i?:Investment){
 if(!i)return INCOME_KEYS.map(k=>COPY.tax.kinds[k]);
 const sales=observedSales(i),dividends=observedDividends(i);
 const out:string[]=INCOME_KEYS.filter(k=>i[k]==null&&!(k==='shortTerm'?sales&&sales.count>0:k==='longTerm'?sales:dividends)).map(k=>COPY.tax.kinds[k]);
 // Say which account or sale is left out, whether or not anything else was counted.
 if(i.realized&&(i.shortTerm==null||i.longTerm==null)){
  const left=i.realized.left?i.realized.left.map(x=>COPY.tax.leftOut(x.count,x.account,x.what)):i.realized.leftOut?[COPY.tax.sales(i.realized.leftOut)]:[];
  out.push(...uncoveredSales(i),...left);
 }
 if(i.dividends&&(i.ordinaryDividends==null||i.qualifiedDividends==null))
  out.push(...i.dividends.uncovered.map(x=>x.through?COPY.tax.dividendsAfter(x.account,formatDate(x.through,'day')):COPY.tax.dividendsIn(x.account)));
 if(i.rothConversion?.unvalued)out.push(COPY.tax.noValue);
 return out;
}

// This subtotal is for the current-year chart only. Other tools need complete income.
export function partialIncome(i?:Investment){
 if(!i||incomeOf(i))return null;
 const sales=observedSales(i),dividends=observedDividends(i),converted=i.rothConversion;
 if(INCOME_KEYS.every(k=>i[k]==null)&&!sales&&!dividends&&!converted)return null;
 const subset={...i,shortTerm:i.shortTerm??sales?.shortTerm??0,longTerm:i.longTerm??(sales?sales.longTerm+(sales.distributions??0):0),
  ordinaryDividends:i.ordinaryDividends??dividends?.ordinary??0,qualifiedDividends:i.qualifiedDividends??dividends?.qualified??0,...(converted?{rothConversion:{amount:converted.amount,unvalued:0}}:{})};
 // Recorded nowhere: never shown as $0.
 const absent=INCOME_KEYS.filter(k=>i[k]==null&&!(k==='shortTerm'?sales&&sales.count>0:k==='longTerm'?sales:dividends));
 return {income:incomeOf(subset)!,missing:missingIncome(i),absent,recorded:subset};
}
