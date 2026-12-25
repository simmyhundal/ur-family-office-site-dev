// The estimated federal tax payment and its next deadline (issue 1175): a port of src/ufo/performance/estimated_tax.py, because the
// answers are typed on the page and the date is the reader's. Every figure and date comes from that file's table (`estimatedTax` in the
// tax data); none is written here. tests/fixtures/estimated-tax-parity.json holds the two to the same results.
/** One tax year's published figures. Shares are whole percents. */
export type YearRules={deadlines:string[];skipJanuaryBy:string;skipJanuaryNote:string;currentYearPercent:number;priorYearPercent:number;higherIncomePercent:number;
 agiThreshold:number;agiThresholdSeparate:number;smallBalance:number;readOn:string;sources:{covers:string;url:string}[]};
export type EstimatedRules=Record<string,YearRules>;
export type Payment=readonly [date:string,amount:number];
const FILING=['mfj','single','hoh','mfs','qss'];
/** null is "not given"; 0 is a real zero. Dates are ISO days; amounts are dollars, to the cent. */
export type EstimatedInput={taxYear:number;status:string|null;today:string;projectedTax:number|null;/** Nothing is left out of `projectedTax`. */projectionComplete:boolean;
 withholding:number|null;payments:readonly Payment[]|null;priorTax:number|null;priorAgi:number|null;priorFullYear:boolean|null;citizenOrResident:boolean|null;farmingOrFishing?:boolean};
export type MissingKey='filing_status'|'last_year_full_year'|'last_year_tax'|'last_year_agi'|'citizen_or_resident'|'projected_tax'|'withholding'|'estimated_payments'|'tax_year'|'farming_or_fishing';
export type Basis='current_year_90'|'last_year_100'|'last_year_110'|'no_tax_last_year'|'under_1000';
export type NoAmount={status:'needs_input'|'year_not_available'|'out_of_scope';missing:MissingKey[]};
export type Estimate={status:'due'|'nothing_due'|'not_required'|'after_last_deadline';basis:Basis;required:number;withholding:number|null;made:number|null;paidTotal:number|null;
 remaining:number;deadline:string|null;amount:number|null;/** Past due dates by which too little had been paid. */short:string[];notes:string[]};

/** Whole cents, so nothing is lost to binary fractions. */
function cents(v:number|null,signed=false):number|null{
 if(v==null)return null;
 if(!Number.isFinite(v)||(v<0&&!signed))throw new RangeError('An amount must be a number, zero or more.');
 return Math.round(v*100);
}
export function estimatedTax(rules:EstimatedRules,i:EstimatedInput):Estimate|NoAmount{
 if(i.status!=null&&!FILING.includes(i.status))throw new RangeError('Unknown filing status.');
 const projected=cents(i.projectedTax),withheld=cents(i.withholding),lastTax=cents(i.priorTax),lastAgi=cents(i.priorAgi,true);
 const paid=i.payments?.map(([day,amount])=>[day,cents(amount)!] as const)??null;
 const y=rules[String(i.taxYear)];
 if(!y)return {status:'year_not_available',missing:['tax_year']};
 if(i.farmingOrFishing)return {status:'out_of_scope',missing:['farming_or_fishing']};

 const counted=paid?.filter(([day])=>day<=i.today)??null,sum=(rows:readonly (readonly [string,number])[])=>rows.reduce((t,[,a])=>t+a,0);
 const result=(status:Estimate['status'],basis:Basis,required:number,more:{remaining?:number;deadline?:string;amount?:number;short?:string[];extra?:string[]}={}):Estimate=>{
  const made=counted&&sum(counted),notes=[...more.extra??[],'regular_method','federal_only'];
  if(paid&&counted!.length!==paid.length)notes.push('future_payment');
  if(status!=='not_required'&&i.today<=y.skipJanuaryBy)notes.push('january_skip');
  const usd=(c:number|null|undefined)=>c==null?null:c/100;
  return {status,basis,required:required/100,withholding:usd(withheld),made:usd(made),paidTotal:made==null||withheld==null?null:(made+withheld)/100,
   remaining:(more.remaining??0)/100,deadline:more.deadline??null,amount:usd(more.amount),short:more.short??[],notes};
 };
 if(i.priorFullYear&&lastTax===0&&i.citizenOrResident)return result('not_required','no_tax_last_year',0,{amount:0});

 const complete=projected!=null&&i.projectionComplete;
 // Last year counts only when it covered 12 months. With no tax and no citizen or resident status all year, the zero is not relied on.
 const usePrior=i.priorFullYear!==false&&!(lastTax===0&&i.citizenOrResident===false);
 const missing:MissingKey[]=[];
 if(i.priorFullYear==null)missing.push('last_year_full_year');
 if(usePrior){
  if(i.status==null)missing.push('filing_status');
  if(lastTax==null)missing.push('last_year_tax');
  else if(lastTax===0&&i.citizenOrResident==null)missing.push('citizen_or_resident');
  if(lastAgi==null&&lastTax!==0)missing.push('last_year_agi');
 }else if(!complete)missing.push('projected_tax');
 if(withheld==null)missing.push('withholding');
 if(counted==null)missing.push('estimated_payments');
 if(missing.length||withheld==null||counted==null)return {status:'needs_input',missing};
 if(complete&&projected-withheld<y.smallBalance*100)return result('not_required','under_1000',0,{amount:0});

 const extra:string[]=[],choices:[required:number,basis:Basis][]=[],share=(c:number,percent:number)=>Math.ceil(c*percent/100);
 if(usePrior){
  const line=i.status==='mfs'?y.agiThresholdSeparate:y.agiThreshold,higher=lastAgi!=null&&lastAgi>line*100;
  choices.push([share(lastTax!,higher?y.higherIncomePercent:y.priorYearPercent),higher?'last_year_110':'last_year_100']);
  extra.push('joint_separate');
 }
 if(complete)choices.push([share(projected,y.currentYearPercent),'current_year_90']);
 else extra.push('projection_incomplete');
 const [required,basis]=choices.reduce((a,b)=>b[0]<a[0]?b:a);

 // Withholding counts a quarter at each date, so estimated payments must cover the rest in equal parts.
 const gap=Math.max(required-withheld,0),made=sum(counted),remaining=Math.max(gap-made,0),dueThrough=(quarters:number)=>Math.ceil(gap*quarters/4);
 const short=y.deadlines.filter((d,n)=>d<i.today&&sum(counted.filter(([day])=>day<=d))<dueThrough(n+1));
 const next=y.deadlines.findIndex(d=>i.today<=d);
 if(next<0)return result('after_last_deadline',basis,required,{remaining,short,extra:[...extra,'after_last_deadline']});
 const amount=Math.max(dueThrough(next+1)-made,0);
 return result(amount>0?'due':'nothing_due',basis,required,{remaining,deadline:y.deadlines[next],amount,short,extra});
}

/** The reader's own calendar day. */
export function localToday(now=new Date()){
 return `${now.getFullYear()}-${String(now.getMonth()+1).padStart(2,'0')}-${String(now.getDate()).padStart(2,'0')}`;
}
/** The tax year whose payments are still ahead on `today`: in early January that is the year just ended. After the last known deadline, the latest year in the table. */
export function taxYearOn(rules:EstimatedRules,today:string):number|null{
 const years=Object.keys(rules).map(Number).sort((a,b)=>a-b);
 return years.find(y=>today<=rules[y].deadlines.at(-1)!)??years.at(-1)??null;
}
