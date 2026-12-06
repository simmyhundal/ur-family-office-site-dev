import {useState} from 'react';
import {Card,CardHeader,DataTable,DataQualityBadge,StatusMessage,Takeaway} from './ui/components';
import {balancesView,SOURCE_WORDS,STALE_DAYS,type BalancesData} from './balances-model';
import {money,formatDate} from './ui/format';
/** Said when the page has no way to fetch balances (the website demo). */
export const REFRESH_NOTE='In the app, this pulls the latest from linked accounts.';
/** Per account: value, the date it is as of, where it came from, and a Stale tag past 35 days. `onRefresh` is wired by the installed app; without it the button only explains. */
export function Balances({data,onRefresh}:{data:BalancesData;onRefresh?:()=>void}){
 const v=balancesView(data),[note,setNote]=useState(false);
 if(!v.count)return null;
 const n=`${v.count} ${v.count===1?'account':'accounts'}`;
 return <Card className="overview-balances">
  <Takeaway>{`${money(v.total)} across ${n} · ${v.stale?`${v.stale} need${v.stale===1?'s':''} a refresh`:'all fresh'}`}</Takeaway>
  <CardHeader title="Balances" action={<button type="button" className="ui-button" onClick={()=>{if(onRefresh)onRefresh();else setNote(true);}}>Refresh balances</button>}/>
  {note&&!onRefresh&&<StatusMessage>{data.refresh_note??REFRESH_NOTE}</StatusMessage>}
  <DataTable label="Balance of each account and how fresh it is"><thead><tr><th>Account</th><th>Value</th><th>As of</th></tr></thead><tbody>{v.rows.map(r=><tr key={r.label}><th scope="row">{r.label}<p className="ui-caption">{SOURCE_WORDS[r.source]}</p></th><td className="own-value">{money(r.value)}</td><td>{formatDate(r.as_of,'day')}{r.stale&&<><br/><DataQualityBadge>Stale</DataQualityBadge></>}</td></tr>)}</tbody></DataTable>
  <p className="ui-caption">Stale: older than {STALE_DAYS} days.</p>
 </Card>;
}
