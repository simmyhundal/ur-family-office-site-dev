// Family (the family tab). Pure figures from an invented block in the page data; nothing here reads real accounts.
// Ported from docs/mocks/mothership-v2.html. Information, not investment advice.
export type Person={id:string;name:string;sub:string;accts:number};
// A home is either the demo's purchase history (price, idx, down, pay...) or a manual estimate (value only, owner-typed).
// A rental also has rent: a year's rent received, net of costs; it counts as money out of the home.
// A home you live in saves rent: rent_saved_monthly as typed, else 0.4% of its value a month (src/ufo/family.py rent_saved_at).
export type Home={p:string;name:string;yr?:number;price?:number;idx?:number;value?:number;bal:number;down?:number;pay?:number;payYrs?:number;tax?:number;rent?:number;rent_saved_monthly?:number;kind?:'commercial'};
// A private business stake from the local config: value = net revenue x multiple x ownership, never an appraisal.
export type Stake={p:string;name:string;pct:number;rev:number;mult:number;value:number;placeholder?:boolean};
export type Bank={p:string;name:string;balance:number;asof?:string};
export type Biz={p:string;name?:string;value:number;rev:number;mult:number;cash:number;gap:number;start:number};
export type Perf={fam:number;vti:number;mix?:number};
export type Advisor={p:string;value:number;fee:number;years:number[];gross:number[];mix:number[];mixCost:number};
/** One asset outside the investment accounts, graded in Python (src/ufo/family.py asset_rows) with the same IRR and
 * benchmark functions as an account. bench: per benchmark symbol. Banks carry value only. */
export type AssetBench={irr:number|null;excess:number|null;end:number|null;note?:string};
export type FamilyAsset={id:string;kind:'home'|'rental'|'commercial'|'business'|'bank'|'crypto';name:string;p:string;owner:string;value:number;irr?:number|null;since?:string;put_in?:number;rent_saved?:{monthly:number;estimated:boolean};bench?:Record<string,AssetBench>;asof?:string};
/** Overview for a set of people (src/ufo/family.py views): key = selected ids sorted and joined by '+'. Same shape as Overview. */
/** years (optional): value by money-map class at each year's last point on the line (src/ufo/family.py year_ends); the classes add up to the line there. */
export type YearEnd={date:string;by:Partial<Record<Kind,number>>};
/** unmeasured: today's total of bank cash, business stakes and homes that have no history: in the last year's classes, never in the line, return or benchmark (src/ufo/family.py views). */
export type FamilyView={unmeasured?:number;years?:YearEnd[];irr:number|null;value:number;months:string[];values:number[];estimated:boolean[];benchmarks:Record<string,import('./types').Benchmark>;windows:Record<string,import('./types').OverviewWindow>};
export type FamilyData={views?:Record<string,FamilyView>;assets?:FamilyAsset[];crypto?:{p:string;name:string;flows:[string,number][];value:number}[];stock?:Stock[];people:Person[];base:Record<string,{pub:number;cash:number;cry:number}>;perf?:Record<string,Perf>;homes:Home[];biz?:Biz;stakes?:Stake[];banks?:Bank[];advisor?:Advisor;now:number;asof?:string;invented?:boolean};
/** Vested company stock (RSUs, issue 552), as src/ufo/company_stock.py figures it from the What if's tax defaults. A lot is the shares that vested on one day. */
export type StockLot={vested:string;shares:number;vest_price:number;basis:number;value:number;gain:number;long_term_on:string;is_long_term:boolean;tax_now:number;tax_long:number};
export type Stock={p:string;name:string;ticker:string;price:number;shares:number;value:number;basis:number;gain:number;tax_now:number;tax_long:number;rates:{short:number;long:number};asof:string;long_term_first:string|null;long_term_last:string|null;lots:StockLot[]};
export type Selection={on:Record<string,boolean>};
export const TYPES=[{k:'pub',name:'Stocks and funds',c:'var(--a-pub)'},{k:'biz',name:'Family business',c:'var(--a-biz)'},{k:'re',name:'Real estate',c:'var(--a-re)'},{k:'cash',name:'Bank cash',c:'var(--a-cash)'},{k:'cry',name:'Crypto',c:'var(--a-cry)'}] as const;
export type Kind=typeof TYPES[number]['k'];

export const usd=(n:number)=>(n<0?'−':'')+'$'+Math.abs(Math.round(n)).toLocaleString('en-US');
export const usdM=(n:number)=>Math.abs(n)>=1e6?'$'+(n/1e6).toFixed(2)+' million':usd(n);
export const usdK=(n:number)=>{const a=Math.abs(n);return a>=1e6?'$'+(n/1e6).toFixed(2)+'M':a>=1e3?'$'+Math.round(n/1e3)+'K':usd(n);};
export const pct=(r:number)=>(r<0?'−':'')+Math.abs(r*100).toFixed(1)+'%';
export const words=(s:string)=>s.trim().split(/\s+/).filter(Boolean).length;

export function irr(fl:[number,number][]):number{
 const f=(r:number)=>fl.reduce((s,[t,a])=>s+a/Math.pow(1+r,t),0);let lo=-.99,hi=5;if(f(lo)*f(hi)>0)return NaN;
 for(let i=0;i<200;i++){const m=(lo+hi)/2;if(f(lo)*f(m)<=0)hi=m;else lo=m;}return (lo+hi)/2;
}
export const homeVal=(h:Home)=>h.value??Math.round((h.price??0)*(h.idx??1)/100)*100;
export const homeEq=(h:Home)=>homeVal(h)-h.bal;
export const hasHistory=(h:Home)=>h.yr!==undefined&&h.down!==undefined&&h.pay!==undefined&&h.payYrs!==undefined&&h.tax!==undefined;
export const RENT_SAVED_RATE=.004;
/** A month's rent saved t years after purchase: the typed figure, or 0.4% of the value then (price grown evenly to today's). */
export function rentSavedAt(h:Home,t:number,T:number){
 if(h.rent_saved_monthly!=null)return h.rent_saved_monthly;
 const v=homeVal(h);return RENT_SAVED_RATE*(h.price&&T>0?h.price*Math.pow(v/h.price,t/T):v);
}
export function homeCash(h:Home,now:number){
 if(!hasHistory(h))return {cash:NaN,r:NaN};
 const yr=h.yr as number,down=h.down as number,pay=h.pay as number,payYrs=h.payYrs as number,tax=h.tax as number;
 const T=now-yr,fl:[number,number][]=[[0,-down]];let c=down;
 for(let k=0;k<T;k++){const part=Math.min(1,T-k),t=k+part/2;if(k<payYrs){fl.push([t,-pay*part]);c+=pay*part;}fl.push([t,-tax*part]);c+=tax*part;fl.push([t,(h.rent?h.rent:12*rentSavedAt(h,t,T))*part]);}
 fl.push([T,homeEq(h)]);return {cash:c,r:irr(fl)};
}
export function bizIrr(b:Biz,now:number,sweat:boolean){
 const T=now-b.start,fl:[number,number][]=[[0,-b.cash]];
 if(sweat)for(let k=0;k<T;k++){const p=Math.min(1,T-k);fl.push([k+p/2,-b.gap*p]);}
 fl.push([T,b.value]);return irr(fl);
}
export type Amounts=Record<Kind,number>;
export const bizValue=(d:FamilyData,p:string)=>(d.biz&&d.biz.p===p?d.biz.value:0)+(d.stakes??[]).filter(x=>x.p===p).reduce((t,x)=>t+x.value,0);
/** The money map's classes (one generic label each, the same on every tab). `d` is kept for callers. */
export const kinds=(_d?:FamilyData)=>TYPES.map(t=>({...t}));
/** Overview's yearly columns (shared TimeSeriesChart `columns`): each year end's value split into the money map's classes, in their order and colours. */
export const yearColumns=(years:YearEnd[]|undefined)=>years?.map(y=>({date:y.date,segments:TYPES.map(t=>({key:t.k,label:t.name,color:t.c,value:y.by[t.k]??0})).filter(x=>x.value>0)}));
/** Company stock is public shares: it counts in Public markets, beside the investment accounts (base.pub stays the accounts alone). */
export const stockValue=(d:FamilyData,p:string)=>(d.stock??[]).filter(x=>x.p===p).reduce((t,x)=>t+x.value,0);
export function amounts(d:FamilyData,p:string):Amounts{
 const b=d.base[p]??{pub:0,cash:0,cry:0};
 return {pub:b.pub+stockValue(d,p),biz:bizValue(d,p),re:d.homes.filter(h=>h.p===p).reduce((t,h)=>t+homeEq(h),0),cash:b.cash,cry:b.cry};
}
export const sum=(o:Record<string,number>)=>Object.values(o).reduce((a,b)=>a+b,0);
export const people=(d:FamilyData,s:Selection)=>d.people.filter(p=>s.on[p.id]);
export function advisorPaths(a:Advisor){
 const start=Math.round(a.value/a.gross.reduce((p,g)=>p*(1+g-a.fee),1)/1000)*1000;
 let x=start,m=start,fees=0;const pa=[x],pm=[m];
 a.gross.forEach((g,i)=>{fees+=x*a.fee;x*=1+g-a.fee;m*=1+a.mix[i]-a.mixCost;pa.push(x);pm.push(m);});
 return {start,fees,pa,pm};
}
/** Family appears only when the page data carries an invented block (never in a real household's page). */
export const hasFamily=(d:unknown):d is {family:FamilyData}=>!!d&&typeof d==='object'&&!!(d as {family?:unknown}).family;
export const viewKey=(on:Record<string,boolean>)=>Object.keys(on).filter(k=>on[k]).sort().join('+');
/** Who a selection is, in words: the whole family, You, or the names. */
export function whoWords(d:FamilyData,on:Record<string,boolean>){
 const ps=d.people.filter(p=>on[p.id]);const all=ps.length===d.people.length&&ps.length>1;
 return {all,title:all?'Whole family':ps.map(p=>p.name).join(' & '),subject:all?'The whole family is':ps.length===1&&ps[0].id===d.people[0].id?'Your money is':`${ps.map(p=>p.name).join(' & ')} ${ps.length>1?'are':'is'}`};
}
