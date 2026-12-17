import {Info} from './ui/definitions';
import {useState,type ReactNode} from 'react';
import {Disclosure,SegmentedControl,SliderField} from './ui/components';
import {money,percent,formatDate} from './ui/format';
import {amounts,familyOf,kinds,sum,usdK,yearColumns,type FamilyData,type Selection,type YearEnd} from './family-model';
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

export function WealthReview({w,years,fam,compare}:{compare():void;w:OverviewWindow;years:YearEnd[];fam?:FamilyData}){
 const [picked,setPicked]=useState('');
 const points=snapshots(w,years);
 const cols=yearColumns(points,fam)??[];
 const top=Math.max(1,...cols.map(c=>c.segments.reduce((n,v)=>n+v.value,0)));
 const classes=kinds(fam).filter(t=>w.by_class?.[t.k]).map(t=>({...t,...w.by_class![t.k]!})).sort((a,b)=>b.value-a.value);
 const rates=classes.map(x=>x.irr??0);
 const low=Math.min(0,...rates),high=Math.max(0,...rates),scale=high-low||1;
 const chosen=classes.find(c=>c.k===picked),z=w.sources;
 const funds=w.current?.sources??z,balance=w.current?.sources.value??w.value;
 const delta=funds?balance-funds.opening-(funds.already_owned??0):null;
 const negative=points.some(c=>Object.values(c.by).some(v=>v<0));
 const excluded=[w.by_class?.re?.adjustment?'rent saved':'',(w.by_class?.biz?.adjustment||w.by_class?.biz?.prior_labor)?'forgone pay':''].filter(Boolean);
 const driver=classes.map(c=>({name:c.name,gain:c.parts.reduce((n,i)=>n+(z?.parts?.[i]?.gain??0),0)}))
  .sort((a,b)=>Math.abs(b.gain)-Math.abs(a.gain))[0];
 function economic(c:typeof classes[number]){
  if(c.k!=='re'&&c.k!=='biz')return null;
  const home=c.k==='re',amount=money(Math.abs(c.adjustment??0));
  const basis=w.annualized?' a year':' for the period';
  const result=c.economic_irr==null?'Economic return unavailable.':'Economic return: '+percent(c.economic_irr)+basis+'.';
  const note=home?'The main return includes changes in equity, mortgage payments, property taxes and net rents received.':'The main return uses estimated business values, cash invested and distributions.';
  const adjustment=home?'Including '+amount+' of estimated rent saved by living in family homes.':'Counting '+amount+' of forgone pay as an additional investment.';
  return <Info title={c.name+' economic return'}>{c.adjustment||c.prior_labor?result+' '+(c.prior_labor?'Opening cost includes '+money(c.prior_labor)+' of earlier forgone pay. ':'')+adjustment+' '+note:note+' No separate '+(home?'rent saved':'forgone pay')+' estimate for this period.'}</Info>;
 }
 return <div className="wr-pair">
  <section>
   <h2>Wealth by asset class</h2>
   <div className="wr-number" aria-live="polite">{money(balance)}</div>
   <p>{delta==null?'Current balance':(Math.abs(delta)<.5?'Unchanged':(delta>0?'Up ':'Down ')+money(Math.abs(delta)))+' since '+formatDate(w.months[0])+(funds?.already_owned?', excluding existing balances added during the period':'')}</p>
   {cols.length&&!negative?<><div className="wr-columns">{cols.map(c=>{
     const total=c.segments.reduce((n,p)=>n+p.value,0);
     return <div key={c.date} className="wr-col" role="img" aria-label={[formatDate(c.date),money(total),...c.segments.map(p=>p.label+' '+money(p.value))].join(', ')}>
      <b>{usdK(total)}</b><div style={{height:total/top*73+'%'}}>{c.segments.map(p=><i key={p.key} style={{flex:p.value,background:p.color}}/>)}</div>
      <span>{formatDate(c.date).replace(/ 20(\d\d)$/,' ’$1')}</span></div>;
   })}</div><div className="wr-legend">{kinds(fam).filter(t=>cols.some(c=>c.segments.some(x=>x.key===t.k))).map(t=><span key={t.k}><i style={{background:t.c}}/>{t.name}</span>)}</div></>:<p>Asset mix history unavailable for this selection.</p>}
   <ExistingBalances sources={funds}/>
   {funds&&<div className="wr-net"><span>Net additions <b>{money(funds.deposits-funds.withdrawals)}</b></span><span>{funds.gain<0?'Loss':'Gain'} <b>{money(funds.gain)}</b></span></div>}
  </section>
  <section>
   <h2>{w.annualized?'Annualized return':'Period return'} by asset class</h2>
   <div className="wr-number" aria-live="polite">{percent(w.irr)} <small>{w.irr==null?'Unavailable':w.annualized?'a year':'for the period'}</small></div>
   {w.current&&<p className="wr-note">Returns and balances below through {formatDate(w.end,'day')}. Wealth includes updates through {formatDate(w.current.end,'day')}.</p>}
   {w.withheld&&<p className="wr-note">No return for this period: some accounts have no reliable balance from when it began.</p>}
   {w.by_class?.biz?.opening_at_cost&&<p>Business opening value uses cost. Growth may include earlier years.</p>}
   {!!excluded.length&&<p className="wr-note">Excludes {excluded.join(' and ')}.</p>}
   <p>{driver?.gain?<>{driver.name} contributed {money(Math.abs(driver.gain))} in {driver.gain>0?'gains':'losses'} · </>:null}
    <button type="button" className="wr-link" onClick={compare}>Compare with an index →</button></p>
   <div className="wr-bars">
    <div className="wr-bar-head" aria-hidden="true"><span>Asset class</span><span>Balance</span><span>Return</span></div>
    {classes.map(c=><div className="wr-row" key={c.k}>
     <button className="wr-bar" type="button" aria-expanded={picked===c.k} onClick={()=>setPicked(c.k===picked?'':c.k)}>
      <span>{c.name}</span><span aria-label={'Balance '+money(c.value)}>{usdK(c.value)}</span>
      <span className="wr-track">{c.irr!=null&&<i style={{left:(Math.min(0,c.irr)-low)/scale*100+'%',width:Math.abs(c.irr)/scale*100+'%',background:c.c}}/>}{low<0&&<em style={{left:-low/scale*100+'%'}}/>}</span>
      <strong>{percent(c.irr)}</strong><span aria-hidden="true">{picked===c.k?'−':'+'}</span>
     </button>{economic(c)}
    </div>)}</div>
   {chosen&&<div className="wr-details"><div className="wr-line"><strong>{chosen.name}</strong><b>{money(chosen.value)}</b></div>
    <div className="wr-item"><span>Holding</span><span>{w.annualized?'Annualized return':'Period return'}</span><span>Balance</span></div>
    {chosen.parts.map((i,index)=>{const p=z?.parts?.[i];return p&&<div className="wr-item" key={i}><span>{p.label}</span><span>{percent(chosen.part_returns?.[index])}</span><b>{money(p.value)}</b></div>})}
    {chosen.economic_irr!=null&&<p>Economic return including {chosen.k==='re'?'estimated rent saved':'forgone pay'} <b>{percent(chosen.economic_irr)}{w.annualized?' a year':' for the period'}</b></p>}
    {chosen.irr==null&&<p>{chosen.k==='cash'?'Bank balances have no interest history.':'Insufficient history for a return.'}</p>}</div>}
   <p className="wr-note">{!classes.length?'Class returns unavailable. ':''}Estimated · {formatDate(w.months[0],'day')} – {formatDate(w.end,'day')}{classes.some(c=>c.irr==null||c.part_returns?.includes(null))?' · — means unavailable':''}</p>
  </section>
 </div>;
}

type Topic={key:string;label:string;impact:number;urgent?:boolean;context?:boolean;owner:string;headline:string;body:ReactNode;action?:ReactNode};
export function Findings({data,sel,navigate}:{data:ReviewData;sel:Selection;navigate(tab:string):void}){
 const [key,setKey]=useState(''),[drop,setDrop]=useState(20);
 const f=familyOf(data);if(!f)return null;
 const primary=f.people[0],owner=primary.sub||primary.name,topics:Topic[]=[];
 const action=(name:string,tab:string)=><button type="button" className="wr-link" onClick={()=>navigate(tab)}>{name} →</button>;
 const stock=f.stock?.filter(x=>sel.on[x.p]&&x.value>0).sort((a,b)=>b.value-a.value)[0];
 if(stock){
  const person=f.people.find(p=>p.id===stock.p),base=sum(amounts(f,stock.p)),loss=stock.value*drop/100;
  if(base>0)topics.push({key:'stock',label:'Employer stock',owner:person?.sub||person?.name||owner,impact:stock.value,
   headline:stock.name+' represents '+percent(stock.value/base)+' of '+(person?.sub||person?.name||owner)+'’s wealth.',
   action:<><div className="wr-allocation"><i style={{width:Math.min(100,stock.value/base*100)+'%'}}/></div><div className="wr-line"><span>{money(stock.value)} in {stock.ticker}</span><span>{money(base)} total</span></div><Disclosure title="Review vested shares">{stock.lots.map((l,i)=><div key={i} className="wr-line"><span>{formatDate(l.vested)} · {l.shares} shares</span><b>{money(l.value)}</b></div>)}</Disclosure></>,
   body:<><SliderField label={stock.ticker+' price drop'} value={drop} min={0} max={60} unit="%" onChange={setDrop}/>
    <output aria-live="polite">{money(-loss)} ({percent(-loss/base)})</output><p>{money(base-loss)} remaining · other values held constant, before tax</p></>});
 }
 if(sel.on[primary.id]){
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
 const homes=f.assets?.filter(a=>sel.on[a.p]&&['rental','commercial'].includes(a.kind))??[];
 if(homes.length){
  const equity=homes.reduce((n,x)=>n+x.value,0);
  topics.push({key:'property',context:true,label:'Income properties',owner:[...new Set(homes.map(x=>x.owner))].join(', '),impact:Math.abs(equity),
   headline:money(equity)+' in equity across '+homes.length+(homes.length===1?' income property.':' income properties.'),action:action('Review decisions','next'),
   body:homes.map(x=><div className="wr-line" key={x.id}><span>{x.name}</span><b>{money(x.value)}</b></div>)});
 }
 const buy=sel.on[primary.id]&&data.whatif?.assets.find(a=>a.buy);
 if(buy)topics.push({key:'buy',label:'First home',owner,context:true,impact:0,headline:'How would buying a first home change your housing costs?',action:action('Compare housing costs','next'),body:<p>Review the home price, rent and how long you plan to stay.</p>});
 // Urgent flags first, then dollars exposed. Informational topics come last.
 const ordered=topics.sort((a,b)=>Number(!!b.urgent)-Number(!!a.urgent)||Number(!!a.context)-Number(!!b.context)||b.impact-a.impact).slice(0,4);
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
