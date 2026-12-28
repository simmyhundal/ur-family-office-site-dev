import {DollarPlot,Insight} from './ui/Evidence';
import {useState,type ReactNode} from 'react';
import {accountMatch,marketFor,ReviewLink,type Explore,type ReviewData} from './FamilyReview';
import {BenchmarkInfo,Info} from './ui/definitions';
import {withheldNote,returnCoverage,stoppedNote,earnings,trailsAcrossWindows,scopedRisk,type Entity,selectedStats,mixLine,BENCHMARK_MIX,type DetailsData,latestValue,type Stats} from './details-model';
import {COPY} from './copy';
import type {DashboardData} from './types';
import {CompanyStock} from './CompanyStock';
import {shareLine} from './company-stock-model';
import {RefreshBalances} from './Balances';
import {WealthReview} from './WealthReview';
import {isPublicDemo,interviewPreview} from './ui/demo';
import {freshnessFor,STALE_DAYS} from './balances-model';
import {viewKey,hasFamily,type FamilyAsset,toggleOwner,ownIds,ownOn,ownAllOn,shows,accountShown,type Selection} from './family-model';
import {FamilyMark,PeopleToggles,DataQualityBadge,Card,CardStack,CardHeader,PageHeader,SelectField,PeriodSelector,Metric,Disclosure,DataTable,DataCoverage,StatusMessage,Legend,DivergingBars,InlineBar,Takeaway,SourceLine,compareWords} from './ui/components';
import {RiskScatterChart,type ScatterPoint} from './ui/charts';
import {RoiExhibit,RoiCard,BenchmarkSelect,type RoiChart} from './ui/roi';
import {money,percent,ratio,groupedNumber,comparisonTone,formatDate,periodWords} from './ui/format';
type Props={explore?:Explore;data:DashboardData&DetailsData;benchmark:string;period:string;onBenchmark(symbol:string):void;onRefresh?():void;/** Company stock is shelved (SHOW_COMPANY_STOCK); tests pass true to keep the card working. */showCompanyStock?:boolean;onPeriod(key:string):void;onNavigate(tab:string):void;sel?:Selection;setSel?(f:(s:Selection)=>Selection):void};
/** "Nov 13", with the year only when it is not the page's own year. */
const asOfWords=(asOf:string,today:string)=>formatDate(asOf,'day').replace(asOf.slice(0,4)===today.slice(0,4)?/,? \d{4}$/:/$^/,'');
function valueChart(stats:Stats,label:string,benchmark:string):RoiChart|null{const c=stats.chart;return c?{label:`${label} value and ${benchmark} comparison over time`,dates:c.months,ownLabel:label,own:c.values,estimated:c.estimated,quality:c.estimated?undefined:'estimated',benchKey:benchmark,benchLabel:benchmark,bench:c.bench}:null;}
function RiskChart({risk,benchmark}:{risk:ReturnType<typeof scopedRisk>;benchmark:string}){
 const {accounts,portfolio,benchmark:bp,excluded,missing,note}=risk;
 const points=[...accounts,...(portfolio?[portfolio]:[]),...(bp?[bp]:[])];
 const plotted:ScatterPoint[]=accounts.map((q,i)=>({key:q.label,label:q.label,markerLabel:String(i+1),sharpe:q.sharpe,x:q.vol,y:q.ret,role:'portfolio'}));
 if(portfolio)plotted.push({key:'portfolio',label:portfolio.label,markerLabel:'P',marker:'ring',sharpe:portfolio.sharpe,x:portfolio.vol,y:portfolio.ret,role:'portfolio'});
 if(bp)plotted.push({key:'benchmark',label:benchmark,markerLabel:benchmark,sharpe:bp.sharpe,x:bp.vol,y:bp.ret,role:'benchmark'});
 const gap=portfolio?.sharpe!=null&&bp?.sharpe!=null?portfolio.sharpe-bp.sharpe:NaN;
 const lede=!Number.isFinite(gap)?null:gap===0?`Your Sharpe ratio matched ${benchmark}’s.`:
  `Your Sharpe ratio was ${Math.abs(gap)<.005?'less than 0.01':groupedNumber(Math.abs(gap),2)} ${gap>0?'higher':'lower'} than ${benchmark}’s.`;
 return <Card className="details-risk">{lede&&<Takeaway>{lede}</Takeaway>}<CardHeader title="Risk versus return"/>
 {!portfolio&&<StatusMessage kind="missing">Combined risk is unavailable for this selection.{note?` ${note}`:missing.length>0&&` Missing comparable monthly history for ${missing.join(', ')}.`}</StatusMessage>}
 {portfolio?.without&&<p className="ui-caption">{note}</p>}
 {!!accounts.length&&<><p className="ui-caption">{COPY.returns.riskBasis}</p><RiskScatterChart inspect points={plotted} label="Annual return versus volatility" xTitle="Volatility / year" yTitle={COPY.returns.riskAxis}/>
 <Legend items={[{label:'Accounts',role:'portfolio',marker:'dot'},...(portfolio?[{label:portfolio.label,role:'portfolio' as const,marker:'ring' as const}]:[]),...(bp?[{label:benchmark,role:'benchmark' as const,marker:'dot' as const}]:[])]}/>
 {lede&&portfolio&&<><h3>Portfolio Sharpe</h3><DivergingBars label="Whole portfolio Sharpe compared with the selected benchmark" rows={[{label:`${portfolio.without?portfolio.label:'Your portfolio'}${portfolio.accounts?` (${portfolio.accounts} ${portfolio.accounts===1?'account':'accounts'})`:''}`,value:portfolio.sharpe,role:'portfolio'},{label:benchmark,value:bp?.sharpe??null,role:'benchmark'}]}/></>}
 {portfolio&&!lede&&<StatusMessage kind="missing">Sharpe comparison unavailable for this period.</StatusMessage>}
 <Disclosure title="How this is measured"><DataTable label="Risk and return points"><thead><tr><th>Account</th><th>Return / year</th><th>Volatility / year</th><th>Sharpe</th></tr></thead><tbody>{points.map(q=><tr key={q.label}><th scope="row">{q.kind==='benchmark'?benchmark:q.kind==='account'?`${accounts.findIndex(a=>a.label===q.label)+1}. ${q.label}`:`P. ${q.label}`}</th><td className={q.kind==='benchmark'?'benchmark-value':'own-value'}>{percent(q.ret,true)}</td><td>{percent(q.vol)}</td><td>{ratio(q.sharpe)}</td></tr>)}</tbody></DataTable></Disclosure></>}
 {!!excluded.length&&<Disclosure title={`Data not included (${excluded.length})`}><ul>{excluded.map(q=><li key={q[0]}>{q[0]}: {q[1]}</li>)}</ul></Disclosure>}
 </Card>;
}
// A family asset (Family plan only): value is the owner's estimate; IRR and the benchmark's IRR come from the same dated money in Python.
// No monthly values, so no Sharpe and no value chart (Fine print says so). Banks show value only.
function overviewBasis(fam:import('./family-model').FamilyData|undefined,a:FamilyAsset){
 const window=fam?.views?.[a.p]?.windows.inception;
 const group=window?.by_class?.[a.kind==='business'?'biz':'re'];
 if(!group?.adjustment||(!a.rent_saved&&a.kind!=='business'))return null;
 const matches=group.parts.map((i,n)=>({part:window?.sources?.parts?.[i],rate:group.part_returns?.[n]}))
  .filter(({part})=>part&&(part.label===a.name||part.label===a.name+', equity'));
 return matches.length===1?matches[0].rate:null;
}
function AssetView({a,benchmark,benchInfo}:{a:FamilyAsset;benchmark:string;benchInfo?:ReactNode}){
 const b=a.bench?.[benchmark],since=a.since?` since ${a.since.slice(0,4)}`:'';
 const label=a.sale?COPY.sale.equity:a.kind==='bank'?'Balance':a.kind==='crypto'?'Value':a.kind==='business'?'Value · your estimate':'Equity · your estimate';
 return <><Metric label={label} value={money(a.value)}/>
 {a.sale&&<p className="ui-caption">{COPY.sale.proceeds(a.asof,a.sale)}</p>}
 {a.kind==='bank'?<p className="ui-caption">Value only: cash has no market return to compare.</p>:a.irr==null?<StatusMessage kind="missing">No purchase history yet: value only.</StatusMessage>:<>
 <RoiExhibit layout="irr" benchmark={benchmark} benchInfo={benchInfo} own={{irr:a.irr,basis:'/year',since}} bench={{irr:b?.irr}} showExcess excess={b?.excess} missing={<StatusMessage kind="missing">{b?.note??`No ${benchmark} comparison for this asset.`}</StatusMessage>}/>
 {a.rent_saved&&<p className="ui-caption">{`Counts ${a.rent_saved.estimated?'estimated rent saved':'your rent saved'}: ${money(a.rent_saved.monthly)}/month today.`}</p>}</>}</>;
}
export const assetKey=(a:FamilyAsset)=>`asset:${a.id}`;
function initialSelection(keys:string[]):string|undefined{const h=typeof location==='undefined'?'':decodeURIComponent(location.hash);const m=h.match(/^#details\/(.+)$/);return m&&keys.includes(m[1])?m[1]:undefined;}
/** Company stock (RSUs) is shelved for now (owner, 2026-12-06): the card, its model and tests stay; flip this to bring it back. */
export const SHOW_COMPANY_STOCK=false;
export function Details({data,explore,benchmark,period,onBenchmark,onPeriod,onRefresh,showCompanyStock=SHOW_COMPANY_STOCK,sel,setSel}:Props){
 // Family assets follow the people selected on Overview (issue 462): the same toggles sit above the ROI exhibit.
 const fam=hasFamily(data)?data.family:undefined;
 const stocks=showCompanyStock?(fam?.stock??[]).filter(s=>!fam||!sel||shows(fam,sel.on,s.p)):[];
 const primary=!fam||!sel||ownOn(fam,sel.on),ownAll=!fam||!sel||ownAllOn(fam,sel.on);
 const relatives=fam?.investment_accounts?.filter(e=>!sel||!!e.owner&&sel.on[e.owner])??[];
 const otherPeople=fam?.people.filter(p=>!ownIds(fam).includes(p.id)&&(!sel||sel.on[p.id]))??[];
 const missingOwners=otherPeople.filter(p=>p.accts>0&&!relatives.some(e=>e.owner===p.id)).map(p=>p.name);
 // The demo adapter supplies one combined fund history for a family member with multiple accounts.
 const grouped=new Set(relatives.filter(e=>e.kind==='group'||(e.type==='fund'&&
  otherPeople.some(p=>p.id===e.owner&&p.accts>1)&&relatives.filter(r=>r.owner===e.owner).length===1)));
 const investments=[...(data.entities??[]).filter(e=>e.kind==='account'&&(!fam||!sel||accountShown(fam,sel.on,e.label))),...relatives];
 const accounts=investments.filter(e=>!grouped.has(e)),assets=(fam?.assets??[]).filter(a=>!fam||!sel||shows(fam,sel.on,a.p));
 const toggle=(id:string)=>setSel?.(s=>toggleOwner(s,id));
 const [selected,setSelected]=useState(()=>initialSelection([...accounts.map(e=>e.label),...assets.map(assetKey)])??accounts[0]?.label??''),asset=assets.find(a=>assetKey(a)===selected)??(!accounts.length?assets[0]:undefined),entity=asset?undefined:accounts.find(e=>e.label===selected)??accounts[0];
 const source=explore&&(asset?(data as ReviewData).whatif?.assets.find(a=>a.id===asset.id):entity?accountMatch(data,entity.label):undefined);
 const market=explore&&marketFor(data,benchmark);
 const rows=investments.map(entity=>({entity,stats:entity.error||entity.history_incomplete?null:selectedStats(entity,period,benchmark,data.benchmark)}));
 const benchInfo=<BenchmarkInfo symbol={benchmark} data={data}/>;
 const shown=entity?selectedStats(entity,period,benchmark,data.benchmark):null;
 // A stock-plan account (RSUs, issue 552) says how much of the household that one company is: the same share and total as the money map, where it is counted once in Public markets.
 const held=entity?.stock&&fam?.stock?.find(x=>x.p===entity.stock!.p&&x.ticker===entity.stock!.ticker),holding=held&&fam?shareLine(fam,held,true):null;
 const ahead=rows.filter(r=>r.stats?.excess!=null&&r.stats.excess>=.0005).length,compared=rows.filter(r=>r.stats?.excess!=null).length;
 // The Excess column draws its bars on one shared scale (the separate Excess IRR chart was removed 2026-12-13).
 const excessScale=Math.max(.01,...rows.map(r=>Math.abs(r.stats?.excess??0)));
 // Freshness sits beside each account's name (a quiet caption: where the value came from and its date; a Stale tag past 35 days).
 const fresh=(label:string)=>freshnessFor(data.balances,label);
 const caption=(e:Entity,s:ReturnType<typeof selectedStats>)=>{
  const problem=e.history_incomplete?(e.too_new?'Too new to measure':'History incomplete'):e.unreconciled?'Statements don’t match the history':e.error?'History needs attention':!s?(e.no_opening?.includes(period)?COPY.returns.byHand:e.window_reasons?.[key]??'Not enough history for this period'):'';
  const f=fresh(e.label),end=s?.thru??e.as_of,start=s?.actual_start??(e.stale&&key!=='inception'?s?.open:null);
  const dates=start&&end?COPY.returns.covers(formatDate(start,'day'),formatDate(end,'day')):end&&end!==f?.asOf?COPY.returns.asOf(end):null;
  const balance=f&&(end&&end!==f.asOf?null:start?f.source:`${f.source} · as of ${asOfWords(f.asOf,f.today)}`);
  return [problem,dates,COPY.returns.opening(s?.open_source),balance].filter(Boolean).join(' · ');
 };
 const key=period==='all'?'inception':period;
 const familyScope=!!(fam&&sel);
 const windowData=familyScope?fam?.views?.[viewKey(sel!.on)]?.windows[key]:data.overview?.windows?.[key];
 const split=explore&&interviewPreview()&&fam&&sel&&windowData?.by_class;
 const earned=earnings(windowData,familyScope);
 const single=earned?.best??earned?.worst;
 const stale=investments.filter(e=>fresh(e.label)?.stale||e.stale);
 const behind=investments.filter(e=>!stale.includes(e)&&trailsAcrossWindows(e,benchmark,data.benchmark));
 return <CardStack className="details">
 <PageHeader title={explore?'Investments':'Details'}/>
 {explore?<div className="review-top">{fam&&sel&&setSel&&fam.people.length>1?<PeopleToggles people={fam.people} on={sel.on} onToggle={toggle}/>:<span/>}<PeriodSelector value={period} onChange={onPeriod}/></div>
  :fam&&sel&&setSel&&fam.people.length>1&&<PeopleToggles people={fam.people} on={sel.on} onToggle={toggle}/>}
 {!investments.length&&<Card><StatusMessage kind="info">{fam?'No investment accounts available for this selection.':'No accounts yet. In the UFO app, choose “Add accounts”, then refresh.'}</StatusMessage></Card>}
 {split&&<div className="overview wr-overview"><WealthReview key={viewKey(sel!.on)} show="returns" w={windowData!} years={[]} fam={fam}/></div>}
 <Card className="details-table">
 <CardHeader title={explore&&!split?"Investment results":"Account performance"} action={<BenchmarkSelect data={data} value={benchmark} onChange={onBenchmark}/>}/>{!explore&&<PeriodSelector value={period} onChange={onPeriod}/>}
 {!split&&<>
 {earned&&!windowData?.withheld&&<Takeaway>{`Investments ${earned.gain<0?'lost':'earned'} ${money(Math.abs(earned.gain))} after accounting for money in and out`}</Takeaway>}

 {earned?<div className="investment-report">
  <div>
   <p className="evidence-label">{COPY.returns.accounts}{windowData&&' · '+COPY.returns.asOf(windowData.end)}</p>
   <strong>{money(earned.value)}</strong>
   <p>Return · {percent(earned.irr,true)} {earned.irr!=null&&(earned.annual?'a year':'for the period')}{earned.irr!=null&&windowData&&', to '+formatDate(windowData.end,'day')}</p>
   {windowData&&stoppedNote(windowData)&&<p>{stoppedNote(windowData)}</p>}
   {returnCoverage(windowData)&&<p>{returnCoverage(windowData)}</p>}
   {windowData?.withheld&&<p>{withheldNote(windowData)}</p>}
   <p className="ui-caption">Before tax · {formatDate(earned.start)} to {formatDate(windowData?.end)}. {earned.start&&windowData&&earned.start>windowData.start&&key!=='inception'&&'Investment history is shorter than the selected period. '} {windowData?.estimated.some(Boolean)&&'Includes estimates.'}</p>
  </div>
  {windowData?.withheld?null:earned.best&&earned.worst?<DollarPlot label="Largest gains and losses" rows={[
   {name:'Gain · '+earned.best.label,value:earned.best.gain,role:'portfolio'},
   {name:'Loss · '+earned.worst.label,value:earned.worst.gain,role:'portfolio'}
  ]}/>:single&&<Metric label={`${earned.best?'Largest gain':'Largest loss'} · ${single.label}`} value={money(single.gain)}/>}
 </div>:<p className="ui-caption">Dollar earnings unavailable for this selection.</p>}
 </>}
 {behind.length>0&&<Insight><b>Behind {benchmark} over 1, 3 and 5 years</b> · {behind.map(e=>e.label).join(', ')}. These periods overlap. {stale.length>0&&<>Excluded stale accounts: {stale.map(e=>e.label).join(', ')}. </>} Compare risk and holdings below before drawing conclusions.</Insight>}
 {compared>0&&<Takeaway>{`${ahead} of ${compared} ${grouped.size?(compared===1?'investment':'investments'):compared===1?'account':'accounts'} ${compared===1||ahead===1?'is':'are'} ahead of ${benchmark} ${periodWords(period)}`}</Takeaway>}{(period==='inception'||period==='all')&&<p className="ui-caption">Each account from its own first record</p>}
 <DataTable label="Account performance"><thead><tr><th>Account</th><th>Value</th><th>IRR</th><th className="benchmark-value">{benchmark} IRR</th><th>Excess</th></tr></thead><tbody>{rows.map(({entity:e,stats:s})=><tr key={e.label}><th scope="row">{grouped.has(e)?<>{e.label}<p className="ui-caption">Group total · Individual histories unavailable</p></>:<button type="button" className="ui-account-link account-name" aria-pressed={entity===e} onClick={()=>{setSelected(e.label);document.getElementById('solo-account-analysis')?.scrollIntoView?.({behavior:explore?'auto':'smooth',block:'start'});}}>{e.label}</button>}{fresh(e.label)?.stale&&<> <DataQualityBadge>Stale</DataQualityBadge><Info title="Stale">{`A balance older than ${STALE_DAYS} days.`}</Info></>}{caption(e,s)&&<p className="ui-caption">{caption(e,s)}</p>}</th><td className="own-value">{money(s?.value??latestValue(e))}</td><td className="own-value">{percent(s?.irr,true)}</td><td className="benchmark-value">{percent(s?.bench_irr,true)}</td><td className={comparisonTone(s?.excess)}><InlineBar value={s?.excess} scale={excessScale}/></td></tr>)}</tbody></DataTable>
 {benchmark!==data.benchmark&&rows.some(r=>r.stats?.bench_irr==null)&&<StatusMessage kind="missing">Some accounts lack this comparison.</StatusMessage>}{ownAll&&data.balances&&data.balances.rows.length>0&&!isPublicDemo(data)&&<RefreshBalances data={data.balances} onRefresh={onRefresh}/>}</Card>
 <RiskChart risk={scopedRisk(data,period,benchmark,investments,primary,missingOwners)} benchmark={benchmark}/>
 {(!grouped.size||accounts.length>0||assets.length>0)&& <RoiCard id="solo-account-analysis" className="details-solo" tier={asset?'family':undefined} title={`ROI per account vs. ${benchmark}`}
  takeaway={holding?{text:holding}:shown&&entity&&!entity.history_incomplete&&!entity.error?(c=>({text:c.text,tone:c.tone}))(compareWords(entity.label+' is',shown.excess,benchmark,!shown.cum&&period!=='1y'?`a year ${periodWords(period)}`:periodWords(period))):asset&&asset.irr!=null&&asset.bench?.[benchmark]?.excess!=null?(c=>({text:c.text,tone:c.tone}))(compareWords(asset.name+(explore&&overviewBasis(fam,asset)!=null?' economic return is':' is'),asset.bench[benchmark].excess,benchmark,'a year since purchase')):null}
  picker={<>{accounts.length||assets.length?<SelectField label={assets.length?'Asset':'Account'} tone="portfolio" value={asset?assetKey(asset):entity?.label??''} onChange={setSelected} options={[...accounts.map(e=>({value:e.label,label:e.label,group:assets.length?'Investment accounts':undefined})),...assets.map(a=>({value:assetKey(a),label:a.p==='you'||!a.owner?a.name:`${a.name} · ${a.owner}`,group:'Family assets'}))]}/>:<StatusMessage kind="missing">No account has enough history yet. Add a statement in the UFO app, then refresh.</StatusMessage>}</>}
  share={entity&&shown?.chart&&!entity.history_incomplete&&!entity.error?{invented:!!(data as {demo?:string}).demo||!!fam?.invented,title:`${entity.label} vs. ${benchmark}`,dates:shown.chart.months,own:shown.chart.values,ownLabel:entity.label,ownIrr:shown.irr,basis:shown.cum?'for the period':'a year',...(shown.chart.bench?.length?{bench:shown.chart.bench,benchLabel:benchmark,benchIrr:shown.bench_irr}:{})}:null}
  more={entity&&shown&&!entity.history_incomplete&&!entity.error?<Disclosure title="More figures">{[shown.twr,shown.dd].some(v=>v!=null)&&<p>Time-weighted return {percent(shown.twr,true)} · Worst fall {percent(shown.dd)}</p>}<p>{shown.exact?'IRR from dated payments and the reported value.':'Some past values are estimated.'} {entity.stale?'Statement may be old.':''} {entity.unreconciled?'Statement values do not reconcile.':''}</p>{!!entity.flags?.length&&<ul>{entity.flags.map((f,i)=><li key={i}>{f}</li>)}</ul>}</Disclosure>:undefined}>
 {source&&market&&explore&&<ReviewLink title={'What if you changed '+source.name+'?'} action="Compare outcomes" onClick={()=>explore({id:source.id,dest:market.key})}/>}
 {entity&&!asset&&mixLine(entity.holdings?.by_class)&&<p className="ui-caption ui-mix"><span><b>{entity.label}</b> {mixLine(entity.holdings?.by_class)}</span>{BENCHMARK_MIX[benchmark]&&<span><b>{benchmark}</b> {BENCHMARK_MIX[benchmark]}</span>}</p>}
 {entity&&(entity.history_incomplete?<StatusMessage kind="estimated">Latest statement value {money(entity.statement_value)} as of {formatDate(entity.as_of,'day')}. {entity.too_new?'Too new to measure.':'Comparison waits for complete history.'}</StatusMessage>:entity.error||!shown?<StatusMessage kind="missing">{entity.window_reasons?.[key]??'Not enough history for this period.'} Latest value: {money(latestValue(entity))}.</StatusMessage>:
 <RoiExhibit layout="value" benchFocus={!explore} showLabels={!!explore} benchmark={benchmark} own={{label:entity.label,value:shown.value,irr:shown.irr,basis:shown.cum?'for this period':'/year',sharpe:shown.sharpe}} bench={{value:shown.bench_end,irr:shown.bench_irr}} between={<PeriodSelector value={period} onChange={onPeriod}/>} chart={valueChart(shown,entity.label,benchmark)}/>)}
 {asset&&<div data-tier="family">{explore&&overviewBasis(fam,asset)!=null&&<p className="ui-caption">
  Since purchase · Overview {percent(overviewBasis(fam,asset))} a year before {asset.rent_saved?'rent saved':'forgone pay'} · Economic return {percent(asset.irr)} a year including it
 </p>}<p className="ui-caption"><FamilyMark name={(data as {planNames?:{family:string}}).planNames?.family??'Family'}/> {asset.owner??''}</p><AssetView a={asset} benchmark={benchmark} benchInfo={benchInfo}/></div>}
 </RoiCard>}
 {stocks.map(s=><CompanyStock key={`${s.p}:${s.ticker}`} data={fam!} stock={s} family={(data as {planNames?:{family:string}}).planNames?.family??'Family'}/>)}
 <Disclosure title="Fine print" variant="card"><p>IRR accounts for when money went in and out. Excess IRR is the account’s return minus the benchmark’s with the same cash flows. Periods under a year are cumulative.</p><p>Estimated: short purple dashes mark estimated history, and a portfolio Sharpe built from interpolated balances can understate risk.</p><SourceLine>monthly values rebuilt from your account histories; {benchmark} month-end prices.</SourceLine>{assets.length>0&&<p>Family assets: home and business values are your estimate; crypto is valued at public prices. IRR is since purchase, from the dated money put in (down payment, mortgage payments and property tax; a rental’s net rent and a lived-in home’s rent saved count as money out; a business counts pay given up) and today’s value; {benchmark} gets the same money on the same dates. The period buttons don’t apply to them. Sharpe and value chart for homes and businesses: n/a: no market prices. Bank accounts show value only.</p>}{assets.some(a=>a.rent_saved?.estimated)&&<p>Estimated rent saved: 0.4% of the home’s value a month (about 5% a year), using the value each year. Type your own in the family file (rent_saved_monthly).</p>}</Disclosure>
 </CardStack>;
}
