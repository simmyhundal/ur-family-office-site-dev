// Choose first, then reveal (issue 417): a framed picker with a confirm button, and below it the content that depends on the
// choice. Until the user confirms, that content is blurred, inert and hidden from screen readers. The caller owns `confirmed`.
// Its two halves are shared on their own (issue 495): `InputsPanel` (the framed box with a small uppercase heading) and
// `FadedOutput` (content faded, inert and hidden until ready). What if uses them for its Inputs and Outputs sections.
import {useEffect,useId,useRef,type ReactNode,type Ref} from 'react';

/** The framed inputs box. `className` lets ChoiceGate keep its own hook (`ui-pick`); the look is shared. */
export function InputsPanel({heading,level=2,className='ui-panel',ref,children}:{heading:string;level?:2|3;className?:string;ref?:Ref<HTMLElement>;children:ReactNode}){
 const id=useId(),H=level===3?'h3':'h2';
 return <section ref={ref} className={className} aria-labelledby={id}><H id={id} className="ui-pick-h">{heading}</H>{children}</section>;
}
/** Content faded (blurred, inert, hidden from screen readers) until `ready`. Children stay in the page either way. */
export function FadedOutput({ready,className='ui-fade',ref,children}:{ready:boolean;className?:string;ref?:Ref<HTMLDivElement>;children:ReactNode}){
 return <div ref={ref} className={`${className}${ready?'':' blur'}`} data-locked={ready?undefined:'true'} inert={!ready} aria-hidden={ready?undefined:true}>{children}</div>;
}
/** The faded stand-in shown until results are asked for (ChoiceGate's and What if's). */
export const GhostOutput=()=><div className="ui-gate-ghost"><i/><i/></div>;
/** A labelled outputs section: its heading always readable; until ready, a faded stand-in instead of the results. */
export function OutputsSection({heading,ready,level=2,placeholder=<GhostOutput/>,children}:{heading:string;ready:boolean;level?:2|3;placeholder?:ReactNode;children:ReactNode}){
 const id=useId(),H=level===3?'h3':'h2';
 return <section className="ui-outputs" aria-labelledby={id}><H id={id} className="ui-pick-h">{heading}</H><FadedOutput ready={ready}>{ready?children:placeholder}</FadedOutput></section>;
}

export function ChoiceGate({heading,picker,summary,confirmed,canConfirm=true,confirmLabel='Show',onConfirm,onChange,placeholder,children}:{
 heading:string;picker:ReactNode;summary:ReactNode;confirmed:boolean;canConfirm?:boolean;confirmLabel?:string;onConfirm():void;onChange():void;placeholder?:ReactNode;children:ReactNode}){
 const gate=useRef<HTMLDivElement>(null),pick=useRef<HTMLElement>(null),was=useRef(confirmed),first=useRef(true);
 useEffect(()=>{
  if(first.current){first.current=false;was.current=confirmed;return;}
  if(confirmed&&!was.current)gate.current?.scrollIntoView?.({block:'start',behavior:'smooth'});
  if(!confirmed&&was.current)pick.current?.scrollIntoView?.({block:'start'});
  was.current=confirmed;
 },[confirmed]);
 return <div className="ui-choice">
  {confirmed?<p className="ui-choice-summary" aria-live="polite"><span>{summary}</span><button type="button" onClick={onChange}>Change</button></p>
  :<InputsPanel ref={pick} className="ui-pick" heading={heading}>{picker}
   <button type="button" className="ui-gate-go" disabled={!canConfirm} onClick={onConfirm}>{confirmLabel}</button></InputsPanel>}
  <FadedOutput ref={gate} className="ui-gate" ready={confirmed}>{confirmed?children:placeholder}</FadedOutput>
 </div>;
}
