import {useEffect,useMemo,useState} from 'react';
import {interviewPreview} from './ui/demo';
import {ExistingBalances,Findings,WealthReview} from './WealthReview';
import {FamilyReview,type Explore} from './FamilyReview';
import {deriveView} from './model';
import type {DashboardData} from './types';
import {FamilyMark,PeopleToggles,SegmentedControl,Card,CardStack,PageHeader,Disclosure,PeriodSelector,StatusMessage,SourceLine,compareWords,DataCoverage,TotalBreakdown,BreakdownChevron,useBreakdown} from './ui/components';
import {BalanceFigure,RoiExhibit,RoiCard,BenchmarkSelect,type RoiProps} from './ui/roi';
import {useTheater,TheaterControls,type TheaterStep} from './theater';
import {selectedRisk,withheldNote,returnCoverage,type DetailsData} from './details-model';
import {familyOf,hasFamily,usdK,pubNameOf,viewKey,whoWords,yearColumns,toggleOwner,ownIds,ownAllOn,type Selection} from './family-model';
import {MoneyMapCard} from './Family';
import {money,percent,formatDate,periodWords} from './ui/format';
import {kindBreakdowns} from './overview-breakdown';
import type {Sources} from './types';
import {COPY} from './copy';
import {SinceStartCard} from './SinceStart';
import {doNothingLine,startInView,clampToStart,lastValue,oldHolds,OLD_KEY} from './since-model';
type Names={family:string;plus:string};
type Props={explore?:Explore;data:DashboardData;benchmark:string;period:string;onBenchmark(symbol:string):void;onPeriod(key:string):void;onNavigate(tab:string):void;
 /** Whose money to show (issue 332), shared with Details; only used when the page has a family block. */
 sel?:Selection;setSel?(f:(s:Selection)=>Selection):void;
 /** Offer the guided first view (issue 675): the dashboard passes true; it still shows once per browser session. */
 firstView?:boolean;
 /** Overview is the tab in front and nothing covers it (the guided view waits, and ends if it stops being so). */
 ready?:boolean};
/** "Your money earned 8.1% a year over 5 years": the takeaway while the benchmark is off (the guided view's first steps). */
export function ownWords(name:string,irr:number|null|undefined,span:string){
 if(irr==null||!Number.isFinite(irr))return `${name} ${span}`;
 return `${name} ${irr<0?'lost':'earned'} ${percent(Math.abs(irr))} ${span}`;
}
/** The household's Overview swapped for the selected people's (accounts plus their homes, business and other accounts). */
function selected(data:DashboardData,sel?:Selection){
 if(!hasFamily(data)||!sel||!data.overview)return {shown:data,fv:undefined};
 const fv=data.family.views?.[viewKey(sel.on)];
 return {shown:fv?{...data,overview:{...data.overview,irr:fv.irr,value:fv.value,months:fv.months,values:fv.values,estimated:fv.estimated,benchmarks:fv.benchmarks,windows:fv.windows}}:data,fv};
}
/** The hero figures; the balance is a button that opens the accounts and assets it is made of (issue 550). */
function HeroFigures({label,sources,roi}:{label:string;sources:Sources|null;roi:RoiProps}){
 const b=useBreakdown({label,total:roi.own.value,items:sources?.parts?.map(p=>({label:p.label,value:p.value}))});
 return <RoiExhibit {...roi} own={{...roi.own,valueNode:b.enabled?b.trigger(<>{roi.showLabels?<BalanceFigure value={roi.own.value}/>:money(roi.own.value)}<BreakdownChevron/></>,'ui-breakdown-value'):undefined}} afterFigures={b.panel}/>;
}
/** "Where your money came from": each row (and the current value) opens the accounts and assets behind its figure. */
function SourcesRows({s,withheld}:{s:Sources;/** No return is claimed for the period, so the rest is not called a gain. */withheld?:boolean}){
 const rows:[string,number,string,'opening'|'already_owned'|'deposits'|'withdrawals'|'gain'][]=[['Starting balance',s.opening,'var(--k5)','opening'],['Deposits',s.deposits,'var(--accent)','deposits'],['Withdrawals',-s.withdrawals,'var(--k3)','withdrawals'],[withheld?COPY.returns.unknownGain:s.gain>=0?'Investment gain':'Investment loss',s.gain,withheld?'var(--k3)':s.gain>=0?'var(--up)':'var(--down)','gain']];
 if(s.already_owned)rows.splice(1,0,['Already yours when added',s.already_owned,'var(--k5)','already_owned']);
 const max=Math.max(...rows.map(([,v])=>Math.abs(v)),1);
 const items=(k:keyof Omit<Sources,'parts'>,sign=1)=>s.parts?.map(p=>({label:p.label,value:sign*(p[k]??0)}));
 // The total also holds a move with only one side in the period (or two sides that differ): that stays in the line of the account
 // with the largest such move, so the gain lines still add up.
 const moved=s.parts?.reduce((n,p)=>n+(p.transfers??0),0)??0;
 const holder=s.parts?.reduce((best,p,i)=>(p.transfers??0)*moved>(s.parts![best].transfers??0)*moved?i:best,0)??0;
 const gains=()=>items('gain')?.map((x,i)=>i===holder?{...x,value:x.value+moved}:x);
 return <>{rows.map(([label,value,color,k])=><TotalBreakdown key={label} label={label.toLowerCase()} total={value} items={k==='gain'?gains():items(k,k==='withdrawals'?-1:1)} className="ui-source-row"><span>{label}<BreakdownChevron/></span><strong className="own-value">{money(value)}</strong><span className="ui-source-track"><i style={{width:`${Math.abs(value)/max*100}%`,background:color}}/></span></TotalBreakdown>)}
  <TotalBreakdown label="current value" total={s.value} items={items('value')} className="ui-source-total"><span>Current value<BreakdownChevron/></span><span className="own-value">{money(s.value)}</span></TotalBreakdown></>;
}
export function Overview({data,explore,onNavigate,benchmark,period:sharedPeriod,onBenchmark,onPeriod:setSharedPeriod,sel:sharedSel,setSel:setSharedSel,firstView=false,ready=true}:Props){
 // The guided first view (issue 675) holds its own period and people while it runs, so nothing is saved until "Done".
 const fam0=familyOf(data),others=fam0&&fam0.people.length>1?fam0.people.filter(p=>!ownIds(fam0).includes(p.id)):[];
 // Steps: your own return, relatives added, the benchmark (all over the last 12 months), then one more over the whole history.
 const has1y=!!data.overview?.windows?.['1y']&&(!fam0||Object.values(fam0.views??{}).every(v=>!!v.windows?.['1y']));
 const base:TheaterStep[]=others.length?['own','family','bench']:['own','bench'];
 const steps:TheaterStep[]=has1y?[...base,'all']:base;
 const [tPeriod,setTPeriod]=useState(sharedPeriod),[tSel,setTSel]=useState<Selection|undefined>(sharedSel);
 // Each Next changes the chart for the reader (issue 699): the last 12 months with only their own money, then relatives added, then
 // the benchmark, then the whole history. Back undoes the step. Nothing asks the reader to change anything.
 const peopleFor=(all:boolean)=>sharedSel&&fam0?{...sharedSel,on:Object.fromEntries(fam0.people.map(p=>[p.id,all||ownIds(fam0).includes(p.id)]))}:sharedSel;
 const th=useTheater({enabled:firstView,ready:ready&&!!data.overview,steps,spotId:'overview-spot',onStart:()=>{setTPeriod(has1y?'1y':'inception');setTSel(peopleFor(false));}});
 useEffect(()=>{if(th.step){setTSel(peopleFor(th.step!=='own'));setTPeriod(th.step==='all'||!has1y?'inception':'1y');}},[th.step]);// eslint-disable-line react-hooks/exhaustive-deps
 const period=th.active?tPeriod:sharedPeriod,sel=th.active?tSel??sharedSel:sharedSel;
 const onPeriod=th.active?setTPeriod:setSharedPeriod,setSel=th.active?(sharedSel&&setSharedSel?(f:(s:Selection)=>Selection)=>setTSel(s=>f(s??sharedSel)):undefined):setSharedSel;
 const finish=()=>{if(tPeriod!==sharedPeriod)setSharedPeriod(tPeriod);if(tSel&&setSharedSel)setSharedSel(()=>tSel);th.end();};
 const noBench=th.step==='own'||th.step==='family';
 const names:Names=(data as {planNames?:Names}).planNames??{family:'',plus:''};
 const {shown,fv}=useMemo(()=>selected(data,sel),[data,sel]);
 // Since you started (issue 499): "Old Portfolio" is one more choice in the benchmark dropdown, only when the page has a start. It lives here, not in the
 // shared benchmark choice. Chosen, the view starts at the start day and the comparison is the old portfolio's line, value and yearly return.
 const since=data.since_start?.status==='ready'?data.since_start:undefined,[picked,setPicked]=useState(false),old=!!since&&picked&&!th.active;
 const full=useMemo(()=>deriveView(shown,benchmark,old?'inception':period),[shown,benchmark,period,old]);
 const view=useMemo(()=>old?clampToStart(full,since!):full,[full,old,since]);
 // The start-day mark is always there; the old portfolio's line only when chosen. The investments-only view is the family chart's base.
 const invested=useMemo(()=>since&&fv?deriveView(data,benchmark,old?'inception':period):view,[since,fv,data,benchmark,period,old,view]);
 const nothing=useMemo(()=>old&&!view.empty?doNothingLine(since!,view.months,view.series[0]?.values??[],{dates:invested.months,values:invested.values}):null,[old,since,view,invested]);
 const mark=since&&!view.empty&&startInView(since,view.months)?{date:since.started_on,label:'Started with UFO'}:undefined;const o=data.overview,years=fv?fv.years:o?.years;
 const fam=familyOf(data),who=fam&&sel&&fv?whoWords(fam,sel.on):undefined;
 const toggle=(id:string)=>setSel?.(s=>toggleOwner(s,id));
 if(!o||view.empty)return <CardStack className="overview"><PageHeader title="Overview"/><Card><StatusMessage kind="info">No accounts yet. In the UFO app, choose “Add accounts”, then refresh.</StatusMessage></Card></CardStack>;
 const span=old?'since you started':th.active&&period==='1y'?'in the last 12 months':periodWords(period),against=old?since!.label:benchmark;
 const oldIrr=old?{own:since!.return_pct.actual,bench:since!.return_pct.do_nothing}:null;  // percent points: the yearly return since the start, money-weighted
 const own={value:view.value,irr:oldIrr?.own!=null?oldIrr.own/100:view.irr,basis:old||view.annualized?'/year':undefined};
 const bench=old?{value:nothing?lastValue(nothing.values):null,irr:oldIrr?.bench!=null?oldIrr.bench/100:null}:{value:view.comparison?.value,irr:view.comparison?.irr};
 const lede=compareWords(who?.subject??'Your investments are',own.irr!=null&&bench.irr!=null?own.irr-bench.irr:null,against,old||view.annualized&&period!=='1y'?`a year ${span}`:span);
 const choices={...data,benchmarks:since&&!explore?[...data.benchmarks,[OLD_KEY,since.label] as [string,string]]:data.benchmarks,benchmarkHolds:since?{...data.benchmarkHolds,[OLD_KEY]:oldHolds(since)}:data.benchmarkHolds};
 const spanWords=old||view.annualized&&period!=='1y'?`a year ${span}`:span;
 const name=(who?.subject??'Your investments are').replace(/ (is|are)$/,'');
 const takeaway=noBench?{text:ownWords(name,own.irr,spanWords)}:lede.tone!=='neutral'||view.comparison?.irr!=null&&view.irr!=null?{text:lede.text,tone:lede.tone}:null;
 // Sharpe for the same window, from Python. A real household's view carries its own (the whole line: accounts, business, bank, homes);
 // the demo's family views do not, so there it stays the accounts' (the risk chart's whole-portfolio point) and says so.
 const own_=fv?.windows?.[period==='all'?'inception':period] as {sharpe?:number|null}|undefined,wholeLine=!!own_&&'sharpe' in own_;
 const sharpe=old?null:wholeLine?own_!.sharpe??null:(fam&&sel&&!ownAllOn(fam,sel.on))?null:(p=>p&&!p.without?p.sharpe??null:null)(selectedRisk(data as DashboardData&DetailsData,period,benchmark).portfolio);
 const ownLabel=who?.title??'Your portfolio',benchValues=old?nothing?.values:view.series[1]?.values;
 const diff=own.irr!=null&&bench.irr!=null?own.irr-bench.irr:null;
 const comparison=diff==null?'Comparison unavailable':Math.abs(diff)<.0005?'even with '+against:
  percent(Math.abs(diff))+(diff>0?' ahead of ':' behind ')+against;
 const activeWindow=shown.overview?.windows?.[old||period==='all'?'inception':period];
 const exhibit=<div id="overview-spot" className="overview-spot" data-step={th.step??undefined}>
 {!explore&&fam&&sel&&setSel&&fam.people.length>1&&<PeopleToggles people={fam.people} on={sel.on} onToggle={toggle}/>}
 <RoiCard className="overview-hero" tier={who?'family':undefined} label={`${ownLabel}${noBench?'':` vs. ${against}`}`} takeaway={explore&&own.irr!=null?{text:ownWords(fv&&!old?COPY.returns.wealth:'Your investments',own.irr,spanWords)+(diff==null?'. Comparison unavailable.':', '+comparison+'.')}:takeaway} live={th.active}
  title={who?who.title:<>{o.accounts} {o.accounts===1?'account':'accounts'}</>}
  action={noBench||th.active?undefined:<BenchmarkSelect data={choices} value={old?OLD_KEY:benchmark} onChange={v=>{setPicked(v===OLD_KEY);if(v!==OLD_KEY)onBenchmark(v);}} hideLabel/>}
  guide={th.active?{controls:<TheaterControls index={th.index} count={th.count} onBack={th.back} onNext={th.next} onDone={finish} onSkip={th.end}/>}:null}
  share={explore?null:{invented:!!(data as {demo?:string}).demo||!!fam?.invented,title:`${ownLabel}${noBench?'':` vs. ${against}`}`,dates:view.months,own:view.series[0]?.values??[],ownLabel,ownIrr:own.irr,basis:own.basis==='/year'?'a year':'for the period',
   ...(noBench||!benchValues?{}:{bench:benchValues,benchLabel:against,benchIrr:bench.irr??null})}}>
 <p className="ui-caption">{COPY.returns.asOf(activeWindow?.end??view.months.at(-1)??o.as_of)} {returnCoverage(activeWindow)}</p>
 <HeroFigures key={th.step??'page'} label={who?.title??'your portfolio'} sources={view.sources} roi={{layout:'value',benchFocus:!th.active&&!explore,showLabels:!!explore,noBench,benchmark:against,own:{...own,label:explore?ownLabel:undefined,sharpe:explore?null:sharpe,sharpeBasis:fv&&!wholeLine?(fam&&fam.people.length>1?(fam.people[0].sub?`${fam.people[0].sub}’s accounts`:'your accounts'):'investment accounts'):undefined},bench,
  between:th.active?undefined:old?<SegmentedControl label="Period" options={[['since','Since you started']]} value="since" onChange={()=>{}}/>:<PeriodSelector value={period} onChange={onPeriod}/>,
  chart:{label:`${noBench?'Portfolio value':'Portfolio and benchmark value'} over the selected period${mark?', with the day you started with UFO marked':''}${nothing?`, and what ${since!.label} would have been`:''}`,mark,doNothing:nothing?{label:since!.label,values:nothing.values,band:nothing.band}:undefined,resetKey:(old?'old':period)+'/'+benchmark,dates:view.months,zeroBaseline:period==='inception'||period==='all',
   ownKey:view.series[0]?.key,ownLabel,own:view.series[0]?.values??[],estimated:view.estimated,
   benchKey:view.series[1]?.key,benchLabel:`${view.series[1]?.key} · same payments`,bench:view.series[1]?.values,columns:th.active?undefined:yearColumns(years,{pubName:pubNameOf(data as never)})}}}/>
 </RoiCard>
 <ExistingBalances sources={view.sources}/>
 </div>;
 const scope=fam&&sel?viewKey(sel.on):'accounts';
 const review=explore&&fam&&sel&&fv&&activeWindow;
 const example=!!(data as {demo?:unknown}).demo;
 return <CardStack className={review?'overview wr-overview':'overview'}>
 <PageHeader title="Overview"/>
 {review?<><div className="review-top">
  {setSel&&fam.people.length>1?<PeopleToggles people={fam.people} on={sel.on} onToggle={toggle}/>:<span className="review-kicker">{fam.people[0]?.sub||ownLabel}</span>}
  <PeriodSelector value={period} onChange={onPeriod}/>
 </div>
 <WealthReview show={interviewPreview()?'wealth':'both'} key={'wealth-'+scope} compare={()=>{
   const panel=document.getElementById('overview-spot')?.closest('details');
   if(panel){panel.open=true;panel.querySelector('summary')?.focus({preventScroll:true});panel.scrollIntoView?.({block:'start'});}
 }} w={review} years={years??[]} fam={fam}/>
 <Findings key={'findings-'+scope} data={data} sel={sel} navigate={onNavigate}/>
 <Disclosure title="What if we’d invested in an index?">{exhibit}</Disclosure>
 {since&&<Disclosure title={example?COPY.overview.sinceExample:COPY.overview.since}>{example&&<p className="ui-caption">{COPY.overview.sinceExampleNote}</p>}<SinceStartCard since={since} sampleExpanded={example}/></Disclosure>}
 <Disclosure title="Explore the family balance sheet"><MoneyMapCard className="overview-map" data={fam} sel={sel}/></Disclosure>
 </>:<>
 {explore&&<FamilyReview data={data} sel={sel} period={sharedPeriod} benchmark={benchmark} explore={explore} navigate={onNavigate}/>}
 {exhibit}
 {fam&&sel&&setSel&&<MoneyMapCard className="overview-map" data={fam} sel={sel} drill={kindBreakdowns(fam,sel,data.overview?.windows)}/>}
 {since&&<SinceStartCard since={since}/> }
 </>}
 {!fam&&<Card className="overview-family-teaser" data-tier="family"><p className="ui-caption"><FamilyMark name={names.family}/> adds homes, business stakes and other households here.</p></Card>}
 {fam&&!fv&&<StatusMessage kind="missing">Homes, business and other households are not in this chart yet.</StatusMessage>}
 {view.sources&&review&&<Disclosure title="Where your money came from"><SourcesRows s={review.current?.sources??view.sources} withheld={review.withheld}/></Disclosure>}
 {view.sources&&!review&&<Card className="overview-sources" aria-labelledby="overview-sources-heading"><h2 id="overview-sources-heading">Where your money came from</h2><DataCoverage precision="day" from={view.months[0]} to={view.months.at(-1)}>{who?who.title:'Your accounts only'}, {span}</DataCoverage>{activeWindow?.withheld&&<p>{withheldNote(activeWindow)}</p>}<SourcesRows s={view.sources} withheld={activeWindow?.withheld}/></Card>}
 <Disclosure variant="card" title="Fine print">{explore&&<><p>Historical returns are before tax unless labeled otherwise. Transfers between your own accounts net out in combined performance.</p>
  <p>Returns and net additions exclude rent saved and forgone pay. The information buttons show their economic effect. Additions include vested stock at vesting value. The largest gain or loss is measured in dollars after net additions. {COPY.overview.stockFine}</p>
  <p>The index comparison uses the same opening balance and payments for all selected assets, including home equity where applicable. Risk and housing needs can differ. The gap is the difference between the two return rates in percentage points. Results include estimates.</p></>}<p>Periods under a year are cumulative; longer ones are annualized. {!explore&&'The benchmark gets the same opening balance and payments.'} IRR {old||view.annualized?'a year':'for the period'}. Short purple dashes: estimated or reconstructed history.</p><SourceLine>{who?'accounts, homes and the business at estimated values; ':'your account histories and statements; '} {old?`${since!.label}: your holdings on ${formatDate(since!.started_on,'day')} kept as they were`:`${benchmark} month-end prices with dividends reinvested`}.</SourceLine>{sharpe!=null&&<p>Sharpe: from {wholeLine?'the line’s':'the investment accounts’'} monthly values against 3-month Treasury bills; it needs at least 12 months.{wholeLine&&' The business is drawn as straight lines between year ends, so its swings are understated and the Sharpe looks better than it would with real prices.'}</p>}{years&&<p>By asset class: one column a year, its value on the year’s last day on the chart (today for this year){fv?', split as on the money map':''}.</p>}{since?.short_history&&since.note&&<p>{since.note}</p>}{who&&<p>With family pieces: homes, the business and other households are estimates on their own histories, so the line is dashed. {fam?.invented===false?'Each bank balance, home and business counts from the first date it is known, never earlier, as money put in that day; the comparison gets the same money on the same dates.':'Bank balances have no history, so each is held flat (0% return).'}</p>}{o.missing.length>0&&<StatusMessage kind="estimated">Missing history: {o.missing.join(', ')}</StatusMessage>}{!!data.pendingAccounts?.length&&<StatusMessage kind="missing">Waiting for a balance: {data.pendingAccounts.join(', ')}. Not in totals yet.</StatusMessage>}<ul>{o.statements.map(s=><li key={s.label+s.as_of}>{s.label} · {formatDate(s.as_of,'day')}</li>)}</ul>{view.comparison?.note&&<StatusMessage>{view.comparison.note}</StatusMessage>}</Disclosure>
 </CardStack>;
}
export default Overview;
