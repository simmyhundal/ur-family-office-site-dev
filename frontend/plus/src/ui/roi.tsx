// One shared "ROI vs the benchmark" exhibit: Overview's Exhibit 1 and Details' Exhibit 4 ("ROI per account vs. <benchmark>").
// The figures pair (value layout: balance with its IRR, as Overview; irr layout: IRR beside the benchmark's IRR, as Details),
// an optional excess line and an optional value chart of the holding against the benchmark with the same payments.
// Props choose the elements; callers supply data and slots. Information, not investment advice.
import type {ReactNode} from 'react';
import {MetricPair,ComparisonSummary,StatusMessage} from './components';
import {TimeSeriesChart} from './charts';
import {money,percent} from './format';
import {IRR} from './definitions';

export type RoiChart={dates:string[];own:(number|null)[];bench?:(number|null)[];ownLabel:string;benchLabel:string;ownKey?:string;benchKey?:string;label:string;estimated?:boolean[];quality?:'estimated';resetKey?:string;zeroBaseline?:boolean};
export type RoiProps={
 benchmark:string;
 own:{irr:number|null|undefined;value?:number|null;basis?:string;label?:string;since?:string};
 bench:{irr:number|null|undefined;value?:number|null};
 /** 'value': balance with IRR beneath, labels hidden (Overview). 'irr': IRR beside the benchmark's IRR (Details). */
 layout:'value'|'irr';
 /** Show "Excess ±x%"; a missing comparison shows `missing` instead. */
 excess?:number|null;showExcess?:boolean;missing?:ReactNode;
 /** Between the figures and the chart (Overview's period buttons). */
 between?:ReactNode;
 /** The value chart; undefined = no chart element at all, null = chart wanted but unavailable. */
 chart?:RoiChart|null;
};
export function RoiExhibit({benchmark,own,bench,layout,excess,showExcess=false,missing,between,chart}:RoiProps){
 const pair=layout==='value'
  ?<MetricPair left={{label:own.label??'Your investments',hideLabel:true,value:money(own.value),detail:<span className="portfolio-irr" aria-label={`${own.basis==='/year'?'Annual':'Period'} IRR ${percent(own.irr,true)}`}>{<IRR>{percent(own.irr,true)}</IRR>}</span>}} right={{label:benchmark,hideLabel:true,tone:'benchmark',value:money(bench.value),detail:<span aria-label={`${own.basis==='/year'?'Annual':'Period'} IRR ${percent(bench.irr,true)}`}>{<IRR>{percent(bench.irr,true)}</IRR>}</span>}}/>
  :<MetricPair left={{label:<><IRR/>{own.since??''}</>,value:percent(own.irr,true),basis:own.basis}} right={{label:<>{benchmark} <IRR/>{own.since??''}</>,tone:'benchmark',value:percent(bench.irr,true),basis:own.basis}}/>;
 return <>{pair}
  {showExcess&&(excess!=null||missing===undefined?<ComparisonSummary difference={excess}>Excess {percent(excess,true)}</ComparisonSummary>:missing??null)}
  {between}
  {chart===undefined?null:chart?<TimeSeriesChart label={chart.label} resetKey={chart.resetKey} dates={chart.dates} zeroBaseline={chart.zeroBaseline}
   series={[{key:chart.ownKey??chart.ownLabel,label:chart.ownLabel,role:'portfolio' as const,values:chart.own,estimated:chart.estimated,quality:chart.quality},...(chart.bench?[{key:chart.benchKey??chart.benchLabel,label:chart.benchLabel,role:'benchmark' as const,values:chart.bench}]:[])]}/>
   :<StatusMessage kind="missing">Value history is unavailable for this period.</StatusMessage>}</>;
}
