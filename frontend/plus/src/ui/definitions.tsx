import {useEffect,useLayoutEffect,useRef,useState,type ReactNode} from 'react';
// Hover (or tap) definitions: one tooltip for a whole tab (Tax, Family). Terms carry data-def="key". `Info` and `Term`
// carry their own words (computed text, such as a stress cell's rates) and are shown by the one app-wide `inline` instance.
export const IRR_DEF:[string,string]=['IRR (internal rate of return)','The yearly return that accounts for when money went in and out.'];
const own=(title:string,body:string)=>({'data-def':'inline','data-def-title':title,'data-def-body':body,'aria-description':body});
/** An (i) button: tap or hover for where a figure comes from. The glyph is CSS, so it adds no text to labels. */
export function Info({title,children}:{title:string;children:string}){return <button type="button" className="ui-info" aria-label={`About ${title}`} {...own(title,children)}/>;}
/** A figure or word with a dotted underline that explains itself. */
export function Term({title,body,children}:{title:string;body:string;children:ReactNode}){return <span className="ui-term" tabIndex={0} {...own(title,body)}>{children}</span>;}
export const IRR=({children='IRR'}:{children?:ReactNode})=><Term title={IRR_DEF[0]} body={IRR_DEF[1]}>{children}</Term>;
export function useDefinitions(DEFS:Record<string,[string,string]>,inline=false){
 const opened=useRef(0);
 const [tip,setTip]=useState<{k:string;x:number;y:number;below:boolean;target:Element}|null>(null);
 const pop=useRef<HTMLDivElement>(null),[pos,setPos]=useState<{left:number;top:number}>({left:0,top:0});
 useEffect(()=>{
  const open=(t:Element)=>{const k=t.getAttribute('data-def');if(!k||!(k==='inline'?inline:DEFS[k]))return;opened.current=Date.now();const r=t.getBoundingClientRect();setTip({k,x:r.left,y:r.bottom+8,below:true,target:t});};
  const find=(e:Event)=>(e.target instanceof Element?e.target.closest('[data-def]'):null);
  const over=(e:MouseEvent)=>{const t=find(e);if(t&&!t.closest('[inert]'))open(t);else setTip(null);};
  const focus=(e:FocusEvent)=>{const t=find(e);if(t)open(t);else setTip(null);};
  const click=(e:MouseEvent)=>{const t=find(e);if(!t){setTip(null);return;}e.preventDefault();setTip(c=>c&&c.target===t?(Date.now()-opened.current<500?c:null):(open(t),c));};
  const hide=()=>setTip(null);
  document.addEventListener('mouseover',over);document.addEventListener('focusin',focus);document.addEventListener('click',click);addEventListener('scroll',hide,{passive:true});
  return()=>{document.removeEventListener('mouseover',over);document.removeEventListener('focusin',focus);document.removeEventListener('click',click);removeEventListener('scroll',hide);};
 },[]);
 useLayoutEffect(()=>{
  if(!tip||!pop.current)return;
  const pw=pop.current.offsetWidth,ph=pop.current.offsetHeight;
  let top=tip.y;if(top+ph>innerHeight-8)top=tip.y-16-ph-(tip.target.getBoundingClientRect().height);
  setPos({left:Math.min(Math.max(8,tip.x),innerWidth-pw-8),top});
 },[tip]);
 return tip?<div className="pop" role="tooltip" ref={pop} style={{left:pos.left,top:pos.top}}><b>{tip.k==='inline'?tip.target.getAttribute('data-def-title'):DEFS[tip.k][0]}</b>{tip.k==='inline'?tip.target.getAttribute('data-def-body'):DEFS[tip.k][1]}</div>:null;
}

