import {withheldNote,returnCoverage,stoppedNote} from './details-model';
import {COPY} from './copy';
import {Info} from './ui/definitions';
import {useState,type ReactNode} from 'react';
import {Disclosure,SegmentedControl,SliderField} from './ui/components';
import {money,percent,formatDate} from './ui/format';
import {familyOf,householdName,householdTotal,kinds,ownIds,ownOn,shows,usdK,yearColumns,type FamilyData,type Selection,type YearEnd} from './family-model';
import {balancesView,daysOld} from './balances-model';
import type {OverviewWindow,Sources} from './types';
import type {ReviewData} from './FamilyReview';

/** Explain changes in coverage beside both the balance line and the asset mix. */
export function ExistingBalances({sources}:{sources?:Sources|null}){
 if(!sources?.already_owned)return null;
 const dates=new Map<string,number>();
 for(const p of sources.parts??[]){
  if(p.owned_on&&p.already_owned)dates.set(p.owned_on,(dates.get(p.owned_on)??0)+p.already_owned);
 }
 return <p className="ui-caption">Already yours when added · {money(sources.already_owned)}. The chart includes existing balances from their first recorded dates{dates.size?' ('+[...dates].sort().map(([d,a])=>formatDate(d,'day')+' · '+money(a)).join(', ')+')':''}. These amounts are excluded from deposits and gains.</p>;
}

function snapshots(w:OverviewWindow,years:YearEnd[]){
 const start=w.months[0],points=years.filter(y=>y.date>start&&y.date<=(w.current?.end??w.end));
 if(w.by_class&&w.sources?.opening){
  const by=Object.fromEntries(Object.entries(w.by_class).map(([k,x])=>[k,x.opening]));
  if(points.length>1&&Date.parse(points[0].date)-Date.parse(start)<90*86400000)points.shift();
  points.unshift({date:start,by});
 }
 // Keep the first and last snapshots even on long histories.
 return points.length<=6?points:Array.from({length:6},(_,i)=>points[Math.round(i*(points.length-1)/5)]);
}

export function WealthReview({w,years,fam}:{w:OverviewWindow;years:YearEnd[];fam?:FamilyData}){
 const points=snapshots(w,years);
 const cols=yearColumns(points,fam)??[];
 const top=Math.max(1,...cols.map(c=>c.segments.reduce((n,v)=>n+v.value,0)));
 const funds=w.current?.sources??w.sources,balance=funds?.value??w.value;
 const delta=funds&&!w.starts_late?.length?balance-funds.opening-(funds.already_owned??0):null;
 const negative=points.some(c=>Object.values(c.by).some(v=>v<0));
 return <div className="wr-pair">
  <section>
   <h2>Wealth by asset class</h2>
   <div className="wr-number" aria-live="polite">{money(balance)} <small>{COPY.overview.total}</small></div>
   <p>{delta==null?'Current balance':(Math.abs(delta)<.5?'Unchanged':(delta>0?'Up ':'Down ')+money(Math.abs(delta)))+' since '+formatDate(w.months[0])+(funds?.already_owned?', excluding existing balances added during the period':'')}</p>
   {cols.length&&!negative?<><div className="wr-columns">{cols.map(c=>{
     const total=c.segments.reduce((n,p)=>n+p.value,0);
     return <div key={c.date} className="wr-col" role="img" aria-label={[formatDate(c.date),money(total),...c.segments.map(p=>p.label+' '+money(p.value))].join(', ')}>
      <b>{usdK(total)}</b><div style={{height:total/top*73+'%'}}>{c.segments.map(p=><i key={p.key} style={{flex:p.value,background:p.color}}/>)}</div>
      <span>{formatDate(c.date).replace(/ 20(\d\d)$/,' ’$1')}</span></div>;
   })}</div><div className="wr-legend">{kinds(fam).filter(t=>cols.some(c=>c.segments.some(x=>x.key===t.k))).map(t=><span key={t.k}><i style={{background:t.c}}/>{t.name}</span>)}</div></>:<p>Asset mix history unavailable for this selection.</p>}
   {stoppedNote(w)&&<p>{stoppedNote(w)}</p>}
   {w.withheld&&<p>{withheldNote(w)}</p>}
   {returnCoverage(w)&&<p>{returnCoverage(w)}</p>}
   <ExistingBalances sources={funds}/>
   {funds&&<div className="wr-net"><span>{w.activity_gap?.length||w.starts_late?.length?'Recorded additions':'Net additions'} <b>{money(funds.deposits-funds.withdrawals)}</b></span><span>{!w.withheld&&funds.gain<0?'Loss':'Gain'} <b>{w.withheld?'—':money(funds.gain)}</b></span></div>}
  </section>
 </div>;
}

export function EconomicReturns({w,fam,benchmark,selector}:{w:OverviewWindow;fam?:FamilyData;benchmark:string;selector:ReactNode}){
 const [picked,setPicked]=useState('');
 const text=COPY.investments;
 const classes=kinds(fam).filter(t=>w.by_class?.[t.k]).map(t=>({...t,...w.by_class![t.k]!})).sort((a,b)=>b.value-a.value);
 const chosen=classes.find(c=>c.k===picked);
 const rates=classes.map(x=>x.economic?.irr??0);
 const low=Math.min(0,...rates),scale=Math.max(0,...rates)-low||1;
 const overall=w.withheld?undefined:w.economic;
 const annual=overall?.annualized??w.annualized;
 const scope=(e?:import('./types').Economic)=>e?.irr!=null&&e.annualized===false&&annual?'*':'';
 return <section className="economic-returns">
  <div className="wr-line"><h2>{text.title(annual)} {text.byClass}</h2>{selector}</div>
  <div className="wr-number">{percent(overall?.irr??null)} <small>{overall?.irr==null?text.missing:annual?text.year:text.period}</small></div>
  {stoppedNote(w)&&<p>{stoppedNote(w)}</p>}
  {returnCoverage(w)&&<p>{returnCoverage(w)}</p>}
  {w.withheld&&<p>{withheldNote(w)}</p>}
  {w.by_class?.biz?.opening_at_cost&&<p>{text.business}</p>}
  <div className="wr-bars">
   <div className="wr-bar-head"><span>{text.asset}</span><span>{text.balance}</span><span/><span>{text.rate}</span><span>{annual?text.excess:text.periodGap}</span><Info title={annual?text.excess:text.periodGap}>{text.explanation(benchmark)}</Info></div>
   {classes.map(c=>{
    const rate=c.economic?.irr,bench=c.economic?.bench?.[benchmark];
    const help=c.k==='re'||c.k==='biz';
    return <div className="wr-row" key={c.k}>
     <button className="wr-bar" type="button" aria-expanded={picked===c.k} onClick={()=>setPicked(c.k===picked?'':c.k)}>
      <span>{c.name}</span><span aria-label={text.balance+' '+money(c.value)}>{usdK(c.value)}</span>
      <span className="wr-track">{rate!=null&&<i style={{left:(Math.min(0,rate)-low)/scale*100+'%',width:Math.abs(rate)/scale*100+'%',background:c.c}}/>}{low<0&&<em style={{left:-low/scale*100+'%'}}/>}</span>
      <strong>{percent(rate??null)}{scope(c.economic)}</strong>
      <span>{rate==null||bench==null?'—':text.gap(rate-bench)}</span>
      <span aria-hidden="true">{picked===c.k?'−':'+'}</span>
     </button>
     {help&&<span className="wr-help"><span aria-hidden="true">{c.name}</span><Info title={c.name+' economic return'}>
      {rate!=null&&c.adjustment?COPY.overview.economic(rate,c.economic?.annualized?' a year':' for the period',c.k==='re',Math.abs(c.adjustment)):text.basis}
     </Info></span>}
    </div>;
   })}
  </div>
  {chosen&&<div className="wr-details"><div className="wr-line"><strong>{chosen.name}</strong><b>{money(chosen.value)}</b></div>
   <div className="wr-item"><span>{text.holding}</span><span>{text.title(annual)}</span><span>{text.balance}</span></div>
   {chosen.parts.map((i,j)=>{const part=w.sources?.parts?.[i],e=chosen.economic_parts?.[j];return part&&<div className="wr-item" key={i}><span>{part.label}</span><span>{percent(e?.irr??null)}{scope(e)}</span><b>{money(part.value)}</b></div>})}
   {chosen.economic?.irr==null&&<p>{chosen.k==='cash'?text.cash:text.noReturn}</p>}</div>}
  <p className="wr-note">{text.basis} {classes.some(c=>scope(c.economic)||c.economic_parts?.some(scope))&&text.partial}</p>
 </section>;
}

type Topic={key:string;label:string;impact:number;urgent?:boolean;owner:string;headline:string;body:ReactNode;action?:ReactNode};
export function Findings({data,sel,navigate}:{data:ReviewData;sel:Selection;navigate(tab:string):void}){
 const [key,setKey]=useState(''),[drop,setDrop]=useState(20);
 const f=familyOf(data);if(!f)return null;
 const owner=householdName(f),topics:Topic[]=[];
 const action=(name:string,tab:string)=><button type="button" className="wr-link" onClick={()=>navigate(tab)}>{name} →</button>;
 const stock=f.stock?.filter(x=>shows(f,sel.on,x.p)&&x.value>0).sort((a,b)=>b.value-a.value)[0];
 if(stock){
  const person=f.people.find(p=>p.id===stock.p),base=householdTotal(f,stock.p),loss=stock.value*drop/100;
  if(base>0)topics.push({key:'stock',label:'Employer stock',owner:person&&!ownIds(f).includes(person.id)?person.sub||person.name:owner,impact:stock.value,
   headline:COPY.overview.stock(drop,stock.name,ownIds(f).includes(stock.p)?'your':(person?.sub||person?.name||owner)+'’s',loss/base),
   action:<><div className="wr-allocation"><i style={{width:Math.min(100,stock.value/base*100)+'%'}}/></div><div className="wr-line"><span>{COPY.overview.exposure(stock.value/base,stock.ticker)} · {money(stock.value)}</span><span>{money(base)} total</span></div><Disclosure title="Review vested shares">{stock.lots.map((l,i)=><div key={i} className="wr-line"><span>{formatDate(l.vested)} · {l.shares} shares</span><b>{money(l.value)}</b></div>)}</Disclosure></>,
   body:<><SliderField label={COPY.overview.stockTest(stock.ticker)} value={drop} min={0} max={60} unit="%" onChange={setDrop}/>
    <output aria-live="polite">{money(-loss)} ({percent(-loss/base)})</output><p><b>{money(base-loss)}</b> {COPY.overview.remaining}</p></>});
 }
 if(ownOn(f,sel.on)){
  const stale=data.balances?balancesView(data.balances).rows.filter(x=>x.stale):[];
  if(stale.length)topics.push({key:'updates',label:'Account updates',owner,impact:stale.reduce((n,r)=>n+Math.abs(r.value),0),
   headline:stale.length===1?'One balance needs an update.':stale.length+' balances need an update.',action:action('Review accounts','details'),
   body:stale.map((r,i)=><div className="wr-line" key={i}><span>{r.label}</span><b>{r.days==null?'Date unknown':r.days+' days old'}</b></div>)});
  const inv=data.tax?.investment,lots=inv?.lots?.filter(l=>l.loss>0)??[],flagged=lots.filter(l=>l.wash||l.washClears);
  const today=data.overview?.as_of||inv?.asof;
  const upcoming=flagged.map(l=>l.washClears).filter((d):d is string=>!!d&&!!today&&d>=today).sort()[0];
  const deadlines=flagged.map(l=>today&&l.washClears&&l.washClears>=today?daysOld(today,l.washClears):null).filter((n):n is number=>n!=null);
  if(lots.length)topics.push({key:'tax',label:'Tax losses',owner,impact:lots.reduce((n,l)=>n+l.loss,0),urgent:deadlines.some(n=>n<=7),
   headline:flagged.length?lots.length===1?'A recent purchase may affect this loss.':flagged.length+' of '+lots.length+' loss lots have recent purchase flags.':'Review '+money(lots.reduce((n,l)=>n+l.loss,0))+' in unrealized losses.',
   action:action('Explore taxes','tax'),body:<>{lots.length>5&&<p>Largest five of {lots.length} unrealized losses</p>}{lots.slice().sort((a,b)=>b.loss-a.loss).slice(0,5).map(l=><div className="wr-line" key={l.lotId}><span>{l.symbol} {flagged.includes(l)?'· flagged':''}</span><b>{money(-l.loss)}</b></div>)}{upcoming&&<p>Next purchase flag clears {formatDate(upcoming,'day')}.</p>}</>});
 }
 // Urgent flags first, then dollars exposed.
 const ordered=topics.sort((a,b)=>Number(!!b.urgent)-Number(!!a.urgent)||b.impact-a.impact).slice(0,4);
 const topic=ordered.find(t=>t.key===key)??ordered[0];
 if(!topic)return null;
 return <section className="wr-find"><div className="wr-line"><h2>Worth a closer look</h2>{ordered.length>1&&<SegmentedControl label="Review topic" options={ordered.map(t=>[t.key,t.label])} value={topic.key} onChange={setKey}/>}</div>
  {/* All topics share one grid cell. The tallest sets the height even after reflow. */}
  <div className="wr-topics">{ordered.map(item=><div className="wr-focus" key={item.key}
   aria-hidden={item!==topic} inert={item!==topic}>
    <div><span className="review-kicker">{item.owner} · {item.label}</span><h3>{item.headline}</h3>{item.action}</div>
    <div className="wr-details">{item.body}</div>
  </div>)}</div>
 </section>;
}
