import {useId} from 'react';
import {Info} from './ui/definitions';
import type {SinceStart} from './types';
import {Card,Metric,Disclosure,DataTable,StatusMessage} from './ui/components';
import {formatDate,percentPoints} from './ui/format';
import {sinceWords,holdingWords,gapSeries,oldHolds} from './since-model';
import {TimeSeriesChart} from './ui/charts';

/** Overview's "Since you started" tile (issue 499): the yearly gap against the old portfolio (`since.label`) and its range, then volatility, in percent
 * and no dollar headline. It always shows its number and range; a short history is said once in the page's Fine print. A short
 * disclosure holds worst drop, largest holding and the engine's notes. The page's one footer line says "Information, not advice."
 * (a second copy inside a tab fails tests/public-household.test.ts), so it is not repeated here. */
export function SinceStartCard({since,sampleExpanded=false}:{since:SinceStart;sampleExpanded?:boolean}){
 const id=useId(),w=sinceWords(since),k=since.risk_pct,r=since.return_pct,gap=gapSeries(since);
 const notes=since.notes.filter(n=>n!==since.note);
 const details=<div className="ui-since-details">
    {gap.dates.length>1&&<TimeSeriesChart kind="points" label={`You minus ${since.label} since ${formatDate(since.started_on,'day')}, in percentage points`} resetKey="gap" dates={gap.dates} series={[{key:'gap',label:`You vs ${since.label} (percentage points)`,role:'portfolio',values:gap.values}]}/>}
    {k&&<DataTable label={`Since you started: you now and ${since.label}`}><thead><tr><th scope="col"><span className="ui-sr">Measure</span></th><th scope="col">You now</th><th scope="col">{since.label}</th></tr></thead><tbody>
     <tr><th scope="row">Volatility</th><td>{percentPoints(k.actual.volatility_pct)}</td><td>{percentPoints(k.do_nothing.volatility_pct)}</td></tr>
     <tr><th scope="row">Worst drop</th><td>{percentPoints(k.actual.worst_drop_pct)}</td><td>{percentPoints(k.do_nothing.worst_drop_pct)}</td></tr>
     <tr><th scope="row">Largest holding</th><td>{holdingWords(k.actual.largest_holding)}</td><td>{holdingWords(k.do_nothing.largest_holding)}</td></tr></tbody></DataTable>}
    <p>{since.label}: {oldHolds(since).charAt(0).toLowerCase()+oldHolds(since).slice(1)}</p>
    {!sampleExpanded&&notes.length>0&&<ul>{notes.map(n=><li key={n}>{n}</li>)}</ul>}
   </div>;
 return <Card className="overview-since" aria-labelledby={id}>
  <h2 id={id}>{w.title} {sampleExpanded&&<Info title="the sample portfolio">{['This example uses a different portfolio from the selected household.',...notes.filter(n=>!n.startsWith('Invented for the demo'))].join(' ')}</Info>}</h2>
  <Metric label="Yearly gap" hideLabel value={w.gap} basis={w.basis}/>
  {(w.range||w.volatility)&&<p className="ui-caption">{[w.range,w.volatility].filter(Boolean).join(' · ')}</p>}
  {r.gap_pp==null&&<StatusMessage kind="missing">Not enough price history yet to compare yearly returns.</StatusMessage>}
  {sampleExpanded?details:<Disclosure title="Since you started: details">{details}</Disclosure>}
 </Card>;
}
