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
export const percent=(v:Numeric,signed=false)=>valid(v)?`${signed&&+(v*100).toFixed(1)>0?'+':''}${(+(v*100).toFixed(1)||0).toFixed(1)}%`:'—';
export const ratio=(v:Numeric)=>valid(v)?(+(v.toFixed(2))||0).toFixed(2):'—';
export const decimal=(v:Numeric)=>valid(v)?(+(v.toFixed(1))||0).toFixed(1):'—';
export const duration=(months:Numeric)=>valid(months)?`${(months/12).toFixed(1)} years`:'—';
export function formatDate(day:string|null|undefined,precision:'month'|'day'='month'){
 if(!day)return '—';const monthly=/^\d{4}-\d{2}$/.test(day);const date=new Date((monthly?day+'-01':day)+'T00:00:00Z');
 if(!Number.isFinite(date.getTime()))return '—';
 return new Intl.DateTimeFormat('en-US',{month:'short',year:'numeric',...(!monthly&&precision==='day'?{day:'numeric'} as const:{}),timeZone:'UTC'}).format(date);
}
export function moneyTick(v:number){const a=Math.abs(v);return `${v<0?'−':''}$${a>=1e6?`${+(a/1e6).toFixed(1)}m`:a>=1000?`${+(a/1000).toFixed(1)}k`:+a.toFixed(1)}`;}
export const comparisonTone=(v:Numeric,tolerance=.005)=>!valid(v)||Math.abs(v)<=tolerance?'neutral':v>0?'up':'down';
export const PERIODS=[['ytd','YTD'],['1y','1Y'],['3y','3Y'],['5y','5Y'],['inception','All']] as const;
/** Plain words for a period, for takeaway headlines: "over the past year", "since the start". */
export const periodWords=(period:string)=>({ytd:'so far this year','1y':'over the past year','3y':'over 3 years','5y':'over 5 years'} as Record<string,string>)[period]??'since the start';
