import {useMemo} from 'react';
import {deriveView} from './model';
import type {DashboardData} from './types';
import {FamilyMark,PeopleToggles,Card,CardStack,PageHeader,Disclosure,PeriodSelector,StatusMessage,Takeaway,SourceLine,compareWords,DataCoverage} from './ui/components';
import {RoiExhibit,BenchmarkSelect} from './ui/roi';
import {hasFamily,viewKey,whoWords,type Selection} from './family-model';
import {MoneyMapCard} from './Family';
import {money,formatDate,periodWords} from './ui/format';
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
export function Overview({data,benchmark,period,onBenchmark,onPeriod,sel,setSel}:Props){
 const names:Names=(data as {planNames?:Names}).planNames??{family:'',plus:''};
 const {shown,fv}=useMemo(()=>selected(data,sel),[data,sel]);
 const view=useMemo(()=>deriveView(shown,benchmark,period),[shown,benchmark,period]);const o=data.overview;
 const fam=hasFamily(data)?data.family:undefined,who=fam&&sel&&fv?whoWords(fam,sel.on):undefined;
 const toggle=(id:string)=>setSel?.(s=>{const on={...s.on,[id]:!s.on[id]};return Object.values(on).some(Boolean)?{...s,on}:s;});
 if(!o||view.empty)return <CardStack className="overview"><PageHeader title="Overview"/><Card><StatusMessage kind="info">No accounts yet. In the UFO app, choose “Add accounts”, then refresh.</StatusMessage></Card></CardStack>;
 const span=periodWords(period);
 const lede=compareWords(who?.subject??'Your investments are',view.comparison&&view.irr!=null&&view.comparison.irr!=null?view.irr-view.comparison.irr:null,benchmark,view.annualized&&period!=='1y'?`a year ${span}`:span);
 return <CardStack className="overview">
 <PageHeader title="Overview"/>
 {fam&&sel&&setSel&&<>{fam.people.length>1&&<PeopleToggles people={fam.people} on={sel.on} onToggle={toggle}/>}<MoneyMapCard className="overview-map" data={fam} sel={sel}/></>}
 <Card className="overview-hero" data-tier={who?'family':undefined} data-label={`${who?.title??'Your portfolio'} vs. ${benchmark}`}>{lede.tone!=='neutral'||view.comparison?.irr!=null&&view.irr!=null?<Takeaway tone={lede.tone}>{lede.text}</Takeaway>:null}<div className="ui-headline-controls"><h2>{who?who.title:<>{o.accounts} {o.accounts===1?'account':'accounts'}</>}</h2><BenchmarkSelect data={data} value={benchmark} onChange={onBenchmark} hideLabel/></div>
 <RoiExhibit layout="value" benchmark={benchmark} own={{value:view.value,irr:view.irr,basis:view.annualized?'/year':undefined}} bench={{value:view.comparison?.value,irr:view.comparison?.irr}}
  between={<><DataCoverage lead="Covers" precision="day" from={view.months[0]} to={view.months.at(-1)}/><PeriodSelector value={period} onChange={onPeriod}/></>}
  chart={{label:'Portfolio and benchmark value over the selected period',resetKey:period+'/'+benchmark,dates:view.months,zeroBaseline:period==='inception'||period==='all',
   ownKey:view.series[0]?.key,ownLabel:who?.title??'Your portfolio',own:view.series[0]?.values??[],estimated:view.estimated,
   benchKey:view.series[1]?.key,benchLabel:`${view.series[1]?.key} · same payments`,bench:view.series[1]?.values}}/>
 <SourceLine>{who?'accounts, homes and the business at estimated values; ':'your account histories and statements; '} {benchmark} month-end prices with dividends reinvested. IRR {view.annualized?'a year':'for the period'}, same deposits and withdrawals for both.</SourceLine>
 </Card>
 {!fam&&<Card className="overview-family-teaser" data-tier="family"><p className="ui-caption"><FamilyMark name={names.family}/> adds homes, business stakes and other households here.</p></Card>}
 {fam&&!fv&&<StatusMessage kind="missing">Homes, business and other households are not in this chart yet.</StatusMessage>}
 {view.sources&&<Card className="overview-sources" aria-labelledby="overview-sources-heading"><h2 id="overview-sources-heading">Where your money came from</h2><DataCoverage precision="day" from={view.months[0]} to={view.months.at(-1)}>{who?who.title:'Your accounts only'}, {span}</DataCoverage>{(()=>{
 const s=view.sources!,rows:[string,number,string][]=[['Starting balance',s.opening,'var(--k5)'],['Deposits',s.deposits,'var(--accent)'],['Withdrawals',-s.withdrawals,'var(--k3)'],[s.gain>=0?'Investment gain':'Investment loss',s.gain,s.gain>=0?'var(--up)':'var(--down)']],max=Math.max(...rows.map(([,v])=>Math.abs(v)),1);
 return <>{rows.map(([label,value,color])=><div className="ui-source-row" key={label}><span>{label}</span><strong className="own-value">{money(value)}</strong><span className="ui-source-track"><i style={{width:`${Math.abs(value)/max*100}%`,background:color}}/></span></div>)}<div className="ui-source-total"><span>Current value</span><span className="own-value">{money(s.value)}</span></div></>;
 })()}</Card>}
 <Disclosure variant="card" title="Fine print"><p>Periods under a year are cumulative; longer ones are annualized. The benchmark gets the same opening balance and payments. Dashed purple: reconstructed history.</p>{who&&<p>With family pieces: homes, the business and other households are estimates on their own histories, so the line is dashed. Bank balances have no history, so each is held flat (0% return).</p>}{o.missing.length>0&&<StatusMessage kind="estimated">Missing history: {o.missing.join(', ')}</StatusMessage>}{!!data.pendingAccounts?.length&&<StatusMessage kind="missing">Waiting for a balance: {data.pendingAccounts.join(', ')}. Not in totals yet.</StatusMessage>}<ul>{o.statements.map(s=><li key={s.label+s.as_of}>{s.label} · {formatDate(s.as_of,'day')}</li>)}</ul>{view.comparison?.note&&<StatusMessage>{view.comparison.note}</StatusMessage>}</Disclosure>
 </CardStack>;
}
export default Overview;
