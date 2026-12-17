import {useId,useState,useRef,useLayoutEffect,type ReactNode} from 'react';
import {moneyAxis} from '../model';
import {formatDate,moneyTick,percent,percentPoints,money,ratio} from './format';
import {DateInspector,Legend,StatusMessage,SegmentedControl,seriesStyle,type Role,type Quality} from './components';
export function plotLayout(xTitle?:string,yTitle?:string,width=480){const w=Math.round(width),h=Math.round(Math.max(220,Math.min(340,w*.46)));return {w,h,l:64,r:18,t:yTitle?34:14,b:xTitle?54:32,xTitle,yTitle};}
/** Charts draw at their real pixel width, so axis text stays at its set size on a wide screen instead of being scaled
 * up from a fixed drawing. 480 is only the starting width before the first measurement (and where nothing can measure). */
function useChartWidth(){
 const ref=useRef<HTMLDivElement>(null),[width,setWidth]=useState(480);
 useLayoutEffect(()=>{const node=ref.current;if(!node)return;
  const measure=()=>{const w=node.getBoundingClientRect().width;if(w>=240)setWidth(Math.round(w));};measure();
  if(typeof ResizeObserver==='undefined')return;
  const ro=new ResizeObserver(measure);ro.observe(node);return()=>ro.disconnect();},[]);
 return [ref,width] as const;
}
type Layout=ReturnType<typeof plotLayout>;
export function ChartFrame({layout,children,label,onPointerDown,interactive=false}:{interactive?:boolean;layout:Layout;children:ReactNode;label:string;onPointerDown?:React.PointerEventHandler<SVGSVGElement>}){return <svg className="ui-chart-svg" viewBox={`0 0 ${layout.w} ${layout.h}`} role={interactive?"group":"img"} aria-label={label} onPointerDown={onPointerDown}>{layout.yTitle&&<text className="ui-axis-title" x={layout.l} y="17" textAnchor="middle">{layout.yTitle}</text>}{children}{layout.xTitle&&<text className="ui-axis-title" x={(layout.l+layout.w-layout.r)/2} y={layout.h-5} textAnchor="middle">{layout.xTitle}</text>}</svg>;}
export function Axis({direction,ticks,position,format,layout}:{direction:'x'|'y';ticks:number[];position(value:number):number;format(value:number):string;layout:Layout}){return <g className={`ui-axis ui-axis-${direction}`}>{ticks.map((v,i)=>direction==='y'?<g key={i}><line x1={layout.l} x2={layout.w-layout.r} y1={position(v)} y2={position(v)} className="ui-gridline"/><text x={layout.l-9} y={position(v)+4} textAnchor="end">{format(v)}</text></g>:<text key={i} x={position(v)} y={layout.h-layout.b+23} textAnchor={i===0?'start':i===ticks.length-1?'end':'middle'}>{format(v)}</text>)}</g>;}
/** `band`: a faint low-high range around this series (same length as `values`; a null in either end leaves a gap). */
export type Series={key:string;label:string;role:Role;values:(number|null)[];estimated?:boolean[];quality?:Quality;band?:{lo:(number|null)[];hi:(number|null)[]}};
/** A thin vertical mark on a date with a small label ("Started with UFO"); drawn only when the date is inside the chart. Unlike `boundary` it shades nothing. */
export type ChartMark={date:string;label:string};
/** Axis for small unitless values (a Sharpe ratio): steps of 0.1 to 1, always including zero in view when close. */
export function ratioAxis(values:number[]){
 if(!values.length)return {lo:0,hi:1,ticks:[0,1],step:1};
 const min=Math.min(...values,0),max=Math.max(...values),target=Math.max(max-min,.1)/4,step=[.1,.2,.25,.5,1,2].find(v=>v>=target)??5;
 const lo=Math.floor(min/step)*step,hi=Math.max(lo+step,Math.ceil(max/step)*step);
 return {lo,hi,step,ticks:Array.from({length:Math.round((hi-lo)/step)+1},(_,i)=>+(lo+i*step).toFixed(2))};
}
/** Contiguous runs of finite values, so a fill never bridges a gap in the data. */
function runs(values:(number|null)[]){const out:number[][]=[];let cur:number[]=[];values.forEach((v,i)=>{if(v!=null&&Number.isFinite(v))cur.push(i);else if(cur.length){out.push(cur);cur=[];}});if(cur.length)out.push(cur);return out.filter(r=>r.length>1);}
const timestamp=(day:string)=>Date.parse((day.length===7?day+'-01':day)+'T00:00:00Z');
/** One column per year behind the line (Overview's value by asset class): `date` is a date on the chart's axis (the year's last
 * point), and the segments, stacked from zero in order, add up to the line's value there, so the column's top-right corner sits on it. */
export type ChartColumn={date:string;segments:{key:string;label:string;color:string;value:number}[]};
/** Benchmark focus (issue: a quieter benchmark): while not engaged the benchmark line and its figures are faded; hovering its line
 * or legend engages it for the moment, and the legend's checkbox keeps it engaged. The state is the caller's (RoiExhibit) so the
 * figures above the chart fade with it. */
export type BenchFocus={engaged:boolean;pinned:boolean;onHover(on:boolean):void;onPin(on:boolean):void};
/** `columns`: a toggle between the line (columns faded behind it, drawn only on a zero-based axis) and the columns emphasized
 * (zero-based axis, the readout steps year by year and lists each class). Absent or none in the window: no toggle. */
export function TimeSeriesChart({dates,series,label,zeroBaseline=false,resetKey='',xTitle,yTitle,boundary,kind='money',columns,benchFocus,mark}:{dates:string[];series:Series[];label:string;zeroBaseline?:boolean;resetKey?:string;xTitle?:string;yTitle?:string;boundary?:{date:string;label:string};kind?:'money'|'ratio'|'points';columns?:ChartColumn[];benchFocus?:BenchFocus;mark?:ChartMark}){
 const [inspection,setInspection]=useState<{key:string;index:number}|null>(null);
 const [mode,setMode]=useState<'line'|'columns'>('line');
 const [box,boxWidth]=useChartWidth();
 const fillId='ufo-fill-'+useId().replace(/[^a-zA-Z0-9_-]/g,'');
 const valid=series.filter(s=>s.values.length===dates.length),primary=valid.find(s=>s.role==='portfolio')??valid[0];
 const key=resetKey+'/'+dates[0]+'/'+dates.at(-1)+'/'+series.map(s=>s.key+':'+s.values.at(-1)).join('/');
 const active=inspection?.key===key?Math.max(0,Math.min(dates.length-1,inspection.index)):dates.length-1;
 if(dates.length<2||!primary||!primary.values.some(v=>v!=null&&Number.isFinite(v)))return <div ref={box}><StatusMessage kind="missing">{kind!=='money'?'Not enough history for this chart.':'Value history is unavailable for this period.'}</StatusMessage></div>;
 const cols=(columns??[]).map(c=>({...c,i:dates.indexOf(c.date)})).filter(c=>c.i>0&&c.segments.length);
 const byYear=cols.length>0&&mode==='columns',zero=zeroBaseline||byYear,drawCols=cols.length>0&&zero;
 const p=plotLayout(xTitle,yTitle,boxWidth),times=dates.map(timestamp),first=times[0],span=times.at(-1)!-first;
 const finite=[...valid.flatMap(s=>[...s.values,...(s.band?.lo??[]),...(s.band?.hi??[])].filter((v):v is number=>v!=null&&Number.isFinite(v))),...(drawCols?cols.map(c=>c.segments.reduce((t,x)=>t+x.value,0)):[])],bounds=kind==='money'?moneyAxis(finite,zero):ratioAxis(finite),pointsText=(v:number|null)=>percentPoints(v,true),tick=kind==='points'?pointsText:kind==='ratio'?ratio:moneyTick,show=kind==='points'?pointsText:kind==='ratio'?ratio:money;
 const X=(i:number)=>p.l+(span?(times[i]-first)/span:0)*(p.w-p.l-p.r),Y=(v:number)=>p.t+(bounds.hi-v)/(bounds.hi-bounds.lo||1)*(p.h-p.t-p.b);
 const inspect=(i:number)=>setInspection({key,index:Math.max(0,Math.min(dates.length-1,i))});
 // By year, the readout is a column: the first year end on or after the inspected date; arrows step a year.
 const col=byYear?cols.find(c=>c.i>=active)??cols.at(-1)!:null,ci=col?cols.indexOf(col):-1;
 const step=(d:number)=>col?inspect(cols[Math.max(0,Math.min(cols.length-1,ci+d))].i):inspect(active+d);
 const quiet=!!benchFocus&&!benchFocus.engaged;
 return <div ref={box} className="ui-chart chart-wrap" tabIndex={0} role="group" data-bench={quiet?'quiet':undefined} data-columns={drawCols?(byYear?'shown':'faded'):undefined} aria-label={`${label}. Use arrow keys to inspect dates.`} onKeyDown={e=>{const move={ArrowLeft:-1,ArrowRight:1}[e.key];if(move!=null){e.preventDefault();step(move);return;}const jump={Home:0,End:dates.length-1}[e.key];if(jump!=null){e.preventDefault();inspect(jump);}}}>
 {cols.length>0&&<SegmentedControl label="Chart view" options={[['line','Daily value'],['columns','By asset class']]} value={mode} onChange={v=>setMode(v as 'line'|'columns')}/>}
 <ChartFrame layout={p} label={label} onPointerDown={e=>{const r=e.currentTarget.getBoundingClientRect();if(!r.width)return;const t=first+((e.clientX-r.left)/r.width*p.w-p.l)/(p.w-p.l-p.r)*span;inspect(times.reduce((best,v,i)=>Math.abs(v-t)<Math.abs(times[best]-t)?i:best,0));}}>
 <defs>{valid.map((s,i)=>{const c=seriesStyle(s.role).color;return <linearGradient key={s.key} id={`${fillId}-${i}`} x1="0" x2="0" y1="0" y2="1"><stop offset="0%" stopColor={c} stopOpacity={s.role==='portfolio'?.26:.16}/><stop offset="100%" stopColor={c} stopOpacity="0"/></linearGradient>;})}</defs>
 <Axis direction="y" ticks={bounds.ticks} position={Y} format={tick} layout={p}/>
 {drawCols&&<g className="ui-columns" aria-hidden="true">{cols.map((c,k)=>{const right=X(c.i),y0=Date.UTC(+c.date.slice(0,4),0,1),left=k?X(cols[k-1].i):Math.max(p.l,p.l+(span?(y0-first)/span:0)*(p.w-p.l-p.r)),w=Math.max(1,right-left-(k?2:0));let base=0;
  return <g key={c.date} data-year={c.date.slice(0,4)} data-active={c===col||undefined}>{c.segments.map(sg=>{const y1=Y(base+sg.value),y2=Y(base);base+=sg.value;return <rect key={sg.key} x={right-w} y={y1} width={w} height={Math.max(0,y2-y1)} fill={sg.color}/>;})}</g>;})}</g>}
 {valid.map((s,i)=>byYear||s.role==='nothing'?null:<g key={s.key} className="ui-area" data-role={s.role} aria-hidden="true">{runs(s.values).map(r=><path key={r[0]} d={`M${X(r[0])},${p.h-p.b} `+r.map(j=>`L${X(j)},${Y(s.values[j] as number)}`).join(' ')+` L${X(r.at(-1)!)},${p.h-p.b} Z`} fill={`url(#${fillId}-${i})`} stroke="none"/>)}</g>)}
 {!byYear&&valid.map(s=>{const b=s.band;if(!b||b.lo.length!==dates.length||b.hi.length!==dates.length)return null;const fin=(v:number|null)=>v!=null&&Number.isFinite(v);
  return <g key={s.key+'-band'} className="ui-line-band" data-role={s.role} aria-hidden="true">{runs(b.lo.map((v,i)=>fin(v)&&fin(b.hi[i])?v:null)).map(r=><path key={r[0]} d={`M${r.map(j=>`${X(j)},${Y(b.hi[j] as number)}`).join(' L')} L${[...r].reverse().map(j=>`${X(j)},${Y(b.lo[j] as number)}`).join(' L')} Z`} fill={seriesStyle(s.role).color} stroke="none"/>)}</g>;})}
 {boundary&&timestamp(boundary.date)>=first&&timestamp(boundary.date)<=times.at(-1)!&&(()=>{const x=p.l+(timestamp(boundary.date)-first)/span*(p.w-p.l-p.r);return <g aria-label={boundary.label}><rect x={p.l} y={p.t} width={x-p.l} height={p.h-p.t-p.b} fill="var(--ink-3)" opacity=".1"/><line x1={x} x2={x} y1={p.t} y2={p.h-p.b} stroke="var(--ink-2)" strokeDasharray="4 3"/><text x={x+5} y={p.t+14}>{boundary.label}</text></g>})()}
 {valid.map(s=><g key={s.key} data-series={s.key}>{s.values.slice(1).map((v,i)=>{const a=s.values[i];if(a==null||v==null||!Number.isFinite(a)||!Number.isFinite(v))return null;const quality=s.estimated?.[i]||s.estimated?.[i+1]?'estimated':s.quality??'observed',style=seriesStyle(s.role,quality);return <path key={i} d={`M${X(i)},${Y(a)} L${X(i+1)},${Y(v)}`} fill="none" stroke={style.color} strokeWidth={s.role==='portfolio'?2.7:2} strokeDasharray={style.dash} data-quality={quality} data-role={s.role}/>;})}
  {benchFocus&&s.role==='benchmark'&&<path className="ui-hit" d={s.values.map((v,i)=>v==null||!Number.isFinite(v)?'':`${i&&s.values[i-1]!=null?'L':'M'}${X(i)},${Y(v)}`).join(' ')} fill="none" stroke="transparent" strokeWidth={16} onPointerEnter={()=>benchFocus.onHover(true)} onPointerLeave={()=>benchFocus.onHover(false)}/>}</g>)}
{mark&&timestamp(mark.date)>=first&&timestamp(mark.date)<=times.at(-1)!&&(()=>{const x=p.l+(timestamp(mark.date)-first)/(span||1)*(p.w-p.l-p.r),flip=x>p.w-p.r-100;return <g className="ui-mark" aria-label={mark.label}><line x1={x} x2={x} y1={p.t} y2={p.h-p.b} stroke="var(--ink-2)" strokeWidth="1.25"/><text x={flip?x-5:x+5} y={p.t+11} textAnchor={flip?'end':'start'}>{mark.label}</text></g>;})()}
 <line x1={X(active)} x2={X(active)} y1={p.t} y2={p.h-p.b} stroke="var(--ink-3)" strokeDasharray="2 4"/>
 {valid.map(s=>{const value=s.values[active];return value!=null&&Number.isFinite(value)?<circle key={s.key} cx={X(active)} cy={Y(value)} r={s.role==='portfolio'?4:3} fill={seriesStyle(s.role).color}/>:null;})}
 <Axis direction="x" ticks={[0,dates.length-1]} position={X} format={i=>formatDate(dates[i])} layout={p}/>
 </ChartFrame>
 <Legend items={valid.map(s=>({label:s.label,role:s.role,quality:s.estimated?.some(Boolean)?'estimated':s.quality,focus:s.role==='benchmark'?benchFocus:undefined}))}/>
 {col&&<ul className="ui-column-key" aria-label={`By asset class, ${formatDate(col.date,'day')}`}>{[...col.segments].reverse().map(sg=><li key={sg.key}><i style={{background:sg.color}}/><span>{sg.label}</span><b>{money(sg.value)}</b></li>)}</ul>}
 {series.some(s=>s.role==='benchmark')&&!valid.some(s=>s.role==='benchmark')&&<StatusMessage kind="missing">The selected comparison has no value history for this period.</StatusMessage>}
 <DateInspector format={show} date={col?col.date:dates[active]} values={valid.filter(s=>!col||s.role==='portfolio').map(s=>({label:s.label,value:s.values[col?col.i:active]??null,role:s.role}))} previous={()=>step(-1)} next={()=>step(1)} atStart={col?ci===0:active===0} atEnd={col?ci===cols.length-1:active===dates.length-1}/>
 </div>;
}
export type ScatterPoint={key:string;label:string;markerLabel?:string;marker?:'dot'|'ring';x:number;y:number;role:Role;sharpe?:number|null};
/** With `inspect`, tapping, hovering or focusing a point shows its return, volatility and Sharpe ratio below the chart
 * (an SVG title alone does nothing on a phone). The first point is shown until another is chosen. */
export function RiskScatterChart({points,label,xTitle,yTitle,inspect=false}:{points:ScatterPoint[];label:string;xTitle:string;yTitle:string;inspect?:boolean}){
 const [picked,setPicked]=useState<string|null>(null);
 const [box,boxWidth]=useChartWidth();
 const good=points.filter(v=>Number.isFinite(v.x)&&Number.isFinite(v.y)&&v.x>=0);if(!good.length)return <div ref={box}><StatusMessage kind="missing">More monthly history is needed for this comparison.</StatusMessage></div>;
 const p=plotLayout(xTitle,yTitle,boxWidth),rounded=(v:number)=>[.01,.025,.05,.1,.25,.5,1,2.5,5,10].find(n=>n>=v)??Math.ceil(v);
 const xmax0=Math.max(.01,...good.map(v=>v.x)),sx=rounded(xmax0/3),xmax=Math.ceil(xmax0/sx)*sx;
 const low=Math.min(0,...good.map(v=>v.y)),high=Math.max(.01,...good.map(v=>v.y)),sy=rounded((high-low)/3),ymin=Math.floor(low/sy)*sy,ymax=Math.ceil(high/sy)*sy;
 const X=(v:number)=>p.l+v/xmax*(p.w-p.l-p.r),Y=(v:number)=>p.t+(ymax-v)/(ymax-ymin||1)*(p.h-p.t-p.b);
 // Labels avoid each other and every point's dot; a label with no free spot is left off (tapping the point names it).
 const labelBoxes:{x:number;y:number;w:number;h:number}[]=good.map(v=>{const r=(v.marker==='ring'?8:5)+2;return {x:X(v.x)-r,y:Y(v.y)-r,w:2*r,h:2*r};}),labels=new Map<string,{x:number;y:number;anchor:'start'|'end';line?:boolean}>();
 // A label sits nearer its own dot than any other; where there is no such spot, a thin line ties it to its dot. The benchmark goes first.
 const away=(b:{x:number;y:number;w:number;h:number},v:ScatterPoint)=>Math.hypot(Math.max(b.x-X(v.x),0,X(v.x)-b.x-b.w),Math.max(b.y-Y(v.y),0,Y(v.y)-b.y-b.h));
 for(const v of [...good].sort((a,b)=>+(b.role==='benchmark')-+(a.role==='benchmark'))){if(!v.markerLabel)continue;const width=Math.max(10,v.markerLabel.length*8),spots=(dx:number)=>(v.marker==='ring'?[-1,1]:[1,-1]).flatMap(side=>[-13,4,20,-27,34,48].map(dy=>({x:X(v.x)+side*dx,y:Y(v.y)+dy,anchor:(side===1?'start':'end') as 'start'|'end'})));
  // The line must not run through another dot.
  const clear=(q:{x:number;y:number})=>good.every(o=>{if(o===v)return true;const ax=X(v.x),ay=Y(v.y),dx=q.x-ax,dy=q.y-4-ay,t=Math.max(0,Math.min(1,((X(o.x)-ax)*dx+(Y(o.y)-ay)*dy)/(dx*dx+dy*dy||1)));return Math.hypot(ax+t*dx-X(o.x),ay+t*dy-Y(o.y))>6;});
  for(const line of [false,true]){for(const q of line?[...[11,26,44].flatMap(spots).filter(clear),...spots(11)]:spots(11)){if(labels.has(v.key))break;const box={x:q.anchor==='start'?q.x:q.x-width,y:q.y-12,w:width,h:15};if(box.x<p.l||box.x+box.w>p.w-p.r||box.y<p.t||box.y+box.h>p.h-p.b)continue;if(labelBoxes.some(b=>box.x<b.x+b.w+3&&box.x+box.w+3>b.x&&box.y<b.y+b.h+3&&box.y+box.h+3>b.y))continue;if(!line&&(away(box,v)>14||good.some(o=>o!==v&&away(box,o)<=away(box,v))))continue;labels.set(v.key,{...q,line});labelBoxes.push(box);break;}}
 }
 return <div ref={box} className="ui-chart"><ChartFrame interactive={inspect} layout={p} label={label}><Axis direction="y" ticks={Array.from({length:Math.round((ymax-ymin)/sy)+1},(_,i)=>ymin+i*sy)} position={Y} format={percent} layout={p}/><Axis direction="x" ticks={Array.from({length:Math.round(xmax/sx)+1},(_,i)=>i*sx)} position={X} format={percent} layout={p}/><text className="ui-direction" x={p.l+8} y={p.t+14} aria-hidden="true">↖ Better</text><text className="ui-direction" x={p.w-p.r-8} y={p.h-p.b-8} textAnchor="end" aria-hidden="true">Worse ↘</text>{good.map(v=><g key={v.key} data-point={v.key} {...(inspect?{tabIndex:0,role:'button','aria-label':`${v.label}: return ${percent(v.y)}, volatility ${percent(v.x)}${v.sharpe!=null?`, Sharpe ${ratio(v.sharpe)}`:''}`,'aria-pressed':(picked??good[0].key)===v.key,className:'ui-point',onKeyDown:(e:React.KeyboardEvent)=>{if(e.key==='Enter'||e.key===' '){e.preventDefault();setPicked(v.key);}},onClick:()=>setPicked(v.key),onFocus:()=>setPicked(v.key),onPointerEnter:()=>setPicked(v.key)}:{})}><title>{`${v.label}: return ${percent(v.y)}, volatility ${percent(v.x)}`}</title>{inspect&&<circle className="ui-point-hit" cx={X(v.x)} cy={Y(v.y)} r={18} fill="transparent"/>}<circle cx={X(v.x)} cy={Y(v.y)} r={v.marker==='ring'?8:5} fill={v.marker==='ring'?'var(--surface)':seriesStyle(v.role).color} stroke={seriesStyle(v.role).color} strokeWidth={v.marker==='ring'?2:0}/>{labels.get(v.key)?.line&&<line x1={X(v.x)} y1={Y(v.y)} x2={labels.get(v.key)!.x} y2={labels.get(v.key)!.y-4} stroke={seriesStyle(v.role).color} strokeWidth={1} aria-hidden="true"/>}{v.markerLabel&&labels.has(v.key)&&<text x={labels.get(v.key)!.x} y={labels.get(v.key)!.y} textAnchor={labels.get(v.key)!.anchor}>{v.markerLabel}</text>}</g>)}</ChartFrame>
 {inspect&&(()=>{
  const active=good.find(x=>x.key===picked)??good[0];
  // A touch target can cover nearby marks. Report each covered point without moving its coordinates.
  const covered=good.filter(v=>v!==active&&Math.hypot(X(v.x)-X(active.x),Y(v.y)-Y(active.y))<=18);
  return <div aria-live="polite">{[active,...covered].map(v=><p key={v.key} className="ui-point-readout" data-tone={v.role}><b>{v.label}</b><span>Return {percent(v.y,true)} /yr</span><span>Volatility {percent(v.x)}</span><span>Sharpe {ratio(v.sharpe)}</span></p>)}</div>;
 })()}
 </div>;
}
/** `before`: what the holding is worth just before a sale, by year index; the line drops from there to the value after tax and costs. */
export type Band={key:string;label:string;role:Role;lo:number[];mid:number[];hi:number[];before?:Record<number,{lo:number;mid:number;hi:number}>};
/** Value ranges forward in time (the what-if, issue 463): per series a shaded low–high band and its middle line, on a
 * shared year axis. Tap, hover or arrow keys pick a year; the readout lists each middle value and its range. `marker` puts
 * one observed point on the chart (an actual value inside a projection that started in the past). */
export function BandChart({years,bands,label,marker,highlight}:{years:number[];bands:Band[];label:string;marker?:{year:number;value:number;label:string;role:Role};highlight?:string}){
 const [box,boxWidth]=useChartWidth();
 const [picked,setPicked]=useState<{key:string;index:number}|null>(null);
 const key=years.join()+'/'+bands.map(b=>b.key+':'+b.mid.at(-1)).join('/');
 const active=picked?.key===key?picked.index:years.length-1;
 const ok=bands.filter(b=>b.mid.length===years.length&&b.mid.every(Number.isFinite));
 if(years.length<2||!ok.length)return <div ref={box}><StatusMessage kind="missing">This projection is unavailable.</StatusMessage></div>;
 const steps=(b:Band,f:'lo'|'mid'|'hi')=>years.flatMap((y,i):[number,number][]=>b.before?.[i]?[[y,b.before[i][f]],[y,b[f][i]]]:[[y,b[f][i]]]);
 const p=plotLayout(undefined,undefined,boxWidth),all=ok.flatMap(b=>[...steps(b,'lo'),...steps(b,'hi')].map(q=>q[1])).concat(marker?[marker.value]:[]),bounds=moneyAxis(all,false);
 const x0=years[0],span=years.at(-1)!-x0||1;
 const X=(y:number)=>p.l+(y-x0)/span*(p.w-p.l-p.r),Y=(v:number)=>p.t+(bounds.hi-v)/(bounds.hi-bounds.lo||1)*(p.h-p.t-p.b);
 const pick=(i:number)=>setPicked({key,index:Math.max(0,Math.min(years.length-1,i))});
 const order=[...ok].sort((a,b)=>(a.key===highlight?1:0)-(b.key===highlight?1:0));
 return <div ref={box} className="ui-chart ui-band-chart chart-wrap" tabIndex={0} role="group" aria-label={`${label}. Use arrow keys to pick a year.`} onKeyDown={e=>{const move={ArrowLeft:active-1,ArrowRight:active+1,Home:0,End:years.length-1}[e.key];if(move!=null){e.preventDefault();pick(move);}}}>
 <ChartFrame layout={p} label={label} onPointerDown={e=>{const r=e.currentTarget.getBoundingClientRect();if(!r.width)return;const y=x0+((e.clientX-r.left)/r.width*p.w-p.l)/(p.w-p.l-p.r)*span;pick(Math.round(y-x0));}}>
 <Axis direction="y" ticks={bounds.ticks} position={Y} format={moneyTick} layout={p}/>
 {order.map(b=>{const c=seriesStyle(b.role).color;return <g key={b.key} data-series={b.key}>
  <path className="ui-band" data-highlight={b.key===highlight||undefined} d={`M${steps(b,'hi').map(([y,v])=>`${X(y)},${Y(v)}`).join(' L')} L${steps(b,'lo').reverse().map(([y,v])=>`${X(y)},${Y(v)}`).join(' L')} Z`} fill={c} stroke="none" aria-hidden="true"/>
  <path d={`M${steps(b,'mid').map(([y,v])=>`${X(y)},${Y(v)}`).join(' L')}`} fill="none" stroke={c} strokeWidth={b.key===highlight?3:2} strokeDasharray={seriesStyle(b.role).dash} data-role={b.role}/>
  {Object.entries(b.before??{}).map(([i,v])=><circle key={i} data-sale={b.key} cx={X(years[+i])} cy={Y(v.mid)} r={4} fill="var(--surface)" stroke={c} strokeWidth={2}/>)}
 </g>;})}
 {marker&&marker.year>=x0&&marker.year<=years.at(-1)!&&<g aria-label={marker.label}><circle cx={X(marker.year)} cy={Y(marker.value)} r={5} fill="var(--surface)" stroke={seriesStyle(marker.role).color} strokeWidth={2.5}/></g>}
 <line x1={X(years[active])} x2={X(years[active])} y1={p.t} y2={p.h-p.b} stroke="var(--ink-3)" strokeDasharray="2 4"/>
 {ok.map(b=><circle key={b.key} cx={X(years[active])} cy={Y(b.mid[active])} r={3.5} fill={seriesStyle(b.role).color}/>)}
 <Axis direction="x" ticks={[0,years.length-1]} position={i=>X(years[i])} format={i=>String(Math.floor(years[i]))} layout={p}/>
 </ChartFrame>
 <Legend items={[...ok.map(b=>({label:b.label,role:b.role})),...(marker?[{label:marker.label,role:marker.role,marker:'ring' as const}]:[])]}/>
 <DateInspector date="" heading={String(Math.floor(years[active]))} values={ok.map(b=>({label:b.label,value:b.mid[active],role:b.role}))} previous={()=>pick(active-1)} next={()=>pick(active+1)} atStart={active===0} atEnd={active===years.length-1}/>
 </div>;
}

/** A slider's effect (issue 774, the NYT rent-or-buy calculator's small curves): one quiet line of `values` across the slider's range, left to right,
 * in the slider's tone, with a tick where the slider sits (`at`, 0 to 1). No axes; `label` says what it shows and its range in words. */
export function Sparkline({values,at,label}:{values:number[];at:number;label:string}){
 const ok=values.filter(Number.isFinite);if(ok.length<2)return null;
 const lo=Math.min(...ok),hi=Math.max(...ok),span=hi-lo||1,n=values.length-1,y=(v:number)=>22-(v-lo)/span*20;
 const pts=values.map((v,i)=>Number.isFinite(v)?`${(i/n*100).toFixed(2)},${y(v).toFixed(2)}`:null).filter(Boolean).join(' '),x=Math.min(1,Math.max(0,at))*100;
 return <svg className="ui-sparkline" viewBox="0 0 100 24" preserveAspectRatio="none" role="img" aria-label={label}><title>{label}</title>
  <polyline points={pts} fill="none" vectorEffect="non-scaling-stroke"/><line x1={x} x2={x} y1={0} y2={24} vectorEffect="non-scaling-stroke"/></svg>;
}
