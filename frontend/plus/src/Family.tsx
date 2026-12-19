// Family: the family tab (docs/mocks/mothership-v2.html). Parents' and children's assets together, with the people toggles.
// Shown only when the page data carries a `family` block. Invented figures in the demo. Information, not investment advice.
import {useEffect,useId,useMemo,useState,type KeyboardEvent,type ReactNode} from 'react';
import {Card,CardStack,PageHeader,Takeaway,Disclosure,TotalBreakdown,BreakdownChevron} from './ui/components';
import type {BreakdownItem} from './ui/format';
import {useDefinitions,IRR_DEF} from './ui/definitions';
import {useWidth} from './tax-sankey';
import {amounts,advisorPaths,bizIrr,bizValue,hasHistory,homeCash,homeEq,kinds,ownOn,pct,people,shows,sum,usd,usdK,usdM,viewKey,whoWords,type Amounts,type FamilyData,type Selection} from './family-model';

const DEFS:Record<string,[string,string]>={
 irr:IRR_DEF,
 vti:['VTI','A fund that holds the whole US stock market.'],
 mix:['60/40','60% in a total US stock fund (VTI) and 40% in a total US bond fund (BND).'],
 sweat:['Pay given up','The pay Mom & Dad could earn elsewhere minus the salary they took. It counts as money put in.'],
 equity:['Equity','What a home is worth minus the mortgage still owed on it.'],
 fee:['Advisor fee','A yearly charge on what the advisor manages. Taken from the account, so it also stops growing.']};
const Def=({k,children}:{k:string;children:string})=><span data-def={k} tabIndex={0}>{children}</span>;
const PERSON_TYPE=(c:string,first:boolean)=>first?c:`color-mix(in srgb,${c} 45%,var(--surface))`;

function band(x0:number,a0:number,b0:number,x1:number,a1:number,b1:number,c:string,key:string){
 const m=(x0+x1)/2;return <path key={key} className="band" style={{fill:c}} d={`M${x0},${a0}C${m},${a0} ${m},${a1} ${x1},${a1}L${x1},${b1}C${m},${b1} ${m},${b0} ${x0},${b0}Z`}/>;
}

type Kinds=ReturnType<typeof kinds>;
/** `onKind` (Overview only, issue 550): each kind in the middle column is a button that asks for that kind's breakdown. */
function Sankey({ps,A,tot,width,kd,onKind,label}:{ps:{id:string;name:string}[];A:Record<string,Amounts>;tot:number;width:number;kd:Kinds;onKind?:(k:string)=>void;label?:string}){
 const T=kd.map(t=>({...t,v:ps.reduce((s,p)=>s+A[p.id][t.k],0)})).filter(t=>t.v>0);
 const W=Math.max(600,width),NW=12,top=30,k=280/tot,SLOT=36,GAP=12,PGAP=28,hh=(v:number)=>Math.max(2,v*k);
 const xL=Math.min(150,W*.18),xM=Math.round(W*.5),xR=W-Math.min(170,W*.2);
 let y=top;const L:Record<string,{y:number;h:number;v:number}>={};
 ps.forEach(p=>{const v=sum(A[p.id]),h=hh(v),slot=Math.max(h,44);L[p.id]={y:y+(slot-h)/2,h,v};y+=slot+PGAP;});
 let H=y-PGAP+12;const blk=T.reduce((s,t)=>s+Math.max(hh(t.v),SLOT),0)+GAP*(T.length-1);
 let my=Math.max(top,(top+H)/2-blk/2);const M:Record<string,{y:number;h:number}>={};
 T.forEach(t=>{const h=hh(t.v),slot=Math.max(h,SLOT);M[t.k]={y:my+(slot-h)/2,h};my+=slot+GAP;});H=Math.max(H,my+12);
 const RH=tot*k,RY=Math.max(top,(top+H)/2-RH/2);
 const out:Record<string,number>={},inn:Record<string,number>={};ps.forEach(p=>{out[p.id]=L[p.id].y;});T.forEach(t=>{inn[t.k]=M[t.k].y;});
 const bands:ReactNode[]=[];
 T.forEach(t=>ps.forEach(p=>{const v=A[p.id][t.k];if(v<=0)return;const d=v*k;bands.push(band(xL+NW,out[p.id],out[p.id]+d,xM,inn[t.k],inn[t.k]+d,t.c,`${p.id}-${t.k}`));out[p.id]+=d;inn[t.k]+=d;}));
 let ro=RY;T.forEach(t=>{const d=t.v*k;bands.push(band(xM+NW,M[t.k].y,M[t.k].y+d,xR,ro,ro+d,t.c,`out-${t.k}`));ro+=d;});
 const go=(k:string)=>(e:KeyboardEvent)=>{if(e.key==='Enter'||e.key===' '){e.preventDefault();onKind?.(k);}};
 // With `onKind` the chart holds buttons, so it cannot be an image (an image's children are not exposed): the bands and the other labels stay hidden, the summary is the group's name.
 return <svg width={W} height={H} viewBox={`0 0 ${W} ${H}`} {...(onKind?{role:'group','aria-label':label}:{'aria-hidden':true})}><g aria-hidden={onKind?true:undefined}>{bands}</g>
  <g aria-hidden={onKind?true:undefined}><text x={xL+NW} y={14} textAnchor="end" className="sk-col">Who</text><text x={xM+NW/2} y={14} textAnchor="middle" className="sk-col">Held in</text><text x={xR} y={14} className="sk-col">Total</text>
  {ps.map(p=>{const a=L[p.id],cy=a.y+a.h/2;return <g key={p.id}><rect x={xL} y={a.y} width={NW} height={a.h} className="per"/><text x={xL-8} y={cy-3} textAnchor="end" className="sk-name">{p.name}</text><text x={xL-8} y={cy+13} textAnchor="end" className="sk-amt">{usdK(a.v)}</text></g>;})}</g>
  {T.map(t=>{const m=M[t.k],cy=m.y+m.h/2,inner=<><rect x={xM} y={m.y} width={NW} height={m.h} style={{fill:t.c}}/><text x={xM+NW+8} y={cy-3} className="sk-name">{t.name}</text><text x={xM+NW+8} y={cy+13} className="sk-amt">{usdK(t.v)}</text></>;
   return onKind?<g key={t.k} className="sk-kind" role="button" tabIndex={0} aria-label={`Show what is in ${t.name}`} onClick={()=>onKind(t.k)} onKeyDown={go(t.k)}><rect className="sk-hit" x={xM-4} y={cy-Math.max(m.h,SLOT)/2} width={NW+8+150} height={Math.max(m.h,SLOT)}/>{inner}</g>:<g key={t.k}>{inner}</g>;})}
  <g aria-hidden={onKind?true:undefined}><rect x={xR} y={RY} width={NW} height={Math.max(2,RH)} className="tot"/><text x={xR+NW+10} y={RY+RH/2+8} className="sk-big">{usdK(tot)}</text></g></svg>;
}

/** `drill` (Overview only, issue 550): each group's lines by kind key; the group's row then opens them. The Family tab passes none. */
/** `open`: every group starts open (Overview's desktop Details, under the Sankey that already shows the totals). */
/** `rows`: the rows' open state held by the card, so a click on a kind in the chart can open its row (and the Details disclosure above it). */
function SankeyList({ps,A,tot,kd,drill,open,rows,rowId}:{ps:{id:string;name:string}[];A:Record<string,Amounts>;tot:number;kd:Kinds;drill?:Record<string,BreakdownItem[]>;open?:boolean;rows?:{open:Record<string,boolean>;set:(k:string,open:boolean)=>void};rowId?:(k:string)=>string}){
 const T=kd.map(t=>({...t,v:ps.reduce((s,p)=>s+A[p.id][t.k],0)})).filter(t=>t.v>0);
 return <>{ps.length>1&&<div className="sk-key">{ps.map((p,i)=><span key={p.id}><i style={{background:PERSON_TYPE('var(--ink-3)',i===0)}}/>{p.name}</span>)}</div>}
  {T.map(t=>{const row=<><span><i className="sw2" style={{background:t.c}}/>{t.name}{drill&&<BreakdownChevron/>}</span>
   <small>{ps.filter(p=>A[p.id][t.k]>0).map(p=>`${p.name} ${usdK(A[p.id][t.k])}`).join(' · ')}</small><b>{usdK(t.v)}</b>
   <span className="bar" style={{display:'flex'}}>{ps.map((p,i)=><i key={p.id} style={{width:`${(A[p.id][t.k]/tot*100).toFixed(1)}%`,background:PERSON_TYPE(t.c,i===0)}}/>)}</span></>;
   return drill?<TotalBreakdown key={t.k} label={t.name.toLowerCase()} total={t.v} items={drill[t.k]} className="skn-row" defaultOpen={open} id={rowId?.(t.k)} {...(rows?{open:rows.open[t.k]??true,onOpenChange:(o:boolean)=>rows.set(t.k,o)}:{})}>{row}</TotalBreakdown>:<div className="skn-row" key={t.k}>{row}</div>;})}
  <div className="skn-total"><span>Total</span><span>{usd(tot)}</span></div></>;
}

function Bars({rows}:{rows:{name:string;v:number;c:string;dim?:boolean;w:number}[]}){
 return <div className="br">{rows.map(r=><div key={r.name} className={`br-row${r.dim?' dim':''}`}><span>{r.name}</span><b>{pct(r.v)}</b><span className="bar"><i style={{width:`${(r.w*100).toFixed(1)}%`,background:r.c}}/></span></div>)}</div>;
}

function AdvisorChart({d}:{d:FamilyData}){
 const a=d.advisor as NonNullable<FamilyData['advisor']>,{start,pa,pm}=advisorPaths(a),n=pa.length,A=pa[n-1],M=pm[n-1];
 const W=640,H=220,L=8,R=86,Tp=14,Bm=26,lo=Math.min(...pa,...pm)*.92,hi=Math.max(...pa,...pm)*1.04;
 const x=(i:number)=>L+(W-L-R)*i/(n-1),y=(v:number)=>Tp+(H-Tp-Bm)*(1-(v-lo)/(hi-lo)),path=(arr:number[])=>arr.map((v,i)=>(i?'L':'M')+x(i).toFixed(1)+' '+y(v).toFixed(1)).join(' ');
 const area=path(pm)+' '+pa.map((_,i)=>'L'+x(n-1-i).toFixed(1)+' '+y(pa[n-1-i]).toFixed(1)).join(' ')+'Z';
 const ticks:number[]=[];for(let t=Math.ceil(lo/200000)*200000;t<hi;t+=200000)ticks.push(t);
 const first=a.years[0],last=a.years[a.years.length-1]+1;
 return <><div className="lc" role="img" aria-labelledby="ms-ad-alt"><svg viewBox={`0 0 ${W} ${H}`} aria-hidden="true">
  {ticks.map(t=><g key={t}><line className="g" x1={L} x2={W-R} y1={y(t)} y2={y(t)}/><text x={L} y={y(t)-4}>{usdK(t)}</text></g>)}
  <path className="gap" d={area}/><path className="l-mix" d={path(pm)}/><path className="l-adv" d={path(pa)}/>
  <text x={x(0)} y={H-6}>{first}</text><text x={x(n-1)} y={H-6} textAnchor="end">{last}</text>
  <text className="lab-end" x={W-R+8} y={y(M)+4} style={{fill:'var(--a-pub)'}}>{usdK(M)}</text><text className="lab-end" x={W-R+8} y={y(A)+4} style={{fill:'var(--down)'}}>{usdK(A)}</text></svg></div>
  <p className="ui-sr" id="ms-ad-alt">{`From ${usd(start)} in ${first}: advisor account ${usd(A)}, 60/40 mix ${usd(M)} by ${last}.`}</p>
  <div className="lc-key" aria-hidden="true"><span><i style={{background:'var(--down)'}}/>Advisor account, after fee</span><span><i style={{background:'var(--a-pub)'}}/>Same start in a 60/40 mix</span></div></>;
}

/** "Where the family's money is": who holds what, by kind (a Sankey; a list on phones).
 * Overview's first exhibit (issue 462) and the Family tab's; Family-only, so it carries the Family colour. */
export function MoneyMapCard({data,sel,className,drill}:{data:FamilyData;sel:Selection;className?:string;drill?:Record<string,BreakdownItem[]>}){
 const [ref,w]=useWidth(),uid=useId();
 // Overview: a kind clicked in the chart opens Details, opens that kind's row and scrolls to it (issue 550).
 const [det,setDet]=useState(false),[rowsOpen,setRowsOpen]=useState<Record<string,boolean>>({}),[req,setReq]=useState<{k:string;n:number}|null>(null);
 const rowId=(k:string)=>`${uid}-kind-${k}`;
 useEffect(()=>{if(!req)return;const el=document.getElementById(rowId(req.k));
  el?.scrollIntoView?.({behavior:window.matchMedia?.('(prefers-reduced-motion: reduce)').matches?'auto':'smooth',block:'start'});},[req]);// eslint-disable-line react-hooks/exhaustive-deps
 const ps=people(data,sel);if(!ps.length)return null;
 const kd=kinds(data),A:Record<string,Amounts>={};ps.forEach(p=>{A[p.id]=amounts(data,p.id,sel.on);});
 const T=kd.map(t=>({...t,v:ps.reduce((s,p)=>s+A[p.id][t.k],0)})).filter(t=>t.v>0),tot=T.reduce((s,t)=>s+t.v,0),big=T.slice().sort((a,b)=>b.v-a.v)[0];
 const who=whoWords(data,sel.on);
 return <Card className={className} data-tier="family" data-label="Where the family’s money is"><Takeaway>{`${usdM(tot)} in ${who.possessive} assets; ${Math.round(big.v/tot*100)}% is ${big.name.toLowerCase()}`}</Takeaway>
   <div className="sk"><div className="sk-wide" ref={ref} {...(drill?{}:{role:'img'})} aria-label={drill?undefined:ps.map(p=>`${p.name} ${usd(sum(A[p.id]))}`).join('; ')+'. '+T.map(t=>`${t.name} ${usd(t.v)}`).join('; ')+'.'}><Sankey ps={ps} A={A} tot={tot} width={w} kd={kd} onKind={drill?k=>{setDet(true);setRowsOpen(Object.fromEntries(kd.map(t=>[t.k,t.k===k])));setReq(r=>({k,n:(r?.n??0)+1}));}:undefined} label={drill?ps.map(p=>`${p.name} ${usd(sum(A[p.id]))}`).join('; ')+'. '+T.map(t=>`${t.name} ${usd(t.v)}`).join('; ')+'.':undefined}/></div>
    <div className="sk-narrow"><SankeyList ps={ps} A={A} tot={tot} kd={kd} drill={drill}/></div></div>
   {drill&&<div className="sk-wide sk-drill"><Disclosure title="Details" open={det} onOpenChange={setDet}><SankeyList ps={ps} A={A} tot={tot} kd={kd} drill={drill} open rows={{open:rowsOpen,set:(k,o)=>setRowsOpen(r=>({...r,[k]:o}))}} rowId={rowId}/></Disclosure></div>}</Card>;
}

export function Family({data,names}:{data?:FamilyData;names:{family:string;plus:string}}){
 const [sel,setSel]=useState<Selection>({on:Object.fromEntries((data?.people??[]).map(p=>[p.id,true]))});
 const tip=useDefinitions(DEFS);
 const ps=useMemo(()=>data?people(data,sel):[],[data,sel]);
 if(!data||!ps.length)return <CardStack className="ms"><PageHeader title={names.family}/><Card><p className="ui-status" data-kind="missing">{names.family} is not available for this report.</p></Card></CardStack>;
 const toggle=(id:string)=>setSel(s=>{const on={...s.on,[id]:!s.on[id]};return Object.values(on).some(Boolean)?{...s,on}:s;});
 const kd=kinds(data);
 const A:Record<string,Amounts>={};ps.forEach(p=>{A[p.id]=amounts(data,p.id,sel.on);});
 const T=kd.map(t=>({...t,v:ps.reduce((s,p)=>s+A[p.id][t.k],0)})).filter(t=>t.v>0),tot=T.reduce((s,t)=>s+t.v,0),big=T.slice().sort((a,b)=>b.v-a.v)[0];
 const who=whoWords(data,sel.on),on=(p:string)=>shows(data,sel.on,p);
 const nAcc=ps.reduce((s,p)=>s+p.accts,0)+(ownOn(data,sel.on)?data.couple?.jointAccts??0:0),homes=data.homes.filter(h=>on(h.p)),stakes=(data.stakes??[]).filter(x=>on(x.p)),banks=(data.banks??[]).filter(b=>on(b.p));
 const biz=!!data.biz&&on(data.biz.p),adv=!!data.advisor&&on(data.advisor.p),hasBiz=biz||stakes.length>0;
 // The return card reads the figure for exactly the people shown (keyed like the Overview views); none, no card.
 const perf=data.perf?.[viewKey(sel.on)],mx=perf?Math.max(perf.fam,perf.vti,perf.mix??0):1;
 const whoP=who.possessive,whoN=who.label;
 const rs=data.biz?bizIrr(data.biz,data.now,true):0,rc=data.biz?bizIrr(data.biz,data.now,false):0;
 const hc=homes.map(h=>homeCash(h,data.now)),eq=homes.reduce((s,h)=>s+homeEq(h),0),cashIn=hc.reduce((s,x)=>s+(x.cash||0),0),allHist=homes.every(hasHistory);
 const fees=data.advisor?advisorPaths(data.advisor).fees:0;
 const years=data.advisor?.years.length??0;
 const parts=[`${nAcc} accounts`,homes.length?`${homes.length} ${homes.length>1?'homes':'home'}`:'',hasBiz?(stakes.length+(biz?1:0)>1?'businesses':'a business'):''].filter(Boolean);
 const headline=parts.length>1?parts.slice(0,-1).join(', ')+' and '+parts[parts.length-1]:parts[0];
 const toggles=(cls:string)=>data.people.map(p=><button type="button" key={p.id} className={cls} aria-pressed={!!sel.on[p.id]} onClick={()=>toggle(p.id)}><i aria-hidden="true"/>{p.name}</button>);
 return <>{data.people.length>1&&<div className="ppl" role="group" aria-label="Whose money to show"><span>Showing</span>{toggles('pt')}</div>}
 <CardStack className="ms"><PageHeader title={names.family}/>
  <Card data-label="Who’s included"><Takeaway>{`${headline} in ${who.households===1?'1 household':`${who.households} households`}`}</Takeaway>
   <div className="who">{data.people.map(p=><button type="button" key={p.id} aria-pressed={!!sel.on[p.id]} onClick={()=>toggle(p.id)}><i aria-hidden="true"/><b>{p.name}</b>
    <small>{`${p.sub} · ${p.accts} accounts · ${usdK(sum(amounts(data,p.id)))}`}</small></button>)}</div></Card>
   <MoneyMapCard data={data} sel={sel}/>
  {perf&&data.invented!==false&&<Card data-label="How the family did"><Takeaway>{`${pct(perf.fam)} a year on ${whoP} investments, vs ${pct(perf.vti)} for `}<Def k="vti">VTI</Def></Takeaway>
   <p className="ui-caption">Same deposits and withdrawals put into each benchmark.</p>
   <Bars rows={[{name:whoN,v:perf.fam,c:'var(--a-pub)',w:perf.fam/mx},{name:'VTI, same money',v:perf.vti,c:'var(--ink-3)',dim:true,w:perf.vti/mx},...(perf.mix===undefined?[]:[{name:'60/40, same money',v:perf.mix,c:'var(--ink-3)',dim:true,w:perf.mix/mx}])]}/></Card>}
  {biz&&data.biz&&<Card data-label="Mom & Dad’s studio"><Takeaway>{`${usd(data.biz.value)} studio (Mom & Dad’s estimate) returned ${Math.round(rs*100)}% a year, counting `}<Def k="sweat">pay given up</Def></Takeaway>
   <Bars rows={[{name:'Counting pay given up',v:rs,c:'var(--a-biz)',w:rs/rc},{name:'Cash only',v:rc,c:'color-mix(in srgb,var(--a-biz) 35%,var(--surface))',dim:true,w:1}]}/></Card>}
  {stakes.map(x=><Card key={x.name} data-label={x.name}><Takeaway>{`${usd(x.value)} for your ${(x.pct*100).toFixed(0)}% stake`}</Takeaway>
   <p className="ui-caption">{`Net revenue ${usd(x.rev)} a year.`}</p>
   {x.placeholder&&<p className="ui-status" data-kind="estimate">{`Placeholder: ${x.mult}× net revenue. Set your own value.`}</p>}</Card>)}
  {banks.length>0&&<Card data-label="Bank accounts"><Takeaway>{`${usd(banks.reduce((t,b)=>t+b.balance,0))} in ${banks.length} bank ${banks.length>1?'accounts':'account'}`}</Takeaway>
   <div className="ui-table-scroll" role="region" aria-label="Bank accounts" tabIndex={0}><table className="ui-table"><thead><tr><th>Account</th><th>Balance</th><th>As of</th></tr></thead>
    <tbody>{banks.map(b=><tr key={b.name}><td>{b.name}</td><td>{usd(b.balance)}</td><td>{b.asof??'—'}</td></tr>)}</tbody></table></div></Card>}
  {homes.length>0&&<Card data-label="Real estate"><Takeaway>{`${usdM(eq)} `}<Def k="equity">equity</Def>{` in ${homes.length===2?'two homes':homes.length===1?'one home':`${homes.length} homes`}${allHist?`, from ${usdM(cashIn)} cash put in`:''}`}</Takeaway>
   <div className="ui-table-scroll" role="region" aria-label="Homes" tabIndex={0}><table className="ui-table"><thead><tr><th>Home</th><th>Cash put in</th><th>Equity</th><th><Def k="irr">Per year</Def></th></tr></thead>
    <tbody>{homes.map((h,i)=><tr key={h.name}><td>{h.name}{h.yr!==undefined&&<small>{`Bought ${Math.floor(h.yr)}`}</small>}</td><td>{hasHistory(h)?usdK(hc[i].cash):'—'}</td><td>{usdK(homeEq(h))}</td>{hasHistory(h)?<td className={hc[i].r>=0?'fact-up':'fact-down'}>{pct(hc[i].r)}</td>:<td>—</td>}</tr>)}</tbody></table></div></Card>}
  {adv&&data.advisor&&<Card data-label="What the advisor costs"><Takeaway>{`${usd(fees)} in `}<Def k="fee">advisor fees</Def>{` over ${years} years on Mom & Dad’s account`}</Takeaway>
   <p className="ui-caption">A what-if on past years. Not advice.</p><AdvisorChart d={data}/></Card>}
  <Disclosure variant="card" title="Fine print"><ul>
   <li><b>This page.</b> {data.invented===false?'Your household and the other assets you listed in your local family file. Information, not investment advice.':'One invented family: you and your partner, and your parents. No real people, accounts or prices. Information, not investment advice.'}</li>
   {data.invented!==false&&<li><b>Your household.</b> {data.couple?'“You” and the partner are the same invented household as the other tabs, each with their own accounts; a joint account counts once, in full, when either is shown. Balances and returns since inception are read from the other tabs.':'“You” is the same invented household as the other tabs: its balance and return since inception are read from them.'} Mom & Dad’s figures are invented for this demo. The family’s combined return is the two weighted by balance, an approximation.</li>}
   <li><b>Who’s included.</b> Each person’s accounts come from their own exports, added with their consent. Turning someone off removes them from every figure.</li>
   <li><b>Where the family’s money is.</b><ul>
    <li>{data.pubName??'Investments'}: brokerage, IRA and 401(k) accounts and vested company stock, as in {names.plus}.</li><li>Family business: the owners’ estimate, never an appraisal by UFO.</li>
    <li>Real estate counts equity: value minus the mortgage left. Other debts are not modeled here.</li>
    <li>Bank cash and crypto come from CSV exports; crypto is priced daily from public prices.</li></ul></li>
   <li><b>How the family did.</b> Money-weighted return (IRR) of the public-market accounts, from dated deposits and withdrawals. Each benchmark gets the same money on the same dates. 60/40 = 60% VTI, 40% BND, rebalanced yearly. The business and homes have their own steps.</li>
   <li><b>The studio.</b><ul><li>Value: the owners’ estimate, picked by method (here revenue × 2; last round price and book value are the other choices).</li>
    <li>Pay given up = outside pay minus the salary taken, each year since the studio started. It counts as money put in.</li>
    <li>Cash only counts just the money put in at the start, so it looks far better than it was.</li></ul></li>
   <li><b>Real estate.</b> Value = purchase price moved forward with a public house-price index for the area (for example FHFA){data.invented!==false&&'; the index here is invented'}, and the owner can type their own value. Return is on cash put in: down payment, mortgage payments (interest included) and property tax. For a home you live in, the rent it saves you counts as money out: your figure, or estimated rent saved of 0.4% of the home’s value a month. Insurance and repairs are left out. For a rental, rent received net of costs counts as money out.</li>
   {data.invented!==false&&<li><b>What the advisor costs.</b> Same start ten years ago in both lines, no deposits or withdrawals. Fee of 1% a year taken on the starting balance each year. 60/40 at 0.04% a year in fund costs. Yearly returns are invented. The gap mixes fees and the advisor’s picks; past years don’t predict future ones.</li>}
  </ul></Disclosure>
  <p className="small tax-foot">{data.invented===false?'Your own figures.':'Invented family and figures.'} Information, not investment or tax advice. UFO is read-only and never moves money.</p>{tip}
 </CardStack></>;
}
