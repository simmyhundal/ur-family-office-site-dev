/** How fresh each account's balance is (shown beside the account's name in Details' first table). Dates are the account's own "as of"; today comes from the page data, never the clock. */
export type BalanceSource='link'|'export'|'statement'|'manual';
export type BalanceRow={label:string;value:number;as_of:string;source:BalanceSource};
/** `refresh_note`: what the Refresh button says on a page that cannot run the refresh itself (the installed app's saved report names its menu item). */
export type BalancesData={today:string;rows:BalanceRow[];refresh_note?:string};
/** Older than this many days is stale. */
export const STALE_DAYS=35;
/** Plain words for where a balance came from. */
export const SOURCE_WORDS:Record<BalanceSource,string>={link:'bank link',export:'export',statement:'statement',manual:'you entered'};
const day=(iso:string)=>/^\d{4}-\d{2}-\d{2}$/.test(iso)?Date.parse(iso+'T00:00:00Z'):NaN;
/** Whole days from `asOf` to `today`; null when either date is unreadable. Never negative. */
export function daysOld(asOf:string,today:string):number|null{const d=(day(today)-day(asOf))/864e5;return Number.isFinite(d)?Math.max(0,Math.round(d)):null;}
/** A balance with no readable date cannot be called fresh. */
export const isStale=(days:number|null)=>days==null||days>STALE_DAYS;
export type BalanceLine=BalanceRow&{days:number|null;stale:boolean};
export function balancesView(b:BalancesData){
 const rows:BalanceLine[]=b.rows.filter(r=>Number.isFinite(r.value)).map(r=>{const days=daysOld(r.as_of,b.today);return {...r,days,stale:isStale(days)};});
 const stale=rows.filter(r=>r.stale).length,total=rows.reduce((s,r)=>s+r.value,0);
 return {rows,total,stale,count:rows.length};
}
/** One account's freshness by its label (Details' first table): the date, where it came from in plain words, and whether it is stale. Null when the page has no row for it. */
export function freshnessFor(b:BalancesData|undefined,label:string){
 const r=b&&balancesView(b).rows.find(x=>x.label===label);
 return r?{asOf:r.as_of,today:b.today,source:SOURCE_WORDS[r.source],stale:r.stale,days:r.days}:null;
}
