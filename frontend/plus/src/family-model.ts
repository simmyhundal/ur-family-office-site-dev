// Family (the family tab). Pure figures from an invented block in the page data; nothing here reads real accounts.
// Ported from docs/mocks/mothership-v2.html. Information, not investment advice.
export type Person={id:string;name:string;sub:string;accts:number};
// A home is either the demo's purchase history (price, idx, down, pay...) or a manual estimate (value only, owner-typed).
// A rental also has rent: a year's rent received, net of costs; it counts as money out of the home.
// A home you live in saves rent: rent_saved_monthly as typed, else 0.4% of its value a month (src/ufo/family.py rent_saved_at).
export type Home={p:string;name:string;yr?:number;price?:number;idx?:number;value?:number;bal:number;down?:number;pay?:number;payYrs?:number;tax?:number;rent?:number;rent_saved_monthly?:number;kind?:'commercial'};
// A private business stake from the local config: value = net revenue x multiple x ownership, never an appraisal.
export type Stake={p:string;name:string;pct:number;rev:number;mult:number;value:number;placeholder?:boolean;asof?:string};
export type Bank={p:string;name:string;balance:number;asof?:string};
export type Biz={p:string;name?:string;value:number;rev:number;mult:number;cash:number;gap:number;start:number};
export type Perf={fam:number;vti:number;mix?:number};
export type Advisor={p:string;value:number;fee:number;years:number[];gross:number[];mix:number[];mixCost:number};
/** One asset outside the investment accounts, graded in Python (src/ufo/family.py asset_rows) with the same IRR and
 * benchmark functions as an account. bench: per benchmark symbol. Banks carry value only. */
export type AssetBench={irr:number|null;excess:number|null;end:number|null;note?:string};
export type FamilyAsset={id:string;kind:'home'|'rental'|'commercial'|'business'|'bank'|'crypto';name:string;p:string;owner:string;value:number;irr?:number|null;since?:string;put_in?:number;sale?:{proceeds:number;destination?:string|null;deposit_date?:string};rent_saved?:{monthly:number;estimated:boolean};bench?:Record<string,AssetBench>;asof?:string};
/** Overview for a set of people (src/ufo/family.py views): key = selected ids sorted and joined by '+'. Same shape as Overview. */
/** years (optional): value by money-map class at each year's last point on the line (src/ufo/family.py year_ends); the classes add up to the line there. */
export type YearEnd={date:string;by:Partial<Record<Kind,number>>};
/** A real household's view counts every asset from the first date it is known (src/ufo/family.py measured_holdings), so each window may carry the Sharpe of the whole line. */
export type FamilyView={years?:YearEnd[];irr:number|null;value:number;months:string[];values:number[];estimated:boolean[];benchmarks:Record<string,import('./types').Benchmark>;windows:Record<string,import('./types').OverviewWindow>};
/** pubName: what the money map and yearly columns call the investment-account class, by pubName() below; filled in by familyOf(). */
/** The household's own people, when it is a couple (issue 1016): `ids` are the partners (the first is "You"), `label` is what a sentence calls them
 * together ("Alex & Sam"). A joint item has `p: 'joint'`: it counts once, in full, whenever either partner is shown. `jointAccts` is how many of
 * the investment accounts are joint. Without a couple, the first person is the whole household, as before. */
export type Couple={ids:string[];label:string;jointAccts?:number};
export type FamilyData={couple?:Couple;/** Whose each investment account is, by label (person ids; a joint account lists both). Without it every account is the first person's. */account_people?:Record<string,string[]>;investment_accounts?:import("./details-model").Entity[];pubName?:string;views?:Record<string,FamilyView>;assets?:FamilyAsset[];crypto?:{p:string;name:string;flows:[string,number][];value:number}[];stock?:Stock[];people:Person[];base:Record<string,{pub:number;cash:number;cry:number}>;perf?:Record<string,Perf>;homes:Home[];biz?:Biz;stakes?:Stake[];banks?:Bank[];advisor?:Advisor;now:number;asof?:string;invented?:boolean};
/** Vested company stock (RSUs, issue 552), as src/ufo/company_stock.py figures it from the What if's tax defaults. A lot is the shares that vested on one day. */
export type StockLot={vested:string;shares:number;vest_price:number;basis:number;value:number;gain:number;long_term_on:string;is_long_term:boolean;tax_now:number;tax_long:number};
export type Stock={p:string;name:string;ticker:string;price:number;shares:number;value:number;basis:number;gain:number;tax_now:number;tax_long:number;rates:{short:number;long:number};asof:string;long_term_first:string|null;long_term_last:string|null;lots:StockLot[]};
export type Selection={on:Record<string,boolean>};
/** The household's own people: the couple's partners, else the first person alone. */
export const ownIds=(d:FamilyData):string[]=>d.couple?.ids??(d.people[0]?[d.people[0].id]:[]);
/** Any of the household's own people shown. */
export const ownOn=(d:FamilyData,on:Record<string,boolean>)=>ownIds(d).some(id=>on[id]);
/** All of the household's own people shown (the whole household's accounts, not a share of them). */
export const ownAllOn=(d:FamilyData,on:Record<string,boolean>)=>ownIds(d).every(id=>on[id]);
/** What a sentence calls the household's own people together: "Alex & Sam" for a couple, else the first person's `sub` (or name). */
export const householdName=(d:FamilyData)=>d.couple?.label||d.people[0]?.sub||d.people[0]?.name||'Your household';
/** Is an item shown for this selection? A joint item (`p: 'joint'`) is shown, once and in full, whenever either partner is. */
export const shows=(d:FamilyData,on:Record<string,boolean>,p:string)=>p==='joint'?ownOn(d,on):!!on[p];
/** Is one of the household's own investment accounts shown? By its label's owners; with no owner list it is the first person's. */
export function accountShown(d:FamilyData,on:Record<string,boolean>,label:string){
 const who=d.account_people?.[label];
 return who?who.some(id=>on[id]):!!on[d.people[0]?.id];
}
/** The one shown partner that carries the joint money in the money map's per-person columns, so it is counted once (the first on). */
export const jointHolder=(d:FamilyData,on:Record<string,boolean>)=>d.base.joint?ownIds(d).find(id=>on[id]):undefined;
/** All tabs keep at least one owner selected. */
export function toggleOwner(s:Selection,id:string):Selection{
 const on={...s.on,[id]:!s.on[id]};
 return Object.values(on).some(Boolean)?{on}:s;
}
export const TYPES=[{k:'pub',name:'Investments',c:'var(--a-pub)'},{k:'biz',name:'Family business',c:'var(--a-biz)'},{k:'re',name:'Real estate',c:'var(--a-re)'},{k:'cash',name:'Bank cash',c:'var(--a-cash)'},{k:'cry',name:'Crypto',c:'var(--a-cry)'}] as const;
export type Kind=typeof TYPES[number]['k'];
/** The one rule for what the investment-account class is called, used by every consumer (money map, yearly columns, drill-downs, fine print):
 * "Stocks and bonds" when the holdings include both, "Stocks" when only stocks, "Bonds" when only bonds, from each account's holdings by class
 * (the asset mix: US stocks, international, world, balanced, bonds). A balanced fund is both; vested company stock (`hasStock`) is stocks. Cash,
 * annuities and unclassified holdings are neither; with nothing classified at all the neutral word is "Investments". */
export function pubName(entities:{kind?:string;holdings?:{by_class?:Record<string,number>}}[]|undefined,hasStock=false):string{
 let stocks=hasStock,bonds=false;
 for(const e of entities??[]){
  if(e.kind&&e.kind!=='account')continue;
  const by=e.holdings?.by_class??{},has=(k:string)=>(by[k]??0)>0;
  if(has('us_stock')||has('intl_stock')||has('global_stock')||has('balanced'))stocks=true;
  if(has('bonds')||has('balanced'))bonds=true;
 }
 return stocks&&bonds?'Stocks and bonds':stocks?'Stocks':bonds?'Bonds':'Investments';
}
/** The class name for a whole page: its family block's if it has one, else from the page's own account holdings (a Plus page without a family file too). */
export const pubNameOf=(d:{entities?:{kind?:string;holdings?:{by_class?:Record<string,number>}}[];family?:{pubName?:string;stock?:unknown[]}})=>d.family?.pubName??pubName(d.entities,!!d.family?.stock?.length);
const named=new WeakMap<object,FamilyData>();
/** The page's family block with its class name filled in from the page's account holdings (cached per block). Undefined without one. */
export function familyOf(d:unknown):FamilyData|undefined{
 if(!hasFamily(d))return undefined;
 const f=d.family;let got=named.get(f);
 if(!got){got=f.pubName?f:{...f,pubName:pubNameOf(d as never)};named.set(f,got);}
 return got;
}

export const usd=(n:number)=>(n<0?'−':'')+'$'+Math.abs(Math.round(n)).toLocaleString('en-US');
export const usdM=(n:number)=>Math.abs(n)>=1e6?'$'+(n/1e6).toFixed(2)+' million':usd(n);
export const usdK=(n:number)=>{const a=Math.abs(n);return a>=999500?'$'+(n/1e6).toFixed(2)+'M':a>=1e3?'$'+Math.round(n/1e3)+'K':usd(n);};
export const pct=(r:number)=>(r<0?'−':'')+Math.abs(r*100).toFixed(1)+'%';
export const words=(s:string)=>s.trim().split(/\s+/).filter(Boolean).length;

export function irr(fl:[number,number][]):number{
 const daily=new Map<number,number>();
 for(const [t,a] of fl)daily.set(t,(daily.get(t)??0)+a);
 const flows=[...daily].filter(([,a])=>a!==0).sort(([a],[b])=>a-b);
 if(!flows.some(([,a])=>a<0)||!flows.some(([,a])=>a>0))return NaN;
 const f=(r:number)=>flows.reduce((s,[t,a])=>s+a*Math.pow(1+r,(r<0?flows.at(-1)![0]:flows[0][0])-t),0);
 let lo=-.999999999,hi=1;
 while(f(lo)*f(hi)>0&&hi<1e6)hi*=4;
 if(f(lo)*f(hi)>0)return NaN;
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
export const kinds=(d?:{pubName?:string})=>TYPES.map(t=>({...t,name:t.k==='pub'?d?.pubName??t.name:t.name}));
/** Overview's yearly columns (shared TimeSeriesChart `columns`): each year end's value split into the money map's classes, in their order and colours. */
export const yearColumns=(years:YearEnd[]|undefined,d?:{pubName?:string})=>years?.map(y=>({date:y.date,segments:kinds(d).map(t=>({key:t.k,label:t.name,color:t.c,value:y.by[t.k]??0})).filter(x=>x.value>0)}));
/** Company stock is public shares: it counts in Public markets, beside the investment accounts (base.pub stays the accounts alone). */
export const stockValue=(d:FamilyData,p:string)=>(d.stock??[]).filter(x=>x.p===p).reduce((t,x)=>t+x.value,0);
/** One person's money by class. With `on` (the selection), the joint money (`base.joint`) is added to the one partner who carries it, so a
 * column per shown person adds up to the right total (never counted twice). */
export function amounts(d:FamilyData,p:string,on?:Record<string,boolean>):Amounts{
 const b=d.base[p]??{pub:0,cash:0,cry:0},j=on&&d.base.joint&&jointHolder(d,on)===p?d.base.joint:{pub:0,cash:0,cry:0};
 return {pub:b.pub+j.pub+stockValue(d,p),biz:bizValue(d,p),re:d.homes.filter(h=>h.p===p).reduce((t,h)=>t+homeEq(h),0),cash:b.cash+j.cash,cry:b.cry+j.cry};
}
/** The total of the household a person belongs to, as the money map would show it with everyone in it: the couple's own people and their
 * joint money for a partner, else the person alone. */
export function householdTotal(d:FamilyData,p:string){
 const own=ownIds(d);
 if(!own.includes(p))return sum(amounts(d,p));
 const on=Object.fromEntries(own.map(id=>[id,true]));
 return own.reduce((t,id)=>t+sum(amounts(d,id,on)),0);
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
/** A person's name in a sentence: "You", "Sam" (the role in a button's label, "Sam (partner)", dropped), "Mom & Dad". */
export const shortName=(p:{name:string})=>p.name.replace(/\s*\(.*\)\s*$/,'');
/** Who a selection is, in words, for every combination of people (issue 1016). The household's own people (You, then a partner) read by role,
 * the others by name: the whole family; "You"; "Sam" (a partner alone); "You & Sam" (the couple, "Your household"); "Mom & Dad"; or a list.
 * title: a heading ("Whole family", "You & Sam"); subject: starts a sentence ("Sam’s money is"); possessive: before "assets"
 * ("your", "Sam’s", "Mom & Dad’s", "family"); label: after "for" ("Your family", "You", "Sam"). */
export function whoWords(d:FamilyData,on:Record<string,boolean>){
 const ps=d.people.filter(p=>on[p.id]),own=ownIds(d),mine=ps.filter(p=>own.includes(p.id)),others=ps.filter(p=>!own.includes(p.id));
 const all=ps.length===d.people.length&&ps.length>1,first=d.people[0]?.id;
 const names=ps.map(shortName),list=names.length>1?names.slice(0,-1).join(', ')+' & '+names[names.length-1]:names[0]??'';
 const couple=mine.length>1&&!others.length;
 const sole=ps.length===1?ps[0]:undefined;
 const possessive=all||(mine.length&&others.length)?'family':!mine.length?`${others.map(shortName).join(' & ')}’s`:mine.some(p=>p.id===first)?'your':`${shortName(mine[0])}’s`;
 const title=all?'Whole family':list;
 const subject=all?'The whole family is':couple?'Your household is':sole&&sole.id===first?'Your money is':sole&&own.includes(sole.id)?`${shortName(sole)}’s money is`:`${names.join(' and ')} ${ps.length>1||/ & /.test(list)?'are':'is'}`;
 const label=all||(mine.length&&others.length)?'Your family':possessive==='your'?'You':list;
 return {all,title,subject,possessive,label,households:(mine.length?1:0)+others.length};
}