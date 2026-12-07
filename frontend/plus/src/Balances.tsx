import {useState} from 'react';
import {StatusMessage} from './ui/components';
import type {BalancesData} from './balances-model';
/** Said when the page has no way to fetch balances (the website demo). */
export const REFRESH_NOTE='In the app, this pulls the latest from linked accounts.';
/** A small "Refresh balances" link under Details' first table. `onRefresh` is wired by the installed app; without it the button only explains
 * (a saved page names its own menu item in `data.refresh_note`). Freshness itself shows beside each account's name, not in a card of its own. */
export function RefreshBalances({data,onRefresh}:{data:BalancesData;onRefresh?:()=>void}){
 const [note,setNote]=useState(false);
 return <div className="details-refresh"><button type="button" className="ui-button" onClick={()=>{if(onRefresh)onRefresh();else setNote(true);}}>Refresh balances</button>
  {note&&!onRefresh&&<StatusMessage>{data.refresh_note??REFRESH_NOTE}</StatusMessage>}</div>;
}
