// "Since you started" against the old portfolio (issue 499; its display name is `since.label`, set once in Python as COUNTERFACTUAL_LABEL in src/ufo/performance/north_star.py): the tile's words and the do-nothing line on the Overview chart.
// Pure functions over the page's `since_start` block (types.ts `SinceStart`, percent points) and the chart's own dates and values.
import type {SinceStart} from './types';
import type {OverviewView} from './model';
import {formatDate,percentPoints} from './ui/format';

const time=(day:string)=>Date.parse((day.length===7?day+'-01':day)+'T00:00:00Z');

/** The value at `day`, linear between the two surrounding dates; null before the first or after the last date, or when either side is missing. */
export function atDate(dates:string[],values:(number|null)[],day:string):number|null{
 const t=time(day);if(!dates.length||!Number.isFinite(t)||t<time(dates[0])||t>time(dates.at(-1)!))return null;
 let i=0;while(i<dates.length-1&&time(dates[i+1])<=t)i++;
 const a=values[i],b=values[Math.min(i+1,dates.length-1)];
 if(a==null||b==null||!Number.isFinite(a)||!Number.isFinite(b))return null;
 const t0=time(dates[i]),t1=time(dates[Math.min(i+1,dates.length-1)]);
 return t1>t0?a+(b-a)*(t-t0)/(t1-t0):a;
}

/** The benchmark dropdown's value for the old portfolio. It lives only inside the Overview: the shared benchmark choice never holds it. */
export const OLD_KEY='old-portfolio';
/** What the old portfolio is, in a few words (the (i) beside the dropdown and the details). */
export const oldHolds=(since:SinceStart)=>`The holdings you had on ${formatDate(since.started_on,'day')}, kept as they were, dividends reinvested, with the same deposits and withdrawals.`;

/** The Overview's view cut to start exactly on the start day, so the period, the chart's first point and every label begin there.
 * A month-end before it is replaced by the start day itself, its value read along the line between the two months around it.
 * What belongs to the whole period (where the money came from, the benchmark line) is dropped. */
export function clampToStart(view:OverviewView,since:SinceStart):OverviewView{
 const t=time(since.started_on);let cut=0;view.months.forEach((m,i)=>{if(time(m)<=t)cut=i;});
 const onDay=view.months[cut]===since.started_on,v0=onDay?view.values[cut]:atDate(view.months,view.values,since.started_on);
 const months=view.months.slice(cut),values=view.values.slice(cut);
 if(!onDay&&v0!=null&&months.length){months[0]=since.started_on;values[0]=v0;}
 return {...view,sources:null,comparison:null,months,values,estimated:view.estimated.slice(cut),
  series:view.series.slice(0,1).map(s=>({...s,values:s.values.slice(cut).map((x,i)=>i===0&&!onDay&&v0!=null?v0:x)})),start:view.start+cut};
}

/** The gap over time, in percentage points, 0 at the start: you minus the old portfolio, from the engine's two indexes (100 at the start). */
export function gapSeries(since:SinceStart){
 const s=since.series,n=Math.min(s.dates.length,s.actual_index.length,s.do_nothing_index.length);
 return {dates:s.dates.slice(0,n),values:Array.from({length:n},(_,i)=>s.actual_index[i]-s.do_nothing_index[i])};
}

/** The last finite value of a series (the old portfolio's value today), or null. */
export const lastValue=(values:(number|null)[])=>[...values].reverse().find((v):v is number=>v!=null&&Number.isFinite(v))??null;

/** Whether the start day falls inside the chart's dates (else there is no mark to draw). */
export const startInView=(since:SinceStart,dates:string[])=>dates.length>1&&time(since.started_on)>=time(dates[0])&&time(since.started_on)<=time(dates.at(-1)!);

export type DoNothing={values:(number|null)[];band?:{lo:(number|null)[];hi:(number|null)[]}};
/** What the chart would show had everything been left as it was on the start day, on the chart's own scale.
 * `chart` is the line shown (investments, or the family's whole value) and `invested` the investments alone on the same
 * period. The engine's index is for the investments, so the do-nothing path rescales only that part:
 *   chart(t) - invested(t) * (1 - doNothing(t) / actual(t))
 * which is the plain rescale on an investments-only chart, and leaves homes, a business and cash as they were on a family chart.
 * Null before the start and after the engine's last date; null where the engine's series has no value. The band follows the same way. */
export function doNothingLine(since:SinceStart,dates:string[],chart:(number|null)[],invested:{dates:string[];values:number[]}):DoNothing|null{
 const s=since.series,start=time(since.started_on);if(!s.dates.length||chart.length!==dates.length)return null;
 const at=(vals:(number|null)[]|null,day:string)=>vals?atDate(s.dates,vals,day):null;
 const point=(i:number,idx:(number|null)[]|null)=>{
  const day=dates[i],c=chart[i],inv=atDate(invested.dates,invested.values,day),act=at(s.actual_index,day),v=at(idx,day);
  if(time(day)<start||c==null||!Number.isFinite(c)||inv==null||act==null||act<=0||v==null)return null;
  return c-inv*(1-v/act);
 };
 const range=dates.map((_,i)=>i);
 const values=range.map(i=>point(i,s.do_nothing_index));
 if(values.filter(v=>v!=null).length<2)return null;
 const band=s.band_low&&s.band_high?{lo:range.map(i=>point(i,s.band_low)),hi:range.map(i=>point(i,s.band_high))}:undefined;
 return {values,band};
}

/** The tile's words: every figure in percent, signed for a gap; the range and the volatility step are left out only when the engine could not give them. */
export function sinceWords(since:SinceStart){
 const r=since.return_pct,k=since.risk_pct,pp=percentPoints;
 return {
  title:`Since you started (${formatDate(since.started_on)})`,
  gap:pp(r.gap_pp,true),basis:`a year vs ${since.label}`,
  range:r.range_pp?`range ${pp(r.range_pp[0],true)} to ${pp(r.range_pp[1],true)}`:null,
  // "A → B": what it would have been, then what it is now (the engine's changes are actual minus do-nothing).
  volatility:k&&k.actual.volatility_pct!=null&&k.do_nothing.volatility_pct!=null?`volatility ${pp(k.do_nothing.volatility_pct)} → ${pp(k.actual.volatility_pct)}`:null,
 };
}
export const holdingWords=(h:{symbol:string;share_pct:number}|null|undefined)=>h?`${h.symbol} ${Math.round(h.share_pct)}%`:'—';
