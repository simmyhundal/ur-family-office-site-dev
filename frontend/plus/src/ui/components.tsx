import {interviewPreview} from './demo';
import {useId,useState,type ReactNode,type HTMLAttributes} from 'react';
import {moneyText,PERIODS,percent,money,formatDate,comparisonTone,groupedNumber,parseNumberInput,breakdownLines,type BreakdownItem} from './format';
export type Tone='portfolio'|'benchmark'|'proposal'|'previous'|'neutral';
export type Quality='observed'|'estimated'|'modeled';
/** One colour per series everywhere (issue 264): your portfolio purple, the benchmark orange (dashed), a proposed mix blue, other references gray (dotted). */
/** `previous` is your own old holdings: the portfolio purple, faded and dashed. */
/** `nothing` is the old-portfolio counterfactual (your starting holdings kept as they were): a neutral ink, dashed, so it stays visible over your purple line. */
export type Role='portfolio'|'benchmark'|'proposal'|'previous'|'reference'|'nothing';
const ROLE_COLOR:Record<Role,string>={portfolio:'var(--accent)',benchmark:'var(--bench)',proposal:'var(--proposal)',previous:'var(--previous)',reference:'var(--ink-3)',nothing:'var(--ink-2)'};
export const seriesStyle=(role:Role,quality:Quality='observed')=>({color:ROLE_COLOR[role],dash:role==='benchmark'?'8 4':role==='previous'||role==='nothing'?'6 4':role==='reference'?'2 4':quality==='estimated'?'3 4':undefined});
export function Card({children,className='',...props}:HTMLAttributes<HTMLElement>){return <section {...props} className={`card ui-card ${className}`}>{children}</section>;}
export function CardStack({children,className=''}:{children:ReactNode;className?:string}){return <div className={`ui-stack ${className}`}>{children}</div>;}
/** The masthead every tab opens with: a small kicker, the tab title and an optional note on the right (data date, demo label). */
/** The tab bar names the page, so the heading is for screen readers only; an as-of note stays visible as one small line. */
export function PageHeader({title,note}:{title:string;note?:ReactNode}){const h=<h1 className="ui-sr">{title}</h1>;return note?<div className="ui-page-header">{h}<span className="ui-pill">{note}</span></div>:h;}
/** A labelled checkbox row with a value on the right (accounts to change). */
export function CheckRow({checked,onChange,title,detail,value,tone='portfolio'}:{checked:boolean;onChange(checked:boolean):void;title:ReactNode;detail?:ReactNode;value?:ReactNode;tone?:Tone}){return <label className="ui-check-row" data-tone={tone}><input type="checkbox" checked={checked} onChange={e=>onChange(e.target.checked)}/><span><b>{title}</b>{detail&&<small>{detail}</small>}</span>{value!=null&&<strong>{value}</strong>}</label>;}
/** Two-column layout: controls on the left, evidence on the right; one column on phones. */
export function SplitLayout({side,children}:{side:ReactNode;children:ReactNode}){return <div className="ui-split"><div className="ui-split-side">{side}</div><div className="ui-split-main">{children}</div></div>;}
export function CardHeader({title,caption,action,level=2}:{title:string;caption?:ReactNode;action?:ReactNode;level?:1|2}){const Heading=level===1?'h1':'h2';return <div className="ui-card-header"><div><Heading>{title}</Heading>{caption&&<p className="ui-caption">{caption}</p>}</div>{action}</div>;}
export type Option={value:string;label:string;disabled?:boolean;group?:string};
function renderOptions(options:Option[]){
 const groups=[...new Set(options.map(o=>o.group))];
 const one=(o:Option)=><option key={o.value} value={o.value} disabled={o.disabled}>{o.label}</option>;
 return groups.length>1||groups[0]?groups.map(g=>g?<optgroup key={g} label={g}>{options.filter(o=>o.group===g).map(one)}</optgroup>:options.filter(o=>!o.group).map(one)):options.map(one);
}
export function SelectField({label,value,options,onChange,tone='neutral',hideLabel=false,disabled=false,info}:{info?:ReactNode;label:string;value:string;options:Option[];onChange(value:string):void;tone?:Tone;hideLabel?:boolean;disabled?:boolean}){
 const id=useId();return <label htmlFor={id} className="ui-select-field" data-tone={tone}><span className={hideLabel?'ui-sr':'ui-label'}>{label}{info}</span><span className="ui-select-wrap"><span className="ui-select-value" aria-hidden="true">{options.find(o=>o.value===value)?.label??(options.length?'':'Unavailable')}</span><select id={id} aria-label={label} value={value} onChange={e=>onChange(e.target.value)} disabled={disabled||!options.length}>{options.length?renderOptions(options):<option value="">Unavailable</option>}</select><svg viewBox="0 0 16 16" aria-hidden="true"><path d="m4 6 4 4 4-4"/></svg></span></label>;
}
export const tupleOptions=(items:readonly (readonly [string,string])[])=>items.map(([value,label])=>({value,label}));
/** A row of buttons, one pressed (periods, a what-if horizon). `pressed` overrides the match (Overview's 'all' means 'inception'). */
export function SegmentedControl({label,options,value,onChange,pressed}:{label:string;options:readonly (readonly [string,string])[];value:string;onChange(value:string):void;pressed?(key:string):boolean}){return <div className="ui-periods pills" role="group" aria-label={label} style={{gridTemplateColumns:`repeat(${options.length},minmax(0,1fr))`}}>{options.map(([key,text])=><button key={key} type="button" aria-pressed={pressed?pressed(key):value===key} onClick={()=>onChange(key)}>{text}</button>)}</div>;}
export function PeriodSelector({value,onChange}:{value:string;onChange(value:string):void}){return <SegmentedControl label="Period" options={PERIODS} value={value} onChange={onChange} pressed={key=>value===key||(key==='inception'&&value==='all')}/>;}
/** A labelled number box with a unit after it ('%', '$', 'years'). Percent fields take and give whole-number percents. */
export function NumberField({label,value,onChange,unit,step=1,min,max,prefix,info}:{info?:ReactNode;label:string;value:number;onChange(value:number):void;unit?:string;prefix?:string;step?:number;min?:number;max?:number}){
 const id=useId();return <label htmlFor={id} className="ui-number-field"><span className="ui-label">{label}{info}</span><span className="ui-number-wrap">{prefix&&<span aria-hidden="true">{prefix}</span>}<input id={id} aria-label={label} type="number" inputMode="decimal" value={Number.isFinite(value)?(step>=1?Math.round(value):+value.toFixed(3)):''} step={step} min={min} max={max} onChange={e=>{const v=parseFloat(e.target.value);if(Number.isFinite(v))onChange(v);}}/>{unit&&<span aria-hidden="true">{unit}</span>}</span></label>;}
/** A bounded number (issue 556): a range slider with an editable number box beside it, label and (i) note above. The slider wears the
 * section's series colour through `tone` (keep purple, buy blue, S&P 500 orange, shared neutral). Only the thumb stays inside min–max:
 * the box shows thousands separators, takes free typing, and on blur or Enter clamps what was typed to min–max (invalid text goes back
 * to the last value). A value set from outside (the prop) outside min–max is shown as it is. `name` is the accessible name when the visible label repeats across sections. */
/** `effect` (issue 774): a small chart under the slider of what the answer would be across the slider's range (a `Sparkline`). */
export function SliderField({label,value,onChange,min,max,step=1,unit,prefix,info,tone='neutral',name,effect}:{label:string;value:number;onChange(value:number):void;min:number;max:number;step?:number;unit?:string;prefix?:string;info?:ReactNode;tone?:Tone;name?:string;effect?:ReactNode}){
 const id=useId(),aria=name??label,ok=Number.isFinite(value),dec=step>=1?0:3,num=ok?+value.toFixed(dec):NaN;
 const said=ok?`${prefix??''}${groupedNumber(num,dec)}${unit?(unit==='%'?'%':' '+unit):''}`:'';
 const [draft,setDraft]=useState<string|null>(null);
 const set=(raw:string)=>{const v=parseFloat(raw);if(Number.isFinite(v))onChange(v);};
 const commit=()=>{if(draft==null)return;const v=parseNumberInput(draft,min,max,dec);setDraft(null);if(v!=null&&v!==num)onChange(v);};
 return <div className="ui-slider-field" data-tone={tone}><span className="ui-slider-head"><label htmlFor={id} className="ui-label">{label}</label>{info}</span>
  <span className="ui-slider-row"><input type="range" className="ui-slider" aria-label={aria} aria-valuetext={said} min={min} max={max} step={step} value={ok?Math.min(max,Math.max(min,value)):min} onChange={e=>{setDraft(null);set(e.target.value);}}/>
  <span className="ui-number-wrap">{prefix&&<span aria-hidden="true">{prefix}</span>}<input id={id} aria-label={aria} type="text" inputMode="decimal" autoComplete="off" value={draft??(ok?groupedNumber(num,dec):'')} onChange={e=>setDraft(e.target.value)} onFocus={e=>e.target.select()} onBlur={commit} onKeyDown={e=>{if(e.key==='Enter')commit();else if(e.key==='Escape')setDraft(null);}}/>{unit&&<span aria-hidden="true">{unit}</span>}</span></span>{effect&&<span className="ui-slider-effect">{effect}</span>}</div>;}
/** 'inline' is quiet fine print; 'section' is a collapsed block of the page whose title reads as a section heading (the site's h3). */
/** `open` + `onOpenChange` make it controlled (a chart can open it); without them it is as before. */
export function Disclosure({title,children,variant='inline',defaultOpen=false,open,onOpenChange}:{title:string;children:ReactNode;variant?:'inline'|'card'|'section';defaultOpen?:boolean;open?:boolean;onOpenChange?:(open:boolean)=>void}){return <details className={`ui-disclosure ${variant==='card'?'card ui-card':''}${variant==='section'?'ui-disclosure-section':''}`} open={open!==undefined?open:defaultOpen||undefined} onToggle={onOpenChange?e=>onOpenChange(e.currentTarget.open):undefined}><summary><span>{title}</span><svg viewBox="0 0 16 16" aria-hidden="true"><path d="m4 6 4 4 4-4"/></svg></summary><div className="ui-disclosure-content">{children}</div></details>;}
export type MetricSpec={label:ReactNode;value:ReactNode;detail?:ReactNode;basis?:string;tone?:Tone;className?:string;hideLabel?:boolean};
export function Metric({label,value,detail,basis,tone='portfolio',className='',hideLabel=false}:MetricSpec){return <div className={`ui-metric ${className}`} data-tone={tone}><span className={hideLabel?'ui-sr':'ui-label'}>{label}</span><strong className="ui-metric-value">{value}{basis&&<small className="ui-metric-basis">{basis}</small>}</strong>{detail!=null&&<span className="ui-metric-detail">{detail}</span>}</div>;}
export function MetricPair({left,right}:{left:MetricSpec;right:MetricSpec}){return <div className="ui-metric-pair"><Metric {...left}/><Metric {...right}/></div>;}
export function ComparisonSummary({difference,children,tolerance=.005}:{difference:number|null|undefined;children:ReactNode;tolerance?:number}){const tone=comparisonTone(difference,tolerance);return <p className={`ui-comparison ${tone}`}>{children}</p>;}
export function StatusMessage({children,kind='info'}:{children:ReactNode;kind?:'info'|'missing'|'error'|'estimated'}){return <p className="ui-status" data-kind={kind} role={kind==='error'?'status':undefined}>{children}</p>;}
export function DataQualityBadge({children}:{children:ReactNode}){return <span className="ui-quality">{children}</span>;}
/** The dates a figure covers. `lead` opens the range as a sentence ("Covers Nov 13, 2025 – Nov 13, 2026"); `precision` 'day' keeps a YTD window's Dec 31 start honest. */
export function DataCoverage({from,to,lead,precision='month',children}:{from?:string;to?:string;lead?:string;precision?:'month'|'day';children?:ReactNode}){return <p className="ui-caption">{from&&to?`${lead?lead+' ':''}${formatDate(from,precision)} – ${formatDate(to,precision)}`:to?`As of ${formatDate(to,'day')}`:from?`Since ${formatDate(from)}`:''}{children&&<>{from||to?' · ':''}{children}</>}</p>;}
/** Tap a total to see what is behind it (issue 550). The trigger is a button with aria-expanded; the panel is an inline list of the accounts
 * or assets with their figures, ending in a Total line that is the total shown. The list is always in the page (hidden while closed).
 * No button when the items do not make up the total, or there are none: the figure stays plain. `trigger(content,className)` and `panel`
 * are separate so a figure inside another component (a Metric) can open a panel placed elsewhere. */
export function useBreakdown({label,total,items,totalLabel='Total',defaultOpen=false,open:controlled,onOpenChange}:{label:string;total:number|null|undefined;items?:readonly BreakdownItem[];totalLabel?:string;defaultOpen?:boolean;open?:boolean;onOpenChange?:(open:boolean)=>void}){
 const id=useId(),[own,setOwn]=useState(defaultOpen),open=controlled??own,setOpen=(f:(o:boolean)=>boolean)=>{const v=f(open);setOwn(v);onOpenChange?.(v);};
 const lines=items&&total!=null?breakdownLines(items,total):null;
 const trigger=(content:ReactNode,className='')=>lines?<button type="button" className={`ui-breakdown-toggle ${className}`} aria-expanded={open} aria-controls={id} onClick={()=>setOpen(o=>!o)}>{content}</button>:<span className={className}>{content}</span>;
 const panel=lines?<div id={id} className="ui-breakdown-panel" hidden={!open}><ul className="ui-breakdown-list" aria-label={`What ${label} is made of`}>{lines.map(l=><li key={l.label}><span>{l.label}</span><span className="own-value">{money(l.value)}</span></li>)}<li className="ui-breakdown-total"><span>{totalLabel}</span><span>{money(Math.round(total as number))}</span></li></ul></div>:null;
 return {trigger,panel,enabled:!!lines};
}
export const BreakdownChevron=()=><svg className="ui-breakdown-chevron" viewBox="0 0 16 16" aria-hidden="true"><path d="m4 6 4 4 4-4"/></svg>;
/** A total that opens its breakdown: the children are the figure (a row), the panel opens right below it. */
/** `open` + `onOpenChange` make it controlled; `id` lets a chart scroll to the row. */
export function TotalBreakdown({label,total,items,totalLabel,className='',defaultOpen,open,onOpenChange,id,children}:{label:string;total:number|null|undefined;items?:readonly BreakdownItem[];totalLabel?:string;className?:string;defaultOpen?:boolean;open?:boolean;onOpenChange?:(open:boolean)=>void;id?:string;children:ReactNode}){
 const b=useBreakdown({label,total,items,totalLabel,defaultOpen,open,onOpenChange});
 return <div className="ui-breakdown" id={id}>{b.trigger(children,className)}{b.panel}</div>;
}
export function DataTable({children,label}:{children:ReactNode;label:string}){return <div className="ui-table-scroll" role="region" aria-label={label} tabIndex={0}><table className="ui-table"><caption className="ui-sr">{label}</caption>{children}</table></div>;}
export function AllocationBreakdown({weights,names={},tone='portfolio'}:{weights:Record<string,number>;names?:Record<string,string>;tone?:Tone}){return <ul className="ui-allocation" data-tone={tone}>{Object.entries(weights).map(([s,w])=><li key={s}><span>{names[s]??s}</span><strong className="own-value">{percent(w)}</strong><span className="ui-allocation-track"><i style={{width:`${Math.max(0,Math.min(100,w*100))}%`}}/></span></li>)}</ul>;}
/** `focus`: the item is a checkbox that keeps its series engaged, and hovering it engages the series for the moment (charts' BenchFocus). */
export type LegendItem={label:string;role:Role;quality?:Quality;marker?:'line'|'dot'|'ring';focus?:{pinned:boolean;onHover(on:boolean):void;onPin(on:boolean):void}};
export function Legend({items}:{items:LegendItem[]}){return <div className="ui-legend legend">{items.map((item,i)=>{const s=seriesStyle(item.role,item.quality),f=item.focus;
 const body=<><svg viewBox="0 0 24 14" aria-hidden="true">{item.marker&&item.marker!=='line'?<circle cx="12" cy="7" r="4" stroke={s.color} fill={item.marker==='ring'?'var(--surface)':s.color} strokeWidth="2"/>:<line x1="1" x2="23" y1="7" y2="7" stroke={s.color} strokeWidth="2.5" strokeDasharray={s.dash}/>}</svg>{item.label}</>;
 return f?<label key={i} className="ui-legend-focus" data-tone={item.role} onPointerEnter={()=>f.onHover(true)} onPointerLeave={()=>f.onHover(false)}><input type="checkbox" checked={f.pinned} onChange={e=>f.onPin(e.target.checked)}/>{body}</label>:<span key={i} data-tone={item.role}>{body}</span>;})}</div>;}
export function DateInspector({date,heading,values,previous,next,atStart,atEnd,format=money}:{date:string;heading?:string;values:{label:string;value:number|null;role:Role}[];previous():void;next():void;atStart:boolean;atEnd:boolean;format?:(v:number|null)=>string}){return <div className="ui-date-inspector"><button type="button" aria-label="Previous date" onClick={previous} disabled={atStart}>‹</button><div aria-live="polite"><span>{heading??formatDate(date,'day')}</span><div className="ui-point-values">{values.map(v=><span key={v.label} data-tone={v.role}><span className="ui-sr">{v.label}: </span>{format(v.value)}</span>)}</div></div><button type="button" aria-label="Next date" onClick={next} disabled={atEnd}>›</button></div>;}
export function DivergingBars({rows,label}:{rows:{label:string;value:number|null;role?:Role;comparison?:boolean}[];label:string}){const scale=Math.max(.01,...rows.map(r=>Math.abs(r.value??0)));return <div className="ui-bars" role="img" aria-label={label}>{rows.map(r=>{const v=r.value??0,width=Math.min(49,Math.abs(v)/scale*49);return <div className="ui-bar-row" key={r.label}><span>{r.label}</span><span className="ui-bar-track"><i className="ui-bar-zero"/><i className={r.comparison?comparisonTone(r.value):''} data-tone={r.role} style={{width:`${width}%`,left:v<0?`${50-width}%`:'50%'}}/></span><strong data-tone={r.role} className={r.comparison?comparisonTone(r.value):''}>{r.value==null?'—':r.comparison?percent(r.value,true):r.value.toFixed(1)}</strong></div>;})}</div>;}
/** The same zero-centred bar as DivergingBars, small enough to sit in a table cell beside its figure (Details' Excess column). `scale` is the largest absolute value of the column, so every row shares one scale. The figure stays text; the bar is decoration. */
export function InlineBar({value,scale}:{value:number|null|undefined;scale:number}){
 const v=value??0,width=Math.min(49,Math.abs(v)/Math.max(.01,scale)*49),tone=v<0?'down':'up'; // a gap inside the 0.5-point tolerance still draws (barely) in its sign's colour: two colours, never a third
 return <span className="ui-excess-cell"><span>{percent(value,true)}</span>{value!=null&&<span className="ui-bar-track ui-bar-inline" aria-hidden="true"><i className="ui-bar-zero"/><i className={tone} style={{width:`${width}%`,left:v<0?`${50-width}%`:'50%'}}/></span>}</span>;
}
/** The one-line conclusion a chart or table supports, written as a headline shown above it. */
/** A dollar box that can be blank: `value` is the text kept by `moneyText`, shown with thousands separators. */
export function MoneyInput({id,value,onChange,onBlur,onEnter,cents,signed,placeholder,describedBy}:{id:string;value:string;onChange(text:string):void;onBlur?():void;onEnter?():void;cents?:boolean;signed?:boolean;placeholder?:string;describedBy?:string}){
 const [whole,part]=value.replace('-','').split('.'),shown=(value.startsWith('-')?'-':'')+(whole?(+whole).toLocaleString('en-US'):'')+(part!=null?'.'+part:'');
 return <div className="money"><span>$</span><input id={id} inputMode={cents?'decimal':'numeric'} autoComplete="off" placeholder={placeholder} aria-describedby={describedBy} value={shown}
  onChange={e=>onChange(moneyText(e.target.value,{cents,signed}))} onBlur={onBlur} onKeyDown={e=>{if(e.key==='Enter')onEnter?.();}}/></div>;
}
/** One question answered by picking a button; nothing is picked until the reader does. */
export function ChoiceButtons<T extends string>({legend,options,value,onChange,hint}:{legend:string;options:readonly {value:T;label:string}[];value:T|null;onChange(value:T):void;hint?:string}){
 const id=useId();
 return <fieldset aria-describedby={hint?id:undefined}><legend>{legend}</legend>
  <div className="seg">{options.map(o=><button type="button" key={o.value} aria-pressed={value===o.value} onClick={()=>onChange(o.value)}>{o.label}</button>)}</div>
  {hint&&<p id={id} className="hint">{hint}</p>}</fieldset>;
}
export function Takeaway({children,tone}:{children:ReactNode;tone?:string}){return <p className="ui-takeaway" data-direction={tone}>{children}</p>;}
/** Where the numbers come from, under an exhibit. */
export function SourceLine({children}:{children:ReactNode}){return <p className="ui-source"><span>Source: </span>{children}</p>;}
/** Plain words for how an IRR difference compares, using the page's 0.5% "about even" band. Differences are said in %. */
export function compareWords(subject:string,difference:number|null|undefined,against:string,span:string){
 const tone=comparisonTone(difference);if(difference==null||!Number.isFinite(difference))return {tone,text:`${subject} compared with ${against}`};
 const gap=percent(Math.abs(difference));return {tone,text:tone==='neutral'?`${subject} about even with ${against} ${span}`:`${subject} ${tone==='up'?'ahead of':'behind'} ${against} by ${gap} ${span}`};
}
/** Marks a Family-plan piece inside any tab (issue 462): the plan's name on the Family colour. Name from the page data. */
export function FamilyMark({name}:{name:string}){return <span className="ui-family-mark">{name}</span>;}
/** Whose money to show (issue 332): one toggle per person or household; at least one stays on. Overview, Details and the
 * Family tab share it. Family-only, so it wears the Family colour. */
/** Always in the flow: a sticky row sat under the sticky header and left a gap above the money map (interview, 2026-12-02). */
/** The household's own name for "You" ("Alex & Sam") when the data says who that is; used where a sentence names the owner (Tax). */
export const toggleName=(p:{name:string;sub?:string})=>p.name==='You'&&p.sub?p.sub:p.name;
/** The toggles read by role, "You" and "Mom & Dad": "Alex & Sam" on a button read as the visitor's kids (interview, 2026-12-18; issue 1015).
 * The couple's names stay in the button's title. */
export function PeopleToggles({people,on,onToggle}:{people:{id:string;name:string;sub?:string}[];on:Record<string,boolean>;onToggle(id:string):void}){
 if(interviewPreview()&&people.some(p=>p.id==='sam')&&people.some(p=>p.id==='you'))
  people=people.filter(p=>p.id==='you'||p.id==='sam');
 return <div className="ppl ppl-inline" role="group" aria-label="Whose money to show" data-tier="family"><span>Showing</span>{people.map(p=><button type="button" key={p.id} className="pt" title={p.sub||undefined} aria-pressed={!!on[p.id]} onClick={()=>onToggle(p.id)}><i aria-hidden="true"/>{p.name}</button>)}</div>;
}
