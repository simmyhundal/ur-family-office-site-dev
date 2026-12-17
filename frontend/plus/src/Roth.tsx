import {Insight} from './ui/Evidence';
import {BandChart,type Band} from './ui/charts';
import {COPY} from './copy';
import {useState} from 'react';
import {Card,CheckRow,Disclosure,MetricPair,NumberField,SelectField,SliderField,StatusMessage,Takeaway} from './ui/components';
import {Info} from './ui/definitions';
import {money,percent} from './ui/format';
import {scenario,type Income,type Rate,type TaxData,type PretaxAccount} from './tax-model';
import {barLayout,barScale,breakEvenLine,convert,convertOrKeep,compare,gainsLine,snapPoints,taxedPart,verdict,lineSeries,
 BASIS_TIP,EXAMPLE_WITHDRAW_RATE,NEXT_YEAR,THIS_YEAR,WITHDRAW_TIP,CONSIDER,CHECKLIST} from '../../../site/js/roth-model.mjs';

type Accounts=NonNullable<TaxData['roth']>;
type Props={data:Accounts;rate:Rate;inv:Income|null};
const clamp=(x:number,max:number,min=0)=>Math.max(min,Math.min(x,max));

export function RothCheck(props:Props){
 const accounts=props.data.accounts.filter(a=>a.balance>=1);
 const [id,select]=useState('');
 const account=accounts.find(a=>a.id===id)??accounts[0];
 return <Card className="roth-check" data-label="Roth conversion check">
  <h2 className="ui-sr">Roth conversion check</h2>
  {!account?<StatusMessage kind="missing">No traditional IRA or 401(k) balance available to model.</StatusMessage>:<>
   <SelectField label="Conversion account" value={account.id} options={accounts.map(a=>({value:a.id,label:a.label+' · '+money(a.balance)}))} onChange={select}/>
   <Conversion key={account.id} {...props} account={account}/>
  </>}
 </Card>;
}

function Conversion({data,account,rate,inv}:Props&{account:PretaxAccount}){
 const max=Math.floor(account.balance),owner=account.owner;
 const pool=owner?data.accounts.filter(a=>a.owner===owner):[account];
 const ira=pool.reduce((n,a)=>n+(a.kind==='ira'?a.balance:0),0);
 const existing=owner?data.rothBalances[owner]:undefined;
 const current=inv?scenario(rate.status,rate.pay,inv):null;
 const [income,setIncome]=useState(Math.max(0,rate.pay+(current?.ordInv??0)));
 const [gains,setGains]=useState(Math.max(0,current?.pref??0));
 const [later,setLater]=useState<number|null>(null);
 const [basis,setBasis]=useState(0),[state,setState]=useState(0);
 const [years,setYears]=useState(20),[growth,setGrowth]=useState(6);
 const [withdraw,setWithdraw]=useState(EXAMPLE_WITHDRAW_RATE*100),[outside,setOutside]=useState(true);
 const [amount,setAmount]=useState(Math.min(max,10000));
 const [confirmed,setConfirmed]=useState(!!inv);
 const status=rate.status,share=taxedPart(1,[account],pool,basis);
 const snaps=snapPoints({year:THIS_YEAR,status,ordinary:income,taxedShare:share},max);
 const input={status,gains,amount,taxed:taxedPart(amount,[account],pool,basis),state:state/100};
 const now=convert({...input,year:THIS_YEAR,ordinary:income});
 const next=convert({...input,year:NEXT_YEAR,ordinary:later??income});
 const tax=now.extra+now.stateTax;
 const result=convertOrKeep({amount,taxed:input.taxed,tax,years,growth:growth/100,withdrawRate:withdraw/100,fromOutside:outside});
 const chart=barLayout(now,barScale(convert({...input,amount:max,taxed:max*share,year:THIS_YEAR,ordinary:income})));
 const end=Number(THIS_YEAR)+years;
 // The public Roth tool's own lines (C11), on the shared chart: a tax bill is a vertical step at its date, as on every sale chart.
 const line=lineSeries(result),flat=(v:number)=>({lo:v,mid:v,hi:v}),path=(k:'convert'|'keep')=>line.points.map((p,i,all)=>i<all.length-1?p[k]:k==='keep'?line.keepEnd:line.convertEnd);
 const band=(key:'convert'|'keep',label:string,role:Band['role'],before:NonNullable<Band['before']>):Band=>({key,label,role,lo:path(key),mid:path(key),hi:path(key),before});
 return <>
  {account.kind==='401k'&&<p className="ui-caption">Assumes a fully pre-tax plan that allows a rollover. Check eligibility with your plan.</p>}
  {!owner&&<p className="ui-caption">Owner unknown. Only this account is included in the IRA estimate.</p>}
  <p className="ui-caption">Leaving Taxes or changing accounts, pay or filing status resets this estimate.</p>
  <SliderField label="Amount to convert" prefix="$" min={0} max={max} value={amount} onChange={setAmount}/>
  <div className="rc-snaps">{snaps.map(s=><button type="button" key={s.key} aria-pressed={amount===s.amount} onClick={()=>setAmount(s.amount)}>{s.label} · {money(s.amount)}</button>)}
   <button type="button" aria-pressed={amount===max} onClick={()=>setAmount(max)}>All · {money(max)}</button></div>
  {!inv&&<CheckRow title="Use my income and gains estimates below" detail="Investment history is incomplete. Review the assumptions before comparing." checked={confirmed} onChange={setConfirmed}/>}
  {confirmed&&amount>0?<>
   <div aria-live="polite"><Takeaway>{verdict(result,end)}</Takeaway></div>
   <BandChart years={line.points.map(p=>Number(THIS_YEAR)+p.t)} highlight="convert" label={line.alt} bands={[
    band('convert','Convert','proposal',outside||tax<1?{}:{0:flat(amount)}),
    band('keep','Keep','portfolio',line.keepBeforeTax-line.keepEnd<1?{}:{[line.points.length-1]:flat(line.keepBeforeTax)})
   ]}/>
   <p className="ui-caption">{COPY.roth.events(tax,outside,line.keepBeforeTax-line.keepEnd,end)}</p>
   <Insight>{breakEvenLine(result)} Compare withdrawal rates under Edit assumptions and verify IRA basis before deciding.</Insight>
   <p className="ui-caption">At {percent(growth/100)} growth for {years} years and {percent(withdraw/100)} tax at withdrawal. {outside?'Keeping includes the invested tax savings. No tax credit assumed on losses.':'Tax comes out of the conversion. Any early withdrawal penalty is excluded.'}</p>
   <div><strong>{money(tax)} estimated tax in {THIS_YEAR}</strong> · {percent(now.effective)} of the conversion</div>
   <div className="rc-stack" role="img" aria-label={chart.alt}>{chart.segments.map(s=><span key={s.key} style={{left:s.left+'%',width:s.width+'%',background:s.key==='other'?'var(--line)':'var(--accent)',opacity:s.key==='other'?1:Math.min(1,.72+.05*(s.step??0))}}>{s.showLabel?s.label:''}</span>)}</div>
   <p className="ui-caption">Other income in gray · Taxable conversion in purple. State rate {percent(state/100)}. {gainsLine(now)}</p>
   <Disclosure title="Balances and tax details">
    <MetricPair left={{label:'Remaining in account',value:money(account.balance-amount)}} right={{label:existing==null?'Added to Roth':'Roth balance after',value:money((existing??0)+amount-(outside?0:tax))}}/>
    <p>{money(input.taxed)} taxable · {money(now.extra)} federal · {money(now.stateTax)} state</p>

   </Disclosure>
  </>:confirmed?<p>Choose an amount above zero to compare.</p>:null}
  <Disclosure title="Edit assumptions" defaultOpen={!inv}>
   <div className="rc-fields">
    <NumberField label="Ordinary income before conversion" prefix="$" min={0} value={income} onChange={v=>setIncome(Math.max(0,v))}/>
    <NumberField label="Long-term gains and qualified dividends" prefix="$" min={0} value={gains} onChange={v=>setGains(Math.max(0,v))}/>
    <NumberField label="Years to withdrawal" min={1} max={60} value={years} onChange={v=>setYears(Math.round(clamp(v,60,1)))}/>
    <NumberField label="Annual growth" unit="%" step={0.1} value={growth} onChange={v=>setGrowth(clamp(v,30,-50))}/>
    <NumberField label="Tax rate at withdrawal" info={<Info title="Withdrawal rate">{WITHDRAW_TIP}</Info>} unit="%" step={0.1} value={withdraw} onChange={v=>setWithdraw(clamp(v,100))}/>
    <NumberField label="State tax rate" unit="%" step={0.1} value={state} onChange={v=>setState(clamp(v,20))}/>
    {account.kind==='ira'&&<NumberField label="Owner’s after-tax IRA basis" prefix="$" info={<Info title="IRA basis">{BASIS_TIP}</Info>} min={0} max={ira} value={basis} onChange={v=>setBasis(clamp(v,ira))}/>}
   </div>
   <CheckRow title="Pay tax from outside savings" checked={outside} onChange={setOutside}/>
   <p className="ui-caption">Starts with the filing status and pay above and available investment income. Only visible accounts for this owner count.</p>
  </Disclosure>
  {confirmed&&amount>0&&<Disclosure title="Compare this year with next year">
   <NumberField label={NEXT_YEAR+' ordinary income'} prefix="$" min={0} value={later??income} onChange={v=>setLater(Math.max(0,v))}/>
   <p>{compare(now,next)} Estimated federal tax added · {THIS_YEAR} {money(now.extra)} · {NEXT_YEAR} {money(next.extra)}</p>
   <p className="ui-caption">Same conversion and gains, using {NEXT_YEAR} brackets.</p>
  </Disclosure>}
  <Disclosure title="How the estimate works"><p>Illustration only. No money moves. Uses the {THIS_YEAR} federal standard deduction, no credits, and a flat state rate that starts at zero. Excludes penalties. Verify all IRA balances and basis before relying on the result.</p>
   <ul>{[...CONSIDER,...CHECKLIST].map(line=><li key={line}>{line}</li>)}</ul></Disclosure>
 </>;
}
