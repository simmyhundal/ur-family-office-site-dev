import {useRef} from 'react';
import {Disclosure} from './ui/components';
import {COPY} from './copy';
import type {PretaxAccount,Rate} from './tax-model';

export function checkerUrl(location?:Location){
 const dev=location?.hostname==='simmyhundal.github.io'&&location.pathname.startsWith('/ur-family-office-site-dev/');
 return 'https://simmyhundal.github.io/ur-family-office-site'+(dev?'-dev':'')+'/roth/';
}
export function WebsiteRoth({rate,accounts}:{rate:Rate;accounts:PretaxAccount[]}){
 const modal=useRef<HTMLDialogElement>(null);
 const text=COPY.websiteRoth,url=checkerUrl(globalThis.location);
 const iras=accounts.filter(a=>a.kind==='ira'&&a.balance>0);
 // A conversion covers one person's IRAs. Never combine spouses or infer unknown ownership.
 // Enable prefill only for the paired dev deployment until the website is promoted.
 const eligible=url.includes('-dev/')&&(iras.length===1||!!iras[0]?.owner&&iras.every(a=>a.owner===iras[0].owner));
 function fill(){
  const fields=new URLSearchParams({status:rate.status,income:String(Math.round(rate.pay)),
   balance:String(Math.round(iras.reduce((sum,a)=>sum+a.balance,0)))});
  modal.current?.close();
  window.open(url+'#ufo='+fields,'_blank','noopener,noreferrer');
 }
 return <div className="website-roth">
  {eligible?<button type="button" className="review-link" onClick={()=>modal.current?.showModal()}>{text.title} ↗</button>:
   <a href={url} target="_blank" rel="noopener noreferrer">{text.title} ↗</a>}
  {eligible&&<dialog ref={modal} className="roth-consent" aria-label={text.question}>
   <h3>{text.question}</h3><p>{text.fields}</p>
   <Disclosure title={text.privacy}>{text.private}</Disclosure>
   <button type="button" onClick={fill}>{text.fill}</button>
   <a href={url} target="_blank" rel="noopener noreferrer" onClick={()=>modal.current?.close()}>{text.blank}</a>
   <button type="button" onClick={()=>modal.current?.close()}>{text.cancel}</button>
  </dialog>}
 </div>;
}
