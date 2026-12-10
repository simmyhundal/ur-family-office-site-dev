import {useMemo,useState} from 'react';
import {deriveView} from './model';
import type {DashboardData} from './types';
import {FamilyMark,PeopleToggles,SegmentedControl,Card,CardStack,PageHeader,Disclosure,PeriodSelector,StatusMessage,Takeaway,SourceLine,compareWords,DataCoverage,TotalBreakdown,BreakdownChevron,useBreakdown} from './ui/components';
import {RoiExhibit,BenchmarkSelect,type RoiProps} from './ui/roi';
import {hasFamily,viewKey,whoWords,yearColumns,type Selection} from './family-model';
import {MoneyMapCard} from './Family';
import {money,formatDate,periodWords} from './ui/format';
import {kindBreakdowns} from './overview-breakdown';
import type {Sources} from './types';
import {SinceStartCard} from './SinceStart';
import {doNothingLine,startInView,clampToStart,lastValue,oldHolds,OLD_KEY} from './since-model';
type Names={family:string;plus:string};
type Props={data:DashboardData;benchmark:string;period:string;onBenchmark(symbol:string):void;onPeriod(key:string):void;onNavigate(tab:string):void;
 /** Whose money to show (issue 332), shared with Details; only used when the page has a family block. */
 sel?:Selection;setSel?(f:(s:Selection)=>Selection):void};
/** The household's Overview swapped for the selected people's (accounts plus their homes, business and other accounts). */
function selected(data:DashboardData,sel?:Selection){
 if(!hasFamily(data)||!sel||!data.overview)return {shown:data,fv:undefined};
 const fv=data.family.views?.[viewKey(sel.on)];
 return {shown:fv?{...data,overview:{...data.overview,irr:fv.irr,value:fv.value,months:fv.months,values:fv.values,estimated:fv.estimated,benchmarks:fv.benchmarks,windows:fv.windows}}:data,fv};
}
/** The hero figures; the balance is a button that opens the accounts and assets it is made of (issue 550). */
function HeroFigures({label,sources,roi}:{label:string;sources:Sources|null;roi:RoiProps}){
 const b=useBreakdown({label,total:roi.own.value,items:sources?.parts?.map(p=>({label:p.label,value:p.value}))});
 return <RoiExhibit {...roi} own={{...roi.own,valueNode:b.enabled?b.trigger(<>{money(roi.own.value)}<BreakdownChevron/></>,'ui-breakdown-value'):undefined}} afterFigures={b.panel}/>;
}
/** "Where your money came from": each row (and the current value) opens the accounts and assets behind its figure. */
function SourcesRows({s}:{s:Sources}){
 const rows:[string,number,string,'opening'|'deposits'|'withdrawals'|'gain'][]=[['Starting balance',s.opening,'var(--k5)','opening'],['Deposits',s.deposits,'var(--accent)','deposits'],['Withdrawals',-s.withdrawals,'var(--k3)','withdrawals'],[s.gain>=0?'Investment gain':'Investment loss',s.gain,s.gain>=0?'var(--up)':'var(--down)','gain']],max=Math.max(...rows.map(([,v])=>Math.abs(v)),1);
 const items=(k:keyof Omit<Sources,'parts'>,sign=1)=>s.parts?.map(p=>({label:p.label,value:sign*p[k]}));
 return <>{rows.map(([label,value,color,k])=><TotalBreakdown key={label} label={label.toLowerCase()} total={value} items={items(k,k==='withdrawals'?-1:1)} className="ui-source-row"><span>{label}<BreakdownChevron/></span><strong className="own-value">{money(value)}</strong><span className="ui-source-track"><i style={{width:`${Math.abs(value)/max*100}%`,background:color}}/></span></TotalBreakdown>)}
  <TotalBreakdown label="current value" total={s.value} items={items('value')} className="ui-source-total"><span>Current value<BreakdownChevron/></span><span className="own-value">{money(s.value)}</span></TotalBreakdown></>;
}
export function Overview({data,benchmark,period,onBenchmark,onPeriod,sel,setSel}:Props){
 const names:Names=(data as {planNames?:Names}).planNames??{family:'',plus:''};
 const {shown,fv}=useMemo(()=>selected(data,sel),[data,sel]);
 // Since you started (issue 499): "Old Portfolio" is one more choice in the benchmark dropdown, only when the page has a start. It lives here, not in the
 // shared benchmark choice. Chosen, the view starts at the start day and the comparison is the old portfolio's line, value and yearly return.
 const since=data.since_start?.status==='ready'?data.since_start:undefined,[picked,setPicked]=useState(false),old=!!since&&picked;
 const full=useMemo(()=>deriveView(shown,benchmark,old?'inception':period),[shown,benchmark,period,old]);
 const view=useMemo(()=>old?clampToStart(full,since!):full,[full,old,since]);
 // The start-day mark is always there; the old portfolio's line only when chosen. The investments-only view is the family chart's base.
 const invested=useMemo(()=>since&&fv?deriveView(data,benchmark,old?'inception':period):view,[since,fv,data,benchmark,period,old,view]);
 const nothing=useMemo(()=>old&&!view.empty?doNothingLine(since!,view.months,view.series[0]?.values??[],{dates:invested.months,values:invested.values}):null,[old,since,view,invested]);
 const mark=since&&!view.empty&&startInView(since,view.months)?{date:since.started_on,label:'Started with UFO'}:undefined;const o=data.overview,years=fv?fv.years:o?.years;
 const fam=hasFamily(data)?data.family:undefined,who=fam&&sel&&fv?whoWords(fam,sel.on):undefined;
 const toggle=(id:string)=>setSel?.(s=>{const on={...s.on,[id]:!s.on[id]};return Object.values(on).some(Boolean)?{...s,on}:s;});
 if(!o||view.empty)return <CardStack className="overview"><PageHeader title="Overview"/><Card><StatusMessage kind="info">No accounts yet. In the UFO app, choose “Add accounts”, then refresh.</StatusMessage></Card></CardStack>;
 const span=old?'since you started':periodWords(period),against=old?since!.label:benchmark;
 const oldIrr=old?{own:since!.return_pct.actual,bench:since!.return_pct.do_nothing}:null;  // percent points: the yearly return since the start, money-weighted
 const own={value:view.value,irr:oldIrr?.own!=null?oldIrr.own/100:view.irr,basis:old||view.annualized?'/year':undefined};
 const bench=old?{value:nothing?lastValue(nothing.values):null,irr:oldIrr?.bench!=null?oldIrr.bench/100:null}:{value:view.comparison?.value,irr:view.comparison?.irr};
 const lede=compareWords(who?.subject??'Your investments are',own.irr!=null&&bench.irr!=null?own.irr-bench.irr:null,against,old||view.annualized&&period!=='1y'?`a year ${span}`:span);
 const choices={...data,benchmarks:since?[...data.benchmarks,[OLD_KEY,since.label] as [string,string]]:data.benchmarks,benchmarkHolds:since?{...data.benchmarkHolds,[OLD_KEY]:oldHolds(since)}:data.benchmarkHolds};
 return <CardStack className="overview">
 <PageHeader title="Overview"/>
 {fam&&sel&&setSel&&<>{fam.people.length>1&&<PeopleToggles people={fam.people} on={sel.on} onToggle={toggle}/>}<MoneyMapCard className="overview-map" data={fam} sel={sel} drill={kindBreakdowns(fam,sel,data.overview?.windows)}/></>}
 <Card className="overview-hero" data-tier={who?'family':undefined} data-label={`${who?.title??'Your portfolio'} vs. ${against}`}>{lede.tone!=='neutral'||view.comparison?.irr!=null&&view.irr!=null?<Takeaway tone={lede.tone}>{lede.text}</Takeaway>:null}<div className="ui-headline-controls"><h2>{who?who.title:<>{o.accounts} {o.accounts===1?'account':'accounts'}</>}</h2><BenchmarkSelect data={choices} value={old?OLD_KEY:benchmark} onChange={v=>{setPicked(v===OLD_KEY);if(v!==OLD_KEY)onBenchmark(v);}} hideLabel/></div>
 <HeroFigures label={who?.title??'your portfolio'} sources={view.sources} roi={{layout:'value',benchFocus:true,benchmark:against,own,bench,
  between:<><DataCoverage lead="Covers" precision="day" from={view.months[0]} to={view.months.at(-1)}/>{old?<SegmentedControl label="Period" options={[['since','Since you started']]} value="since" onChange={()=>{}}/>:<PeriodSelector value={period} onChange={onPeriod}/>}</>,
  chart:{label:`Portfolio and benchmark value over the selected period${mark?', with the day you started with UFO marked':''}${nothing?`, and what ${since!.label} would have been`:''}`,mark,doNothing:nothing?{label:since!.label,values:nothing.values,band:nothing.band}:undefined,resetKey:(old?'old':period)+'/'+benchmark,dates:view.months,zeroBaseline:period==='inception'||period==='all',
   ownKey:view.series[0]?.key,ownLabel:who?.title??'Your portfolio',own:view.series[0]?.values??[],estimated:view.estimated,
   benchKey:view.series[1]?.key,benchLabel:`${view.series[1]?.key} · same payments`,bench:view.series[1]?.values,columns:yearColumns(years)}}}/>
 <SourceLine>{who?'accounts, homes and the business at estimated values; ':'your account histories and statements; '} {old?`${since!.label}: your holdings on ${formatDate(since!.started_on,'day')} kept as they were`:`${benchmark} month-end prices with dividends reinvested`}. IRR {old||view.annualized?'a year':'for the period'}, same deposits and withdrawals for both.</SourceLine>
 </Card>
 {since&&<SinceStartCard since={since}/>}
 {!fam&&<Card className="overview-family-teaser" data-tier="family"><p className="ui-caption"><FamilyMark name={names.family}/> adds homes, business stakes and other households here.</p></Card>}
 {fam&&!fv&&<StatusMessage kind="missing">Homes, business and other households are not in this chart yet.</StatusMessage>}
 {view.sources&&<Card className="overview-sources" aria-labelledby="overview-sources-heading"><h2 id="overview-sources-heading">Where your money came from</h2><DataCoverage precision="day" from={view.months[0]} to={view.months.at(-1)}>{who?who.title:'Your accounts only'}, {span}</DataCoverage><SourcesRows s={view.sources}/></Card>}
 <Disclosure variant="card" title="Fine print"><p>Periods under a year are cumulative; longer ones are annualized. The benchmark gets the same opening balance and payments. Dashed purple: reconstructed history.</p>{years&&<p>By asset class: one column a year, its value on the year’s last day on the chart (today for this year){fv?', split as on the money map':''}.</p>}{since?.short_history&&since.note&&<p>{since.note}</p>}{who&&<p>With family pieces: homes, the business and other households are estimates on their own histories, so the line is dashed. Bank balances have no history, so each is held flat (0% return).</p>}{o.missing.length>0&&<StatusMessage kind="estimated">Missing history: {o.missing.join(', ')}</StatusMessage>}{!!data.pendingAccounts?.length&&<StatusMessage kind="missing">Waiting for a balance: {data.pendingAccounts.join(', ')}. Not in totals yet.</StatusMessage>}<ul>{o.statements.map(s=><li key={s.label+s.as_of}>{s.label} · {formatDate(s.as_of,'day')}</li>)}</ul>{view.comparison?.note&&<StatusMessage>{view.comparison.note}</StatusMessage>}</Disclosure>
 </CardStack>;
}
export default Overview;
