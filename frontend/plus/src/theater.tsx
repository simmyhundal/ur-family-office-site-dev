// The guided first view (issue 675). The first time a visitor opens the Overview in a browser session, the return card is the
// only thing lit: the rest of the page and the header fade back (and are inert, so the keyboard stays on the card). Four short
// steps, each Next changing the chart for the reader: your own return over the last 12 months (no benchmark), then relatives added, then the benchmark, then the whole history. "Skip" and Esc end it
// at any step; "Done" keeps the reader's choices. Remembered per tab session (sessionStorage `ufo-theater`), like the opening
// intro (src/ufo/performance/react_pilot.py), and it waits until that intro has gone. Reduced motion: the same steps, no animation.
import {useCallback,useEffect,useRef,useState} from 'react';

export type TheaterStep='own'|'family'|'bench'|'all';
export const THEATER_KEY='ufo-theater';
const seen=()=>{try{return sessionStorage.getItem(THEATER_KEY)==='1';}catch{return true;}};
const remember=()=>{try{sessionStorage.setItem(THEATER_KEY,'1');}catch{/* private mode: show once per page load */}};
/** The opening intro is still covering the page: html.ufo-boot until UFOIntro.done, then html.ufo-intro while its overlay fades out. */
const booting=()=>{if(typeof document==='undefined')return false;const c=document.documentElement.classList;return c.contains('ufo-boot')||c.contains('ufo-intro');};

/** Fades and disables everything on the page except `spot` and its ancestors: each sibling along the way up to <body> gets
 * `inert` and `data-theater-dim`. Elements that were already inert are left alone. Returns the undo. */
export function isolate(spot:Element):()=>void{
 const changed:Element[]=[];
 for(let el:Element|null=spot;el&&el.parentElement&&el!==document.body;el=el.parentElement){
  for(const sib of Array.from(el.parentElement.children)){
   if(sib===el||sib.hasAttribute('inert')||/^(SCRIPT|STYLE|TEMPLATE)$/.test(sib.tagName))continue;
   sib.setAttribute('inert','');sib.setAttribute('data-theater-dim','');changed.push(sib);
  }
 }
 document.documentElement.classList.add('ufo-theater');
 return()=>{for(const el of changed){el.removeAttribute('inert');el.removeAttribute('data-theater-dim');}document.documentElement.classList.remove('ufo-theater');};
}

/** The guided view's state. `enabled`: this page offers it (the dashboard, not tests); `ready`: Overview is the tab in front and
 * nothing else (the household picker) covers it. `steps` drops 'family' when there is no one else to add. */
export function useTheater({enabled,ready,steps,spotId,onStart}:{enabled:boolean;ready:boolean;steps:TheaterStep[];spotId:string;
 /** Called in the same update that starts it (the caller sets its own period and people then, so nothing flashes). */
 onStart?():void}){
 const start=useRef(onStart);start.current=onStart;
 const [index,setIndex]=useState<number|null>(null);
 const undo=useRef<(()=>void)|null>(null);
 // Start once: after the intro has gone and when the Overview is in front.
 useEffect(()=>{
  if(!enabled||!ready||index!=null||seen())return;
  let cancelled=false;
  const go=()=>{if(cancelled||seen())return;remember();start.current?.();setIndex(0);};
  if(!booting()){go();return()=>{cancelled=true;};}
  const mo=new MutationObserver(()=>{if(!booting()){mo.disconnect();go();}});
  mo.observe(document.documentElement,{attributes:true,attributeFilter:['class']});
  return()=>{cancelled=true;mo.disconnect();};
 },[enabled,ready,index]);
 const active=index!=null;
 // Light the card; fade and disable the rest; bring the card into view and put focus on it.
 useEffect(()=>{
  if(!active)return;
  const spot=document.getElementById(spotId);if(!spot)return;
  undo.current=isolate(spot);
  const card=spot.querySelector<HTMLElement>('.ui-roi-card');
  // The spot becomes a fixed layer between the header and (on phones) the bottom tab bar, so the whole step fits one screen
  // with Next and Skip in view (issue 699); the page itself does not scroll meanwhile (CSS: html.ufo-theater).
  const root=document.documentElement,fit=()=>{
   const head=document.querySelector('header.top,#top')?.getBoundingClientRect(),tabs=document.getElementById('tabs')?.getBoundingClientRect();
   const h=window.innerHeight||0;
   root.style.setProperty('--ufo-theater-top',`${Math.max(0,Math.round(head?.bottom??0))}px`);
   root.style.setProperty('--ufo-theater-bottom',`${tabs&&tabs.height&&tabs.top>h/2?Math.max(0,Math.round(h-tabs.top)):0}px`);};
  fit();window.addEventListener('resize',fit);
  if(card){card.tabIndex=-1;card.focus({preventScroll:true});}
  // On the way out, keep the keyboard on the card rather than dropping it to the page.
  return()=>{window.removeEventListener('resize',fit);root.style.removeProperty('--ufo-theater-top');root.style.removeProperty('--ufo-theater-bottom');
   undo.current?.();undo.current=null;if(card?.isConnected)card.focus({preventScroll:true});};
 },[active,spotId]);
 const end=useCallback(()=>setIndex(null),[]);
 // Esc ends it from anywhere; leaving the Overview ends it too.
 useEffect(()=>{if(!active)return;const key=(e:KeyboardEvent)=>{if(e.key==='Escape')end();};document.addEventListener('keydown',key);return()=>document.removeEventListener('keydown',key);},[active,end]);
 useEffect(()=>{if(active&&!ready)end();},[active,ready,end]);
 const i=index==null?null:Math.min(index,steps.length-1);
 return {active,step:i==null?null:steps[i],index:i??0,count:steps.length,
  next:()=>setIndex(n=>n==null?n:Math.min(steps.length-1,n+1)),back:()=>setIndex(n=>n==null?n:Math.max(0,n-1)),end};
}

/** The guided view's controls in the card's footer: where you are, Back, Next (Done on the last step) and Skip. */
export function TheaterControls({index,count,onBack,onNext,onDone,onSkip}:{index:number;count:number;onBack():void;onNext():void;onDone():void;onSkip():void}){
 const last=index===count-1;
 return <div className="ui-theater-controls">
  <span className="ui-theater-steps" aria-label={`Step ${index+1} of ${count}`}>{Array.from({length:count},(_,k)=><i key={k} data-on={k<=index||undefined}/>)}</span>
  <span className="ui-theater-buttons">
   <button type="button" className="ui-share-quiet" onClick={onSkip}>Skip</button>
   {index>0&&<button type="button" className="ui-share-quiet" onClick={onBack}>Back</button>}
   <button type="button" className="ui-share-primary" onClick={last?onDone:onNext}>{last?'Done':'Next'}</button>
  </span>
 </div>;
}
