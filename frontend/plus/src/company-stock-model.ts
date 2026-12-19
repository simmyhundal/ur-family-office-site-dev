// Company stock (RSUs, issue 552): what the card shows, as plain figures. The value, gain and tax come from the page data
// (src/ufo/company_stock.py); the share of the household divides two figures already on the page. Information, not advice.
import {householdName,householdTotal,ownIds,type FamilyData,type Stock} from './family-model';
import {percent} from './ui/format';

/** More than this share of the household in one company earns the plain line on the card. */
export const CONCENTRATED=.1;
/** The holding's share of its owner's household: its value over the same household total the money map shows (Public markets includes it). null when that total is not above 0. */
export function holdingShare(d:FamilyData,s:Stock):number|null{
 const total=householdTotal(d,s.p);return total>0?s.value/total:null;
}
export const isConcentrated=(share:number|null)=>share!=null&&share>CONCENTRATED;
/** The household's name for the owner of a holding: "Alex & Sam" (the person's `sub`), else their name. */
export const ownerWords=(d:FamilyData,p:string)=>{if(ownIds(d).includes(p))return householdName(d);const o=d.people.find(x=>x.id===p);return o?.sub||o?.name||'the household';};
/** Tax saved by waiting until every lot is long-term, at today's price; never below 0. */
export const taxSaved=(s:Stock)=>Math.max(s.tax_now-s.tax_long,0);
/** The one plain line on the holding's share of the household: "Acme Corp is 22.0% of Alex & Sam’s money", with the paycheck remark above a tenth. null when there is no household total. Used by the stock-plan account in Details and the Company stock card. */
export function shareLine(d:FamilyData,s:Stock,withRemark=false):string|null{
 const share=holdingShare(d,s);
 return share==null?null:`${s.name} is ${percent(share)} of ${ownerWords(d,s.p)}’s money${withRemark&&isConcentrated(share)?', on top of the paycheck from it':''}`;
}
