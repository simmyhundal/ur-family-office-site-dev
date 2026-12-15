// One shared "ROI vs the benchmark" exhibit: Overview's Exhibit 1 and Details' Exhibit 4 ("ROI per account vs. <benchmark>").
// The figures pair (value layout: balance with its IRR, as Overview; irr layout: IRR beside the benchmark's IRR, as Details),
// an optional excess line and an optional value chart of the holding against the benchmark with the same payments.
// Props choose the elements; callers supply data and slots. `RoiCard` is the one card around it (issue 680): Overview's return card
// and Details' "ROI per account" look the same. Information, not investment advice.
import {useState,type ReactNode} from 'react';
import {Card,Metric,MetricPair,ComparisonSummary,StatusMessage,SelectField,Takeaway,tupleOptions} from './components';
import {ShareAction,type ShareSpec} from './share';
import {TimeSeriesChart,type ChartColumn,type ChartMark} from './charts';
import {money,percent,ratio} from './format';
import {isPublicDemo} from './demo';
import {IrrInfo,BenchmarkInfo,Info} from './definitions';

export type RoiChart={dates:string[];own:(number|null)[];bench?:(number|null)[];ownLabel:string;benchLabel:string;ownKey?:string;benchKey?:string;label:string;estimated?:boolean[];quality?:'estimated';resetKey?:string;zeroBaseline?:boolean;
 /** Yearly columns by asset class behind the line, with a toggle (TimeSeriesChart `columns`); absent = no toggle. */
 columns?:ChartColumn[];
 /** The same holding left as it was (role `nothing`: neutral ink, dashed), with an optional faint range; drawn only when given (Overview's "Compare with Old Portfolio"). */
 doNothing?:{label:string;values:(number|null)[];band?:{lo:(number|null)[];hi:(number|null)[]}};
 /** A thin vertical mark on a date ("Started with UFO"). */
 mark?:ChartMark};
export type RoiProps={
 benchmark:string;
 own:{irr:number|null|undefined;value?:number|null;basis?:string;label?:string;since?:string;
  /** The balance as a ReactNode in place of the plain figure (Overview: a button that opens what the balance is made of, issue 550). 'value' layout only. */
  valueNode?:ReactNode;
  /** Sharpe ratio for the same window, from Python ('value' layout: beside the IRR); null or absent: not shown. `sharpeBasis` says what it covers when that differs from the balance. */
  sharpe?:number|null;sharpeBasis?:string};
 bench:{irr:number|null|undefined;value?:number|null};
 /** 'value': balance with IRR beneath, labels hidden (Overview). 'irr': IRR beside the benchmark's IRR (Details). */
 layout:'value'|'irr';
 /** Next to the benchmark's name in the figures (what the fund holds); the caller builds it from the page data. */
 benchInfo?:ReactNode;
 /** Show "Excess ±x%"; a missing comparison shows `missing` instead. */
 excess?:number|null;showExcess?:boolean;missing?:ReactNode;
 /** Between the figures and the chart (Overview's period buttons). */
 between?:ReactNode;
 /** Directly under the figures (the panel a `valueNode` button opens). */
 afterFigures?:ReactNode;
 /** The value chart; undefined = no chart element at all, null = chart wanted but unavailable. */
 chart?:RoiChart|null;
 /** A quieter benchmark: its figures and line are faded until the reader hovers its line or legend, or ticks its legend
  * checkbox (Overview). Off: the benchmark is as prominent as before (Details). */
 benchFocus?:boolean;showLabels?:boolean;
 /** Your own return only: no benchmark figure and no benchmark line (the first step of Overview's guided first view). */
 noBench?:boolean;
};
export const SHARPE_DEF='Return above cash per unit of ups and downs, from monthly values. Higher is better; needs 12 months.';
/** The benchmark picker with an (i) beside it saying what the chosen fund holds (Overview and Details share it). */
/** Funds the public demo leaves out of the benchmark list (owner, 2026-12-13); the demo is marked by `demo` or `households` in the page data (ui/demo.ts). A hidden fund stays listed while it is the selected one. */
export const DEMO_HIDDEN_BENCHMARKS=['BND'];
export const benchmarkChoices=(data:{benchmarks:[string,string][]},value:string)=>isPublicDemo(data)?data.benchmarks.filter(([s])=>s===value||!DEMO_HIDDEN_BENCHMARKS.includes(s)):data.benchmarks;
export function BenchmarkSelect({data,value,onChange,hideLabel}:{data:{benchmarks:[string,string][];benchmarkHolds?:Record<string,string>};value:string;onChange(symbol:string):void;hideLabel?:boolean}){
 return <span className="ui-benchmark-pick"><SelectField label="Benchmark" tone="benchmark" hideLabel={hideLabel} value={value} options={tupleOptions(benchmarkChoices(data,value))} onChange={onChange}/><BenchmarkInfo symbol={value} data={data}/></span>;
}
export function BalanceFigure({value}:{value?:number|null}){
 const full=money(value);
 if(value==null||!Number.isFinite(value)||Math.abs(value)<10000)return <>{full}</>;
 const compact=new Intl.NumberFormat('en-US',{style:'currency',currency:'USD',notation:'compact',maximumFractionDigits:2}).format(value);
 return <><span className="balance-full">{full}</span><span className="balance-short" aria-label={full} title={full}>{compact}</span></>;
}
export function RoiExhibit({benchmark,benchInfo,own,bench,layout,excess,showExcess=false,missing,between,afterFigures,chart,benchFocus=false,showLabels=false,noBench=false}:RoiProps){
 const [hover,setHover]=useState(false),[pinned,setPinned]=useState(false),engaged=hover||pinned;
 const focus=benchFocus?{engaged,pinned,onHover:setHover,onPin:setPinned}:undefined;
 const pair=layout==='value'
  ?(()=>{const left={label:own.label??'Your investments',hideLabel:!showLabels,value:own.valueNode??(showLabels?<BalanceFigure value={own.value}/>:money(own.value)),detail:<><span className="portfolio-irr" aria-label={`${own.basis==='/year'?'Annual':'Period'} IRR ${percent(own.irr,true)}`}>{percent(own.irr,true)}<IrrInfo/></span>{own.sharpe!=null&&<span className="ui-roi-sharpe" aria-label={`Sharpe ratio ${ratio(own.sharpe)}${own.sharpeBasis?', '+own.sharpeBasis:''}`}>{ratio(own.sharpe)} <small className="ui-metric-basis">Sharpe{own.sharpeBasis?` · ${own.sharpeBasis}`:''}</small><Info title="Sharpe ratio">{SHARPE_DEF}</Info></span>}</>};
    return noBench?<div className="ui-metric-pair" data-solo=""><Metric {...left}/></div>:<MetricPair left={left} right={{label:showLabels?'If invested in '+benchmark:benchmark,hideLabel:!showLabels,tone:'benchmark',value:showLabels?<BalanceFigure value={bench.value}/>:money(bench.value),detail:<span aria-label={`${own.basis==='/year'?'Annual':'Period'} IRR ${percent(bench.irr,true)}`}>{percent(bench.irr,true)}</span>}}/>;})()
  :<MetricPair left={{label:<>IRR<IrrInfo/>{own.since??''}</>,value:percent(own.irr,true),basis:own.basis}} right={{label:<>{benchmark}{benchInfo} IRR{own.since??''}</>,tone:'benchmark',value:percent(bench.irr,true),basis:own.basis}}/>;
 return <div className="ui-roi" data-bench={focus&&!engaged?'quiet':undefined}>{pair}{afterFigures}
  {showExcess&&(excess!=null||missing===undefined?<ComparisonSummary difference={excess}>Excess {percent(excess,true)}</ComparisonSummary>:missing??null)}
  {between}
  {chart===undefined?null:chart?<TimeSeriesChart label={chart.label} resetKey={chart.resetKey} dates={chart.dates} zeroBaseline={chart.zeroBaseline} columns={chart.columns} benchFocus={focus} mark={chart.mark}
   series={[{key:chart.ownKey??chart.ownLabel,label:chart.ownLabel,role:'portfolio' as const,values:chart.own,estimated:chart.estimated,quality:chart.quality},...(chart.bench&&!noBench?[{key:chart.benchKey??chart.benchLabel,label:chart.benchLabel,role:'benchmark' as const,values:chart.bench}]:[]),...(chart.doNothing?[{key:'do-nothing',label:chart.doNothing.label,role:'nothing' as const,values:chart.doNothing.values,band:chart.doNothing.band}]:[])]}/>
   :<StatusMessage kind="missing">Value history is unavailable for this period.</StatusMessage>}</div>;
}

/** The one ROI card (issue 680): takeaway headline, a small title with an optional action on its right (the benchmark picker), an
 * optional picker slot (an account select), the exhibit, then a quiet footer with Share. `guide` is the guided first view's controls
 * (in the footer, in place of Share); while guided the card is only the headline, the figures and the chart: no label, no title row
 * unless it holds an action, no extra line (issue 699). `more` is fine print that belongs to this card only. */
export function RoiCard({id,className='',label,tier,takeaway,title,action,picker,children,share,more,guide,live}:{id?:string;className?:string;label?:string;tier?:'family';
 takeaway?:{text:ReactNode;tone?:string}|null;title:ReactNode;action?:ReactNode;picker?:ReactNode;children:ReactNode;share?:ShareSpec|null;more?:ReactNode;
 guide?:{controls:ReactNode}|null;
 /** Announce the headline as it changes (the guided first view). */
 live?:boolean}){
 return <Card id={id} className={`ui-roi-card ${className}`} data-tier={tier} data-label={guide?undefined:label} data-guided={guide?'':undefined}>
  {takeaway&&<div className="ui-roi-takeaway" aria-live={live?'polite':undefined}><Takeaway tone={takeaway.tone}>{takeaway.text}</Takeaway></div>}
  {guide?action&&<div className="ui-headline-controls ui-roi-head">{action}</div>:<div className="ui-headline-controls ui-roi-head"><h2>{title}</h2>{action}</div>}
  {picker}
  {children}
  {(guide||share)&&<div className="ui-roi-foot">{guide?guide.controls:share&&<ShareAction spec={share}/>}</div>}
  {more}
 </Card>;
}
