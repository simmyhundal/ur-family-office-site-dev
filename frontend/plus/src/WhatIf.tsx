import {DollarPlot,Insight} from './ui/Evidence';
// WHAT IF ANALYSIS (issue 463): pick one asset to sell and where the money goes (the page's one portfolio dropdown, plus
// residential real estate); keeping it is the baseline. "Looking ahead" runs today's figures forward 5, 10 or 15 years as
// ranges, with levers and stress tests; "Looking back" replays the same choice from 5 or 10 years ago on what actually
// happened (hindsight). Figures from whatif-model.ts, which mirrors src/ufo/whatif_forward.py. Nothing here moves money.
import {useRef,useState,type ReactNode} from 'react';
import {createPortal} from 'react-dom';
import {Card,SelectField,SegmentedControl,SliderField,Disclosure,DataTable,StatusMessage,Takeaway,CheckRow,type Role,type Tone,type Option as SelectOption} from './ui/components';
import {BandChart,Sparkline,type Band} from './ui/charts';
import {InputsPanel,OutputsSection} from './ui/ChoiceGate';
import {money} from './ui/format';
import {Info,Term,IRR,BenchmarkInfo} from './ui/definitions';
import {CashFlow,type FlowSpec} from './WhatIfCashFlow';
import {HOME_EXCLUSION_SINGLE,PMI_TOLERANCE,PMI_RATE,PMI_STOP_LTV,MOVING_COST,PROPERTY_TAX,SALT_CAP,MORTGAGE_DEBT_CAP,CASH_RETURN_MAX,capRateOf,SELLING_KINDS,EXCHANGE_KINDS,deferredTax,ranges,stress,proceeds,breakdown,cashflow,comparisonRanges,withHousing,withRenter,breakEvenRent,costTable,RENTER_INSURANCE,SECURITY_DEPOSIT,REFI_TEST,LOSS_USE,COST_SEG_SHARE,COST_SEG_MAX,BONUS_RATE,type LossUse,type Option,type WhatIfData,type WhatIfAsset,type Range,type Tax,type Inputs} from './whatif-model';
import {RateFields} from './Tax';
import {COPY} from './copy';
import {STD,NIIT_RATE,federalRates,saleRoom,saleRoomToday,incomeOf,type Investment,type Rate,type Status} from './tax-model';
import type {Mix} from './next-model';

export const RES='res';
/** The destination for a home you will live in (the first-home story): the residential purchase with `primary` on. */
export const HOME='res-home';
/** What a married couple filing jointly excludes on the sale of a home they live in; a single filer's is `HOME_EXCLUSION_SINGLE`, the one default. */
export const HOME_EXCLUSION_MARRIED=2*HOME_EXCLUSION_SINGLE;
/** The one line shown when the asset sold is in a retirement account (issue 681). */
export const SHELTERED_NOTE='Selling inside a retirement account owes no capital gains tax. Taking money out is not shown here.';
type Key='keep'|'dest'|'spy';
type JSX=ReactNode;
const ROLE:Record<Key,Role>={keep:'portfolio',dest:'proposal',spy:'benchmark'};
/** Each assumptions section's small kicker over the choice's name (issue 556). */
const KICKER:Record<Key,string>={keep:'Asset to sell',dest:'Asset to buy',spy:'Compared with'};
const SPY_KEY='fixed:SPY-100';
/** The public demo's "Asset to buy" leaves out every mix that holds bonds, and the bond funds themselves (owner, 2026-12-13): the single-fund stock options, QQQ, IXN and AOR stay. */
export const BOND_FUNDS=['BND','BNDW'];
export const demoWhatIfMixes=<T extends Pick<Mix,'weights'>>(mixes:T[])=>mixes.filter(m=>!Object.keys(m.weights).some(f=>BOND_FUNDS.includes(f)));
const short=(n:number)=>{const a=Math.abs(n);return a>=999500?'$'+(a/1e6).toFixed(2)+'M':'$'+Math.round(a/1e3)+'K';};
const pct=(r:number)=>(r*100).toFixed(1)+'%';
export const words=(s:string)=>s.trim().split(/\s+/).filter(Boolean).length;
/** 'the office condo', 'the studio' (never 'the the studio'). */
const theName=(name:string)=>{return /^(the|your|my|our|his|her|their) /i.test(name)?name[0].toLowerCase()+name.slice(1):'the '+name;};
const now=(asof:string)=>+asof.slice(0,4)+(+asof.slice(5,7)-1)/12;

/** Where the money goes, in a few words: 'a rental property', 'the S&P 500', 'US large cap 60/40'. */
export function destWords(dest:string,mix?:Pick<Mix,'name'|'key'>){return dest===HOME?'a home to live in':dest===RES?'a rental property':mix?.key===SPY_KEY?'the S&P 500':(mix?.name.split(' · ')[0]??'the portfolio');}
/** The destination dropdown's options: residential real estate, then the page's portfolios in their own order and groups. */
export function destOptions(mixes:Pick<Mix,'key'|'name'|'group'>[]):SelectOption[]{return [{value:RES,label:'Residential investment property',group:'Real estate'},{value:HOME,label:'Buy a home to live in',group:'Real estate'},...mixes.map(m=>({value:m.key,label:m.name,group:m.group??'Portfolios'}))];}

/** Distinguish a projection from the historical counterfactual. */
export function headline(dest:string,asset:Pick<WhatIfAsset,'name'>&{kind?:string},gap:number,when:number|'today',mix?:Pick<Mix,'name'|'key'>){
 const back=when==='today',evenish=Math.abs(gap)<500,off=gap>0?'better':'worse';
 const say=(d:string,k:string)=>back
  ?`Had you sold ${k} for ${d}, you'd be ${evenish?'about even':`${short(gap)} ${off} off`} today`
  :COPY.decision.projection(k,d,gap,short(gap),when);
 let text=say(destWords(dest,mix),asset.kind==='account'?asset.name:theName(asset.name.toLowerCase()));
 if(words(text)>16)text=say(destWords(dest,mix),'it');
 if(words(text)>16)text=say('the portfolio','it');
 return text;
}
/** The headline when a home you will live in is set against the S&P 500 (16 words at most): the dollar gap in the middle case. */
export function headlineHome(gap:number,when:number|'today'){
 const back=when==='today',evenish=Math.abs(gap)<500,off=gap>0?'better':'worse';
 return back?`Had you bought a home, you'd be ${evenish?'about even with':`${short(gap)} ${off} off than`} the S&P 500 today`:`Buying a home could leave you ${evenish?'even with':`${short(gap)} ${gap>0?'ahead of':'behind'}`} the S&P 500 in ${when} years`;
}
/** The first-home headline (issue 774; 16 words at most): the rent a month below which renting a similar home could come out ahead over the stay, middle case. */
export function headlineBreakEven(be:{rent:number;kind:'cross'|'buy'|'rent'},years:number){
 const y=years===1?'1 year':`${years} years`;
 return be.kind==='buy'?`Buying could come out ahead over ${y}, whatever a similar home rents for`
  :be.kind==='rent'?`Renting could lead over ${y} unless a similar home rents above ${money(be.rent)} a month`
  :`Renting a similar home for under ${money(Math.floor(be.rent/10)*10)} a month could come out ahead over ${y}`;
}
/** True when two low–high ranges overlap. */
export const overlaps=(a:{lo:number;hi:number},b:{lo:number;hi:number})=>a.lo<=b.hi&&b.lo<=a.hi;

type Props={/** This year's investment income of the primary household (Taxes). */investment?:Investment;primaryOwner?:string;sampleRate?:Rate;initialAsset?:string;data?:WhatIfData;mixes:Mix[];dest:string;onDest(v:string):void;mode:'back'|'ahead';onMode(v:'back'|'ahead'):void;onAsset?(a:WhatIfAsset):void;shown?:boolean;onShow?():void;/** An input the result depends on changed: hide the old result. */onStale?():void;flowSlot?:HTMLElement|null;bench?:{benchmarks:[string,string][];benchmarkHolds?:Record<string,string>}};

export function WhatIf({investment,primaryOwner,sampleRate:sample,initialAsset,data,mixes,dest:pick,onDest,mode,onMode,onAsset,shown:held_,onShow,onStale,flowSlot,bench}:Props){
 const assets=(data?.assets??[]).map(a=>primaryOwner&&(!a.owner||a.owner==='You')?{...a,owner:primaryOwner}:a);
 const [id,setId]=useState(initialAsset??assets[0]?.id??''),[back,setBack]=useState(''),[horizon,setHorizon]=useState(10);
 // A sample rate and this year's investment income belong to the primary household. Another household's assets start blank.
 const isPrimary=(a?:WhatIfAsset)=>!primaryOwner||a?.owner===primaryOwner,rateOf=(a?:WhatIfAsset)=>isPrimary(a)?sample:undefined,sampleRate=rateOf(assets.find(a=>a.id===id)??assets[0]);
 const [paid,setPaid]=useState<number|null>(null),[paidRate,setPaidRate]=useState<number|null>(null);
 const [mids,setMids]=useState<Partial<Record<Key,number>>>({}),[married,setMarried]=useState(sampleRate?.status==='mfj');
 const [status,setStatus]=useState<Status|null>(sampleRate?.status??null);
 const [pay,setPay]=useState(sampleRate?String(sampleRate.pay):'');
 const [taxIn,setTax]=useState<{federal?:number;ordinary?:number;niit?:boolean;state?:number}|null>(null);
 // Inputs on top, Outputs below (issue 495): results stay hidden behind a faded stand-in until "Show results", as the old
 // Looking back did (ChoiceGate's pieces). The page may hold `shown` so its Fine print follows it.
 const [advOpen,setAdvOpen]=useState(false),[own,setOwn]=useState(false),shown=held_??own;
 // Guided (opened from a decision): nothing is concluded until the material inputs are set and confirmed, and changing one hides the old result.
 const guided=!!initialAsset,top0=useRef<HTMLHeadingElement>(null);
 const show=()=>{setOwn(true);onShow?.();if(guided)setTimeout(()=>{top0.current?.focus({preventScroll:true});top0.current?.scrollIntoView?.({block:'start'});},0);};
 const stale=()=>{if(guided){setOwn(false);onStale?.();}},edit=<T,>(set:(v:T)=>void)=>(v:T)=>{set(v);stale();};
 const [loan,setLoan]=useState<number|null>(null),[price,setPrice]=useState<number|null>(null),[rate,setRate]=useState<number|null>(null),[term,setTerm]=useState<number|null>(null),[rent,setRent]=useState<number|null>(null),[income,setIncome]=useState<number|null>(null),[rentUp,setRentUp]=useState<number|null>(null),[resRentUp,setResRentUp]=useState<number|null>(null),[refiOn,setRefi]=useState(false),[keepCost,setKeepCost]=useState<number|null>(null),[resCost,setResCost]=useState<number|null>(null),[divIn,setDiv]=useState<number|null>(null),[sellIn,setSell]=useState<number|null>(null),[closeIn,setClose]=useState<number|null>(null),[exOn,setEx]=useState(false),[lossUse,setLoss]=useState<LossUse>(LOSS_USE),[segOn,setSegOn]=useState(false),[segIn,setSegIn]=useState<number|null>(null),[cashIn,setCashIn]=useState<number|null>(null),[pmiIn,setPmi]=useState<number|null>(null),[movingIn,setMoving]=useState<number|null>(null),[propIn,setProp]=useState<number|null>(null),[insIn,setIns]=useState<number|null>(null),[depIn,setDep]=useState<number|null>(null);
 const title=<div className="ui-card-header"><div><h2 id="whatif-title">What if</h2></div></div>;
 if(!data||!assets.length)return <Card>{title}<StatusMessage kind="missing">Add a property or business to compare choices.</StatusMessage></Card>;
 // A home or rental with a loan and no saved payment (issues 1167, 1187): the payment typed here, a month, is used for this visit, never assumed; the
 // loan rate starts at the report's figure and can be changed to the loan's own.
 const picked=assets.find(a=>a.id===id)??assets[0],asksPayment=picked.loan>0&&!picked.payment;
 const asset=asksPayment?{...picked,payment:paid?paid*12:picked.payment,rate:paidRate??picked.rate}:picked,d=data.defaults,sheltered=!!asset.sheltered;
 // Taking money out of a retirement account to buy a property is not modelled, so the S&P 500 stands in for residential there (issue 681).
 // A home you will live in (the first-home story) is the residential purchase with `primary` on; an asset that carries `buy` opens on it.
 const want=(pick&&(pick===RES||pick===HOME||mixes.some(m=>m.key===pick))?pick:'')||(asset.buy?HOME:RES),sellable=!(sheltered&&(want===RES||want===HOME)),live=want===HOME&&sellable,dest=!sellable?(mixes.some(m=>m.key===SPY_KEY)?SPY_KEY:mixes[0]?.key??SPY_KEY):live?RES:want,mix=mixes.find(m=>m.key===dest);
 const buyDef=live?asset.buy:undefined;
 const shelterNote=sheltered?<p className="ui-caption">{SHELTERED_NOTE}</p>:null;
 const pasts=asset.past??[],past=mode==='back'?(pasts.find(p=>String(p.back)===back)??pasts[0]):undefined;
 // Selling costs (issue 564) apply to a property sold, not to a business or an account; closing costs (issue 515) to the residential purchase.
 const sell=sellIn??d.sellCost??0,closing=closeIn??d.closeCost??0,sellsAsset=SELLING_KINDS.includes(asset.kind);
 const keepingHome=asset.kind==='home',profile=status&&pay!==''?{status,pay:+pay}:null;
 // The gain a home sale leaves out follows the filing status; it is part of the home's basis.
 const usual=asset.exclusion===HOME_EXCLUSION_SINGLE||asset.exclusion===HOME_EXCLUSION_MARRIED,exclusion=keepingHome&&status&&usual?status==='mfj'?HOME_EXCLUSION_MARRIED:HOME_EXCLUSION_SINGLE:asset.exclusion;
 const held=past?{...asset,...past}:asset,base={...held,basis:held.basis+(exclusion??0)-(asset.exclusion??0),exclusion,sellCost:sellsAsset?sell:0},years0=past?past.year:now(data.asof);
 const rates=profile?federalRates(profile):d.tax;
 const tax:Tax={federal:taxIn?.federal??rates.federal,ordinary:taxIn?.ordinary??rates.ordinary,niit:(taxIn?.niit??(!!profile||d.tax.niit>0))?NIIT_RATE:0,state:taxIn?.state??d.tax.state,recapture:d.tax.recapture};
 // The sale's own gain counts (issue 879): it can cross the 3.8% line and the 15% and 20% bands. A rate set by hand is flat.
 const room=profile?saleRoom(profile):d.tax;
 if(taxIn?.niit===undefined&&room.niitRoom!=null)tax.niitRoom=room.niitRoom;
 if(taxIn?.federal===undefined&&taxIn?.ordinary===undefined&&room.brackets)tax.brackets=room.brackets;
 // A sale today sits on this year's other investment income, as "Model a sale" in Taxes does. Later years have pay alone.
 const inv=profile&&isPrimary(asset)&&mode==='ahead'?incomeOf(investment):null,now_=profile&&inv?saleRoomToday(profile,inv):null;
 const taxToday:Tax={...tax,...(now_&&tax.brackets?{brackets:now_.brackets}:{}),...(now_&&tax.niitRoom!=null?{niitRoom:now_.niitRoom}:{})};
 const taxNote=!sheltered&&<p className="ui-caption">
  {asset.owner||'Household'} · {taxIn?'Adjusted assumptions':profile?(sampleRate?.status===status&&sampleRate.pay===+pay?'Tax tab sample applied to this owner':'From the filing status and pay entered here'):'Assumed rates · set filing status and pay under Advanced assumptions when looking ahead'}.
  {` Federal gains from ${pct(tax.federal)}, ordinary income ${pct(tax.ordinary)}, state ${pct(tax.state)}. ${tax.brackets?`Rent and gains climb the brackets above your pay. ${inv?'Today’s sale also counts this year’s investment income from Taxes. ':''}`:'Rates set by hand stay flat. '}${!tax.niit?'The 3.8% investment tax is left out.':tax.niitRoom!=null?`The 3.8% investment tax applies once pay and gains pass ${money(tax.niitRoom+(profile?.pay??0))}.`:'The 3.8% investment tax applies to every gain.'} Edits here apply only to this scenario.`}
 </p>;
 // 1031 exchange (issue 562): offered only when the asset sold is investment property and the purchase is residential; looking ahead only (looking back replays a plain sale).
 const canExchange=EXCHANGE_KINDS.includes(asset.kind)&&dest===RES&&!live,exchange=canExchange&&exOn&&mode==='ahead';
 // Cost segregation (issue 561): a residential purchase only, looking ahead only, off by default.
 const seg=dest===RES&&!live&&segOn&&mode==='ahead',segShare=segIn??d.res.costSegShare??COST_SEG_SHARE;
 const cash=proceeds(base,taxToday,exchange),deferred=exchange?deferredTax(base,taxToday):0;
 const destRange:(Range&{label?:string})|undefined=dest===RES?data.growth.home:dest===SPY_KEY?data.growth.spy:mix?.forward;
 const option:Record<Key,Option>={keep:'keep',dest:dest===RES?'res':'market',spy:'market'};
 const keys:Key[]=dest===SPY_KEY?['keep','dest']:['keep','dest','spy'];
 const scoped=mode==='ahead'&&data.comparisons!==undefined;
 const pair=scoped?comparisonRanges(data,asset.growth,dest):undefined;
 const source:Record<Key,Range|undefined>=scoped
  ?{keep:pair?.keep,dest:dest===SPY_KEY?pair?.spy:pair?.dest,spy:pair?.spy}
  :{keep:data.growth[asset.growth],dest:destRange,spy:data.growth.spy};
 const label:Record<Key,string>={keep:asset.name,dest:dest===RES?live?'Home you live in':'Residential investment property':dest===SPY_KEY?'S&P 500':mix?.name.split(' · ')[0]??'Portfolio',spy:'S&P 500'};
 // What the S&P 500 holds (issue 547), the same (i) the Overview uses, wherever it is named.
 const holds=(k:Key)=>bench&&(k==='spy'||(k==='dest'&&dest===SPY_KEY))?<BenchmarkInfo symbol="SPY" data={bench}/>:null;
 const pickAsset=(v:string)=>{const a=assets.find(x=>x.id===v),next=rateOf(a);setId(v);setMids({});if(a?.owner!==asset.owner){setTax(null);setStatus(next?.status??null);setMarried(next?.status==='mfj');setPay(next?String(next.pay):'');}setBack('');setLoan(null);setPrice(null);setRent(null);setIncome(null);setKeepCost(null);setPaid(null);setPaidRate(null);if(a)onAsset?.(a);};
 // A home you will live in (issue 774): how long you stay is a base input with its own effect curve (set once the inputs are known).
 let stayEffect:JSX=null;
 const controls=()=><div className="ui-whatif-controls">
  <SelectField label="Asset to sell" value={asset.id} onChange={edit(pickAsset)} options={assets.map(a=>({value:a.id,label:a.owner?`${a.name} · ${a.owner}`:a.name}))}/>
  <SelectField label="Asset to buy" tone="proposal" value={live?HOME:dest} onChange={edit(v=>{setMids({});setPrice(null);setLoan(null);setRent(null);onDest(v);})} options={destOptions(mixes).filter(o=>!(sheltered&&(o.value===RES||o.value===HOME)))}/>
  {mode==='back'?<SelectField label="Start" value={past?String(past.back):''} onChange={setBack} options={pasts.map(p=>({value:String(p.back),label:`${p.back} years ago (${Math.floor(p.year)})`}))}/>
   :live?<SliderField label="Years you’ll stay" tone="proposal" unit="years" min={1} max={30} value={horizon} onChange={v=>setHorizon(Math.min(30,Math.max(1,Math.round(v))))} effect={stayEffect} info={<Info title="Years you’ll stay">How long you live in the home before selling. Selling costs come off at the end, so a short stay favors renting.</Info>}/>
   :<div className="ui-whatif-horizon"><span className="ui-label">Years ahead</span><SegmentedControl label="Years ahead" options={d.horizons.map(y=>[String(y),`${y} years`] as const)} value={String(horizon)} onChange={v=>setHorizon(+v)}/></div>}
  {asksPayment&&mode==='ahead'&&<SliderField label={COPY.decision.payment} tone="portfolio" prefix="$" step={50} min={0} max={Math.max(10000,Math.ceil(asset.loan*.03/1000)*1000)} value={paid??NaN} onChange={edit(setPaid)} info={<Info title={COPY.decision.payment}>{COPY.decision.paymentInfo}</Info>}/>}
  {asksPayment&&mode==='ahead'&&<SliderField label={COPY.decision.mortgageRate} tone="portfolio" unit="%" min={0} max={15} step={.125} value={asset.rate*100} onChange={edit((v:number)=>setPaidRate(v/100))} info={<Info title={COPY.decision.mortgageRate}>{COPY.decision.mortgageRateInfo(pct(picked.rate))}</Info>}/>}
 </div>;
 const toggle=<SegmentedControl label="Looking back or ahead" options={[['back','Looking back'],['ahead','Looking ahead']]} value={mode} onChange={v=>onMode(v as 'back'|'ahead')}/>;
 // The Cash flow section (issue 494) is drawn into the page's one Fine print (`flowSlot`), from the same inputs as the results.
 let outcome:JSX=null;
 let basics:JSX=null,priced=true,homeProblem="";
 const layout=(outputs:JSX,assumptions?:JSX,wanted=shown,flow?:JSX,message=false)=>{
  const payMissing=guided&&!sheltered&&!profile,priceMissing=guided&&(!priced||!!homeProblem),ready=message||wanted&&!payMissing&&!priceMissing;
  return <><Card className="ui-whatif" aria-labelledby="whatif-title">{guided&&outcome&&ready?<div className="review-outcome" aria-live="polite"><h2 id="whatif-title" ref={top0} tabIndex={-1}>{asset.name} · {asset.owner||"Household"} · {sheltered?COPY.decision.sheltered:'After tax'}</h2>{outcome}</div>:title}
  <InputsPanel heading={guided?COPY.decision.check:"Inputs"} level={3}>{toggle}{controls()}{!message&&basics}
   {!ready&&<>{(payMissing||priceMissing)&&<p className="ui-caption" id="whatif-needs">{homeProblem||COPY.decision.needs(payMissing,priceMissing)}</p>}<button type="button" className="ui-panel-go" disabled={payMissing||priceMissing} aria-describedby={payMissing||priceMissing?'whatif-needs':undefined} onClick={show}>{COPY.decision.show}</button></>}
   {guided&&assumptions?<Disclosure title={COPY.decision.adjust}>{assumptions}</Disclosure>:assumptions}</InputsPanel>
  <OutputsSection heading={guided?(mode==="ahead"?"Projected outcomes":"Historical comparison"):"Outputs"} level={3} ready={ready}>{outputs}</OutputsSection>
 </Card>{ready&&flow&&flowSlot?createPortal(flow,flowSlot):null}</>;};
 const rentRate=tax.ordinary+tax.niit+tax.state,rentWords=tax.niit&&tax.niitRoom?`${pct(tax.ordinary+tax.state)} (${pct(tax.niit)} more above the income line)`:undefined;
 const savings=asset.kind==='cash',isProperty=(k:Key)=>option[k]!=='market'&&!(k==='keep'&&(savings||asset.kind==='account'));
 const flowOf=(inp:Inputs,rate:(k:Key)=>number,first:string,note:string)=><CashFlow first={first} note={note} lossUse={lossUse} rentGrowth={inp.rentGrowth} rentRate={rentRate} rentWords={rentWords} year={i=>Math.floor(years0)+i}
  specs={keys.map(k=>({key:k,label:label[k],role:ROLE[k],rows:cashflow(inp,option[k],rate(k)),property:isProperty(k),growth:rate(k),rentGrowth:option[k]==='res'?inp.res.rentGrowth:undefined,closing:option[k]==='res'?closingPaid:0,deferred:option[k]==='res'?deferred:0,interest:savings&&k==='keep',home:(live&&k==='dest')||(keepingHome&&k==='keep'),housing:keepingHome,fair:live&&!keepingHome,...(live&&k==='dest'&&resLoan>PMI_STOP_LTV*buyPrice+PMI_TOLERANCE?{pmi:(res.pmi??0)*resLoan,pmiBelow:PMI_STOP_LTV*buyPrice}:{})} as FlowSpec))}/>;
 const missing=(msg:string)=>layout(<StatusMessage kind="missing">{msg}</StatusMessage>,undefined,true,undefined,true);
 if(asset.growth.startsWith('stock:'))return missing('No company price history is available for a fair single-stock range or crash test. We can’t compare keeping these shares with selling them.');
 if(keepingHome&&mode==='back')return missing('Historical housing costs and rent saved are unavailable. Choose Looking ahead to adjust them.');
 if(mode==='ahead'&&asset.loan>0&&!asset.payment)return missing(COPY.decision.paymentNeeded);
 if(asksPayment&&asset.payment<=asset.loan*asset.rate)return missing(COPY.decision.paymentLow(money(asset.loan*asset.rate/12)));
 if(asset.growth.startsWith('own:')&&!data.growth[asset.growth]&&mode==='ahead')return missing('No matched account and S&P 500 payment history is available for this estimate.');
 const first=source.spy?.from?.slice(0,7),last=source.spy?.to?.slice(0,7);
 const span=first&&last?(Number(last.slice(0,4))-Number(first.slice(0,4)))*12+Number(last.slice(5))-Number(first.slice(5)):0;
 if(mode==='ahead'&&(!(span>120)||keys.some(k=>{
  if(k==='keep'&&asset.kind==='cash')return false;
  const r=source[k];
  return !r||r.from?.slice(0,7)!==first||r.to?.slice(0,7)!==last||
   (scoped&&(r.windows??0)<2)||![r.lo,r.mid,r.hi,r.worst].every(Number.isFinite)||r.lo>r.mid||r.mid>r.hi;
 })))return missing('Not enough shared history for a 10-year range. Choose another comparison.');
 if(keys.some(k=>!source[k])&&!(mode==='back'&&asset.kind==='account'))return missing('Growth history is unavailable for this choice.');
 // Residential purchase (issue 513): price = cash down (what the sale leaves) + loan. Set the price and the loan follows, or the loan and
 // the price follows. Rent is dollars a month; until set it starts at the default share of the price.
 // Closing costs come out of the cash the sale leaves: the cash down is that cash less them, and the price is (cash + loan) / (1 + closing).
 const startPrice=price??buyDef?.price??null,resLoan=startPrice!=null?Math.max(0,startPrice*(1+closing)-cash):loan??Math.max(0,Math.round(cash/10000)*10000),resPrice=startPrice??(cash+resLoan)/(1+closing);
 const buyPrice=(cash+resLoan)/(1+closing),closingPaid=buyPrice*closing;
 const rentMonth=keepingHome&&live?(income??base.income)/12:rent??buyDef?.rent??Math.round(Math.max(0,buyPrice)*d.res.yield/12/10)*10;
 const res={loan:resLoan,rate:rate??d.res.rate,term:term??d.res.term,income:rentMonth*12,rentGrowth:resRentUp??d.rentGrowth,building:d.res.building,life:d.res.life,runCost:resCost??d.runCost??0,sellCost:sell,closing,exchange,costSeg:seg?segShare:0,bonus:d.res.bonus??BONUS_RATE,...(live?{primary:true,exclusion:married?HOME_EXCLUSION_MARRIED:HOME_EXCLUSION_SINGLE,std:STD[status??'single'],propTax:propIn??d.res.propTax??PROPERTY_TAX,pmi:pmiIn??d.res.pmi??PMI_RATE,moving:movingIn??d.res.moving??MOVING_COST,renterIns:keepingHome?0:(insIn??RENTER_INSURANCE)*12,deposit:keepingHome?0:depIn??SECURITY_DEPOSIT}:{})},rentGrowth=rentUp??d.rentGrowth,dividend=divIn??d.dividend??0,cashReturn=cashIn??d.cashReturn??0;

 const pctField=(text:string,v:number,set:(v:number)=>void,[min,max,step]:[number,number,number],tone:Tone,info?:JSX,name?:string,effect?:JSX)=><SliderField info={info} label={text} name={name} tone={tone} value={v*100} unit="%" min={min} max={max} step={step} onChange={x=>set(x/100)} effect={effect}/>;
 const RUN_COST_INFO=<Info title="Running costs a year">Property tax, insurance, repairs, management and HOA, as a share of the property’s value.</Info>;
 const top=Math.max(500000,Math.ceil(Math.max(0,cash)*4/100000)*100000),rentTop=(month:number)=>Math.max(5000,Math.ceil(month*3/1000)*1000);
 if(guided&&live&&asset.kind==='account'){
  homeProblem=cash<=0?'No proceeds remain after selling this account.':
   price==null||price<=0||rent==null?'Enter the purchase price and monthly rent you would avoid.':
   buyPrice>price+.01?'This model uses the entire account. Choose a smaller account or a higher purchase price.':
   cash<=closingPaid?'Sale proceeds do not cover closing costs.':
   resLoan>0&&rate==null?'Set the mortgage rate to compare borrowing costs.':'';
 }
 priced=dest!==RES||startPrice!==0&&buyPrice>0&&Number.isFinite(buyPrice);
 const rateField=()=>pctField('Loan rate',res.rate,edit(setRate),[2,12,.125],'proposal',undefined,'Loan rate');
 const runField=()=>pctField('Running costs a year',res.runCost,edit(setResCost),[0,5,.1],'proposal',live?<Info title="Running costs a year">Property tax, insurance and upkeep, as a share of the home’s value. It is money you spend, not deducted as a rental’s would be; the property-tax part can lower your income tax, see Property tax a year.</Info>:RUN_COST_INFO,'Residential: running costs a year');
 const purchase=(priceEffect?:JSX)=><>
    <SliderField label="Purchase price" tone="proposal" prefix="$" step={10000} min={0} max={top} value={resPrice} onChange={edit(v=>{setPrice(v);setLoan(null);})} effect={priceEffect} info={<Info title="Purchase price">Cash down plus the loan. Change it and the loan follows; change the loan and the price follows.</Info>}/>
    <div className="ui-facts"><div><small>Cash down</small><b>{money(cash-closingPaid)}</b></div>{guided&&<div><small>Borrowed</small><b>{money(res.loan)}</b></div>}{closing>0&&<div><small>Closing costs<Info title="Closing costs paid">The closing-cost share of the price, paid out of the sale proceeds.</Info></small><b>{money(closingPaid)}</b></div>}</div>
    {!homeProblem&&price!=null&&price*(1+closing)<cash&&<p className="ui-caption">All the cash goes into the {live?'home':'property'}, so this uses a price of {money(buyPrice)} and no loan.</p>}
    {!(keepingHome&&live)&&<SliderField label={live?'Rent you stop paying a month':'Rent a month'} name="Residential: rent a month" tone="proposal" prefix="$" step={100} min={0} max={rentTop(live?Math.max(rentMonth,3000):top*d.res.yield/12/3)} value={rentMonth} onChange={edit(setRent)} info={<Info title={live?'Rent you stop paying':'Residential rent'}>{live?'What you pay in rent now, a month. It is money you no longer spend, so it counts as a saving, not income: no tax on it. It rises by the yearly rent increase.':'Dollars a month before running costs, loan payments and tax. Starts at a typical yield on the purchase price until you set it.'}</Info>}/>}
   </>;
 const payFields=()=><RateFields previewBracket={!guided} id="whatif-pay" status={status} digits={pay} onStatus={edit(v=>{setStatus(v);setMarried(v==='mfj');setTax(t=>t?.state!=null?{state:t.state}:null);})} onDigits={edit(v=>{setPay(v);setTax(t=>t?.state!=null?{state:t.state}:null);})} onEnter={show}/>;
 const stateField=(fx?:JSX)=>pctField('State rate',tax.state,edit((v:number)=>setTax({...taxIn,state:v})),[0,15,.1],'neutral',<Info title="State rate">{`Applies to the gain on sale in every option, to the S&P 500’s dividends each year and to rent, after running costs, in both property choices. ${pct(d.tax.state)} is a flat placeholder.`}</Info>,undefined,fx);
 if(guided)basics=<>
  {!sheltered&&<fieldset className="ui-fieldset ui-whatif-group" data-tone="neutral"><legend>{COPY.decision.taxes}</legend>{payFields()}{stateField()}</fieldset>}
  {dest===RES&&<fieldset className="ui-fieldset ui-whatif-group" data-tone="proposal"><legend>{COPY.decision.property(live)}</legend><p className="ui-caption">{COPY.decision.propertyHint}</p>{purchase()}{res.loan>0&&rateField()}{runField()}</fieldset>}
 </>;

 if(mode==='back'){
  if(!past)return missing(asset.kind==='account'&&!asset.growth.startsWith('stock:')?'Its replay is below: check the account and show results.':'No purchase history to replay for this asset.');
  // A past loan balance is worked out from the saved payment; without one the replay would pay $0 (issue 1187).
  if(!picked.payment&&(picked.loan>0||past.loan>0))return missing(COPY.decision.pastPayments);
  const n=past.back,actual:Record<Key,number|undefined>={keep:Math.pow(asset.value/past.value,1/n)-1,dest:source.dest?.back?.[String(n)],spy:source.spy?.back?.[String(n)]};
  if(keys.some(k=>actual[k]==null||!Number.isFinite(actual[k]!)))return missing(`Not enough history to look back ${n} years for this choice.`);
  const inp:Inputs={asset:base,horizon:n,tax,res,rentGrowth:d.rentGrowth,dividend,lossUse,cashReturn:0};
  const g=Object.fromEntries(keys.map(k=>[k,{lo:actual[k]!,mid:actual[k]!,hi:actual[k]!}])) as Record<Key,Range>;
  const paths=ranges(inp,g,k=>option[k as Key]),end=(k:Key)=>paths[k].mid[n],vs:Key=live&&!keepingHome?'spy':'keep';
  const years=Array.from({length:n+1},(_,i)=>years0+i);
  return layout(<>
   <Takeaway tone={end('dest')>=end(vs)?'up':'down'}>{live?headlineHome(end('dest')-end(vs),'today'):headline(dest,asset,end('dest')-end('keep'),'today',mix)}</Takeaway>
   <p className="ui-caption">Actual growth since {Math.floor(years0)}, smoothed, after tax. Hindsight.</p>{shelterNote}{taxNote}
   <BandChart years={years} highlight="dest" label={`After-tax value of each choice from ${Math.floor(years0)} to today, on actual growth`} bands={keys.map(k=>({key:k,label:label[k],role:ROLE[k],...paths[k]}))}/>
   <DataTable label="After-tax value today"><thead><tr><th>Today, after tax</th><th>Value</th><th><IRR/></th></tr></thead>
    <tbody>{keys.map(k=><tr key={k} data-tone={ROLE[k]} aria-current={k==='dest'||undefined}><th>{label[k]}</th><td><b>{money(end(k))}</b></td><td>{paths[k].mid[0]>0&&end(k)>0?pct(Math.pow(end(k)/paths[k].mid[0],1/n)-1):'—'}</td></tr>)}</tbody></DataTable>
  </>,undefined,shown,flowOf(inp,k=>actual[k]!,'Start','Each year as if sold at its end, on the actual growth since the start: hindsight. The last row is the figure in the results table. Dollars are rounded.'));
 }

 const growth=Object.fromEntries(keys.map(k=>{const s=source[k]!,m=mids[k==='dest'&&dest===SPY_KEY?'spy':k]??s.mid,shift=m-s.mid;return [k,{lo:s.lo+shift,mid:m,hi:s.hi+shift,worst:(s.worst??s.lo)+shift,crash:s.crash}];})) as Record<Key,Range&{worst:number}>;
 const inp0:Inputs={asset:{...base,income:income??base.income,runCost:keepCost??base.runCost,...(keepingHome?{std:STD[status??(asset.exclusion===HOME_EXCLUSION_SINGLE?"single":"mfj")]}:{})},horizon,tax,taxToday,res,rentGrowth,dividend,lossUse,cashReturn};
 // A fair renter (issue 774): renting (and keeping the cash) invests what owning costs more, the owner what it costs less, from the home's middle case.
 const inp=keepingHome?withHousing(inp0,growth.keep.mid,(growth.spy??growth.dest).mid,dest===RES?growth.dest.mid:undefined):live?withRenter(inp0,growth.dest.mid,growth.spy.mid):inp0;
 // The answer for a home: the rent a month below which renting comes out ahead; each base slider shows it across its own range.
 const be=live&&!keepingHome?breakEvenRent(inp0,growth.dest.mid,growth.spy.mid):null;
 const effect=(min:number,max:number,cur:number,what:string,at:(x:number)=>{inp:Inputs;home?:number;spy?:number})=>{if(!live||keepingHome)return null;
  const xs=Array.from({length:11},(_,i)=>min+(max-min)*i/10),ys=xs.map(x=>{const c=at(x);return breakEvenRent(c.inp,c.home??growth.dest.mid,c.spy??growth.spy.mid,20000,24).rent;});
  return <Sparkline values={ys} at={(cur-min)/(max-min||1)} label={`Break-even rent across ${what}: ${money(Math.round(ys[0]/10)*10)} to ${money(Math.round(ys[10]/10)*10)} a month`}/>;};
 const priceRes=(p:number)=>({...res,loan:Math.max(0,p*(1+closing)-cash)});
 stayEffect=effect(1,30,horizon,'stays of 1 to 30 years',y=>({inp:{...inp0,horizon:y}}));
 // The NYT-style cost table (issue 774), in the Fine print: what buying and renting each cost over the stay, middle case.
 const costs=live&&!keepingHome?costTable(inp,growth.dest.mid,growth.spy.mid):null;
 const COST_ROWS=[['initial','Initial costs','Buying: the cash down, closing and moving costs. Renting: the security deposit.'],
  ['recurring','Recurring costs','Buying: loan payments, running costs and PMI, less the income tax the deductions save. Renting: rent and renter’s insurance.'],
  ['opportunity','Opportunity cost','What the other side’s money earned in the S&P 500, after tax, while it was tied up here: for buying, what renting earned investing the cash down and every extra cost; for renting, what the owner earned investing the years owning cost less.'],
  ['proceeds','Net proceeds','What you get back at the end, taken off. Buying: the sale less selling costs, the loan left and tax. Renting: the deposit.']] as const;
 const costEl=costs&&<section className="ui-cashflow" aria-labelledby="whatif-costs"><h3 id="whatif-costs" className="ui-cashflow-title">What buying and renting cost</h3>
  <p className="ui-caption">Middle case, over {horizon===1?'1 year':`${horizon} years`}, dollars as paid. Total: initial plus recurring plus opportunity cost, less net proceeds. Renting’s total less buying’s is buying’s lead at the end.</p>
  <DataTable label="What buying and renting cost"><thead><tr><th>Over the stay</th><th data-tone="proposal">Buying</th><th data-tone="benchmark">Renting</th></tr></thead>
   <tbody>{COST_ROWS.map(([f,text,body])=><tr key={f}><th><Term title={text} body={body}>{text}</Term></th>{(['buy','rent'] as const).map(s=><td key={s}>{(f==='proceeds'?'−':'')+money(Math.round(costs[s][f]))}</td>)}</tr>)}
    <tr><th>Total cost</th>{(['buy','rent'] as const).map(s=><td key={s}><b>{money(Math.round(costs[s].total))}</b></td>)}</tr></tbody></DataTable></section>;
 const paths=ranges(inp,growth,k=>option[k as Key]),tests=stress(inp,growth,k=>option[k as Key]);
 const years=Array.from({length:horizon+1},(_,i)=>years0+i),endYear=Math.floor(years0+horizon);
 const at=(k:Key)=>({lo:paths[k].lo[horizon],hi:paths[k].hi[horizon]}),vs:Key=live&&!keepingHome?'spy':'keep',gap=paths.dest.mid[horizon]-paths[vs].mid[horizon];
 const shortHistory=!!(first&&last&&(+last.slice(0,4)*12 + +last.slice(5))-(+first.slice(0,4)*12 + +first.slice(5))<240);
 const basisWords=sheltered?COPY.decision.sheltered.toLowerCase():'all after tax';
 const line=cash<=0?'Selling today would not cover the loan and tax.':shortHistory?`Middle case, ${basisWords}. Under two full 10-year periods.`:overlaps(at('dest'),at(vs))?`Middle case, ${basisWords}. Projected ranges overlap.`:`Middle case, ${basisWords}. Ranges do not overlap.`;
 // Every line is what you hold less its loan until it is sold; a sale is one vertical step to what is left after tax and costs (C03).
 const line0=(k:Key,g:number)=>{const rows=cashflow(inp,option[k],g),v=rows.map(r=>r.value-r.loan+r.kept+r.earned),last=rows[horizon];
  return {path:v.map((x,t)=>t===horizon?last.cash:x),before:v[horizon],tax:last.saleTax,fees:last.sellCost};};
 const start=base.value-base.loan,feesToday=base.value*(base.sellCost??0)+(option.dest==='res'?closingPaid:0),taxDue=Math.max(0,base.value-base.value*(base.sellCost??0)-base.loan-cash);
 const drawn=Object.fromEntries(keys.map(k=>{const lo=line0(k,growth[k].lo),mid=line0(k,growth[k].mid),hi=line0(k,growth[k].hi),before:NonNullable<Band['before']>={};
  if(mid.before-mid.path[horizon]>=1)before[horizon]={lo:lo.before,mid:mid.before,hi:hi.before};
  if(k!=='keep'&&start-mid.path[0]>=1)before[0]={lo:start,mid:start,hi:start};
  return [k,{lo:lo.path,mid:mid.path,hi:hi.path,before,tax:mid.tax,fees:mid.fees}];})) as Record<Key,{lo:number[];mid:number[];hi:number[];before:NonNullable<Band['before']>;tax:number;fees:number}>;
 const niitToday=tax.niit&&!exchange&&!sheltered?proceeds(base,{...taxToday,niit:0})-cash:0;
const why=keys.map(k=>{const b=breakdown(inp,option[k],growth[k].mid),r={start:Math.round(b.start),growth:Math.round(b.growth),rent:Math.round(b.rent),costs:Math.round(b.costs),closing:Math.round(b.closing),selling:Math.round(b.selling),rentTax:Math.round(b.rentTax),divTax:Math.round(b.divTax),cashReturn:Math.round(b.cashReturn),paydown:Math.round(b.paydown),budget:Math.round(b.budget??0),end:Math.round(b.end)};
  // Tax takes the rounding, so each column adds up to the middle figure as shown.
  return {k,property:isProperty(k),...r,tax:r.start+r.growth+r.rent+r.paydown+r.cashReturn+r.budget-r.costs-r.rentTax-r.divTax-r.closing-r.selling-r.end};});
 const WHY=[['Start today','start'],['Closing costs','closing'],['Price growth','growth'],[keepingHome?'Rent saved or received less payments':'Rent less loan payments','rent'],[live?'Running costs, PMI and moving':'Running costs','costs'],[keepingHome?'Home tax savings or rental tax':live?'Mortgage-interest tax saved':'Tax on rent','rentTax'],['Return on cash','cashReturn'],[savings?'Tax on interest and dividends':'Dividend tax','divTax'],['Loan paid down','paydown'],['Selling costs','selling'],['Tax on sale','tax'],[keepingHome?'Shared budget':'Owning’s extra costs, invested','budget']] as const,WHY_SHOWN=WHY.filter(([,f])=>f!=='budget'||live||keepingHome);
 const signed=(v:number)=>v>0?'+'+money(v):v<0?'−'+money(-v):money(0);
 const cellOf=(w:typeof why[number],f:typeof WHY[number][1])=>f==='budget'||(keepingHome&&f==='cashReturn')?signed(w[f]):(!w.property&&(f==='rent'||f==='costs'||f==='rentTax'||f==='cashReturn'||f==='paydown'||f==='selling'))||(w.property&&f==='divTax')||(f==='closing'&&w.k!=='dest')?'—':f==='start'?money(w.start):f==='tax'?signed(-w.tax):f==='costs'?signed(-w.costs):f==='rentTax'?signed(-w.rentTax):f==='divTax'?signed(-w.divTax):f==='closing'?signed(-w.closing):f==='selling'?signed(-w.selling):signed(w[f]);
 // Assumptions sliders (issue 556): bounds in shown units; dollar bounds come from today's cash and rent, never the live value, so a thumb never jumps.
 // The cap rate under a property's rent and running costs: read-only, from today's rent, value and rate.
 const capRate=(rent:number,value:number,cost:number,tone:Tone)=><div className="ui-facts" data-tone={tone}><div><small>Cap rate<Info title="Cap rate">Yearly rent after running costs, divided by the property’s price. A common way to compare rental properties; higher means more income per dollar.</Info></small><b>{pct(capRateOf(rent,value,cost))}</b></div></div>;
 const loans:Record<Key,boolean>={keep:asset.loan>0,dest:option.dest==='res'&&res.loan>0,spy:false};
 // Each stress cell says the rate(s) it used and the tax paid on selling at the end.
 // The shared window keeps the comparison fair but can miss a bad decade one series lived through: this row uses each series' own full history (C05).
 const native:Record<Key,Range|undefined>={keep:data.growth[asset.growth],dest:destRange,spy:data.growth.spy};
 const full=Object.fromEntries(keys.map(k=>{const n=native[k],shift=growth[k].mid-source[k]!.mid;return [k,n?.worst==null?undefined:{worst:Math.min(n.worst+shift,growth[k].worst),from:n.from,to:n.to,from10:n.worst+shift<=growth[k].worst?n.worstFrom:source[k]!.worstFrom,to10:n.worst+shift<=growth[k].worst?n.worstTo:source[k]!.worstTo}];})) as Record<Key,{worst:number;from?:string;to?:string;from10?:string;to10?:string}|undefined>;
 const longest=keys.every(k=>full[k]&&full[k]!.worst>-1)&&keys.some(k=>full[k]!.worst<growth[k].worst-5e-5)?stress(inp,Object.fromEntries(keys.map(k=>[k,{mid:growth[k].mid,worst:full[k]!.worst}])) as Record<Key,{mid:number;worst:number}>,k=>option[k as Key]):null;
 type Test='mid'|'worst'|'longest'|'crash'|'refi';
 const used=(k:Key,t:Test)=>{const g=growth[k],series=t==='worst'?g.worst:t==='longest'?full[k]!.worst:t==='crash'?[g.crash!,...Array(horizon-1).fill(g.mid)]:g.mid;
  const loanRate=option[k]==='keep'?asset.rate:res.rate;
  const rates=t==='worst'?`Growth ${pct(g.worst)} a year, all ${horizon} years.${COPY.stress.stretch(source[k]!.worstFrom,source[k]!.worstTo)}`:t==='longest'?`Growth ${pct(full[k]!.worst)} a year, all ${horizon} years.${COPY.stress.stretch(full[k]!.from10,full[k]!.to10)}${COPY.stress.history(full[k]!.from,full[k]!.to)}`:t==='crash'?`Growth ${pct(g.crash!)} in year one, then ${pct(g.mid)} a year.`:`Growth ${pct(g.mid)} a year.`+(t==='refi'?` Loan rate ${pct(loanRate)}, then ${pct(loanRate+REFI_TEST.add)} from year ${REFI_TEST.year}.`:'');
  const b=breakdown(t==='refi'?{...inp,refi:REFI_TEST}:inp,option[k],series);
  return `${rates} ${b.selling>0?`Selling costs: ${money(b.selling)}. `:''}Tax on sale: ${money(b.tax)}.${Math.round(b.rentTax)!==0?((live&&k==='dest'||keepingHome&&k==='keep')?` Mortgage-interest tax saved: ${money(-b.rentTax)}.`:` Tax on rent: ${money(b.rentTax)}.`):''}${b.divTax>0?` Tax on ${savings&&k==='keep'?'interest':'dividends'}: ${money(b.divTax)}.`:''}`;};
 const ROWS:Record<Test,string>={mid:'Middle case',worst:COPY.stress.worst(first??'',horizon),longest:COPY.stress.longest(horizon),crash:'2008-style crash in year one',refi:`Loan rate +${REFI_TEST.add*100} points at year ${REFI_TEST.year}`};
 const cell=(k:Key,t:Test,has=true)=>{const v=t==='longest'?longest?.[k].worst??null:tests[k][t];if(v==null||!has)return <td key={k}>—</td>;
  const figure=<Term title={`${label[k]}: ${ROWS[t].toLowerCase()}`} body={used(k,t)}>{money(v)}</Term>;
  return <td key={k}>{t==='mid'?<b>{figure}</b>:<>{figure}<span className="ui-caption ui-whatif-delta"> {v>=tests[k].mid?'+':'−'}{short(v-tests[k].mid)}</span></>}</td>;};
 // Base assumptions (issue 735) show open with no heading: growth for each choice and, for a residential destination, the price, the cash down
 // and the rent. Everything else (the sale's tax: federal long-term rate, NIIT, state rate, moved here 2026-12-13; loan, rate, term, costs, rent on the kept
 // asset, dividends, the rent tax and the rest of the shared levers) sits in the collapsed "Advanced assumptions" section below them.
 const growthEffect=(k:Key)=>live&&(k==='dest'||k==='spy')?effect(-.1,.15,growth[k].mid,`${k==='dest'?'the home’s':'the S&P 500’s'} growth from −10% to 15%`,x=>({inp:inp0,...(k==='dest'?{home:x}:{spy:x})})):null;
 const growthField=(k:Key)=><SliderField effect={growthEffect(k)} info={<Info title={label[k]}>{source[k]!.from?`${source[k]!.label??source[k]!.source??label[k]}: ${pct(source[k]!.lo)}–${pct(source[k]!.hi)}, 10th–90th percentile of rolling 10-year returns, ${source[k]!.from.slice(0,7)}–${source[k]!.to?.slice(0,7)}.`:`${source[k]!.label??source[k]!.source??label[k]}: ${pct(source[k]!.lo)}–${pct(source[k]!.hi)} a year.`}</Info>} label="Growth a year, middle case" name={`${label[k]}: growth a year, middle case`} tone={ROLE[k] as Tone} value={growth[k].mid*100} unit="%" min={-10} max={15} step={.1} onChange={x=>setMids({...mids,[k==='dest'&&dest===SPY_KEY?'spy':k]:x/100})}/>;
 const legend=(k:Key,note=true)=><legend><i className="ui-swatch" aria-hidden="true"/><span><small>{KICKER[k]}</small>{label[k]}{note&&holds(k)}</span></legend>;
 const dividendOn=(k:Key)=>option[k]==='market'&&!sheltered&&(k==='spy'||dest===SPY_KEY);
 const baseGroup=(k:Key)=><fieldset key={k} className="ui-fieldset ui-whatif-group" data-tone={ROLE[k]}>{legend(k)}
   {growthField(k)}
   {k==='dest'&&option.dest==='res'&&<>
    {live&&!guided&&<CheckRow tone="proposal" checked={married} onChange={v=>{setMarried(v);setStatus(v?'mfj':'single');setTax(null);}} title={<>Married, filing jointly<Info title="Gain left out of tax">{`When you sell a home you have lived in, the first ${money(HOME_EXCLUSION_SINGLE)} of gain is not taxed for a single filer, and ${money(HOME_EXCLUSION_MARRIED)} for a married couple filing jointly. Switch this on for the larger figure. It also sets the standard deduction ${money(STD.single)} single, ${money(STD.mfj)} married, that the mortgage-interest deduction has to beat.`}</Info></>}/>}
    {!guided&&purchase(effect(0,top,resPrice,`prices from $0 to ${short(top)}`,p=>({inp:{...inp0,res:priceRes(p)}})))}
   </>}
  </fieldset>;
 const advGroup=(k:Key)=>{const home=k==='dest'&&option.dest==='res';
  if((k!=='keep'||!sellsAsset)&&!home&&!dividendOn(k))return null;
  return <fieldset key={k} className="ui-fieldset ui-whatif-group" data-tone={ROLE[k]}>{legend(k,false)}
   {dividendOn(k)&&pctField('Dividends a year',dividend,setDiv,[0,4,.1],ROLE[k] as Tone,<Info title="Dividends a year">The part of a fund’s return paid out in cash each year. In a taxable account it is taxed every year, here at the long-term rate, then reinvested. Some dividends are taxed at the higher ordinary rate.</Info>,'S&P 500: dividends a year')}
   {k==='keep'&&<>
    <SliderField label={keepingHome?"Rent saved a month":"Rent a month"} name={`${asset.name}: ${keepingHome?"rent saved":"rent"} a month`} tone="portfolio" prefix="$" step={100} min={0} max={rentTop(base.income/12)} value={(income??base.income)/12} onChange={v=>setIncome(v*12)} info={keepingHome?<Info title="Rent saved">Uses your saved rent or an estimate of 0.4% of home value each month. Set the monthly rent for a comparable home. This saving is untaxed.</Info>:<Info title="Rent">Dollars a month before running costs, loan payments and tax, as it is today. Your figures.</Info>}/>
    {inp.asset.runCost!=null&&<>{pctField('Running costs a year',inp.asset.runCost,setKeepCost,[0,5,.1],'portfolio',RUN_COST_INFO,`${asset.name}: running costs a year`)}
     {!keepingHome&&capRate(inp.asset.income,inp.asset.value,inp.asset.runCost,'portfolio')}</>}
    {inp.asset.income>0&&pctField('Rent increase a year',rentGrowth,setRentUp,[0,10,.1],'portfolio',<Info title="Rent increase a year">How much this rent rises each year. A placeholder, not a forecast.</Info>,`${asset.name}: rent increase a year`)}
    {asset.loan>0&&horizon>REFI_TEST.year&&res.loan<=0&&<CheckRow tone="portfolio" checked={refiOn} onChange={setRefi} title={<>{COPY.stress.refi}<Info title={COPY.stress.refi}>{COPY.stress.refiInfo}</Info></>}/>}
   </>}
   {home&&<>
    <SliderField label="Loan" tone="proposal" prefix="$" step={10000} min={0} max={top} value={res.loan} onChange={edit(v=>{setLoan(v);setPrice(null);})} info={<Info title="Loan on the purchase">Default: a loan as big as the cash down, at a typical 30-year rate. Change it and the price follows.</Info>}/>
    {!guided&&rateField()}
    <SliderField label="Term" name="Loan term" tone="proposal" unit="years" min={1} max={40} value={res.term} onChange={setTerm}/>
    {pctField('Closing costs',closing,setClose,[0,5,.25],'proposal',<Info title="Closing costs">Loan fees, title, escrow and inspections when you buy, as a share of the price. Paid from the sale proceeds and added to your cost basis.</Info>,'Residential: closing costs')}
    {!guided&&runField()}
    {pctField('Rent increase a year',res.rentGrowth,setResRentUp,[0,10,.1],'proposal',<Info title="Rent increase a year">How much this rent rises each year. A placeholder, not a forecast.</Info>,'Residential: rent increase a year')}
    {live&&pctField('Property tax a year',Math.min(res.propTax!,res.runCost),setProp,[0,3,.05],'proposal',<Info title="Property tax a year">{`The part of the running costs that is property tax, as a share of the home’s value. With the loan interest it can be deducted from income tax if that beats the standard deduction; the state and local tax deduction is capped at ${money(SALT_CAP)} (the 2025 law; the lower cap for high incomes is not modelled). It cannot exceed the running costs.`}</Info>,'Residential: property tax a year')}
    {live&&pctField('PMI a year',res.pmi!,setPmi,[0,2,.05],'proposal',<Info title="PMI (private mortgage insurance)">{`Charged on the loan when you put down less than 20%: a yearly share of the original loan, until the loan falls to ${Math.round(PMI_STOP_LTV*100)}% of the purchase price, then it stops. Not deducted from tax. ${resLoan>PMI_STOP_LTV*buyPrice+.5?'Your loan is above that, so PMI applies.':'Your loan is at or under that, so there is no PMI.'}`}</Info>,'Residential: PMI a year')}
    {live&&<SliderField label="Moving costs" name="Residential: moving costs" tone="proposal" prefix="$" step={500} min={0} max={20000} value={res.moving!} onChange={setMoving} info={<Info title="Moving costs">Paid once, when you buy: movers, deposits, set-up. It counts as cash out on day one and is not tax deductible.</Info>}/>}
    {!live&&capRate(res.income,resPrice,res.runCost,'proposal')}
    {!live&&<CheckRow tone="proposal" checked={segOn} onChange={setSegOn} title={<>Cost segregation<Info title="Cost segregation">An engineering study splits the building into parts that wear out faster (appliances, flooring, landscaping), so more of the cost is deducted in the first years. More of it is taxed back when you sell. Needs a study and a tax adviser.</Info></>}/>}
    {!live&&segOn&&pctField('Short-life share',segShare,setSegIn,[0,Math.round(COST_SEG_MAX*100),1],'proposal',<Info title="Short-life share">{`The share of the building the study treats as short-life parts. ${pct(res.bonus)} of it is deducted in year one as bonus depreciation, a placeholder: the rate depends on the law and on when the property is placed in service. Any rest is spread over 7 years; the other parts depreciate over ${d.res.life} years. Short-life depreciation is taxed as ordinary income at the rate on rent when sold; the rest at the recapture rate.`}</Info>,'Residential: short-life share')}
    {res.loan>0&&horizon>REFI_TEST.year&&<CheckRow tone="proposal" checked={refiOn} onChange={setRefi} title={<>{COPY.stress.refi}<Info title={COPY.stress.refi}>{COPY.stress.refiInfo}</Info></>}/>}
    {canExchange&&<CheckRow tone="proposal" checked={exOn} onChange={setEx} title={<>1031 exchange<Info title="1031 exchange">Swap one investment property for another and pay no tax on the sale now. The tax is deferred until you sell the new property. Strict deadlines and rules apply; ask a tax adviser.</Info></>}/>}
    {exchange&&<div className="ui-facts"><div><small>Tax deferred<Info title="Tax deferred">The tax today’s sale would owe without the exchange. It is not paid now; it falls due, with depreciation recaptured from both properties, when the new property is sold.</Info></small><b>{money(deferred)}</b></div></div>}
   </>}
  </fieldset>;};
 const assumptions=<>
  <div className="ui-whatif-levers">
   {keys.map(baseGroup)}
  </div>
  {!advOpen&&<p className="ui-whatif-more"><button type="button" className="ui-link-button" aria-expanded={false} onClick={()=>setAdvOpen(true)}>Want to fine-tune the What if forecast further?</button></p>}
  <Disclosure title="Advanced assumptions" variant="section" open={advOpen} onOpenChange={setAdvOpen}>
   <div className="ui-whatif-levers">
    {keys.map(advGroup)}
    {!sheltered&&<fieldset className="ui-fieldset ui-whatif-group" data-tone="neutral"><legend><i className="ui-swatch" aria-hidden="true"/><span><small>The same for every choice</small>Tax on sale</span></legend>
     {!guided&&payFields()}
     <SelectField label="Federal long-term rate" info={<Info title="Federal long-term rate">Federal tax on long-term gains, applied to gains on every sale and to dividends taxed at the long-term rate. Starts at the band your pay reaches; a larger gain pays the higher bands.</Info>} value={String(tax.federal)} onChange={v=>setTax({...taxIn,federal:+v})} options={[{value:'0',label:'0%'},{value:'0.15',label:'15%'},{value:'0.2',label:'20%'}]}/>
     <SelectField label={COPY.tax.niitLabel} info={<Info title="Net investment income tax">An extra 3.8% federal tax on investment income, including gains on sale, dividends and rent after costs, on the part that takes your income above $250K filing jointly ($200K single).</Info>} value={tax.niitRoom!=null&&tax.niit>0?'auto':tax.niit>0?'all':'none'} onChange={v=>setTax({...taxIn,niit:v==='auto'?undefined:v==='all'})} options={[...(room.niitRoom!=null?[{value:'auto',label:COPY.tax.niitAuto}]:[]),{value:'all',label:COPY.tax.niitAll},{value:'none',label:COPY.tax.niitNone}]}/>
     {!guided&&stateField(effect(0,.15,tax.state,'state rates from 0% to 15%',x=>({inp:{...inp0,tax:{...tax,state:x},taxToday:{...taxToday,state:x}}})))}
    </fieldset>}
    {!sheltered&&<fieldset className="ui-fieldset ui-whatif-group" data-tone="neutral"><legend><i className="ui-swatch" aria-hidden="true"/><span><small>The same for every choice</small>Tax and rent increase</span></legend>
     <SelectField label={live||keepingHome?'Federal tax bracket':'Federal rate on rent'} info={live||keepingHome?<Info title="Federal tax bracket">{`The federal rate on your last dollar of income. If the loan interest and property tax (property tax up to ${money(SALT_CAP)}, interest on the first ${money(MORTGAGE_DEBT_CAP)} of the loan) come to more than your standard deduction, the excess is taken off your income, so it saves this rate on it. Also the rate that cash you keep is taxed at. Adjust this rate to override the estimate.`}</Info>:<Info title="Federal rate on rent">Federal income tax on rent, in both property choices: each year’s rent less that year’s running costs, loan interest and depreciation. A loss is carried forward or credited, as Rental losses says. Adjust this rate to override the estimate.</Info>} value={String(tax.ordinary)} onChange={v=>setTax({...taxIn,ordinary:+v})} options={[{value:'0',label:'0%'},{value:'0.1',label:'10%'},{value:'0.12',label:'12%'},{value:'0.22',label:'22%'},{value:'0.24',label:'24%'},{value:'0.32',label:'32%'},{value:'0.35',label:'35%'},{value:'0.37',label:'37%'}]}/>
     {!live&&<p className="ui-caption">Depreciation recapture {Math.round(tax.recapture*100)}%<Info title="Depreciation recapture">{`Federal rate on depreciation taken on investment property, paid when it is sold. ${base.depreciation?`${money(base.depreciation)} taken on ${asset.kind==='account'?asset.name:theName(asset.name.toLowerCase())} so far, an estimate.`:`None taken on ${asset.kind==='account'?asset.name:theName(asset.name.toLowerCase())} so far.`} Both property choices keep depreciating (80% of the price, straight-line over ${d.res.life} years residential, 39 commercial), which shelters rent and adds to this at sale.${seg?' With Cost segregation on, depreciation on the short-life parts is taxed as ordinary income at the rate on rent instead.':''}${base.exclusion?` The first ${short(base.exclusion)} of gain on a home you live in is not taxed.`:''}`}</Info></p>}
     {live&&!keepingHome&&<SliderField label="Renter’s insurance a month" tone="neutral" prefix="$" step={5} min={0} max={100} value={res.renterIns!/12} onChange={setIns} info={<Info title="Renter’s insurance">What renting a similar home costs on top of the rent, a month. Owning saves it too; it rises with the rent. A placeholder.</Info>}/>}
     {live&&!keepingHome&&<SliderField label="Security deposit" tone="neutral" unit="months" step={.5} min={0} max={3} value={res.deposit!} onChange={setDep} info={<Info title="Security deposit">Months of today’s rent paid to the landlord when you move in and returned when you leave, with no return on it, so renting gives up what it would have earned.</Info>}/>}
     {!live&&(option.dest==='res'||(!keepingHome&&base.income>0))&&<SelectField label="Rental losses" info={<Info title="Rental losses">When rent after costs, interest and depreciation is negative, the loss can lower your other taxes only if your income is under about $150K or you’re a real-estate professional. Otherwise it carries forward and lowers tax when you sell. One switch for both properties; income limits are not worked out. Using a loss each year saves the tax sooner, and that cash earns Return on cash, so it often ends higher. It can end lower when your bracket now is below your bracket in the year you sell. A loss only lowers this year’s taxable income to zero; the rest carries forward.</Info>} value={lossUse} onChange={v=>setLoss(v as LossUse)} options={[{value:'now',label:'Use each year'},{value:'carry',label:'Carry forward to sale'}]}/>}
     {!live&&!keepingHome&&(option.dest==='res'||base.income>0||base.loan>0)&&pctField('Return on cash a year',cashReturn,setCashIn,[0,CASH_RETURN_MAX*100,.25],'neutral',<Info title="Return on cash a year">What rent kept and tax saved earn until the end, e.g. in a savings account or Treasury bills. Taxed each year.</Info>)}
     {(sellsAsset||option.dest==='res')&&pctField('Selling costs',sell,setSell,[0,10,.5],'neutral',<Info title="Selling costs">Agent commission and transfer tax when a property is sold, as a share of the price. Lowers the taxable gain too.</Info>)}
    </fieldset>}
   </div>
  </Disclosure>
 </>;
 const alternative=live&&!keepingHome?'Rent and invest':label[vs];
 const reverse=(['lo','hi'] as const).find(c=>(paths.dest[c][horizon]-paths[vs].mid[horizon])*gap<0);
 outcome=<>{cash>0&&<Takeaway tone={gap>=0?'up':'down'}>{be?headlineBreakEven(be,horizon):headline(live?HOME:dest,asset,gap,horizon,mix)}</Takeaway>}
 {cash>0&&guided&&shortHistory&&<p className="ui-caption">{COPY.decision.shortHistory}</p>}
 {cash>0&&guided&&!be?<span className="ui-sr">{COPY.decision.range(overlaps(at('dest'),at(vs)))}</span>:<p className="ui-caption">{cash>0&&live&&!keepingHome?`At your ${money(rentMonth)} rent, buying could finish ${Math.abs(gap)<500?'about even with':`${short(gap)} ${gap>0?'ahead of':'behind'}`} renting and investing; middle case, after tax.`:line}</p>}{shelterNote}
 {!sheltered&&asset.growth.startsWith('own:')&&<p className="ui-caption">The account and market alternatives use the same assumed dividend yield of {pct(dividend)}.</p>}
 {cash>0&&<>
  <DollarPlot label={guided?"Middle and range":`${sheltered?COPY.decision.sheltered:'After tax'} · middle and range`} rows={(['dest',vs] as Key[]).map(k=>({
   name:k===vs?alternative:label[k],role:ROLE[k],value:paths[k].mid[horizon],range:[at(k).lo,at(k).hi]
  }))}/>
  <Insight><strong>When to revisit</strong> · {reverse?
   `At ${pct(growth.dest[reverse])} annual growth for ${label.dest}, the lead switches to ${gap>0?alternative:label.dest} by ${money(Math.abs(paths.dest[reverse][horizon]-paths[vs].mid[horizon]))}. ${alternative} stays at its middle case.`:
   `Check again if your ${horizon}-year horizon changes. ${gap===0?'The middle cases are tied.':'Neither displayed growth endpoint for '+label.dest+' reverses the result against '+alternative+' at its middle case.'}`}
  </Insight>
  {first&&last&&<p className="ui-caption">{COPY.decision.history(first,last)}</p>}
 </>}
 <Disclosure title="History, rates and assumptions">
 <p className="ui-caption">Shared history · {first} to {last}. Rolling 10-year returns. Losses can exceed the worst result in this period. The crash test uses separate 2008–09 data.</p>{taxNote}
 {keepingHome&&<p className="ui-caption">Renting is the baseline. Keeping saves {money(inp.asset.income/12)} a month, with {pct(inp.asset.runCost??0)} yearly running costs. Adjust both under Advanced assumptions. Each choice uses the same budget and invests spare cash at the middle S&amp;P 500 rate. Moving to a rental excludes deposits and insurance.</p>}
 </Disclosure>
 </>;
 return layout(<>
 {!initialAsset&&outcome}
 <BandChart years={years} highlight="dest" label={`Each choice from ${Math.floor(years0)} to ${endYear}, middle line and range: holdings less loans until sold${sheltered?'':', then cash after tax and costs'}`} bands={keys.map(k=>({key:k,label:label[k],role:ROLE[k],...drawn[k]}))}/>
 <p className="ui-caption">{COPY.decision.chart} {exchange?'':COPY.decision.saleToday(taxDue,feesToday,tax.state>0)} {niitToday>=.5&&COPY.tax.niitToday(niitToday)} {COPY.decision.saleEnd(endYear,keys.filter(k=>drawn[k].tax+drawn[k].fees>=.5).map(k=>({name:label[k],tax:drawn[k].tax,fees:drawn[k].fees})),tax.state>0)}</p>
 <DataTable label={`${sheltered?'Account':'After-tax'} value in ${endYear}`}><thead><tr><th>In {endYear}, {sheltered?COPY.decision.sheltered.toLowerCase():'after tax'}</th><th>Low</th><th>Middle</th><th>High</th></tr></thead>
  <tbody>{keys.map(k=><tr key={k} data-tone={ROLE[k]} aria-current={k==='dest'||undefined}><th>{label[k]}{holds(k)}</th><td>{money(paths[k].lo[horizon])}</td><td><b>{money(paths[k].mid[horizon])}</b></td><td>{money(paths[k].hi[horizon])}</td></tr>)}</tbody></DataTable>
 <Disclosure title="How the middle cases add up">
 <DataTable label={`How each middle case adds up by ${endYear}`}><thead><tr><th>Middle case, {endYear}</th>{keys.map(k=><th key={k} data-tone={ROLE[k]}>{label[k]}{holds(k)}</th>)}</tr></thead>
  <tbody>{WHY_SHOWN.map(([text,f])=><tr key={f}><th>{text}</th>{why.map(w=><td key={w.k}>{cellOf(w,f)}</td>)}</tr>)}
  <tr><th>Cash after sale</th>{why.map(w=><td key={w.k}><b>{money(w.end)}</b></td>)}</tr></tbody></DataTable>
 </Disclosure>
 {seg&&(()=>{const yr1=cashflow(inp,'res',growth.dest.mid)[1],carried=lossUse==='carry'&&(yr1?.carried??0)>0;
  return <p className="ui-caption">Cost segregation: {money(yr1?.depreciation??0)} of depreciation in year one, which lowers tax on rent early. {carried?'Rental losses carries the extra deduction forward to later rent and the sale, so it earns no Return on cash until then; Use each year takes it as cash now.':'The tax saved is cash that earns Return on cash.'} The short-life part is taxed back as ordinary income when the property is sold, so Tax on sale in the residential column is higher.</p>;})()}
 {exchange&&<p className="ui-caption">1031 exchange: no tax on today’s sale ({money(deferred)} deferred), so Tax on sale in the residential column is higher: it includes that gain and depreciation recaptured from both properties.</p>}
 <DataTable label={`Stress tests: ${sheltered?'account':'after-tax'} value in ${endYear}`}><thead><tr><th>Stress test, {endYear}</th>{keys.map(k=><th key={k} data-tone={ROLE[k]}>{label[k]}{holds(k)}</th>)}</tr></thead>
  <tbody>{(['mid','worst','longest','crash','refi'] as const).filter(t=>t==='longest'?!!longest:t==='refi'?refiOn&&keys.some(k=>loans[k]):true).map(t=><tr key={t}><th>{ROWS[t]}</th>{keys.map(k=>cell(k,t,t!=='refi'||loans[k]))}</tr>)}</tbody></DataTable>
 <p className="ui-caption">{COPY.stress.decades(keys.map(k=>({name:label[k],from:source[k]!.worstFrom,to:source[k]!.worstTo})))}{longest&&<> {COPY.stress.decadesFull(keys.map(k=>({name:label[k],from:full[k]!.from10,to:full[k]!.to10})))}</>}</p>
 </>,assumptions,shown,<>{costEl}{flowOf(inp,k=>growth[k].mid,'Today','Middle case, each year as if sold at its end. The last row is the Middle figure in the tables above; Low, High and the stress tests run the same rows at other growth rates. Dollars are rounded.')}</>);
}
/** Fine-print lines for the what-if (the page's one Fine print). */
export const WHATIF_FINE_PRINT=['What if is hypothetical: past growth rates replayed forward, not a forecast.',
 'Every choice is valued after tax, the same way, as if sold that year: federal, investment income and state tax on the gain, and on depreciation taken as recapture. Looking ahead draws the kept asset at its value less the loan, plus rent kept (after loan payments), until a sale at the end pays that tax; looking back values it after tax. Selling today repays the loan first. A residential purchase is paid for with the cash the sale leaves plus its loan.',
 'Selling costs (agent commission and transfer tax, a share of the price) come off the price of any property sold, today or at the end, before tax, and lower the taxable gain too; the S&P 500 and other portfolios have none, and neither does a business or an account sold today. Closing costs (loan fees, title, escrow and inspections, a share of the price) are paid when residential is bought, out of the sale proceeds, so the cash down is smaller for the same loan; they are added to what the property cost, which lowers the gain at sale. Both are placeholders, not quotes.',
 'Rent is a dollar amount a month before running costs, raised by a yearly increase set for each property (it does not follow the property’s value). Running costs are a yearly share of the property’s value (property tax, insurance, repairs, management and HOA together; each property has its own, a placeholder), so they grow with its value; they come off the rent each year, and the S&P 500 has none. Rent less running costs, loan payments (principal included) and tax is added up each year; a shortfall is money you add, and that cash earns Return on cash (below). Loan paid down adds the principal back. Start today is value less loan; after a sale, also less tax. Portfolios include dividends; property growth is price only, so rent counts once.',
 'Tax on rent, the same in both property choices: each year’s rent less that year’s running costs, loan interest and depreciation, at the federal rate on rent plus NIIT plus state, paid out of the rent. A year when rent after costs, interest and depreciation is negative is a rental loss: set by Rental losses, it is either carried forward (the default; it lowers the tax on later rent, and what is left lowers the tax on the sale, at the same rate as rent) or used that year to lower other tax at that rate. It is one switch for both properties, with no income limit or $25K cap worked out. Using it each year lowers that year’s taxable income to zero at most, and the rest carries forward. It puts the tax saved in your hands sooner, where it earns Return on cash, so it often ends higher; it can end lower when a loss saves tax at a low bracket now instead of a higher one in the year of the sale. The S&P 500 has no rental loss. A property depreciates straight-line on 80% of its price (27.5 years residential, 39 commercial) until that is used up; the kept property from what it has taken so far, the residential purchase from its price. Each year’s depreciation lowers the basis, so the sale taxes it back at the recapture rate. The S&P 500’s dividends (a share of its return, a placeholder yield) are taxed each year at the long-term rate plus NIIT plus state, then reinvested and added to what it cost, so the sale taxes only the rest of the gain; any other portfolio you pick uses the same yield.',
 'Cost segregation (offered only on a residential purchase, looking ahead; off by default): an engineering study splits the building into parts that wear out faster (appliances, flooring, landscaping). The short-life share of the building (25% as a starting point, 0–40%) is deducted in year one as bonus depreciation (100% of it, a placeholder: the rate depends on the law and on when the property is placed in service) and any rest over 7 years, a simplification of the 5, 7 and 15-year classes; the other parts depreciate over 27.5 years as before. A year-one loss follows Rental losses. When the property is sold, the short-life depreciation is taxed back as ordinary income at the federal rate on rent plus NIIT plus state (equipment-type property), and the rest at the recapture rate. The tax saved early earns Return on cash only when it is cash early: with Rental losses on Use each year (or rent large enough to use the deduction), deducting sooner is worth more the higher that return, and at 0% nothing extra. A loss carried forward to the sale earns nothing, so there the study only adds tax at the sale. The study costs money and is not included; it needs a tax adviser. State rules on bonus depreciation, passive-loss limits and a 1031 exchange’s own timing rules are not modelled.',
 'Return on cash (the same for every choice; a placeholder near a savings or Treasury-bill rate, 0–8%): each year’s cash from a property (rent kept after running costs, loan payments and tax on rent; a tax credit from a rental loss used now or from bonus depreciation counts as cash in) is put to work at that rate until the end, and what it earns is added to the ending value. Money you put in when rent falls short counts as cash out and loses the same return. The return is taxed each year at the rate on rent (federal plus NIIT plus state), a simplification: tax-free or deferred accounts are not modelled. A year’s cash starts earning the year after. The S&P 500 has no yearly cash from the property; its dividends are already taxed and reinvested, so this does not change it. Looking back counts no return on cash.',
 'Stress tests: each choice’s lowest rolling 10-year annual return within the shared period, applied every year of the horizon, and, where a choice’s own history holds a lower stretch, that one too; its worst 12 months of 2008–09 as year one, then the middle case. Only if you ask for it: any loan refinanced 2 points higher in year 5, paid off over the months it had left.',
 'Tax on a sale’s gain: the gain stacks on your other income this year, so the part that reaches the 15% and 20% long-term bands is taxed there. The 3.8% investment tax applies to the smaller of your investment income and what pay and gains together put above the line ($200,000 single or head of household, $250,000 joint, $125,000 married filing separately). Rates you set by hand stay flat. A sale today also counts this year’s investment income, with short- and long-term results netted as on the tax return. Later sales use today’s bands and pay alone. Depreciation already taken is taxed at your own bracket, never above 25%. State tax is one flat rate on the whole gain.',
 'A 1031 exchange (offered only when the asset to sell is a rental or commercial property and residential is bought; off by default) swaps one investment property for another and defers the tax: today’s sale pays none (selling costs still apply), the gain is taken off the new property’s basis, and the depreciation already taken carries over, so the sale at the end pays the long-term rate on the rest of the gain and the recapture rate on both properties’ depreciation. The new property depreciates 80% of its new basis over 27.5 years. Strict deadlines and rules apply; ask a tax adviser. Cash taken out of the swap (boot) is not modelled.',
 'Buy a home to live in (against the S&P 500 and keeping the cash): the rent you stop paying is a saving, so it is not taxed and it grows with the yearly rent increase; running costs (property tax, insurance, upkeep) and the loan payments are money you spend, and, the property tax and loan interest together, can lower your income tax: each year, interest on the first $750,000 of the loan plus property tax (the state and local tax deduction, capped at $40,000, the 2025 law; the lower cap for high incomes and state income tax are not modelled), less the standard deduction for your filing status, at your federal bracket, and nothing when they do not beat it; a home is not depreciated, so a sale has no recapture. On a sale, up to $250,000 of gain is not taxed for a single filer ($500,000 for a married couple filing jointly), added to what the home cost as for any home here; it assumes you have lived in it two of the last five years. Selling and closing costs and the loan work as for any purchase. Renting is treated fairly (issue 774): both sides spend the same money. Renting invests the cash down, the closing and moving costs, and each year owning costs more than the rent (with renter’s insurance), the difference, in the S&P 500 at its growth, with its dividends taxed each year and the gain taxed at the end; keeping the cash puts the same money in the cash, at its growth. Each year owning costs less, the owner invests the difference in the S&P 500 the same way, at its middle case. Those yearly amounts are worked out once, on the home’s middle case, and used for every range and stress test. Renting pays a security deposit (1 month of rent as a placeholder) today and gets it back at the end with no return, and renter’s insurance ($15 a month, a placeholder) rises with the rent. The headline is the break-even rent: the rent a month at which buying and renting end even after the years you stay, middle case, found by trying rents until the two meet; renting a similar home for less comes out ahead. The small line under each base slider is that break-even rent across the slider’s range. Keeping cash earns a placeholder savings rate. With less than 20% down, private mortgage insurance (PMI, a yearly share of the original loan, 0.7% as a placeholder) is charged until the loan falls to 80% of the purchase price; it is not deducted. Moving costs (a placeholder $3,000) are paid once, at purchase, and count as cash out on day one. Gifts from relatives, inflation and the chance you sell sooner are not modelled.',
 'Not modelled: the income phase-out of the $25K passive-loss allowance and its cap (losses are all used now or all carried), losses carried across properties, cash taken out of a 1031 exchange, inflation, the cost of a cost-segregation study, state rules on bonus depreciation.',
 'Growth ranges use only the selected assets and S&P 500. Cash uses a savings assumption. The crash test uses separate 2008–09 observations where available. A business uses small US companies as a stand-in; account estimates shift the S&P 500 range by the return gap with identical payments since opening. No company history means no stock projection.',
 'Retirement accounts (IRAs and 401(k)s): a sale inside one owes no capital gains tax, so the account and what it buys, an S&P 500 or other portfolio, are valued with no tax; residential property is not offered, since taking money out of the account is not modelled (withdrawals are taxed by the kind of account, and penalties apply before 59½). Company stock: each vest lot’s cost is its value at vesting (already taxed as pay), so only the rise since is a gain; a sale today taxes lots held a year or less at the ordinary rate (as the Company stock card does), a sale a year or more away at the long-term rate, assuming no new vests.',
 'Looking back uses what actually happened, as one steady rate a year: hindsight. Its IRR runs from the cash a sale at the start would have left to the value today, with rent and any shortfall counted at the end. The asset’s own past value is an estimate (purchase price grown evenly to today’s).'];
