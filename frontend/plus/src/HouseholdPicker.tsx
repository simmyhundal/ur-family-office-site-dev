// The public demo's first screen (website only): pick one of the invented households, then see the demo with its data.
// The site build adds `households` to the page data (scripts/build_site_plus_demo.py) and the other households' payloads;
// `?household=<id>` picks one before the page loads it. Installed Plus never has `households`, so it never shows this.
import {useEffect,useRef} from 'react';
import {Card} from './ui/components';
import {money} from './ui/format';

export type HouseholdCard={id:string;name:string;line:string;total:number;main:{name:string;value:number}};

/** Shown only on the demo's plain address: no ?household= and no deep link (#family, #whatif, #details/...). */
export const showPicker=(households:HouseholdCard[]|undefined,search:string,hash:string)=>!!households?.length&&!new URLSearchParams(search).get('household')&&!hash.replace('#','');

/** Where a card goes: the same page with ?household=<id> (the first household is the page's own data). */
export const householdHref=(id:string)=>`?household=${encodeURIComponent(id)}`;

export function HouseholdPicker({households,onClose}:{households:HouseholdCard[];onClose():void}){
 const first=useRef<HTMLAnchorElement>(null);
 useEffect(()=>{first.current?.focus();},[]);
 return <div className="plus-ui ui-picker" role="dialog" aria-modal="true" aria-labelledby="ui-picker-h">
  <div className="ui-picker-inner">
   <h2 id="ui-picker-h" className="ui-picker-h">Pick a household</h2>
   <p className="ui-caption">All invented. Same app, different families.</p>
   <div className="ui-picker-cards">
    {households.map((h,i)=><Card key={h.id} className="ui-picker-card" data-household={h.id}>
     <h3>{h.name}</h3>
     <p>{h.line}</p>
     <dl><div><dt>Total</dt><dd>{money(h.total)}</dd></div><div><dt>Biggest asset</dt><dd>{h.main.name} · {money(h.main.value)}</dd></div></dl>
     <a ref={i===0?first:undefined} className="ui-gate-go" href={householdHref(h.id)} onClick={i===0?e=>{e.preventDefault();history.replaceState(null,'',householdHref(h.id));onClose();}:undefined}>See {h.name.split(',')[0]}</a>
    </Card>)}
   </div>
  </div>
 </div>;
}
