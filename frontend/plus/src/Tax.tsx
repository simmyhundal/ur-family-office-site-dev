import {DollarPlot,Insight} from './ui/Evidence';
import {RothCheck} from './Roth';
// Tax tab (layout mock v5, docs/mocks/tax-tab-v5.html): a rate picker first, then what depends on it. Information, not tax advice.
// Read-only: nothing is sold or proposed. A figure the exports cannot give is shown as not available, never guessed.
import {useMemo,useState} from 'react';
import {ChoiceGate} from './ui/ChoiceGate';
import {useDefinitions,Info} from './ui/definitions';
import {Card,CardStack,ChoiceButtons,MoneyInput,SelectField,PageHeader,Takeaway,StatusMessage,Disclosure} from './ui/components';
import {money,percent,formatDate} from './ui/format';
import {EstimatedFinePrint,EstimatedPayment,NO_ANSWERS} from './EstimatedTax';
import {localToday} from './estimated-tax-model';
import {SankeyWide,SankeyList,useWidth} from './tax-sankey';
import {COPY} from './copy';
import {STATUSES,STD,LTT,ORD,dollars,pct,words2,federalRates,ordRateAt,compute,lotCut,harvestSaving,incomeOf,partialIncome,missingIncome,uncoveredSales,untypedDividends,
 saleTaxEstimate,type SrcKey,type TaxData,type Rate,type Status,type Income,type Investment,type LossLot,type OpenLot} from './tax-model';

const DEFS:Record<string,[string,string]>={
 st:['Short-term gains','Profit on shares sold within a year of buying them. Taxed at your ordinary rate, like your pay.'],
 lt:['Long-term gains','Profit on shares held more than a year before selling. Taxed at 0%, 15% or 20%, depending on income.'],
 od:['Ordinary dividends','Dividends that don’t qualify for the lower rate, such as most bond-fund and money-market payouts. Taxed like your pay.'],
 qd:['Qualified dividends','Most stock-fund dividends, if you held the shares more than 60 days around the payout. Taxed at the lower long-term rate.'],
 rc:['Roth conversion','Money moved from a pre-tax account into a Roth this year, taxed like your pay. Assumes all of it was pre-tax money: after-tax money in the account would lower the tax.'],
 wash:['Wash sale','A purchase of substantially identical securities within 30 days before or after a loss sale can disallow the loss. Check other accounts, including a spouse’s accounts, IRAs and reinvested dividends. The model excludes the entire flagged lot.'],
 ltcg:['Long-term capital gains tax','What you’d owe if you sold today and every lot had been held over a year, with the gains added on top of this year’s income. A loss lowers it.'],
 cgt:['Capital gains tax','What you’d owe if you sold today, with the gains added on top of this year’s income. Shares held a year or less are taxed at your ordinary rate, longer at the long-term rate. Shares with no purchase date in your files count as long-term. A loss lowers it.'],
 taxable:['Taxable','Brokerage accounts. Gains, dividends and interest are taxed the year they happen.'],
 deferred:['Tax-deferred','Traditional IRAs and 401(k)s. No yearly tax; withdrawals are taxed as income.'],
 free:['Tax-free','Roth accounts. No yearly tax, and qualified withdrawals are not taxed.'],
 bracket:['Tax bracket','The rate on your last dollar of ordinary income. Lower dollars are taxed at lower rates.']};
const Def=({k,children}:{k:string;children:string})=><span data-def={k} tabIndex={0}>{children}</span>;
const TERM:Record<string,string>={st:'Short-term',lt:'Long-term',mixed:'Short and long',unknown:'Unknown'};
const statusWords=(s:Status)=>STATUSES.find(x=>x.value===s)!.words;
/** The year the investment figures belong to, for the headline. */
const yearOf=(i?:Investment)=>i?.asof?i.asof.slice(0,4):'';

// ---- The rate picker: the choice every exhibit depends on. The gate itself is the shared ChoiceGate (issue 417). ----
export function RateFields({status,digits,onStatus,onDigits,onEnter,previewBracket=true,id='tax-pay'}:{previewBracket?:boolean;id?:string;status:Status|null;digits:string;onStatus(s:Status):void;onDigits(d:string):void;onEnter():void}){
 const pay=digits?+digits:null,ok=!!status&&pay!=null;
 return <div className="tax-pick">
  <ChoiceButtons legend="Filing status" options={STATUSES} value={status} onChange={onStatus}/>
  <fieldset><label className="lab" htmlFor={id}>Household pay, before tax</label>
   <MoneyInput id={id} placeholder="180,000" value={digits} onChange={onDigits} onEnter={()=>{if(ok)onEnter();}}/>
   <p className="hint">{COPY.tax.payHint}</p></fieldset>
  {previewBracket&&<p className={`pick-res${ok?'':' wait'}`} aria-live="polite">{ok?`That puts you in the ${pct(federalRates({status:status!,pay:pay!}).ordinary)} bracket before any investment income.`:'Pick both to see your rates.'}</p>}
 </div>;
}

const NotAvailable=({label,children}:{label:string;children:string})=><Card data-label={label}><Takeaway>{`${label}: not available`}</Takeaway><StatusMessage kind="missing">{children}</StatusMessage></Card>;

// ---- Exhibits ----
const INCOME:Partial<Record<SrcKey,'shortTerm'|'ordinaryDividends'|'longTerm'|'qualifiedDividends'>>={st:'shortTerm',od:'ordinaryDividends',lt:'longTerm',qd:'qualifiedDividends'};
function TaxThisYear({r,inv,investment}:{r:Rate;inv:Income;investment?:Investment}){
 const computed=useMemo(()=>compute(r,inv),[r,inv]),[ref,w]=useWidth(),B=computed.base,yr=yearOf(investment);
 const partial=partialIncome(investment),absent=partial?.absent??[],gaps=partial?.missing??[];
 // Dividends with no type are counted as ordinary: said as an estimate, and "qualified $0" is never stated as fact.
 const untyped=untypedDividends(investment);
 const c={...computed,sources:computed.sources.map(s=>absent.some(k=>k===INCOME[s.k])?{...s,missing:true,sub:COPY.tax.notRecorded}
  :untyped&&s.k==='qd'&&!s.income?{...s,missing:true,sub:COPY.tax.noneQualified}:untyped&&s.k==='od'?{...s,sub:`${s.sub} (estimate)`}:s)};
 const alt=c.sources.map(s=>s.missing?`${s.name}: ${s.sub}`:`${s.name}: ${s.sub}, ${dollars(s.tax)} tax`).join('. ')+`. Before surtax ${dollars(B.regularTax)}.`;
 // Bands cannot show a loss: then the recorded figures are drawn as they are, gains and losses on one axis.
 const loss=inv.shortTerm<0||inv.longTerm<0,recorded=partial?.recorded??investment;
 return <Card data-label="Tax this year">
  <Takeaway>{gaps.length?<>Estimated tax on recorded income only {dollars(c.total)}<a href="#tax-coverage" aria-label="Missing tax information" onClick={e=>{
   const note=e.currentTarget.closest('.tax2')?.querySelector<HTMLElement>('#tax-coverage');
   const details=note?.closest('details');
   if(note&&details){e.preventDefault();details.open=true;note.focus();}
  }}>*</a></>:inv.conversion?`Your ${yr?`${yr} `:''}investment and conversion tax is estimated at ${dollars(c.total)}`:`Your ${yr?`${yr} `:''}investment tax so far is estimated at ${dollars(c.total)}`}</Takeaway>
  <p className="ui-caption">{gaps.length>0&&COPY.tax.partial(gaps)}{untyped>0&&COPY.tax.untyped(dollars(untyped))}{inv.conversion?COPY.tax.assumed:''}{`${dollars(B.regularTax)} in bracket tax plus ${dollars(B.niit)} in net investment income tax. Federal only.`}</p>
  {loss?<DollarPlot label={COPY.tax.recorded} rows={c.sources.filter(s=>!s.missing).map(s=>({name:s.name,role:'portfolio' as const,value:(INCOME[s.k]&&recorded?.[INCOME[s.k]!])??s.income}))}/>:<div className="sk">
   <div className="sk-wide" ref={ref} role="img" aria-label={alt}><SankeyWide c={c} width={w}/></div>
   <div className="sk-narrow"><SankeyList c={c}/></div>
   <div className="sk-key sk-wide" aria-hidden="true"><span><i style={{background:'var(--tx-ord)'}}/><span>{B.oS.length?`Ordinary rates (${words2(B.oS)})`:'Ordinary income'}</span></span>
    <span><i style={{background:'var(--tx-lt)'}}/><span>{B.lS.length?`Long-term rates (${words2(B.lS)})`:'Long-term income'}</span></span></div>
  </div>}</Card>;
}

function Room({r,inv}:{r:Rate;inv:Income}){
 const B=compute(r,inv).base,s=r.status,[a,b]=LTT[s],OT=B.ordTop,top=B.top;
 const nb=ORD[s].findIndex(([t])=>OT<t),[ordEdge,ordNow]=ORD[s][nb],ordNext=ORD[s][nb+1]?.[1];
 const ltNow=top<a?0:top<b?.15:.20,ltEdge=top<a?a:top<b?b:null,ltRoom=ltEdge?ltEdge-top+B.left:null;
 const head=ltRoom!=null?`You could take about ${dollars(ltRoom)} more in long-term gains at ${pct(ltNow)}`:'Additional long-term gains reach the 20% bracket';
 const ordRoom=ordEdge-OT+B.left+B.freePref,max=Math.min(Math.max(OT+ordRoom,ltEdge??top)*1.06,Math.max(top*1.6,OT+ordRoom*1.06));
 const P=(x:number)=>`${Math.min(100,x/max*100).toFixed(2)}%`;
 const seg=(x0:number,x1:number,c:string,cls='')=>x1>x0?<i key={`${x0}-${c}`} className={cls} style={{left:P(x0),width:`calc(${P(x1)} - ${P(x0)})`,background:c}}/>:null;
 const mk=(x:number,txt:string,pos:string)=>x>max?null:<div className={`room-mk ${pos}`} style={{left:P(x)}}><span className={x/max>.6?'r':''}>{txt}</span></div>;
 const facts:[string,string][]=[];
 if(ordNext!=null)facts.push([`More short-term gains at ${pct(ordNow)}`,dollars(ordRoom)]);
 if(ltNow>0&&B.lS.some(x=>x[0]<ltNow))facts.push([`Gains a loss could bring down to ${pct(B.lS[0][0])}`,dollars(B.lS.filter(x=>x[0]===ltNow).reduce((t,x)=>t+x[1],0))]);
 facts.push(['Taxable income this year',dollars(top)]);
 return <Card data-label="Room in your tax brackets"><Takeaway>{head}</Takeaway>
  <p className="ui-caption">Bracket rates exclude the 3.8% net investment income tax.</p>
  <div className="room" aria-hidden="true"><div className="room-bar">{seg(0,B.payT,'var(--line-2)')}{seg(B.ordBase,OT,'var(--tx-ord)')}{seg(OT,top,'var(--tx-lt)')}{ltEdge?seg(top,Math.min(ltEdge,max),'transparent','room-free'):null}</div>
   {ordNext!=null&&mk(ordEdge,`${pct(ordNext)} ordinary from ${dollars(ordEdge)}`,'up')}{ltEdge&&mk(ltEdge,`${pct(ltNow===0?.15:.20)} long-term from ${dollars(ltEdge)}`,'down')}</div>
  <div className="sk-key room-key" aria-hidden="true"><span><i style={{background:'var(--line-2)'}}/>Pay, after the standard deduction</span><span><i style={{background:'var(--tx-ord)'}}/>Short-term gains, dividends</span>
   <span><i style={{background:'var(--tx-lt)'}}/>Long-term gains, qualified dividends</span>{ltEdge&&<span><i className="room-free"/>Room at your current rate</span>}</div>
  <div className="ui-facts">{facts.map(([k,v])=><div key={k}><small>{k}</small><b>{v}</b></div>)}</div>
 </Card>;
}

/** Preserve the legacy lot list for reports without a household harvest summary. */
function LossComparison({r,inv,investment}:{r:Rate;inv:Income|null;investment?:Investment}){
 const [on,setOn]=useState<Set<string>>(new Set());
 const h=investment?.harvest,lots=h?.lots??investment?.lots,o=h?.offset;
 if(!lots)return <NotAvailable label="If you sold at a loss">Your exports do not list tax lots with purchase dates.</NotAvailable>;
 if(!lots.length)return <Card data-label="If you sold at a loss"><Takeaway>No lots at a loss in your taxable accounts</Takeaway></Card>;
 const eligible=lots.filter(l=>!l.wash),chosen=eligible.filter(l=>on.has(l.lotId));
 const total=inv?saleTaxEstimate(r,inv).total:null;
 const all=inv?harvestSaving(r,inv,eligible):null,selected=inv?harvestSaving(r,inv,chosen):null;
 const losses=eligible.reduce((sum,l)=>sum+l.loss,0);
 const head=!eligible.length?'Wash sales block every lot today':!all?'Tax savings unavailable':all.saved>=.5?
  `Selling all eligible lots could reduce federal tax by about ${dollars(all.saved)}`:'No estimated tax reduction this year';
 const year=yearOf(investment);
 return <Card data-label="If you sold at a loss"><Takeaway>{head}</Takeaway>
  {eligible.length>0&&<p className="ui-caption">{`${dollars(losses)} of eligible losses across ${eligible.length} lot${eligible.length===1?'':'s'}.`}
   {o&&` Including any carryover, these would cancel ${dollars(o.againstGains)} of this year’s ${dollars(Math.max(o.gains,0))} in gains${o.againstOrdinary>0?` and lower other income by ${dollars(o.againstOrdinary)} (limit ${dollars(h!.limit)})`:''}.`}
   {o&&o.room>=1&&` About ${dollars(o.room)} more in losses would still count this year.`}</p>}
  {!inv&&<StatusMessage kind="missing">{COPY.tax.incomplete(missingIncome(investment))}</StatusMessage>}
  {!!investment?.washUnchecked?.length&&<StatusMessage kind="missing">{COPY.tax.washUnchecked(investment.washUnchecked)}</StatusMessage>}
  <div className="wi"><div className="wi-list" role="group" aria-label="Holdings at a loss">
   <div className="wi-hd" aria-hidden="true"><span/><span>Holding</span><span>Loss</span><span>Saved alone</span></div>
   {lots.map((l,index)=>{
    const saved=inv&&total!=null?lotCut(r,inv,total,l):null;
    const account=[l.account,h&&h.owners.length>1&&l.owner].filter(Boolean).join(' · ');
    const detail=[account,!l.detail.toLowerCase().includes(TERM[l.term].toLowerCase())&&TERM[l.term],l.detail.replace(l.account?l.account+', ':'','')].filter(Boolean).join(' · ');
    const help=[DEFS.wash[1],l.wash,l.avoid?.length?`Check for purchases of ${l.avoid.join(', ')}.`:'',...l.forward?.map(f=>f.text)??[]].filter(Boolean).join(' ');
    const status=l.wash?`Wash sale${l.washClears?` · Blocked until ${formatDate(l.washClears,'day')}`:''}`:
     `${l.forward?.length?'Check automatic purchases':investment?.washUnchecked?.length?'No wash sale found in the accounts checked':'No wash sale found'}${l.holdUntil?` · Check through ${formatDate(l.holdUntil,'day')}`:''}`;
    return <div className="ui-check-row" data-tone="portfolio" key={l.lotId}>
     <input id={`tax-lot-${index}`} type="checkbox" disabled={!!l.wash||!inv} aria-label={`Compare ${l.symbol} lot ${index+1}, ${detail}, loss ${dollars(l.loss)}`} aria-describedby={`wash-${index}`}
      checked={on.has(l.lotId)} onChange={()=>setOn(s=>{const t=new Set(s);if(t.has(l.lotId))t.delete(l.lotId);else t.add(l.lotId);return t;})}/>
     <span><label htmlFor={`tax-lot-${index}`}><span className="wi-nm">{l.symbol}</span><small>{detail}<span className="lossm">{` · loss ${dollars(l.loss)}`}</span></small></label>
      <small id={`wash-${index}`}>{status}{l.wash&&l.holdUntil&&` · Check through ${formatDate(l.holdUntil,'day')}`} <Info title="Wash sale">{help}</Info></small></span>
     <span className="num loss">{`−${dollars(l.loss)}`}</span>
     <span className={`num ${saved!=null&&saved>=.5?'save':'zero'}`}>{saved==null?'—':dollars(saved)}</span>
    </div>})}
  </div>
  {total!=null&&selected&&<div className="wi-sum" aria-live="polite" aria-atomic="true">
   <span className="ui-label">{`Estimated ${year?`${year} `:''}federal investment tax`}</span>
   <div className="wi-ba">{selected.saved>=.5&&<><s><span className="ui-sr">was </span>{dollars(total)}</s><span aria-hidden="true">→</span></>}
    <b>{dollars(total-selected.saved)}</b></div>
   <div className="wi-delta">{chosen.length?`${dollars(selected.saved)} saved across ${chosen.length} selected lot${chosen.length===1?'':'s'}`:eligible.length?'Select lots to compare':'No eligible lots'}</div>
   {selected.carryForward>=.5&&<p className="ui-caption">{dollars(selected.carryForward)} of additional losses carry forward.</p>}
  </div>}</div>
 </Card>;
}

type Row={symbol:string;value:number;gain:number;short:number};
function SellAll({r,inv,data}:{r:Rate;inv:Income|null;data:TaxData}){
 const [symbol,setSymbol]=useState('');
 const by=new Map<string,Row>();const missing=new Set<string>();
 for(const a of data.gains.accounts)for(const h of a.holdings){
  if(h.basis==null||h.gain==null){missing.add(h.symbol);continue;}
  const x=by.get(h.symbol)??{symbol:h.symbol,value:0,gain:0,short:0};x.value+=h.value;x.gain+=h.gain;x.short+=h.shortGain??0;by.set(h.symbol,x);}
 const rows=[...by.values()].sort((a,b)=>b.value-a.value);
 if(!rows.length)return <Card data-label="Selling everything"><Takeaway>No gains or losses to show yet</Takeaway><StatusMessage kind="missing">No taxable account with cost basis in a positions file. {missing.size>0&&'Check basis for '+[...missing].join(', ')+'.'}</StatusMessage></Card>;
 const G=rows.reduce((a,x)=>a+x.gain,0),V=rows.reduce((a,x)=>a+x.value,0);
 // Vested company shares (issue 683) are taxed lot by lot: the part of the gain from lots held a year or less is short-term, the rest long-term. Funds too, where the files give purchase dates.
 const S=rows.reduce((a,x)=>a+x.short,0),L=G-S,base=inv?saleTaxEstimate(r,inv).total:0;
 const extra=inv?saleTaxEstimate(r,inv,L,S).total-base:null,longOnly=inv?saleTaxEstimate(r,inv,L).total-base:null;
 const head=extra==null?`Your unrealized ${G>=0?'gains':'losses'} come to about ${dollars(Math.abs(G))}`:extra>=0.5?`Selling everything today would add about ${dollars(extra)} of tax`:'Selling everything today would add no federal tax';
 const cell=(x:Row)=>extra==null||longOnly==null||G===0?'—':dollars((L===0?0:longOnly*(x.gain-x.short)/L)+(S===0?0:(extra-longOnly)*x.short/S));
 const shortRows=rows.filter(x=>x.short>0).map(x=>x.symbol).join(', ');
 const chosen=rows.find(x=>x.symbol===symbol);
 const change=inv&&chosen?saleTaxEstimate(r,inv,chosen.gain-chosen.short,chosen.short).total-base:extra;
 return <Card data-label="Selling everything"><Takeaway>{missing.size?head.replace('Selling everything','Selling holdings with known basis'):head}</Takeaway>
  {missing.size>0&&<p className="ui-caption">{`Left out: ${[...missing].join(', ')} (no cost basis).`}</p>}
  {S>0&&<p className="ui-caption">{`${dollars(S)} of the gain (${shortRows}) is on shares held a year or less. A sale today taxes that part at your ordinary rate, the rest at the long-term rate.`}</p>}
  {change!=null&&<>
   <SelectField label="Model a sale" value={chosen?.symbol??''} onChange={setSymbol}
    options={[{value:'',label:'All holdings with known basis'},...rows.map(x=>({value:x.symbol,label:x.symbol}))]}/>
   <div aria-live="polite">
    <DollarPlot label="Estimated federal investment tax" rows={[
     {name:'Before sale',value:base,role:'portfolio'},
     {name:'After selling '+(chosen?.symbol??'included holdings'),value:base+change,role:'proposal'}
    ]}/>
    <Insight><strong>{Math.abs(change)<.5?'No estimated change':dollars(Math.abs(change))+(change>0?' more':' less')} this year</strong> · {dollars(chosen?.value??V)} in proceeds before costs. Verify basis and holding dates, especially shares nearing long-term treatment. Shares with no purchase date in your files count as long-term. This sale is modeled separately from selected losses.</Insight>
   </div>
  </>}
  <Disclosure title="All holdings and allocated tax">
  <p className="ui-caption">The table splits the combined tax change across holdings. Selling one alone can produce a different result.</p>
  <div className="ui-table-scroll" role="region" aria-label="Unrealized gains" tabIndex={0}>
   <table className="ui-table gains"><thead><tr><th>Holding</th><th>Value</th><th>Gain or loss</th><th>{S!==0?<Def k="cgt">Capital gains tax</Def>:<Def k="ltcg">Long-term capital gains tax</Def>}</th></tr></thead>
    <tbody>{rows.map(x=><tr key={x.symbol}><th scope="row">{x.symbol}</th><td>{dollars(x.value)}</td><td data-direction={x.gain<0?'down':'up'}>{`${x.gain<0?'':'+'}${dollars(x.gain)}`}</td><td>{cell(x)}</td></tr>)}</tbody>
    <tfoot><tr><th scope="row">Total</th><td>{dollars(V)}</td><td>{`${G<0?'':'+'}${dollars(G)}`}</td><td>{extra==null?'—':dollars(extra)}</td></tr></tfoot></table></div></Disclosure></Card>;
}

const shares=(q:number)=>String(+q.toFixed(4));
/** Issue 757: this year's realized gains and each holding's lots with purchase date, cost and term. Estimated unless Fidelity's own closed-lot file is present. */
function Lots({data}:{data:TaxData}){
 const inv=data.investment,rz=inv?.realized,rows=data.gains.accounts.flatMap(a=>a.holdings.filter(h=>h.lots&&h.lots.length).map(h=>({a:a.label,h}))),
  // One source of truth (owner, 2026-12-13): when the estimate above runs on the year-to-date figures from the tax-year file and the activity history finds no sale this year to rebuild, this card shows those same figures, not a $0 from a history that has nothing to say. A rebuild that did count sales keeps its own figures and its first-in-first-out note.
  fromFile=!!inv&&!!rz&&rz.count===0&&inv.shortTerm!=null&&inv.longTerm!=null&&inv.sources?.shortTerm!=='history'&&inv.sources?.longTerm!=='history',
  flags=[...(rz?.flags??[]),...data.gains.accounts.flatMap(a=>a.lotsFlags??[]).filter(f=>!rz?.flags.some(x=>x.endsWith(f)))].filter(f=>!(fromFile&&/first in first out/.test(f)));
 if(!rz&&!rows.length)return <NotAvailable label="Realized gains and lots">Your exports do not list tax lots. Add an activity history, Fidelity’s Realized Gain/Loss download or your broker’s sales to see them.</NotAvailable>;
 const st=fromFile?inv!.shortTerm!:rz?.shortTerm??0,lt=fromFile?inv!.longTerm!:rz?.longTerm??0,year=rz?.year??'';
 // Counted sales are shown even when they are not all of them; the gap is then named (issue 1166).
 // A history that stops early is partial even when the file supplies the gains: the figures shown here are the history's own.
 const short=!fromFile&&!!rz&&(!rz.covered||inv?.shortTerm==null||inv?.longTerm==null),shown=fromFile||!!rz&&(rz.count>0||rz.covered&&!rz.leftOut),gaps=short?uncoveredSales(inv):[];
 const sold=shown?`Realized so far in ${year}${short&&(!rz!.covered||rz!.leftOut>0)?', partial':''}: ${st<0?'−':''}${dollars(Math.abs(st))} short-term, ${lt<0?'−':''}${dollars(Math.abs(lt))} long-term`:`Realized gains for ${year||'this year'} are not available`;
 const lot=(l:OpenLot,i:number)=><tr key={i}><td>{l.acquired?formatDate(l.acquired,'day'):'Not in your history'}</td><td>{shares(l.quantity)}</td><td>{l.cost==null?'—':dollars(l.cost)}</td>
  <td data-direction={l.gain==null?undefined:l.gain<0?'down':'up'}>{l.gain==null?'—':`${l.gain<0?'':'+'}${dollars(l.gain)}`}</td><td>{TERM[l.term]}</td></tr>;
 return <Card data-label="Realized gains and lots"><Takeaway>{sold}</Takeaway>
  {fromFile?<p className="ui-caption">The same year-to-date figures as Tax this year, above.</p>:!!rz&&(rz.count>0||rz.leftOut>0)&&<p className="ui-caption">{`${rz.label} ${rz.count} sale${rz.count===1?'':'s'} counted${rz.leftOut?`, ${rz.leftOut} left out (${rz.left?rz.left.map(x=>COPY.tax.leftOut(x.count,x.account,x.what)).join('; '):'no cost in your history'})`:''}.`}</p>}
  {!fromFile&&!!rz?.distributions&&<p className="ui-caption">{COPY.tax.distributions(dollars(rz.distributions))}</p>}
  {gaps.length>0&&<StatusMessage kind="missing">{COPY.tax.incomplete(gaps)}</StatusMessage>}
  {flags.map(f=><StatusMessage key={f} kind="estimated">{f}</StatusMessage>)}
  {rows.length>0&&<Disclosure variant="card" title={`Lots in ${rows.length} holding${rows.length===1?'':'s'}`}>
   {rows.map(({a,h})=><div key={`${a}${h.symbol}`}><p className="ui-caption"><b>{h.symbol}</b>{` · ${a} · ${TERM[h.term]}`}{h.lotsNote?` · ${h.lotsNote}`:''}</p>
    <div className="ui-table-scroll" role="region" aria-label={`Lots of ${h.symbol}`} tabIndex={0}><table className="ui-table gains"><thead><tr><th>Bought</th><th>Shares</th><th>Cost</th><th>Gain or loss</th><th>Term</th></tr></thead>
     <tbody>{h.lots!.map(lot)}</tbody></table></div></div>)}</Disclosure>}
 </Card>;
}

function Where({t}:{t:TaxData['whereTaxesApply']}){
 const groups=t.groups;const tax=groups.find(g=>g.key==='taxable');
 const color={taxable:'var(--tx-ord)',deferred:'var(--tx-lt)',free:'var(--tx-pale)'};
 if(!groups.some(g=>g.accounts.length))return <Card data-label="Where taxes apply"><Takeaway>No accounts yet</Takeaway></Card>;
 return <Card data-label="Where taxes apply"><Takeaway>{`${money(tax?.value??0)} of ${money(t.total)} in investments is in taxable accounts`}</Takeaway>

  <div className="split" aria-hidden="true">{groups.map(g=><i key={g.key} className={g.key==='free'?'sw-pale':''} style={{width:`${g.share*100}%`,background:color[g.key]}}/>)}</div>
  <ul className="split-rows">{groups.filter(g=>g.accounts.length).map(g=><li key={g.key}><i className={g.key==='free'?'sw-pale':''} style={{background:color[g.key]}}/>
   <span data-def={g.key} tabIndex={0}>{g.label}</span><b>{`${money(g.value)} · ${percent(g.share)}`}</b>
   <small>{g.accounts.map(a=>a.label+(a.nonMarket?' (non-market)':'')).join(', ')}</small></li>)}</ul></Card>;
}

function FinePrint({r,data,today}:{r:Rate|null;data:TaxData;today:string}){
 const i=data.investment,span=i?.from&&i.asof?`${formatDate(i.from,'day')} to ${formatDate(i.asof,'day')}`:'this year';
 const partial=partialIncome(i);
 const pos=data.gains.accounts.find(a=>a.asof)?.asof;
 return <Disclosure variant="card" title="Fine print"><ul>
  {!!partial?.missing.length&&<li id="tax-coverage" tabIndex={-1}>* {COPY.tax.incomplete(partial.missing)} The full estimate may rise with additional income or fall with losses. Check your broker’s realized gains and dividend breakdown.</li>}
  <li><b>Tax this year</b><ul>
   {r&&<li>{`Federal tax only. From your filing status and pay (${statusWords(r.status)}, about ${dollars(r.pay)}), less the 2026 standard deduction (${dollars(STD[r.status])}). This year's investment income is added on top: short-term gains and ordinary dividends at ordinary rates; long-term gains and qualified dividends at 0%, 15% or 20%, by the band they land in.`}</li>}
   <li>{`From this year's sales and payouts in your taxable accounts, ${span}.`}</li>
   <li>Dividends come from your activity history or your account file. A reinvested dividend counts once. One with no type is counted as ordinary, the higher tax, as an estimate. Bank and bond interest and other income are not counted.</li>
   {!!i?.rothConversion?.amount&&<li>{`The Roth conversion of ${dollars(i.rothConversion.amount)} is from your activity history, added to ordinary income as if all of it was pre-tax money. After-tax money in the account would lower the tax. An estimate, not advice.`}</li>}
   {i?.status&&<li>{i.status}</li>}
   <li>Federal estimates include a 3.8% tax on the smaller of net investment income or modified adjusted gross income above $250,000 for joint filers and $200,000 for single or head-of-household filers. We approximate that income using pay and net investment income.</li>
   <li>In the chart, band width shows tax dollars, not income.</li></ul></li>
  {data.estimatedTax&&<EstimatedFinePrint rules={data.estimatedTax} today={today}/>}
  <li><b>Room in your tax brackets</b><ul>
   <li>Assumes the standard deduction. If you itemize, or put pay into a pre-tax 401(k) beyond what W-2 box 1 leaves out, your taxable income is lower.</li>
   <li>Losses first cancel this year's gains. Up to $3,000 more ($1,500 if married filing separately) comes off other income; the rest carries forward with no time limit.</li>
   </ul></li>
  <li><b>If you sold at a loss</b><ul>
   <li>Tax lots from your latest Positions export{pos?` (${formatDate(pos,'day')})`:''}, at the same rates as above.</li>
   <li>Short-term losses offset short-term gains first; long-term losses offset long-term gains.</li>
   <li>Check all accounts for replacement purchases. Automatic purchases are inferred from past activity and may change.</li>
   <li>Only gains and losses in the report count. Earlier losses count if supplied in the tax-year file.</li></ul></li>
  <li><b>Selling everything</b><ul>
   <li>{`Cost basis from your latest Positions export${pos?`, ${formatDate(pos,'day')}`:''}. A holding with no basis is left out, never guessed.`}</li>
   <li>The tax column assumes every fund lot was held over a year, with the gains added on top of this year's income.</li>
   {data.gains.accounts.some(a=>a.holdings.some(h=>h.shortGain!=null&&!h.lots))&&<li>Vested company shares: each lot's cost is its value when it vested, already taxed as pay, so only the rise since is a gain. Lots held a year or less are taxed at your ordinary rate, the rest at the long-term rate. The same figures as the Company stock card.</li>}
   <li>Nothing is taxed until you sell.</li></ul></li>
  <li><b>Realized gains and lots</b><ul>
   <li>A sale counts as your broker’s own when your account file lists it, or when Fidelity’s Realized Gain/Loss download is in your history folder. Otherwise it is rebuilt first in first out from your activity history, which may not match the lots you chose to sell.</li>
   <li>Shares bought before your history starts, or moved in from another account, have no date or cost in it. They are shown as not in your history and left out of the gains, never guessed.</li></ul></li>
  <li><b>Where taxes apply</b><ul><li>From the account type you set for each account.</li></ul></li>
 </ul></Disclosure>;
}

export function Tax({owner,data,initialRate,blank,samplePreview,today=localToday()}:{/** The reader's own day, not the day the report was built. */today?:string;/** Whose tax this is. */owner?:string;samplePreview?:boolean;data?:TaxData;initialRate?:Rate|null;blank?:boolean}){
 // `blank` (the dashboard): the form starts empty on every visit, with nothing pre-filled or remembered. Otherwise the invented
 // demo households carry a sample rate, which wins over a rate left in this browser by an earlier visit.
 const sample=blank&&!samplePreview?null:data?.sampleRate??null,start=blank?sample:initialRate??sample;
 const [rate,setRate]=useState<Rate|null>(blank?null:initialRate??null);
 const [editing,setEditing]=useState(blank||!initialRate);
 const [status,setStatus]=useState<Status|null>(start?.status??null);
 const [digits,setDigits]=useState(start?String(start.pay):'');
 // Held here, not in the card, so changing the filing status or pay keeps them. In memory only, like the rate: leaving Taxes clears both.
 const [answers,setAnswers]=useState(NO_ANSWERS);
 const tip=useDefinitions(DEFS);
 if(!data)return <CardStack className="tax2"><PageHeader title="Tax"/><Card><StatusMessage kind="missing">The tax view is not available for this report. Refresh it in the UFO app.</StatusMessage></Card></CardStack>;
 const pay=digits?+digits:null,ok=!!status&&pay!=null,confirmed=!!rate&&!editing,inv=incomeOf(data.investment);
 const confirm=()=>{if(!ok)return;const x={status:status!,pay:pay!};setRate(x);setEditing(false);};
 const gaps=inv?[]:missingIncome(data.investment);
 const why=data.investment?.rothConversion?.unvalued?`${COPY.tax.unvalued}${gaps.length>1?' '+COPY.tax.incomplete(gaps):''}`:`${data.investment?.status||'This year’s sales and dividends are not in your exports.'}${gaps.length?' '+COPY.tax.incomplete(gaps):''}`;
 const chartIncome=inv??partialIncome(data.investment)?.income;
 const exhibits=(r:Rate)=><>
  {chartIncome?<TaxThisYear r={r} inv={chartIncome} investment={data.investment}/>:<NotAvailable label="Tax this year">{why}</NotAvailable>}
  {data.estimatedTax&&<EstimatedPayment rules={data.estimatedTax} status={r.status} today={today} answers={answers} onAnswers={setAnswers}/>}
  {data.roth&&<RothCheck key={r.status+":"+r.pay} data={data.roth} rate={r} inv={inv}/> }
  {inv?<Room r={r} inv={inv}/>:<NotAvailable label="Room in your tax brackets">{why}</NotAvailable>}
  <LossComparison r={r} inv={inv} investment={data.investment}/>
  <SellAll r={r} inv={inv} data={data}/>
  <div className="demoted"><Lots data={data}/><Where t={data.whereTaxesApply}/></div>
  <FinePrint r={r} data={data} today={today}/></>;
 // The bracket named in the summary is the one the last dollar of ordinary income lands in, investments included.
 const bracket=rate?pct((top=>top>0?ordRateAt(rate.status,top):0)(inv?compute(rate,inv).base.ordTop:rate.pay-STD[rate.status])):'';
 return <CardStack className="tax2"><PageHeader title="Tax"/>
  <ChoiceGate heading={owner?COPY.tax.owner(owner):"Determine your tax rate"} confirmed={confirmed} canConfirm={ok} confirmLabel="Show my tax" onConfirm={confirm}
   onChange={()=>{if(rate){setStatus(rate.status);setDigits(String(rate.pay));}setEditing(true);}}
   summary={rate?`${owner?owner+' · ':''}${bracket} bracket · ${statusWords(rate.status)} · ${dollars(rate.pay)} pay`:''}
   picker={<RateFields previewBracket={false} status={status} digits={digits} onStatus={setStatus} onDigits={setDigits} onEnter={confirm}/>}
   >
   {confirmed&&rate&&exhibits(rate)}
  </ChoiceGate>
  {tip}
 </CardStack>;
}
