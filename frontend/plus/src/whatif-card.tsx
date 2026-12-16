// Website Home, second card: the demo's What if as it opens (Looking ahead 10 years, sold for a residential investment
// property, S&P 500 alongside), for the asset the card headline's rotating word names. Drawn by the shared BandChart, with the
// demo's own headline and "ranges overlap" line from WhatIf.tsx, scaled to the card by the shared mountScaled (ui/stage.tsx).
// build.mjs writes this entry to site/js/whatif-chart.mjs; site/js/home.mjs feeds it site/data/whatif-card.json, which
// scripts/build_site_plus_demo.py --whatif-only computes with the same model (ufo.whatif_forward). Every item has the same
// three bands and 11 years, so rotating changes only the lines, figures and labels. Invented household; hypothetical.
import {mountScaled} from './ui/stage';
import {BandChart} from './ui/charts';
import {Takeaway} from './ui/components';
import type {Role} from './ui/components';
import {headline,overlaps,RES} from './WhatIf';

type Paths={lo:number[];mid:number[];hi:number[]};
type Key='keep'|'dest'|'spy';
export type CardItem={period:string;word:string;id:string;name:string;owner:string;kind:string;cash:number;bands:Record<Key,Paths>};
export type CardData={asof:string;start:number;horizon:number;labels:{dest:string;spy:string};items:CardItem[]};

export const DESIGN={w:560,h:424};
const KEYS:Key[]=['keep','dest','spy'];
const ROLE:Record<Key,Role>={keep:'portfolio',dest:'proposal',spy:'benchmark'};

/** The demo's two lines above the chart: its headline (selling for a rental property against keeping) and whether the ranges overlap. */
export function cardText(item:CardItem,d:CardData){
 const h=d.horizon,end=(k:Key)=>({lo:item.bands[k].lo[h],hi:item.bands[k].hi[h]}),endYear=Math.floor(d.start+h);
 const gap=item.bands.dest.mid[h]-item.bands.keep.mid[h];
 return {gap,endYear,title:headline(RES,item,gap,h),
  line:item.cash<=0?'Selling today would not cover the loan and tax.':overlaps(end('dest'),end('keep'))?'Middle case, all after tax. Ranges overlap: no clear winner.':'Middle case, all after tax. Ranges do not overlap.'};
}

function Card({item,d}:{item:CardItem;d:CardData}){
 const years=Array.from({length:d.horizon+1},(_,i)=>d.start+i),t=cardText(item,d);
 const label:Record<Key,string>={keep:item.name,dest:d.labels.dest,spy:d.labels.spy};
 return <div className="wxc">
  <div className="wxc-top"><span>What if · {d.horizon} years ahead</span><span>Invented household</span></div>
  <Takeaway tone={t.gap>=0?'up':'down'}>{t.title}</Takeaway>
  <p className="ui-caption">{t.line} History {item.period}.</p>
  <BandChart years={years} highlight="dest" label={`Each choice from ${Math.floor(d.start)} to ${t.endYear}`}
   marker={{year:years.at(-1)!,value:item.bands.keep.mid[d.horizon],label:'Keep: sold, after tax',role:ROLE.keep}}
   bands={KEYS.map(k=>({key:k,label:label[k],role:ROLE[k],...item.bands[k]}))}/>
 </div>;
}

let draw:((item:CardItem)=>void)|null=null;

/** Draw the first item into `box`, scaled to fit once the chart has measured itself. Resolves when visible. */
export async function mount(box:HTMLElement,item:CardItem,data:CardData):Promise<void>{
 draw=await mountScaled(box,DESIGN,'wxc-stage',(it:CardItem)=><Card item={it} d={data}/>,item);
}

/** Show another item: React updates only what changed (the bands, figures and labels). */
export function update(item:CardItem){draw?.(item);}
