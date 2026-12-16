import {DollarPlot,Insight} from './ui/Evidence';
import {RothCheck} from './Roth';
// Tax tab (layout mock v5, docs/mocks/tax-tab-v5.html): a rate picker first, then what depends on it. Information, not tax advice.
// Read-only: nothing is sold or proposed. A figure the exports cannot give is shown as not available, never guessed.
import {useEffect,useLayoutEffect,useMemo,useRef,useState} from 'react';
import {ChoiceGate} from './ui/ChoiceGate';
import {useDefinitions,Info,Term} from './ui/definitions';
import {Card,CardStack,SelectField,PageHeader,Takeaway,StatusMessage,Disclosure} from './ui/components';
import {money,percent,formatDate} from './ui/format';
import {SankeyWide,SankeyList,useWidth} from './tax-sankey';
import {FOOTER,STATUSES,STD,LTT,ORD,LOSS_CAP,RATE_KEY,dollars,pct,words2,federalRates,ordRateAt,scenario,compute,lotCut,sumLoss,harvestSaving,buildChecklist,incomeOf,parseRate,
 saleTaxEstimate,type TaxData,type Rate,type Status,type Income,type Investment,type LossLot,type OpenLot,type Harvest,type Checklist} from './tax-model';

const DEFS:Record<string,[string,string]>={
 st:['Short-term gains','Profit on shares sold within a year of buying them. Taxed at your ordinary rate, like your pay.'],
 lt:['Long-term gains','Profit on shares held more than a year before selling. Taxed at 0%, 15% or 20%, depending on income.'],
 od:['Ordinary dividends','Dividends that don’t qualify for the lower rate, such as most bond-fund and money-market payouts. Taxed like your pay.'],
 qd:['Qualified dividends','Most stock-fund dividends, if you held the shares more than 60 days around the payout. Taxed at the lower long-term rate.'],
 wash:['Wash sale','Selling at a loss and buying the same or a nearly identical fund within 30 days before or after, in any of your accounts, including a reinvested dividend. The loss moves into the new shares instead of counting this year. The IRS doesn’t define “nearly identical”: funds that track the same index are commonly treated as identical, so the avoid list is the cautious view. A fund that tracks a different index is generally treated as different. Not tax advice.'],
 ltcg:['Long-term capital gains tax','What you’d owe if you sold today and every lot had been held over a year, with the gains added on top of this year’s income. A loss lowers it.'],
 cgt:['Capital gains tax','What you’d owe if you sold today, with the gains added on top of this year’s income. Funds are taken as held over a year. Company shares are taxed lot by lot: held a year or less at your ordinary rate, longer at the long-term rate. A loss lowers it.'],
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
export function RateFields({status,digits,onStatus,onDigits,onEnter,id='tax-pay'}:{id?:string;status:Status|null;digits:string;onStatus(s:Status):void;onDigits(d:string):void;onEnter():void}){
 const pay=digits?+digits:null,ok=!!status&&!!pay&&pay>0;
 return <div className="tax-pick">
  <fieldset><legend>Filing status</legend>
   <div className="seg">{STATUSES.map(s=><button type="button" key={s.value} aria-pressed={status===s.value} onClick={()=>onStatus(s.value)}>{s.label}</button>)}</div></fieldset>
  <fieldset><label className="lab" htmlFor={id}>Household pay, before tax</label>
   <div className="money"><span>$</span><input id={id} inputMode="numeric" autoComplete="off" placeholder="180,000" value={digits?(+digits).toLocaleString('en-US'):''}
    onChange={e=>onDigits(e.target.value.replace(/\D/g,'').slice(0,8))} onKeyDown={e=>{if(e.key==='Enter'&&ok)onEnter();}}/></div>
   <p className="hint">Both of you, before investments. W-2 box 1 is fine.</p></fieldset>
  <p className={`pick-res${ok?'':' wait'}`} aria-live="polite">{ok?`That puts you in the ${pct(federalRates({status:status!,pay:pay!}).ordinary)} bracket before any investment income.`:'Pick both to see your rates.'}</p>
 </div>;
}

const NotAvailable=({label,children}:{label:string;children:string})=><Card data-label={label}><Takeaway>{`${label}: not available`}</Takeaway><StatusMessage kind="missing">{children}</StatusMessage></Card>;

// ---- Exhibits ----
function TaxThisYear({r,inv,investment}:{r:Rate;inv:Income;investment?:Investment}){
 const c=useMemo(()=>compute(r,inv),[r,inv]),[ref,w]=useWidth(),B=c.base,yr=yearOf(investment);
 const alt=c.sources.map(s=>`${s.name}: ${s.sub}, ${dollars(s.tax)} tax`).join('. ')+`. Total ${dollars(c.total)}.`;
 return <Card data-label="Tax this year">
  <Takeaway>{`Your ${yr?`${yr} `:''}investment tax so far is estimated at ${dollars(c.total)}`}</Takeaway>
  <div className="sk">
   <div className="sk-wide" ref={ref} role="img" aria-label={alt}><SankeyWide c={c} width={w}/></div>
   <div className="sk-narrow"><SankeyList c={c}/></div>
   <div className="sk-key sk-wide" aria-hidden="true"><span><i style={{background:'var(--tx-ord)'}}/><span>{`Ordinary rates (${words2(B.oS)})`}</span></span>
    <span><i style={{background:'var(--tx-lt)'}}/><span>{`Long-term rates (${words2(B.lS)})`}</span></span></div>
  </div></Card>;
}

function Room({r,inv}:{r:Rate;inv:Income}){
 const B=compute(r,inv).base,s=r.status,[a,b]=LTT[s],OT=B.ordTop,top=B.top;
 const nb=ORD[s].findIndex(([t])=>OT<t),[ordEdge,ordNow]=ORD[s][nb],ordNext=ORD[s][nb+1]?.[1];
 const ltNow=top<a?0:top<b?.15:.20,ltEdge=top<a?a:top<b?b:null,ltRoom=ltEdge?ltEdge-top:null;
 const head=ltRoom!=null?`You could take about ${dollars(ltRoom)} more in long-term gains at ${pct(ltNow)}`:'Every extra long-term gain is taxed at 20% at your income';
 const ordRoom=ordEdge-OT,max=Math.min(Math.max(OT+ordRoom,ltEdge??top)*1.06,Math.max(top*1.6,OT+ordRoom*1.06));
 const P=(x:number)=>`${Math.min(100,x/max*100).toFixed(2)}%`;
 const seg=(x0:number,x1:number,c:string,cls='')=>x1>x0?<i key={`${x0}-${c}`} className={cls} style={{left:P(x0),width:`calc(${P(x1)} - ${P(x0)})`,background:c}}/>:null;
 const mk=(x:number,txt:string,pos:string)=>x>max?null:<div className={`room-mk ${pos}`} style={{left:P(x)}}><span className={x/max>.6?'r':''}>{txt}</span></div>;
 const facts:[string,string][]=[];
 if(ordNext!=null)facts.push([`More short-term gains at ${pct(ordNow)}`,dollars(ordRoom)]);
 if(ltNow>0&&B.lS.some(x=>x[0]<ltNow))facts.push([`Gains a loss could bring down to ${pct(B.lS[0][0])}`,dollars(B.lS.filter(x=>x[0]===ltNow).reduce((t,x)=>t+x[1],0))]);
 facts.push(['Taxable income this year',dollars(top)]);
 return <Card data-label="Room in your tax brackets"><Takeaway>{head}</Takeaway>
  <div className="room" aria-hidden="true"><div className="room-bar">{seg(0,B.payT,'var(--line-2)')}{seg(B.ordBase,OT,'var(--tx-ord)')}{seg(OT,top,'var(--tx-lt)')}{ltEdge?seg(top,Math.min(ltEdge,max),'transparent','room-free'):null}</div>
   {ordNext!=null&&mk(ordEdge,`${pct(ordNext)} ordinary from ${dollars(ordEdge)}`,'up')}{ltEdge&&mk(ltEdge,`${pct(ltNow===0?.15:.20)} long-term from ${dollars(ltEdge)}`,'down')}</div>
  <div className="sk-key room-key" aria-hidden="true"><span><i style={{background:'var(--line-2)'}}/>Pay, after the standard deduction</span><span><i style={{background:'var(--tx-ord)'}}/>Short-term gains, dividends</span>
   <span><i style={{background:'var(--tx-lt)'}}/>Long-term gains, qualified dividends</span>{ltEdge&&<span><i className="room-free"/>Room at your current rate</span>}</div>
  <div className="ui-facts">{facts.map(([k,v])=><div key={k}><small>{k}</small><b>{v}</b></div>)}</div>
  <p className="ui-status room-warn" data-kind="estimated"><b>Loss limit.</b>{` The most losses can cut this year: your ${dollars(inv.shortTerm+inv.longTerm)} of gains plus ${dollars(LOSS_CAP)} of pay. The rest carries to later years.`}</p>
 </Card>;
}

/** What to keep out of every account for 30 days after a sale: the fund itself, then funds on the same index. Shown in a tooltip (Wash sale), not under the holding. */
const avoid=(l:LossLot)=>l.avoid&&l.avoid.length>0?`Avoid buying for 30 days: ${l.avoid.join(', ')}${l.avoid.length>1?' (same index)':''}`:'';
function WhatIf({r,inv,lots,year}:{r:Rate;inv:Income;lots:LossLot[]|null;year:string}){
 const c=useMemo(()=>compute(r,inv),[r,inv]),TOTAL=c.total,[on,setOn]=useState<Set<string>>(new Set());
 if(lots==null)return <NotAvailable label="If you sold at a loss">Your exports do not list tax lots with purchase dates, so lot-by-lot losses are not available.</NotAvailable>;
 const cuts=lots.map(l=>lotCut(r,inv,TOTAL,l)),Y=TOTAL-scenario(r.status,r.pay,inv,sumLoss(lots,'st'),sumLoss(lots,'lt')).tax;
 const ticked=lots.filter(l=>on.has(l.lotId)),sc=scenario(r.status,r.pay,inv,sumLoss(ticked,'st'),sumLoss(ticked,'lt')),cut=TOTAL-sc.tax,after=sc.tax;
 const n=ticked.filter(l=>!l.wash).length,w=ticked.some(l=>l.wash),base=Math.max(TOTAL,1);
 const head=lots.length===0?'You have no holdings at a loss to sell':Y>=0.5?`Selling eligible lots could reduce federal tax by about ${dollars(Y)}`:'Selling these would not lower this year’s tax';
 const delta=cut>=0.5?`${dollars(cut)} less, from ${n} sale${n>1?'s':''}`+(sc.carry>0.5?`; ${dollars(sc.carry)} of loss carries to next year`:''):(w?'A wash sale changes nothing this year':n?'No estimated reduction this year':'Nothing ticked yet');
 return <Card data-label="If you sold at a loss"><Takeaway>{head}</Takeaway>
  {lots.length>0&&<><Insight>Compare individual lots against this year’s gains. Check replacement purchases and automatic reinvestments before counting a loss. The broker checklist below has its own selection.</Insight>
  <div className="wi"><div className="wi-list" role="group" aria-label="Holdings at a loss">
   <div className="wi-hd" aria-hidden="true"><span/><span>Holding</span><span>Loss</span><span>Tax saved</span></div>
   {lots.map((l,i)=><label className="ui-check-row" data-tone="portfolio" key={l.lotId}>
    <input type="checkbox" checked={on.has(l.lotId)} onChange={e=>setOn(s=>{const t=new Set(s);if(e.target.checked)t.add(l.lotId);else t.delete(l.lotId);return t;})}/>
    <span><span className="wi-nm">{l.symbol}{!l.wash&&avoid(l)&&<Info title="Wash sale">{avoid(l)}</Info>}</span><small>{l.detail}<span className="lossm">{` · loss ${dollars(l.loss)}`}</span></small></span>
    <span className="num loss">{`−${dollars(l.loss)}`}</span>
    {l.wash||Math.round(cuts[i])<1?<span className="num zero">$0 this year</span>:<span className="num save">{`saves ${dollars(cuts[i])}`}</span>}
    {l.wash&&<span className="ui-status wi-warn" data-kind="estimated">{avoid(l)?<Term title="Wash sale" body={avoid(l)}><b>Wash sale.</b></Term>:<b data-def="wash" tabIndex={0}>Wash sale.</b>}{` ${l.wash}`}</span>}</label>)}
  </div>
  <div className="wi-sum" aria-live="polite" aria-atomic="true"><span className="ui-label">{`Estimated ${year?`${year} `:''}tax`}</span>
   <div className="wi-ba">{cut>=0.5?<><s><span className="ui-sr">was </span>{dollars(TOTAL)}</s><span aria-hidden="true">→</span><b><span className="ui-sr">now </span>{dollars(after)}</b></>:<b>{dollars(TOTAL)}</b>}</div>
   <div className="wi-bar" aria-hidden="true"><i style={{width:`${Math.max(0,after/base*100)}%`}}/><u style={{left:`${Math.max(0,after/base*100)}%`,width:`${Math.min(100,cut/base*100)}%`}}/></div>
   <div className="wi-delta">{delta}</div></div></div></>}
 </Card>;
}

/** Issue 758: loss lots across the household, largest first, each with term, loss and wash-sale status, and how far the losses go this year.
 * Facts and rules only; nothing here says to sell. The lots counted are those with no wash sale in the way. */
/** Issue 760: the rule for keeping this loss, as a fact: the fund and its same-index funds, in any account, for 30 days after the sale. */
const keepLine=(l:LossLot)=>{
 if(!l.holdUntil||!l.avoid?.length)return '';
 const peers=l.avoid.slice(1),shown=peers.slice(0,4).join(', ')+(peers.length>4?` and ${peers.length-4} more`:'');
 return `To keep the loss, don’t buy ${l.avoid[0]}${peers.length?` or a same-index fund (${shown})`:''} in any account through ${formatDate(l.holdUntil,'day')}${l.saleOn?` (30 days after a sale on ${formatDate(l.saleOn,'day')})`:''}.`;
};
/** Issue 759: the federal tax a harvest of every usable lot would remove, from the filing status and pay entered above. An estimate; state tax is issue 397. */
function SavedLine({h,r,inv}:{h:Harvest;r:Rate|null;inv:Income|null}){
 if(!r)return <p className="ui-status hv-save" data-kind="missing">Enter your filing status and pay above to see the federal tax these losses could save.</p>;
 if(!inv)return <p className="ui-status hv-save" data-kind="missing">This year’s gains and dividends are not available, so the tax these losses could save is not shown.</p>;
 const usable=h.lots.filter(l=>!l.wash);
 if(!usable.length)return <p className="ui-status hv-save" data-kind="estimated">Every lot would be a wash sale today, so none would lower this year’s tax.</p>;
 const s=harvestSaving(r,inv,usable,h.carryover);
 return <p className="ui-status hv-save" data-kind="estimated" aria-live="polite"><b>{s.saved>=1?`About ${dollars(s.saved)} less federal tax this year`:'No change in federal tax this year'}</b>
  {` if all ${usable.length} lot${usable.length===1?'':'s'} without a wash sale were sold (estimate, federal only; state is issue 397).`}</p>;
}
function HarvestList({h,r,inv,on,toggle}:{h?:Harvest|null;r:Rate|null;inv:Income|null;on:Set<string>;toggle(id:string):void}){
 if(!h)return <NotAvailable label="Loss lots across your household">Your exports do not list tax lots with purchase dates, so lot-by-lot losses are not available.</NotAvailable>;
 if(!h.count)return <Card data-label="Loss lots across your household"><Takeaway>No lots at a loss in your taxable accounts</Takeaway></Card>;
 const o=h.offset,many=h.owners.length>1,usable=h.count-h.washCount;
 const line=o==null?'This year’s realized gains are not available, so how far these losses go is not shown.'
  :`${dollars(o.losses)} of losses${h.carryover?' (with those carried over)':''} would cancel ${dollars(o.againstGains)} of this year’s ${dollars(Math.max(o.gains,0))} in gains${o.againstOrdinary>0?` and lower other income by ${dollars(o.againstOrdinary)} (limit ${dollars(h.limit)})`:''}${o.carriedForward>0?`; ${dollars(o.carriedForward)} would carry to next year`:''}.`;
 return <Card data-label="Loss lots across your household"><Takeaway>{`${dollars(h.total)} of losses sit in ${usable} lot${usable===1?'':'s'} across your taxable accounts`}</Takeaway>
  <p className="ui-caption">{line}</p>
  <SavedLine h={h} r={r} inv={inv}/>
  <div className="ui-table-scroll" role="region" aria-label="Loss lots, largest first" tabIndex={0}>
   <table className="ui-table gains"><thead><tr><th><span className="ui-sr">On your checklist</span></th><th>Holding</th><th>Account</th><th>Term</th><th>Loss</th><th><Def k="wash">Wash sale</Def></th></tr></thead>
    <tbody>{h.lots.map(l=><tr key={l.lotId}><td className="hv-tick"><input type="checkbox" checked={on.has(l.lotId)} onChange={()=>toggle(l.lotId)} aria-label={`Add the ${l.symbol} lot${l.account?` in ${l.account}`:''} to your broker checklist`}/></td><th scope="row">{l.symbol}{keepLine(l)&&<small className="hv-keep">{keepLine(l)}</small>}{(l.forward??[]).map((f,i)=><small key={i} className="hv-keep" data-kind={f.kind}>{f.text}</small>)}</th><td>{l.account?`${l.account}${many&&l.owner?` · ${l.owner}`:''}`:'—'}</td><td>{TERM[l.term]}</td>
     <td data-direction="down">{`−${dollars(l.loss)}`}</td>
     <td>{l.wash?(l.washClears?`Not allowed before ${formatDate(l.washClears,'day')}`:'Flagged'):'None found'}</td></tr>)}</tbody></table></div>
  {o!=null&&o.room>=1&&<p className="ui-caption">{`About ${dollars(o.room)} more in losses would still count this year.`}</p>}
 </Card>;
}

// ---- Issue 762: the list to take to the broker. Read-only: UFO places no orders and links to no trading page. ----
const TICK_KEY='ufo.plus.tax.checklist';
function loadTicks():string[]{try{const v=JSON.parse(localStorage.getItem(TICK_KEY)||'[]');return Array.isArray(v)?v.filter(x=>typeof x==='string'):[];}catch{return [];}}
function saveTicks(ids:Set<string>){try{localStorage.setItem(TICK_KEY,JSON.stringify([...ids]));}catch{/* private mode: the ticks just aren't remembered */}}
const keepShort=(avoid:string[])=>{
 const peers=avoid.slice(1),shown=peers.slice(0,4).join(', ')+(peers.length>4?` and ${peers.length-4} more`:'');
 return `${avoid[0]}${peers.length?` and same-index funds (${shown})`:''}`;
};
export function BrokerChecklist({c,year}:{c:Checklist;year:number}){
 const print=()=>{
  const b=document.body;b.classList.add('print-checklist');
  const done=()=>{b.classList.remove('print-checklist');window.removeEventListener('afterprint',done);};
  window.addEventListener('afterprint',done);window.print();};
 const n=c.groups.reduce((t,g)=>t+g.items.length,0),by=formatDate(c.deadline,'day'),thru=formatDate(c.holdThroughDeadline,'day');
 return <Card data-label="Checklist for your broker" className="hv-checklist"><Takeaway>{`${n} lot${n===1?'':'s'} on your checklist for your broker`}</Takeaway>
  <p className="ui-caption">{`Trade date by ${by}. The sale has to trade by then; the settlement date does not count. To sell a particular lot, ask the broker for specific lot identification: the default is usually the oldest shares first. After a sale, no buying the same or a same-index fund in any account for 30 days after the trade date: through ${thru} for a trade on ${by}.`}</p>
  {c.lateCount>0&&<StatusMessage kind="estimated">{`${c.lateCount} lot${c.lateCount===1?'':'s'} below cannot be sold by ${by} without a wash sale, so the loss would not count in ${year}.`}</StatusMessage>}
  {c.groups.map(g=><div key={g.account} className="hv-acct"><h3 className="hv-acct-h">{g.account}<small>{[g.broker,g.owner].filter(Boolean).join(' · ')}</small></h3>
   <div className="ui-table-scroll" role="region" aria-label={`Lots on the checklist, ${g.account}`} tabIndex={0}>
    <table className="ui-table gains"><thead><tr><th>Holding</th><th>Lot bought</th><th>Shares</th><th>Loss</th><th>Do not buy</th></tr></thead>
     <tbody>{g.items.map(x=><tr key={x.lotId}><th scope="row">{x.symbol}{x.waitUntilSale&&x.saleOn&&<small className="hv-keep">{x.inTime?`Trade on or after ${formatDate(x.saleOn,'day')}: a recent purchase would make an earlier sale a wash sale.`:`The earliest sale that keeps the loss is ${formatDate(x.saleOn,'day')}, after the deadline.`}</small>}</th>
      <td>{x.acquired?formatDate(x.acquired,'day'):'—'}</td><td>{x.quantity!=null?shares(x.quantity):'—'}</td><td data-direction="down">{`−${dollars(x.loss)}`}</td>
      <td>{x.avoid.length?`${keepShort(x.avoid)}, in any account, for 30 days after the trade date`:'—'}</td></tr>)}</tbody></table></div></div>)}
  {c.stops.length>0&&<div className="hv-stops"><h3 className="hv-acct-h">Automatic purchases to check</h3><ul>{c.stops.map(x=><li key={`${x.kind}${x.symbol}${x.account}`}>
   {`${x.kind==='reinvestment'?'Turn off dividend reinvestment on':'Pause automatic buys of'} ${x.symbol} in ${x.account}${x.other?` (${x.owner}’s account)`:''} until 30 days after the trade date (through ${thru} for a trade on ${by}).`}</li>)}</ul></div>}
  <p className="ui-caption">Lot dates, shares and losses are estimated from your exports; check them against the broker’s own lot list. Information, not tax advice. UFO places no orders.</p>
  <div className="hv-print"><button type="button" className="ui-button" onClick={print}>Print this list</button></div>
 </Card>;
}
function HarvestSection({h,r,inv,persist}:{h?:Harvest|null;r:Rate|null;inv:Income|null;persist:boolean}){
 const [on,setOn]=useState<Set<string>>(new Set());
 const year=new Date().getFullYear();
 useEffect(()=>{if(persist)setOn(new Set(loadTicks()));},[persist]);
 const toggle=(id:string)=>setOn(s=>{const t=new Set(s);if(t.has(id))t.delete(id);else t.add(id);if(persist)saveTicks(t);return t;});
 const chosen=(h?.lots??[]).filter(l=>on.has(l.lotId));
 return <><HarvestList h={h} r={r} inv={inv} on={on} toggle={toggle}/>
  {h&&h.count>0&&(chosen.length?<BrokerChecklist c={buildChecklist(chosen,year)} year={year}/>
   :<Card data-label="Checklist for your broker"><Takeaway>Your checklist for your broker is empty</Takeaway><p className="ui-caption">Tick lots in the table above to list them here with the date they must trade by and what not to buy afterwards.</p></Card>)}</>;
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
 // Vested company shares (issue 683) are taxed lot by lot: the part of the gain from lots held a year or less is short-term, the rest long-term; funds are taken as long-term.
 const S=rows.reduce((a,x)=>a+x.short,0),L=G-S,base=inv?saleTaxEstimate(r,inv).total:0;
 const extra=inv?saleTaxEstimate(r,inv,L,S).total-base:null,longOnly=inv?saleTaxEstimate(r,inv,L).total-base:null;
 const head=extra==null?`Your unrealized ${G>=0?'gains':'losses'} come to about ${dollars(Math.abs(G))}`:extra>=0.5?`Selling everything today would add about ${dollars(extra)} of tax`:'Selling everything today would add no federal tax';
 const cell=(x:Row)=>extra==null||longOnly==null||G===0?'—':dollars((L===0?0:longOnly*(x.gain-x.short)/L)+(S===0?0:(extra-longOnly)*x.short/S));
 const shortRows=rows.filter(x=>x.short>0).map(x=>x.symbol).join(', ');
 const chosen=rows.find(x=>x.symbol===symbol);
 const change=inv&&chosen?saleTaxEstimate(r,inv,chosen.gain-chosen.short,chosen.short).total-base:extra;
 return <Card data-label="Selling everything"><Takeaway>{missing.size?head.replace('Selling everything','Selling holdings with known basis'):head}</Takeaway>
  {missing.size>0&&<p className="ui-caption">{`Left out: ${[...missing].join(', ')} (no cost basis).`}</p>}
  {S!==0&&<p className="ui-caption">{`${dollars(S)} of the ${shortRows} gain is from shares vested within the last year. A sale today taxes that part at your ordinary rate, the rest at the long-term rate.`}</p>}
  {change!=null&&<>
   <SelectField label="Model a sale" value={chosen?.symbol??''} onChange={setSymbol}
    options={[{value:'',label:'All holdings with known basis'},...rows.map(x=>({value:x.symbol,label:x.symbol}))]}/>
   <div aria-live="polite">
    <DollarPlot label="Estimated federal investment tax" rows={[
     {name:'Before sale',value:base,role:'portfolio'},
     {name:'After selling '+(chosen?.symbol??'included holdings'),value:base+change,role:'proposal'}
    ]}/>
    <Insight><strong>{Math.abs(change)<.5?'No estimated change':dollars(Math.abs(change))+(change>0?' more':' less')} this year</strong> · {dollars(chosen?.value??V)} in proceeds before costs. Includes estimated 3.8% net investment income tax where applicable. Excludes state tax. Verify basis and holding dates, especially shares nearing long-term treatment. Funds assume long-term gains. This scenario excludes other experiments above.</Insight>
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
 if(!rz&&!rows.length)return <NotAvailable label="Realized gains and lots">Your exports do not list tax lots. Add Fidelity’s Realized Gain/Loss download or an activity history to see them.</NotAvailable>;
 const st=fromFile?inv!.shortTerm!:rz?.shortTerm??0,lt=fromFile?inv!.longTerm!:rz?.longTerm??0,year=rz?.year??'';
 const sold=fromFile||(rz&&rz.covered)?`Realized so far in ${year}: ${st<0?'−':''}${dollars(Math.abs(st))} short-term, ${lt<0?'−':''}${dollars(Math.abs(lt))} long-term`:`Realized gains for ${year||'this year'} are not available`;
 const lot=(l:OpenLot,i:number)=><tr key={i}><td>{l.acquired?formatDate(l.acquired,'day'):'Not in your history'}</td><td>{shares(l.quantity)}</td><td>{l.cost==null?'—':dollars(l.cost)}</td>
  <td data-direction={l.gain==null?undefined:l.gain<0?'down':'up'}>{l.gain==null?'—':`${l.gain<0?'':'+'}${dollars(l.gain)}`}</td><td>{TERM[l.term]}</td></tr>;
 return <Card data-label="Realized gains and lots"><Takeaway>{sold}</Takeaway>
  {fromFile?<p className="ui-caption">The same year-to-date figures as Tax this year, above.</p>:rz&&<p className="ui-caption">{`${rz.label} ${rz.count} sale${rz.count===1?'':'s'} counted${rz.leftOut?`, ${rz.leftOut} left out (no cost in your history)`:''}.`}</p>}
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
 return <Card data-label="Where taxes apply"><Takeaway>{`${money(tax?.value??0)} of your investments is taxable`}</Takeaway>
  <p className="ui-caption">{`${percent(tax?.share??0)} of ${money(t.total)}.`}</p>
  <div className="split" aria-hidden="true">{groups.map(g=><i key={g.key} className={g.key==='free'?'sw-pale':''} style={{width:`${g.share*100}%`,background:color[g.key]}}/>)}</div>
  <ul className="split-rows">{groups.filter(g=>g.accounts.length).map(g=><li key={g.key}><i className={g.key==='free'?'sw-pale':''} style={{background:color[g.key]}}/>
   <span data-def={g.key} tabIndex={0}>{g.label}</span><b>{`${money(g.value)} · ${percent(g.share)}`}</b>
   <small>{g.accounts.map(a=>a.label+(a.nonMarket?' (non-market)':'')).join(', ')}</small></li>)}</ul></Card>;
}

function FinePrint({r,data}:{r:Rate|null;data:TaxData}){
 const i=data.investment,span=i?.from&&i.asof?`${formatDate(i.from,'day')} to ${formatDate(i.asof,'day')}`:'this year';
 const pos=data.gains.accounts.find(a=>a.asof)?.asof;
 return <Disclosure variant="card" title="Fine print"><ul>
  <li><b>Tax this year</b><ul>
   {r&&<li>{`Federal tax only. From your filing status and pay (${statusWords(r.status)}, about ${dollars(r.pay)}), less the 2026 standard deduction (${dollars(STD[r.status])}). This year's investment income is added on top: short-term gains and ordinary dividends at ordinary rates; long-term gains and qualified dividends at 0%, 15% or 20%, by the band they land in.`}</li>}
   <li>{`From this year's sales and payouts in your taxable accounts, ${span}.`}</li>
   {i?.status&&<li>{i.status}</li>}
   <li>Excludes state tax. The sale and harvest estimates include the 3.8% surtax where applicable. Other bracket estimates exclude it. An estimate, not your tax bill.</li>
   <li>One rate per kind of income. If your income is near the top of a bracket, part of it may be taxed at the next rate. 2026 IRS brackets.</li>
   <li>In the chart, band width shows tax dollars, not income.</li></ul></li>
  <li><b>Room in your tax brackets</b><ul>
   <li>Assumes the standard deduction. If you itemize, or put pay into a pre-tax 401(k) beyond what W-2 box 1 leaves out, your taxable income is lower.</li>
   <li>Losses first cancel this year's gains. Up to $3,000 more ($1,500 if married filing separately) comes off other income; the rest carries forward with no time limit.</li>
   <li>A harvested loss lowers the cost basis of anything you buy back later, so it mostly delays tax rather than erasing it.</li></ul></li>
  <li><b>If you sold at a loss</b><ul>
   <li>Tax lots from your latest Positions export{pos?` (${formatDate(pos,'day')})`:''}, at the same rates as above.</li>
   <li>Short-term losses offset short-term gains first; long-term losses offset long-term gains.</li>
   <li>Assumes no matching fund is bought within 30 days before or after a sale, in any of your accounts (IRAs, your spouse's accounts and reinvested dividends count). Automatic investing and dividend reinvestment in any account can cause a wash sale, so pause them for the 30 days if you sell.</li>
   <li>The avoid list is the fund itself plus funds that track the same index. The IRS does not define “substantially identical”: funds on the same index are commonly treated as identical, funds on a different index generally are not. The list covers common funds only; a fund that is not on it shows just itself, which does not mean others are safe. Check a fund's prospectus. Only the part of a loss matching the shares bought back is deferred.</li>
   <li>A warning uses the purchases in your exports; it clears 31 days after the latest one if nothing more is bought.</li>
   <li>Taxable accounts only.</li></ul></li>
  <li><b>Loss lots across your household</b><ul>
   <li>Every lot at a loss in your taxable accounts, whoever owns it, largest first. Lots a recent purchase would make a wash sale are listed last and left out of the total.</li>
   <li>{`Losses first cancel this year's gains. Up to ${dollars(LOSS_CAP)} more ($1,500 if married filing separately) can lower other income; the rest carries to later years. Short-term and long-term losses are netted against each other before the limit applies.`}</li>
   <li>Losses carried over from earlier years are not in your exports. To include them, add {'"carryover": {"shortTerm": 0, "longTerm": 0}'} (from last year's return) to the local file .data/tax-year.json.</li>
   <li>The 30 days after a sale: a purchase of the same fund, or a fund on the same index, in any of your accounts (IRAs, 401(k)s and a spouse's too) would make it a wash sale. Reinvested dividends and recurring buys are inferred from your activity history (at least three buys at a steady gap, or an earlier reinvestment); UFO cannot see what is switched on at the broker or in a plan, so check those settings.</li>
   <li>{`Estimated tax saved: the federal tax with and without these losses, from your filing status and pay (the standard deduction, 2026 brackets). Losses cancel gains of the same term first (short-term at your ordinary rate, long-term at 0%, 15% or 20%), then the other term, then up to ${dollars(LOSS_CAP)} of other income at your ordinary rate; the rest carries forward and saves nothing this year. The 3.8% net investment income tax is included where income passes $250,000 (married filing jointly) or $200,000. State tax is not included (issue 397).`}</li>
   <li>Only this year's gains in your exports count. Gains in accounts UFO does not read, or an account you hid, are not included.</li></ul></li>
  <li><b>Selling everything</b><ul>
   <li>{`Cost basis from your latest Positions export${pos?`, ${formatDate(pos,'day')}`:''}. A holding with no basis is left out, never guessed.`}</li>
   <li>The tax column assumes every fund lot was held over a year, with the gains added on top of this year's income.</li>
   {data.gains.accounts.some(a=>a.holdings.some(h=>h.shortGain!=null))&&<li>Vested company shares: each lot's cost is its value when it vested, already taxed as pay, so only the rise since is a gain. Lots held a year or less are taxed at your ordinary rate, the rest at the long-term rate. The same figures as the Company stock card.</li>}
   <li>Nothing is taxed until you sell.</li></ul></li>
  <li><b>Realized gains and lots</b><ul>
   <li>A sale counts as Fidelity’s own closed lot when its Realized Gain/Loss download is in your history folder. Otherwise it is rebuilt first in first out from your activity history, which may not match the lots you chose to sell.</li>
   <li>Shares bought before your history starts, or moved in from another account, have no date or cost in it. They are shown as not in your history and left out of the gains, never guessed.</li></ul></li>
  <li><b>Where taxes apply</b><ul><li>From the account type you set for each account.</li></ul></li>
 </ul></Disclosure>;
}

const PLACEHOLDER:Rate={status:'mfj',pay:180000};
function load():Rate|null{try{return parseRate(localStorage.getItem(RATE_KEY));}catch{return null;}}
function save(r:Rate){try{localStorage.setItem(RATE_KEY,JSON.stringify(r));}catch{/* private mode: the answer just isn't remembered */}}

export function Tax({data,initialRate,blank,samplePreview}:{samplePreview?:boolean;data?:TaxData;initialRate?:Rate|null;blank?:boolean}){
 // `blank` (the dashboard): the form starts empty on every visit, with nothing pre-filled or remembered. Otherwise the invented
 // demo households carry a sample rate, which wins over a rate left in this browser by an earlier visit.
 const sample=blank&&!samplePreview?null:data?.sampleRate??null,start=blank?sample:initialRate??sample;
 const [rate,setRate]=useState<Rate|null>(start);
 const [editing,setEditing]=useState(!start);
 const [status,setStatus]=useState<Status|null>(start?.status??null);
 const [digits,setDigits]=useState(start?String(start.pay):'');
 useEffect(()=>{if(blank||initialRate!==undefined||sample)return;const r=load();if(r){setRate(r);setStatus(r.status);setDigits(String(r.pay));setEditing(false);}},[initialRate,sample,blank]);
 const tip=useDefinitions(DEFS);
 if(!data)return <CardStack className="tax2"><PageHeader title="Tax"/><Card><StatusMessage kind="missing">The tax view is not available for this report. Refresh it in the UFO app.</StatusMessage></Card></CardStack>;
 const pay=digits?+digits:null,ok=!!status&&!!pay&&pay>0,confirmed=!!rate&&!editing,inv=incomeOf(data.investment);
 const confirm=()=>{if(!ok)return;const x={status:status!,pay:pay!};if(!samplePreview)save(x);setRate(x);setEditing(false);};
 const why=data.investment?.status||'This year’s sales and dividends are not in your exports.';
 const exhibits=(r:Rate,fine:boolean)=><>
  {inv?<TaxThisYear r={r} inv={inv} investment={data.investment}/>:<NotAvailable label="Tax this year">{why}</NotAvailable>}
  {fine&&data.roth&&<RothCheck key={r.status+":"+r.pay} data={data.roth} rate={r} inv={inv}/> }
  {inv?<Room r={r} inv={inv}/>:<NotAvailable label="Room in your tax brackets">{why}</NotAvailable>}
  {inv?<WhatIf r={r} inv={inv} lots={data.investment?.lots??null} year={yearOf(data.investment)}/>:<NotAvailable label="If you sold at a loss">{why}</NotAvailable>}
  <HarvestSection h={data.investment?.harvest} r={fine?r:null} inv={inv} persist={!blank}/>
  <SellAll r={r} inv={inv} data={data}/>
  <div className="demoted"><Lots data={data}/><Where t={data.whereTaxesApply}/></div>
  <FinePrint r={fine?r:null} data={data}/></>;
 // The bracket named in the summary is the one the last dollar of ordinary income lands in, investments included.
 const bracket=rate?pct(ordRateAt(rate.status,inv?compute(rate,inv).base.ordTop:Math.max(0,rate.pay-STD[rate.status]))):'';
 return <CardStack className="tax2"><PageHeader title="Tax"/>
  {samplePreview&&sample&&<p className="ui-caption">Sample household · Federal investment tax estimate based on the filing status and pay below. Changes last until you leave Taxes.</p>}
  <ChoiceGate heading="Determine your tax rate" confirmed={confirmed} canConfirm={ok} confirmLabel="Show my tax" onConfirm={confirm}
   onChange={()=>{if(rate){setStatus(rate.status);setDigits(String(rate.pay));}setEditing(true);}}
   summary={rate?`${bracket} bracket · ${statusWords(rate.status)} · ${dollars(rate.pay)} pay`:''}
   picker={<RateFields status={status} digits={digits} onStatus={setStatus} onDigits={setDigits} onEnter={confirm}/>}
   placeholder={exhibits(PLACEHOLDER,false)}>
   {exhibits(rate??PLACEHOLDER,true)}
  </ChoiceGate>
  <p className="small tax-foot">{FOOTER}</p>{tip}
 </CardStack>;
}
