// "Do I owe an estimated payment, how much, and by when?" (issue 1175). The rules are in estimated-tax-model.ts, the figures in the tax data.
// This year's own tax is never used: the page knows pay and investment income only, so the amount rests on last year and a gap cannot lower it.
import {useEffect,useId,useRef,useState} from 'react';
import {FadedOutput} from './ui/ChoiceGate';
import {Card,ChoiceButtons,MoneyInput,StatusMessage,Takeaway} from './ui/components';
import {formatDate,moneyValue} from './ui/format';
import {COPY} from './copy';
import {dollars,type Status} from './tax-model';
import {estimatedTax,taxYearOn,type EstimatedRules,type Payment} from './estimated-tax-model';

const T=COPY.estimated,F=T.fields,day=(iso:string)=>formatDate(iso,'long');
/** Rounded up, so the amount shown is never less than the amount due. */
const up=(n:number)=>dollars(Math.ceil(n));
type YesNo='yes'|'no';
type Row={id:number;amount:string;date:string};
/** What the reader has entered; '' and null are blank, "0" is a real zero. */
export type Answers={fullYear:YesNo|null;tax:string;agi:string;citizen:YesNo|null;withheld:string;paid:YesNo|null;rows:Row[]};
export const NO_ANSWERS:Answers={fullYear:null,tax:'',agi:'',citizen:null,withheld:'',paid:null,rows:[{id:1,amount:'',date:''}]};
const YES_NO=[{value:'yes',label:'Yes'},{value:'no',label:'No'}] as const;
const bool=(v:YesNo|null)=>v==null?null:v==='yes';

/** The answer in words, from the reader's day. Nothing here holds an amount unless every input is there. */
export function describe(rules:EstimatedRules,status:Status,today:string,a:Answers){
 const year=taxYearOn(rules,today);if(year==null)return null;
 const y=rules[year],last=year-1,first=`${year}-01-01`,inRange=(d:string)=>d>=first&&d<=y.skipJanuaryBy;
 const rows=a.rows.map(r=>[r.date,moneyValue(r.amount)] as const),whole=rows.every(([d,n])=>n!=null&&inRange(d));
 const r=estimatedTax(rules,{taxYear:year,status,today,projectedTax:null,projectionComplete:false,withholding:moneyValue(a.withheld),priorTax:moneyValue(a.tax),priorAgi:moneyValue(a.agi),
  payments:a.paid==null?null:a.paid==='no'?[]:whole?rows as readonly Payment[]:null,priorFullYear:bool(a.fullYear),citizenOrResident:bool(a.citizen)});
 const closing=y.deadlines.at(-1)!,next=y.deadlines.find(d=>today<=d),deadlineLine=next?T.next(day(next)):T.last(day(closing)),notYet=!next&&!rules[year+1]?[T.notYet(year+1)]:[];
 const badDate=a.paid==='yes'&&a.rows.some(x=>x.date&&!inRange(x.date))?T.badDate(day(first),day(y.skipJanuaryBy)):null;
 const out=(title:string,why:string[],penalty:string|null=null)=>({year,y,last,first,title,why:why.join(' '),penalty,badDate,future:'notes' in r&&r.notes.includes('future_payment')});
 if('missing' in r){
  if(r.missing.includes('projected_tax'))return out(T.cannot,[T.needsAll(year,last,a.fullYear==='no'),deadlineLine,...notYet]);
  const words=T.missing(year,last,a.paid==='yes');
  return out(T.add,[deadlineLine,T.needed(r.missing.map(k=>words[k])),...notYet]);
 }
 const basis={current_year_90:T.thisYear(y.currentYearPercent,year),last_year_100:T.basis(y.priorYearPercent,last),last_year_110:T.basis(y.higherIncomePercent,last,dollars(y.agiThreshold)),
  no_tax_last_year:T.noTax(last),under_1000:T.small(dollars(y.smallBalance))}[r.basis];
 const penalty=r.short.length?T.short(r.short.map(day)):null,more=T.returnMore(year),later=r.remaining-(r.amount??0);
 if(r.status==='not_required')return out(T.notNeeded(year),[basis,more]);
 if(r.status==='after_last_deadline'){
  const skip=today<=y.skipJanuaryBy&&r.remaining>0?[T.january(year,day(y.skipJanuaryBy))]:[];
  return r.remaining>0?out(T.closed(year),[T.stillShort(up(r.remaining),year),...skip,...notYet],penalty):out(T.closedPaid(year),[basis,more,...notYet],penalty);
 }
 if(r.status==='nothing_due'&&r.remaining===0&&r.required<=r.withholding!)
  return out(T.notNeeded(year),[T.covered(r.basis==='last_year_110'?y.higherIncomePercent:y.priorYearPercent,last),more],penalty);
 return out(r.status==='due'?T.pay(up(r.amount!),day(r.deadline!)):T.nothingMore(day(r.deadline!)),[basis,...(later>0?[T.later(up(later))]:[]),more],penalty);
}

/** A money box that hands its value over once the reader pauses, leaves it or presses Enter. Until then the last answer is faded, not updated. */
function MoneyField({label,hint,value,onCommit,onEditing,signed}:{label:string;hint?:string;value:string;onCommit(text:string):void;onEditing(on:boolean):void;signed?:boolean}){
 const id=useId(),[text,setText]=useState(value),timer=useRef<ReturnType<typeof setTimeout>>(undefined),pending=useRef<string|null>(null);
 const commit=()=>{clearTimeout(timer.current);if(pending.current==null)return;onCommit(pending.current);pending.current=null;onEditing(false);};
 const latest=useRef(commit);latest.current=commit;
 useEffect(()=>()=>latest.current(),[]);
 return <fieldset><label className="lab" htmlFor={id}>{label}</label>
  <MoneyInput id={id} cents signed={signed} describedBy={hint?`${id}-hint`:undefined} value={text} onBlur={commit} onEnter={commit}
   onChange={t=>{setText(t);pending.current=t;onEditing(true);clearTimeout(timer.current);timer.current=setTimeout(()=>latest.current(),1200);}}/>
  {hint&&<p className="hint" id={`${id}-hint`}>{hint}</p>}</fieldset>;
}

export function EstimatedPayment({rules,status,today,answers:a,onAnswers}:{rules:EstimatedRules;status:Status;today:string;answers:Answers;onAnswers(change:(a:Answers)=>Answers):void}){
 const [editing,setEditing]=useState(false),d=describe(rules,status,today,a);
 if(!d)return null;
 const set=(change:Partial<Answers>)=>onAnswers(x=>({...x,...change}));
 const row=(id:number,change:Partial<Row>)=>onAnswers(x=>({...x,rows:x.rows.map(r=>r.id===id?{...r,...change}:r)}));
 const {year,last,first,y}=d,money={onEditing:setEditing};
 return <Card data-label={T.label}>
  <div aria-live="polite" aria-atomic="true"><FadedOutput ready={!editing}>
   <Takeaway>{d.title}</Takeaway>
   <p className="ui-caption">{d.why}</p>
   {d.penalty&&<StatusMessage kind="estimated">{d.penalty}</StatusMessage>}
  </FadedOutput></div>
  <div className="tax-pick est-pick">
   <ChoiceButtons legend={F.fullYear(last)} options={YES_NO} value={a.fullYear} onChange={fullYear=>set({fullYear})}/>
   <MoneyField {...money} label={F.tax(last)} hint={F.taxHint} value={a.tax} onCommit={tax=>set({tax})}/>
   {moneyValue(a.tax)===0
    ?<ChoiceButtons legend={F.citizen(last)} options={YES_NO} value={a.citizen} onChange={citizen=>set({citizen})}/>
    :<MoneyField {...money} signed label={F.agi(last)} hint={F.agiHint} value={a.agi} onCommit={agi=>set({agi})}/>}
   <MoneyField {...money} label={F.withheld(year)} hint={F.withheldHint} value={a.withheld} onCommit={withheld=>set({withheld})}/>
   <ChoiceButtons legend={F.paid(year)} options={[{value:'no',label:F.none},{value:'yes',label:F.some}]} value={a.paid} onChange={paid=>set({paid})} hint={F.paidHint(year,last)}/>
   {a.paid==='yes'&&<div className="est-rows">
    {a.rows.map((r,n)=><div className="est-row" key={r.id}>
     <MoneyField {...money} label={F.amount(n+1)} value={r.amount} onCommit={amount=>row(r.id,{amount})}/>
     <fieldset><label className="lab" htmlFor={`est-date-${r.id}`}>{F.date(n+1)}</label>
      <input id={`est-date-${r.id}`} className="est-date" type="date" min={first} max={y.skipJanuaryBy} value={r.date} onChange={e=>row(r.id,{date:e.target.value})}/></fieldset>
     {a.rows.length>1&&<button type="button" className="est-link" aria-label={F.remove(n+1)} onClick={()=>onAnswers(x=>({...x,rows:x.rows.filter(q=>q.id!==r.id)}))}>Remove</button>}
    </div>)}
    <button type="button" className="est-link" onClick={()=>onAnswers(x=>({...x,rows:[...x.rows,{id:Math.max(...x.rows.map(r=>r.id))+1,amount:'',date:''}]}))}>{F.add}</button>
    {d.badDate&&<StatusMessage kind="missing">{d.badDate}</StatusMessage>}
    {d.future&&<StatusMessage>{T.future}</StatusMessage>}
   </div>}
   <p className="hint est-scope">{F.statuses}</p>
  </div>
 </Card>;
}

/** The method, sources and limits, for the page's one Fine print. */
export function EstimatedFinePrint({rules,today}:{rules:EstimatedRules;today:string}){
 const year=taxYearOn(rules,today);if(year==null)return null;
 const y=rules[year],last=year-1,f=T.fine;
 return <li><b>{T.label}</b><ul>
  <li>{f.method(year,last,y.currentYearPercent,y.priorYearPercent,y.higherIncomePercent,dollars(y.agiThreshold))}</li>
  <li>{f.parts(y.deadlines.map(day))}</li>
  <li>{f.small(dollars(y.smallBalance))}</li>
  <li>{f.uneven}</li>
  <li>{`${T.january(year,day(y.skipJanuaryBy))} ${y.skipJanuaryNote}`}</li>
  <li>{f.line24(last)}</li>
  <li>{f.changed(year,last)}</li>
  <li>{f.out}</li>
  <li>{f.scope}</li>
  <li>{f.sources(day(y.readOn))}{y.sources.map((s,n)=><span key={s.url}>{n?'; ':''}<a href={s.url} target="_blank" rel="noopener noreferrer">{s.covers}</a></span>)}.</li>
 </ul></li>;
}
