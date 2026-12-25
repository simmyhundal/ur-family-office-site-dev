import type { DashboardData, OverviewWindow, PeriodKey } from './types';
import {COPY} from './copy';
import {formatDate} from './ui/format';

/** Why a household return is not shown, in words. */
const span=([from,to]:[string,string])=>from===to?formatDate(to,'day'):`${formatDate(from,'day')} to ${formatDate(to,'day')}`;
export const withheldNote=(w:OverviewWindow)=>w.starts_late?.length?COPY.returns.startsLate(w.starts_late.map(a=>({label:a.label,first:formatDate(a.first,'day')}))):w.activity_gap?.length?COPY.returns.missing(w.activity_gap.map(g=>({label:g.label,between:g.between.slice(0,3).map(span),more:g.between.length>3}))):COPY.returns.withheld(w.withheld_for??[]);

export function returnCoverage(w?:OverviewWindow){
  return w?.excluded_stale?.length?COPY.returns.staleExcluded(w.excluded_stale):null;
}
export function stoppedNote(w:OverviewWindow){
  return w.current&&w.current.end!==w.end&&!w.withheld
    ?COPY.returns.stopped(formatDate(w.end,'day'),formatDate(w.current.end,'day'),w.current.waiting_for??[]):null;
}

export type ChartData = { months: string[]; values: number[]; bench: number[]; estimated?: boolean[] };
export type Stats = {
  value: number; irr: number | null; excess: number | null; bench_irr: number | null;
  bench_end: number | null; twr: number | null; sharpe: number | null; dd: number | null;
  risk?: { vol: number | null; ret: number | null; sharpe: number | null } | null;
  actual_start?: string; open_source?: string;
  chart?: ChartData; open?: string | null; thru?: string | null; exact?: boolean; cum?: boolean;
};
export type AltStats = { bench_irr: number | null; excess: number | null; bench_end: number | null; bench: number[] };
export type Entity = {
  label: string; kind: string; groupKind?: string; error?: string; flags?: string[]; type?: string; owner?: string;
  brokerage?: string; closed?: boolean; market?: boolean; /** Periods without a return because the account was typed in by hand, with no balance near their start. */no_opening?: string[]; history_incomplete?: string; /** Younger than its first month end: also sets `history_incomplete`. */too_new?: boolean;
  excluded?: string[]; members?: string[];
  /** A stock-plan account (RSUs, issue 552): the holding in the family block (`family.stock`) it stands for. */stock?: { p: string; ticker: string };
  statement_value?: number; as_of?: string; stale?: string | boolean; unreconciled?: string | boolean;
  window_reasons?: Record<string,string>;
  windows?: Record<string, Stats | null>; bm?: Record<string, Record<string, AltStats | null>>;
  /** What the account holds, by asset class, as shares of its value (src/ufo/performance/holdings.py `summarize`); absent for an account with no holdings list. */
  holdings?: { by_class?: Record<string, number> };
  estimated?: boolean[]; months?: string[] | null; values?: number[] | null; bench?: number[]; start?: string; note?: string;
};
export type RiskPoint = { without?: string[]; note?: string; label: string; kind: string; gk?: string; vol: number; ret: number; sharpe: number | null; exact?: boolean; estimated?: boolean; accounts?: number };
export type RiskWindow = { points: RiskPoint[]; left_off: [string, string, string, string][]; bm: Record<string, RiskPoint>; mkt?: RiskPoint | null };
export type DetailsData = DashboardData & {
  entities?: Entity[]; risk?: Record<string, RiskWindow>; asof?: string;
  estimatedPortfolioRisk?:Record<string,{point:RiskPoint|null;benchmarks:Record<string,RiskPoint>;/** Accounts left out because their values between balances are estimates, and why. */without?:string[];note?:string}>;
};

export function selectedStats(entity: Entity, period: PeriodKey, benchmark: string, defaultBenchmark: string): Stats | null {
  const key=period==='all'?'inception':period;
  const raw=entity.windows?.[key];
  const base=raw&&entity.unreconciled?{...raw,chart:undefined}:raw&&key==='inception'&&!raw.chart&&entity.months&&entity.values?{...raw,chart:{months:entity.months,values:entity.values,bench:entity.bench??[],estimated:entity.estimated}}:raw;
  if (!base) return null;
  const days=key==='inception'&&!base.cum&&entity.start&&entity.as_of?(Date.parse(entity.as_of)-Date.parse(entity.start))/864e5:365;
  const picked=againstBenchmark(base,entity,key,benchmark,defaultBenchmark);
  if(days>=365||days<=0)return picked;
  // An account under a year old shows its return so far, never a yearly rate (decision 0011).
  const soFar=(r:number|null)=>r==null||r<=-1?r:(1+r)**(days/365)-1,irr=soFar(picked.irr),bench=soFar(picked.bench_irr);
  return {...picked,irr,bench_irr:bench,excess:irr!=null&&bench!=null?irr-bench:null,twr:picked.twr==null?picked.twr:soFar(picked.twr),cum:true};
}
function againstBenchmark(base:Stats,entity:Entity,key:string,benchmark:string,defaultBenchmark:string):Stats{
  if (benchmark === defaultBenchmark) return base;
  const alt = entity.bm?.[benchmark]?.[key as PeriodKey];
  // Missing alternate figures remain unavailable; never reuse the default comparison.
  return alt ? { ...base, bench_irr: alt.bench_irr, excess: alt.excess, bench_end: alt.bench_end,
    chart: base.chart ? { ...base.chart, bench: alt.bench } : base.chart } :
    { ...base, bench_irr: null, excess: null, bench_end: null, chart: base.chart ? { ...base.chart, bench: [] } : base.chart };
}

export function selectedRisk(data: DetailsData, period: PeriodKey, benchmark: string): { accounts: RiskPoint[]; benchmark: RiskPoint | null; portfolio: RiskPoint | null; excluded: [string,string,string,string][]; note?: string } {
  const r = data.risk?.[period === 'all' ? 'inception' : period];
  const total=(data.entities??[]).find(e=>e.kind==='group'&&e.groupKind==='all');
  const rawPortfolio=(r?.points??[]).find(p=>p.kind==='all');
  const estimate=data.estimatedPortfolioRisk?.[period==='all'?'inception':period];
  const portfolio=estimate?estimate.point:rawPortfolio?{...rawPortfolio,label:rawPortfolio.without?rawPortfolio.label:total?.excluded?.length?'Available accounts':'Your portfolio'}:null;
  const reference=estimate?(estimate.benchmarks[benchmark]??null):(r?.bm?.[benchmark]??(benchmark===data.benchmark?(r?.points??[]).find(p=>p.kind==='benchmark'&&p.label===benchmark)??null:null));
  const note=estimate?.without?estimate.note:portfolio?.note??(total?.windows as Record<string,{risk_note?:string}>|undefined)?.[period==='all'?'inception':period]?.risk_note;
  return {portfolio,accounts:(r?.points??[]).filter(p=>p.kind==='account'),benchmark:reference,excluded:r?.left_off??[],...(note?{note}:{})};
}

export function latestValue(entity:Entity):number|null{
 return entity.statement_value??entity.windows?.inception?.value??null;
}

/** The plain words for an asset class, in the order a reader looks for them. */
const MIX_WORDS: [string, string][] = [['us_stock', 'US stocks'], ['intl_stock', 'international stocks'], ['global_stock', 'world stocks'], ['balanced', 'balanced fund'], ['bonds', 'bonds'], ['cash', 'cash'], ['annuity', 'fixed annuity'], ['other', 'other'], ['unclassified', 'unclassified']];
/** One short line: what an account is made of, "83% US stocks · 17% bonds" (whole percents, largest first, under 0.5% left out). Empty when the account has no holdings by class. */
export function mixLine(byClass: Record<string, number> | undefined | null): string {
  if (!byClass) return '';
  return MIX_WORDS.map(([k, w]) => ({ w, v: Math.round((byClass[k] ?? 0) * 100) })).filter(x => x.v >= 1).sort((a, b) => b.v - a.v).map(x => `${x.v}% ${x.w}`).join(' · ');
}
/** What each benchmark fund is made of, for the line beside the benchmark. Only funds whose mix is a fact of the fund; others show nothing. */
export const BENCHMARK_MIX: Record<string, string> = { SPY: '100% US stocks', VTI: '100% US stocks', QQQ: '100% US stocks', VT: '100% world stocks', AOR: '60% stocks · 40% bonds' };

/** Dollar contributions use the same dated flows and owner scope as Overview. */
export function earnings(w:import('./types').OverviewWindow|undefined,family:boolean){
 const sources=w?.sources, investments=w?.by_class?.pub;
 if(!sources||!w||family&&!investments)return null;
 const parts=investments?investments.parts.map(i=>sources.parts?.[i]):sources.parts??[];
 if(parts.some(p=>!p||!Number.isFinite(p.gain))||investments&&!parts.length)return null;
 const sorted=parts.filter(p=>!!p).sort((a,b)=>b.gain-a.gain);
 // A move between two accounts is in neither one's gain; where only one side is in the period, the total keeps it as before.
 const gain=investments?sorted.reduce((n,p)=>n+p.gain+(p.transfers??0),0):sources.gain;
 const best=sorted[0],worst=sorted.at(-1);
 return {gain,value:investments?.value??w.value,irr:investments?investments.irr:w.irr,
  best:best?.gain>0?best:null,worst:worst&&worst.gain<0?worst:null,start:investments?.start??w.months?.[0],annual:investments?.annualized??w.annualized};
}

/** Overlapping periods are evidence across horizons, never a count of losing years. */
export function trailsAcrossWindows(e:Entity,benchmark:string,base:string){
 if(e.unreconciled||e.history_incomplete||e.error||e.stale)return false;
 return ['1y','3y','5y'].every(k=>{
  const s=selectedStats(e,k,benchmark,base);
  return s?.excess!=null&&s.excess<-.0005&&s.irr!=null&&s.bench_irr!=null;
 });
}

/** The risk payload describes the primary household. Never substitute its total for another selection. */
export function scopedRisk(data:DetailsData,period:PeriodKey,benchmark:string,selected:Entity[],primary:boolean,missingOwners:string[]){
 const raw=selectedRisk(data,period,benchmark);
 const valid=(p:RiskPoint|null):p is RiskPoint=>!!p&&Number.isFinite(p.vol)&&Number.isFinite(p.ret)&&p.vol>=0;
 const primaryRows=(data.entities??[]).filter(e=>e.kind==='account');
 const labels=new Set(selected.filter(e=>primaryRows.includes(e)&&!e.unreconciled&&!e.history_incomplete&&!e.error).map(e=>e.label));
 const accounts=raw.accounts.filter(p=>labels.has(p.label)&&valid(p));
 const missing=[...missingOwners,...selected.filter(e=>!accounts.some(p=>p.label===e.label)).map(e=>e.label)];
 const excluded=raw.excluded.filter(q=>q[2]==='account'&&labels.has(q[0]));
 const total=data.entities?.find(e=>e.groupKind==='all');
 // A total that says it was worked out without some accounts is complete for all the others.
 const gone=new Set(raw.portfolio?.without??[]),left=selected.filter(e=>gone.has(e.label)).length;
 const complete=primary&&selected.length>0&&missing.every(label=>gone.has(label))&&excluded.every(q=>gone.has(q[0]))&&!total?.excluded?.length&&
  selected.length===primaryRows.length&&(raw.portfolio?.accounts==null||raw.portfolio.accounts===selected.length-left);
 const portfolio=complete&&valid(raw.portfolio)?raw.portfolio:null;
 const reference=(accounts.length||portfolio)&&valid(raw.benchmark)?raw.benchmark:null;
 return {accounts,portfolio,benchmark:reference,excluded,missing,...(raw.note?{note:raw.note}:{})};
}
