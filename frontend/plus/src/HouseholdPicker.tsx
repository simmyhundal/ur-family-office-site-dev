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

/** The picker fades into the demo (owner, 2026-12-10): 3 seconds over the first household, which is already drawn underneath;
 * for another household it fades for half that, then the page loads it and the demo fades in (scripts/build_site_plus_demo.py). */
export const FADE_MS=3000;
const still=()=>!!window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;

export function HouseholdPicker({households,onClose}:{households:HouseholdCard[];onClose():void}){
 const first=useRef<HTMLAnchorElement>(null);
 const [leaving,setLeaving]=useState<'here'|'away'|null>(null);
 useEffect(()=>{first.current?.focus();},[]);
 const go=(e:MouseEvent,id:string,i:number)=>{
  if(e.metaKey||e.ctrlKey||e.shiftKey)return;
  e.preventDefault();if(leaving)return;
  const href=householdHref(id),quick=still();
  if(i===0){history.replaceState(null,'',href);if(quick){onClose();return;}setLeaving('here');setTimeout(onClose,FADE_MS);}
  else{if(quick){location.href=href;return;}setLeaving('away');setTimeout(()=>{location.href=href;},FADE_MS/2);}
 };
 return <div className={`plus-ui ui-picker${leaving?` ui-picker-${leaving}`:''}`} role="dialog" aria-modal="true" aria-labelledby="ui-picker-h">
  <div className="ui-picker-inner">
   <h2 id="ui-picker-h" className="ui-picker-h">Pick a household</h2>
   <p className="ui-caption">All invented. Same app, different families.</p>
   <div className="ui-picker-cards">
    {households.map((h,i)=><Card key={h.id} className="ui-picker-card" data-household={h.id}>
     <h3>{h.name}</h3>
     <p>{h.line}</p>
     <dl><div><dt>Total</dt><dd>{money(h.total)}</dd></div><div><dt>Biggest asset</dt><dd>{h.main.name} · {money(h.main.value)}</dd></div></dl>
     <a ref={i===0?first:undefined} className="ui-gate-go" href={householdHref(h.id)} onClick={e=>go(e,h.id,i)}>See {h.name.split(',')[0]}</a>
    </Card>)}
   </div>
  </div>
 </div>;
}
