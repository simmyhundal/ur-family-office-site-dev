export type Numeric=number|null|undefined;
const valid=(v:Numeric):v is number=>typeof v==='number'&&Number.isFinite(v);
export const money=(v:Numeric)=>valid(v)?new Intl.NumberFormat('en-US',{style:'currency',currency:'USD',maximumFractionDigits:0}).format(Math.round(v)||0):'—';
/** A plain number with thousands separators and at most `decimals` places: 817491 -> "817,491", 6.125 -> "6.125" (slider number boxes). */
export const groupedNumber=(v:Numeric,decimals=0)=>valid(v)?(Math.round(v*10**decimals)/10**decimals||0).toLocaleString('en-US',{maximumFractionDigits:decimals}):'';
/** Reads what someone typed into a number box ("$1,250,000", "6.125%") and clamps it to min..max; null when it is not a number. */
export function parseNumberInput(text:string,min=-Infinity,max=Infinity,decimals=0):number|null{
 const t=text.replace(/[\s,$%]/g,'');if(!/^-?(\d+\.?\d*|\.\d+)$/.test(t))return null;
 const v=Number(t);return Number.isFinite(v)?Math.min(max,Math.max(min,Math.round(v*10**decimals)/10**decimals)):null;
}
/** What a money box keeps of what was typed or pasted: digits, one point with cents if asked for, and a minus if asked for. */
export function moneyText(raw:string,{cents=false,signed=false}:{cents?:boolean;signed?:boolean}={}){
 const t=raw.trim(),[whole,...rest]=t.replace(/[^\d.]/g,'').split('.');
 return (signed&&/^[-−(]/.test(t)?'-':'')+whole.slice(0,cents?10:8)+(cents&&rest.length?'.'+rest.join('').slice(0,2):'');
}
/** The number in that text; null when there is none yet, so blank never reads as 0. */
export const moneyValue=(text:string)=>/\d/.test(text)?Number(text):null;
export const percent=(v:Numeric,signed=false)=>valid(v)?`${signed&&+(v*100).toFixed(1)>0?'+':''}${(+(v*100).toFixed(1)||0).toFixed(1)}%`:'—';
/** The same, for a value already in percent points (the engine's `gap_pp`, `volatility_pct`): 1.34 -> "+1.3%". */
export const percentPoints=(v:Numeric,signed=false)=>valid(v)?percent(v/100,signed):'—';
export const ratio=(v:Numeric)=>valid(v)?(+(v.toFixed(2))||0).toFixed(2):'—';
export const decimal=(v:Numeric)=>valid(v)?(+(v.toFixed(1))||0).toFixed(1):'—';
export const duration=(months:Numeric)=>valid(months)?`${(months/12).toFixed(1)} years`:'—';
/** `long` spells the month out, for a deadline in a sentence: "January 15, 2027". */
export function formatDate(day:string|null|undefined,precision:'month'|'day'|'long'='month'){
 if(!day)return '—';const monthly=/^\d{4}-\d{2}$/.test(day);const date=new Date((monthly?day+'-01':day)+'T00:00:00Z');
 if(!Number.isFinite(date.getTime()))return '—';
 return new Intl.DateTimeFormat('en-US',{month:precision==='long'?'long':'short',year:'numeric',...(!monthly&&precision!=='month'?{day:'numeric'} as const:{}),timeZone:'UTC'}).format(date);
}
export function moneyTick(v:number){const a=Math.abs(v);return `${v<0?'−':''}$${a>=1e6?`${+(a/1e6).toFixed(1)}m`:a>=1000?`${+(a/1000).toFixed(1)}k`:+a.toFixed(1)}`;}
export const comparisonTone=(v:Numeric,tolerance=.005)=>!valid(v)||Math.abs(v)<=tolerance?'neutral':v>0?'up':'down';
export const PERIODS=[['ytd','YTD'],['1y','1Y'],['3y','3Y'],['5y','5Y'],['inception','All']] as const;
/** Plain words for a period, for takeaway headlines: "over the past year", "since the start". */
export const periodWords=(period:string)=>({ytd:'so far this year','1y':'over the past year','3y':'over 3 years','5y':'over 5 years'} as Record<string,string>)[period]??'since the start';

/** One account or asset behind a total (Overview's tap-a-total breakdown, issue 550). */
export type BreakdownItem={label:string;value:number};
/** The lines of a tapped total in whole dollars, largest first, that add up to the total as shown (the largest remainders round up).
 * Lines worth exactly 0 are left out. null when the items do not make up the total (off by more than $1), so no breakdown is offered rather than a wrong one. */
export function breakdownLines(items:readonly BreakdownItem[],total:number):BreakdownItem[]|null{
 const real=items.filter(i=>Number.isFinite(i.value)&&i.value!==0);
 if(!real.length||!Number.isFinite(total)||Math.abs(real.reduce((s,i)=>s+i.value,0)-total)>1)return null;
 const floors=real.map(i=>Math.floor(i.value)),left=Math.round(total)-floors.reduce((s,v)=>s+v,0);
 if(left<0||left>real.length)return null;
 const out=floors.slice();
 real.map((i,n)=>[i.value-floors[n],n]).sort((a,b)=>b[0]-a[0]||a[1]-b[1]).slice(0,left).forEach(([,n])=>{out[n]+=1;});
 return real.map((i,n)=>({label:i.label,value:out[n]})).sort((a,b)=>Math.abs(b.value)-Math.abs(a.value));
}
