// Share or export the ROI card's chart as a PNG (issue 675): indexed to 100 at the start (the default: no dollar amounts) or in
// dollars. The picture is an SVG string drawn with literal colours and system fonts (no CSS variables, no web fonts), turned into a
// PNG on a canvas in the browser: no network request. It carries the title, the period and "Information, not advice"; labels lose
// any run of three or more digits, so an account number can never ride along. Information, not investment advice.
import {useEffect,useId,useMemo,useRef,useState} from 'react';
import {SegmentedControl} from './components';
import {formatDate,money,moneyTick,percent} from './format';
import {moneyAxis} from '../model';

export type ShareMode='indexed'|'dollars';
export type ShareSpec={
 /** What the picture says, e.g. "Whole family vs. VTI". */
 title:string;dates:string[];own:(number|null)[];ownLabel:string;ownIrr?:number|null;
 bench?:(number|null)[];benchLabel?:string;benchIrr?:number|null;
 /** 'a year' or 'for the period': how the IRRs read. */
 basis:string;
 /** An invented household (the website's demo): the picture says so, so it is never passed on as real results. */
 invented?:boolean;
};
/** Drops an account number from a label: a masked tail ("...4471", "*4471", "x4471") and any bare run of 4+ digits, with the
 * separators left around it. Plan names stay: 401(k), 403(b), 457(b), 529. */
export const scrub=(s:string)=>s.replace(/[\s·–—-]*[.…*#xX]+\d{2,}/g,'').replace(/[\s·–—-]*\b\d{4,}\b/g,'').replace(/\s{2,}/g,' ').trim();
const esc=(s:string)=>s.replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;');
/** Each value as 100 × value ÷ the first finite value of its own series (null stays null). */
export function indexed(values:(number|null)[]){const first=values.find(v=>v!=null&&Number.isFinite(v)&&v!==0);return values.map(v=>v==null||first==null||!Number.isFinite(v)?null:v/first*100);}
const C={ink:'#101828',ink2:'#344054',ink3:'#667085',line:'#e4e7ec',bg:'#ffffff',own:'#4b2fc2',bench:'#b54708'};
const FONT='-apple-system,BlinkMacSystemFont,&quot;Helvetica Neue&quot;,Helvetica,Arial,sans-serif';
export const SHARE_W=1200,SHARE_H=675;
/** The picture as a standalone SVG document (literal colours, no external references). */
export function shareSvg(spec:ShareSpec,mode:ShareMode):string{
 const W=SHARE_W,H=SHARE_H,L=96,R=56,T=196,B=118;
 const own=mode==='indexed'?indexed(spec.own):spec.own,bench=spec.bench?.length===spec.dates.length?(mode==='indexed'?indexed(spec.bench):spec.bench):undefined;
 const finite=[...own,...(bench??[])].filter((v):v is number=>v!=null&&Number.isFinite(v));
 const ax=mode==='indexed'?indexAxis(finite):moneyAxis(finite,false);
 const t=spec.dates.map(d=>Date.parse((d.length===7?d+'-01':d)+'T00:00:00Z')),t0=t[0],span=(t.at(-1)??t0)-t0||1;
 const X=(i:number)=>L+(t[i]-t0)/span*(W-L-R),Y=(v:number)=>T+(ax.hi-v)/((ax.hi-ax.lo)||1)*(H-T-B);
 const path=(vals:(number|null)[])=>{let d='',pen=false;vals.forEach((v,i)=>{if(v==null||!Number.isFinite(v)){pen=false;return;}d+=`${pen?'L':'M'}${X(i).toFixed(1)},${Y(v).toFixed(1)} `;pen=true;});return d.trim();};
 const tick=(v:number)=>mode==='indexed'?String(Math.round(v)):moneyTick(v);
 const from=spec.dates[0],to=spec.dates.at(-1);
 const period=from&&to?`${formatDate(from,'month')} – ${formatDate(to,'month')}`:'';
 const ownLabel=scrub(spec.ownLabel)||'Portfolio',benchLabel=scrub(spec.benchLabel??'');
 const fig=(label:string,irr:number|null|undefined,colour:string,x:number)=>`<text x="${x}" y="150" font-size="22" fill="${C.ink3}">${esc(label)}</text><text x="${x}" y="118" font-size="44" font-weight="700" fill="${colour}">${esc(percent(irr??null,true))}</text>`;
 const figures=[fig(`${ownLabel} · IRR ${spec.basis}`,spec.ownIrr,C.own,L),...(bench&&spec.benchIrr!==undefined?[fig(`${benchLabel} · IRR ${spec.basis}, same payments`,spec.benchIrr,C.bench,L+440)]:[])].join('');
 const note=mode==='indexed'?`Value indexed to 100 at the start; it includes money added${bench?', and the benchmark got the same payments':''}.`:`Value in dollars${bench?'; the benchmark got the same payments':''}.`;
 const last=(vals:(number|null)[])=>{for(let i=vals.length-1;i>=0;i--){const v=vals[i];if(v!=null&&Number.isFinite(v))return [i,v] as const;}return null;};
 const endLabel=(vals:(number|null)[],colour:string)=>{const p=last(vals);return p?`<circle cx="${X(p[0]).toFixed(1)}" cy="${Y(p[1]).toFixed(1)}" r="5" fill="${colour}"/><text x="${(X(p[0])+10).toFixed(1)}" y="${(Y(p[1])+6).toFixed(1)}" font-size="18" font-weight="600" fill="${colour}">${esc(mode==='indexed'?String(Math.round(p[1])):money(p[1]))}</text>`:'';};
 return `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}" font-family="${FONT}">`
  +`<rect width="${W}" height="${H}" fill="${C.bg}"/><rect x="0" y="0" width="${W}" height="6" fill="${C.own}"/>`
  +`<text x="${L}" y="64" font-size="30" font-weight="700" fill="${C.ink}">${esc(scrub(spec.title))}</text>`
  +`<text x="${W-R}" y="64" font-size="20" fill="${C.ink3}" text-anchor="end">${esc(period)}</text>`
  +figures
  +ax.ticks.map(v=>`<line x1="${L}" x2="${W-R}" y1="${Y(v).toFixed(1)}" y2="${Y(v).toFixed(1)}" stroke="${C.line}"/><text x="${L-14}" y="${(Y(v)+6).toFixed(1)}" font-size="17" fill="${C.ink3}" text-anchor="end">${esc(tick(v))}</text>`).join('')
  +(mode==='indexed'?`<line x1="${L}" x2="${W-R}" y1="${Y(100).toFixed(1)}" y2="${Y(100).toFixed(1)}" stroke="${C.ink3}" stroke-dasharray="2 5"/>`:'')
  +(bench?`<path d="${path(bench)}" fill="none" stroke="${C.bench}" stroke-width="3" stroke-dasharray="10 6" stroke-linejoin="round"/>`:'')
  +`<path d="${path(own)}" fill="none" stroke="${C.own}" stroke-width="4" stroke-linejoin="round" stroke-linecap="round"/>`
  +(bench?endLabel(bench,C.bench):'')+endLabel(own,C.own)
  +`<text x="${L}" y="${H-B+36}" font-size="17" fill="${C.ink3}">${esc(from?formatDate(from,'month'):'')}</text><text x="${W-R}" y="${H-B+36}" font-size="17" fill="${C.ink3}" text-anchor="end">${esc(to?formatDate(to,'month'):'')}</text>`
  +`<text x="${L}" y="${H-40}" font-size="17" fill="${C.ink3}">${esc(note)}</text>`
  +`<text x="${L}" y="${H-16}" font-size="17" fill="${C.ink2}">${spec.invented?'Invented household, not real results. ':''}Information, not advice. Past returns don’t predict future ones. · Ur Family Office</text>`
  +`</svg>`;
}
/** Index axis: round steps around 100, always showing 100. */
function indexAxis(values:number[]){
 const lo0=Math.min(100,...values),hi0=Math.max(100,...values),target=Math.max(hi0-lo0,10)/4,step=[5,10,20,25,50,100,200,250,500].find(s=>s>=target)??1000;
 const lo=Math.floor(lo0/step)*step,hi=Math.ceil(hi0/step)*step;
 return {lo,hi,ticks:Array.from({length:Math.round((hi-lo)/step)+1},(_,i)=>lo+i*step)};
}
const svgUrl=(svg:string)=>'data:image/svg+xml;charset=utf-8,'+encodeURIComponent(svg);
/** The SVG drawn onto a 2× canvas, as a PNG blob (in the browser; no network). */
export function svgToPng(svg:string):Promise<Blob>{
 return new Promise((resolve,reject)=>{const img=new Image();img.onload=()=>{try{const c=document.createElement('canvas');c.width=SHARE_W*2;c.height=SHARE_H*2;const ctx=c.getContext('2d');if(!ctx)throw new Error('No canvas');ctx.scale(2,2);ctx.drawImage(img,0,0,SHARE_W,SHARE_H);c.toBlob(b=>b?resolve(b):reject(new Error('No PNG')),'image/png');}catch(e){reject(e);}};img.onerror=()=>reject(new Error('Could not draw the picture'));img.src=svgUrl(svg);});
}
const fileName=(title:string,mode:ShareMode)=>`${scrub(title).toLowerCase().replace(/[^a-z0-9]+/g,'-').replace(/^-|-$/g,'')||'portfolio'}-${mode==='indexed'?'indexed':'dollars'}.png`;
/** "Share": a quiet button that opens a small panel with the choice (indexed, the default, or dollars), a preview and Download PNG. */
export function ShareAction({spec}:{spec:ShareSpec}){
 const [open,setOpen]=useState(false),[mode,setMode]=useState<ShareMode>('indexed'),[status,setStatus]=useState('');
 const id=useId(),panel=useRef<HTMLDivElement>(null),button=useRef<HTMLButtonElement>(null);
 const svg=useMemo(()=>open?shareSvg(spec,mode):'',[open,spec,mode]);
 useEffect(()=>{if(open)panel.current?.querySelector<HTMLElement>('button[aria-pressed=true]')?.focus();},[open]);
 const close=()=>{setOpen(false);setStatus('');button.current?.focus();};
 const download=async()=>{setStatus('');try{const blob=await svgToPng(svg),url=URL.createObjectURL(blob),a=document.createElement('a');a.href=url;a.download=fileName(spec.title,mode);document.body.appendChild(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),1000);setStatus('Saved.');}catch{setStatus('Could not make the picture in this browser.');}};
 return <div className="ui-share">
  <button ref={button} type="button" className="ui-share-button" aria-expanded={open} aria-controls={open?id:undefined} onClick={()=>open?close():setOpen(true)}><svg viewBox="0 0 16 16" aria-hidden="true"><path d="M8 10V2.5M5 5.5l3-3 3 3M3.5 8.5v4.5h9V8.5"/></svg>Share</button>
  {open&&<div ref={panel} id={id} className="ui-share-panel" role="group" aria-label="Share this chart" onKeyDown={e=>{if(e.key==='Escape'){e.stopPropagation();close();}}}>
   <SegmentedControl label="Show the chart" options={[['indexed','Indexed to 100'],['dollars','In dollars']]} value={mode} onChange={v=>setMode(v as ShareMode)}/>
   <img className="ui-share-preview" src={svgUrl(svg)} alt={`Preview: ${scrub(spec.title)}, ${mode==='indexed'?'indexed to 100 at the start':'in dollars'}`} width={SHARE_W} height={SHARE_H}/>
   <div className="ui-share-actions"><button type="button" className="ui-share-primary" onClick={download}>Download PNG</button><button type="button" className="ui-share-quiet" onClick={close}>Close</button><span className="ui-share-status" aria-live="polite">{status}</span></div>
  </div>}
 </div>;
}
