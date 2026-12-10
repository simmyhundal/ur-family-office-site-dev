// One shared "ROI vs the benchmark" exhibit: Overview's Exhibit 1 and Details' Exhibit 4 ("ROI per account vs. <benchmark>").
// The figures pair (value layout: balance with its IRR, as Overview; irr layout: IRR beside the benchmark's IRR, as Details),
// an optional excess line and an optional value chart of the holding against the benchmark with the same payments.
// Props choose the elements; callers supply data and slots. Information, not investment advice.
import {useState,type ReactNode} from 'react';
import {MetricPair,ComparisonSummary,StatusMessage,SelectField,tupleOptions} from './components';
import {TimeSeriesChart,type ChartColumn,type ChartMark} from './charts';
import {money,percent} from './format';
import {IrrInfo,BenchmarkInfo} from './definitions';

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
  valueNode?:ReactNode};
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
 benchFocus?:boolean;
};
/** The benchmark picker with an (i) beside it saying what the chosen fund holds (Overview and Details share it). */
export function BenchmarkSelect({data,value,onChange,hideLabel}:{data:{benchmarks:[string,string][];benchmarkHolds?:Record<string,string>};value:string;onChange(symbol:string):void;hideLabel?:boolean}){
 return <span className="ui-benchmark-pick"><SelectField label="Benchmark" tone="benchmark" hideLabel={hideLabel} value={value} options={tupleOptions(data.benchmarks)} onChange={onChange}/><BenchmarkInfo symbol={value} data={data}/></span>;
}
export function RoiExhibit({benchmark,benchInfo,own,bench,layout,excess,showExcess=false,missing,between,afterFigures,chart,benchFocus=false}:RoiProps){
 const [hover,setHover]=useState(false),[pinned,setPinned]=useState(false),engaged=hover||pinned;
 const focus=benchFocus?{engaged,pinned,onHover:setHover,onPin:setPinned}:undefined;
 const unit=own.basis==='/year'?'a year':'for the period';
 const pair=layout==='value'
  ?<MetricPair left={{label:own.label??'Your investments',hideLabel:true,value:own.valueNode??money(own.value),detail:<span className="portfolio-irr" aria-label={`${own.basis==='/year'?'Annual':'Period'} IRR ${percent(own.irr,true)}`}>{percent(own.irr,true)} <small className="ui-metric-basis">IRR {unit}</small><IrrInfo/></span>}} right={{label:benchmark,hideLabel:true,tone:'benchmark',value:money(bench.value),detail:<span aria-label={`${own.basis==='/year'?'Annual':'Period'} IRR ${percent(bench.irr,true)}`}>{percent(bench.irr,true)} <small className="ui-metric-basis">IRR {unit}</small></span>}}/>
  :<MetricPair left={{label:<>IRR<IrrInfo/>{own.since??''}</>,value:percent(own.irr,true),basis:own.basis}} right={{label:<>{benchmark}{benchInfo} IRR{own.since??''}</>,tone:'benchmark',value:percent(bench.irr,true),basis:own.basis}}/>;
 return <div className="ui-roi" data-bench={focus&&!engaged?'quiet':undefined}>{pair}{afterFigures}
  {showExcess&&(excess!=null||missing===undefined?<ComparisonSummary difference={excess}>Excess {percent(excess,true)}</ComparisonSummary>:missing??null)}
  {between}
  {chart===undefined?null:chart?<TimeSeriesChart label={chart.label} resetKey={chart.resetKey} dates={chart.dates} zeroBaseline={chart.zeroBaseline} columns={chart.columns} benchFocus={focus} mark={chart.mark}
   series={[{key:chart.ownKey??chart.ownLabel,label:chart.ownLabel,role:'portfolio' as const,values:chart.own,estimated:chart.estimated,quality:chart.quality},...(chart.bench?[{key:chart.benchKey??chart.benchLabel,label:chart.benchLabel,role:'benchmark' as const,values:chart.bench}]:[]),...(chart.doNothing?[{key:'do-nothing',label:chart.doNothing.label,role:'nothing' as const,values:chart.doNothing.values,band:chart.doNothing.band}]:[])]}/>
   :<StatusMessage kind="missing">Value history is unavailable for this period.</StatusMessage>}</div>;
}
