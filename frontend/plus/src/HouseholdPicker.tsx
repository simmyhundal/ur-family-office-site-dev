// The public demo's first screen (website only): pick one of the invented households, then see the demo with its data.
// The site build adds `households` to the page data (scripts/build_site_plus_demo.py) and the other households' payloads;
// `?household=<id>` picks one before the page loads it. Installed Plus never has `households`, so it never shows this.
import {useEffect,useRef,useState,type MouseEvent} from 'react';
import {Card} from './ui/components';
import {money} from './ui/format';

export type HouseholdCard={id:string;name:string;line:string;total:number;main:{name:string;value:number}};

/** Shown only on the demo's plain address: no ?household= and no deep link (#family, #whatif, #details/...). */
export const showPicker=(households:HouseholdCard[]|undefined,search:string,hash:string)=>!!households?.length&&!new URLSearchParams(search).get('household')&&!hash.replace('#','');

/** Where a card goes: the same page with ?household=<id> (the first household is the page's own data). */
export const householdHref=(id:string)=>`?household=${encodeURIComponent(id)}`;

/** Picking a household (owner, 2026-12-10): the picker fades out, the page loads that household and plays the "Welcome aboard"
 * greeting once (react_pilot.py's intro, switched on by the 'play' flag; scripts/build_site_plus_demo.py), then the demo fades in. */
export const FADE_MS=400;
const still=()=>!!window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;

export function HouseholdPicker({households}:{households:HouseholdCard[];onClose?():void}){
 const first=useRef<HTMLAnchorElement>(null);
 const [leaving,setLeaving]=useState(false);
 useEffect(()=>{first.current?.focus();},[]);
 const go=(e:MouseEvent,id:string)=>{
  if(e.metaKey||e.ctrlKey||e.shiftKey)return;
  e.preventDefault();if(leaving)return;
  const href=householdHref(id);
  if(still()){location.href=href;return;}
  try{sessionStorage.setItem('ufo-intro','play');}catch{/* no greeting, still opens */}
  setLeaving(true);setTimeout(()=>{location.href=href;},FADE_MS);
 };
 return <div className={`plus-ui ui-picker${leaving?' ui-picker-away':''}`} role="dialog" aria-modal="true" aria-labelledby="ui-picker-h">
  <div className="ui-picker-inner">
   <h2 id="ui-picker-h" className="ui-picker-h">Pick a household</h2>
   <p className="ui-caption">All invented. Same app, different families.</p>
   <div className="ui-picker-cards">
    {households.map((h,i)=><Card key={h.id} className="ui-picker-card" data-household={h.id}>
     <h3>{h.name}</h3>
     <p>{h.line}</p>
     <dl><div><dt>Total</dt><dd>{money(h.total)}</dd></div><div><dt>Biggest asset</dt><dd>{h.main.name} · {money(h.main.value)}</dd></div></dl>
     <a ref={i===0?first:undefined} className="ui-gate-go" href={householdHref(h.id)} onClick={e=>go(e,h.id)}>See {h.name.split(',')[0]}</a>
    </Card>)}
   </div>
  </div>
 </div>;
}
