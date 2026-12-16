import {DollarPlot,Insight} from './ui/Evidence';
// WHAT IF ANALYSIS (issue 463): pick one asset to sell and where the money goes (the page's one portfolio dropdown, plus
// residential real estate); keeping it is the baseline. "Looking ahead" runs today's figures forward 5, 10 or 15 years as
// ranges, with levers and stress tests; "Looking back" replays the same choice from 5 or 10 years ago on what actually
// happened (hindsight). Figures from whatif-model.ts, which mirrors src/ufo/whatif_forward.py. Nothing here moves money.
import {useState,type ReactNode} from 'react';
import {createPortal} from 'react-dom';
import {Card,SelectField,SegmentedControl,SliderField,Disclosure,DataTable,StatusMessage,Takeaway,CheckRow,type Role,type Tone,type Option as SelectOption} from './ui/components';
import {BandChart,Sparkline} from './ui/charts';
import {InputsPanel,OutputsSection} from './ui/ChoiceGate';
import {money} from './ui/format';
import {Info,Term,IRR,BenchmarkInfo} from './ui/definitions';
import {CashFlow,type FlowSpec} from './WhatIfCashFlow';
import {HOME_EXCLUSION_SINGLE,PMI_TOLERANCE,PMI_RATE,PMI_STOP_LTV,MOVING_COST,PROPERTY_TAX,SALT_CAP,MORTGAGE_DEBT_CAP,CASH_RETURN_MAX,capRateOf,SELLING_KINDS,EXCHANGE_KINDS,deferredTax,ranges,stress,proceeds,held,breakdown,cashflow,comparisonRanges,withHousing,withRenter,breakEvenRent,costTable,RENTER_INSURANCE,SECURITY_DEPOSIT,REFI_TEST,LOSS_USE,COST_SEG_SHARE,COST_SEG_MAX,BONUS_RATE,type LossUse,type Option,type WhatIfData,type WhatIfAsset,type Range,type Tax,type Inputs} from './whatif-model';
import {RateFields} from './Tax';
import {STD,NIIT_AT,NIIT_RATE,federalRates,type Rate,type Status} from './tax-model';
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
const short=(n:number)=>{const a=Math.abs(n);return a>=1e6?'$'+(a/1e6).toFixed(2)+'M':'$'+Math.round(a/1e3)+'K';};
const pct=(r:number)=>(r*100).toFixed(1)+'%';
export const words=(s:string)=>s.trim().split(/\s+/).filter(Boolean).length;
/** 'the office condo', 'the studio' (never 'the the studio'). */
const theName=(name:string)=>{return /^(the|your|my|our|his|her|their) /i.test(name)?name[0].toLowerCase()+name.slice(1):'the '+name;};
const now=(asof:string)=>+asof.slice(0,4)+(+asof.slice(5,7)-1)/12;

/** Where the money goes, in a few words: 'a rental property', 'the S&P 500', 'US large cap 60/40'. */
export function destWords(dest:string,mix?:Pick<Mix,'name'|'key'>){return dest===HOME?'a home to live in':dest===RES?'a rental property':mix?.key===SPY_KEY?'the S&P 500':(mix?.name.split(' · ')[0]??'the portfolio');}
/** The destination dropdown's options: residential real estate, then the page's portfolios in their own order and groups. */
export function destOptions(mixes:Pick<Mix,'key'|'name'|'group'>[]):SelectOption[]{return [{value:RES,label:'Residential investment property',group:'Real estate'},{value:HOME,label:'Buy a home to live in',group:'Real estate'},...mixes.map(m=>({value:m.key,label:m.name,group:m.group??'Portfolios'}))];}

/** The headline (16 words at most): the sale named first, then the dollar result against keeping, middle case. `when` is the horizon in years looking ahead ("leaves you $78K worse off in 10 years") or 'today' looking back ("Had you sold ..., you'd be $78K better off today"). Within $500 it says about even. */
export function headline(dest:string,asset:Pick<WhatIfAsset,'name'>&{kind?:string},gap:number,when:number|'today',mix?:Pick<Mix,'name'|'key'>){
 const back=when==='today',evenish=Math.abs(gap)<500,off=gap>0?'better':'worse';
 const say=(d:string,k:string)=>back
  ?`Had you sold ${k} for ${d}, you'd be ${evenish?'about even':`${short(gap)} ${off} off`} today`
  :`Selling ${k} for ${d} ${evenish?'ends about even':`leaves you ${short(gap)} ${off} off`} in ${when} years`;
 let text=say(destWords(dest,mix),asset.kind==='account'?asset.name:theName(asset.name.toLowerCase()));
 if(words(text)>16)text=say(destWords(dest,mix),'it');
 if(words(text)>16)text=say('the portfolio','it');
 return text;
}
/** The headline when a home you will live in is set against the S&P 500 (16 words at most): the dollar gap in the middle case. */
export function headlineHome(gap:number,when:number|'today'){
 const back=when==='today',evenish=Math.abs(gap)<500,off=gap>0?'better':'worse';
 return back?`Had you bought a home, you'd be ${evenish?'about even with':`${short(gap)} ${off} off than`} the S&P 500 today`:`Buying a home ${evenish?'ends about even with':`leaves you ${short(gap)} ${off} off than`} the S&P 500 in ${when} years`;
}
/** The first-home headline (issue 774; 16 words at most): the rent a month below which renting a similar home comes out ahead over the stay, middle case. */
export function headlineBreakEven(be:{rent:number;kind:'cross'|'buy'|'rent'},years:number){
 const y=years===1?'1 year':`${years} years`;
 return be.kind==='buy'?`Buying comes out ahead over ${y}, whatever a similar home rents for`
  :be.kind==='rent'?`Renting comes out ahead over ${y} unless a similar home rents above ${money(be.rent)} a month`
  :`Renting a similar home for under ${money(Math.floor(be.rent/10)*10)} a month comes out ahead over ${y}`;
}
/** True when two low–high ranges overlap. */
export const overlaps=(a:{lo:number;hi:number},b:{lo:number;hi:number})=>a.lo<=b.hi&&b.lo<=a.hi;

type Props={primaryOwner?:string;sampleRate?:Rate;initialAsset?:string;data?:WhatIfData;mixes:Mix[];dest:string;onDest(v:string):void;mode:'back'|'ahead';onMode(v:'back'|'ahead'):void;onAsset?(a:WhatIfAsset):void;shown?:boolean;onShow?():void;flowSlot?:HTMLElement|null;bench?:{benchmarks:[string,string][];benchmarkHolds?:Record<string,string>}};

export function WhatIf({primaryOwner,sampleRate,initialAsset,data,mixes,dest:pick,onDest,mode,onMode,onAsset,shown:held_,onShow,flowSlot,bench}:Props){
 const assets=(data?.assets??[]).map(a=>primaryOwner&&(!a.owner||a.owner==='You')?{...a,owner:primaryOwner}:a);
 const [id,setId]=useState(initialAsset??assets[0]?.id??''),[back,setBack]=useState(''),[horizon,setHorizon]=useState(10);
 const [mids,setMids]=useState<Partial<Record<Key,number>>>({}),[married,setMarried]=useState(sampleRate?.status==='mfj');
 const [status,setStatus]=useState<Status|null>(sampleRate?.status??null);
 const [pay,setPay]=useState(sampleRate?String(sampleRate.pay):'');
 const [taxIn,setTax]=useState<{federal:number;ordinary:number;niit:boolean;state:number}|null>(null);
 // Inputs on top, Outputs below (issue 495): results stay hidden behind a faded stand-in until "Show results", as the old
 // Looking back did (ChoiceGate's pieces). The page may hold `shown` so its Fine print follows it.
 const [advOpen,setAdvOpen]=useState(false),[own,setOwn]=useState(false),shown=held_??own,show=()=>{setOwn(true);onShow?.();};
 const [loan,setLoan]=useState<number|null>(null),[price,setPrice]=useState<number|null>(null),[rate,setRate]=useState<number|null>(null),[term,setTerm]=useState<number|null>(null),[rent,setRent]=useState<number|null>(null),[income,setIncome]=useState<number|null>(null),[rentUp,setRentUp]=useState<number|null>(null),[keepCost,setKeepCost]=useState<number|null>(null),[resCost,setResCost]=useState<number|null>(null),[divIn,setDiv]=useState<number|null>(null),[sellIn,setSell]=useState<number|null>(null),[closeIn,setClose]=useState<number|null>(null),[exOn,setEx]=useState(false),[lossUse,setLoss]=useState<LossUse>(LOSS_USE),[segOn,setSegOn]=useState(false),[segIn,setSegIn]=useState<number|null>(null),[cashIn,setCashIn]=useState<number|null>(null),[pmiIn,setPmi]=useState<number|null>(null),[movingIn,setMoving]=useState<number|null>(null),[propIn,setProp]=useState<number|null>(null),[insIn,setIns]=useState<number|null>(null),[depIn,setDep]=useState<number|null>(null);
 const title=<div className="ui-card-header"><div><h2 id="whatif-title">What if</h2></div></div>;
 if(!data||!assets.length)return <Card>{title}<StatusMessage kind="missing">Add a property or business to compare choices.</StatusMessage></Card>;
 const asset=assets.find(a=>a.id===id)??assets[0],d=data.defaults,sheltered=!!asset.sheltered;
 // Taking money out of a retirement account to buy a property is not modelled, so the S&P 500 stands in for residential there (issue 681).
 // A home you will live in (the first-home story) is the residential purchase with `primary` on; an asset that carries `buy` opens on it.
 const want=(pick&&(pick===RES||pick===HOME||mixes.some(m=>m.key===pick))?pick:'')||(asset.buy?HOME:RES),sellable=!(sheltered&&(want===RES||want===HOME)),live=want===HOME&&sellable,dest=!sellable?(mixes.some(m=>m.key===SPY_KEY)?SPY_KEY:mixes[0]?.key??SPY_KEY):live?RES:want,mix=mixes.find(m=>m.key===dest);
 const buyDef=live?asset.buy:undefined;
 const shelterNote=sheltered?<p className="ui-caption">{SHELTERED_NOTE}</p>:null;
 const pasts=asset.past??[],past=mode==='back'?(pasts.find(p=>String(p.back)===back)??pasts[0]):undefined;
 // Selling costs (issue 564) apply to a property sold, not to a business or an account; closing costs (issue 515) to the residential purchase.
 const sell=sellIn??d.sellCost??0,closing=closeIn??d.closeCost??0,sellsAsset=SELLING_KINDS.includes(asset.kind);
 const base={...(past?{...asset,...past}:asset),sellCost:sellsAsset?sell:0},years0=past?past.year:now(data.asof);
 const keepingHome=asset.kind==='home';
 const profile=status&&pay!==''?{status,pay:+pay}:null;
 const rates=profile?federalRates(profile):d.tax;
 const tax:Tax={federal:taxIn?.federal??rates.federal,ordinary:taxIn?.ordinary??rates.ordinary,niit:(taxIn?.niit??(profile?profile.pay>=NIIT_AT[profile.status]:d.tax.niit>0))?NIIT_RATE:0,state:taxIn?.state??d.tax.state,recapture:d.tax.recapture};
 const taxNote=!sheltered&&<p className="ui-caption">
  {asset.owner||'Household'} · {taxIn?'Adjusted assumptions':profile?(sampleRate?.status===status&&sampleRate.pay===+pay?'Tax tab sample applied to this owner':'From the filing status and pay entered here'):'Assumed rates · set filing status and pay under Advanced assumptions when looking ahead'}.
  {` Federal gains ${pct(tax.federal)}, ordinary income ${pct(tax.ordinary)} before investment income. Assumed NIIT ${pct(tax.niit)} and state ${pct(tax.state)}. Rates stay fixed even if a large sale would change brackets or trigger NIIT. Adjust rates under Advanced assumptions. Edits here apply only to this scenario.`}
 </p>;
 const taxNow={federal:tax.federal,ordinary:tax.ordinary,niit:tax.niit>0,state:tax.state};
 // 1031 exchange (issue 562): offered only when the asset sold is investment property and the purchase is residential; looking ahead only (looking back replays a plain sale).
 const canExchange=EXCHANGE_KINDS.includes(asset.kind)&&dest===RES&&!live,exchange=canExchange&&exOn&&mode==='ahead';
 // Cost segregation (issue 561): a residential purchase only, looking ahead only, off by default.
 const seg=dest===RES&&!live&&segOn&&mode==='ahead',segShare=segIn??d.res.costSegShare??COST_SEG_SHARE;
 const cash=proceeds(base,tax,exchange),deferred=exchange?deferredTax(base,tax):0;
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
 const pickAsset=(v:string)=>{setId(v);setMids({});setTax(null);setStatus(sampleRate?.status??null);setMarried(sampleRate?.status==='mfj');setPay(sampleRate?String(sampleRate.pay):"");setBack('');setLoan(null);setPrice(null);setRent(null);setIncome(null);setKeepCost(null);const a=assets.find(x=>x.id===v);if(a)onAsset?.(a);};
 // A home you will live in (issue 774): how long you stay is a base input with its own effect curve (set once the inputs are known).
 let stayEffect:JSX=null;
 const controls=()=><div className="ui-whatif-controls">
  <SelectField label="Asset to sell" value={asset.id} onChange={pickAsset} options={assets.map(a=>({value:a.id,label:a.owner?`${a.name} · ${a.owner}`:a.name}))}/>
  <SelectField label="Asset to buy" tone="proposal" value={live?HOME:dest} onChange={v=>{setMids({});onDest(v);}} options={destOptions(mixes).filter(o=>!(sheltered&&(o.value===RES||o.value===HOME)))}/>
  {mode==='back'?<SelectField label="Start" value={past?String(past.back):''} onChange={setBack} options={pasts.map(p=>({value:String(p.back),label:`${p.back} years ago (${Math.floor(p.year)})`}))}/>
   :live?<SliderField label="Years you’ll stay" tone="proposal" unit="years" min={1} max={30} value={horizon} onChange={v=>setHorizon(Math.min(30,Math.max(1,Math.round(v))))} effect={stayEffect} info={<Info title="Years you’ll stay">How long you live in the home before selling. Selling costs come off at the end, so a short stay favors renting.</Info>}/>
   :<div className="ui-whatif-horizon"><span className="ui-label">Years ahead</span><SegmentedControl label="Years ahead" options={d.horizons.map(y=>[String(y),`${y} years`] as const)} value={String(horizon)} onChange={v=>setHorizon(+v)}/></div>}
 </div>;
 const toggle=<SegmentedControl label="Looking back or ahead" options={[['back','Looking back'],['ahead','Looking ahead']]} value={mode} onChange={v=>onMode(v as 'back'|'ahead')}/>;
 // The Cash flow section (issue 494) is drawn into the page's one Fine print (`flowSlot`), from the same inputs as the results.
 let outcome:JSX=null;
 const layout=(outputs:JSX,assumptions?:JSX,ready=shown,flow?:JSX)=><><Card className="ui-whatif" aria-labelledby="whatif-title">{initialAsset&&outcome?<div className="review-outcome" aria-live="polite"><h2 id="whatif-title">{asset.name} · {asset.owner||"Household"} · After tax · {horizon} {horizon===1?"year":"years"}</h2>{outcome}</div>:title}
  <InputsPanel heading={initialAsset?"Compare choices":"Inputs"} level={3}>{toggle}{controls()}{initialAsset&&assumptions?<Disclosure title="Adjust growth, costs and taxes">{assumptions}</Disclosure>:assumptions}
   {!ready&&<button type="button" className="ui-panel-go" onClick={show}>Show results</button>}</InputsPanel>
  <OutputsSection heading={initialAsset?(mode==="ahead"?"Projected outcomes":"Historical comparison"):"Outputs"} level={3} ready={ready}>{outputs}</OutputsSection>
 </Card>{ready&&flow&&flowSlot?createPortal(flow,flowSlot):null}</>;
 const rentRate=tax.ordinary+tax.niit+tax.state;
 const flowOf=(inp:Inputs,rate:(k:Key)=>number,first:string,note:string)=><CashFlow first={first} note={note} lossUse={lossUse} rentGrowth={inp.rentGrowth} rentRate={rentRate} year={i=>Math.floor(years0)+i}
  specs={keys.map(k=>({key:k,label:label[k],role:ROLE[k],rows:cashflow(inp,option[k],rate(k)),property:option[k]!=='market',growth:rate(k),closing:option[k]==='res'?closingPaid:0,deferred:option[k]==='res'?deferred:0,home:(live&&k==='dest')||(keepingHome&&k==='keep'),housing:keepingHome,fair:live&&!keepingHome,...(live&&k==='dest'&&resLoan>PMI_STOP_LTV*buyPrice+PMI_TOLERANCE?{pmi:(res.pmi??0)*resLoan,pmiBelow:PMI_STOP_LTV*buyPrice}:{})} as FlowSpec))}/>;
 const missing=(msg:string)=>layout(<StatusMessage kind="missing">{msg}</StatusMessage>,undefined,true);
 if(asset.growth.startsWith('stock:'))return missing('No company price history is available for a fair single-stock range or crash test. We can’t compare keeping these shares with selling them.');
 if(keepingHome&&mode==='back')return missing('Historical housing costs and rent saved are unavailable. Choose Looking ahead to adjust them.');
 if(keepingHome&&asset.loan>0&&!asset.payment)return missing('Add the mortgage payment to compare housing costs.');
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
 const res={loan:resLoan,rate:rate??d.res.rate,term:term??d.res.term,income:rentMonth*12,building:d.res.building,life:d.res.life,runCost:resCost??d.runCost??0,sellCost:sell,closing,exchange,costSeg:seg?segShare:0,bonus:d.res.bonus??BONUS_RATE,...(live?{primary:true,exclusion:married?HOME_EXCLUSION_MARRIED:HOME_EXCLUSION_SINGLE,std:STD[status??'single'],propTax:propIn??d.res.propTax??PROPERTY_TAX,pmi:pmiIn??d.res.pmi??PMI_RATE,moving:movingIn??d.res.moving??MOVING_COST,renterIns:keepingHome?0:(insIn??RENTER_INSURANCE)*12,deposit:keepingHome?0:depIn??SECURITY_DEPOSIT}:{})},rentGrowth=rentUp??d.rentGrowth,dividend=divIn??d.dividend??0,cashReturn=cashIn??d.cashReturn??0;

 if(mode==='back'){
  if(!past)return missing(asset.kind==='account'&&!asset.growth.startsWith('stock:')?'Its replay is below: check the account and show results.':'No purchase history to replay for this asset.');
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
 const inp0:Inputs={asset:{...base,income:income??base.income,runCost:keepCost??base.runCost,...(keepingHome?{std:STD[status??(asset.exclusion===HOME_EXCLUSION_SINGLE?"single":"mfj")]}:{})},horizon,tax,res,rentGrowth,dividend,lossUse,cashReturn};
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
 const line=cash<=0?'Selling today would not cover the loan and tax.':shortHistory?'Middle case, after tax. Under two full 10-year periods.':overlaps(at('dest'),at(vs))?'Middle case, all after tax. Ranges overlap: no clear winner.':'Middle case, all after tax. Ranges do not overlap.';
 // The kept asset is drawn at its value less the loan, plus rent kept, until it is sold at the end; sell choices start at the cash left today.
 const drawn=live?paths:{...paths,keep:{lo:held(inp,growth.keep.lo),mid:held(inp,growth.keep.mid),hi:held(inp,growth.keep.hi)}};
const why=keys.map(k=>{const b=breakdown(inp,option[k],growth[k].mid),r={start:Math.round(b.start),growth:Math.round(b.growth),rent:Math.round(b.rent),costs:Math.round(b.costs),closing:Math.round(b.closing),selling:Math.round(b.selling),rentTax:Math.round(b.rentTax),divTax:Math.round(b.divTax),cashReturn:Math.round(b.cashReturn),paydown:Math.round(b.paydown),budget:Math.round(b.budget??0),end:Math.round(b.end)};
  // Tax takes the rounding, so each column adds up to the middle figure as shown.
  return {k,property:option[k]!=='market',...r,tax:r.start+r.growth+r.rent+r.paydown+r.cashReturn+r.budget-r.costs-r.rentTax-r.divTax-r.closing-r.selling-r.end};});
 const WHY=[['Start today','start'],['Closing costs','closing'],['Price growth','growth'],[keepingHome?'Rent saved or received less payments':'Rent less loan payments','rent'],[live?'Running costs, PMI and moving':'Running costs','costs'],[keepingHome?'Home tax savings or rental tax':live?'Mortgage-interest tax saved':'Tax on rent','rentTax'],['Return on cash','cashReturn'],['Dividend tax','divTax'],['Loan paid down','paydown'],['Selling costs','selling'],['Tax on sale','tax'],[keepingHome?'Shared budget':'Owning’s extra costs, invested','budget']] as const,WHY_SHOWN=WHY.filter(([,f])=>f!=='budget'||live||keepingHome);
 const signed=(v:number)=>v>0?'+'+money(v):v<0?'−'+money(-v):money(0);
 const cellOf=(w:typeof why[number],f:typeof WHY[number][1])=>f==='budget'||(keepingHome&&f==='cashReturn')?signed(w[f]):(!w.property&&(f==='rent'||f==='costs'||f==='rentTax'||f==='cashReturn'||f==='paydown'||f==='selling'))||(w.property&&f==='divTax')||(f==='closing'&&w.k!=='dest')?'—':f==='start'?money(w.start):f==='tax'?signed(-w.tax):f==='costs'?signed(-w.costs):f==='rentTax'?signed(-w.rentTax):f==='divTax'?signed(-w.divTax):f==='closing'?signed(-w.closing):f==='selling'?signed(-w.selling):signed(w[f]);
 // Assumptions sliders (issue 556): bounds in shown units; dollar bounds come from today's cash and rent, never the live value, so a thumb never jumps.
 const pctField=(text:string,v:number,set:(v:number)=>void,[min,max,step]:[number,number,number],tone:Tone,info?:JSX,name?:string,effect?:JSX)=><SliderField info={info} label={text} name={name} tone={tone} value={v*100} unit="%" min={min} max={max} step={step} onChange={x=>set(x/100)} effect={effect}/>;
 const RUN_COST_INFO=<Info title="Running costs a year">Property tax, insurance, repairs, management and HOA, as a share of the property’s value.</Info>;
 // The cap rate under a property's rent and running costs: read-only, from today's rent, value and rate.
 const capRate=(rent:number,value:number,cost:number,tone:Tone)=><div className="ui-facts" data-tone={tone}><div><small>Cap rate<Info title="Cap rate">Yearly rent after running costs, divided by the property’s price. A common way to compare rental properties; higher means more income per dollar.</Info></small><b>{pct(capRateOf(rent,value,cost))}</b></div></div>;
 const top=Math.max(500000,Math.ceil(Math.max(0,cash)*4/100000)*100000),rentTop=(month:number)=>Math.max(5000,Math.ceil(month*3/1000)*1000);
 const loans:Record<Key,boolean>={keep:asset.loan>0,dest:option.dest==='res'&&res.loan>0,spy:false};
 // Each stress cell says the rate(s) it used and the tax paid on selling at the end.
 type Test='mid'|'worst'|'crash'|'refi';
 const used=(k:Key,t:Test)=>{const g=growth[k],series=t==='worst'?g.worst:t==='crash'?[g.crash!,...Array(horizon-1).fill(g.mid)]:g.mid;
  const loanRate=option[k]==='keep'?asset.rate:res.rate;
  const rates=t==='worst'?`Growth ${pct(g.worst)} a year, all ${horizon} years.`:t==='crash'?`Growth ${pct(g.crash!)} in year one, then ${pct(g.mid)} a year.`:`Growth ${pct(g.mid)} a year.`+(t==='refi'?` Loan rate ${pct(loanRate)}, then ${pct(loanRate+REFI_TEST.add)} from year ${REFI_TEST.year}.`:'');
  const b=breakdown(t==='refi'?{...inp,refi:REFI_TEST}:inp,option[k],series);
  return `${rates} ${b.selling>0?`Selling costs: ${money(b.selling)}. `:''}Tax on sale: ${money(b.tax)}.${Math.round(b.rentTax)!==0?((live&&k==='dest'||keepingHome&&k==='keep')?` Mortgage-interest tax saved: ${money(-b.rentTax)}.`:` Tax on rent: ${money(b.rentTax)}.`):''}${b.divTax>0?` Tax on dividends: ${money(b.divTax)}.`:''}`;};
 const ROWS:Record<Test,string>={mid:'Middle case',worst:`Worst annualized 10-year return in this period, repeated for ${horizon} years`,crash:'2008-style crash in year one',refi:`Loan rate +${REFI_TEST.add*100} points at year ${REFI_TEST.year}`};
 const cell=(k:Key,t:Test,has=true)=>{const v=tests[k][t];if(v==null||!has)return <td key={k}>—</td>;
  const figure=<Term title={`${label[k]}: ${ROWS[t].toLowerCase()}`} body={used(k,t)}>{money(v)}</Term>;
  return <td key={k}>{t==='mid'?<b>{figure}</b>:<>{figure}<span className="ui-caption ui-whatif-delta"> {v>=tests[k].mid?'+':'−'}{short(v-tests[k].mid)}</span></>}</td>;};
 // Base assumptions (issue 735) show open with no heading: growth for each choice and, for a residential destination, the price, the cash down
 // and the rent. Everything else (the sale's tax: federal long-term rate, NIIT, state rate, moved here 2026-12-13; loan, rate, term, costs, rent on the kept
 // asset, dividends, the rent tax and the rest of the shared levers) sits in the collapsed "Advanced assumptions" section below them.
 const growthEffect=(k:Key)=>live&&(k==='dest'||k==='spy')?effect(-.1,.15,growth[k].mid,`${k==='dest'?'the home’s':'the S&P 500’s'} growth from −10% to 15%`,x=>({inp:inp0,...(k==='dest'?{home:x}:{spy:x})})):null;
 const growthField=(k:Key)=><SliderField effect={growthEffect(k)} info={<Info title={label[k]}>{source[k]!.from?`${source[k]!.label??source[k]!.source??label[k]}: ${pct(source[k]!.lo)}–${pct(source[k]!.hi)}, 10th–90th percentile of rolling 10-year returns, ${source[k]!.from.slice(0,7)}–${source[k]!.to?.slice(0,7)}.`:`${source[k]!.label??source[k]!.source??label[k]}: ${pct(source[k]!.lo)}–${pct(source[k]!.hi)} a year.`}</Info>} label="Growth a year, middle case" name={`${label[k]}: growth a year, middle case`} tone={ROLE[k] as Tone} value={growth[k].mid*100} unit="%" min={-10} max={15} step={.1} onChange={x=>setMids({...mids,[k==='dest'&&dest===SPY_KEY?'spy':k]:x/100})}/>;
 const legend=(k:Key,note=true)=><legend><i className="ui-swatch" aria-hidden="true"/><span><small>{KICKER[k]}</small>{label[k]}{note&&holds(k)}</span></legend>;
 const resTitle=<h4 className="ui-whatif-sub">{live?'Home you’ll live in':'Residential purchase'}</h4>;
 const dividendOn=(k:Key)=>option[k]==='market'&&!sheltered&&(k==='spy'||dest===SPY_KEY);
 const baseGroup=(k:Key)=><fieldset key={k} className="ui-fieldset ui-whatif-group" data-tone={ROLE[k]}>{legend(k)}
   {growthField(k)}
   {k==='dest'&&option.dest==='res'&&<>
    {resTitle}
    {live&&<CheckRow tone="proposal" checked={married} onChange={v=>{setMarried(v);setStatus(v?'mfj':'single');setTax(null);}} title={<>Married, filing jointly<Info title="Gain left out of tax">{`When you sell a home you have lived in, the first ${money(HOME_EXCLUSION_SINGLE)} of gain is not taxed for a single filer, and ${money(HOME_EXCLUSION_MARRIED)} for a married couple filing jointly. Switch this on for the larger figure. It also sets the standard deduction ${money(STD.single)} single, ${money(STD.mfj)} married, that the mortgage-interest deduction has to beat.`}</Info></>}/>}
    <SliderField label="Purchase price" tone="proposal" prefix="$" step={10000} min={0} max={top} value={resPrice} onChange={v=>{setPrice(v);setLoan(null);}} effect={effect(0,top,resPrice,`prices from $0 to ${short(top)}`,p=>({inp:{...inp0,res:priceRes(p)}}))} info={<Info title="Purchase price">Cash down plus the loan. Change it and the loan follows; change the loan and the price follows.</Info>}/>
    <div className="ui-facts"><div><small>Cash down</small><b>{money(cash-closingPaid)}</b></div>{closing>0&&<div><small>Closing costs<Info title="Closing costs paid">The closing-cost share of the price, paid out of the sale proceeds.</Info></small><b>{money(closingPaid)}</b></div>}</div>
    {price!=null&&price*(1+closing)<cash&&<p className="ui-caption">The price is never below the cash down, so there is no loan.</p>}
    {!(keepingHome&&live)&&<SliderField label={live?'Rent you stop paying a month':'Rent a month'} name="Residential: rent a month" tone="proposal" prefix="$" step={100} min={0} max={rentTop(live?Math.max(rentMonth,3000):top*d.res.yield/12/3)} value={rentMonth} onChange={setRent} info={<Info title={live?'Rent you stop paying':'Residential rent'}>{live?'What you pay in rent now, a month. It is money you no longer spend, so it counts as a saving, not income: no tax on it. It rises by the yearly rent increase.':'Dollars a month before running costs, loan payments and tax. Starts at a typical yield on the purchase price until you set it.'}</Info>}/>}
   </>}
  </fieldset>;
 const advGroup=(k:Key)=>{const home=k==='dest'&&option.dest==='res';
  if((k!=='keep'||!sellsAsset)&&!home&&!dividendOn(k))return null;
  return <fieldset key={k} className="ui-fieldset ui-whatif-group" data-tone={ROLE[k]}>{legend(k,false)}
   {dividendOn(k)&&pctField('Dividends a year',dividend,setDiv,[0,4,.1],ROLE[k] as Tone,<Info title="Dividends a year">The part of the S&P 500’s return paid as dividends. Taxed every year at the long-term rate, then reinvested.</Info>,'S&P 500: dividends a year')}
   {k==='keep'&&<>
    <SliderField label={keepingHome?"Rent saved a month":"Rent a month"} name={`${asset.name}: ${keepingHome?"rent saved":"rent"} a month`} tone="portfolio" prefix="$" step={100} min={0} max={rentTop(base.income/12)} value={(income??base.income)/12} onChange={v=>setIncome(v*12)} info={keepingHome?<Info title="Rent saved">Uses your saved rent or an estimate of 0.4% of home value each month. Set the monthly rent for a comparable home. This saving is untaxed.</Info>:<Info title="Rent">Dollars a month before running costs, loan payments and tax, as it is today. Your figures.</Info>}/>
    {inp.asset.runCost!=null&&<>{pctField('Running costs a year',inp.asset.runCost,setKeepCost,[0,5,.1],'portfolio',RUN_COST_INFO,`${asset.name}: running costs a year`)}
     {!keepingHome&&capRate(inp.asset.income,inp.asset.value,inp.asset.runCost,'portfolio')}</>}
   </>}
   {home&&<>
    {resTitle}
    {canExchange&&<CheckRow tone="proposal" checked={exOn} onChange={setEx} title={<>1031 exchange<Info title="1031 exchange">Swap one investment property for another and pay no tax on the sale now. The tax is deferred until you sell the new property. Strict deadlines and rules apply; ask a tax adviser.</Info></>}/>}
    {exchange&&<div className="ui-facts"><div><small>Tax deferred<Info title="Tax deferred">The tax today’s sale would owe without the exchange. It is not paid now; it falls due, with depreciation recaptured from both properties, when the new property is sold.</Info></small><b>{money(deferred)}</b></div></div>}
    <SliderField label="Loan" tone="proposal" prefix="$" step={10000} min={0} max={top} value={res.loan} onChange={v=>{setLoan(v);setPrice(null);}} info={<Info title="Loan on the purchase">Default: a loan as big as the cash down, at a typical 30-year rate. Change it and the price follows.</Info>}/>
    {pctField('Rate',res.rate,setRate,[2,12,.125],'proposal',undefined,'Loan rate')}
    <SliderField label="Term" name="Loan term" tone="proposal" unit="years" min={1} max={40} value={res.term} onChange={setTerm}/>
    {pctField('Closing costs',closing,setClose,[0,5,.25],'proposal',<Info title="Closing costs">Loan fees, title, escrow and inspections when you buy, as a share of the price. Paid from the sale proceeds and added to your cost basis.</Info>,'Residential: closing costs')}
    {pctField('Running costs a year',res.runCost,setResCost,[0,5,.1],'proposal',live?<Info title="Running costs a year">Property tax, insurance and upkeep, as a share of the home’s value. It is money you spend, not deducted as a rental’s would be; the property-tax part can lower your income tax, see Property tax a year.</Info>:RUN_COST_INFO,'Residential: running costs a year')}
    {live&&pctField('Property tax a year',Math.min(res.propTax!,res.runCost),setProp,[0,3,.05],'proposal',<Info title="Property tax a year">{`The part of the running costs that is property tax, as a share of the home’s value. With the loan interest it can be deducted from income tax if that beats the standard deduction; the state and local tax deduction is capped at ${money(SALT_CAP)} (the 2025 law; the lower cap for high incomes is not modelled). It cannot exceed the running costs.`}</Info>,'Residential: property tax a year')}
    {live&&pctField('PMI a year',res.pmi!,setPmi,[0,2,.05],'proposal',<Info title="PMI (private mortgage insurance)">{`Charged on the loan when you put down less than 20%: a yearly share of the original loan, until the loan falls to ${Math.round(PMI_STOP_LTV*100)}% of the purchase price, then it stops. Not deducted from tax. ${resLoan>PMI_STOP_LTV*buyPrice+.5?'Your loan is above that, so PMI applies.':'Your loan is at or under that, so there is no PMI.'}`}</Info>,'Residential: PMI a year')}
    {live&&<SliderField label="Moving costs" name="Residential: moving costs" tone="proposal" prefix="$" step={500} min={0} max={20000} value={res.moving!} onChange={setMoving} info={<Info title="Moving costs">Paid once, when you buy: movers, deposits, set-up. It counts as cash out on day one and is not tax deductible.</Info>}/>}
    {!live&&capRate(res.income,resPrice,res.runCost,'proposal')}
    {!live&&<CheckRow tone="proposal" checked={segOn} onChange={setSegOn} title={<>Cost segregation<Info title="Cost segregation">An engineering study splits the building into parts that wear out faster (appliances, flooring, landscaping), so more of the cost is deducted in the first years. More of it is taxed back when you sell. Needs a study and a tax adviser.</Info></>}/>}
    {!live&&segOn&&pctField('Short-life share',segShare,setSegIn,[0,Math.round(COST_SEG_MAX*100),1],'proposal',<Info title="Short-life share">{`The share of the building the study treats as short-life parts. ${pct(res.bonus)} of it is deducted in year one as bonus depreciation, a placeholder: the rate depends on the law and on when the property is placed in service. Any rest is spread over 7 years; the other parts depreciate over ${d.res.life} years. Short-life depreciation is taxed as ordinary income at the rate on rent when sold; the rest at the recapture rate.`}</Info>,'Residential: short-life share')}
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
     <RateFields id="whatif-pay" status={status} digits={pay} onStatus={v=>{setStatus(v);setMarried(v==='mfj');setTax(null);}} onDigits={v=>{setPay(v);setTax(null);}} onEnter={show}/>
     <SelectField label="Federal long-term rate" info={<Info title="Federal long-term rate">Federal tax on long-term gains, applied when selling either property or the S&P 500, and to the S&P 500’s dividends each year.</Info>} value={String(tax.federal)} onChange={v=>setTax({...taxNow,federal:+v})} options={[{value:'0',label:'0%'},{value:'0.15',label:'15%'},{value:'0.2',label:'20%'}]}/>
     <CheckRow tone="neutral" checked={tax.niit>0} onChange={on=>setTax({...taxNow,niit:on})} title={<>NIIT 3.8%<Info title="Net investment income tax">An extra 3.8% federal tax on investment income, including gains on sale, S&P 500 dividends and rent after costs, when income is above $250K filing jointly ($200K single).</Info></>}/>
     {pctField('State rate',tax.state,v=>setTax({...taxNow,state:v}),[0,15,.1],'neutral',<Info title="State rate">{`Applies to the gain on sale in every option, to the S&P 500’s dividends each year and to rent, after running costs, in both property choices. ${pct(d.tax.state)} is a flat placeholder.`}</Info>,undefined,effect(0,.15,tax.state,'state rates from 0% to 15%',x=>({inp:{...inp0,tax:{...tax,state:x}}})))}
    </fieldset>}
    {!sheltered&&<fieldset className="ui-fieldset ui-whatif-group" data-tone="neutral"><legend><i className="ui-swatch" aria-hidden="true"/><span><small>The same for every choice</small>Tax and rent increase</span></legend>
     <SelectField label={live||keepingHome?'Federal tax bracket':'Federal rate on rent'} info={live||keepingHome?<Info title="Federal tax bracket">{`The federal rate on your last dollar of income. If the loan interest and property tax (property tax up to ${money(SALT_CAP)}, interest on the first ${money(MORTGAGE_DEBT_CAP)} of the loan) come to more than your standard deduction, the excess is taken off your income, so it saves this rate on it. Also the rate that cash you keep is taxed at. Adjust this rate to override the estimate.`}</Info>:<Info title="Federal rate on rent">Federal income tax on rent, in both property choices: each year’s rent less that year’s running costs, loan interest and depreciation. A loss is carried forward or credited, as Rental losses says. Adjust this rate to override the estimate.</Info>} value={String(tax.ordinary)} onChange={v=>setTax({...taxNow,ordinary:+v})} options={[{value:'0.1',label:'10%'},{value:'0.12',label:'12%'},{value:'0.22',label:'22%'},{value:'0.24',label:'24%'},{value:'0.32',label:'32%'},{value:'0.35',label:'35%'},{value:'0.37',label:'37%'}]}/>
     {!live&&<p className="ui-caption">Depreciation recapture {Math.round(tax.recapture*100)}%<Info title="Depreciation recapture">{`Federal rate on depreciation taken on investment property, paid when it is sold. ${base.depreciation?`${money(base.depreciation)} taken on ${asset.kind==='account'?asset.name:theName(asset.name.toLowerCase())} so far, an estimate.`:`None taken on ${asset.kind==='account'?asset.name:theName(asset.name.toLowerCase())} so far.`} Both property choices keep depreciating (80% of the price, straight-line over ${d.res.life} years residential, 39 commercial), which shelters rent and adds to this at sale.${seg?' With Cost segregation on, depreciation on the short-life parts is taxed as ordinary income at the rate on rent instead.':''}${asset.exclusion?` The first ${short(asset.exclusion)} of gain on a home you live in is not taxed.`:''}`}</Info></p>}
     {pctField('Rent increase a year',rentGrowth,setRentUp,[0,10,.1],'neutral',<Info title="Rent increase a year">Both rents rise by this much each year. A placeholder, not a forecast.</Info>)}
     {live&&!keepingHome&&<SliderField label="Renter’s insurance a month" tone="neutral" prefix="$" step={5} min={0} max={100} value={res.renterIns!/12} onChange={setIns} info={<Info title="Renter’s insurance">What renting a similar home costs on top of the rent, a month. Owning saves it too; it rises with the rent. A placeholder.</Info>}/>}
     {live&&!keepingHome&&<SliderField label="Security deposit" tone="neutral" unit="months" step={.5} min={0} max={3} value={res.deposit!} onChange={setDep} info={<Info title="Security deposit">Months of today’s rent paid to the landlord when you move in and returned when you leave, with no return on it, so renting gives up what it would have earned.</Info>}/>}
     {!live&&(option.dest==='res'||(!keepingHome&&base.income>0))&&<SelectField label="Rental losses" info={<Info title="Rental losses">When rent after costs, interest and depreciation is negative, the loss can lower your other taxes only if your income is under about $150K or you’re a real-estate professional. Otherwise it carries forward and lowers tax when you sell. One switch for both properties; income limits are not worked out. Using a loss each year saves the tax sooner, and that cash earns Return on cash, so it ends higher than carrying it forward unless that return is 0%.</Info>} value={lossUse} onChange={v=>setLoss(v as LossUse)} options={[{value:'now',label:'Use each year'},{value:'carry',label:'Carry forward to sale'}]}/>}
     {!live&&!keepingHome&&(option.dest==='res'||base.income>0||base.loan>0)&&pctField('Return on cash a year',cashReturn,setCashIn,[0,CASH_RETURN_MAX*100,.25],'neutral',<Info title="Return on cash a year">What rent kept and tax saved earn until the end, e.g. in a savings account or Treasury bills. Taxed each year.</Info>)}
     {(sellsAsset||option.dest==='res')&&pctField('Selling costs',sell,setSell,[0,10,.5],'neutral',<Info title="Selling costs">Agent commission and transfer tax when a property is sold, as a share of the price. Lowers the taxable gain too.</Info>)}
    </fieldset>}
   </div>
  </Disclosure>
 </>;
 const alternative=live&&!keepingHome?'Rent and invest':label[vs];
 const reverse=(['lo','hi'] as const).find(c=>(paths.dest[c][horizon]-paths[vs].mid[horizon])*gap<0);
 outcome=<>{cash>0&&first&&last&&<p className="ui-caption">{first}–{last} · Fund choice changes dates and can change both estimates.</p>}{cash>0&&<Takeaway tone={gap>=0?'up':'down'}>{be?headlineBreakEven(be,horizon):headline(live?HOME:dest,asset,gap,horizon,mix)}</Takeaway>}
 <p className="ui-caption">{cash>0&&live&&!keepingHome?`At your ${money(rentMonth)} rent, buying ends ${Math.abs(gap)<500?'about even with':`${short(gap)} ${gap>0?'ahead of':'behind'}`} renting and investing; middle case, after tax.`:line}</p>{shelterNote}
 {!sheltered&&asset.growth.startsWith('own:')&&<p className="ui-caption">The account and market alternatives use the same assumed dividend yield of {pct(dividend)}.</p>}
 {cash>0&&<>
  <DollarPlot label="After tax · middle and range" rows={(['dest',vs] as Key[]).map(k=>({
   name:k===vs?alternative:label[k],role:ROLE[k],value:paths[k].mid[horizon],range:[at(k).lo,at(k).hi]
  }))}/>
  <Insight><strong>When to revisit</strong> · {reverse?
   `At ${pct(growth.dest[reverse])} annual growth for ${label.dest}, the lead switches to ${gap>0?alternative:label.dest} by ${money(Math.abs(paths.dest[reverse][horizon]-paths[vs].mid[horizon]))}. ${alternative} stays at its middle case.`:
   `Check again if your ${horizon}-year horizon changes. ${gap===0?'The middle cases are tied.':'Neither displayed growth endpoint for '+label.dest+' reverses the result against '+alternative+' at its middle case.'}`}
  </Insight>
 </>}
 <Disclosure title="History, rates and assumptions">
 <p className="ui-caption">Shared history · {first} to {last}. Rolling 10-year returns. Losses can exceed the worst result in this period. The crash test uses separate 2008–09 data.</p>{taxNote}
 {keepingHome&&<p className="ui-caption">Renting is the baseline. Keeping saves {money(inp.asset.income/12)} a month, with {pct(inp.asset.runCost??0)} yearly running costs. Adjust both under Advanced assumptions. Each choice uses the same budget and invests spare cash at the middle S&amp;P 500 rate. Moving to a rental excludes deposits and insurance.</p>}
 </Disclosure>
 </>;
 return layout(<>
 {!initialAsset&&outcome}
 <BandChart years={years} highlight="dest" label={`Each choice from ${Math.floor(years0)} to ${endYear}, middle line and range: kept asset net of its loan plus rent until sold, sell choices after tax`} marker={{year:years.at(-1)!,value:paths.keep.mid[horizon],label:'Keep: sold, after tax',role:ROLE.keep}} bands={keys.map(k=>({key:k,label:label[k],role:ROLE[k],...drawn[k]}))}/>
 {!live&&<p className="ui-caption">All endings are cash in the bank after tax.</p>}
 <DataTable label={`After-tax value in ${endYear}`}><thead><tr><th>In {endYear}, after tax</th><th>Low</th><th>Middle</th><th>High</th></tr></thead>
  <tbody>{keys.map(k=><tr key={k} data-tone={ROLE[k]} aria-current={k==='dest'||undefined}><th>{label[k]}{holds(k)}</th><td>{money(paths[k].lo[horizon])}</td><td><b>{money(paths[k].mid[horizon])}</b></td><td>{money(paths[k].hi[horizon])}</td></tr>)}</tbody></DataTable>
 <Disclosure title="How the middle cases add up">
 <DataTable label={`How each middle case adds up by ${endYear}`}><thead><tr><th>Middle case, {endYear}</th>{keys.map(k=><th key={k} data-tone={ROLE[k]}>{label[k]}{holds(k)}</th>)}</tr></thead>
  <tbody>{WHY_SHOWN.map(([text,f])=><tr key={f}><th>{text}</th>{why.map(w=><td key={w.k}>{cellOf(w,f)}</td>)}</tr>)}
  <tr><th>Cash after sale</th>{why.map(w=><td key={w.k}><b>{money(w.end)}</b></td>)}</tr></tbody></DataTable>
 </Disclosure>
 {seg&&(()=>{const yr1=cashflow(inp,'res',growth.dest.mid)[1],carried=lossUse==='carry'&&(yr1?.carried??0)>0;
  return <p className="ui-caption">Cost segregation: {money(yr1?.depreciation??0)} of depreciation in year one, which lowers tax on rent early. {carried?'Rental losses carries the extra deduction forward to later rent and the sale, so it earns no Return on cash until then; Use each year takes it as cash now.':'The tax saved is cash that earns Return on cash.'} The short-life part is taxed back as ordinary income when the property is sold, so Tax on sale in the residential column is higher.</p>;})()}
 {exchange&&<p className="ui-caption">1031 exchange: no tax on today’s sale ({money(deferred)} deferred), so Tax on sale in the residential column is higher: it includes that gain and depreciation recaptured from both properties.</p>}
 <DataTable label={`Stress tests: after-tax value in ${endYear}`}><thead><tr><th>Stress test, {endYear}</th>{keys.map(k=><th key={k} data-tone={ROLE[k]}>{label[k]}{holds(k)}</th>)}</tr></thead>
  <tbody>{(['mid','worst','crash','refi'] as const).map(t=><tr key={t}><th>{ROWS[t]}</th>{keys.map(k=>cell(k,t,t!=='refi'||loans[k]))}</tr>)}</tbody></DataTable>
 </>,assumptions,shown,<>{costEl}{flowOf(inp,k=>growth[k].mid,'Today','Middle case, each year as if sold at its end. The last row is the Middle figure in the tables above; Low, High and the stress tests run the same rows at other growth rates. Dollars are rounded.')}</>);
}
/** Fine-print lines for the what-if (the page's one Fine print). */
export const WHATIF_FINE_PRINT=['What if is hypothetical: past growth rates replayed forward, not a forecast.',
 'Every choice is valued after tax, the same way, as if sold that year: federal, investment income and state tax on the gain, and on depreciation taken as recapture. Looking ahead draws the kept asset at its value less the loan, plus rent kept (after loan payments), until a sale at the end pays that tax; looking back values it after tax. Selling today repays the loan first. A residential purchase is paid for with the cash the sale leaves plus its loan.',
 'Selling costs (agent commission and transfer tax, a share of the price) come off the price of any property sold, today or at the end, before tax, and lower the taxable gain too; the S&P 500 and other portfolios have none, and neither does a business or an account sold today. Closing costs (loan fees, title, escrow and inspections, a share of the price) are paid when residential is bought, out of the sale proceeds, so the cash down is smaller for the same loan; they are added to what the property cost, which lowers the gain at sale. Both are placeholders, not quotes.',
 'Rent is a dollar amount a month before running costs, raised by one yearly increase (it does not follow the property’s value). Running costs are a yearly share of the property’s value (property tax, insurance, repairs, management and HOA together; each property has its own, a placeholder), so they grow with its value; they come off the rent each year, and the S&P 500 has none. Rent less running costs, loan payments (principal included) and tax is added up each year; a shortfall is money you add, and that cash earns Return on cash (below). Loan paid down adds the principal back. Start today is value less loan; after a sale, also less tax. Portfolios include dividends; property growth is price only, so rent counts once.',
 'Tax on rent, the same in both property choices: each year’s rent less that year’s running costs, loan interest and depreciation, at the federal rate on rent plus NIIT plus state, paid out of the rent. A year when rent after costs, interest and depreciation is negative is a rental loss: set by Rental losses, it is either carried forward (the default; it lowers the tax on later rent, and what is left lowers the tax on the sale, at the same rate as rent) or used that year to lower other tax at that rate. It is one switch for both properties, with no income limit or $25K cap worked out, Using it each year puts the tax saved in your hands sooner than a sale at the end, and that cash earns Return on cash, so it ends higher unless that return is 0%; at 0% the two end at the same figure. The S&P 500 has no rental loss. A property depreciates straight-line on 80% of its price (27.5 years residential, 39 commercial) until that is used up; the kept property from what it has taken so far, the residential purchase from its price. Each year’s depreciation lowers the basis, so the sale taxes it back at the recapture rate. The S&P 500’s dividends (a share of its return, a placeholder yield) are taxed each year at the long-term rate plus NIIT plus state, then reinvested and added to what it cost, so the sale taxes only the rest of the gain; any other portfolio you pick uses the same yield.',
 'Cost segregation (offered only on a residential purchase, looking ahead; off by default): an engineering study splits the building into parts that wear out faster (appliances, flooring, landscaping). The short-life share of the building (25% as a starting point, 0–40%) is deducted in year one as bonus depreciation (100% of it, a placeholder: the rate depends on the law and on when the property is placed in service) and any rest over 7 years, a simplification of the 5, 7 and 15-year classes; the other parts depreciate over 27.5 years as before. A year-one loss follows Rental losses. When the property is sold, the short-life depreciation is taxed back as ordinary income at the federal rate on rent plus NIIT plus state (equipment-type property), and the rest at the recapture rate. The tax saved early earns Return on cash only when it is cash early: with Rental losses on Use each year (or rent large enough to use the deduction), deducting sooner is worth more the higher that return, and at 0% nothing extra. A loss carried forward to the sale earns nothing, so there the study only adds tax at the sale. The study costs money and is not included; it needs a tax adviser. State rules on bonus depreciation, passive-loss limits and a 1031 exchange’s own timing rules are not modelled.',
 'Return on cash (the same for every choice; a placeholder near a savings or Treasury-bill rate, 0–8%): each year’s cash from a property (rent kept after running costs, loan payments and tax on rent; a tax credit from a rental loss used now or from bonus depreciation counts as cash in) is put to work at that rate until the end, and what it earns is added to the ending value. Money you put in when rent falls short counts as cash out and loses the same return. The return is taxed each year at the rate on rent (federal plus NIIT plus state), a simplification: tax-free or deferred accounts are not modelled. A year’s cash starts earning the year after. The S&P 500 has no yearly cash from the property; its dividends are already taxed and reinvested, so this does not change it. Looking back counts no return on cash.',
 'Stress tests: each choice’s lowest rolling 10-year annual return within the shared period, applied every year of the horizon; its worst 12 months of 2008–09 as year one, then the middle case; any loan refinanced 2 points higher in year 5, paid off over the months it had left.',
 'A 1031 exchange (offered only when the asset to sell is a rental or commercial property and residential is bought; off by default) swaps one investment property for another and defers the tax: today’s sale pays none (selling costs still apply), the gain is taken off the new property’s basis, and the depreciation already taken carries over, so the sale at the end pays the long-term rate on the rest of the gain and the recapture rate on both properties’ depreciation. The new property depreciates 80% of its new basis over 27.5 years. Strict deadlines and rules apply; ask a tax adviser. Cash taken out of the swap (boot) is not modelled.',
 'Buy a home to live in (against the S&P 500 and keeping the cash): the rent you stop paying is a saving, so it is not taxed and it grows with the yearly rent increase; running costs (property tax, insurance, upkeep) and the loan payments are money you spend, and, the property tax and loan interest together, can lower your income tax: each year, interest on the first $750,000 of the loan plus property tax (the state and local tax deduction, capped at $40,000, the 2025 law; the lower cap for high incomes and state income tax are not modelled), less the standard deduction for your filing status, at your federal bracket, and nothing when they do not beat it; a home is not depreciated, so a sale has no recapture. On a sale, up to $250,000 of gain is not taxed for a single filer ($500,000 for a married couple filing jointly), added to what the home cost as for any home here; it assumes you have lived in it two of the last five years. Selling and closing costs and the loan work as for any purchase. Renting is treated fairly (issue 774): both sides spend the same money. Renting invests the cash down, the closing and moving costs, and each year owning costs more than the rent (with renter’s insurance), the difference, in the S&P 500 at its growth, with its dividends taxed each year and the gain taxed at the end; keeping the cash puts the same money in the cash, at its growth. Each year owning costs less, the owner invests the difference in the S&P 500 the same way, at its middle case. Those yearly amounts are worked out once, on the home’s middle case, and used for every range and stress test. Renting pays a security deposit (1 month of rent as a placeholder) today and gets it back at the end with no return, and renter’s insurance ($15 a month, a placeholder) rises with the rent. The headline is the break-even rent: the rent a month at which buying and renting end even after the years you stay, middle case, found by trying rents until the two meet; renting a similar home for less comes out ahead. The small line under each base slider is that break-even rent across the slider’s range. Keeping cash earns a placeholder savings rate. With less than 20% down, private mortgage insurance (PMI, a yearly share of the original loan, 0.7% as a placeholder) is charged until the loan falls to 80% of the purchase price; it is not deducted. Moving costs (a placeholder $3,000) are paid once, at purchase, and count as cash out on day one. Gifts from relatives, inflation and the chance you sell sooner are not modelled.',
 'Not modelled: the income phase-out of the $25K passive-loss allowance and its cap (losses are all used now or all carried), losses carried across properties, cash taken out of a 1031 exchange, inflation, the cost of a cost-segregation study, state rules on bonus depreciation.',
 'Growth ranges use only the selected assets and S&P 500. Cash uses a savings assumption. The crash test uses separate 2008–09 observations where available. A business uses small US companies as a stand-in; account estimates shift the S&P 500 range by the return gap with identical payments since opening. No company history means no stock projection.',
 'Retirement accounts (IRAs and 401(k)s): a sale inside one owes no capital gains tax, so the account and what it buys, an S&P 500 or other portfolio, are valued with no tax; residential property is not offered, since taking money out of the account is not modelled (withdrawals are taxed by the kind of account, and penalties apply before 59½). Company stock: each vest lot’s cost is its value at vesting (already taxed as pay), so only the rise since is a gain; a sale today taxes lots held a year or less at the ordinary rate (as the Company stock card does), a sale a year or more away at the long-term rate, assuming no new vests.',
 'Looking back uses what actually happened, as one steady rate a year: hindsight. Its IRR runs from the cash a sale at the start would have left to the value today, with rent and any shortfall counted at the end. The asset’s own past value is an estimate (purchase price grown evenly to today’s).'];
