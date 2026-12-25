// What is behind each group total on Overview's money map (issue 550): the accounts and assets of each kind, from the same
// figures that make the total (family-model's amounts), so a tapped total adds up. Pure; invented data in tests.
import {accountShown,hasHistory,homeEq,jointHolder,kinds,ownIds,people,shows,type FamilyData,type Selection} from './family-model';
import type {OverviewWindow} from './types';
import type {BreakdownItem} from './ui/format';

/** The household's own accounts and their current values, from any period's breakdown (a value does not change with the period). */
function accountValues(windows?:Record<string,OverviewWindow>):BreakdownItem[]{
 const w=windows?.inception??Object.values(windows??{}).find(x=>x.sources?.parts?.length);
 return (w?.current?.sources??w?.sources)?.parts?.map(p=>({label:p.label,value:p.value}))??[];
}
/** For each group of the money map (kind key), its lines. A person whose accounts are not listed in the page data (another household's)
 * is one line with their account count. A kind whose lines do not add up to its total is left out by the breakdown itself. */
export function kindBreakdowns(d:FamilyData,sel:Selection,windows?:Record<string,OverviewWindow>):Record<string,BreakdownItem[]>{
 const ps=people(d,sel),ids=new Set(ps.map(p=>p.id)),mine=ownIds(d),holder=jointHolder(d,sel.on),on=(p:string)=>shows(d,sel.on,p);
 // The household's own accounts are listed one by one when they add up to what the money map counts for the people shown (their own
 // accounts plus the joint ones, once); otherwise one line per person.
 const own=accountValues(windows).filter(i=>accountShown(d,sel.on,i.label)),ownTotal=ps.filter(p=>mine.includes(p.id)).reduce((t,p)=>t+(d.base[p.id]?.pub??0)+(p.id===holder?d.base.joint?.pub??0:0),0);
 const listed=own.length>0&&Math.abs(own.reduce((s,i)=>s+i.value,0)-ownTotal)<=1;
 const pub=ps.flatMap(p=>{
  const total=(d.base[p.id]?.pub??0)+(p.id===holder?d.base.joint?.pub??0:0);
  if(mine.includes(p.id)&&listed)return p.id===ps.find(x=>mine.includes(x.id))?.id?own:[];
  return total?[{label:`${p.name}’s investment accounts (${p.accts})`,value:total}]:[];
 });
 pub.push(...(d.stock??[]).filter(x=>ids.has(x.p)).map(x=>({label:`${x.name} (${x.ticker}), company stock`,value:x.value})));
 const stakes=(d.stakes??[]).filter(x=>ids.has(x.p)).map(x=>({label:x.placeholder?`${x.name}, estimated value`:x.name,value:x.value}));
 const biz=d.biz&&ids.has(d.biz.p)?[{label:d.biz.name??'The studio',value:d.biz.value}]:[];
 return {
  pub,
  biz:[...biz,...stakes],
  re:d.homes.filter(h=>ids.has(h.p)).map(h=>({label:hasHistory(h)?`${h.name}, equity`:`${h.name}, equity (estimated)`,value:homeEq(h)})),
  cash:(d.banks??[]).filter(b=>on(b.p)).map(b=>({label:b.name,value:b.balance})),
  cry:(d.crypto??[]).filter(c=>ids.has(c.p)).map(c=>({label:c.name,value:c.value})),
 } satisfies Record<ReturnType<typeof kinds>[number]['k'],BreakdownItem[]>;
}
